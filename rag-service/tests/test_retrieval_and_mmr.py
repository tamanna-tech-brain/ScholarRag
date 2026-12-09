"""Tests for ChromaDB workspace store, MMR re-ranking, and citation formatting."""

import pytest

from app.config import Settings
from app.ingestion.chunker import DocumentChunk
from app.retrieval.mmr import (
    RetrievedChunk,
    WorkspaceRetriever,
    chunks_to_citations,
    mmr_rerank,
)
from app.vectorstore.chroma_store import ChromaWorkspaceStore, get_embedder


@pytest.fixture(scope="module")
def shared_embedder():
    return get_embedder("all-MiniLM-L6-v2")


def test_mmr_rerank_promotes_diversity():
    query = [1.0, 0.0, 0.0]
    candidates = [
        {"chunk_id": "dup1", "similarity": 0.99, "embedding": [0.99, 0.14, 0.0]},
        {"chunk_id": "dup2", "similarity": 0.98, "embedding": [0.98, 0.19, 0.0]},
        {"chunk_id": "diverse", "similarity": 0.85, "embedding": [0.85, 0.0, 0.52]},
    ]
    selected = mmr_rerank(query, candidates, top_k=2, lambda_mult=0.5)
    selected_ids = [c["chunk_id"] for c in selected]
    assert selected_ids[0] == "dup1"
    # With lambda=0.5, the redundant dup2 is penalized and 'diverse' wins slot 2
    assert selected_ids[1] == "diverse"


def test_workspace_isolation_top_k_and_per_paper_retrieval(tmp_path, shared_embedder):
    store = ChromaWorkspaceStore(persist_dir=str(tmp_path), embedder=shared_embedder)
    settings = Settings(
        chroma_persist_dir=str(tmp_path),
        default_top_k=2,
        min_similarity_threshold=0.15,
    )
    retriever = WorkspaceRetriever(store=store, settings=settings)

    chunks_ws1 = [
        DocumentChunk(
            chunk_id="p1_1",
            text="LoRA freezes pretrained weights and injects trainable low-rank decomposition matrices into Transformer layers.",
            metadata={"doc_id": "paper1", "filename": "lora.pdf", "page": 2, "workspace_id": "ws1", "chunk_index": 0},
        ),
        DocumentChunk(
            chunk_id="p1_2",
            text="LoRA reduces trainable parameters by 10,000x on GPT-3 175B with zero inference latency overhead.",
            metadata={"doc_id": "paper1", "filename": "lora.pdf", "page": 4, "workspace_id": "ws1", "chunk_index": 1},
        ),
        DocumentChunk(
            chunk_id="p2_1",
            text="QLoRA quantizes the frozen base model to 4-bit NormalFloat (NF4) and uses paged optimizers to fine-tune Guanaco.",
            metadata={"doc_id": "paper2", "filename": "qlora.pdf", "page": 1, "workspace_id": "ws1", "chunk_index": 0},
        ),
    ]
    chunks_ws2 = [
        DocumentChunk(
            chunk_id="other_1",
            text="Photosynthesis converts light energy into chemical glucose inside chloroplasts.",
            metadata={"doc_id": "bio1", "filename": "biology.pdf", "page": 1, "workspace_id": "ws2", "chunk_index": 0},
        )
    ]

    store.upsert_chunks("ws1", chunks_ws1)
    store.upsert_chunks("ws2", chunks_ws2)

    # Configurable top_k respected and workspace isolation holds
    results, max_sim = retriever.retrieve("ws1", "How does LoRA reduce parameters?", top_k=2)
    assert len(results) == 2
    assert max_sim > 0.3
    assert all(r.workspace_id == "ws1" for r in results)

    # Research Compare per-paper retrieval guarantees both paper1 and paper2 appear
    per_paper = retriever.retrieve_per_paper(
        "ws1",
        "fine-tuning memory efficiency parameters",
        doc_ids=["paper1", "paper2"],
        top_k_per_paper=1,
        min_similarity=0.0,
    )
    assert len(per_paper["paper1"]) == 1
    assert len(per_paper["paper2"]) == 1
    assert per_paper["paper1"][0].filename == "lora.pdf"
    assert per_paper["paper2"][0].filename == "qlora.pdf"


def test_chunks_to_citations_formatting_and_dedup():
    long_text = "Attention mechanisms compute weighted sums over value vectors. " * 10
    chunks = [
        RetrievedChunk("c1", long_text, "d1", "paper.pdf", 3, "ws1", 0.81234),
        RetrievedChunk("c1_dup", long_text, "d1", "paper.pdf", 3, "ws1", 0.801),
        RetrievedChunk("c2", "Short page 5 finding.", "d1", "paper.pdf", 5, "ws1", 0.72),
    ]
    citations = chunks_to_citations(chunks, max_snippet_len=120)
    assert len(citations) == 2
    assert citations[0].filename == "paper.pdf"
    assert citations[0].page == 3
    assert citations[0].snippet.endswith("...")
    assert len(citations[0].snippet) <= 125
    assert citations[0].score == 0.8123
    assert citations[1].page == 5
