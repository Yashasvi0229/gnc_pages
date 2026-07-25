import axios from 'axios';
import toast from 'react-hot-toast';

/**
 * Axios instance for all backend calls.
 * Base URL points to the FastAPI backend. Vite dev proxy in vite.config.js
 * forwards /api to http://localhost:8000 during development.
 */
const api = axios.create({
  baseURL: '/api',
  timeout: 30_000,
  headers: { 'Content-Type': 'application/json' },
});

// Attach JWT from localStorage (spec 3.5 says httpOnly cookie OR secure localStorage)
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('gnc_access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle 401 -> redirect to login with session expired toast (spec 2.4)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    if (status === 401) {
      localStorage.removeItem('gnc_access_token');
      localStorage.removeItem('gnc_user');
      if (window.location.pathname !== '/login') {
        toast.error('Session expired. Please sign in again.');
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

// ============================================================================
// Auth endpoints (spec 3.5, 12.4)
// ============================================================================
export const authApi = {
  googleLogin: (idToken) => api.post('/auth/google', { id_token: idToken }),
  me: () => api.get('/users/me'),
  reconnectGmail: () => api.post('/auth/reconnect-gmail'),
  disconnectGmail: () => api.post('/auth/disconnect-gmail'),
  signOut: () => api.post('/auth/signout'),
};

// ============================================================================
// Dashboard (spec 4.5)
// ============================================================================
export const dashboardApi = {
  getStats: () => api.get('/dashboard/stats'),
};

// ============================================================================
// Invoices (spec 4.5, 5.5, 8.4, 9.4)
// ============================================================================
export const invoiceApi = {
  // GET /api/invoices?status=&client=&date_range=&search=&page=1&limit=10
  list: (params) => api.get('/invoices', { params }),
  get: (id) => api.get(`/invoices/${id}`),
  download: (id) =>
    api.get(`/invoices/${id}/download`, { responseType: 'blob' }),
  email: (id, payload) => api.post(`/invoices/${id}/email`, payload),
  duplicate: (id) => api.post(`/invoices/${id}/duplicate`),
  delete: (id) => api.delete(`/invoices/${id}`),
  // Bulk
  bulkDownload: (ids) =>
    api.post('/invoices/bulk-download', { ids }, { responseType: 'blob' }),
  exportCsv: (params) =>
    api.get('/invoices/export', { params, responseType: 'blob' }),
  // Search — Screen 3
  search: (payload) => api.post('/invoices/search', payload),
};

// ============================================================================
// Jobs — Processing Loader (spec 6.5)
// ============================================================================
export const jobApi = {
  get: (jobId) => api.get(`/jobs/${jobId}`),
  cancel: (jobId) => api.post(`/jobs/${jobId}/cancel`),
  // WebSocket URL helper
  wsUrl: (jobId) => {
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const host = window.location.host;
    return `${proto}://${host}/api/jobs/${jobId}/ws`;
  },
};

// ============================================================================
// Drafts — Review Screen (spec 7.8)
// ============================================================================
export const draftApi = {
  get: (draftId) => api.get(`/drafts/${draftId}`),
  patch: (draftId, patch) => api.patch(`/drafts/${draftId}`, patch),
  approve: (draftId) => api.post(`/drafts/${draftId}/approve`),
  reject: (draftId, reason) =>
    api.post(`/drafts/${draftId}/reject`, { reason }),
};

// ============================================================================
// Clients (spec 10.4)
// ============================================================================
export const clientApi = {
  list: (params) => api.get('/clients', { params }),
  get: (id) => api.get(`/clients/${id}`),
  create: (payload) => api.post('/clients', payload),
  update: (id, payload) => api.patch(`/clients/${id}`, payload),
  delete: (id) => api.delete(`/clients/${id}`),
  uploadTemplate: (id, formData) =>
    api.post(`/clients/${id}/template`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
};

// ============================================================================
// Billing Rules (spec 11.4)
// ============================================================================
export const rulesApi = {
  list: () => api.get('/rules'),
  create: (payload) => api.post('/rules', payload),
  update: (id, payload) => api.patch(`/rules/${id}`, payload),
  delete: (id) => api.delete(`/rules/${id}`),
  history: (id) => api.get(`/rules/${id}/history`),
  revert: (id, versionId) =>
    api.post(`/rules/${id}/revert`, { version_id: versionId }),
  importExcel: (formData) =>
    api.post('/rules/import', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
};

// ============================================================================
// User / Settings (spec 12.4)
// ============================================================================
export const userApi = {
  updateProfile: (payload) => api.patch('/users/me', payload),
  getSessions: () => api.get('/users/me/sessions'),
  revokeAllSessions: () => api.post('/users/me/sessions/revoke-all'),
  updateNotifications: (payload) =>
    api.patch('/users/me/notifications', payload),
  updatePreferences: (payload) => api.patch('/users/me/preferences', payload),
};

export default api;
