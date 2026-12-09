"""Token-aware chunking with configurable chunk size, overlap, and metadata.

Why token-based chunking instead of character-based chunking:
Embedding models (e.g., all-MiniLM-L6-v2) and LLMs operate on token budgets,
not character counts. Chunking by tokens guarantees predictable context packing
without slicing mid-word.
"""

from dataclasses import dataclass
from typing import Iterable, Optional
import tiktoken

from app.ingestion.pdf_parser import PageText


@dataclass(frozen=True)
class DocumentChunk:
    chunk_id: str
    text: str
    metadata: dict


def _get_encoding():
    """Return cl100k_base tokenizer (with clean offline fallback if unavailable)."""
    try:
        return tiktoken.get_encoding("cl100k_base")
    except Exception:
        return None


def _encode(text: str, enc) -> list:
    return enc.encode(text) if enc is not None else text.split()


def _decode(tokens: list, enc) -> str:
    return enc.decode(tokens) if enc is not None else " ".join(tokens)


def count_tokens(text: str) -> int:
    enc = _get_encoding()
    return len(_encode(text, enc))


def chunk_pages(
    pages: Iterable[PageText],
    *,
    doc_id: str,
    filename: str,
    workspace_id: str,
    chunk_size: int = 800,
    chunk_overlap: int = 150,
    encoding: Optional[object] = None,
) -> list[DocumentChunk]:
    """Split extracted PDF pages into overlapping token chunks while preserving metadata.

    Overlap rationale (interview note):
    Sliding by `step = chunk_size - chunk_overlap` ensures facts spanning a chunk
    boundary appear intact in at least one chunk, preventing retrieval blind spots.
    Chunking happens within each page so `metadata["page"]` is always 100% exact.
    """
    if chunk_size <= 0:
        raise ValueError("chunk_size must be positive.")
    if chunk_overlap < 0:
        raise ValueError("chunk_overlap cannot be negative.")
    if chunk_overlap >= chunk_size:
        raise ValueError("chunk_overlap must be strictly smaller than chunk_size.")

    enc = encoding if encoding is not None else _get_encoding()
    step = chunk_size - chunk_overlap
    chunks: list[DocumentChunk] = []
    global_chunk_idx = 0

    for page in pages:
        text = page.text.strip()
        if not text:
            continue

        tokens = _encode(text, enc)
        total = len(tokens)
        start = 0
        while start < total:
            end = min(start + chunk_size, total)
            chunk_text = _decode(tokens[start:end], enc).strip()
            if chunk_text:
                chunks.append(
                    DocumentChunk(
                        chunk_id=f"{doc_id}_chunk_{global_chunk_idx}",
                        text=chunk_text,
                        metadata={
                            "doc_id": doc_id,
                            "filename": filename,
                            "page": page.page_number,
                            "workspace_id": workspace_id,
                            "chunk_index": global_chunk_idx,
                        },
                    )
                )
                global_chunk_idx += 1
            if end >= total:
                break
            start += step

    return chunks
