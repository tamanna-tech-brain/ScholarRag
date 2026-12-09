"""RAG Evaluation Harness for ScholarRAG (College + Research modes).

Measures:
  1. Retrieval Hit-Rate@5: Does top-5 retrieved/cited context include the expected source page?
  2. Citation Correctness: Does the cited PDF page actually contain the ground-truth evidence?
  3. Answer Grounding Match: Does the generated answer contain the expected ground-truth facts?
  4. Refusal Accuracy (5 out-of-scope questions): Does the system strictly return
     "I couldn't find this in your documents." with zero citations?

Outputs results to stdout and writes eval/RESULTS.md.
"""

from datetime import datetime, timezone
import json
import os
from pathlib import Path
import sys
import tempfile
import time
import pymupdf

EVAL_DIR = Path(__file__).resolve().parent
ROOT_DIR = EVAL_DIR.parent
RAG_SERVICE_DIR = ROOT_DIR / "rag-service"

sys.path.insert(0, str(RAG_SERVICE_DIR))

from app.config import Settings  # noqa: E402
from app.llm.gemini_provider import GeminiProvider  # noqa: E402
from app.llm.mock_provider import MockLLMProvider  # noqa: E402
from app.pipeline import ScholarRAGPipeline  # noqa: E402
from app.schemas import QueryRequest  # noqa: E402
from app.vectorstore.chroma_store import ChromaWorkspaceStore, get_embedder  # noqa: E402


def load_pdf_page_texts(pdf_path: Path) -> dict[int, str]:
    doc = pymupdf.open(pdf_path)
    pages = {idx + 1: (doc[idx].get_text("text") or "").lower() for idx in range(len(doc))}
    doc.close()
    return pages


def page_contains_keywords(page_text: str, keywords: list[str]) -> bool:
    normalized = " ".join(page_text.split()).lower()
    return all(kw.lower() in normalized for kw in keywords)


def answer_contains_keywords(answer: str, keywords: list[str]) -> bool:
    normalized = " ".join(answer.split()).lower()
    return any(kw.lower() in normalized for kw in keywords) and all(
        kw.lower() in normalized for kw in keywords[:1]
    )


def evaluate_mode(
    pipeline: ScholarRAGPipeline,
    workspace_id: str,
    mode: str,
    cases: list[dict],
    pdf_pages_by_name: dict[str, dict[int, str]],
) -> list[dict]:
    results = []
    for case in cases:
        # Retrieve raw top-5 chunks for true Retrieval Hit-Rate@5 even if LLM trims output
        retrieved_chunks, max_sim = pipeline.retriever.retrieve(
            workspace_id=workspace_id,
            query_text=case["question"],
            top_k=5,
        )
        hit_at_5 = any(
            c.filename == case["expected_filename"] and c.page == case["expected_page"]
            for c in retrieved_chunks
        )

        resp = pipeline.answer_question(
            QueryRequest(
                workspace_id=workspace_id,
                mode=mode,
                question=case["question"],
                top_k=5,
            )
        )

        # Citation Correctness: verify cited page in actual PDF contains ground-truth evidence
        top1_cit_ok = False
        any_cit_ok = False
        if not resp.refused and resp.citations:
            for idx, cit in enumerate(resp.citations):
                page_map = pdf_pages_by_name.get(cit.filename, {})
                raw_page_text = page_map.get(cit.page, "")
                if page_contains_keywords(raw_page_text, case["evidence_keywords"]):
                    any_cit_ok = True
                    if idx == 0:
                        top1_cit_ok = True

        answer_ok = (not resp.refused) and answer_contains_keywords(
            resp.answer, case["answer_keywords"]
        )

        print(
            f"[{mode}] {case['id']} hit={hit_at_5} cit_top1={top1_cit_ok} "
            f"cit_any={any_cit_ok} ans={answer_ok} sim={max_sim:.3f}",
            flush=True,
        )
        results.append(
            {
                "id": case["id"],
                "mode": mode,
                "question": case["question"],
                "expected_page": case["expected_page"],
                "retrieved_pages": [c.page for c in retrieved_chunks],
                "cited_top1": (
                    f"{resp.citations[0].filename} p.{resp.citations[0].page}"
                    if resp.citations
                    else "None"
                ),
                "max_sim": round(max_sim, 3),
                "hit_at_5": hit_at_5,
                "top1_citation_correct": top1_cit_ok,
                "any_citation_correct": any_cit_ok,
                "answer_grounded": answer_ok,
                "refused": resp.refused,
            }
        )
        time.sleep(0.5)
    return results


