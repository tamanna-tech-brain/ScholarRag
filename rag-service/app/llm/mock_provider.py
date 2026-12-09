"""Deterministic offline MockLLMProvider for unit tests and local dry runs."""

import re
from typing import Type, TypeVar
from pydantic import BaseModel

from app.llm.base import LLMProvider
from app.schemas import (
    CompareLLMOutput,
    ComparisonRow,
    ExtractionLLMOutput,
    PaperCell,
    QuizLLMOutput,
    QuizQuestionLLM,
    SummaryLLMOutput,
)

T = TypeVar("T", bound=BaseModel)


class MockLLMProvider(LLMProvider):
    """Returns deterministic grounded responses derived directly from prompt chunks."""

    def __init__(self, refusal_message: str = "I couldn't find this in your documents.") -> None:
        self.refusal_message = refusal_message
        self.calls: list[dict] = []

    def generate_text(self, system_prompt: str, user_prompt: str) -> str:
        self.calls.append({"type": "text", "system": system_prompt, "user": user_prompt})
        chunks = re.findall(r"\[\d+\]\s*\([^)]+\)\s*\n([^\n]+)", user_prompt)
        if not chunks:
            return self.refusal_message
        # Return a grounded synthesis echoing key lines from top retrieved chunks
        excerpt = " ".join(c.strip() for c in chunks[:2])
        return f"Based on the retrieved documents [1]: {excerpt}"

    def generate_structured(
        self,
        system_prompt: str,
        user_prompt: str,
        response_schema: Type[T],
    ) -> T:
        self.calls.append(
            {
                "type": "structured",
                "schema": response_schema.__name__,
                "system": system_prompt,
                "user": user_prompt,
            }
        )
        chunks = re.findall(r"\[\d+\]\s*\(([^)]+)\)\s*\n(.+?)(?=\n\[\d+\]|\Z)", user_prompt, flags=re.DOTALL)
        first_snippet = chunks[0][1].strip()[:140] if chunks else "No context provided."

        if response_schema is SummaryLLMOutput:
            return response_schema.model_validate(
                {
                    "title": "Grounded Study Summary",
                    "overview": f"Summary derived directly from notes: {first_snippet}",
                    "key_concepts": [c[1].strip()[:80] for c in chunks[:3]] or ["Core Concept"],
                    "exam_takeaways": ["Review cited definitions and page references."],
                }
            )

        if response_schema is QuizLLMOutput:
            match = re.search(r"Generate\s+(\d+)", user_prompt)
            count = int(match.group(1)) if match else 3
            questions = []
            for idx in range(count):
                src = (idx % max(1, len(chunks))) + 1
                snippet = chunks[src - 1][1].strip()[:80] if chunks else "Document fact"
                questions.append(
                    QuizQuestionLLM(
                        question=f"Question {idx + 1}: What is stated about '{snippet[:40]}...'?",
                        options=[
                            snippet[:50],
                            "Unrelated distractor A",
                            "Unrelated distractor B",
                            "Unrelated distractor C",
                        ],
                        correct_index=0,
                        explanation=f"Supported directly by source chunk [{src}].",
                        source_index=src,
                    )
                )
            return response_schema.model_validate({"topic": "Course Review Quiz", "questions": questions})

        if response_schema is ExtractionLLMOutput:
            return response_schema.model_validate(
                {
                    "problem": f"Problem addressed in context: {first_snippet}",
                    "methodology": "Methodology extracted from retrieved paper sections.",
                    "dataset": "Datasets reported in retrieved chunks.",
                    "results": "Empirical results grounded in retrieved pages.",
                    "limitations": "Limitations noted in retrieved paper excerpts.",
                }
            )

        if response_schema is CompareLLMOutput:
            paper_headers = re.findall(r"PAPER\s+doc_id=([^\s]+)\s+filename=([^\n]+)", user_prompt)
            if not paper_headers:
                paper_headers = [("doc1", "paper1.pdf"), ("doc2", "paper2.pdf")]
            rows = [
                ComparisonRow(
                    dimension=dim,
                    cells=[
                        PaperCell(
                            doc_id=doc_id,
                            filename=filename,
                            summary=f"{dim} summary from {filename}",
                        )
                        for doc_id, filename in paper_headers
                    ],
                )
                for dim in ["Problem", "Methodology", "Dataset", "Results", "Limitations"]
            ]
            return response_schema.model_validate(
                {
                    "rows": rows,
                    "synthesis": f"Compared {len(paper_headers)} papers side by side.",
                }
            )

        raise ValueError(f"MockLLMProvider does not support schema {response_schema.__name__}")
