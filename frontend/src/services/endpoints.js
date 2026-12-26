import api, { extractFilenameFromHeader, triggerBlobDownload } from './api';

// --- Health ---
export const healthApi = {
  check: () => api.get('/health').then((r) => r.data),
};

// --- Auth & RBAC ---
export const authApi = {
  register: (payload) => api.post('/auth/register', payload).then((r) => r.data),
  login: (payload) => api.post('/auth/login', payload).then((r) => r.data),
  me: () => api.get('/auth/me').then((r) => r.data),
  adminStatus: () => api.get('/auth/admin/status').then((r) => r.data),
};

// --- Skills ---
export const skillsApi = {
  list: (params) => api.get('/skills', { params }).then((r) => r.data),
  getById: (id) => api.get(`/skills/${id}`).then((r) => r.data),
  create: (payload) => api.post('/skills', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/skills/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/skills/${id}`).then((r) => r.data),
  getMySkills: () => api.get('/users/me/skills').then((r) => r.data),
  addMySkills: (skillIds) => api.post('/users/me/skills', { skill_ids: skillIds }).then((r) => r.data),
  replaceMySkills: (skillIds) => api.put('/users/me/skills', { skill_ids: skillIds }).then((r) => r.data),
  removeMySkill: (skillId) => api.delete(`/users/me/skills/${skillId}`).then((r) => r.data),
};

// --- Gigs ---
export const gigsApi = {
  list: (params) => api.get('/gigs', { params }).then((r) => r.data),
  getById: (id) => api.get(`/gigs/${id}`).then((r) => r.data),
  create: (payload) => api.post('/gigs', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/gigs/${id}`, payload).then((r) => r.data),
  cancel: (id) => api.patch(`/gigs/${id}/cancel`).then((r) => r.data),
  remove: (id) => api.delete(`/gigs/${id}`).then((r) => r.data),
  addSkills: (id, skillIds) => api.post(`/gigs/${id}/skills`, { skill_ids: skillIds }).then((r) => r.data),
  replaceSkills: (id, skillIds) => api.put(`/gigs/${id}/skills`, { skill_ids: skillIds }).then((r) => r.data),
  removeSkill: (id, skillId) => api.delete(`/gigs/${id}/skills/${skillId}`).then((r) => r.data),
  uploadAttachment: (id, file) => {
    const form = new FormData();
    form.append('file', file);
    return api.post(`/gigs/${id}/attachment`, form).then((r) => r.data);
  },
  downloadAttachment: async (id, fallbackName = `gig-${id}-attachment`) => {
    const res = await api.get(`/gigs/${id}/attachment`, { responseType: 'blob' });
    const name = extractFilenameFromHeader(res.headers['content-disposition'], fallbackName);
    triggerBlobDownload(res.data, name);
    return name;
  },
  deleteAttachment: (id) => api.delete(`/gigs/${id}/attachment`).then((r) => r.data),
};

// --- Bids ---
export const bidsApi = {
  submit: (gigId, payload) => api.post(`/gigs/${gigId}/bids`, payload).then((r) => r.data),
  listForGig: (gigId, params) => api.get(`/gigs/${gigId}/bids`, { params }).then((r) => r.data),
  listMy: (params) => api.get('/bids/my', { params }).then((r) => r.data),
  listAll: (params) => api.get('/bids', { params }).then((r) => r.data),
  getById: (id) => api.get(`/bids/${id}`).then((r) => r.data),
  update: (id, payload) => api.put(`/bids/${id}`, payload).then((r) => r.data),
  withdraw: (id) => api.patch(`/bids/${id}/withdraw`).then((r) => r.data),
  remove: (id) => api.delete(`/bids/${id}`).then((r) => r.data),
  accept: (id) => api.patch(`/bids/${id}/accept`).then((r) => r.data),
  reject: (id) => api.patch(`/bids/${id}/reject`).then((r) => r.data),
};

// --- Contracts ---
export const contractsApi = {
  list: (params) => api.get('/contracts', { params }).then((r) => r.data),
  getById: (id) => api.get(`/contracts/${id}`).then((r) => r.data),
  update: (id, payload) => api.put(`/contracts/${id}`, payload).then((r) => r.data),
  updateStatus: (id, status) => api.patch(`/contracts/${id}/status`, { status }).then((r) => r.data),
  remove: (id) => api.delete(`/contracts/${id}`).then((r) => r.data),
  listFiles: (id) => api.get(`/contracts/${id}/files`).then((r) => r.data),
};

