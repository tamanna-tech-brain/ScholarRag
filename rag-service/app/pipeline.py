"""Unified ScholarRAG Pipeline shared by College and Research modes."""

from typing import Optional

from app.config import Settings, get_settings
from app.ingestion.chunker import chunk_pages
from app.ingestion.pdf_parser import extract_pdf_pages
from app.llm.base import LLMProvider
from app.prompts.templates import (
    build_compare_prompts,
    build_extract_prompts,
    build_qa_system_prompt,
    build_qa_user_prompt,
    build_quiz_prompts,
    build_summary_prompts,
)
from app.retrieval.mmr import WorkspaceRetriever, chunks_to_citations
from app.schemas import (
    Citation,
    CompareLLMOutput,
    CompareRequest,
    CompareResponse,
    ExtractRequest,
    ExtractionLLMOutput,
    ExtractionResponse,
    IngestResponse,
    QueryRequest,
    QueryResponse,
    QuizLLMOutput,
    QuizQuestion,
    QuizRequest,
    QuizResponse,
    SummaryLLMOutput,
    SummaryRequest,
    SummaryResponse,
)
from app.vectorstore.chroma_store import ChromaWorkspaceStore


def _is_refusal_text(answer: str, refusal_msg: str) -> bool:
    normalized = answer.strip().lower().rstrip(".")
    target = refusal_msg.strip().lower().rstrip(".")
    return normalized == target or (
        target in normalized and len(normalized) <= len(target) + 40
    )