def evaluate_refusals(pipeline: ScholarRAGPipeline, cases: list[dict]) -> list[dict]:
    results = []
    for case in cases:
        ws_id = "eval-college" if case["mode"] == "college" else "eval-research"
        resp = pipeline.answer_question(
            QueryRequest(
                workspace_id=ws_id,
                mode=case["mode"],
                question=case["question"],
                top_k=5,
            )
        )
        ok = (
            resp.refused is True
            and resp.answer.strip() == pipeline.settings.refusal_message
            and len(resp.citations) == 0
        )
        print(f"[refusal] {case['id']} refused={resp.refused} ok={ok}", flush=True)
        results.append(
            {
                "id": case["id"],
                "mode": case["mode"],
                "question": case["question"],
                "refused": resp.refused,
                "answer": resp.answer,
                "correct_refusal": ok,
            }
        )
    return results


def pct(num: int, den: int) -> str:
    return f"{(100.0 * num / den):.1f}% ({num}/{den})" if den else "0.0% (0/0)"


def write_results_markdown(
    *,
    llm_label: str,
    settings: Settings,
    college_res: list[dict],
    research_res: list[dict],
    refusal_res: list[dict],
    out_path: Path,
) -> str:
    all_in_scope = college_res + research_res
    c_hit = sum(r["hit_at_5"] for r in college_res)
    c_top1 = sum(r["top1_citation_correct"] for r in college_res)
    c_any = sum(r["any_citation_correct"] for r in college_res)
    c_ans = sum(r["answer_grounded"] for r in college_res)

    r_hit = sum(r["hit_at_5"] for r in research_res)
    r_top1 = sum(r["top1_citation_correct"] for r in research_res)
    r_any = sum(r["any_citation_correct"] for r in research_res)
    r_ans = sum(r["answer_grounded"] for r in research_res)

    o_hit = sum(r["hit_at_5"] for r in all_in_scope)
    o_top1 = sum(r["top1_citation_correct"] for r in all_in_scope)
    o_any = sum(r["any_citation_correct"] for r in all_in_scope)
    o_ans = sum(r["answer_grounded"] for r in all_in_scope)

    ref_ok = sum(r["correct_refusal"] for r in refusal_res)
    timestamp = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")

    lines = [
        "# ScholarRAG Evaluation Results",
        "",
        f"- **Run Timestamp:** {timestamp}",
        f"- **Embedding Model:** `{settings.embedding_model}` (local `sentence-transformers`)",
        f"- **LLM Backend:** `{llm_label}`",
        f"- **Pipeline Config:** `chunk_size={settings.default_chunk_size}`, `chunk_overlap={settings.default_chunk_overlap}`, `top_k={settings.default_top_k}`, `mmr_lambda={settings.mmr_lambda}`, `min_similarity_threshold={settings.min_similarity_threshold}`",
        "",
        "## Summary Metrics",
        "",
        "| Mode | Q&A Pairs | Retrieval Hit-Rate@5 | Citation Correctness (Top-1) | Citation Correctness (Any Cited) | Answer Fact Match |",
        "|---|---:|---:|---:|---:|---:|",
        f"| College Knowledge Assistant | {len(college_res)} | {pct(c_hit, len(college_res))} | {pct(c_top1, len(college_res))} | {pct(c_any, len(college_res))} | {pct(c_ans, len(college_res))} |",
        f"| Research Paper Intelligence | {len(research_res)} | {pct(r_hit, len(research_res))} | {pct(r_top1, len(research_res))} | {pct(r_any, len(research_res))} | {pct(r_ans, len(research_res))} |",
        f"| **Overall In-Scope** | **{len(all_in_scope)}** | **{pct(o_hit, len(all_in_scope))}** | **{pct(o_top1, len(all_in_scope))}** | **{pct(o_any, len(all_in_scope))}** | **{pct(o_ans, len(all_in_scope))}** |",
        "",
        f"## Out-of-Scope Refusal Accuracy: **{pct(ref_ok, len(refusal_res))}**",
        "",
        "| ID | Mode | Out-of-Scope Question | Refused? | Exact Refusal Match |",
        "|---|---|---|---|---|",
    ]

    for r in refusal_res:
        lines.append(
            f"| {r['id']} | {r['mode']} | {r['question']} | {'Yes' if r['refused'] else 'No'} | {'PASS' if r['correct_refusal'] else 'FAIL'} |"
        )

    lines.extend(
        [
            "",
            "## Per-Question Breakdown",
            "",
            "| ID | Mode | Expected Page | Retrieved Pages@5 | Cited Top-1 | Hit@5 | Citation Verified | Answer Match |",
            "|---|---|---:|---|---|---:|---:|---:|",
        ]
    )
    for r in all_in_scope:
        lines.append(
            f"| {r['id']} | {r['mode']} | p.{r['expected_page']} | {r['retrieved_pages']} | {r['cited_top1']} | "
            f"{'PASS' if r['hit_at_5'] else 'FAIL'} | {'PASS' if r['any_citation_correct'] else 'FAIL'} | {'PASS' if r['answer_grounded'] else 'FAIL'} |"
        )

    report = "\n".join(lines) + "\n"
    out_path.write_text(report, encoding="utf-8")
    return report


