# ScholarRAG

**One unified RAG platform. Two academic workspaces sharing a single ingestion, retrieval, and strict citation pipeline.**

ScholarRAG lets users register, create isolated workspaces in either **College Knowledge Assistant** or **Research Paper Intelligence** mode, upload PDFs with page-number preservation, and query them with verifiable page-level citations and strict out-of-scope refusal.

---

## Architecture

```mermaid
flowchart LR
    U["React + Vite + Tailwind UI<br/>(:5173)"] -->|"JWT + REST / Multipart PDF"| API["Node.js + Express API<br/>(:5000)"]
    API -->|"Users, Workspaces, Docs,<br/>Chat History, Extractions"| MDB[("MongoDB<br/>(:27017)")]
    API -->|"HTTP JSON / Multipart"| RAG["Python FastAPI RAG Service<br/>(:8000)"]

    subgraph Shared RAG Core
        RAG --> PDF["PyMuPDF Page Parser<br/>+ Tiktoken Chunker (800 / 150)"]
        PDF --> EMB["sentence-transformers<br/>all-MiniLM-L6-v2 (Local)"]
        EMB --> CHR[("ChromaDB<br/>1 Collection / Workspace")]
        CHR --> MMR["MMR Re-Ranker (top_k=5)<br/>+ Similarity Refusal Gate"]
        MMR --> LLM["LLMProvider Interface<br/>(Gemini API / Swappable)"]
    end
```

### Shared Core vs. Mode Specialization
- **Shared Core**: Page-preserving PyMuPDF extraction (`page` metadata preserved), token-aware overlapping chunking (`chunk_size=800`, `chunk_overlap=150`, configurable), local `all-MiniLM-L6-v2` L2-normalized embeddings, persistent per-workspace ChromaDB collections, cosine candidate search + **Maximal Marginal Relevance (MMR)** re-ranking (`top_k=5`, configurable), and two-layer refusal (`min_similarity_threshold` gate + strict grounding prompt returning `"I couldn't find this in your documents."`).
- **College Knowledge Assistant (`college`)**: Grounded study Q&A, Pydantic-validated structured summaries (`POST /college/summary`), and interactive MCQ quizzes with explanations & source page citations (`POST /college/quiz`).
- **Research Paper Intelligence (`research`)**: Grounded technical Q&A, per-paper structured field extraction (`problem`, `methodology`, `dataset`, `results`, `limitations` via `POST /research/extract`), and side-by-side multi-paper comparison (`POST /research/compare`) that retrieves chunks **per paper separately** before synthesizing a JSON + rendered comparison matrix.

---

## Folder Structure

```text
ScholarRAG/
├── client/          # React + Vite + Tailwind CSS frontend
├── server/          # Node.js + Express + MongoDB API gateway & seed script
├── rag-service/     # Python FastAPI RAG microservice (PyMuPDF, ChromaDB, MMR, Gemini)
├── eval/            # Golden Q&A evaluation harness, sample PDFs, RESULTS.md & Playwright E2E
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## Setup & Running

### Option 1: One-Command Docker Compose
1. Copy the root environment file and set your `GEMINI_API_KEY`:
   ```bash
   cp .env.example .env
   ```
2. Start all four services (`mongodb`, `rag-service`, `server`, `client`):
   ```bash
   docker compose up --build
   ```
3. Open [http://localhost:5173](http://localhost:5173).

### Option 2: Local Development

#### 1. Python RAG Service (`:8000`)
```bash
cd rag-service
cp .env.example .env   # Add GEMINI_API_KEY
python -m venv .venv
.venv/Scripts/activate # or: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

#### 2. Express + MongoDB Backend (`:5000`)
Ensure MongoDB is running at `mongodb://127.0.0.1:27017/scholarrag`.
```bash
cd server
cp .env.example .env
npm install
npm run dev
```

#### 3. Seed Sample Data (Optional)
With MongoDB and `rag-service` running:
```bash
cd server
npm run seed
```
Creates demo user `demo@scholarrag.edu` / `ScholarDemo123!` with pre-indexed College and Research workspaces and starter cited chat history.

