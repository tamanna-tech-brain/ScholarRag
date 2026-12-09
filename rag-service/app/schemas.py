"""Pydantic v2 request and response schemas shared across the RAG pipeline.

Note on Gemini structured output compatibility:
Gemini's JSON schema validator rejects open-ended dict/map types without explicit
properties. All structured output models therefore use explicit typed fields
and lists of sub-models so Pydantic validation and Gemini structured generation
both succeed deterministically.
"""

from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator


WorkspaceMode = Literal["college", "research"]


class Citation(BaseModel):
    filename: str
    page: int = Field(..., ge=1)
    snippet: str
    doc_id: Optional[str] = None
    score: Optional[float] = None


class IngestResponse(BaseModel):
    doc_id: str
    filename: str
    workspace_id: str
    page_count: int = Field(..., ge=1)
    chunk_count: int = Field(..., ge=0)
    status: Literal["indexed"] = "indexed"


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class QueryRequest(BaseModel):
    workspace_id: str
    mode: WorkspaceMode = "college"
    question: str = Field(..., min_length=1)
    top_k: Optional[int] = Field(default=None, ge=1, le=20)
    doc_ids: Optional[list[str]] = None
    history: list[ChatTurn] = Field(default_factory=list)


class QueryResponse(BaseModel):
    answer: str
    citations: list[Citation] = Field(default_factory=list)
    refused: bool = False
    retrieved_count: int = 0
    mode: WorkspaceMode


# ---------------------------------------------------------------------------
# College Knowledge Assistant Schemas (Pydantic-validated structured outputs)
# ---------------------------------------------------------------------------

class SummaryRequest(BaseModel):
    workspace_id: str
    doc_ids: Optional[list[str]] = None
    topic: Optional[str] = None
    top_k: Optional[int] = Field(default=8, ge=1, le=25)


class SummaryLLMOutput(BaseModel):
    """Schema requested directly from the LLM (grounded in context)."""
    title: str
    overview: str
    key_concepts: list[str] = Field(..., min_length=1)
    exam_takeaways: list[str] = Field(default_factory=list)


class SummaryResponse(SummaryLLMOutput):
    citations: list[Citation] = Field(default_factory=list)
    refused: bool = False


class QuizRequest(BaseModel):
    workspace_id: str
    doc_ids: Optional[list[str]] = None
    topic: Optional[str] = None
    num_questions: int = Field(default=5, ge=1, le=15)
    difficulty: Literal["easy", "medium", "hard"] = "medium"
    top_k: Optional[int] = Field(default=10, ge=1, le=25)


class QuizQuestionLLM(BaseModel):
    question: str
    options: list[str] = Field(..., min_length=4, max_length=4)
    correct_index: int = Field(..., ge=0, le=3)
    explanation: str
    source_index: int = Field(
        default=1,
        ge=1,
        description="1-based index of the context chunk supporting this question.",
    )

    @field_validator("options")
    @classmethod
    def check_non_empty_options(cls, v: list[str]) -> list[str]:
        if any(not opt.strip() for opt in v):
            raise ValueError("All four MCQ options must be non-empty.")
        return v


class QuizLLMOutput(BaseModel):
    topic: str
    questions: list[QuizQuestionLLM] = Field(..., min_length=1)


class QuizQuestion(BaseModel):
    question: str
    options: list[str] = Field(..., min_length=4, max_length=4)
    correct_index: int = Field(..., ge=0, le=3)
    explanation: str
    citation: Optional[Citation] = None


class QuizResponse(BaseModel):
    topic: str
    questions: list[QuizQuestion]
    citations: list[Citation] = Field(default_factory=list)
    refused: bool = False


# ---------------------------------------------------------------------------
# Research Paper Intelligence Schemas
# ---------------------------------------------------------------------------

class ExtractRequest(BaseModel):
    workspace_id: str
    doc_id: str
    filename: Optional[str] = None
    top_k: Optional[int] = Field(default=10, ge=1, le=25)


class ExtractionLLMOutput(BaseModel):
    problem: str
    methodology: str
    dataset: str
    results: str
    limitations: str


class ExtractionResponse(ExtractionLLMOutput):
    doc_id: str
    filename: str
    citations: list[Citation] = Field(default_factory=list)
    refused: bool = False


class CompareRequest(BaseModel):
    workspace_id: str
    doc_ids: list[str] = Field(..., min_length=2)
    aspect: Optional[str] = None
    top_k_per_paper: int = Field(default=4, ge=1, le=10)


class PaperCell(BaseModel):
    doc_id: str
    filename: str
    summary: str


class ComparisonRow(BaseModel):
    dimension: str
    cells: list[PaperCell]


class CompareLLMOutput(BaseModel):
    rows: list[ComparisonRow] = Field(..., min_length=1)
    synthesis: str


class CompareResponse(CompareLLMOutput):
    papers: list[dict[str, str]] = Field(default_factory=list)
    citations: list[Citation] = Field(default_factory=list)
    refused: bool = False
