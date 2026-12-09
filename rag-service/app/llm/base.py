"""Abstract LLM interface so the underlying model provider can be swapped cleanly."""

from abc import ABC, abstractmethod
from typing import Type, TypeVar
from pydantic import BaseModel

T = TypeVar("T", bound=BaseModel)


class LLMProvider(ABC):
    """Contract all LLM backends (Gemini, OpenAI, local Ollama, Mock) must satisfy."""

    @abstractmethod
    def generate_text(self, system_prompt: str, user_prompt: str) -> str:
        """Generate grounded text given system and user prompts."""

    @abstractmethod
    def generate_structured(
        self,
        system_prompt: str,
        user_prompt: str,
        response_schema: Type[T],
    ) -> T:
        """Generate structured JSON validated directly against a Pydantic schema."""
