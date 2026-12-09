/**
 * services/api.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Centralized API Client for POE-RP Backend.
 *
 * Automatically handles:
 *  - Base URL configuration (from VITE_API_BASE_URL or fallback to http://localhost:5000/api)
 *  - Authorization Bearer token attachment from storage
 *  - Content-Type handling
 *  - Consistent error parsing without leaking sensitive server traces
 */

export function getApiBaseUrl(): string {
  if (import.meta.env.VITE_API_BASE_URL) {
    return import.meta.env.VITE_API_BASE_URL;
  }
  if (typeof window !== 'undefined') {
    // If running over HTTPS or on an external domain / LAN IP, use same-origin /api
    // This prevents Mixed Content blocks, handles reverse proxies, and works on all mobile/external devices
    if (window.location.protocol === 'https:' || (window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1')) {
      return `${window.location.origin}/api`;
    }
  }
  return 'http://localhost:5000/api';
}

export const API_BASE_URL = getApiBaseUrl();

const TOKEN_STORAGE_KEY = 'PHD_AUTH_TOKEN_V1';

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setAuthToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

/**
 * Check if a JWT is expired or invalid without external libraries
 */
export function isAuthTokenExpired(token: string | null): boolean {
  if (!token || typeof token !== 'string') return true;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return true;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    const parsed = JSON.parse(jsonPayload);
    if (!parsed || !parsed.exp) return false;
    return parsed.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  code?: string;
  [key: string]: any;
}

/**
 * Pre-warm the backend if hosted on free tiers (like Render) that spin down on idle.
 */
let isWarmedUp = false;
export function warmUpBackend(): void {
  if (isWarmedUp || typeof window === 'undefined') return;
  isWarmedUp = true;
  const baseUrl = getApiBaseUrl();
  fetch(`${baseUrl}/health`).catch(() => {
    // Non-blocking pre-warm ping
  });
}

export async function apiRequest<T = any>(
  endpoint: string,
  options: RequestInit = {},
  retries: number = 2
): Promise<ApiResponse<T>> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  let token = getAuthToken();

  // If stored token is already expired, clear it
  if (token && isAuthTokenExpired(token)) {
    setAuthToken(null);
    token = null;
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('auth:expired', { detail: { reason: 'TOKEN_EXPIRED' } }));
    }
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let lastError: any = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        ...options,
        headers,
      });

      // Handle Render free tier cold-start gateway errors (502, 503, 504)
      if ([502, 503, 504].includes(response.status) && attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
        continue;
      }

      // Check if binary / PDF stream
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/pdf')) {
        const blob = await response.blob();
        return {
          success: response.ok,
          data: blob as any,
        };
      }

      const json = await response.json();

      // Intercept 401 / AUTHENTICATION_REQUIRED
      if (response.status === 401 || json.code === 'AUTHENTICATION_REQUIRED') {
        setAuthToken(null);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('auth:expired', { detail: json }));
        }
      }

      return json;
    } catch (err: any) {
      lastError = err;
      const isNetworkErr =
        err?.name === 'TypeError' ||
        String(err?.message || '').toLowerCase().includes('fetch') ||
        String(err?.message || '').toLowerCase().includes('network');

      if (isNetworkErr && attempt < retries) {
        // Wait and retry automatically (e.g. while Render spins up)
        await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
        continue;
      }
      break;
    }
  }

  const isNetworkFailure =
    lastError?.name === 'TypeError' ||
    String(lastError?.message || '').toLowerCase().includes('fetch') ||
    String(lastError?.message || '').toLowerCase().includes('network');

  return {
    success: false,
    error: isNetworkFailure
      ? 'Connecting to server... Please wait a few seconds and try again (server waking up).'
      : (lastError?.message || 'Network request failed. Please check backend connectivity.'),
  };
}

// ── Auth APIs ─────────────────────────────────────────────────────────────────
export const authApi = {
  exchangeSsoCode: (code: string) =>
    apiRequest('/auth/sso-exchange', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  adminLogin: (username: string, pass: string, role?: string) =>
    apiRequest('/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify({ username, password: pass, role }),
    }),

  candidateLogin: (applicationId: string, pass: string) =>
    apiRequest('/auth/candidate/login', {
      method: 'POST',
      body: JSON.stringify({ applicationId, password: pass }),
    }),

  verifyToken: () =>
    apiRequest('/auth/verify', {
      method: 'POST',
    }),

  candidateChangePassword: (currentPassword: string, newPassword: string) =>
    apiRequest('/auth/candidate/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  candidateTokenLogin: (token: string) =>
    apiRequest('/auth/candidate/access-token', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }),
};


