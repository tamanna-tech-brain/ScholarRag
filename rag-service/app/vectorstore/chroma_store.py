"""Persistent ChromaDB vector store + local SentenceTransformer embeddings.

One persistent ChromaDB collection is maintained per workspace_id so tenant /
workspace documents never leak into other workspaces' retrieval results.
"""

from functools import lru_cache
import hashlib
import re
from typing import Optional, Protocol
import chromadb
import numpy as np
from sentence_transformers import SentenceTransformer

from app.ingestion.chunker import DocumentChunk


class EmbedderProtocol(Protocol):
    def embed_documents(self, texts: list[str]) -> list[list[float]]: ...
    def embed_query(self, text: str) -> list[float]: ...


class LocalSentenceEmbedder:
    """Wrapper around sentence-transformers (default: all-MiniLM-L6-v2).

    L2-normalization note (interview talking point):
    Setting `normalize_embeddings=True` scales every vector to unit length (||v|| = 1).
    When vectors are unit-normalized, cosine similarity equals the dot product,
    making Chroma cosine queries and MMR redundancy computations exact and fast.
    """

    def __init__(self, model_name: str = "all-MiniLM-L6-v2") -> None:
        self.model_name = model_name
        self._model: Optional[SentenceTransformer] = None

    @property
    def model(self) -> SentenceTransformer:
        if self._model is None:
            self._model = SentenceTransformer(self.model_name)
        return self._model

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        vectors = self.model.encode(
            texts,
            normalize_embeddings=True,
            show_progress_bar=False,
        )
        return np.asarray(vectors, dtype=np.float32).tolist()

    def embed_query(self, text: str) -> list[float]:
        vector = self.model.encode(
            [text],
            normalize_embeddings=True,
            show_progress_bar=False,
        )[0]
        return np.asarray(vector, dtype=np.float32).tolist()


@lru_cache(maxsize=4)
def get_embedder(model_name: str = "all-MiniLM-L6-v2") -> LocalSentenceEmbedder:
    return LocalSentenceEmbedder(model_name=model_name)


def sanitize_collection_name(workspace_id: str) -> str:
    """Convert any workspace_id into a valid, collision-free Chroma collection name.

    ChromaDB requires 3-63 chars matching [a-zA-Z0-9][a-zA-Z0-9_-]*[a-zA-Z0-9].
    """
    cleaned = re.sub(r"[^a-zA-Z0-9_-]", "_", workspace_id).strip("_-")
    if not cleaned:
        cleaned = "default"
    digest = hashlib.sha1(workspace_id.encode("utf-8")).hexdigest()[:8]
    candidate = f"ws_{cleaned}"
    if len(candidate) > 54 or candidate != f"ws_{workspace_id}":
        candidate = f"ws_{cleaned[:42]}_{digest}"
    # Ensure alphanumeric tail
    if not candidate[-1].isalnum():
        candidate = f"{candidate[:62]}0"
    return candidate


class ChromaWorkspaceStore:
    """Manages per-workspace ChromaDB collections and document lifecycle."""

    def __init__(
        self,
        persist_dir: str,
        embedder: Optional[EmbedderProtocol] = None,
    ) -> None:
        self.persist_dir = persist_dir
        self.client = chromadb.PersistentClient(path=persist_dir)
        self.embedder: EmbedderProtocol = embedder or get_embedder()

    def get_or_create_collection(self, workspace_id: str):
        name = sanitize_collection_name(workspace_id)
        # Explicitly configure cosine space so distance = 1 - cosine_similarity
        return self.client.get_or_create_collection(
            name=name,
            metadata={"hnsw:space": "cosine", "workspace_id": workspace_id},
        )

    def upsert_chunks(self, workspace_id: str, chunks: list[DocumentChunk]) -> int:
        if not chunks:
            return 0
        collection = self.get_or_create_collection(workspace_id)
        texts = [c.text for c in chunks]
        embeddings = self.embedder.embed_documents(texts)
        collection.upsert(
            ids=[c.chunk_id for c in chunks],
            documents=texts,
            metadatas=[c.metadata for c in chunks],
            embeddings=embeddings,
        )
        return len(chunks)

    def delete_document(self, workspace_id: str, doc_id: str) -> None:
        collection = self.get_or_create_collection(workspace_id)
        collection.delete(where={"doc_id": doc_id})

    def delete_workspace(self, workspace_id: str) -> None:
        name = sanitize_collection_name(workspace_id)
        try:
            self.client.delete_collection(name=name)
        except Exception:
            pass

    def query_candidates(
        self,
        workspace_id: str,
        query_text: str,
        *,
        fetch_k: int = 20,
        doc_ids: Optional[list[str]] = None,
    ) -> tuple[list[float], list[dict]]:
        """Fetch top `fetch_k` raw candidates with embeddings for downstream MMR re-ranking."""
        collection = self.get_or_create_collection(workspace_id)
        total_items = collection.count()
        if total_items == 0:
            return [], []

        where_filter = None
        if doc_ids:
            if len(doc_ids) == 1:
                where_filter = {"doc_id": doc_ids[0]}
            else:
                where_filter = {"doc_id": {"$in": doc_ids}}

        query_embedding = self.embedder.embed_query(query_text)
        n_results = min(fetch_k, total_items)

        try:
            raw = collection.query(
                query_embeddings=[query_embedding],
                n_results=n_results,
                where=where_filter,
                include=["documents", "metadatas", "distances", "embeddings"],
            )
        except Exception:
            # Handle case where `where` filter matches fewer or 0 chunks in Chroma
            return query_embedding, []

        ids = (raw.get("ids") or [[]])[0]
        docs = (raw.get("documents") or [[]])[0]
        metas = (raw.get("metadatas") or [[]])[0]
        dists = (raw.get("distances") or [[]])[0]
        embs = (raw.get("embeddings") or [[]])[0]

        candidates: list[dict] = []
        for cid, text, meta, dist, emb in zip(ids, docs, metas, dists, embs):
            # In cosine space, distance = 1 - cosine_similarity
            similarity = float(1.0 - dist)
            candidates.append(
                {
                    "chunk_id": cid,
                    "text": text,
                    "metadata": meta,
                    "similarity": similarity,
                    "embedding": list(emb),
                }
            )
        return query_embedding, candidates
