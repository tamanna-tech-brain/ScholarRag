"""Tests for refusal behavior, Pydantic schemas, and FastAPI endpoints."""

from fastapi.testclient import TestClient
import pymupdf
from pydantic import ValidationError
import pytest

from app.config import Settings
from app.llm.base import LLMProvider
from app.llm.mock_provider import MockLLMProvider
from app.main import create_app
from app.pipeline import ScholarRAGPipeline
from app.schemas import (
    CompareResponse,
    ExtractionResponse,
    QueryRequest,
    QuizQuestionLLM,
    QuizRequest,
    QuizResponse,
    SummaryRequest,
    SummaryResponse,
)
from app.vectorstore.chroma_store import ChromaWorkspaceStore, get_embedder


def _build_pdf(pages: list[str]) -> bytes:
    doc = pymupdf.open()
    for text in pages:
        page = doc.new_page()
        page.insert_text((72, 72), text, fontsize=11)
    raw = doc.tobytes()
    doc.close()
    return raw


class AlwaysRefuseLLM(LLMProvider):
    """Simulates an LLM recognizing subtle context insufficiency."""

    def generate_text(self, system_prompt: str, user_prompt: str) -> str:
        return "I couldn't find this in your documents."

    def generate_structured(self, system_prompt: str, user_prompt: str, response_schema):
        raise NotImplementedError


def _make_test_pipeline(tmp_path, llm=None, threshold=0.25):
    settings = Settings(
        llm_provider="mock",
        chroma_persist_dir=str(tmp_path),
        min_similarity_threshold=threshold,
        default_chunk_size=200,
        default_chunk_overlap=40,
    )
    store = ChromaWorkspaceStore(
        persist_dir=str(tmp_path),
        embedder=get_embedder("all-MiniLM-L6-v2"),
    )
    return ScholarRAGPipeline(store=store, llm=llm or MockLLMProvider(), settings=settings)


def test_no_context_refusal_empty_and_out_of_scope(tmp_path):
    mock_llm = MockLLMProvider()
    pipeline = _make_test_pipeline(tmp_path, llm=mock_llm, threshold=0.28)

    # 1) Empty workspace -> instant refusal without calling LLM
    empty_resp = pipeline.answer_question(
        QueryRequest(workspace_id="ws-empty", mode="college", question="What is Dijkstra's algorithm?")
    )
    assert empty_resp.refused is True
    assert empty_resp.answer == "I couldn't find this in your documents."
    assert empty_resp.citations == []
    assert len(mock_llm.calls) == 0

    # 2) Populated workspace + completely unrelated out-of-scope question -> threshold refusal
    pdf = _build_pdf(
        ["Operating Systems Lecture 1: Virtual memory uses page tables and TLB caches for address translation."]
    )
    pipeline.ingest_pdf(
        pdf_bytes=pdf,
        workspace_id="ws-os",
        doc_id="doc-os-1",
        filename="os_notes.pdf",
    )
    oos_resp = pipeline.answer_question(
        QueryRequest(
            workspace_id="ws-os",
            mode="college",
            question="What is the recipe for traditional Belgian chocolate waffles?",
        )
    )
    assert oos_resp.refused is True
    assert oos_resp.answer == "I couldn't find this in your documents."
    assert oos_resp.citations == []
    assert len(mock_llm.calls) == 0

    # 3) LLM-level refusal clears citations cleanly even if retrieval passed threshold
    pipeline_refuse = _make_test_pipeline(tmp_path, llm=AlwaysRefuseLLM(), threshold=0.10)
    llm_refusal = pipeline_refuse.answer_question(
        QueryRequest(
            workspace_id="ws-os",
            mode="college",
            question="Explain virtual memory page tables and TLB caches.",
        )
    )
    assert llm_refusal.refused is True
    assert llm_refusal.answer == "I couldn't find this in your documents."
    assert llm_refusal.citations == []