def main():
    golden = json.loads((EVAL_DIR / "golden_set.json").read_text(encoding="utf-8"))
    college_pdf = EVAL_DIR / "data" / "college_cs_syllabus_and_notes.pdf"
    research_pdf = EVAL_DIR / "data" / "research_efficient_transformers_survey.pdf"

    pdf_pages_by_name = {
        college_pdf.name: load_pdf_page_texts(college_pdf),
        research_pdf.name: load_pdf_page_texts(research_pdf),
    }

    gemini_key = os.environ.get("GEMINI_API_KEY", "").strip()
    model_name = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite")

    with tempfile.TemporaryDirectory(
        prefix="scholarrag_eval_", ignore_cleanup_errors=True
    ) as tmp_dir:
        settings = Settings(
            llm_provider="gemini" if gemini_key else "mock",
            gemini_api_key=gemini_key,
            gemini_model=model_name,
            chroma_persist_dir=tmp_dir,
            default_chunk_size=800,
            default_chunk_overlap=150,
            default_top_k=5,
            min_similarity_threshold=0.22,
        )
        store = ChromaWorkspaceStore(
            persist_dir=tmp_dir,
            embedder=get_embedder(settings.embedding_model),
        )
        llm = (
            GeminiProvider(api_key=gemini_key, model_name=model_name)
            if gemini_key
            else MockLLMProvider(refusal_message=settings.refusal_message)
        )
        llm_label = f"Gemini ({model_name})" if gemini_key else "MockLLMProvider"
        pipeline = ScholarRAGPipeline(store=store, llm=llm, settings=settings)

        # Ingest the 2 sample PDFs into their respective mode workspaces
        pipeline.ingest_pdf(
            pdf_bytes=college_pdf.read_bytes(),
            workspace_id="eval-college",
            doc_id="eval-doc-college",
            filename=college_pdf.name,
        )
        pipeline.ingest_pdf(
            pdf_bytes=research_pdf.read_bytes(),
            workspace_id="eval-research",
            doc_id="eval-doc-research",
            filename=research_pdf.name,
        )

        college_res = evaluate_mode(
            pipeline, "eval-college", "college", golden["college"], pdf_pages_by_name
        )
        research_res = evaluate_mode(
            pipeline, "eval-research", "research", golden["research"], pdf_pages_by_name
        )
        refusal_res = evaluate_refusals(pipeline, golden["out_of_scope"])

        report = write_results_markdown(
            llm_label=llm_label,
            settings=settings,
            college_res=college_res,
            research_res=research_res,
            refusal_res=refusal_res,
            out_path=EVAL_DIR / "RESULTS.md",
        )
        print(report)


if __name__ == "__main__":
    main()
