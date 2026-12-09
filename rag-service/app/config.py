"""Configuration for the ScholarRAG RAG service.

Uses pydantic-settings so every key knob (chunk_size, chunk_overlap, top_k,
MMR lambda, similarity threshold, and LLM provider) can be overridden via
environment variables or per-request options.
"""

from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    port: int = 8000
    host: str = "0.0.0.0"

    # LLM settings: "gemini" for production/eval, "mock" for deterministic tests
    llm_provider: str = "gemini"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"

    # Local embeddings & persistent vector DB (no paid embedding key needed)
    embedding_model: str = "all-MiniLM-L6-v2"
    chroma_persist_dir: str = "./chroma_data"

    # Chunking defaults (800 tokens with 150-token overlap per spec)
    default_chunk_size: int = 800
    default_chunk_overlap: int = 150

    # Retrieval & MMR defaults
    default_top_k: int = 5
    mmr_fetch_k: int = 20
    # lambda=0.65 favors relevance while still promoting cross-page diversity
    mmr_lambda: float = 0.65
    # Cosine similarity threshold below which retrieved chunks are considered irrelevant.
    # For all-MiniLM-L6-v2 on academic text, true matches usually score >= 0.30-0.75,
    # whereas completely unrelated out-of-scope queries typically fall under ~0.20.
    min_similarity_threshold: float = 0.20

    refusal_message: str = "I couldn't find this in your documents."


@lru_cache
def get_settings() -> Settings:
    return Settings()
