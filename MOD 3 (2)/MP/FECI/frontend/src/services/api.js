import axios from 'axios';

const API_BASE = '/api';

const api = axios.create({ baseURL: API_BASE });

export const candidatesAPI = {
  getAll:             ()             => api.get('/candidates'),
  getEligible:        ()             => api.get('/candidates/eligible'),
  sync:               ()             => api.post('/candidates/sync'),
  progress:           ()             => api.post('/candidates/progress'),
  getProgressionStatus: ()           => api.get('/candidates/progression-status'),
  getNextId:          (params)       => api.get('/candidates/next-id', { params }),
  add:                (data)         => api.post('/candidates', data),
  delete:             (id)           => api.delete(`/candidates/${id}`),
  seed:               ()             => api.post('/candidates/seed'),
  updateCertificates: (id, data)     => api.put(`/candidates/${id}/certificates`, data),
  getCertificates:    (id)           => api.get(`/candidates/${id}/certificates`),
  updateSign:         (id, data)     => api.put(`/candidates/${id}/sign`, data),
  updateRemarks:      (id, data)     => api.put(`/candidates/${id}/remarks`, data),
};

export const progressionAPI = {
  run:       () => api.post('/candidates/progress'),
  getStatus: () => api.get('/candidates/progression-status'),
};

export const certificatesAPI = {
  updateStatus:    (id, data) => api.put(`/candidates/${id}/certificates`, data),
  getForCandidate: (id)       => api.get(`/candidates/${id}/certificates`),
  updateSign:      (id, data) => api.put(`/candidates/${id}/sign`, data),
  updateRemarks:   (id, data) => api.put(`/candidates/${id}/remarks`, data),
};

export const processAPI = {
  run: () => api.post('/process'),
};

export const resultsAPI = {
  get: () => api.get('/results'),
};

export const applicantsAPI = {
  getShortlisted:    () => api.get('/applicants/shortlisted'),
  getDepartmentWise: () => api.get('/applicants/department-wise'),
  getCandidatePdfUrl: (candidateId, download = false) => {
    const cid = String(candidateId || '').trim();
    const encoded = encodeURIComponent(cid);
    return `${API_BASE}/applicants/shortlisted/pdf?candidate_id=${encoded}${download ? '&download=true' : ''}`;
  },
  getCandidatePdfBlob: async (candidateId) => {
    const cid = String(candidateId || '').trim();
    const safeCid = cid.replace(/::/g, '_').replace(/[\/\\]/g, '_');
    const baseCid = cid.includes('::') ? cid.split('::')[0] : cid;

    // 1. Try primary query endpoint with responseType: 'blob'
    try {
      const response = await api.get('/applicants/shortlisted/pdf', {
        params: { candidate_id: cid },
        responseType: 'blob',
      });
      if (response.data && (response.data.type === 'application/pdf' || response.data.size > 500)) {
        return response.data;
      }
    } catch (err) {
      console.warn('[PDF API] Primary shortlisted/pdf endpoint failed, trying baseCid...', err);
    }

    // 2. Fallback: Try with base candidate ID
    try {
      const response = await api.get('/applicants/shortlisted/pdf', {
        params: { candidate_id: baseCid },
        responseType: 'blob',
      });
      if (response.data && (response.data.type === 'application/pdf' || response.data.size > 500)) {
        return response.data;
      }
    } catch (err) {
      console.warn('[PDF API] Base ID query failed:', err);
    }

    // 3. Fallback: Pre-generated static PDF from Vite public folder
    const staticCandidates = [
      `/admission_forms/${safeCid}_admission_form.pdf`,
      `/admission_forms/${baseCid}_admission_form.pdf`,
    ];
    for (const staticUrl of staticCandidates) {
      try {
        const resp = await axios.get(staticUrl, { responseType: 'blob' });
        if (resp.data && resp.data.size > 500) {
          return resp.data;
        }
      } catch {
        // continue
      }
    }

    throw new Error('Could not load candidate admission PDF form.');
  },
};

export const interviewsAPI = {
  get:                          (params) => api.get('/interviews', { params }),
  getAttendance:                (params) => api.get('/interviews/attendance', { params }),
  updateMarks:                  (id, data) => api.put(`/interviews/${id}/marks`, data),
  batchUpdate:                  (updates) => api.post('/interviews/batch-marks', { updates }),
  updateInternalEvaluation:      (id, data) => api.put(`/interviews/${id}/internal-evaluation`, data),
  updateMemberEvaluation:        (id, member, data) => api.put(`/interviews/${id}/internal-evaluation/${member}`, data),
  batchUpdateInternalEvaluation: (updates, member) => api.post('/interviews/batch-internal-evaluation', { updates, member }),
};

export const meritRankingAPI = {
  get:          (params) => api.get('/merit-ranking', { params }),
  recalculate:  (data)   => api.post('/merit-ranking/recalculate', data),
  finalize:     ()       => api.post('/merit-ranking/finalize'),
  reset:        ()       => api.post('/merit-ranking/reset'),
  getConfig:    ()       => api.get('/merit-ranking/config'),
};

export const emailAPI = {
  sendAllEligible: () => api.post('/email/send-all-eligible'),
  sendCallLetter: (candidateId) => api.post('/email/send-call-letter', { candidate_id: candidateId }),
  sendAdminSchedule: (data) => api.post('/email/send-admin-schedule', data),
  getConfig: () => api.get('/email/config'),
  getHods: () => api.get('/email/hods'),
  updateHod: (dept, data) => api.put(`/email/hods/${dept}`, data),
  sendDeptListToHod: (data) => api.post('/email/director/send-dept-list-to-hod', data),
  sendAllListsToHods: () => api.post('/email/director/send-all-lists-to-hods'),
  broadcastDeptCandidates: (dept) => api.post('/email/hod/broadcast-dept-candidates', { department: dept }),
  getStatusOverview: () => api.get('/email/status-overview'),
};

export const consolidatedAPI = {
  getData: (department) => api.get('/consolidated-collection/data', { params: department ? { department } : {} }),
  getPdfBlob: async (department) => {
    const response = await api.get('/consolidated-collection/pdf', {
      params: { department: department || 'CSE' },
      responseType: 'blob',
    });
    return response.data;
  },
  getPdfUrl: (department, download = false) => {
    const dept = encodeURIComponent(department || 'CSE');
    return `${API_BASE_URL}/consolidated-collection/pdf?department=${dept}&download=${download}`;
  },
};

export const healthAPI = {
  check: () => api.get('/health'),
};

export const authAPI = {
  ssoExchange: (code) => api.post('/auth/sso-exchange', { code }),
  login: (data) => api.post('/auth/login', data),
  getRoles: () => api.get('/auth/roles'),
};

export default api;

