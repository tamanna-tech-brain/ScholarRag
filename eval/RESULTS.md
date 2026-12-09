# ScholarRAG Evaluation Results

- **Run Timestamp:** 2026-12-08 18:15 UTC
- **Embedding Model:** `all-MiniLM-L6-v2` (local `sentence-transformers`)
- **LLM Backend:** `Gemini (gemini-3.5-flash-lite)`
- **Pipeline Config:** `chunk_size=800`, `chunk_overlap=150`, `top_k=5`, `mmr_lambda=0.65`, `min_similarity_threshold=0.22`

## Summary Metrics

| Mode | Q&A Pairs | Retrieval Hit-Rate@5 | Citation Correctness (Top-1) | Citation Correctness (Any Cited) | Answer Fact Match |
|---|---:|---:|---:|---:|---:|
| College Knowledge Assistant | 15 | 100.0% (15/15) | 93.3% (14/15) | 100.0% (15/15) | 100.0% (15/15) |
| Research Paper Intelligence | 15 | 100.0% (15/15) | 93.3% (14/15) | 100.0% (15/15) | 100.0% (15/15) |
| **Overall In-Scope** | **30** | **100.0% (30/30)** | **93.3% (28/30)** | **100.0% (30/30)** | **100.0% (30/30)** |

## Out-of-Scope Refusal Accuracy: **100.0% (5/5)**

| ID | Mode | Out-of-Scope Question | Refused? | Exact Refusal Match |
|---|---|---|---|---|
| OOS1 | college | What is the exact boiling point of liquid nitrogen in Kelvin? | Yes | PASS |
| OOS2 | college | Who won the 2022 FIFA World Cup Golden Boot award? | Yes | PASS |
| OOS3 | college | What ingredients are required to bake classic French croissants? | Yes | PASS |
| OOS4 | research | What is the current share price and market capitalization of NVIDIA? | Yes | PASS |
| OOS5 | research | How many chromosomes are present in a diploid human somatic cell? | Yes | PASS |

## Per-Question Breakdown

| ID | Mode | Expected Page | Retrieved Pages@5 | Cited Top-1 | Hit@5 | Citation Verified | Answer Match |
|---|---|---:|---|---|---:|---:|---:|
| C01 | college | p.1 | [1, 6, 5, 4, 2] | college_cs_syllabus_and_notes.pdf p.1 | PASS | PASS | PASS |
| C02 | college | p.1 | [3, 1, 6] | college_cs_syllabus_and_notes.pdf p.3 | PASS | PASS | PASS |
| C03 | college | p.1 | [1, 2, 3] | college_cs_syllabus_and_notes.pdf p.1 | PASS | PASS | PASS |
| C04 | college | p.2 | [2, 3, 6, 5] | college_cs_syllabus_and_notes.pdf p.2 | PASS | PASS | PASS |
| C05 | college | p.2 | [2, 5, 4, 1, 3] | college_cs_syllabus_and_notes.pdf p.2 | PASS | PASS | PASS |
| C06 | college | p.3 | [3, 4] | college_cs_syllabus_and_notes.pdf p.3 | PASS | PASS | PASS |
| C07 | college | p.3 | [3, 5, 2, 1, 6] | college_cs_syllabus_and_notes.pdf p.3 | PASS | PASS | PASS |
| C08 | college | p.3 | [3, 6, 5, 4] | college_cs_syllabus_and_notes.pdf p.3 | PASS | PASS | PASS |
| C09 | college | p.4 | [4, 3] | college_cs_syllabus_and_notes.pdf p.4 | PASS | PASS | PASS |
| C10 | college | p.4 | [4, 3] | college_cs_syllabus_and_notes.pdf p.4 | PASS | PASS | PASS |
| C11 | college | p.5 | [5, 6, 1, 3, 2] | college_cs_syllabus_and_notes.pdf p.5 | PASS | PASS | PASS |
| C12 | college | p.5 | [5, 2, 1, 6, 3] | college_cs_syllabus_and_notes.pdf p.5 | PASS | PASS | PASS |
| C13 | college | p.6 | [6, 5, 3] | college_cs_syllabus_and_notes.pdf p.6 | PASS | PASS | PASS |
| C14 | college | p.6 | [6, 1, 2, 5] | college_cs_syllabus_and_notes.pdf p.6 | PASS | PASS | PASS |
| C15 | college | p.6 | [6, 1, 2, 5] | college_cs_syllabus_and_notes.pdf p.6 | PASS | PASS | PASS |
| R01 | research | p.1 | [1, 2, 3, 6, 4] | research_efficient_transformers_survey.pdf p.1 | PASS | PASS | PASS |
| R02 | research | p.1 | [2, 1, 4, 3, 6] | research_efficient_transformers_survey.pdf p.2 | PASS | PASS | PASS |
| R03 | research | p.2 | [2, 1, 4, 3, 6] | research_efficient_transformers_survey.pdf p.2 | PASS | PASS | PASS |
| R04 | research | p.2 | [2, 1, 4, 5, 6] | research_efficient_transformers_survey.pdf p.2 | PASS | PASS | PASS |
| R05 | research | p.2 | [2, 1, 4, 6, 3] | research_efficient_transformers_survey.pdf p.2 | PASS | PASS | PASS |
| R06 | research | p.3 | [3, 1, 4, 5, 6] | research_efficient_transformers_survey.pdf p.3 | PASS | PASS | PASS |
| R07 | research | p.3 | [3, 4, 2, 5, 6] | research_efficient_transformers_survey.pdf p.3 | PASS | PASS | PASS |
| R08 | research | p.4 | [4, 3, 6, 5, 1] | research_efficient_transformers_survey.pdf p.4 | PASS | PASS | PASS |
| R09 | research | p.4 | [4, 3, 5, 6, 2] | research_efficient_transformers_survey.pdf p.4 | PASS | PASS | PASS |
| R10 | research | p.4 | [4, 3, 6, 5, 2] | research_efficient_transformers_survey.pdf p.4 | PASS | PASS | PASS |
| R11 | research | p.5 | [5, 1, 4, 3, 6] | research_efficient_transformers_survey.pdf p.5 | PASS | PASS | PASS |
| R12 | research | p.5 | [5, 1, 4, 6, 3] | research_efficient_transformers_survey.pdf p.5 | PASS | PASS | PASS |
| R13 | research | p.5 | [5, 1, 2, 3, 6] | research_efficient_transformers_survey.pdf p.5 | PASS | PASS | PASS |
| R14 | research | p.6 | [6, 3, 5, 4, 2] | research_efficient_transformers_survey.pdf p.6 | PASS | PASS | PASS |
| R15 | research | p.6 | [6, 5, 2, 4, 1] | research_efficient_transformers_survey.pdf p.6 | PASS | PASS | PASS |
