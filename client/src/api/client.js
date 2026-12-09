const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

const TOKEN_KEY = 'scholarrag_token';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = data?.error || data?.detail || `Request failed (${res.status})`;
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  // Auth
  register: (payload) =>
    request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => request('/api/auth/me'),

  // Workspaces
  listWorkspaces: () => request('/api/workspaces'),
  createWorkspace: (payload) =>
    request('/api/workspaces', { method: 'POST', body: JSON.stringify(payload) }),
  getWorkspace: (id) => request(`/api/workspaces/${id}`),
  updateWorkspace: (id, payload) =>
    request(`/api/workspaces/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteWorkspace: (id) => request(`/api/workspaces/${id}`, { method: 'DELETE' }),

  // Documents
  uploadPdfWithProgress: (workspaceId, file, { onUploadProgress, onProcessingStart } = {}) =>
    new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const formData = new FormData();
      formData.append('file', file);

      xhr.open('POST', `${API_BASE}/api/workspaces/${workspaceId}/documents/upload`);
      const token = getStoredToken();
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }

      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && onUploadProgress) {
          const pct = Math.round((evt.loaded / evt.total) * 100);
          onUploadProgress(pct);
          if (pct >= 100 && onProcessingStart) {
            onProcessingStart();
          }
        }
      };

      xhr.onload = () => {
        let data = {};
        try {
          data = JSON.parse(xhr.responseText || '{}');
        } catch {
          data = {};
        }
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(data);
        } else {
          reject(new Error(data?.error || `Upload failed (${xhr.status})`));
        }
      };

      xhr.onerror = () => reject(new Error('Network error while uploading PDF.'));
      xhr.send(formData);
    }),

  deleteDocument: (workspaceId, docId) =>
    request(`/api/workspaces/${workspaceId}/documents/${docId}`, { method: 'DELETE' }),

  // Chat (shared pipeline)
  askQuestion: (workspaceId, payload) =>
    request(`/api/workspaces/${workspaceId}/chat`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  clearChat: (workspaceId) =>
    request(`/api/workspaces/${workspaceId}/chat`, { method: 'DELETE' }),

  // College mode
  generateSummary: (workspaceId, payload) =>
    request(`/api/workspaces/${workspaceId}/college/summary`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  generateQuiz: (workspaceId, payload) =>
    request(`/api/workspaces/${workspaceId}/college/quiz`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Research mode
  extractPaper: (workspaceId, payload) =>
    request(`/api/workspaces/${workspaceId}/research/extract`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  comparePapers: (workspaceId, payload) =>
    request(`/api/workspaces/${workspaceId}/research/compare`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