// --- Milestones ---
export const milestonesApi = {
  listForContract: (contractId, params) =>
    api.get(`/contracts/${contractId}/milestones`, { params }).then((r) => r.data),
  create: (contractId, payload) =>
    api.post(`/contracts/${contractId}/milestones`, payload).then((r) => r.data),
  getById: (id) => api.get(`/milestones/${id}`).then((r) => r.data),
  update: (id, payload) => api.put(`/milestones/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/milestones/${id}`).then((r) => r.data),
  submitLink: (id, deliverablePath) =>
    api.post(`/milestones/${id}/submit`, { deliverable_path: deliverablePath }).then((r) => r.data),
  uploadDeliverable: (id, file) => {
    const form = new FormData();
    form.append('file', file);
    return api.post(`/milestones/${id}/deliverable`, form).then((r) => r.data);
  },
  downloadDeliverable: async (id, fallbackName = `milestone-${id}-deliverable`) => {
    const res = await api.get(`/milestones/${id}/deliverable`, { responseType: 'blob' });
    const name = extractFilenameFromHeader(res.headers['content-disposition'], fallbackName);
    triggerBlobDownload(res.data, name);
    return name;
  },
  deleteDeliverable: (id) => api.delete(`/milestones/${id}/deliverable`).then((r) => r.data),
  approve: (id) => api.patch(`/milestones/${id}/approve`).then((r) => r.data),
  reject: (id) => api.patch(`/milestones/${id}/reject`).then((r) => r.data),
};

// --- Reviews ---
export const reviewsApi = {
  list: (params) => api.get('/reviews', { params }).then((r) => r.data),
  listForContract: (contractId) => api.get(`/contracts/${contractId}/reviews`).then((r) => r.data),
  listForUser: (userId, params) => api.get(`/users/${userId}/reviews`, { params }).then((r) => r.data),
  createForContract: (contractId, payload) =>
    api.post(`/contracts/${contractId}/reviews`, payload).then((r) => r.data),
  update: (id, payload) => api.put(`/reviews/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/reviews/${id}`).then((r) => r.data),
};

// --- Reports & CSV Stream Exports ---
export const reportsApi = {
  monthlyEarnings: (params) => api.get('/reports/earnings/monthly', { params }).then((r) => r.data),
  downloadMonthlyEarningsCsv: async ({ year, month, freelancerId }) => {
    const params = { year, month, format: 'csv', ...(freelancerId ? { freelancerId } : {}) };
    const res = await api.get('/reports/earnings/monthly', { params, responseType: 'blob' });
    const fallback = `monthly-earnings-${year}-${String(month).padStart(2, '0')}.csv`;
    const name = extractFilenameFromHeader(res.headers['content-disposition'], fallback);
    triggerBlobDownload(res.data, name);
    return name;
  },
  yearlyEarningsSummary: (params) => api.get('/reports/earnings/summary', { params }).then((r) => r.data),
  monthlyProjects: (params) => api.get('/reports/projects/monthly', { params }).then((r) => r.data),
  downloadMonthlyProjectsCsv: async ({ year, month }) => {
    const params = { year, month, format: 'csv' };
    const res = await api.get('/reports/projects/monthly', { params, responseType: 'blob' });
    const fallback = `monthly-projects-${year}-${String(month).padStart(2, '0')}.csv`;
    const name = extractFilenameFromHeader(res.headers['content-disposition'], fallback);
    triggerBlobDownload(res.data, name);
    return name;
  },
  adminOverview: (params) => api.get('/reports/admin/overview', { params }).then((r) => r.data),
  downloadAdminOverviewCsv: async ({ year, month }) => {
    const params = { year, month, format: 'csv' };
    const res = await api.get('/reports/admin/overview', { params, responseType: 'blob' });
    const fallback = `admin-top-freelancers-${year}-${String(month).padStart(2, '0')}.csv`;
    const name = extractFilenameFromHeader(res.headers['content-disposition'], fallback);
    triggerBlobDownload(res.data, name);
    return name;
  },
};
