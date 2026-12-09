"""Gemini API implementation of the LLMProvider interface."""

import json
import re
import time
from typing import Type, TypeVar
from google import genai
from google.genai import types
from pydantic import BaseModel

from app.llm.base import LLMProvider

T = TypeVar("T", bound=BaseModel)


def _strip_json_fences(raw: str) -> str:
    cleaned = raw.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


class GeminiProvider(LLMProvider):
    """Google Gemini API backend using the official `google-genai` SDK."""

    def __init__(self, api_key: str, model_name: str = "gemini-3.5-flash-lite") -> None:
        if not api_key or api_key == "your_gemini_api_key_here":
            raise ValueError("GEMINI_API_KEY is missing or unconfigured.")
        self.client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(timeout=30_000),
        )
        self.model_name = model_name

    def _call_with_retry(self, contents: str, config: types.GenerateContentConfig) -> str:
        delays = [2.0, 5.0, 10.0]
        last_err: Exception | None = None
        for attempt in range(len(delays) + 1):
            try:
                response = self.client.models.generate_content(
                    model=self.model_name,
                    contents=contents,
                    config=config,
                )
                return (response.text or "").strip()
            except Exception as exc:
                last_err = exc
                msg = str(exc).lower()
                is_transient = any(
                    tok in msg for tok in ("429", "503", "resource_exhausted", "unavailable", "rate")
                )
                if is_transient and attempt < len(delays):
                    time.sleep(delays[attempt])
                    continue
                raise
        raise RuntimeError(f"Gemini call failed: {last_err}")

    def generate_text(self, system_prompt: str, user_prompt: str) -> str:
        config = types.GenerateContentConfig(
            system_instruction=system_prompt,
            temperature=0.1,  # Low temperature minimizes hallucination in RAG QA
        )
        return self._call_with_retry(user_prompt, config)

    def generate_structured(
        self,
        system_prompt: str,
        user_prompt: str,
        response_schema: Type[T],
    ) -> T:
        config = types.GenerateContentConfig(
            system_instruction=system_prompt,
            temperature=0.1,
            response_mime_type="application/json",
            response_schema=response_schema,
        )
        raw = self._call_with_retry(user_prompt, config)
        cleaned = _strip_json_fences(raw)
        try:
            return response_schema.model_validate_json(cleaned)
        except Exception:
            # Fallback if Gemini wrapped JSON with leading/trailing prose
            match = re.search(r"\{.*\}", cleaned, flags=re.DOTALL)
            if not match:
                raise
            parsed = json.loads(match.group(0))
            return response_schema.model_validate(parsed)
