"""FastAPI entrypoint for the ScholarRAG Python RAG microservice."""

from functools import lru_cache
from typing import Optional
from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse

from app.config import Settings, get_settings
from app.llm.base import LLMProvider
from app.llm.gemini_provider import GeminiProvider
from app.llm.mock_provider import MockLLMProvider
from app.pipeline import ScholarRAGPipeline
from app.schemas import (
    CompareRequest,
    CompareResponse,
    ExtractRequest,
    ExtractionResponse,
    IngestResponse,
    QueryRequest,
    QueryResponse,
    QuizRequest,
    QuizResponse,
    SummaryRequest,
    SummaryResponse,
)
from app.vectorstore.chroma_store import ChromaWorkspaceStore


def build_llm_provider(settings: Settings) -> LLMProvider:
    if settings.llm_provider.lower() == "mock":
        return MockLLMProvider(refusal_message=settings.refusal_message)
    return GeminiProvider(
        api_key=settings.gemini_api_key,
        model_name=settings.gemini_model,
    )


@lru_cache
def get_default_pipeline() -> ScholarRAGPipeline:
    settings = get_settings()
    store = ChromaWorkspaceStore(persist_dir=settings.chroma_persist_dir)
    llm = build_llm_provider(settings)
    return ScholarRAGPipeline(store=store, llm=llm, settings=settings)


def create_app(pipeline_override: Optional[ScholarRAGPipeline] = None) -> FastAPI:
    app = FastAPI(
        title="ScholarRAG RAG Service",
        description="Unified dual-mode RAG microservice (College + Research)",
        version="1.0.0",
    )

    def get_pipeline() -> ScholarRAGPipeline:
        return pipeline_override or get_default_pipeline()

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(_request: Request, exc: Exception):
        return JSONResponse(status_code=502, content={"detail": str(exc)})

    @app.get("/health")
    def health():
        settings = get_settings()
        return {
            "status": "ok",
            "llm_provider": settings.llm_provider,
            "embedding_model": settings.embedding_model,
            "default_top_k": settings.default_top_k,
            "default_chunk_size": settings.default_chunk_size,
        }

    @app.post("/ingest", response_model=IngestResponse)
    async def ingest_document(
        file: UploadFile = File(...),
        workspace_id: str = Form(...),
        doc_id: str = Form(...),
        filename: Optional[str] = Form(default=None),
        chunk_size: Optional[int] = Form(default=None),
        chunk_overlap: Optional[int] = Form(default=None),
        pipeline: ScholarRAGPipeline = Depends(get_pipeline),
    ):
        resolved_name = filename or file.filename or f"{doc_id}.pdf"
        if not resolved_name.lower().endswith(".pdf"):
            raise HTTPException(status_code=400, detail="Only PDF files are supported.")

        pdf_bytes = await file.read()
        try:
            return pipeline.ingest_pdf(
                pdf_bytes=pdf_bytes,
                workspace_id=workspace_id,
                doc_id=doc_id,
                filename=resolved_name,
                chunk_size=chunk_size,
                chunk_overlap=chunk_overlap,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @app.delete("/workspaces/{workspace_id}/documents/{doc_id}")
    def delete_document(
        workspace_id: str,
        doc_id: str,
        pipeline: ScholarRAGPipeline = Depends(get_pipeline),
    ):
        pipeline.delete_document(workspace_id, doc_id)
        return {"deleted": True, "workspace_id": workspace_id, "doc_id": doc_id}

    @app.delete("/workspaces/{workspace_id}")
    def delete_workspace(
        workspace_id: str,
        pipeline: ScholarRAGPipeline = Depends(get_pipeline),
    ):
        pipeline.delete_workspace(workspace_id)
        return {"deleted": True, "workspace_id": workspace_id}

    @app.post("/query", response_model=QueryResponse)
    def query_documents(
        req: QueryRequest,
        pipeline: ScholarRAGPipeline = Depends(get_pipeline),
    ):
        return pipeline.answer_question(req)

    @app.post("/college/summary", response_model=SummaryResponse)
    def college_summary(
        req: SummaryRequest,
        pipeline: ScholarRAGPipeline = Depends(get_pipeline),
    ):
        return pipeline.generate_summary(req)

    @app.post("/college/quiz", response_model=QuizResponse)
    def college_quiz(
        req: QuizRequest,
        pipeline: ScholarRAGPipeline = Depends(get_pipeline),
    ):
        return pipeline.generate_quiz(req)

    @app.post("/research/extract", response_model=ExtractionResponse)
    def research_extract(
        req: ExtractRequest,
        pipeline: ScholarRAGPipeline = Depends(get_pipeline),
    ):
        return pipeline.extract_paper(req)

    @app.post("/research/compare", response_model=CompareResponse)
    def research_compare(
        req: CompareRequest,
        pipeline: ScholarRAGPipeline = Depends(get_pipeline),
    ):
        return pipeline.compare_papers(req)

    return app


app = create_app()