// ── Timetable Scheduling APIs ─────────────────────────────────────────────────
export const schedulingApi = {
  getTimetable: () => apiRequest('/scheduling/timetable', { method: 'GET' }),
  generateTimetable: (config?: any, replaceApproved?: boolean) =>
    apiRequest('/scheduling/generate', {
      method: 'POST',
      body: JSON.stringify({ config, replaceApproved }),
    }),
  publishTimetable: () => apiRequest('/scheduling/publish', { method: 'POST' }),
  unpublishAndAmend: (reason: string) =>
    apiRequest('/scheduling/unpublish-amend', {
      method: 'POST',
      body: JSON.stringify({ amendmentReason: reason }),
    }),
};

// ── Question Paper APIs ───────────────────────────────────────────────────────
export const questionPaperApi = {
  getAllPapers: () => apiRequest('/question-papers', { method: 'GET' }),
  getDepartmentPaper: (deptId: number) =>
    apiRequest(`/question-papers/${deptId}`, { method: 'GET' }),
  addQuestion: (deptId: number, questionData: any) =>
    apiRequest(`/question-papers/${deptId}/questions`, {
      method: 'POST',
      body: JSON.stringify(questionData),
    }),
  updateQuestion: (deptId: number, questionId: number, updateData: any) =>
    apiRequest(`/question-papers/${deptId}/questions/${questionId}`, {
      method: 'PUT',
      body: JSON.stringify(updateData),
    }),
  validateAndSeal: (deptId: number) =>
    apiRequest(`/question-papers/${deptId}/validate`, { method: 'POST' }),
  finalizePaper: (deptId: number | string) =>
    apiRequest(`/question-papers/${deptId}/finalize`, { method: 'POST' }),
  transferToDirector: (deptId: string = 'ALL') =>
    apiRequest('/question-papers/transfer-to-director', { method: 'POST', body: JSON.stringify({ deptId }) }),
  unsendTransferToDirector: (deptId?: string, reason?: string) =>
    apiRequest('/question-papers/unsend-transfer', { method: 'POST', body: JSON.stringify({ deptId, reason }) }),
  releaseToDeans: (sessionId: string, isEmergencyOverride = false, overrideReason?: string) =>
    apiRequest('/question-papers/release-to-deans', {
      method: 'POST',
      body: JSON.stringify({ sessionId, isEmergencyOverride, overrideReason }),
    }),
  unsendReleaseToDeans: (sessionId: string, reason?: string) =>
    apiRequest('/question-papers/unsend-release', {
      method: 'POST',
      body: JSON.stringify({ sessionId, reason }),
    }),
  forwardToDept: (sessionId: string, isEmergencyOverride = false, overrideReason?: string) =>
    apiRequest('/question-papers/forward-to-dept', {
      method: 'POST',
      body: JSON.stringify({ sessionId, isEmergencyOverride, overrideReason }),
    }),
  unsendForwardToDept: (sessionId: string, reason?: string) =>
    apiRequest('/question-papers/unsend-forward', {
      method: 'POST',
      body: JSON.stringify({ sessionId, reason }),
    }),
  getWorkflowStatus: () =>
    apiRequest('/question-papers/workflow/status', { method: 'GET' }),
  getDistributionAudit: (params?: any) => {
    const q = params ? '?' + new URLSearchParams(params).toString() : '';
    return apiRequest(`/question-papers/workflow/audit${q}`, { method: 'GET' });
  },
  getSafePaperView: (deptId: string | number, sessionId?: string) => {
    const q = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : '';
    return apiRequest(`/question-papers/safe-view/${deptId}${q}`, { method: 'GET' });
  },
  getBankAnalytics: (candidateCount = 10) =>
    apiRequest(`/question-papers/bank/analytics?candidateCount=${candidateCount}`, { method: 'GET' }),
  getSessionsOverview: () =>
    apiRequest('/question-papers/sessions/overview', { method: 'GET' }),
  getSessionPaper: (sessionSlotKey: string) =>
    apiRequest(`/question-papers/sessions/${sessionSlotKey}`, { method: 'GET' }),
  generateSessionPaper: (sessionSlotKey: string) =>
    apiRequest(`/question-papers/sessions/${sessionSlotKey}/generate`, { method: 'POST' }),
  regenerateSessionPaper: (sessionSlotKey: string) =>
    apiRequest(`/question-papers/sessions/${sessionSlotKey}/regenerate`, { method: 'POST' }),
};