class ScholarRAGPipeline:
    """Single shared ingestion + MMR retrieval + grounded generation pipeline."""

    def __init__(
        self,
        store: ChromaWorkspaceStore,
        llm: LLMProvider,
        settings: Optional[Settings] = None,
    ) -> None:
        self.settings = settings or get_settings()
        self.store = store
        self.retriever = WorkspaceRetriever(store=store, settings=self.settings)
        self.llm = llm

    def ingest_pdf(
        self,
        *,
        pdf_bytes: bytes,
        workspace_id: str,
        doc_id: str,
        filename: str,
        chunk_size: Optional[int] = None,
        chunk_overlap: Optional[int] = None,
    ) -> IngestResponse:
        pages, total_pages = extract_pdf_pages(pdf_bytes)
        chunks = chunk_pages(
            pages,
            doc_id=doc_id,
            filename=filename,
            workspace_id=workspace_id,
            chunk_size=chunk_size or self.settings.default_chunk_size,
            chunk_overlap=(
                self.settings.default_chunk_overlap
                if chunk_overlap is None
                else chunk_overlap
            ),
        )
        indexed_count = self.store.upsert_chunks(workspace_id, chunks)
        return IngestResponse(
            doc_id=doc_id,
            filename=filename,
            workspace_id=workspace_id,
            page_count=total_pages,
            chunk_count=indexed_count,
            status="indexed",
        )

    def delete_document(self, workspace_id: str, doc_id: str) -> None:
        self.store.delete_document(workspace_id, doc_id)

    def delete_workspace(self, workspace_id: str) -> None:
        self.store.delete_workspace(workspace_id)

    def answer_question(self, req: QueryRequest) -> QueryResponse:
        chunks, _ = self.retriever.retrieve(
            workspace_id=req.workspace_id,
            query_text=req.question,
            top_k=req.top_k,
            doc_ids=req.doc_ids,
        )
        if not chunks:
            return QueryResponse(
                answer=self.settings.refusal_message,
                citations=[],
                refused=True,
                retrieved_count=0,
                mode=req.mode,
            )

        system_prompt = build_qa_system_prompt(req.mode)
        user_prompt = build_qa_user_prompt(
            question=req.question,
            chunks=chunks,
            history=req.history,
        )
        raw_answer = self.llm.generate_text(system_prompt, user_prompt).strip()

        if _is_refusal_text(raw_answer, self.settings.refusal_message):
            return QueryResponse(
                answer=self.settings.refusal_message,
                citations=[],
                refused=True,
                retrieved_count=len(chunks),
                mode=req.mode,
            )

        return QueryResponse(
            answer=raw_answer,
            citations=chunks_to_citations(chunks),
            refused=False,
            retrieved_count=len(chunks),
            mode=req.mode,
        )

    # ------------------------------------------------------------------
    # College Mode Endpoints (Structured Pydantic outputs)
    # ------------------------------------------------------------------

    def generate_summary(self, req: SummaryRequest) -> SummaryResponse:
        query_text = req.topic or "main concepts definitions theorems overview key takeaways"
        # Require semantic relevance only when user specifies a narrow topic
        min_sim = self.settings.min_similarity_threshold if req.topic else 0.0
        chunks, _ = self.retriever.retrieve(
            workspace_id=req.workspace_id,
            query_text=query_text,
            top_k=req.top_k or 8,
            doc_ids=req.doc_ids,
            min_similarity=min_sim,
        )
        if not chunks:
            return SummaryResponse(
                title="Insufficient Context",
                overview=self.settings.refusal_message,
                key_concepts=[self.settings.refusal_message],
                exam_takeaways=[],
                citations=[],
                refused=True,
            )

        system_prompt, user_prompt = build_summary_prompts(chunks, req.topic)
        structured = self.llm.generate_structured(
            system_prompt, user_prompt, SummaryLLMOutput
        )
        return SummaryResponse(
            title=structured.title,
            overview=structured.overview,
            key_concepts=structured.key_concepts,
            exam_takeaways=structured.exam_takeaways,
            citations=chunks_to_citations(chunks),
            refused=False,
        )

    def generate_quiz(self, req: QuizRequest) -> QuizResponse:
        query_text = req.topic or "key concepts definitions mechanisms examples formulas"
        min_sim = self.settings.min_similarity_threshold if req.topic else 0.0
        chunks, _ = self.retriever.retrieve(
            workspace_id=req.workspace_id,
            query_text=query_text,
            top_k=req.top_k or 10,
            doc_ids=req.doc_ids,
            min_similarity=min_sim,
        )
        if not chunks:
            return QuizResponse(
                topic=req.topic or "Unavailable",
                questions=[],
                citations=[],
                refused=True,
            )

        system_prompt, user_prompt = build_quiz_prompts(
            chunks,
            num_questions=req.num_questions,
            difficulty=req.difficulty,
            topic=req.topic,
        )
        structured = self.llm.generate_structured(
            system_prompt, user_prompt, QuizLLMOutput
        )

        # Build exact per-chunk Citation objects (preserving 1-based chunk index mapping)
        chunk_citations: list[Citation] = []
        for chunk in chunks:
            single = chunks_to_citations([chunk])
            chunk_citations.append(single[0])

        questions: list[QuizQuestion] = []
        for q in structured.questions[: req.num_questions]:
            idx = min(max(q.source_index - 1, 0), len(chunk_citations) - 1)
            questions.append(
                QuizQuestion(
                    question=q.question,
                    options=q.options,
                    correct_index=q.correct_index,
                    explanation=q.explanation,
                    citation=chunk_citations[idx],
                )
            )

        return QuizResponse(
            topic=structured.topic,
            questions=questions,
            citations=chunks_to_citations(chunks),
            refused=False,
        )

    # ------------------------------------------------------------------
    # Research Mode Endpoints
    # ------------------------------------------------------------------

    def extract_paper(self, req: ExtractRequest) -> ExtractionResponse:
        query_text = (
            "problem statement objective methodology model architecture "
            "dataset benchmark metrics results evaluation limitations"
        )
        chunks, _ = self.retriever.retrieve(
            workspace_id=req.workspace_id,
            query_text=query_text,
            top_k=req.top_k or 10,
            doc_ids=[req.doc_id],
            min_similarity=0.0,
        )
        if not chunks:
            return ExtractionResponse(
                doc_id=req.doc_id,
                filename=req.filename or req.doc_id,
                problem=self.settings.refusal_message,
                methodology=self.settings.refusal_message,
                dataset=self.settings.refusal_message,
                results=self.settings.refusal_message,
                limitations=self.settings.refusal_message,
                citations=[],
                refused=True,
            )

        filename = req.filename or chunks[0].filename
        system_prompt, user_prompt = build_extract_prompts(chunks, filename)
        structured = self.llm.generate_structured(
            system_prompt, user_prompt, ExtractionLLMOutput
        )
        return ExtractionResponse(
            doc_id=req.doc_id,
            filename=filename,
            problem=structured.problem,
            methodology=structured.methodology,
            dataset=structured.dataset,
            results=structured.results,
            limitations=structured.limitations,
            citations=chunks_to_citations(chunks),
            refused=False,
        )

    def compare_papers(self, req: CompareRequest) -> CompareResponse:
        query_text = (
            req.aspect
            or "problem methodology architecture dataset evaluation results limitations"
        )
        per_paper = self.retriever.retrieve_per_paper(
            workspace_id=req.workspace_id,
            query_text=query_text,
            doc_ids=req.doc_ids,
            top_k_per_paper=req.top_k_per_paper,
            min_similarity=0.0,
        )

        populated = [chunks for chunks in per_paper.values() if chunks]
        if len(populated) < 2:
            return CompareResponse(
                papers=[],
                rows=[],
                synthesis=self.settings.refusal_message,
                citations=[],
                refused=True,
            )

        system_prompt, user_prompt = build_compare_prompts(per_paper, req.aspect)
        structured = self.llm.generate_structured(
            system_prompt, user_prompt, CompareLLMOutput
        )

        all_chunks = [chunk for chunks in per_paper.values() for chunk in chunks]
        papers = [
            {
                "doc_id": doc_id,
                "filename": chunks[0].filename if chunks else doc_id,
            }
            for doc_id, chunks in per_paper.items()
        ]
        return CompareResponse(
            papers=papers,
            rows=structured.rows,
            synthesis=structured.synthesis,
            citations=chunks_to_citations(all_chunks),
            refused=False,
        )