#### 4. React Frontend (`:5173`)
```bash
cd client
cp .env.example .env
npm install
npm run dev
```

---

## API Reference

### Express Gateway (`/api/*`)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Express & RAG service health check |
| `POST` | `/api/auth/register` | Public | Register account & issue JWT |
| `POST` | `/api/auth/login` | Public | Authenticate user & issue JWT |
| `GET` | `/api/auth/me` | JWT | Get authenticated user profile |
| `GET` | `/api/workspaces` | JWT | List user workspaces + doc counts |
| `POST` | `/api/workspaces` | JWT | Create `college` or `research` workspace |
| `GET` | `/api/workspaces/:id` | JWT | Get workspace, documents, and chat history |
| `PATCH` | `/api/workspaces/:id` | JWT | Update name, description, `topK`, `chunkSize` |
| `DELETE` | `/api/workspaces/:id` | JWT | Delete workspace, DB records & Chroma collection |
| `POST` | `/api/workspaces/:id/documents/upload` | JWT | Validate PDF (type, magic bytes, size) & index |
| `DELETE` | `/api/workspaces/:id/documents/:docId` | JWT | Delete document metadata & vector chunks |
| `POST` | `/api/workspaces/:id/chat` | JWT | Grounded Q&A returning `{ answer, citations }` |
| `DELETE` | `/api/workspaces/:id/chat` | JWT | Clear workspace chat history |
| `POST` | `/api/workspaces/:id/college/summary` | JWT | Generate structured summary (`college` mode) |
| `POST` | `/api/workspaces/:id/college/quiz` | JWT | Generate interactive MCQ quiz (`college` mode) |
| `POST` | `/api/workspaces/:id/research/extract` | JWT | Extract 5 structured paper fields (`research` mode) |
| `POST` | `/api/workspaces/:id/research/compare` | JWT | Compare 2+ papers side by side (`research` mode) |

### Python FastAPI RAG Service (`:8000`)
- `GET /health`
- `POST /ingest`
- `DELETE /workspaces/{workspace_id}/documents/{doc_id}`
- `DELETE /workspaces/{workspace_id}`
- `POST /query`
- `POST /college/summary`
- `POST /college/quiz`
- `POST /research/extract`
- `POST /research/compare`

---

## Testing

```bash
# 1. Python RAG unit tests (chunking, metadata, MMR, citations, refusal, Pydantic schemas)
cd rag-service && pytest -v

# 2. Express API tests (auth, workspace CRUD, upload validation, mocked RAG)
cd server && npm test

# 3. Full-stack Playwright E2E tests (both modes end-to-end)
cd eval/e2e && npx playwright test

# 4. RAG Evaluation Harness
python eval/run_eval.py
```

---

## Evaluation Results

Evaluated against 2 self-generated multi-page sample PDFs in [eval/data](eval/data/) across **15 College Q&A pairs**, **15 Research Q&A pairs**, and **5 out-of-scope refusal questions** using `all-MiniLM-L6-v2` + ChromaDB MMR (`top_k=5`) + `gemini-3.5-flash-lite` (see full breakdown in [eval/RESULTS.md](eval/RESULTS.md)):

| Mode | Q&A Pairs | Retrieval Hit-Rate@5 | Citation Correctness (Top-1) | Citation Correctness (Any Cited) | Answer Fact Match |
|---|---:|---:|---:|---:|---:|
| College Knowledge Assistant | 15 | 100.0% (15/15) | 93.3% (14/15) | 100.0% (15/15) | 100.0% (15/15) |
| Research Paper Intelligence | 15 | 100.0% (15/15) | 93.3% (14/15) | 100.0% (15/15) | 100.0% (15/15) |
| **Overall In-Scope** | **30** | **100.0% (30/30)** | **93.3% (28/30)** | **100.0% (30/30)** | **100.0% (30/30)** |

- **Out-of-Scope Refusal Accuracy:** **100.0% (5/5)** strictly returned `"I couldn't find this in your documents."` with `citations: []`.