def test_pydantic_schema_validation_for_quiz_and_extraction():
    # Invalid MCQ: fewer than 4 options
    with pytest.raises(ValidationError):
        QuizQuestionLLM(
            question="Valid question?",
            options=["A", "B", "C"],
            correct_index=0,
            explanation="Missing 4th option",
        )

    # Invalid MCQ: out-of-bounds correct_index
    with pytest.raises(ValidationError):
        QuizQuestionLLM(
            question="Valid question?",
            options=["A", "B", "C", "D"],
            correct_index=4,
            explanation="Index 4 invalid",
        )

    # Invalid MCQ: blank option rejected
    with pytest.raises(ValidationError):
        QuizQuestionLLM(
            question="Valid question?",
            options=["A", "   ", "C", "D"],
            correct_index=1,
            explanation="Blank option",
        )

    # Valid ExtractionResponse
    ext = ExtractionResponse(
        doc_id="p1",
        filename="paper.pdf",
        problem="Latency bottleneck in autoregressive decoding",
        methodology="Speculative decoding with draft model",
        dataset="WMT14 En-De and CNN/DailyMail",
        results="2.3x wall-clock speedup without quality loss",
        limitations="Requires well-aligned smaller draft model",
        citations=[],
    )
    assert ext.doc_id == "p1"


def test_end_to_end_fastapi_endpoints_both_modes(tmp_path):
    pipeline = _make_test_pipeline(tmp_path, threshold=0.20)
    app = create_app(pipeline_override=pipeline)
    client = TestClient(app)

    # Health check
    assert client.get("/health").status_code == 200

    # Ingest College PDF
    college_pdf = _build_pdf(
        [
            "Data Structures Lecture 1: Binary search runs in O(log n) time on sorted arrays.",
            "Lecture 2: QuickSort averages O(n log n) comparisons using divide-and-conquer partitioning.",
        ]
    )
    res = client.post(
        "/ingest",
        data={"workspace_id": "ws-col", "doc_id": "doc-algo", "filename": "algo.pdf"},
        files={"file": ("algo.pdf", college_pdf, "application/pdf")},
    )
    assert res.status_code == 200
    assert res.json()["page_count"] == 2
    assert res.json()["chunk_count"] >= 2

    # College Query
    q_res = client.post(
        "/query",
        json={
            "workspace_id": "ws-col",
            "mode": "college",
            "question": "What is the time complexity of Binary search?",
        },
    )
    assert q_res.status_code == 200
    q_data = q_res.json()
    assert q_data["refused"] is False
    assert q_data["citations"][0]["filename"] == "algo.pdf"
    assert q_data["citations"][0]["page"] == 1

    # College Summary + Quiz (Pydantic-validated)
    sum_res = client.post("/college/summary", json={"workspace_id": "ws-col"})
    assert sum_res.status_code == 200
    SummaryResponse.model_validate(sum_res.json())

    quiz_res = client.post(
        "/college/quiz",
        json={"workspace_id": "ws-col", "num_questions": 3, "difficulty": "easy"},
    )
    assert quiz_res.status_code == 200
    parsed_quiz = QuizResponse.model_validate(quiz_res.json())
    assert len(parsed_quiz.questions) == 3
    assert parsed_quiz.questions[0].citation is not None

    # Ingest 2 Research Papers & run Extract + Compare
    p1 = _build_pdf(["FlashAttention uses IO-aware tiling in GPU SRAM to accelerate attention on GPT-2."])
    p2 = _build_pdf(["PagedAttention manages KV-cache memory via virtual paging in vLLM for 2-4x throughput."])
    assert client.post(
        "/ingest",
        data={"workspace_id": "ws-res", "doc_id": "p1", "filename": "flash.pdf"},
        files={"file": ("flash.pdf", p1, "application/pdf")},
    ).status_code == 200
    assert client.post(
        "/ingest",
        data={"workspace_id": "ws-res", "doc_id": "p2", "filename": "vllm.pdf"},
        files={"file": ("vllm.pdf", p2, "application/pdf")},
    ).status_code == 200

    ext_res = client.post(
        "/research/extract",
        json={"workspace_id": "ws-res", "doc_id": "p1", "filename": "flash.pdf"},
    )
    assert ext_res.status_code == 200
    ExtractionResponse.model_validate(ext_res.json())

    cmp_res = client.post(
        "/research/compare",
        json={"workspace_id": "ws-res", "doc_ids": ["p1", "p2"]},
    )
    assert cmp_res.status_code == 200
    parsed_cmp = CompareResponse.model_validate(cmp_res.json())
    assert len(parsed_cmp.papers) == 2
    assert len(parsed_cmp.rows) >= 5
