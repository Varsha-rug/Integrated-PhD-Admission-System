const API_BASE = '/api';

class ApiClient {
    static getToken() {
        return localStorage.getItem('access_token');
    }

    static setToken(token) {
        localStorage.setItem('access_token', token);
    }

    static clearToken() {
        localStorage.removeItem('access_token');
        localStorage.removeItem('applicant_id');
        localStorage.removeItem('applicant_name');
        localStorage.removeItem('user_email');
    }

    static getHeaders(isJson = true, isAdmin = false) {
        const headers = {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache'
        };
        if (isJson) {
            headers['Content-Type'] = 'application/json';
        }
        const token = isAdmin
            ? localStorage.getItem('admin_access_token')
            : this.getToken();
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }
        return headers;
    }

    static async request(endpoint, method = 'GET', data = null, isJson = true) {
        const sep = endpoint.includes('?') ? '&' : '?';
        const finalEndpoint = method.toUpperCase() === 'GET'
            ? `${endpoint}${sep}_t=${Date.now()}`
            : endpoint;
        const url = `${API_BASE}${finalEndpoint}`;
        const isAdmin = endpoint.startsWith('/admin');
        const options = {
            method,
            headers: this.getHeaders(isJson, isAdmin),
            cache: 'no-store'
        };

        if (data) {
            if (isJson) {
                options.body = JSON.stringify(data);
            } else {
                options.body = data; // FormData
            }
        }

        try {
            const response = await fetch(url, options);
            let responseData;
            const contentType = response.headers.get('content-type') || '';
            
            if (contentType.includes('application/json')) {
                responseData = await response.json();
            } else {
                const text = await response.text();
                responseData = { detail: text || `Server error (${response.status} ${response.statusText})` };
            }
            
            if (!response.ok) {
                let errorMessage = responseData.detail;
                if (typeof errorMessage === 'object') {
                    errorMessage = JSON.stringify(errorMessage);
                }
                throw new Error(errorMessage || `Request failed with status ${response.status}`);
            }
            return responseData;
        } catch (error) {
            console.error(`API Error [${method} ${endpoint}]:`, error);
            throw error;
        }
    }

    // Auth
    static register(data) {
        return this.request('/auth/register', 'POST', data);
    }

    static login(data) {
        return this.request('/auth/login', 'POST', data);
    }

    static getMe() {
        return this.request('/applicants/me', 'GET');
    }

    // Departments
    static getDepartments() {
        return this.request('/departments', 'GET');
    }

    static getEligibleDepartments() {
        return this.request('/departments/eligible', 'GET');
    }

    // Applications
    static createApplication(department_code) {
        return this.request('/applications', 'POST', { department_code });
    }

    static getApplications() {
        return this.request('/applications', 'GET');
    }

    static getApplicationById(application_id) {
        return this.request(`/applications/${application_id}`, 'GET');
    }

    // Documents
    static uploadDocument(formData) {
        return this.request('/documents/upload', 'POST', formData, false);
    }

    static getVerificationStatus(application_id) {
        return this.request(`/verification/${application_id}`, 'GET');
    }

    // Payments
    static processPayment(application_id, payment_method) {
        return this.request('/payments/process', 'POST', { application_id, payment_method });
    }

    static getPayment(application_id) {
        return this.request(`/payments/${application_id}`, 'GET');
    }

    // Academic Marks
    static saveAcademicMarks(data) {
        return this.request('/applicants/academic-marks', 'POST', data);
    }

    // Applicant Profile
    static saveProfile(data) {
        return this.request('/applicants/profile', 'PUT', data);
    }

    static updateRegistrationStage(stage) {
        return this.request('/applicants/stage', 'POST', { stage });
    }

    // Dynamic Document Checklist — returns full response with summary + checklist array
    static getDocumentChecklist(application_id) {
        return this.request(`/documents/checklist/${application_id}`, 'GET');
    }

    // Entrance Examination & Interview
    static getEntranceInterviewSummary(application_id) {
        return this.request(`/applications/${application_id}/entrance-interview`, 'GET');
    }

    // Entrance Examination Payment & Receipts
    static processEntranceExamPayment(application_id, payment_method) {
        return this.request('/payments/entrance-exam', 'POST', { application_id, payment_method });
    }

    static getEntranceExamReceiptUrl(application_id) {
        const token = this.getToken();
        return `${API_BASE}/receipts/entrance-exam/${application_id}${token ? `?token=${encodeURIComponent(token)}` : ''}`;
    }

    static getDocumentFileUrl(document_id) {
        const token = this.getToken() || localStorage.getItem('admin_access_token');
        return `${API_BASE}/documents/file/${document_id}${token ? `?token=${encodeURIComponent(token)}` : ''}`;
    }

    // Receipt URL
    static getReceiptDownloadUrl(application_id) {
        const token = this.getToken();
        return `${API_BASE}/receipts/${application_id}${token ? `?token=${encodeURIComponent(token)}` : ''}`;
    }

    // Admission Form Download URL
    static getAdmissionFormDownloadUrl(application_id) {
        return `${API_BASE}/applications/${application_id}/admission-form`;
    }

    // Admin API Methods
    static adminLogin(data) {
        return this.request('/auth/admin-login', 'POST', data);
    }

    static getAdminApplications() {
        return this.request('/admin/applications', 'GET');
    }

    static getAdminApplicationById(application_id) {
        return this.request(`/admin/applications/${application_id}`, 'GET');
    }

    static updateAdminEntranceInterview(application_id, data) {
        return this.request(`/admin/applications/${application_id}/entrance-interview`, 'PUT', data);
    }

    // Scrutiny & Department-wise Eligibility
    static getScrutinyCandidates() {
        return this.request('/admin/scrutiny', 'GET');
    }

    static saveScrutinyDecision(data) {
        return this.request('/admin/scrutiny/decision', 'POST', data);
    }

    static getEligibleCandidates(department_code = '') {
        const query = department_code ? `?department_code=${encodeURIComponent(department_code)}` : '';
        return this.request(`/departments/eligible-candidates${query}`, 'GET');
    }

    // Admin view: ALL eligible candidates (incl. unpublished) for the Publish workflow
    static getAdminEligibleCandidates(department_code = '') {
        const query = department_code ? `?department_code=${encodeURIComponent(department_code)}` : '';
        return this.request(`/admin/eligible-candidates${query}`, 'GET');
    }

    static updateEligibleCandidate(dept_id, data) {
        return this.request(`/admin/eligible-candidates/${encodeURIComponent(dept_id)}`, 'PUT', data);
    }

    // Batch Interested Departments
    static applyInterestedDepartments(department_codes) {
        return this.request('/applications/interested', 'POST', { department_codes });
    }

    // Publishing Eligible Lists
    static publishEligibleList(department_code, publish) {
        return this.request('/admin/publish-eligible-list', 'POST', { department_code, publish });
    }

    static getPublishedDepartments() {
        return this.request('/departments/published-departments', 'GET');
    }

    static getAdminEligibleCandidatesPdfUrl(department_code) {
        const token = localStorage.getItem('admin_access_token');
        return `${API_BASE}/admin/eligible-candidates/pdf?department_code=${encodeURIComponent(department_code)}${token ? `&token=${encodeURIComponent(token)}` : ''}`;
    }

    static getCandidateEligibleCandidatesPdfUrl(department_code) {
        const token = this.getToken();
        return `${API_BASE}/applications/eligible-candidates/pdf?department_code=${encodeURIComponent(department_code)}${token ? `&token=${encodeURIComponent(token)}` : ''}`;
    }

    // Research Director Candidate Details
    static getRdCandidateDetails(identifier) {
        return this.request(`/admin/rd/candidate/${encodeURIComponent(identifier)}`, 'GET');
    }

    // Research Director: ALL submitted applicants (uses existing scrutiny endpoint)
    static getRdAllApplicants() {
        return this.request('/admin/scrutiny', 'GET');
    }

    // Associate Dean: only forwarded-to-AD candidates for their faculty group
    static getAdForwardedCandidates() {
        return this.request('/admin/ad/forwarded-candidates', 'GET');
    }

    // Department/Admission In-charge: only forwarded-to-DI candidates for their department
    static getDicForwardedCandidates() {
        return this.request('/admin/dic/forwarded-candidates', 'GET');
    }

    // Workflow actions
    static forwardToAd(application_id, remarks) {
        return this.request('/admin/forward-to-ad', 'POST', { application_id, remarks: remarks || '' });
    }

    static forwardToDi(application_id, remarks) {
        return this.request('/admin/forward-to-di', 'POST', { application_id, remarks: remarks || '' });
    }

    static forwardAllToAd(department_code, remarks) {
        return this.request('/admin/forward-all-to-ad', 'POST', { department_code: department_code || '', remarks: remarks || '' });
    }

    static forwardAllToDi(department_code, remarks) {
        return this.request('/admin/forward-all-to-di', 'POST', { department_code: department_code || '', remarks: remarks || '' });
    }

    static submitDicDecision(application_id, decision, remarks) {
        return this.request('/admin/department-incharge-decision', 'POST', { application_id, decision, remarks: remarks || '' });
    }

    static submitFinalApproval(application_id, remarks) {
        return this.request('/admin/final-approval', 'POST', { application_id, remarks: remarks || '' });
    }

    // Single Sign-On (SSO) to POE-RP Examination Module
    static async requestSsoCode(examId = 'PHD_ENTRANCE_2026_27') {
        const token = localStorage.getItem('admin_access_token') || localStorage.getItem('access_token');
        const role = localStorage.getItem('admin_role') || '';
        const dept = localStorage.getItem('admin_department') || '';
        const res = await fetch(`${API_BASE}/auth/sso-code`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ exam_id: examId, role: role, department: dept })
        });
        const data = await res.json();
        if (!res.ok) {
            throw new Error(data.detail || 'Failed to generate single-use SSO authorization code');
        }
        return data;
    }

    // Single Sign-On (SSO) to Module 3 (Interview and DRC Evaluation)
    static async requestInterviewSsoCode(cycleId = 'PHD_INTERVIEW_2026_27') {
        const token = localStorage.getItem('admin_access_token') || localStorage.getItem('access_token');
        const role = localStorage.getItem('admin_role') || '';
        const dept = localStorage.getItem('admin_department') || '';
        const res = await fetch(`${API_BASE}/auth/interview-sso-code`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ exam_id: cycleId, role: role, department: dept })
        });
        const data = await res.json();
        if (!res.ok) {
            throw new Error(data.detail || 'Failed to generate single-use Interview SSO authorization code');
        }
        return data;
    }

    // Single Sign-On (SSO) to Module 4 (Scholar Management & Qualifying Examination)
    static async requestQualifyingExamSsoCode() {
        const token = localStorage.getItem('admin_access_token') || localStorage.getItem('access_token');
        let role = localStorage.getItem('admin_role') || '';
        const dept = localStorage.getItem('admin_department') || '';
        const committeeSubrole = localStorage.getItem('admin_committee_subrole');
        if (role === 'committee' && committeeSubrole) {
            role = committeeSubrole;
        }
        const res = await fetch(`${API_BASE}/auth/qualifying-exam-sso-code`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ role: role, department: dept })
        });
        const data = await res.json();
        if (!res.ok) {
            throw new Error(data.detail || 'Failed to generate single-use Qualifying Examination SSO authorization code');
        }
        return data;
    }

    // Live Dynamic Entrance Exam & Interview Details (Candidate's Own)
    static getMyEntranceExam() {
        return this.request('/applications/my-entrance-exam', 'GET');
    }

    static getMyInterview() {
        return this.request('/applications/my-interview', 'GET');
    }

    static getEntranceExamCandidates() {
        return this.request('/applications/my-entrance-exam', 'GET');
    }

    static getInterviewCandidates() {
        return this.request('/applications/my-interview', 'GET');
    }
}



