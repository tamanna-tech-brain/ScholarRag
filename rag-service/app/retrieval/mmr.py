"""Shared retrieval pipeline with Maximal Marginal Relevance (MMR) re-ranking.

Why MMR matters (interview explanation):
Naive top-k similarity search often fills all k slots with near-duplicate chunks
from the same paragraph or page. MMR iteratively balances two competing goals:
  1. Relevance to the user query:        lambda * Sim(q, d_i)
  2. Novelty vs already-picked chunks:   (1 - lambda) * max_{d_j in S} Sim(d_i, d_j)
This surfaces evidence across different sections/pages while staying on-topic.
"""

from dataclasses import dataclass
import re
from typing import Optional
import numpy as np

from app.config import Settings, get_settings
from app.schemas import Citation
from app.vectorstore.chroma_store import ChromaWorkspaceStore


@dataclass
class RetrievedChunk:
    chunk_id: str
    text: str
    doc_id: str
    filename: str
    page: int
    workspace_id: str
    similarity: float


def _l2_normalize(matrix: np.ndarray) -> np.ndarray:
    """Safely normalize rows to unit length so dot products equal cosine similarity."""
    norms = np.linalg.norm(matrix, axis=-1, keepdims=True)
    norms = np.where(norms == 0, 1.0, norms)
    return matrix / norms


def mmr_rerank(
    query_embedding: list[float],
    candidates: list[dict],
    *,
    top_k: int = 5,
    lambda_mult: float = 0.65,
) -> list[dict]:
    """Select up to `top_k` diverse, relevant candidates using Maximal Marginal Relevance."""
    if not candidates or top_k <= 0:
        return []
    if len(candidates) <= top_k:
        return sorted(candidates, key=lambda c: c["similarity"], reverse=True)

    q_vec = _l2_normalize(np.asarray(query_embedding, dtype=np.float32))
    cand_vecs = _l2_normalize(
        np.asarray([c["embedding"] for c in candidates], dtype=np.float32)
    )

    # Cosine similarity of every candidate against the query
    sim_to_query = cand_vecs @ q_vec
    # Precompute pairwise candidate cosine similarity matrix (N x N)
    sim_matrix = cand_vecs @ cand_vecs.T

    selected_indices: list[int] = []
    remaining_indices = list(range(len(candidates)))

    # Pick the single most relevant candidate first
    first_idx = int(np.argmax(sim_to_query))
    selected_indices.append(first_idx)
    remaining_indices.remove(first_idx)

    while len(selected_indices) < top_k and remaining_indices:
        best_idx = None
        best_mmr_score = -float("inf")

        for idx in remaining_indices:
            relevance = float(sim_to_query[idx])
            redundancy = max(float(sim_matrix[idx, s]) for s in selected_indices)
            mmr_score = lambda_mult * relevance - (1.0 - lambda_mult) * redundancy
            if mmr_score > best_mmr_score:
                best_mmr_score = mmr_score
                best_idx = idx

        selected_indices.append(best_idx)  # type: ignore[arg-type]
        remaining_indices.remove(best_idx)  # type: ignore[arg-type]

    return [candidates[i] for i in selected_indices]


def chunks_to_citations(
    chunks: list[RetrievedChunk],
    *,
    max_snippet_len: int = 240,
) -> list[Citation]:
    """Format retrieved chunks into clean, deduplicated API citations."""
    citations: list[Citation] = []
    seen_keys: set[tuple[str, int, str]] = set()

    for chunk in chunks:
        clean_text = re.sub(r"\s+", " ", chunk.text).strip()
        if len(clean_text) > max_snippet_len:
            snippet = clean_text[:max_snippet_len].rsplit(" ", 1)[0].rstrip(" ,;:") + "..."
        else:
            snippet = clean_text

        dedup_key = (chunk.filename, chunk.page, snippet[:80])
        if dedup_key in seen_keys:
            continue
        seen_keys.add(dedup_key)

        citations.append(
            Citation(
                filename=chunk.filename,
                page=chunk.page,
                snippet=snippet,
                doc_id=chunk.doc_id,
                score=round(chunk.similarity, 4),
            )
        )
    return citations


class WorkspaceRetriever:
    """Unified workspace retriever shared by both College and Research modes."""

    def __init__(
        self,
        store: ChromaWorkspaceStore,
        settings: Optional[Settings] = None,
    ) -> None:
        self.store = store
        self.settings = settings or get_settings()

    def retrieve(
        self,
        workspace_id: str,
        query_text: str,
        *,
        top_k: Optional[int] = None,
        doc_ids: Optional[list[str]] = None,
        min_similarity: Optional[float] = None,
    ) -> tuple[list[RetrievedChunk], float]:
        """Fetch candidates, apply MMR re-ranking, and enforce similarity threshold.

        Returns:
            (selected_chunks, max_similarity_seen)
            If no candidate exceeds `min_similarity`, returns ([], max_sim) so the
            pipeline refuses cleanly without hallucinating from unrelated chunks.
        """
        k = top_k or self.settings.default_top_k
        threshold = (
            self.settings.min_similarity_threshold
            if min_similarity is None
            else min_similarity
        )
        fetch_k = max(k * 4, self.settings.mmr_fetch_k)

        query_embedding, candidates = self.store.query_candidates(
            workspace_id=workspace_id,
            query_text=query_text,
            fetch_k=fetch_k,
            doc_ids=doc_ids,
        )
        if not candidates:
            return [], 0.0

        max_sim = max(c["similarity"] for c in candidates)
        if max_sim < threshold:
            return [], max_sim

        # Filter out clearly off-topic tail candidates while keeping strong matches
        viable = [c for c in candidates if c["similarity"] >= threshold * 0.75]
        if not viable:
            viable = candidates[:1]

        reranked = mmr_rerank(
            query_embedding=query_embedding,
            candidates=viable,
            top_k=k,
            lambda_mult=self.settings.mmr_lambda,
        )

        chunks = [
            RetrievedChunk(
                chunk_id=c["chunk_id"],
                text=c["text"],
                doc_id=str(c["metadata"]["doc_id"]),
                filename=str(c["metadata"]["filename"]),
                page=int(c["metadata"]["page"]),
                workspace_id=str(c["metadata"]["workspace_id"]),
                similarity=float(c["similarity"]),
            )
            for c in reranked
        ]
        return chunks, max_sim

    def retrieve_per_paper(
        self,
        workspace_id: str,
        query_text: str,
        doc_ids: list[str],
        *,
        top_k_per_paper: int = 4,
        min_similarity: Optional[float] = None,
    ) -> dict[str, list[RetrievedChunk]]:
        """Retrieve chunks independently for each selected paper (Research Compare mode).

        Why separate per-paper retrieval is critical:
        A single global top-k query across multiple papers lets one verbose or
        keyword-dense paper crowd out the other papers. Querying per `doc_id`
        guarantees balanced evidence from every paper being compared.
        """
        grouped: dict[str, list[RetrievedChunk]] = {}
        for doc_id in doc_ids:
            chunks, _ = self.retrieve(
                workspace_id=workspace_id,
                query_text=query_text,
                top_k=top_k_per_paper,
                doc_ids=[doc_id],
                min_similarity=min_similarity,
            )
            grouped[doc_id] = chunks
        return grouped
