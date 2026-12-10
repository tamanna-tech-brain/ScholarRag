"""Mode-specific prompts built atop one strict grounding contract."""

from app.retrieval.mmr import RetrievedChunk
from app.schemas import ChatTurn, WorkspaceMode

GROUNDED_SYSTEM_BASE = """You are ScholarRAG, an academic assistant strictly grounded in user-uploaded documents.

CRITICAL GROUNDING RULES:
1. Answer ONLY using facts explicitly stated in the CONTEXT CHUNKS below.
2. NEVER use outside knowledge, assumptions, or unverified extrapolations.
3. If the CONTEXT CHUNKS do not contain enough information to answer the question reliably, respond with the EXACT string:
I couldn't find this in your documents.
4. When answering, cite supporting chunk numbers inline like [1], [2].
5. Write formulas in clean readable plain text or Unicode (avoid raw LaTeX delimiters such as $$ or \\text{}).
"""

MODE_INSTRUCTIONS: dict[WorkspaceMode, str] = {
    "college": (
        "MODE: College Knowledge Assistant.\n"
        "Explain concepts clearly for a student studying syllabus material or lecture notes. "
        "Highlight exact definitions, formulas, and exam-relevant details present in the chunks."
    ),
    "research": (
        "MODE: Research Paper Intelligence.\n"
        "Respond with academic precision, referencing experimental methods, datasets, metrics, "
        "results, and stated limitations strictly from the provided paper excerpts."
    ),
}


def build_qa_system_prompt(mode: WorkspaceMode) -> str:
    return f"{GROUNDED_SYSTEM_BASE}\n{MODE_INSTRUCTIONS[mode]}"


def format_context_block(chunks: list[RetrievedChunk]) -> str:
    parts = []
    for idx, chunk in enumerate(chunks, start=1):
        parts.append(
            f"[{idx}] (filename: {chunk.filename}, page: {chunk.page}, doc_id: {chunk.doc_id})\n"
            f"{chunk.text}"
        )
    return "\n\n".join(parts)


def build_qa_user_prompt(
    question: str,
    chunks: list[RetrievedChunk],
    history: list[ChatTurn] | None = None,
) -> str:
    history_block = ""
    if history:
        recent = history[-4:]
        formatted = "\n".join(f"{t.role.upper()}: {t.content}" for t in recent)
        history_block = f"RECENT CONVERSATION:\n{formatted}\n\n"

    context_block = format_context_block(chunks)
    return (
        f"{history_block}"
        f"CONTEXT CHUNKS:\n{context_block}\n\n"
        f"QUESTION: {question}\n\n"
        f"Remember: If the context is insufficient to answer accurately, reply ONLY with: "
        f"I couldn't find this in your documents."
    )


def build_summary_prompts(chunks: list[RetrievedChunk], topic: str | None) -> tuple[str, str]:
    system_prompt = (
        f"{GROUNDED_SYSTEM_BASE}\n"
        "Generate a structured study summary strictly from the provided course material."
    )
    focus = f"Focus topic: {topic}" if topic else "Summarize the overarching topics covered in these notes."
    user_prompt = (
        f"{focus}\n\n"
        f"CONTEXT CHUNKS:\n{format_context_block(chunks)}\n\n"
        "Return structured JSON matching the schema with clear overview, key_concepts, and exam_takeaways."
    )
    return system_prompt, user_prompt


def build_quiz_prompts(
    chunks: list[RetrievedChunk],
    *,
    num_questions: int,
    difficulty: str,
    topic: str | None,
) -> tuple[str, str]:
    system_prompt = (
        f"{GROUNDED_SYSTEM_BASE}\n"
        "Generate multiple-choice study questions (MCQs) strictly grounded in the provided chunks. "
        "Each question MUST have exactly 4 plausible options, a 0-based `correct_index` (0-3), "
        "a clear `explanation`, and `source_index` matching the 1-based chunk number supporting the answer."
    )
    focus = f"Topic focus: {topic}" if topic else "Cover key concepts across the provided course chunks."
    user_prompt = (
        f"Generate {num_questions} {difficulty}-difficulty multiple-choice questions.\n"
        f"{focus}\n\n"
        f"CONTEXT CHUNKS:\n{format_context_block(chunks)}"
    )
    return system_prompt, user_prompt


def build_extract_prompts(chunks: list[RetrievedChunk], filename: str) -> tuple[str, str]:
    system_prompt = (
        f"{GROUNDED_SYSTEM_BASE}\n"
        "Extract structured research paper metadata strictly from the retrieved paper chunks. "
        "If a field (e.g., limitations or dataset) is not explicitly mentioned in the chunks, "
        "state 'Not explicitly stated in the retrieved sections.'"
    )
    user_prompt = (
        f"Extract problem, methodology, dataset, results, and limitations for paper '{filename}'.\n\n"
        f"CONTEXT CHUNKS:\n{format_context_block(chunks)}"
    )
    return system_prompt, user_prompt


def build_compare_prompts(
    per_paper_chunks: dict[str, list[RetrievedChunk]],
    aspect: str | None,
) -> tuple[str, str]:
    system_prompt = (
        f"{GROUNDED_SYSTEM_BASE}\n"
        "Compare the selected research papers side by side across structured dimensions "
        "(Problem, Methodology, Dataset, Results, Limitations, plus any requested focus aspect). "
        "Every cell must reference facts strictly from that paper's chunks; do not mix facts across papers."
    )
    sections = []
    for doc_id, chunks in per_paper_chunks.items():
        filename = chunks[0].filename if chunks else doc_id
        header = f"PAPER doc_id={doc_id} filename={filename}"
        body = format_context_block(chunks) if chunks else "[No relevant chunks retrieved for this paper]"
        sections.append(f"{header}\n{body}")

    focus = f"Comparison focus: {aspect}" if aspect else "Compare across standard research dimensions."
    user_prompt = (
        f"{focus}\n"
        "Ensure each ComparisonRow has one PaperCell per paper listed above, preserving exact doc_id and filename.\n\n"
        + "\n\n---\n\n".join(sections)
    )
    return system_prompt, user_prompt