// ── Exam Conduction & Session APIs ────────────────────────────────────────────
export const conductionApi = {
  initializeSessions: () =>
    apiRequest('/conduction/sessions/initialize', { method: 'POST' }),
  getAllSessions: () =>
    apiRequest('/conduction/sessions', { method: 'GET' }),
  openSession: (sessionId: string, isEmergencyOverride = false, overrideReason?: string) =>
    apiRequest(`/conduction/sessions/${sessionId}/open`, {
      method: 'POST',
      body: JSON.stringify({ isEmergencyOverride, overrideReason }),
    }),
  closeSession: (sessionId: string) =>
    apiRequest(`/conduction/sessions/${sessionId}/close`, { method: 'POST' }),
  getSessionAttendance: (sessionId: string) =>
    apiRequest(`/conduction/sessions/${encodeURIComponent(sessionId)}/attendance`, { method: 'GET' }),
  saveSessionAttendance: (
    sessionId: string,
    data: { candidateAppId?: string; status?: string; records?: { candidateAppId: string; status: string }[] }
  ) =>
    apiRequest(`/conduction/sessions/${encodeURIComponent(sessionId)}/attendance`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Examination Forwarding Workflow
  getExaminationWorkflow: () =>
    apiRequest('/conduction/examination-workflow', { method: 'GET' }),
  getDepartmentExamDetails: (deptCode: string) =>
    apiRequest(`/conduction/examination-workflow/${encodeURIComponent(deptCode)}`, { method: 'GET' }),
  forwardExamToDean: (departmentCodes: string | string[]) =>
    apiRequest('/conduction/examination-workflow/forward-to-dean', {
      method: 'POST',
      body: JSON.stringify({
        departmentCodes: Array.isArray(departmentCodes) ? departmentCodes : [departmentCodes],
      }),
    }),
  forwardExamToHod: (departmentCode: string) =>
    apiRequest('/conduction/examination-workflow/forward-to-hod', {
      method: 'POST',
      body: JSON.stringify({ departmentCode }),
    }),
  forwardExamToDeptIncharge: (departmentCode: string) =>
    apiRequest('/conduction/examination-workflow/forward-to-incharge', {
      method: 'POST',
      body: JSON.stringify({ departmentCode }),
    }),
};

// ── Candidate Exam APIs ───────────────────────────────────────────────────────
export const studentExamApi = {
  getAvailableSession: () =>
    apiRequest('/student/exam/available-session', { method: 'GET' }),
  startOrResumeExam: (sessionId?: string) =>
    apiRequest('/student/exam/start-or-resume', {
      method: 'POST',
      body: sessionId ? JSON.stringify({ sessionId }) : undefined,
    }),
  saveAnswer: (attemptId: string, questionId: number, selectedOption: string) =>
    apiRequest(`/student/exam/attempts/${attemptId}/answers`, {
      method: 'POST',
      body: JSON.stringify({ questionId, selectedOption }),
    }),
  submitExam: (attemptId: string, answers?: Record<number, string>) =>
    apiRequest(`/student/exam/attempts/${attemptId}/submit`, {
      method: 'POST',
      body: JSON.stringify({ answers }),
    }),
  getAttemptStatus: (attemptId: string) =>
    apiRequest(`/student/exam/attempts/${attemptId}/status`, { method: 'GET' }),
};

// ── Result Management & Verification APIs ─────────────────────────────────────
export const resultApi = {
  getPendingEvaluations: () =>
    apiRequest('/results/evaluations/pending', { method: 'GET' }),
  getAllEvaluations: (deptId?: number) =>
    apiRequest(`/results/evaluations/pending?all=true${deptId ? `&departmentId=${deptId}` : ''}`, { method: 'GET' }),
  getEvaluationDetails: (evaluationId: string) =>
    apiRequest(`/results/evaluations/${evaluationId}`, { method: 'GET' }),
  saveDraftEvaluation: (evaluationId: string, data: any) =>
    apiRequest(`/results/evaluations/${evaluationId}/draft`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  finalizeEvaluation: (evaluationId: string, notes?: string, candidateAppId?: string) =>
    apiRequest(`/results/evaluations/${evaluationId}/finalize`, {
      method: 'POST',
      body: JSON.stringify({ notes, candidateAppId }),
    }),
  verifyEvaluation: (evaluationId: string, remarks?: string, candidateAppId?: string) =>
    apiRequest(`/results/evaluations/${evaluationId}/verify`, {
      method: 'POST',
      body: JSON.stringify({ remarks, candidateAppId }),
    }),
  correctEvaluation: (evaluationId: string, justification: string) =>
    apiRequest(`/results/evaluations/${evaluationId}/correct`, {
      method: 'POST',
      body: JSON.stringify({ justification }),
    }),
  processResults: (candidateAppId?: string) =>
    apiRequest('/results/process', {
      method: 'POST',
      body: JSON.stringify({ candidateAppId }),
    }),
  unprocessResult: (candidateAppId: string) =>
    apiRequest('/results/unprocess', {
      method: 'POST',
      body: JSON.stringify({ candidateAppId }),
    }),
  getWorkflowState: () =>
    apiRequest('/results/workflow-state', { method: 'GET' }),
  markEvaluationsReady: (notes?: string) =>
    apiRequest('/results/mark-ready', {
      method: 'POST',
      body: JSON.stringify({ notes }),
    }),
  getConsolidatedReview: (departments?: string[]) => {
    const qs = departments && departments.length > 0 ? `?departments=${encodeURIComponent(departments.join(','))}` : '';
    return apiRequest(`/results/consolidated-review${qs}`, { method: 'GET' });
  },
  checkReadiness: () =>
    apiRequest('/results/readiness', { method: 'GET' }),
  getAllDepartmentSummaries: () =>
    apiRequest('/results/departments', { method: 'GET' }),
  getDepartmentClearedResults: (deptCode: string) =>
    apiRequest(`/results/departments/${encodeURIComponent(deptCode)}/cleared`, { method: 'GET' }),
  getDepartmentCompleteResults: (deptCode: string) =>
    apiRequest(`/results/departments/${encodeURIComponent(deptCode)}/complete`, { method: 'GET' }),
  publishFinalResults: (
    approvalNote?: string,
    departments?: string[],
    options?: { departmentCode?: string; examination?: string }
  ) =>
    apiRequest('/results/publish', {
      method: 'POST',
      body: JSON.stringify({
        approvalNote,
        departments: options?.departmentCode ? [options.departmentCode] : departments,
        departmentCode: options?.departmentCode,
        examination: options?.examination || 'Ph.D. Entrance Examination',
      }),
    }),
  unpublishResults: (reason: string, candidateAppIds?: string[], departmentCode?: string) =>
    apiRequest('/results/unpublish', {
      method: 'POST',
      body: JSON.stringify({ reason, candidateAppIds, departmentCode }),
    }),
  getPublishedCandidates: () =>
    apiRequest('/results/published-candidates', { method: 'GET' }),
  getCanExamMarks: (params: { page?: number; limit?: number; dept_code?: string; search?: string } = {}) => {
    const query = new URLSearchParams();
    if (params.page) query.append('page', String(params.page));
    if (params.limit) query.append('limit', String(params.limit));
    if (params.dept_code) query.append('dept_code', params.dept_code);
    if (params.search) query.append('search', params.search);
    return apiRequest(`/results/can-exam-marks?${query.toString()}`, { method: 'GET' });
  },
  downloadConsolidatedPdf: async (dept?: string) => {
    const baseUrl = getApiBaseUrl();
    const query = dept && dept !== 'ALL' ? `?dept=${encodeURIComponent(dept)}` : '';
    const url = `${baseUrl}/results/consolidated-pdf${query}`;
    const token = getAuthToken();
    const res = await fetch(url, {
      headers: {
        Authorization: token ? `Bearer ${token}` : '',
      },
    });
    if (!res.ok) {
      let errMsg = 'Failed to download consolidated PDF.';
      try {
        const errJson = await res.json();
        errMsg = errJson.error || errJson.message || errMsg;
      } catch {
        errMsg = `HTTP ${res.status}: ${res.statusText || errMsg}`;
      }
      throw new Error(errMsg);
    }
    return res.blob();
  },
  downloadClearedCandidatesExcel: async (dept?: string) => {
    const baseUrl = getApiBaseUrl();
    const query = dept && dept !== 'ALL' ? `?dept=${encodeURIComponent(dept)}` : '';
    const url = `${baseUrl}/results/cleared-excel${query}`;
    const token = getAuthToken();
    const res = await fetch(url, {
      headers: {
        Authorization: token ? `Bearer ${token}` : '',
      },
    });
    if (!res.ok) {
      let errMsg = 'Failed to download cleared candidates Excel sheet.';
      try {
        const errJson = await res.json();
        errMsg = errJson.error || errJson.message || errMsg;
      } catch {
        errMsg = `HTTP ${res.status}: ${res.statusText || errMsg}`;
      }
      throw new Error(errMsg);
    }
    return res.blob();
  },
  getClearedCandidatesJson: (dept?: string) => {
    const query = dept && dept !== 'ALL' ? `?format=json&dept=${encodeURIComponent(dept)}` : '?format=json';
    return apiRequest(`/results/cleared-excel${query}`, { method: 'GET' });
  },
  uploadClearedCandidatesExcel: (payload: { csvText?: string; candidates?: any[] }) =>
    apiRequest('/results/upload-cleared-excel', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getCandidatePublishedResult: () =>
    apiRequest('/student/results/my-result', { method: 'GET' }),
  downloadScorecardPdf: async () => {
    const baseUrl = getApiBaseUrl();
    const url = `${baseUrl}/student/results/scorecard-pdf`;
    const token = getAuthToken();
    const res = await fetch(url, {
      headers: {
        Authorization: token ? `Bearer ${token}` : '',
      },
    });
    if (!res.ok) {
      let errMsg = 'Scorecard PDF is not available.';
      try {
        const errJson = await res.json();
        errMsg = errJson.error || errJson.message || errMsg;
      } catch {
        errMsg = `HTTP ${res.status}: ${res.statusText || errMsg}`;
      }
      throw new Error(errMsg);
    }
    return res.blob();
  },
  getCandidatesWritten: (department?: string, search?: string) => {
    const params = new URLSearchParams();
    if (department && department !== 'ALL') params.append('department', department);
    if (search && search.trim()) params.append('search', search.trim());
    const qs = params.toString();
    return apiRequest(`/results/candidates-written${qs ? `?${qs}` : ''}`, { method: 'GET' });
  },
  downloadCandidatesWrittenPdf: async (department?: string) => {
    const baseUrl = getApiBaseUrl();
    const params = new URLSearchParams();
    if (department && department !== 'ALL') params.append('department', department);
    const qs = params.toString();
    const url = `${baseUrl}/results/candidates-written/pdf${qs ? `?${qs}` : ''}`;
    const token = getAuthToken();
    const res = await fetch(url, {
      headers: {
        Authorization: token ? `Bearer ${token}` : '',
      },
    });
    if (!res.ok) {
      let errMsg = 'Attended Candidates PDF download failed.';
      try {
        const errJson = await res.json();
        errMsg = errJson.error || errJson.message || errMsg;
      } catch {
        errMsg = `HTTP ${res.status}: ${res.statusText || errMsg}`;
      }
      throw new Error(errMsg);
    }
    return res.blob();
  },
};

// ── Admission / Applicant APIs ────────────────────────────────────────────────
export const admissionApi = {
  getEligibleApplicants: (department?: string) =>
    apiRequest(`/admission/applicants?eligibleOnly=true${department ? `&department=${encodeURIComponent(department)}` : ''}`, {
      method: 'GET',
    }),
  getEligibleCandidates: (department?: string) =>
    apiRequest(`/admission/eligible-candidates${department ? `?department=${encodeURIComponent(department)}` : ''}`, {
      method: 'GET',
    }),
  getCount: () => apiRequest('/admission/count', { method: 'GET' }),
  getSchema: () => apiRequest('/admission/schema', { method: 'GET' }),
};

// ── Hall Ticket & QR Verification APIs ─────────────────────────────────────────
export const hallTicketApi = {
  syncEligibleCandidates: (revision?: number) =>
    apiRequest('/hall-tickets/sync', {
      method: 'POST',
      body: JSON.stringify({ revision }),
    }),

  generateTickets: (dispatchNotifications: boolean = false, revision?: number) =>
    apiRequest('/hall-tickets/generate', {
      method: 'POST',
      body: JSON.stringify({ dispatchNotifications, revision }),
    }),

  dispatchNotifications: (channel: 'EMAIL' | 'WHATSAPP', revision?: number, retryOnly: boolean = false, portalUrl?: string, forceResend: boolean = true) =>
    apiRequest('/hall-tickets/dispatch-notifications', {
      method: 'POST',
      body: JSON.stringify({ channel, revision, retryOnly, portalUrl, forceResend }),
    }),

  getSummary: () =>
    apiRequest('/hall-tickets/summary', {
      method: 'GET',
    }),

  getAllTickets: (params: { appId?: string; departmentCode?: string; status?: string } = {}) => {
    const query = new URLSearchParams();
    if (params.appId) query.append('appId', params.appId);
    if (params.departmentCode) query.append('departmentCode', params.departmentCode);
    if (params.status) query.append('status', params.status);
    return apiRequest(`/hall-tickets?${query.toString()}`, {
      method: 'GET',
    });
  },

  downloadPdf: async (hallTicketNumber: string) => {
    const baseUrl = getApiBaseUrl();
    const url = `${baseUrl}/hall-tickets/${encodeURIComponent(hallTicketNumber)}/pdf`;
    const token = getAuthToken();
    const res = await fetch(url, {
      headers: {
        Authorization: token ? `Bearer ${token}` : '',
      },
    });
    if (!res.ok) {
      let errMsg = 'Failed to download hall ticket PDF.';
      try {
        const errJson = await res.json();
        errMsg = errJson.error || errJson.message || errMsg;
      } catch {
        errMsg = `HTTP ${res.status}: ${res.statusText || errMsg}`;
      }
      throw new Error(errMsg);
    }
    return res.blob();
  },

  verifyToken: (token: string) =>
    apiRequest(`/hall-tickets/verify/${encodeURIComponent(token)}`, {
      method: 'GET',
    }),

  revokeTicket: (hallTicketNumber: string, reason?: string) =>
    apiRequest(`/hall-tickets/${encodeURIComponent(hallTicketNumber)}/revoke`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  retryNotifications: (channel: 'EMAIL' | 'WHATSAPP' = 'EMAIL', timetableRevision?: number) =>
    apiRequest('/hall-tickets/retry-notifications', {
      method: 'POST',
      body: JSON.stringify({ channel, timetableRevision }),
    }),

  sendTestEmail: (testEmail: string, appId?: string, revision?: number, portalUrl?: string) =>
    apiRequest('/hall-tickets/test-email', {
      method: 'POST',
      body: JSON.stringify({ testEmail, appId, revision, portalUrl }),
    }),

  resendNotification: (appId: string, reason?: string, channel: 'EMAIL' | 'WHATSAPP' = 'EMAIL', revision?: number, portalUrl?: string) =>
    apiRequest('/hall-tickets/resend-notification', {
      method: 'POST',
      body: JSON.stringify({ appId, reason, channel, revision, portalUrl }),
    }),

  resendAllNotifications: (timetableRevision?: number, portalUrl?: string) =>
    apiRequest('/hall-tickets/resend-all', {
      method: 'POST',
      body: JSON.stringify({ timetableRevision, portalUrl }),
    }),

  getLatestDispatchStatus: () =>
    apiRequest('/hall-tickets/dispatch-status/latest', {
      method: 'GET',
    }),

  getDispatchStatus: (jobId: string) =>
    apiRequest(`/hall-tickets/dispatch-status/${encodeURIComponent(jobId)}`, {
      method: 'GET',
    }),

  testSmtpConnection: () =>
    apiRequest('/hall-tickets/test-smtp', {
      method: 'GET',
    }),
};

export const settingsApi = {
  getSettings: () => apiRequest('/settings', { method: 'GET' }),
  updateExamSettings: (data: {
    defaultDuration: string;
    morningStart: string;
    morningEnd: string;
    afternoonStart: string;
    afternoonEnd: string;
  }) =>
    apiRequest('/settings/exam', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  updateSystemSettings: (data: {
    academicYear: string;
    institutionName: string;
    portalTitle: string;
  }) =>
    apiRequest('/settings/system', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
};

export const reminderApi = {
  getAllReminders: () =>
    apiRequest('/reminders', { method: 'GET' }),
  getSessionReminders: (sessionId: string) =>
    apiRequest(`/reminders/${encodeURIComponent(sessionId)}`, { method: 'GET' }),
};




