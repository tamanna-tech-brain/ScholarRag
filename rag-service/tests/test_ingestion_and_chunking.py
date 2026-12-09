"""Tests for PyMuPDF page-preserving extraction and token-aware chunking."""

import pymupdf
import pytest

from app.ingestion.chunker import chunk_pages, count_tokens
from app.ingestion.pdf_parser import PageText, extract_pdf_pages


def _make_pdf_bytes(page_texts: list[str]) -> bytes:
    doc = pymupdf.open()
    for text in page_texts:
        page = doc.new_page()
        page.insert_text((72, 72), text, fontsize=11)
    data = doc.tobytes()
    doc.close()
    return data


def test_extract_pdf_pages_preserves_page_numbers():
    pdf_bytes = _make_pdf_bytes(
        [
            "Page one covers B-Trees and balanced disk indexing.",
            "Page two explains ACID transactions and write-ahead logging.",
            "Page three discusses MVCC snapshot isolation.",
        ]
    )
    pages, total = extract_pdf_pages(pdf_bytes)
    assert total == 3
    assert [p.page_number for p in pages] == [1, 2, 3]
    assert "B-Trees" in pages[0].text
    assert "ACID" in pages[1].text
    assert "MVCC" in pages[2].text


def test_extract_pdf_rejects_empty_or_invalid():
    with pytest.raises(ValueError, match="empty"):
        extract_pdf_pages(b"")
    with pytest.raises(ValueError, match="Invalid"):
        extract_pdf_pages(b"not a pdf")


def test_chunking_overlap_and_metadata_preservation():
    # Generate a long single page (>120 tokens) and a shorter second page
    long_p1 = " ".join(f"tokenword{i}" for i in range(150))
    short_p2 = "Second page short syllabus note on normalization forms."
    pages = [
        PageText(page_number=1, text=long_p1),
        PageText(page_number=2, text=short_p2),
    ]

    chunks = chunk_pages(
        pages,
        doc_id="doc-dbms-01",
        filename="dbms_notes.pdf",
        workspace_id="ws-college-1",
        chunk_size=80,
        chunk_overlap=20,
    )

    # Page 1 should produce multiple overlapping chunks; Page 2 produces 1 chunk
    p1_chunks = [c for c in chunks if c.metadata["page"] == 1]
    p2_chunks = [c for c in chunks if c.metadata["page"] == 2]
    assert len(p1_chunks) >= 2
    assert len(p2_chunks) == 1

    # Verify required metadata on every chunk
    for idx, chunk in enumerate(chunks):
        assert chunk.metadata["doc_id"] == "doc-dbms-01"
        assert chunk.metadata["filename"] == "dbms_notes.pdf"
        assert chunk.metadata["workspace_id"] == "ws-college-1"
        assert chunk.metadata["chunk_index"] == idx
        assert chunk.metadata["page"] in (1, 2)
        assert count_tokens(chunk.text) <= 80

    # Verify overlap: tail tokens of chunk 0 appear in head of chunk 1
    tail_words = p1_chunks[0].text.split()[-5:]
    for word in tail_words:
        assert word in p1_chunks[1].text


def test_chunking_rejects_invalid_overlap():
    pages = [PageText(page_number=1, text="hello world")]
    with pytest.raises(ValueError, match="strictly smaller"):
        chunk_pages(
            pages,
            doc_id="d1",
            filename="f.pdf",
            workspace_id="w1",
            chunk_size=100,
            chunk_overlap=100,
        )
