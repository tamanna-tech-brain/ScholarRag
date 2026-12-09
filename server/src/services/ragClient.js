const { getEnv } = require('../config/env');
const { AppError } = require('../middleware/errorHandler');

function createRagClient(baseUrl) {
  const rootUrl = (baseUrl || getEnv().ragServiceUrl).replace(/\/$/, '');

  async function requestJson(path, options = {}) {
    let response;
    try {
      response = await fetch(`${rootUrl}${path}`, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...(options.headers || {}),
        },
      });
    } catch (err) {
      throw new AppError(502, `RAG service unavailable: ${err.message}`);
    }

    const text = await response.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }

    if (!response.ok) {
      const detail = (data && (data.detail || data.error)) || text || 'RAG service error';
      const status = response.status >= 400 && response.status < 500 ? response.status : 502;
      throw new AppError(status, detail);
    }
    return data;
  }

  return {
    async health() {
      return requestJson('/health', { method: 'GET' });
    },

    async ingestPdf({ buffer, filename, workspaceId, docId, chunkSize, chunkOverlap }) {
      const form = new FormData();
      const blob = new Blob([buffer], { type: 'application/pdf' });
      form.append('file', blob, filename);
      form.append('workspace_id', workspaceId);
      form.append('doc_id', docId);
      form.append('filename', filename);
      if (chunkSize !== undefined && chunkSize !== null) {
        form.append('chunk_size', String(chunkSize));
      }
      if (chunkOverlap !== undefined && chunkOverlap !== null) {
        form.append('chunk_overlap', String(chunkOverlap));
      }

      let response;
      try {
        response = await fetch(`${rootUrl}/ingest`, {
          method: 'POST',
          body: form,
        });
      } catch (err) {
        throw new AppError(502, `RAG service unavailable during ingestion: ${err.message}`);
      }

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        const detail = (data && (data.detail || data.error)) || 'PDF ingestion failed';
        const status = response.status >= 400 && response.status < 500 ? response.status : 502;
        throw new AppError(status, detail);
      }
      return data;
    },

    async deleteDocument(workspaceId, docId) {
      return requestJson(`/workspaces/${encodeURIComponent(workspaceId)}/documents/${encodeURIComponent(docId)}`, {
        method: 'DELETE',
      });
    },

    async deleteWorkspace(workspaceId) {
      return requestJson(`/workspaces/${encodeURIComponent(workspaceId)}`, {
        method: 'DELETE',
      });
    },

    async query({ workspaceId, mode, question, topK, docIds, history }) {
      return requestJson('/query', {
        method: 'POST',
        body: JSON.stringify({
          workspace_id: workspaceId,
          mode,
          question,
          top_k: topK,
          doc_ids: docIds,
          history: history || [],
        }),
      });
    },

    async collegeSummary({ workspaceId, docIds, topic, topK }) {
      return requestJson('/college/summary', {
        method: 'POST',
        body: JSON.stringify({
          workspace_id: workspaceId,
          doc_ids: docIds,
          topic,
          top_k: topK,
        }),
      });
    },

    async collegeQuiz({ workspaceId, docIds, topic, numQuestions, difficulty, topK }) {
      return requestJson('/college/quiz', {
        method: 'POST',
        body: JSON.stringify({
          workspace_id: workspaceId,
          doc_ids: docIds,
          topic,
          num_questions: numQuestions,
          difficulty,
          top_k: topK,
        }),
      });
    },

    async researchExtract({ workspaceId, docId, filename, topK }) {
      return requestJson('/research/extract', {
        method: 'POST',
        body: JSON.stringify({
          workspace_id: workspaceId,
          doc_id: docId,
          filename,
          top_k: topK,
        }),
      });
    },

    async researchCompare({ workspaceId, docIds, aspect, topKPerPaper }) {
      return requestJson('/research/compare', {
        method: 'POST',
        body: JSON.stringify({
          workspace_id: workspaceId,
          doc_ids: docIds,
          aspect,
          top_k_per_paper: topKPerPaper,
        }),
      });
    },
  };
}

module.exports = { createRagClient };
