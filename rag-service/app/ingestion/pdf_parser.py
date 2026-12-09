"""Page-preserving PDF extraction powered by PyMuPDF (fitz)."""

from dataclasses import dataclass
import re
import pymupdf  # PyMuPDF


@dataclass(frozen=True)
class PageText:
    page_number: int  # 1-based page number preserved for exact citations
    text: str


def _normalize_page_text(raw: str) -> str:
    """Collapse noisy horizontal whitespace while keeping paragraph structure."""
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in raw.splitlines()]
    # Collapse 3+ consecutive empty lines into a single blank line
    cleaned: list[str] = []
    empty_run = 0
    for line in lines:
        if not line:
            empty_run += 1
            if empty_run <= 1:
                cleaned.append("")
        else:
            empty_run = 0
            cleaned.append(line)
    return "\n".join(cleaned).strip()


def extract_pdf_pages(pdf_bytes: bytes) -> tuple[list[PageText], int]:
    """Extract text page-by-page from raw PDF bytes.

    Why page-by-page extraction matters for RAG:
    Concatenating the whole PDF before chunking loses exact page boundaries
    and causes +/-1 page citation drift. Keeping pages discrete lets every
    downstream chunk carry an exact 1-based `page` metadata field.

    Returns:
        (non_empty_pages, total_page_count)
    """
    if not pdf_bytes:
        raise ValueError("Uploaded PDF file is empty.")

    pages: list[PageText] = []
    try:
        doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    except Exception as exc:
        raise ValueError(f"Invalid or corrupted PDF file: {exc}") from exc

    try:
        total_pages = len(doc)
        if total_pages == 0:
            raise ValueError("PDF contains zero pages.")

        for idx in range(total_pages):
            raw_text = doc[idx].get_text("text") or ""
            normalized = _normalize_page_text(raw_text)
            if normalized:
                pages.append(PageText(page_number=idx + 1, text=normalized))
    finally:
        doc.close()

    if not pages:
        raise ValueError(
            "No extractable text found in PDF (scanned image-only PDFs without OCR are unsupported)."
        )

    return pages, total_pages
