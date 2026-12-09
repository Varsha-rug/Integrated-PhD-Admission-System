document.addEventListener('DOMContentLoaded', () => {
    initApp();
});

let currentApplicantProfile = null;
let activeApplication = null;
let departmentsList = [];

async function initApp() {
    setupNavigation();
    setupForms();
    setupMarksLiveConversion();
    setupAdminPortal();
    await loadDepartments();

    // Check staff/admin authentication or hash navigation (e.g. returning from exam portal)
    const adminToken = localStorage.getItem('admin_access_token');
    const hash = window.location.hash;
    if (hash === '#admin' || hash === '#rd' || hash === '#director' || adminToken) {
        showView('admin-view');
        checkAdminAuth();
        return;
    }

    // Check authentication
    if (ApiClient.getToken()) {
        try {
            await refreshUserProfile();
            await resumeApplicantFlow();
        } catch (e) {
            ApiClient.clearToken();
            showView('home-view');
        }
    } else {
        showView('home-view');
    }
}

window.addEventListener('hashchange', () => {
    if (window.location.hash === '#admin' || window.location.hash === '#rd') {
        showView('admin-view');
        checkAdminAuth();
        if (typeof resetAdminLoginButton === 'function') resetAdminLoginButton();
    } else if (window.location.hash === '#home' || window.location.hash === '') {
        showView('home-view');
    }
});

window.addEventListener('pageshow', () => {
    if (typeof resetAdminLoginButton === 'function') resetAdminLoginButton();
});

function showView(viewId) {
    document.querySelectorAll('.view-section').forEach(view => {
        view.classList.add('hidden');
    });
    const target = document.getElementById(viewId);
    if (target) {
        target.classList.remove('hidden');
        window.scrollTo(0, 0);
    }

    // Full-screen Admin Portal: Hide public header & footer
    const publicHeader = document.querySelector('.dor-official-header');
    const publicNav = document.querySelector('.dor-sites-nav');
    const publicFooter = document.querySelector('.dor-sites-footer');
    if (viewId === 'admin-view') {
        if (localStorage.getItem('admin_access_token')) {
            document.getElementById('admin-login-card')?.classList.add('hidden');
        }
        if (publicHeader) publicHeader.style.display = 'none';
        if (publicNav) publicNav.style.display = 'none';
        if (publicFooter) publicFooter.style.display = 'none';
    } else {
        if (publicHeader) publicHeader.style.display = '';
        if (publicNav) publicNav.style.display = '';
        if (publicFooter) publicFooter.style.display = '';
    }

    updateNavButtons();
}

function updateNavButtons() {
    const isLoggedIn = !!ApiClient.getToken();
    const navLogin = document.getElementById('nav-login-btn');
    const navRegister = document.getElementById('nav-register-btn');
    const navDashboard = document.getElementById('nav-dashboard-btn');
    const navLogout = document.getElementById('nav-logout-btn');
    
    if (isLoggedIn) {
        if (navLogin) navLogin.classList.add('hidden');
        if (navRegister) navRegister.classList.add('hidden');
        if (navDashboard) navDashboard.classList.remove('hidden');
        if (navLogout) navLogout.classList.remove('hidden');
    } else {
        if (navLogin) navLogin.classList.remove('hidden');
        if (navRegister) navRegister.classList.remove('hidden');
        if (navDashboard) navDashboard.classList.add('hidden');
        if (navLogout) navLogout.classList.add('hidden');
    }
}

function setupNavigation() {
    // 1. Primary "APPLY FOR Ph.D ADMISSION" and other start apply triggers
    document.querySelectorAll('.start-apply-trigger').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            if (ApiClient.getToken()) {
                showView('dashboard-view');
                loadDashboard();
            } else {
                showView('auth-choice-view');
            }
        });
    });

    document.getElementById('dor-more-toggle')?.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        document.getElementById('dor-more-dropdown')?.classList.toggle('show');
    });

    document.addEventListener('click', (e) => {
        if (!e.target.closest('.dor-nav-more')) {
            document.getElementById('dor-more-dropdown')?.classList.remove('show');
        }
    });

    document.getElementById('nav-login-btn')?.addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById('dor-more-dropdown')?.classList.remove('show');
        showView('login-view');
    });

    document.getElementById('nav-register-btn')?.addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById('dor-more-dropdown')?.classList.remove('show');
        showView('register-view');
    });

    document.getElementById('nav-dashboard-btn')?.addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById('dor-more-dropdown')?.classList.remove('show');
        loadDashboard();
    });

    document.getElementById('nav-logout-btn')?.addEventListener('click', (e) => {
        e.preventDefault();
        handleLogout();
    });

    document.getElementById('sidebar-logout-btn')?.addEventListener('click', (e) => {
        e.preventDefault();
        handleLogout();
    });

    document.getElementById('goto-register-link')?.addEventListener('click', (e) => {
        e.preventDefault();
        showView('register-view');
    });

    document.getElementById('goto-login-link')?.addEventListener('click', (e) => {
        e.preventDefault();
        showView('login-view');
    });

    // 2. Sidebar Tab Navigation (11 tabs)
    document.querySelectorAll('.sidebar-link[data-tab]').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const tabId = link.getAttribute('data-tab');
            switchDashboardTab(tabId);
        });
    });

    // 3. Admission Form Download trigger in Tab 9
    document.getElementById('btn-download-admission-pdf')?.addEventListener('click', () => {
        const select = document.getElementById('admission-form-app-select');
        const appId = select?.value || activeApplication?.application_id;
        if (!appId) {
            alert('Please select an application to download the official admission form.');
            return;
        }
        downloadAdmissionFormPdf(appId);
    });

    // 4. Download Admission Form button on Success View
    document.getElementById('download-succ-admission-btn')?.addEventListener('click', () => {
        if (activeApplication) {
            downloadAdmissionFormPdf(activeApplication.application_id);
        }
    });

}

function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function escapeAttr(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function resetApplicantState() {
    currentApplicantProfile = null;
    window.currentApplicantProfile = null;
    activeApplication = null;
    window.currentApplicantApps = [];
    _adminScrutinyCache = [];

    // Clear registration & login forms
    document.getElementById('register-form')?.reset();
    document.getElementById('login-form')?.reset();

    // Clear profile entry inputs
    document.getElementById('profile-entry-form')?.reset();
    const appidEl = document.getElementById('prof-entry-disp-appid');
    if (appidEl) appidEl.textContent = 'PHD2026XXXX';
    const dobMsgEl = document.getElementById('prof-entry-dob-validation-msg');
    if (dobMsgEl) { dobMsgEl.style.display = 'none'; dobMsgEl.textContent = ''; }
    const ageInputEl = document.getElementById('prof-entry-age');
    if (ageInputEl) ageInputEl.value = '';

    // Re-enable all profile-entry form elements (they are disabled during ineligible flow;
    // form.reset() only clears values, not the disabled property).
    const profileForm = document.getElementById('profile-entry-form');
    if (profileForm) {
        profileForm.querySelectorAll('input, select, button').forEach(el => {
            el.disabled = false;
        });
        const profileSubmitBtn = profileForm.querySelector('button[type="submit"]');
        if (profileSubmitBtn) {
            profileSubmitBtn.disabled = false;
            profileSubmitBtn.textContent = 'Save Profile  →';
        }
    }

    // Clear academic marks form
    document.getElementById('academic-marks-form')?.reset();
    const ugPrev = document.getElementById('marks-ug-std-preview');
    if (ugPrev) ugPrev.textContent = '-- %';
    const pgPrev = document.getElementById('marks-pg-std-preview');
    if (pgPrev) pgPrev.textContent = '-- %';
    const pgScoreEl = document.getElementById('marks-pg-score-preview');
    if (pgScoreEl) pgScoreEl.textContent = '-- / 20.00';

    // Clear profile display elements
    [
        'dash-applicant-name', 'dash-applicant-id', 'dash-applicant-email',
        'prof-name', 'prof-applicant-id', 'prof-dob', 'prof-age', 'prof-gender', 'prof-category',
        'prof-mode', 'prof-mobile', 'prof-state', 'prof-email', 'prof-created',
        'acad-ug-degree-branch', 'acad-ug-college', 'acad-ug-univ', 'acad-ug-marks-scored', 'acad-ug-std-pct',
        'acad-pg-degree-branch', 'acad-pg-college', 'acad-pg-univ', 'acad-pg-marks-scored', 'acad-pg-std-pct',
        'disp-ug-degree', 'disp-ug-branch', 'disp-ug-college',
        'disp-pg-degree', 'disp-pg-branch', 'disp-pg-college'
    ].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.textContent = '-';
    });

    // Clear dashboard tables
    const tbodyOverview = document.getElementById('dashboard-apps-body');
    if (tbodyOverview) tbodyOverview.innerHTML = '';
    const tbodyAllApps = document.getElementById('tab-all-apps-body');
    if (tbodyAllApps) tbodyAllApps.innerHTML = '';
    const payHistoryBody = document.getElementById('payment-history-body');
    if (payHistoryBody) payHistoryBody.innerHTML = '';
    const downloadsBody = document.getElementById('downloads-center-body');
    if (downloadsBody) downloadsBody.innerHTML = '';
    const dashChecklist = document.getElementById('dashboard-checklist-body');
    if (dashChecklist) dashChecklist.innerHTML = '';
    const wizChecklist = document.getElementById('wizard-checklist-body');
    if (wizChecklist) wizChecklist.innerHTML = '';
    const entranceBox = document.getElementById('entrance-exam-content');
    if (entranceBox) entranceBox.innerHTML = '';
    const summaryInsert1 = document.getElementById('wizard-checklist-body-summary');
    if (summaryInsert1) summaryInsert1.innerHTML = '';
    const summaryInsert2 = document.getElementById('dashboard-checklist-body-summary');
    if (summaryInsert2) summaryInsert2.innerHTML = '';

    // Clear checkboxes for interested departments
    document.querySelectorAll('input[name="interested_dept"]').forEach(cb => cb.checked = false);

    // Clear error message elements so previous applicant's errors do not leak to next login
    [
        'reg-error', 'login-error', 'profile-entry-error', 'marks-error',
        'app-dept-error', 'payment-error', 'dept-interest-error'
    ].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.textContent = '';
            el.classList.add('hidden');
        }
    });

    // Clear applicant-specific localStorage values so previous applicant's
    // identity/session data cannot be inherited by the next login
    localStorage.removeItem('applicant_id');
    localStorage.removeItem('user_email');
    localStorage.removeItem('applicant_name');
}
window.resetApplicantState = resetApplicantState;

function handleLogout() {
    resetApplicantState();
    ApiClient.clearToken();
    showView('home-view');
}

function switchDashboardTab(tabId) {
    document.querySelectorAll('.sidebar-link').forEach(link => {
        if (link.getAttribute('data-tab') === tabId) {
            link.classList.add('active');
        } else {
            link.classList.remove('active');
        }
    });

    document.querySelectorAll('.dash-tab-content').forEach(tab => {
        tab.classList.add('hidden');
    });

    const targetTab = document.getElementById(tabId);
    if (targetTab) {
        targetTab.classList.remove('hidden');
    }

    if (tabId === 'tab-overview' || tabId === 'tab-profile' || tabId === 'tab-academic' || tabId === 'tab-applications') {
        loadDashboard().catch(e => console.error('Dashboard refresh on tab switch error:', e));
    }

    if (tabId === 'tab-admission-form') {
        const select = document.getElementById('admission-form-app-select');
        const appId = select?.value || activeApplication?.application_id || (window.currentApplicantApps && window.currentApplicantApps[0]?.application_id);
        if (appId) {
            renderAdmissionFormTab(appId);
        }
    }

    if (tabId === 'tab-documents') {
        const appId = activeApplication?.application_id || (window.currentApplicantApps && window.currentApplicantApps[0]?.application_id) || (currentApplicantProfile && currentApplicantProfile.applicant_id);
        if (appId) {
            loadDynamicChecklist(appId, 'dashboard-checklist-body');
        }
    }

    if (tabId === 'tab-entrance') {
        loadMyEntranceExamTab();
    }

    if (tabId === 'tab-interview') {
        loadMyInterviewTab();
    }
}

async function loadDepartments() {
    try {
        if (ApiClient.getToken()) {
            await loadEligibleDepartments();
        } else {
            departmentsList = await ApiClient.getDepartments();
            const select = document.getElementById('app-dept-select');
            if (select) {
                select.innerHTML = '<option value="">-- Select Department --</option>';
                departmentsList.forEach(dept => {
                    const opt = document.createElement('option');
                    opt.value = dept.code;
                    opt.textContent = `${dept.name} (${dept.code})`;
                    select.appendChild(opt);
                });
            }
        }
    } catch (e) {
        console.error('Failed to load departments:', e);
    }
}

async function loadEligibleDepartments() {
    const select = document.getElementById('app-dept-select');
    const noEligMsg = document.getElementById('no-eligible-dept-msg');
    const submitBtn = document.querySelector('#application-dept-form button[type="submit"]');

    if (!select) return;
    hideError('app-dept-error');
    if (noEligMsg) noEligMsg.classList.add('hidden');

    try {
        const res = await ApiClient.getEligibleDepartments();
        const eligibleDepts = res.eligible || [];
        
        select.innerHTML = '';
        if (eligibleDepts.length === 0) {
            select.innerHTML = '<option value="">-- No Eligible Departments --</option>';
            select.disabled = true;
            if (submitBtn) submitBtn.disabled = true;
            if (noEligMsg) noEligMsg.classList.remove('hidden');
        } else {
            select.disabled = false;
            if (submitBtn) submitBtn.disabled = false;
            select.innerHTML = '<option value="">-- Select Eligible Department --</option>';
            eligibleDepts.forEach(dept => {
                const opt = document.createElement('option');
                opt.value = dept.code;
                opt.textContent = `${dept.name} (${dept.code})`;
                select.appendChild(opt);
            });
        }
    } catch (e) {
        console.error('Failed to load eligible departments:', e);
        showError('app-dept-error', 'Could not load eligible departments: ' + e.message);
    }
}

async function refreshUserProfile() {
    currentApplicantProfile = await ApiClient.getMe();
    window.currentApplicantProfile = currentApplicantProfile;
}

function setupMarksLiveConversion() {
    const ugRadios = document.querySelectorAll('input[name="ug_mark_type"]');
    const pgRadios = document.querySelectorAll('input[name="pg_mark_type"]');
    const ugInput = document.getElementById('marks-ug-val');
    const pgInput = document.getElementById('marks-pg-val');
    const ugLabel = document.getElementById('ug-mark-label');
    const pgLabel = document.getElementById('pg-mark-label');
    const ugPreview = document.getElementById('marks-ug-std-preview');
    const pgPreview = document.getElementById('marks-pg-std-preview');

    function updateUgPreview() {
        const type = document.querySelector('input[name="ug_mark_type"]:checked')?.value || 'PERCENTAGE';
        const val = parseFloat(ugInput.value);
        if (type === 'PERCENTAGE') {
            ugLabel.textContent = 'UG Percentage (0.0 – 100.0) *';
            ugInput.placeholder = 'e.g. 78.50';
            if (!isNaN(val) && val >= 0 && val <= 100) {
                ugPreview.textContent = `${val.toFixed(2)} %`;
            } else {
                ugPreview.textContent = '-- %';
            }
        } else {
            ugLabel.textContent = 'UG CGPA on 10-Point Scale (0.0 – 10.0) *';
            ugInput.placeholder = 'e.g. 8.20';
            if (!isNaN(val) && val >= 0 && val <= 10) {
                const std = Math.min(100.0, Math.round(val * 9.5 * 100) / 100);
                ugPreview.textContent = `${std.toFixed(2)} % (${val.toFixed(2)} × 9.5)`;
            } else {
                ugPreview.textContent = '-- %';
            }
        }
    }

    function updatePgPreview() {
        const type = document.querySelector('input[name="pg_mark_type"]:checked')?.value || 'PERCENTAGE';
        const val = parseFloat(pgInput.value);
        const pgScoreEl = document.getElementById('marks-pg-score-preview');

        if (type === 'PERCENTAGE') {
            pgLabel.textContent = 'PG Percentage (0.0 – 100.0) *';
            pgInput.placeholder = 'e.g. 82.00';
            if (!isNaN(val) && val >= 0 && val <= 100) {
                pgPreview.textContent = `${val.toFixed(2)} %`;
                // Formula: ((Percentage - 55) / 45) * 20
                let score = 0.0;
                if (val >= 55.0) {
                    score = ((val - 55.0) / 45.0) * 20.0;
                    score = Math.max(0.0, Math.min(20.0, score));
                }
                if (pgScoreEl) pgScoreEl.textContent = `${score.toFixed(2)} / 20.00`;
            } else {
                pgPreview.textContent = '-- %';
                if (pgScoreEl) pgScoreEl.textContent = '-- / 20.00';
            }
        } else {
            pgLabel.textContent = 'PG CGPA on 10-Point Scale (0.0 – 10.0) *';
            pgInput.placeholder = 'e.g. 8.60';
            if (!isNaN(val) && val >= 0 && val <= 10) {
                const std = Math.min(100.0, Math.round(val * 9.5 * 100) / 100);
                pgPreview.textContent = `${std.toFixed(2)} % (${val.toFixed(2)} × 9.5)`;
                // Formula: ((CGPA * 10) - 60) / 40 * 20
                let score = 0.0;
                if (val >= 6.0) {
                    score = (((val * 10.0) - 60.0) / 40.0) * 20.0;
                    score = Math.max(0.0, Math.min(20.0, score));
                }
                if (pgScoreEl) pgScoreEl.textContent = `${score.toFixed(2)} / 20.00`;
            } else {
                pgPreview.textContent = '-- %';
                if (pgScoreEl) pgScoreEl.textContent = '-- / 20.00';
            }
        }
    }

    ugRadios.forEach(r => r.addEventListener('change', updateUgPreview));
    pgRadios.forEach(r => r.addEventListener('change', updatePgPreview));
    ugInput?.addEventListener('input', updateUgPreview);
    pgInput?.addEventListener('input', updatePgPreview);
}

function showAcademicMarksStep() {
    if (!currentApplicantProfile) return;
    const ac = currentApplicantProfile.academic_details || {};
    
    document.getElementById('disp-ug-degree').textContent = ac.ug_degree || currentApplicantProfile.ug_degree || '-';
    document.getElementById('disp-ug-branch').textContent = ac.ug_branch || currentApplicantProfile.ug_branch || '-';
    document.getElementById('disp-ug-college').textContent = ac.ug_college || currentApplicantProfile.ug_college || '-';

    document.getElementById('disp-pg-degree').textContent = ac.pg_degree || currentApplicantProfile.pg_degree || '-';
    document.getElementById('disp-pg-branch').textContent = ac.pg_branch || currentApplicantProfile.pg_branch || '-';
    document.getElementById('disp-pg-college').textContent = ac.pg_college || currentApplicantProfile.pg_college || '-';

    // If marks already exist, populate them or reset
    const ugMarkType = ac.ug_mark_type || 'PERCENTAGE';
    const ugRadio = document.querySelector(`input[name="ug_mark_type"][value="${ugMarkType}"]`);
    if (ugRadio) ugRadio.checked = true;
    const ugInput = document.getElementById('marks-ug-val');
    if (ugInput) ugInput.value = (ac.ug_mark_value !== undefined && ac.ug_mark_value !== null) ? ac.ug_mark_value : '';

    const pgMarkType = ac.pg_mark_type || 'PERCENTAGE';
    const pgRadio = document.querySelector(`input[name="pg_mark_type"][value="${pgMarkType}"]`);
    if (pgRadio) pgRadio.checked = true;
    const pgInput = document.getElementById('marks-pg-val');
    if (pgInput) pgInput.value = (ac.pg_mark_value !== undefined && ac.pg_mark_value !== null) ? ac.pg_mark_value : '';

    // Trigger preview update
    document.getElementById('marks-ug-val')?.dispatchEvent(new Event('input'));
    document.getElementById('marks-pg-val')?.dispatchEvent(new Event('input'));

    showView('academic-marks-view');
}

async function resumeApplicantFlow() {
    if (!currentApplicantProfile) {
        showView('home-view');
        return;
    }

    const hasAppId = !!currentApplicantProfile.applicant_id;
    const stage = currentApplicantProfile.registration_stage || (!currentApplicantProfile.profile_completed ? 'profile' : 'completed');

    // 1. If profile not completed or no Applicant ID yet -> resume at Step 2 (Profile)
    if (!currentApplicantProfile.profile_completed || !hasAppId || stage === 'profile') {
        showProfileEntryStep();
        return;
    }

    // Check if user has already submitted/applied to any department
    let apps = [];
    try {
        apps = await ApiClient.getApplications();
    } catch (e) {}

    // 2. If stage is documents -> resume at Step 3 (Documents)
    if (stage === 'documents') {
        await openDocumentsUploadStep();
        return;
    }

    // 3. If stage is departments -> resume at Step 4 (Departments)
    if (stage === 'departments') {
        await openInterestedDepartmentsStep();
        return;
    }

    if (apps && apps.length > 0) {
        showView('dashboard-view');
        await loadDashboard();
        return;
    }

    if (stage === 'completed') {
        showView('dashboard-view');
        await loadDashboard();
    } else {
        await openDocumentsUploadStep();
    }
}
window.resumeApplicantFlow = resumeApplicantFlow;

function showProfileEntryStep() {
    if (!currentApplicantProfile) return;
    
    // Auto-fetch Name and Email and App ID; do NOT ask them again
    const nameEl = document.getElementById('prof-entry-name');
    if (nameEl) nameEl.value = currentApplicantProfile.name || '';
    
    const emailEl = document.getElementById('prof-entry-email');
    if (emailEl) emailEl.value = currentApplicantProfile.email || '';
    
    const appidEl = document.getElementById('prof-entry-disp-appid');
    if (appidEl) {
        if (currentApplicantProfile.applicant_id) {
            appidEl.textContent = currentApplicantProfile.applicant_id;
        } else {
            appidEl.textContent = 'PHD2026XXXX';
        }
    }
    
    // Explicitly set values (or clean defaults) so student A's data never leaks to student B
    const dobInput = document.getElementById('prof-entry-dob');
    if (dobInput) {
        const todayStr = new Date().toISOString().split('T')[0];
        dobInput.setAttribute('max', todayStr);
        if (currentApplicantProfile.dob) {
            dobInput.value = currentApplicantProfile.dob;
            handleDobChange();
        } else {
            dobInput.value = '';
            const ageInput = document.getElementById('prof-entry-age');
            if (ageInput) ageInput.value = '';
            const msgEl = document.getElementById('prof-entry-dob-validation-msg');
            if (msgEl) {
                msgEl.style.display = 'none';
                msgEl.textContent = '';
            }
        }
    }

    const g = document.getElementById('prof-entry-gender');
    if (g) g.value = currentApplicantProfile.gender || 'Male';

    const s = document.getElementById('prof-entry-state');
    if (s) {
        s.value = currentApplicantProfile.state_ut_os || 'Puducherry';
        updateProfileEntryCategoryOptions();
    }

    const c = document.getElementById('prof-entry-category');
    if (c) c.value = currentApplicantProfile.category || 'GE';

    const m = document.getElementById('prof-entry-mobile');
    if (m) m.value = currentApplicantProfile.mobile_number || '';

    const ms = document.getElementById('prof-entry-mode-of-study');
    if (ms) ms.value = currentApplicantProfile.mode_of_study || 'Full-Time';

    const fn = document.getElementById('prof-entry-fn-category');
    if (fn) fn.value = currentApplicantProfile.fn_category ? 'true' : 'false';
    
    // Academic fields
    const ac = currentApplicantProfile.academic_details || {};
    const setVal = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.value = val || '';
    };
    setVal('prof-entry-ug-degree', ac.ug_degree || currentApplicantProfile.ug_degree);
    setVal('prof-entry-ug-branch', ac.ug_branch || currentApplicantProfile.ug_branch);
    setVal('prof-entry-ug-college', ac.ug_college || currentApplicantProfile.ug_college);
    setVal('prof-entry-ug-university', ac.ug_university || currentApplicantProfile.ug_university);
    // UG / PG marks & marking system prefill
    const ugMarkType = (ac.ug_mark_type || 'PERCENTAGE').toUpperCase();
    const ugSelect = document.getElementById('prof-entry-ug-mark-type');
    if (ugSelect) ugSelect.value = ugMarkType;
    handleUgMarkTypeChange();
    setVal('prof-entry-ug-mark-val', ac.ug_mark_value !== undefined && ac.ug_mark_value !== null ? ac.ug_mark_value : (ac.ug_percentage || ''));

    setVal('prof-entry-pg-degree', ac.pg_degree || currentApplicantProfile.pg_degree);
    setVal('prof-entry-pg-branch', ac.pg_branch || currentApplicantProfile.pg_branch);
    setVal('prof-entry-pg-college', ac.pg_college || currentApplicantProfile.pg_college);
    setVal('prof-entry-pg-university', ac.pg_university || currentApplicantProfile.pg_university);

    const pgMarkType = (ac.pg_mark_type || 'PERCENTAGE').toUpperCase();
    const pgSelect = document.getElementById('prof-entry-pg-mark-type');
    if (pgSelect) pgSelect.value = pgMarkType;
    handlePgMarkTypeChange();
    setVal('prof-entry-pg-mark-val', ac.pg_mark_value !== undefined && ac.pg_mark_value !== null ? ac.pg_mark_value : (ac.pg_percentage || ''));

    validateUgMarksLive();
    validatePgMarksLive();

    updateProfileEntryCategoryOptions();
    showView('applicant-profile-view');
}

function calculateAge(dobString) {
    if (!dobString) return null;
    const parts = String(dobString).trim().split('-');
    if (parts.length !== 3) return null;
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    if (isNaN(year) || isNaN(month) || isNaN(day)) return null;

    const today = new Date();
    let age = today.getFullYear() - year;
    const m = today.getMonth() - month;
    if (m < 0 || (m === 0 && today.getDate() < day)) {
        age--;
    }
    return age;
}
window.calculateAge = calculateAge;

function handleDobChange() {
    const dobInput = document.getElementById('prof-entry-dob');
    const ageInput = document.getElementById('prof-entry-age');
    const msgEl = document.getElementById('prof-entry-dob-validation-msg');
    if (!dobInput || !ageInput) return false;

    // Set max attribute to today so browser datepicker prevents future dates
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];
    if (dobInput.getAttribute('max') !== todayStr) {
        dobInput.setAttribute('max', todayStr);
    }

    const dobVal = dobInput.value ? dobInput.value.trim() : '';
    if (!dobVal) {
        ageInput.value = '';
        if (msgEl) {
            msgEl.style.display = 'none';
            msgEl.textContent = '';
        }
        return false;
    }

    const parts = dobVal.split('-');
    if (parts.length !== 3) {
        ageInput.value = '';
        if (msgEl) {
            msgEl.style.display = 'block';
            msgEl.style.color = '#dc2626';
            msgEl.textContent = 'Please enter a valid date of birth (YYYY-MM-DD).';
        }
        return false;
    }

    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    if (isNaN(year) || isNaN(month) || isNaN(day) || year < 1900) {
        ageInput.value = '';
        if (msgEl) {
            msgEl.style.display = 'block';
            msgEl.style.color = '#dc2626';
            msgEl.textContent = 'Please enter a valid date of birth.';
        }
        return false;
    }

    const dobDate = new Date(year, month, day);
    today.setHours(0, 0, 0, 0);

    // Prevent future dates
    if (dobDate > today) {
        ageInput.value = '';
        if (msgEl) {
            msgEl.style.display = 'block';
            msgEl.style.color = '#dc2626';
            msgEl.textContent = 'Date of Birth cannot be in the future.';
        }
        return false;
    }

    // Accurate age calculation
    let age = today.getFullYear() - year;
    const m = today.getMonth() - month;
    if (m < 0 || (m === 0 && today.getDate() < day)) {
        age--;
    }

    ageInput.value = `${age} years`;

    // 18 to 50 inclusive
    if (age < 18) {
        if (msgEl) {
            msgEl.style.display = 'block';
            msgEl.style.color = '#dc2626';
            msgEl.textContent = `Applicant must be at least 18 years old. (Current age: ${age})`;
        }
        return false;
    } else if (age > 50) {
        if (msgEl) {
            msgEl.style.display = 'block';
            msgEl.style.color = '#dc2626';
            msgEl.textContent = `Applicant must not be older than 50 years. (Current age: ${age})`;
        }
        return false;
    } else {
        if (msgEl) {
            msgEl.style.display = 'block';
            msgEl.style.color = '#16a34a';
            msgEl.textContent = `✓ Age: ${age} years (Eligible: 18 to 50 years).`;
        }
        return true;
    }
}
window.handleDobChange = handleDobChange;

function handleUgMarkTypeChange() {
    const type = document.getElementById('prof-entry-ug-mark-type')?.value || 'PERCENTAGE';
    const label = document.getElementById('prof-entry-ug-mark-label');
    const input = document.getElementById('prof-entry-ug-mark-val');
    if (type === 'CGPA') {
        if (label) label.textContent = 'UG CGPA (Min 6.0 on 10-point scale required) *';
        if (input) {
            input.max = '10.0';
            input.placeholder = 'e.g. 7.85';
        }
    } else {
        if (label) label.textContent = 'UG Percentage (Min 55.0% required) *';
        if (input) {
            input.max = '100.0';
            input.placeholder = 'e.g. 78.50';
        }
    }
    validateUgMarksLive();
}
window.handleUgMarkTypeChange = handleUgMarkTypeChange;

function handlePgMarkTypeChange() {
    const type = document.getElementById('prof-entry-pg-mark-type')?.value || 'PERCENTAGE';
    const label = document.getElementById('prof-entry-pg-mark-label');
    const input = document.getElementById('prof-entry-pg-mark-val');
    if (type === 'CGPA') {
        if (label) label.textContent = 'PG CGPA (Min 6.0 on 10-point scale required) *';
        if (input) {
            input.max = '10.0';
            input.placeholder = 'e.g. 8.20';
        }
    } else {
        if (label) label.textContent = 'PG Percentage (Min 55.0% required) *';
        if (input) {
            input.max = '100.0';
            input.placeholder = 'e.g. 82.00';
        }
    }
    validatePgMarksLive();
}
window.handlePgMarkTypeChange = handlePgMarkTypeChange;

function validateUgMarksLive() {
    const type = document.getElementById('prof-entry-ug-mark-type')?.value || 'PERCENTAGE';
    const valStr = document.getElementById('prof-entry-ug-mark-val')?.value?.trim();
    const msgEl = document.getElementById('prof-entry-ug-validation-msg');
    if (!msgEl) return true;
    if (!valStr) {
        msgEl.style.display = 'none';
        return false;
    }
    const val = parseFloat(valStr);
    if (isNaN(val)) {
        msgEl.style.display = 'block';
        msgEl.style.color = '#dc2626';
        msgEl.textContent = '⚠️ Please enter a valid number';
        return false;
    }
    if (type === 'CGPA') {
        if (val < 6.0) {
            msgEl.style.display = 'block';
            msgEl.style.color = '#dc2626';
            msgEl.textContent = `❌ Ineligible: UG CGPA is ${val.toFixed(2)}, below minimum requirement of 6.0 (or 55%).`;
            return false;
        } else if (val > 10.0) {
            msgEl.style.display = 'block';
            msgEl.style.color = '#dc2626';
            msgEl.textContent = '⚠️ CGPA must not exceed 10.0';
            return false;
        } else {
            const stdPct = Math.min(100.0, val * 9.5).toFixed(2);
            msgEl.style.display = 'block';
            msgEl.style.color = '#16a34a';
            msgEl.textContent = `✓ Eligible (Standardized Percentage: ~${stdPct}%)`;
            return true;
        }
    } else {
        if (val < 55.0) {
            msgEl.style.display = 'block';
            msgEl.style.color = '#dc2626';
            msgEl.textContent = `❌ Ineligible: UG Percentage is ${val.toFixed(2)}%, below minimum requirement of 55.0%.`;
            return false;
        } else if (val > 100.0) {
            msgEl.style.display = 'block';
            msgEl.style.color = '#dc2626';
            msgEl.textContent = '⚠️ Percentage must not exceed 100.0%';
            return false;
        } else {
            msgEl.style.display = 'block';
            msgEl.style.color = '#16a34a';
            msgEl.textContent = '✓ Eligible';
            return true;
        }
    }
}
window.validateUgMarksLive = validateUgMarksLive;

function validatePgMarksLive() {
    const type = document.getElementById('prof-entry-pg-mark-type')?.value || 'PERCENTAGE';
    const valStr = document.getElementById('prof-entry-pg-mark-val')?.value?.trim();
    const msgEl = document.getElementById('prof-entry-pg-validation-msg');
    if (!msgEl) return true;
    if (!valStr) {
        msgEl.style.display = 'none';
        return false;
    }
    const val = parseFloat(valStr);
    if (isNaN(val)) {
        msgEl.style.display = 'block';
        msgEl.style.color = '#dc2626';
        msgEl.textContent = '⚠️ Please enter a valid number';
        return false;
    }
    if (type === 'CGPA') {
        if (val < 6.0) {
            msgEl.style.display = 'block';
            msgEl.style.color = '#dc2626';
            msgEl.textContent = `❌ Ineligible: PG CGPA is ${val.toFixed(2)}, below minimum requirement of 6.0 (or 55%).`;
            return false;
        } else if (val > 10.0) {
            msgEl.style.display = 'block';
            msgEl.style.color = '#dc2626';
            msgEl.textContent = '⚠️ CGPA must not exceed 10.0';
            return false;
        } else {
            const rawScore = ((val * 10.0 - 60.0) / 40.0) * 20.0;
            const score20 = Math.max(0.0, Math.min(20.0, rawScore)).toFixed(2);
            msgEl.style.display = 'block';
            msgEl.style.color = '#16a34a';
            msgEl.textContent = `✓ Eligible (Standardized Score: ${score20} / 20.00)`;
            return true;
        }
    } else {
        if (val < 55.0) {
            msgEl.style.display = 'block';
            msgEl.style.color = '#dc2626';
            msgEl.textContent = `❌ Ineligible: PG Percentage is ${val.toFixed(2)}%, below minimum requirement of 55.0%.`;
            return false;
        } else if (val > 100.0) {
            msgEl.style.display = 'block';
            msgEl.style.color = '#dc2626';
            msgEl.textContent = '⚠️ Percentage must not exceed 100.0%';
            return false;
        } else {
            const rawScore = ((val - 55.0) / 45.0) * 20.0;
            const score20 = Math.max(0.0, Math.min(20.0, rawScore)).toFixed(2);
            msgEl.style.display = 'block';
            msgEl.style.color = '#16a34a';
            msgEl.textContent = `✓ Eligible (Standardized Score: ${score20} / 20.00)`;
            return true;
        }
    }
}
window.validatePgMarksLive = validatePgMarksLive;

function updateProfileEntryCategoryOptions() {
    const catSelect = document.getElementById('prof-entry-category');
    if (!catSelect) return;
    const currentVal = catSelect.value;
    catSelect.innerHTML = `
        <option value="GE">GE / General</option>
        <option value="OBC">OBC</option>
        <option value="SC/ST">SC/ST</option>
        <option value="PC">PC</option>
        <option value="EWS">EWS</option>
        <option value="MBC">MBC</option>
        <option value="OS-GE">OS-General</option>
        <option value="OS-OBC">OS-OBC</option>
        <option value="OS-SC/ST">OS-SC/ST</option>
        <option value="OS-PC">OS-PC</option>
        <option value="OS-EWS">OS-EWS</option>
        <option value="OS-MBC">OS-MBC</option>
        <option value="Other">Other</option>
    `;
    if (currentVal) catSelect.value = currentVal;
}
window.updateProfileEntryCategoryOptions = updateProfileEntryCategoryOptions;

function setupForms() {
    // 1. Registration Form Handler (Strictly 4 fields: Name, Email, Password, Confirm Password)
    const regForm = document.getElementById('register-form');
    if (regForm) {
        regForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            hideError('reg-error');
            
            const password = document.getElementById('reg-password').value;
            const confirmPassword = document.getElementById('reg-confirm-password').value;
            
            if (password !== confirmPassword) {
                showError('reg-error', 'Password and Confirm Password do not match.');
                return;
            }

            const rawEmail = document.getElementById('reg-email').value.trim().toLowerCase();
            const gmailPattern = /^[a-z0-9][a-z0-9._%+-]*@gmail\.com$/;
            if (!gmailPattern.test(rawEmail)) {
                showError('reg-error', 'Invalid email format. Only valid Gmail addresses (e.g. yourname@gmail.com) are accepted.');
                return;
            }

            const name = document.getElementById('reg-name').value.trim();
            if (!name) {
                showError('reg-error', 'Please enter your full name.');
                return;
            }

            const data = {
                name: name,
                email: rawEmail,
                password: password,
                confirm_password: confirmPassword
            };

            try {
                resetApplicantState();
                const res = await ApiClient.register(data);
                ApiClient.setToken(res.access_token);
                if (res.applicant_id) {
                    localStorage.setItem('applicant_id', res.applicant_id);
                } else {
                    localStorage.removeItem('applicant_id');
                }
                localStorage.setItem('user_email', res.email);
                localStorage.setItem('applicant_name', res.name);
                await refreshUserProfile();
                // Workflow step: Direct transition to Applicant Profile Entry View
                showProfileEntryStep();
            } catch (err) {
                showError('reg-error', err.message);
            }
        });
    }

    // 1B. Profile Entry Form Handler (After Register -> Profile Details)
    const profileEntryForm = document.getElementById('profile-entry-form');
    if (profileEntryForm) {
        profileEntryForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            hideError('profile-entry-error');

            const dobInput = document.getElementById('prof-entry-dob');
            const dobVal = dobInput ? dobInput.value.trim() : '';
            if (!dobVal) {
                showError('profile-entry-error', 'Please enter your Date of Birth.');
                if (dobInput) dobInput.focus();
                return;
            }

            if (!handleDobChange()) {
                const msgEl = document.getElementById('prof-entry-dob-validation-msg');
                showError('profile-entry-error', msgEl?.textContent || 'Applicants must be aged 18 to 50 years inclusive.');
                if (dobInput) dobInput.focus();
                return;
            }

            const category = document.getElementById('prof-entry-category')?.value;
            if (!category) {
                showError('profile-entry-error', 'Please select a Category.');
                return;
            }

            const ugMarkType = document.getElementById('prof-entry-ug-mark-type')?.value || 'PERCENTAGE';
            const ugRawStr = document.getElementById('prof-entry-ug-mark-val')?.value?.trim();
            const ugVal = parseFloat(ugRawStr);

            const pgMarkType = document.getElementById('prof-entry-pg-mark-type')?.value || 'PERCENTAGE';
            const pgRawStr = document.getElementById('prof-entry-pg-mark-val')?.value?.trim();
            const pgVal = parseFloat(pgRawStr);

            const ugPct = ugMarkType === 'CGPA' ? Math.min(100.0, ugVal * 9.5) : ugVal;
            const pgPct = pgMarkType === 'CGPA' ? Math.min(100.0, pgVal * 9.5) : pgVal;

            const data = {
                dob: dobVal,
                gender: document.getElementById('prof-entry-gender').value,
                state_ut_os: document.getElementById('prof-entry-state').value,
                category: category,
                mobile_number: document.getElementById('prof-entry-mobile')?.value.trim() || '',
                mode_of_study: document.getElementById('prof-entry-mode-of-study')?.value || 'Full-Time',
                fn_category: document.getElementById('prof-entry-fn-category')?.value === 'true',
                ug_degree: document.getElementById('prof-entry-ug-degree').value.trim(),
                ug_branch: document.getElementById('prof-entry-ug-branch').value.trim(),
                ug_college: document.getElementById('prof-entry-ug-college').value.trim(),
                ug_university: document.getElementById('prof-entry-ug-university').value.trim(),
                ug_percentage: ugPct,
                ug_mark_type: ugMarkType,
                ug_mark_value: ugVal,
                pg_degree: document.getElementById('prof-entry-pg-degree').value.trim(),
                pg_branch: document.getElementById('prof-entry-pg-branch').value.trim(),
                pg_college: document.getElementById('prof-entry-pg-college').value.trim(),
                pg_university: document.getElementById('prof-entry-pg-university').value.trim(),
                pg_percentage: pgPct,
                pg_mark_type: pgMarkType,
                pg_mark_value: pgVal
            };

            const submitBtn = profileEntryForm.querySelector('button[type="submit"]');

            try {
                if (submitBtn) {
                    submitBtn.disabled = true;
                    submitBtn.textContent = 'Validating Qualifications...';
                }
                const saveRes = await ApiClient.saveProfile(data);
                if (saveRes && saveRes.applicant_id) {
                    localStorage.setItem('applicant_id', saveRes.applicant_id);
                }
                await refreshUserProfile();
                // Direct transition to Document Upload step
                await openDocumentsUploadStep();
                // Restore button state on successful validation (loading state completed)
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.textContent = 'Save Profile  →';
                }
            } catch (err) {
                // UG or PG validation failed:
                // Stop registration immediately
                // Show clear validation failure message
                // Do NOT allocate Applicant ID (PHD...)
                // Do NOT create/keep a final applicant record in backend (handled in backend by deleting record)
                // Do NOT allow further steps
                // Step 1: Show the existing registration error message FIRST (before reset)
                const appidEl = document.getElementById('prof-entry-disp-appid');
                if (appidEl) appidEl.textContent = 'Registration Stopped - Ineligible';
                showError('profile-entry-error', `Registration Stopped: ${err.message}`);
                const errBox = document.getElementById('profile-entry-error');
                if (errBox) errBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
                if (submitBtn) {
                    submitBtn.disabled = true;
                    submitBtn.textContent = 'Registration Ineligible';
                }
                profileEntryForm.querySelectorAll('input, select, button').forEach(el => el.disabled = true);
                // Step 2: Wait for error to be visible, then reset state and navigate to HOME
                await new Promise(resolve => setTimeout(resolve, 800));
                ApiClient.clearToken();
                resetApplicantState();
                showView('home-view');
            }
        });
    }

    // 2. Academic Marks Form Handler
    const marksForm = document.getElementById('academic-marks-form');
    if (marksForm) {
        marksForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            hideError('marks-error');

            const submitBtn = marksForm.querySelector('button[type="submit"]');

            const ug_mark_type = document.querySelector('input[name="ug_mark_type"]:checked')?.value || 'PERCENTAGE';
            const ug_val_raw = document.getElementById('marks-ug-val')?.value?.trim();
            const pg_mark_type = document.querySelector('input[name="pg_mark_type"]:checked')?.value || 'PERCENTAGE';
            const pg_val_raw = document.getElementById('marks-pg-val')?.value?.trim();

            const ug_mark_value = parseFloat(ug_val_raw);
            const pg_mark_value = parseFloat(pg_val_raw);

            const showErrorAndScroll = (msg) => {
                showError('marks-error', msg);
                const errEl = document.getElementById('marks-error');
                if (errEl) {
                    errEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
            };

            if (!ug_val_raw || !pg_val_raw || isNaN(ug_mark_value) || isNaN(pg_mark_value)) {
                showErrorAndScroll('Please enter valid numerical marks for both UG and PG.');
                return;
            }

            if (ug_mark_type === 'PERCENTAGE' && (ug_mark_value < 0 || ug_mark_value > 100)) {
                showErrorAndScroll('UG Percentage must be between 0.0 and 100.0.');
                return;
            }
            if (ug_mark_type === 'CGPA' && (ug_mark_value < 0 || ug_mark_value > 10.0)) {
                showErrorAndScroll('UG CGPA must be between 0.0 and 10.0.');
                return;
            }
            if (pg_mark_type === 'PERCENTAGE' && (pg_mark_value < 0 || pg_mark_value > 100)) {
                showErrorAndScroll('PG Percentage must be between 0.0 and 100.0.');
                return;
            }
            if (pg_mark_type === 'CGPA' && (pg_mark_value < 0 || pg_mark_value > 10.0)) {
                showErrorAndScroll('PG CGPA must be between 0.0 and 10.0.');
                return;
            }

            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.textContent = 'Saving & Proceeding...';
            }

            try {
                await ApiClient.saveAcademicMarks({
                    ug_mark_type,
                    ug_mark_value,
                    pg_mark_type,
                    pg_mark_value
                });
                await refreshUserProfile();
                // Workflow step: Direct transition to Certificate Upload
                await openDocumentsUploadStep();
            } catch (err) {
                console.error('Academic marks error:', err);
                showErrorAndScroll(err.message || 'Failed to save academic marks. Please try again.');
            } finally {
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = 'Save Academic Marks & Proceed &rarr;';
                }
            }
        });
    }

    // 3. Login Form Handler
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            hideError('login-error');

            const loginEmail = document.getElementById('login-email').value.trim().toLowerCase();
            const gmailPatternLogin = /^[a-z0-9][a-z0-9._%+-]*@gmail\.com$/;
            if (!gmailPatternLogin.test(loginEmail)) {
                showError('login-error', 'Invalid email format. Only valid Gmail addresses (e.g. yourname@gmail.com) are accepted.');
                return;
            }

            const data = {
                email: loginEmail,
                password: document.getElementById('login-password').value
            };

            try {
                resetApplicantState();
                const res = await ApiClient.login(data);
                ApiClient.setToken(res.access_token);
                if (res.applicant_id) {
                    localStorage.setItem('applicant_id', res.applicant_id);
                } else {
                    localStorage.removeItem('applicant_id');
                }
                localStorage.setItem('user_email', res.email);
                localStorage.setItem('applicant_name', res.name);
                await refreshUserProfile();
                await resumeApplicantFlow();
            } catch (err) {
                showError('login-error', err.message);
            }
        });
    }

    // 4. Automatic Application ID Generation on Department Selection Change
    const deptSelectEl = document.getElementById('app-dept-select');
    if (deptSelectEl) {
        deptSelectEl.addEventListener('change', async () => {
            hideError('app-dept-error');
            const deptCode = deptSelectEl.value;
            if (!deptCode) {
                document.getElementById('banner-app-id').value = '';
                document.getElementById('banner-note').textContent = '';
                activeApplication = null;
                return;
            }

            try {
                const appRes = await ApiClient.createApplication(deptCode);
                activeApplication = appRes;
                document.getElementById('banner-app-id').value = activeApplication.application_id;
                document.getElementById('banner-note').textContent = `Department: ${activeApplication.department}`;
            } catch (err) {
                try {
                    const existingApps = await ApiClient.getApplications();
                    const existing = existingApps.find(a => a.department_code === deptCode);
                    if (existing) {
                        activeApplication = existing;
                        document.getElementById('banner-app-id').value = activeApplication.application_id;
                        document.getElementById('banner-note').textContent = `Department: ${activeApplication.department}`;
                        return;
                    }
                } catch (e) {}
                showError('app-dept-error', err.message);
            }
        });
    }

    // 5. Department Application Form Submission
    const deptForm = document.getElementById('application-dept-form');
    if (deptForm) {
        deptForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            hideError('app-dept-error');

            const deptCode = document.getElementById('app-dept-select').value;
            if (!deptCode) {
                showError('app-dept-error', 'Please select a department to proceed.');
                return;
            }

            try {
                if (!activeApplication || activeApplication.department_code !== deptCode) {
                    activeApplication = await ApiClient.createApplication(deptCode);
                }
                
                document.getElementById('banner-app-id').value = activeApplication.application_id;
                document.getElementById('banner-note').textContent = `Department: ${activeApplication.department}`;
                
                document.getElementById('step-1-dept').classList.add('hidden');
                document.getElementById('step-2-docs').classList.remove('hidden');
                updateWizardStepper(3);

                // Load dynamic checklist for this application
                await loadDynamicChecklist(activeApplication.application_id, 'wizard-checklist-body');
            } catch (err) {
                showError('app-dept-error', err.message);
            }
        });
    }

    // 6. Primary UG Document Upload Handler
    document.getElementById('upload-ug-btn')?.addEventListener('click', async () => {
        const fileInput = document.getElementById('doc-ug-file');
        if (!fileInput.files.length) {
            alert('Please select a UG Degree Certificate file.');
            return;
        }
        await handleDocUpload('UG_CERTIFICATE', fileInput.files[0], 'ug-doc-status');
    });

    // 7. Primary PG Document Upload Handler
    document.getElementById('upload-pg-btn')?.addEventListener('click', async () => {
        const fileInput = document.getElementById('doc-pg-file');
        const docTypeSelect = document.getElementById('doc-pg-type');
        if (!fileInput.files.length) {
            alert('Please select a PG Certificate file.');
            return;
        }
        await handleDocUpload(docTypeSelect.value, fileInput.files[0], 'pg-doc-status');
    });

    // 8. Proceed to Payment Stage — open payment method selection modal
    document.getElementById('proceed-payment-stage-btn')?.addEventListener('click', async () => {
        if (!activeApplication) return;
        
        try {
            const verStatus = await ApiClient.getVerificationStatus(activeApplication.application_id);
            if (verStatus.application_status !== 'ELIGIBLE') {
                alert(`Cannot proceed to payment. Application status is '${verStatus.application_status}'. ${verStatus.summary_message}`);
                return;
            }
            
            // Open payment method selection modal (no method = show selection screen)
            openPaymentGatewayModal();
        } catch (e) {
            alert('Verification status check failed: ' + e.message);
        }
    });

    // 11. Proceed from Documents to Interested Departments
    document.getElementById('proceed-to-dept-interest-btn')?.addEventListener('click', () => {
        openInterestedDepartmentsStep();
    });

    // 12. Submit Interested Department (One at a time)
    const deptInterestForm = document.getElementById('dept-interest-form');
    if (deptInterestForm) {
        deptInterestForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            hideError('dept-interest-error');
            const currentApps = window.currentApplicantApps || [];
            if (currentApps.length >= 3) {
                showError('dept-interest-error', 'Department limit reached: One applicant can opt for a maximum of 3 departments.');
                return;
            }
            const selectedRadio = document.querySelector('input[name="interested_dept"]:checked');
            if (!selectedRadio) {
                showError('dept-interest-error', 'Please select a department.');
                return;
            }
            const deptCode = selectedRadio.value;
            const submitBtn = document.getElementById('submit-dept-interest-btn');
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.textContent = 'Applying...';
            }
            try {
                await ApiClient.applyInterestedDepartments([deptCode]);
                showApplyAnotherDeptPrompt(deptCode);
            } catch (err) {
                showError('dept-interest-error', err.message || 'Failed to submit department.');
            } finally {
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.textContent = 'Apply for Department →';
                }
            }
        });
    }

    // Handlers for "Are you willing to apply for another department?"
    document.getElementById('btn-apply-another-yes')?.addEventListener('click', async () => {
        await openInterestedDepartmentsStep();
    });

    document.getElementById('btn-apply-another-no')?.addEventListener('click', async () => {
        try {
            await ApiClient.updateRegistrationStage('completed');
        } catch (e) {}
        await loadDashboard();
    });

}

function openPaymentGatewayModal(method) {
    const modal = document.getElementById('payment-modal');
    const modalContent = document.getElementById('modal-dynamic-content');
    modal.classList.remove('hidden');

    // If no method is provided, show the payment method selection screen
    if (!method) {
        const feeAmount = formatRupees(getApplicantFeeAmount(activeApplication));
        modalContent.innerHTML = `
            <div style="text-align: center; padding: 20px 0;">
                <div style="font-size: 13px; font-weight: 700; color: #1E3A8A; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 16px;">Select Payment Method</div>
                <div style="font-size: 13px; color: #1E3A8A; font-weight: 700; margin-bottom: 2px;">Department: ${escapeHtml(activeApplication?.department || '')}</div>
                <div style="font-size: 12px; color: #64748b; margin-bottom: 8px;">Application ID: <code>${escapeHtml(activeApplication?.application_id || '')}</code></div>
                <div style="font-size: 13px; color: #64748b; margin-bottom: 24px;">Amount Payable: <strong>Rs. ${feeAmount}</strong></div>

                <div style="display: flex; flex-direction: column; gap: 12px; text-align: left; margin-bottom: 24px;">
                    <label style="display: flex; align-items: center; gap: 12px; padding: 16px 20px; background-color: #ffffff; border: 1.5px solid var(--ptu-border); border-radius: var(--radius-sm); cursor: pointer; transition: all 0.2s ease; font-size: 13.5px;" onclick="openPaymentGatewayModal('UPI')">
                        <input type="radio" name="pay_method_select" value="UPI" style="margin: 0; width: 18px; height: 18px;">
                        <div style="flex: 1;">
                            <strong style="color: #0052cc;">UPI Payment</strong>
                            <div style="font-size: 11px; color: var(--ptu-text-muted); margin-top: 2px;">Pay using any UPI App (Google Pay, PhonePe, Paytm, BHIM)</div>
                        </div>
                        <span style="font-size: 20px;">📱</span>
                    </label>
                    <label style="display: flex; align-items: center; gap: 12px; padding: 16px 20px; background-color: #ffffff; border: 1.5px solid var(--ptu-border); border-radius: var(--radius-sm); cursor: pointer; transition: all 0.2s ease; font-size: 13.5px;" onclick="openPaymentGatewayModal('DEBIT_CARD')">
                        <input type="radio" name="pay_method_select" value="DEBIT_CARD" style="margin: 0; width: 18px; height: 18px;">
                        <div style="flex: 1;">
                            <strong style="color: #4a5568;">Debit Card Payment</strong>
                            <div style="font-size: 11px; color: var(--ptu-text-muted); margin-top: 2px;">Visa, MasterCard, RuPay Debit Cards</div>
                        </div>
                        <span style="font-size: 20px;">💳</span>
                    </label>
                    <label style="display: flex; align-items: center; gap: 12px; padding: 16px 20px; background-color: #ffffff; border: 1.5px solid var(--ptu-border); border-radius: var(--radius-sm); cursor: pointer; transition: all 0.2s ease; font-size: 13.5px;" onclick="openPaymentGatewayModal('CREDIT_CARD')">
                        <input type="radio" name="pay_method_select" value="CREDIT_CARD" style="margin: 0; width: 18px; height: 18px;">
                        <div style="flex: 1;">
                            <strong style="color: #1e3a8a;">Credit Card Payment</strong>
                            <div style="font-size: 11px; color: var(--ptu-text-muted); margin-top: 2px;">All major Indian and International Credit Cards</div>
                        </div>
                        <span style="font-size: 20px;">💳</span>
                    </label>
                    <label style="display: flex; align-items: center; gap: 12px; padding: 16px 20px; background-color: #ffffff; border: 1.5px solid var(--ptu-border); border-radius: var(--radius-sm); cursor: pointer; transition: all 0.2s ease; font-size: 13.5px;" onclick="openPaymentGatewayModal('NET_BANKING')">
                        <input type="radio" name="pay_method_select" value="NET_BANKING" style="margin: 0; width: 18px; height: 18px;">
                        <div style="flex: 1;">
                            <strong style="color: #1e3a8a;">Net Banking Payment</strong>
                            <div style="font-size: 11px; color: var(--ptu-text-muted); margin-top: 2px;">SBI, HDFC, ICICI, Indian Bank, Axis, Bank of Baroda</div>
                        </div>
                        <span style="font-size: 20px;">🏦</span>
                    </label>
                </div>

                <button type="button" onclick="closePaymentModal()" class="btn btn-white btn-block">Cancel</button>
            </div>
        `;
        return;
    }

    let methodDetails = 'UPI Payment';
    if (method === 'DEBIT_CARD') methodDetails = 'Debit Card Payment';
    if (method === 'CREDIT_CARD') methodDetails = 'Credit Card Payment';
    if (method === 'NET_BANKING') methodDetails = 'Net Banking Payment';

    const feeAmount = formatRupees(getApplicantFeeAmount(activeApplication));

    modalContent.innerHTML = `
        <div style="text-align: center;">
            <div style="display: flex; align-items: center; justify-content: center; gap: 8px; margin-bottom: 10px;">
                <span style="font-size: 20px;">${method === 'UPI' ? '📱' : method === 'NET_BANKING' ? '🏦' : '💳'}</span>
                <h4 style="color: #002147; margin: 0;">${methodDetails}</h4>
            </div>
            <div style="font-size: 13px; color: #1E3A8A; font-weight: 700; margin-bottom: 2px;">Department: ${escapeHtml(activeApplication?.department || '')}</div>
            <div style="font-size: 12px; color: #64748b; margin-bottom: 8px;">Application ID: <code>${escapeHtml(activeApplication?.application_id || '')}</code></div>
            <div style="font-size: 13px; color: #64748b; margin-bottom: 16px;">Amount Payable: <strong>Rs. ${feeAmount}</strong></div>

            ${method === 'UPI' ? `
                <div class="payment-form-group" style="text-align: left; margin-top: 15px;">
                    <label>UPI ID (VPA)</label>
                    <input type="text" id="pay-input-vpa" class="form-control" placeholder="e.g. yourname@upi">
                    <div style="font-size: 11px; color: #64748b; margin-top: 4px;">Example: johndoe@upi, ravi@paytm, etc.</div>
                </div>
            ` : method === 'NET_BANKING' ? `
                <div class="payment-form-group" style="text-align: left; margin-top: 15px;">
                    <label>Select Bank</label>
                    <select id="pay-input-bank" class="form-control">
                        <option value="">-- Select Your Bank --</option>
                        <option>State Bank of India (SBI)</option>
                        <option>HDFC Bank</option>
                        <option>ICICI Bank</option>
                        <option>Indian Bank</option>
                        <option>Axis Bank</option>
                        <option>Bank of Baroda</option>
                    </select>
                </div>
            ` : `
                <div class="payment-form-group" style="text-align: left; margin-top: 15px;">
                    <label>Card Number</label>
                    <input type="text" id="pay-input-card" class="form-control" placeholder="XXXX XXXX XXXX XXXX">
                </div>
                <div class="payment-form-group" style="text-align: left; margin-top: 15px;">
                    <label>Cardholder Name</label>
                    <input type="text" id="pay-input-cardholder" class="form-control" placeholder="As on card">
                </div>
                <div style="display: flex; gap: 10px; margin-top: 15px;">
                    <div class="payment-form-group" style="flex: 1; text-align: left;">
                        <label>Expiry (MM/YY)</label>
                        <input type="text" class="form-control" placeholder="MM/YY">
                    </div>
                    <div class="payment-form-group" style="flex: 1; text-align: left;">
                        <label>CVV</label>
                        <input type="password" class="form-control" placeholder="***">
                    </div>
                </div>
            `}

            <button type="button" id="confirm-pay-btn" class="btn btn-blue btn-block mt-20">Confirm & Pay Rs. ${feeAmount} Now &rarr;</button>
            <button type="button" onclick="closePaymentModal()" class="btn btn-white btn-block" style="margin-top: 10px;">Cancel</button>
        </div>
    `;

    document.getElementById('confirm-pay-btn').onclick = () => {
        modalContent.innerHTML = `
            <div style="text-align: center; padding: 20px 0;">
                <div class="spinner"></div>
                <h4 style="color: #002147; margin-top: 15px;">Processing Secure Payment...</h4>
                <p style="font-size: 13px; color: #64748b; margin-top: 5px;">Connecting to Bank Gateway. Please do not close or refresh.</p>
            </div>
        `;

        setTimeout(async () => {
            try {
                const payRes = await ApiClient.processPayment(activeApplication.application_id, method);
                const stepPay = document.getElementById('step-3-payment');
                if (stepPay && !stepPay.classList.contains('hidden')) {
                    closePaymentModal();
                    // Show Submission Success Page
                    stepPay.classList.add('hidden');
                    document.getElementById('step-4-success')?.classList.remove('hidden');
                    updateWizardStepper(7);

                    document.getElementById('succ-name').textContent = currentApplicantProfile?.name || '';
                    document.getElementById('succ-app-id').textContent = payRes.application_id;
                    document.getElementById('succ-dept').textContent = activeApplication?.department || '';
                    document.getElementById('succ-txnid').textContent = payRes.transaction_id;
                    document.getElementById('succ-status').textContent = payRes.payment_status;

                    // Setup Reliable PDF triggers
                    const receiptBtn = document.getElementById('download-receipt-btn');
                    if (receiptBtn) {
                        receiptBtn.onclick = () => downloadPdfReceipt(payRes.application_id);
                    }
                } else {
                    // Paid directly from Dashboard modal
                    modalContent.innerHTML = `
                        <div style="text-align: center; padding: 15px 0;">
                            <div style="font-size: 40px; color: #16a34a; margin-bottom: 8px;">✓</div>
                            <h3 style="color: #002147; margin-bottom: 6px;">Department Fee Paid Successfully!</h3>
                            <p style="font-size: 13px; color: #475569; margin-bottom: 12px;">Payment of ₹${formatRupees(payRes.amount || getApplicantFeeAmount(activeApplication))} received for ${escapeHtml(activeApplication?.department || '')}.</p>
                            
                            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:6px; padding:12px; text-align:left; font-size:13px; margin-bottom:18px;">
                                <div><strong>Application ID:</strong> ${escapeHtml(payRes.application_id)}</div>
                                <div><strong>Transaction ID:</strong> <code>${escapeHtml(payRes.transaction_id)}</code></div>
                                <div><strong>Status:</strong> ${escapeHtml(payRes.payment_status)}</div>
                            </div>

                            <button type="button" class="btn btn-blue btn-block" onclick="downloadPdfReceipt('${payRes.application_id}')" style="margin-bottom:10px;">
                                📥 Download Fee Receipt
                            </button>
                            <button type="button" class="btn btn-white btn-block" onclick="closePaymentModal(); loadDashboard();">
                                Return to Dashboard
                            </button>
                        </div>
                    `;
                    await refreshUserProfile();
                    window.currentApplicantApps = await ApiClient.getApplications();
                }
            } catch (err) {
                closePaymentModal();
                showError('payment-error', err.message);
            }
        }, 1500);
    };
}

function closePaymentModal() {
    const modal = document.getElementById('payment-modal');
    if (modal) modal.classList.add('hidden');
}

// PDF Receipt Downloader
async function downloadPdfReceipt(applicationId) {
    try {
        const token = ApiClient.getToken();
        const response = await fetch(`/api/receipts/${applicationId}?token=${encodeURIComponent(token)}`, {
            headers: ApiClient.getHeaders()
        });
        
        if (!response.ok) {
            throw new Error('Failed to download PDF receipt');
        }

        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `PTU_Payment_Receipt_${applicationId}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
    } catch (e) {
        alert('Receipt download error: ' + e.message);
    }
}

// Official PTU Admission Form PDF Downloader
async function downloadAdmissionFormPdf(applicationId) {
    try {
        const token = ApiClient.getToken();
        const response = await fetch(`/api/applications/${applicationId}/admission-form?token=${encodeURIComponent(token)}`, {
            headers: ApiClient.getHeaders()
        });
        
        if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            throw new Error(errData.detail || 'Failed to download Admission Form PDF');
        }

        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `PTU_Admission_Form_${applicationId}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
    } catch (e) {
        alert('Admission Form download error: ' + e.message);
    }
}

function populateReadOnlyProfile() {
    if (!currentApplicantProfile) return;
    
    const setVal = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.value = (val !== undefined && val !== null) ? val : '';
    };

    setVal('ro-name', currentApplicantProfile.name);
    setVal('ro-gender', currentApplicantProfile.gender);
    setVal('ro-category', currentApplicantProfile.category || 'General');
    setVal('ro-state', currentApplicantProfile.state_ut_os || currentApplicantProfile.state_status || '');

    const ac = currentApplicantProfile.academic_details || {};
    const ugDeg = ac.ug_degree || currentApplicantProfile.ug_degree || '';
    const ugBranch = ac.ug_branch || currentApplicantProfile.ug_branch || '';
    setVal('ro-ug-degree', `${ugDeg} (${ugBranch})`.trim());
    setVal('ro-ug-marks', (ac.ug_percentage !== undefined && ac.ug_percentage !== null) ? `${ac.ug_mark_value} [${ac.ug_mark_type || 'PERCENTAGE'}] → ${ac.ug_percentage}%` : 'Pending');

    const pgDeg = ac.pg_degree || currentApplicantProfile.pg_degree || '';
    const pgBranch = ac.pg_branch || currentApplicantProfile.pg_branch || '';
    setVal('ro-pg-degree', `${pgDeg} (${pgBranch})`.trim());
    setVal('ro-pg-marks', (ac.pg_percentage !== undefined && ac.pg_percentage !== null) ? `${ac.pg_mark_value} [${ac.pg_mark_type || 'PERCENTAGE'}] → ${ac.pg_percentage}%` : 'Pending');
}

function updateWizardStepper(activeStep) {
    for (let i = 1; i <= 7; i++) {
        const stepEl = document.getElementById(`wiz-step-${i}`);
        if (!stepEl) continue;
        stepEl.classList.remove('active', 'completed');
        const circle = stepEl.querySelector('.stepper-circle');
        if (i < activeStep) {
            stepEl.classList.add('completed');
            if (circle) circle.textContent = '✓';
        } else if (i === activeStep) {
            stepEl.classList.add('active');
            if (circle) circle.textContent = `${i}`;
        } else {
            if (circle) circle.textContent = `${i}`;
        }
    }
}

async function startNewDepartmentApplication() {
    let apps = window.currentApplicantApps || [];
    try {
        const fresh = await ApiClient.getApplications();
        if (Array.isArray(fresh)) {
            apps = fresh;
            window.currentApplicantApps = fresh;
        }
    } catch (e) {}
    if (apps.length >= 3) {
        alert('Department limit reached: An applicant can opt for a maximum of 3 departments.');
        return;
    }
    activeApplication = null;
    await openInterestedDepartmentsStep();
}

async function handleDocUpload(docType, file, statusElementId) {
    if (!activeApplication) return;
    const statusEl = document.getElementById(statusElementId);
    if (statusEl) {
        statusEl.innerHTML = '<span class="badge badge-warning">Uploading & Verifying...</span>';
    }

    const formData = new FormData();
    formData.append('application_id', activeApplication.application_id);
    formData.append('document_type', docType);
    formData.append('file', file);

    try {
        const res = await ApiClient.uploadDocument(formData);
        
        let statusBadge = `<span class="badge badge-success">✓ ${res.verification_status}</span>`;
        if (res.verification_status === 'NOT_ELIGIBLE') {
            statusBadge = `<span class="badge badge-danger">✕ ${res.verification_status}</span>`;
        } else if (res.verification_status === 'NEEDS_MANUAL_REVIEW') {
            statusBadge = `<span class="badge badge-warning">⚠ ${res.verification_status}</span>`;
        }

        if (statusEl) {
            statusEl.innerHTML = `${statusBadge} <br><small style="color:#64748b;">${res.verification_reason}</small>`;
        }

        updateApplicationVerificationBanner(res.application_status, res.summary_message);

        // Refresh dynamic checklist in wizard (skip if state was reset by ineligible flow)
        if (activeApplication) {
            await loadDynamicChecklist(activeApplication.application_id, 'wizard-checklist-body');
        }
    } catch (err) {
        if (statusEl) {
            statusEl.innerHTML = `<span class="badge badge-danger">Upload Error: ${err.message}</span>`;
        }
    }
}

// Upload for checklist documents (all 16 PTU document types)
async function handleChecklistDocUpload(docType, file, applicationId, containerId) {
    if (!file || !applicationId) return;
    
    const formData = new FormData();
    formData.append('application_id', applicationId);
    formData.append('document_type', docType);
    formData.append('file', file);

    try {
        const res = await ApiClient.uploadDocument(formData);
        
        // Research proposal page count warning
        if (docType === 'RESEARCH_PROPOSAL' && res.verification_reason) {
            if (res.verification_reason.toLowerCase().includes('page')) {
                console.warn('Research proposal page validation note:', res.verification_reason);
            }
        }
        
        // Refresh checklist in the same container
        if (containerId && document.getElementById(containerId)) {
            await loadDynamicChecklist(applicationId, containerId);
        }
        // Also refresh the other checklist if visible
        const otherId = containerId === 'wizard-checklist-body' ? 'dashboard-checklist-body' : 'wizard-checklist-body';
        if (document.getElementById(otherId)) {
            await loadDynamicChecklist(applicationId, otherId);
        }
        
        if (res.application_status) {
            updateApplicationVerificationBanner(res.application_status, res.summary_message);
        }
    } catch (err) {
        alert('Document upload failed: ' + err.message);
    }
}


async function loadDynamicChecklist(applicationId, containerId) {
    const container = document.getElementById(containerId);
    if (!container || !applicationId) return;

    container.innerHTML = '<tr><td colspan="3" class="text-center"><span style="color:#64748b;">Loading PTU Certificate Checklist...</span></td></tr>';

    try {
        const res = await ApiClient.getDocumentChecklist(applicationId);
        const items = (res.checklist || []).filter(i => i.requirement_level !== "NOT_APPLICABLE");
        const summary = res.summary || {};

        if (!items || items.length === 0) {
            container.innerHTML = '<tr><td colspan="3" class="text-center">No checklist items available.</td></tr>';
            return;
        }

        // Summary row at top
        const parentTable = container.closest('table');
        const summaryHtml = `
            <div class="ptu-checklist-summary" style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:18px;padding:14px 18px;background:#f0f7ff;border:1px solid #bfdbfe;border-radius:8px;align-items:center;">
                <div style="flex:1;min-width:180px;">
                    <div style="font-size:13px;font-weight:700;color:#1e3a5f;margin-bottom:2px;">📋 Certificate Verification Checklist</div>
                    <div style="font-size:12px;color:#475569;">Scholar Name: <strong>${escapeHtml(res.applicant_name || '')}</strong> &nbsp;|&nbsp; Category: <strong>${escapeHtml(res.applicant_category || '')}</strong> &nbsp;|&nbsp; Region: <strong>${escapeHtml(res.applicant_region || '')}</strong> &nbsp;|&nbsp; Mode: <strong>${escapeHtml(res.mode_of_study || '')}</strong></div>
                </div>
            </div>
        `;

        let summaryInsert = document.getElementById(`${containerId}-summary`);
        if (!summaryInsert && parentTable) {
            summaryInsert = document.createElement('div');
            summaryInsert.id = `${containerId}-summary`;
            parentTable.parentNode.insertBefore(summaryInsert, parentTable);
        }
        if (summaryInsert) summaryInsert.innerHTML = summaryHtml;

        const sectionLabels = {
            PERSONAL: '1. Personal / Basic Documents',
            ACADEMIC: '2. Academic Documents',
            OTHER: '3. Other Required Documents',
            CONDITIONAL: '4. Conditional Documents',
            PARTTIME: '5. Part-Time Candidate Documents',
            CONDITIONAL_OBC: '6. Other State OBC Documents',
            FN: '7. Foreign National (FN) Documents',
        };

        container.innerHTML = '';
        let currentSection = null;

        items.forEach((item) => {
            const reqLevel = item.requirement_level || (item.is_required ? 'REQUIRED' : 'OPTIONAL');
            if (reqLevel === 'NOT_APPLICABLE') return;

            const sec = item.section || 'GENERAL';
            if (sec !== currentSection && sectionLabels[sec]) {
                currentSection = sec;
                const sectionRow = document.createElement('tr');
                sectionRow.innerHTML = `<td colspan="3" style="background:#1e3a5f;color:#fff;font-weight:700;font-size:13px;padding:10px 14px;letter-spacing:0.5px;">${sectionLabels[sec]}</td>`;
                container.appendChild(sectionRow);
            }

            // Uploaded file with clickable preview modal trigger
            let uploadedFile = '<span style="color:#9ca3af;font-size:11.5px;">—</span>';
            if (item.filename) {
                uploadedFile = `
                    <button type="button" class="btn btn-link" onclick="openDocumentPreview('${escapeAttr(item.document_id || '')}', '${escapeAttr(item.filename)}', '${escapeAttr(item.document_type || '')}')" style="background:none; border:none; color:#0052cc; font-size:12px; font-weight:600; text-decoration:underline; cursor:pointer; text-align:left; padding:0; word-break:break-all;">
                        📄 ${escapeHtml(item.filename)}
                    </button>
                `;
            }

            // Action cell: Remove 'Replace' option; once uploaded, keep upload & view functionality
            let actionHtml = '';
            if (item.is_uploaded) {
                actionHtml = `
                    <span class="badge badge-success" style="font-size:11px; padding:4px 8px;">✓ Uploaded</span>
                `;
            } else {
                actionHtml = `
                    <label style="padding:4px 10px;font-size:11px;background:#1e3a5f;color:#fff;border:none;border-radius:4px;cursor:pointer;display:inline-block;" title="Accepted formats: PDF, JPG, JPEG, PNG">
                        Upload
                        <input type="file" style="display:none;" accept=".pdf,.jpg,.jpeg,.png"
                            onchange="handleChecklistDocUpload('${item.document_type}', this.files[0], '${applicationId}', '${containerId}')">
                    </label>
                    <div style="font-size:10px;color:#94a3b8;margin-top:2px;">PDF, JPG, JPEG, PNG</div>
                `;
            }

            const tr = document.createElement('tr');
            tr.style.backgroundColor = '#ffffff';
            tr.innerHTML = `
                <td style="padding:12px 14px;vertical-align:middle;min-width:240px;">
                    <div style="font-weight:700;font-size:13px;color:#1e3a5f;">${escapeHtml(item.title)}</div>
                </td>
                <td style="padding:12px 14px;vertical-align:middle;min-width:200px;">${uploadedFile}</td>
                <td style="padding:12px 14px;vertical-align:middle;text-align:center;">${actionHtml}</td>
            `;
            container.appendChild(tr);
        });

    } catch (e) {
        console.error('Failed to load document checklist:', e);
        container.innerHTML = `<tr><td colspan="3" class="text-center" style="color:#dc2626;">Failed to load checklist: ${e.message}</td></tr>`;
    }
}

function openDocumentPreview(docId, filename, docType) {
    const modal = document.getElementById('document-preview-modal');
    const nameEl = document.getElementById('doc-preview-modal-filename');
    const bodyEl = document.getElementById('doc-preview-modal-body');
    const extLink = document.getElementById('doc-preview-modal-external');
    if (!modal || !bodyEl) return;

    if (nameEl) nameEl.textContent = filename || 'Document';

    let fileUrl = '';
    if (docId) {
        fileUrl = ApiClient.getDocumentFileUrl(docId);
    } else if (docType) {
        fileUrl = ApiClient.getDocumentViewUrl(docType);
    }

    if (!fileUrl) {
        bodyEl.innerHTML = '<div style="color:#ef4444; padding:20px;">Unable to generate document preview URL.</div>';
        modal.classList.remove('hidden');
        return;
    }

    if (extLink) {
        extLink.href = fileUrl;
    }

    const lowerName = (filename || '').toLowerCase();
    const isImage = lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg') || lowerName.endsWith('.png');

    bodyEl.innerHTML = '<div style="color:#64748b; padding:20px;">Loading preview...</div>';
    modal.classList.remove('hidden');

    if (isImage) {
        bodyEl.innerHTML = `
            <img src="${fileUrl}" style="max-width:100%; max-height:75vh; object-fit:contain; border-radius:4px; box-shadow:0 2px 8px rgba(0,0,0,0.1);" alt="${escapeAttr(filename)}">
        `;
    } else {
        // PDF or default inline preview
        bodyEl.innerHTML = `
            <iframe src="${fileUrl}" style="width:100%; height:100%; border:none; border-radius:4px; min-height:550px;" title="${escapeAttr(filename)}"></iframe>
        `;
    }
}
window.openDocumentPreview = openDocumentPreview;

function closeDocumentPreviewModal() {
    const modal = document.getElementById('document-preview-modal');
    const bodyEl = document.getElementById('doc-preview-modal-body');
    if (modal) modal.classList.add('hidden');
    if (bodyEl) bodyEl.innerHTML = '';
}
window.closeDocumentPreviewModal = closeDocumentPreviewModal;



function updateApplicationVerificationBanner(status, message) {
    const banner = document.getElementById('app-verify-summary');
    const msgEl = document.getElementById('app-verify-msg');
    const proceedBtn = document.getElementById('proceed-payment-stage-btn');

    if (!banner || !msgEl) return;

    banner.className = 'verify-box';
    banner.classList.remove('hidden');

    if (status === 'ELIGIBLE') {
        banner.classList.add('verified');
        msgEl.innerHTML = `<strong>Status: ELIGIBLE</strong><br>${message}`;
        if (proceedBtn) proceedBtn.classList.remove('hidden');
    } else if (status === 'NOT_ELIGIBLE') {
        banner.classList.add('not_eligible');
        msgEl.innerHTML = `<strong>Status: NOT ELIGIBLE</strong><br>${message}`;
        if (proceedBtn) proceedBtn.classList.add('hidden');
        // Completely reset ineligible applicant's frontend/session state and return to HOME
        resetApplicantState();
        ApiClient.clearToken();
        showView('home-view');
    } else if (status === 'NEEDS_MANUAL_REVIEW') {
        banner.classList.add('manual');
        msgEl.innerHTML = `<strong>Status: NEEDS MANUAL REVIEW</strong><br>${message}`;
        if (proceedBtn) proceedBtn.classList.add('hidden');
    } else {
        banner.classList.add('manual');
        msgEl.innerHTML = `<strong>Status: DOCUMENTS PENDING</strong><br>${message}`;
        if (proceedBtn) proceedBtn.classList.add('hidden');
    }
}

async function loadDashboard() {
    showView('dashboard-view');
    try {
        await refreshUserProfile();
        
        // 1. Top Header Welcome Info
        document.getElementById('dash-applicant-name').textContent = currentApplicantProfile.name;
        document.getElementById('dash-applicant-id').textContent = currentApplicantProfile.applicant_id;
        document.getElementById('dash-applicant-email').textContent = currentApplicantProfile.email;

        // 2. Tab 2: Profile Info
        document.getElementById('prof-name').textContent = currentApplicantProfile.name;
        document.getElementById('prof-applicant-id').textContent = currentApplicantProfile.applicant_id;
        if (document.getElementById('prof-dob')) {
            document.getElementById('prof-dob').textContent = currentApplicantProfile.dob || '—';
        }
        if (document.getElementById('prof-age')) {
            const ageVal = currentApplicantProfile.age != null
                ? currentApplicantProfile.age
                : (currentApplicantProfile.dob ? calculateAge(currentApplicantProfile.dob) : null);
            document.getElementById('prof-age').textContent = ageVal != null ? `${ageVal} yrs` : '—';
        }
        document.getElementById('prof-gender').textContent = currentApplicantProfile.gender;
        document.getElementById('prof-category').textContent = currentApplicantProfile.category || 'General';
        document.getElementById('prof-state').textContent = currentApplicantProfile.state_ut_os;
        if (document.getElementById('prof-mobile')) document.getElementById('prof-mobile').textContent = currentApplicantProfile.mobile_number || 'N/A';
        if (document.getElementById('prof-mode')) document.getElementById('prof-mode').textContent = currentApplicantProfile.mode_of_study || 'Full-Time';
        document.getElementById('prof-email').textContent = currentApplicantProfile.email;
        document.getElementById('prof-created').textContent = currentApplicantProfile.created_at ? new Date(currentApplicantProfile.created_at).toLocaleDateString() : 'Active';

        // 3. Tab 3: Academic Details Info
        const ac = currentApplicantProfile.academic_details || {};
        document.getElementById('acad-ug-degree-branch').textContent = `${ac.ug_degree || currentApplicantProfile.ug_degree || '-'} in ${ac.ug_branch || currentApplicantProfile.ug_branch || '-'}`;
        document.getElementById('acad-ug-college').textContent = ac.ug_college || currentApplicantProfile.ug_college || '-';
        document.getElementById('acad-ug-univ').textContent = ac.ug_university || currentApplicantProfile.ug_university || '-';
        document.getElementById('acad-ug-marks-scored').textContent = ac.ug_mark_value !== undefined ? `${ac.ug_mark_value} (${ac.ug_mark_type})` : 'Not recorded';
        document.getElementById('acad-ug-std-pct').textContent = ac.ug_percentage !== undefined ? `${ac.ug_percentage}%` : 'Pending';

        document.getElementById('acad-pg-degree-branch').textContent = `${ac.pg_degree || currentApplicantProfile.pg_degree || '-'} in ${ac.pg_branch || currentApplicantProfile.pg_branch || '-'}`;
        document.getElementById('acad-pg-college').textContent = ac.pg_college || currentApplicantProfile.pg_college || '-';
        document.getElementById('acad-pg-univ').textContent = ac.pg_university || currentApplicantProfile.pg_university || '-';
        document.getElementById('acad-pg-marks-scored').textContent = ac.pg_mark_value !== undefined ? `${ac.pg_mark_value} (${ac.pg_mark_type})` : 'Not recorded';
        document.getElementById('acad-pg-std-pct').textContent = ac.pg_percentage !== undefined ? `${ac.pg_percentage}%` : 'Pending';

        // 4. Fetch Applications
        const apps = await ApiClient.getApplications();
        window.currentApplicantApps = apps;
        const stepAmtEl = document.getElementById('payment-step-amount');
        if (stepAmtEl) {
            stepAmtEl.textContent = `Rs. ${formatRupees(getApplicantFeeAmount(apps[0]))}`;
        }
        
        // Overview Stats
        document.getElementById('stat-apps-count').textContent = apps.length;
        // Primary status: dynamically reflect entrance exam / interview progress after fees paid
        const anyPaid = apps.some(a => (a.fee_status || '').toUpperCase() === 'PAID' || a.status === 'PAID');
        let primaryStatusText = apps.length === 0 ? 'NO APPLICATION'
            : anyPaid ? 'Application Fee Paid'
            : 'Application Fee Pending';
        if (anyPaid) {
            const paidApps = apps.filter(a => (a.fee_status || '').toUpperCase() === 'PAID' || a.status === 'PAID');
            const allEntranceDone = paidApps.every(a => (a.entrance_status || '').toUpperCase().trim() === 'COMPLETED');
            const allInterviewDone = paidApps.every(a => (a.interview_status || '').toUpperCase().trim() === 'COMPLETED');
            const anyEntranceDone = paidApps.some(a => (a.entrance_status || '').toUpperCase().trim() === 'COMPLETED');
            const anyInterviewDone = paidApps.some(a => (a.interview_status || '').toUpperCase().trim() === 'COMPLETED');
            if (allEntranceDone && allInterviewDone) primaryStatusText = 'Interview Completed';
            else if (anyInterviewDone) primaryStatusText = 'Interview In Progress';
            else if (allEntranceDone) primaryStatusText = 'Entrance Exam Completed';
            else if (anyEntranceDone) primaryStatusText = 'Entrance Exam In Progress';
            else primaryStatusText = 'Entrance Exam Pending';
        }
        document.getElementById('stat-primary-status').textContent = primaryStatusText;
        document.getElementById('stat-category-display').textContent = currentApplicantProfile.category || 'General';
        document.getElementById('stat-region-display').textContent = currentApplicantProfile.state_ut_os || 'Puducherry';

        // Overview Table & Applications Tab Table
        const tbodyOverview = document.getElementById('dashboard-apps-body');
        const tbodyAllApps = document.getElementById('tab-all-apps-body');
        const payHistoryBody = document.getElementById('payment-history-body');
        const downloadsBody = document.getElementById('downloads-center-body');
        const admissionFormSelect = document.getElementById('admission-form-app-select');

        if (tbodyOverview) tbodyOverview.innerHTML = '';
        if (tbodyAllApps) tbodyAllApps.innerHTML = '';
        if (payHistoryBody) payHistoryBody.innerHTML = '';
        if (downloadsBody) downloadsBody.innerHTML = '';
        if (admissionFormSelect) admissionFormSelect.innerHTML = '';

        if (apps.length === 0) {
            if (tbodyOverview) tbodyOverview.innerHTML = '<tr><td colspan="5" class="text-center">No department applications submitted yet.</td></tr>';
            if (tbodyAllApps) tbodyAllApps.innerHTML = '<tr><td colspan="6" class="text-center">No department applications found.</td></tr>';
            if (payHistoryBody) payHistoryBody.innerHTML = '<tr><td colspan="6" class="text-center">No payments recorded.</td></tr>';
            if (downloadsBody) downloadsBody.innerHTML = '<tr><td colspan="4" class="text-center">No documents available for download yet.</td></tr>';
            
            // Empty states for Entrance & Interview
            renderEntranceEmptyState();
            renderInterviewEmptyState();
            return;
        }

        // Check if ANY application has BOTH entrance and interview completed
        const hasCompletedApp = apps.some(a => 
            (a.entrance_status || '').toUpperCase().trim() === 'COMPLETED' && 
            (a.interview_status || '').toUpperCase().trim() === 'COMPLETED'
        );

        const sidebarAdmLi = document.getElementById('sidebar-admission-form-li');
        if (sidebarAdmLi) {
            if (hasCompletedApp) {
                sidebarAdmLi.classList.remove('hidden');
            } else {
                sidebarAdmLi.classList.add('hidden');
            }
        }

        // Populate Applications & Select
        apps.forEach(app => {
            const entStatus = (app.entrance_status || '').toUpperCase().trim();
            const intStatus = (app.interview_status || '').toUpperCase().trim();
            const isBothCompleted = (entStatus === 'COMPLETED' && intStatus === 'COMPLETED');

            const scrutinyStatus = (app.scrutiny_status || (app.status === 'APPROVED' || app.status === 'ELIGIBLE' || app.status === 'PAID' ? 'APPROVED' : 'PENDING')).toUpperCase();
            const feeStatus = (app.fee_status || (app.status === 'PAID' ? 'PAID' : 'PENDING')).toUpperCase();
            const sysElig = (app.system_eligibility || app.eligibility || 'PENDING').toUpperCase();
            const isEligibleAndApproved = (sysElig === 'ELIGIBLE' && (scrutinyStatus === 'APPROVED' || scrutinyStatus === 'ELIGIBLE'));
            const isPaid = (feeStatus === 'PAID' || app.status === 'PAID');

            let scrutinyBadgeHtml = '';
            if (scrutinyStatus === 'APPROVED' || scrutinyStatus === 'ELIGIBLE') {
                scrutinyBadgeHtml = `<span class="badge badge-success">✓ ELIGIBLE</span>`;
            } else if (scrutinyStatus === 'REJECTED' || scrutinyStatus === 'INELIGIBLE') {
                scrutinyBadgeHtml = `<span class="badge badge-danger">✕ INELIGIBLE</span>`;
            } else {
                scrutinyBadgeHtml = `<span class="badge badge-warning">UNDER SCRUTINY</span>`;
            }

            let feeBadgeHtml = '';
            let actionsHtml = '';
            const appFee = getApplicantFeeAmount(app);
            if (isPaid) {
                feeBadgeHtml = `<span class="badge badge-success">PAID</span>`;
                actionsHtml = `<button onclick="downloadPdfReceipt('${app.application_id}')" class="btn btn-blue" style="padding:4px 8px; font-size:11px;">📥 Download Fee Receipt</button>`;
                if (isBothCompleted) {
                    actionsHtml += ` <button onclick="downloadAdmissionFormPdf('${app.application_id}')" class="btn btn-white" style="padding:4px 8px; font-size:11px; border:1px solid #1E3A8A; color:#1E3A8A; margin-left:4px;">📜 Admission Form</button>`;
                }
            } else if (isEligibleAndApproved) {
                feeBadgeHtml = `<span class="badge badge-warning">PAYMENT PENDING</span>`;
                actionsHtml = `<button onclick="openDepartmentPayment('${app.application_id}')" class="btn btn-blue" style="padding:5px 10px; font-size:12px; font-weight:700;">💳 Pay Fee (₹${appFee.toLocaleString('en-IN')})</button>`;
            } else if (scrutinyStatus === 'REJECTED' || scrutinyStatus === 'INELIGIBLE') {
                feeBadgeHtml = `<span style="font-size:12px; color:var(--ptu-text-muted);">Ineligible</span>`;
                actionsHtml = `<span style="font-size:12px; color:#b91c1c; font-weight:600;">Not Eligible</span>`;
            } else {
                feeBadgeHtml = `<span style="font-size:12px; color:var(--ptu-text-muted);">Locked (Pending Scrutiny)</span>`;
                actionsHtml = `<span style="font-size:12px; color:#64748b; font-weight:500;">Awaiting Scrutiny Approval</span>`;
            }

            const displayAppId = app.application_id;
            const displayDeptId = app.department_id || app.dept_id || app.permanent_application_id || '';
            const deptIdHtml = displayDeptId
                ? `<code style="font-size:11px;font-weight:700;color:#1e3a8a;background:#f0f7ff;padding:1px 5px;border-radius:3px;">${escapeHtml(displayDeptId)}</code>`
                : `<span style="font-size:11px;color:#94a3b8;font-style:italic;">—</span>`;

            // 1. Recent Department Applications row: Department | Application ID | Dept ID | Status | Fee Status
            const overviewRowHtml = `
                <td><div style="font-weight: 700; color: #1E3A8A;">${app.department}</div></td>
                <td><strong style="color: var(--ptu-navy); font-size: 13.5px;">${displayAppId}</strong></td>
                <td>${deptIdHtml}</td>
                <td>${scrutinyBadgeHtml}</td>
                <td>
                    <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                        ${feeBadgeHtml}
                        ${actionsHtml}
                    </div>
                </td>
            `;
            const trOverview = document.createElement('tr');
            trOverview.innerHTML = overviewRowHtml;
            tbodyOverview.appendChild(trOverview);

            // 2. Department Eligibility row: Department | Application ID | Dept ID | System Eligibility | Department Status | Published Status
            // If final_approval == APPROVED (or di_decision == APPROVED) and fees paid → show ELIGIBLE
            const finalApproval = (app.final_approval || '').toUpperCase().trim();
            const diDecision = (app.di_decision || '').toUpperCase().trim();
            const isFinalApproved = (finalApproval === 'APPROVED' || diDecision === 'APPROVED') && isPaid;

            let sysBadgeHtml = '';
            if (isFinalApproved || sysElig === 'ELIGIBLE') {
                sysBadgeHtml = `<span class="badge badge-success">✓ ELIGIBLE</span>`;
            } else if (sysElig === 'INELIGIBLE') {
                sysBadgeHtml = `<span class="badge badge-danger">✕ INELIGIBLE</span>`;
            } else {
                sysBadgeHtml = `<span class="badge badge-warning">PENDING</span>`;
            }

            const isPub = app.is_published === true || String(app.is_published) === 'true';
            let pubBadgeHtml = '';
            if (isPub) {
                pubBadgeHtml = `<span class="badge badge-success">✓ PUBLISHED</span>`;
            } else {
                pubBadgeHtml = `<span class="badge badge-warning" style="background:#f1f5f9; color:#475569; border:1px solid #cbd5e1;">NOT PUBLISHED</span>`;
            }

            const deptEligRowHtml = `
                <td><div style="font-weight: 700; color: #1E3A8A;">${app.department}</div></td>
                <td><strong style="color: var(--ptu-navy); font-size: 13px;">${displayAppId}</strong></td>
                <td>${deptIdHtml}</td>
                <td>${sysBadgeHtml}</td>
                <td>${scrutinyBadgeHtml}</td>
                <td>${pubBadgeHtml}</td>
            `;
            const trAll = document.createElement('tr');
            trAll.innerHTML = deptEligRowHtml;
            tbodyAllApps.appendChild(trAll);

            // Admission form select options
            if (admissionFormSelect && isBothCompleted) {
                const opt = document.createElement('option');
                opt.value = app.application_id;
                opt.textContent = `${app.application_id} – ${app.department} (${app.status})`;
                admissionFormSelect.appendChild(opt);
            }

            // Payment History row
            if (isPaid) {
                const payInfo = app.payment || {
                    amount: getApplicantFeeAmount(app),
                    payment_method: 'UPI',
                    transaction_id: 'TXN-' + app.application_id,
                    status: 'SUCCESSFUL'
                };
                const trPay = document.createElement('tr');
                trPay.innerHTML = `
                    <td><strong>${app.application_id}</strong></td>
                    <td>Rs. ${formatRupees(payInfo.amount)}</td>
                    <td>${payInfo.payment_method || 'UPI'}</td>
                    <td><code>${payInfo.transaction_id || '-'}</code></td>
                    <td><span class="badge badge-success">${payInfo.status || 'SUCCESSFUL'}</span></td>
                    <td><button onclick="downloadPdfReceipt('${app.application_id}')" class="btn btn-blue" style="padding:4px 8px; font-size:11px;">📥 Download Fee Receipt</button></td>
                `;
                payHistoryBody.appendChild(trPay);
            }

            // Central Download Center rows — ONLY show Admission Form row if BOTH completed
            if (downloadsBody && isBothCompleted) {
                const trDoc1 = document.createElement('tr');
                trDoc1.innerHTML = `
                    <td><strong>Official PTU Ph.D. Admission Form</strong></td>
                    <td>${app.application_id} (${app.department})</td>
                    <td>PDF (Official Format)</td>
                    <td><button onclick="downloadAdmissionFormPdf('${app.application_id}')" class="btn btn-blue" style="padding:4px 10px; font-size:12px;">📥 Download PDF</button></td>
                `;
                downloadsBody.appendChild(trDoc1);
            }

            if (downloadsBody && isPaid) {
                const trDoc2 = document.createElement('tr');
                trDoc2.innerHTML = `
                    <td><strong>Fee Payment Receipt</strong></td>
                    <td>${app.application_id} (${app.department})</td>
                    <td>PDF</td>
                    <td><button onclick="downloadPdfReceipt('${app.application_id}')" class="btn btn-white" style="border:1px solid #002147; color:#002147; padding:4px 10px; font-size:12px;">📥 Download PDF</button></td>
                `;
                downloadsBody.appendChild(trDoc2);
            }
        });

        if (payHistoryBody && payHistoryBody.children.length === 0) {
            payHistoryBody.innerHTML = '<tr><td colspan="6" class="text-center">No completed fee payments recorded yet.</td></tr>';
        }
        if (downloadsBody && downloadsBody.children.length === 0) {
            downloadsBody.innerHTML = '<tr><td colspan="4" class="text-center" style="padding:20px; color:#64748b;">No documents available for download yet.</td></tr>';
        }


        // Primary application for checklist, entrance and interview tabs
        if (apps && apps.length > 0) {
            const primaryApp = apps[0];
            // Tab 5: Dynamic Checklist
            await loadDynamicChecklist(currentApplicantProfile?.applicant_id || primaryApp.application_id, 'dashboard-checklist-body');
            // Tab 6 & Tab 7: Candidate's Own Entrance Exam and Interview details
            await loadMyEntranceExamTab();
            await loadMyInterviewTab();
        } else {
            const dashChecklist = document.getElementById('dashboard-checklist-body');
            if (dashChecklist) {
                dashChecklist.innerHTML = '<tr><td colspan="3" class="text-center" style="padding:24px;color:#64748b;">No department application found yet.</td></tr>';
            }
            await loadMyEntranceExamTab();
            await loadMyInterviewTab();
        }

    } catch (e) {
        console.error('Failed to load dashboard:', e);
    }
}

function formatRupees(amount) {
    const n = Number(amount);
    if (!Number.isFinite(n)) return '0.00';
    return n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function getApplicantFeeAmount(app) {
    const paidAmount = Number(app?.payment?.amount ?? app?.fee_amount);
    if (Number.isFinite(paidAmount) && paidAmount > 0) {
        return paidAmount;
    }
    const profile = currentApplicantProfile || window.currentApplicantProfile || {};
    const cat = (profile.category || '').toUpperCase();
    const gender = (profile.gender || '').toUpperCase();
    const pwd = !!(profile.pwd || profile.is_pwd || profile.differently_abled);
    const reducedCategories = ['SC', 'ST', 'OBC', 'MBC', 'SC/ST', 'OS-SC/ST', 'OS-OBC', 'OS-MBC'];
    if (reducedCategories.includes(cat) || pwd || ['FEMALE', 'F', 'WOMAN'].includes(gender)) {
        return 1000;
    }
    return 2000;
}

function openDepartmentPayment(appId) {
    const apps = window.currentApplicantApps || [];
    const targetApp = apps.find(a => a.application_id === appId) || activeApplication;
    if (!targetApp) {
        alert('Application not found');
        return;
    }
    const eligStr = (targetApp.eligibility || targetApp.system_eligibility || '').toUpperCase();
    const scrutinyStatus = (targetApp.scrutiny_status || '').toUpperCase();
    if (eligStr !== 'ELIGIBLE' || (scrutinyStatus !== 'ELIGIBLE' && scrutinyStatus !== 'APPROVED')) {
        alert('Fee payment is available ONLY after eligibility = ELIGIBLE and scrutiny_status = APPROVED.');
        return;
    }
    activeApplication = targetApp;
    openPaymentGatewayModal();
}
window.openDepartmentPayment = openDepartmentPayment;

async function loadEntranceAndInterviewData(applicationId) {
    try {
        const data = await ApiClient.getEntranceInterviewSummary(applicationId);
        
        // Render Entrance Tab
        const entranceBox = document.getElementById('entrance-exam-content');
        const hasEntranceData = (data.entrance_status && data.entrance_status !== 'PENDING') || (data.entrance_marks !== null && data.entrance_marks !== undefined);
        if (hasEntranceData) {
            entranceBox.innerHTML = `
                <div class="form-grid" style="margin-bottom: 20px;">
                    <div><label>Status:</label> <span class="badge badge-success">${data.entrance_status || '-'}</span></div>
                    <div><label>Entrance Marks:</label> <strong>${data.entrance_marks !== null && data.entrance_marks !== undefined ? data.entrance_marks : '-'}</strong></div>
                    <div><label>Entrance Rank:</label> <strong>${data.entrance_rank ? '#' + data.entrance_rank : '-'}</strong></div>
                </div>
            `;
        } else {
            renderEntranceEmptyState(data.entrance_message);
        }

        // Render Interview Tab
        const interviewBox = document.getElementById('interview-eval-content');
        const hasInterviewData = data.interview_status && data.interview_status !== 'PENDING';
        if (hasInterviewData) {
            interviewBox.innerHTML = `
                <div class="form-grid" style="margin-bottom: 20px;">
                    <div><label>Application ID:</label> <strong>${data.application_id}</strong></div>
                    <div><label>Department:</label> <span>${data.department}</span></div>
                    <div><label>Interview Status:</label> <span class="badge badge-success">${data.interview_status}</span></div>
                    <div><label>Interview Date:</label> <span>${data.interview_date || 'To be announced'}</span></div>
                    <div><label>Interview Venue:</label> <span>${data.interview_venue || 'To be announced'}</span></div>
                    <div><label>Interview Marks:</label> <strong>${data.interview_marks !== null && data.interview_marks !== undefined ? data.interview_marks : 'Pending'}</strong></div>
                    <div><label>Interview / Merit Rank:</label> <strong>${data.interview_rank ? '#' + data.interview_rank : 'Pending'}</strong></div>
                    <div><label>Recommendation:</label> <span class="badge badge-required">${data.interview_result || 'Pending'}</span></div>
                </div>
                <p style="font-size:13px;color:#64748b;">${data.interview_message || ''}</p>
            `;
        } else {
            renderInterviewEmptyState(data.interview_message);
        }
    } catch (e) {
        renderEntranceEmptyState();
        renderInterviewEmptyState();
    }
}

function renderEntranceEmptyState(message) {
    const el = document.getElementById('entrance-exam-content');
    if (!el) return;
    el.innerHTML = `
        <div style="background-color: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 6px; padding: 25px; text-align: center;">
            <div style="font-size: 32px; margin-bottom: 10px;">📋</div>
            <h4 style="color: #002147; margin-bottom: 6px;">Entrance Examination Status: Details will be updated by the university</h4>
            <p style="font-size: 13.5px; color: #64748b; max-width: 600px; margin: 0 auto;">
                ${message || 'The Ph.D. Entrance Examination schedule, venue, syllabus, and results will be evaluated and published by the university examination division following document verification and scrutiny.'}
            </p>
        </div>
    `;
}

function renderInterviewEmptyState(message) {
    const el = document.getElementById('interview-eval-content');
    if (!el) return;
    el.innerHTML = `
        <div style="background-color: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 6px; padding: 25px; text-align: center;">
            <div style="font-size: 32px; margin-bottom: 10px;">👥</div>
            <h4 style="color: #002147; margin-bottom: 6px;">Interview Evaluation Status: Details will be updated by the university</h4>
            <p style="font-size: 13.5px; color: #64748b; max-width: 600px; margin: 0 auto;">
                ${message || 'The Ph.D. Interview committee evaluation, schedule, and marks will be published by the respective department research committee after entrance examination results.'}
            </p>
        </div>
    `;
}

async function resumeApplication(application_id) {
    try {
        activeApplication = await ApiClient.getApplicationById(application_id);
        populateReadOnlyProfile();
        
        document.getElementById('banner-app-id').value = activeApplication.application_id;
        document.getElementById('banner-note').textContent = `Department: ${activeApplication.department}`;

        document.getElementById('step-1-dept').classList.add('hidden');
        document.getElementById('step-2-docs').classList.remove('hidden');
        updateWizardStepper(3);
        
        const verStatus = await ApiClient.getVerificationStatus(application_id);
        updateApplicationVerificationBanner(verStatus.application_status, verStatus.summary_message);

        await loadDynamicChecklist(application_id, 'wizard-checklist-body');

        showView('application-wizard-view');
    } catch (e) {
        alert('Failed to resume application: ' + e.message);
    }
}

function showError(id, message) {
    const el = document.getElementById(id);
    if (el) {
        el.textContent = message;
        el.classList.remove('hidden');
    }
}

function hideError(id) {
    const el = document.getElementById(id);
    if (el) {
        el.classList.add('hidden');
    }
}

function updateRegistrationCategoryOptions() {
    const stateEl = document.getElementById('reg-state');
    const catSelect = document.getElementById('reg-category');
    if (!stateEl || !catSelect) return;
    
    const val = stateEl.value.trim();
    const isPuducherry = (val === 'Puducherry');
    
    catSelect.innerHTML = '';
    if (isPuducherry) {
        catSelect.innerHTML = `
            <option value="GE">GE (General / Open)</option>
            <option value="OBC">OBC (Other Backward Classes)</option>
            <option value="BCM">BCM (Backward Class Muslims - UT Only)</option>
            <option value="MBC">MBC (Most Backward Classes - UT Only)</option>
            <option value="EBC">EBC (Extreme Backward Classes - UT Only)</option>
            <option value="BT">BT (Backward Tribes - UT Only)</option>
            <option value="SC/ST">SC/ST</option>
            <option value="PC">PC</option>
            <option value="EWS">EWS (Economically Weaker Sections)</option>
        `;
    } else {
        catSelect.innerHTML = `
            <option value="GE">GE (General / Open)</option>
            <option value="OBC">OBC (Other Backward Classes)</option>
            <option value="OS-OBC">OS-OBC</option>
            <option value="MBC">MBC (Most Backward Classes)</option>
            <option value="OS-MBC">OS-MBC</option>
            <option value="SC/ST">SC/ST</option>
            <option value="OS-SC/ST">OS-SC/ST</option>
            <option value="PC">PC</option>
            <option value="EWS">EWS (Economically Weaker Sections)</option>
            <option value="BCM">BCM (Backward Class Muslims)</option>
            <option value="EBC">EBC (Extreme Backward Classes)</option>
            <option value="BT">BT (Backward Tribes)</option>
        `;
    }
}

function renderAdmissionFormTab(appId) {
    if (!appId || !currentApplicantProfile) return;
    
    const select = document.getElementById('admission-form-app-select');
    const container = document.getElementById('admission-form-preview-container');
    if (!container) return;
    
    const apps = currentApplicantApps || [];
    const app = apps.find(a => a.application_id === appId) || activeApplication;
    if (!app) return;
    
    // Workflow Check: Are BOTH Entrance Examination and Interview COMPLETED?
    const entStatus = (app.entrance_status || '').toUpperCase().trim();
    const intStatus = (app.interview_status || '').toUpperCase().trim();
    const isBothDone = (entStatus === 'COMPLETED' && intStatus === 'COMPLETED');
    
    if (!isBothDone) {
        container.classList.add('hidden');
        return;
    }
    
    container.classList.remove('hidden');
    
    // Populate On-Screen Replica (Image 2 & Image 3)
    document.getElementById('adm-preview-dept').textContent = `Department of ${app.department}`;
    document.getElementById('adm-preview-name').textContent = currentApplicantProfile.name || '-';
    document.getElementById('adm-preview-regno').textContent = app.application_id || '-';
    
    // Boxed Helpers
    function makeDigitBoxesHtml(valStr, count = 5) {
        const str = String(valStr || '').trim();
        const chars = str.padStart(count, ' ').split('').slice(-count);
        return chars.map(c => `
            <span style="display:inline-block; width:${c === '.' ? '12px' : '22px'}; height:24px; line-height:24px; text-align:center; border:${c === '.' ? 'none' : '1px solid #000'}; background-color:${c === '.' ? 'transparent' : '#fff'}; font-weight:bold; margin-right:3px;">${c === ' ' ? '&nbsp;' : c}</span>
        `).join('');
    }
    
    const pgStdPct = currentApplicantProfile.pg_percentage || 0;
    const pgStr = pgStdPct ? pgStdPct.toFixed(2) : '    ';
    
    let norm20 = 0;
    if (pgStdPct >= 60) {
        norm20 = Math.max(0, ((pgStdPct - 55) / 45) * 20);
    }
    const norm20Str = norm20 > 0 ? norm20.toFixed(2) : '0.00';
    
    document.getElementById('adm-preview-cgpa-boxes').innerHTML = makeDigitBoxesHtml(pgStr, 5);
    document.getElementById('adm-preview-marks20-boxes').innerHTML = makeDigitBoxesHtml(norm20Str, 4);
    
    const entStr = app.entrance_marks != null ? Number(app.entrance_marks).toFixed(2) : '    ';
    const intStr = app.interview_marks != null ? Number(app.interview_marks).toFixed(2) : '    ';
    
    document.getElementById('adm-preview-ent-boxes').innerHTML = makeDigitBoxesHtml(entStr, 4);
    document.getElementById('adm-preview-int-boxes').innerHTML = makeDigitBoxesHtml(intStr, 4);
    
    const mode = (app.admission_mode || 'Full Time').toUpperCase();
    const isFt = mode.includes('FULL') || mode === 'FT';
    const isPtInt = mode.includes('INTERNAL') || mode.includes('INT');
    const isPtExt = mode.includes('EXTERNAL') || mode.includes('EXT');
    
    function modeBoxHtml(lbl, active) {
        return `<span style="display:inline-block; padding:4px 12px; border:1px solid #000; background-color:${active ? '#e2e8f0' : '#fff'}; font-weight:${active ? 'bold' : 'normal'}; margin-right:8px; font-size:12px;">${lbl}</span>`;
    }
    document.getElementById('adm-preview-mode-boxes').innerHTML = 
        modeBoxHtml('FT', isFt) + modeBoxHtml('PT(Int.)', isPtInt) + modeBoxHtml('PT(Ext.)', isPtExt);
        
    const stateStr = (currentApplicantProfile.state_ut_os || '').toLowerCase();
    const isPuducherry = stateStr.includes('puducherry') || stateStr.includes('py') || stateStr.includes('ut');
    const cat = (currentApplicantProfile.category || 'GE').toUpperCase();
    
    let catBoxesHtml = '';
    const pyCats = ['GE', 'OBC', 'BCM', 'MBC', 'EBC', 'BT', 'SC', 'ST', 'EWS'];
    const osCats = ['GE', 'OBC', 'MBC', 'SC', 'ST', 'EWS', 'BCM', 'EBC', 'BT'];
    const targetCats = isPuducherry ? pyCats : osCats;
    
    targetCats.forEach(c => {
        const active = (cat === c) || (c === 'GE' && (cat === 'GENERAL' || cat === 'OPEN'));
        catBoxesHtml += `<span style="display:inline-block; padding:3px 8px; border:1px solid #000; background-color:${active ? '#e2e8f0' : '#fff'}; font-weight:${active ? 'bold' : 'normal'}; margin-right:4px; font-size:11px;">${c}</span>`;
    });
    
    document.getElementById('adm-preview-regional-claim').innerHTML = 
        `<strong>: ${isPuducherry ? 'Puducherry' : 'Other'}</strong><br><div style="margin-top:4px;">${catBoxesHtml}</div>`;
        
    // Render Checklist Table Replica (Image 3)
    const chkBody = document.getElementById('adm-preview-chk-body');
    if (chkBody) {
        chkBody.innerHTML = `
            <tr><td style="text-align:center;">1</td><td>High School/Higher Secondary Certificate/Birth Certificate for verification of Date of Birth</td><td style="text-align:center;">[ ✓ ] Verified</td></tr>
            <tr><td style="text-align:center;">2</td><td>H.Sc. Mark sheet</td><td style="text-align:center;">[ ✓ ] Verified</td></tr>
            <tr><td style="text-align:center;">3</td><td>B.E /B.Tech/B.Sc/B.A Degree Certificate</td><td style="text-align:center;">[ ✓ ] Verified</td></tr>
            <tr><td style="text-align:center;">4</td><td>M.E/M.Tech./M.Sc/MCA/M.A Degree Certificate</td><td style="text-align:center;">[ ✓ ] Verified</td></tr>
            <tr><td style="text-align:center;">5</td><td>PG Mark sheets</td><td style="text-align:center;">[ ✓ ] Verified</td></tr>
            <tr><td style="text-align:center;">6</td><td>Transfer Certificate & Conduct Certificate</td><td style="text-align:center;">[ ✓ ] Verified</td></tr>
            <tr><td style="text-align:center;">7</td><td>Residence Certificate to claim Puducherry U.T (to be endorsed/obtained on or after 24.08.2021)</td><td style="text-align:center;">${isPuducherry ? '[ ✓ ] Verified (UT)' : 'N/A (Other State)'}</td></tr>
            <tr><td style="text-align:center;">8</td><td>Community / Freedom Fighter / Ex-Serviceman/ Person with Disabilities/Sports certificates, if applicable</td><td style="text-align:center;">[ ✓ ] Verified</td></tr>
            <tr><td style="text-align:center;">9</td><td>Research proposal not exceeding 2 pages. (8 copies)</td><td style="text-align:center;">[ ✓ ] Verified</td></tr>
            <tr><td style="text-align:center;">10</td><td>Reprint of Research Publications( if any)</td><td style="text-align:center;">[ ✓ ] Verified</td></tr>
            <tr style="background-color:#f8fafc; font-weight:bold;"><td style="text-align:center;">11</td><td colspan="2">Additional Documents For Part Time candidates only:</td></tr>
            <tr><td style="text-align:center;">12</td><td>No Objection Certificate as given in Form(i) (attached)</td><td style="text-align:center;">${!isFt ? '[ ✓ ] Verified' : 'N/A (Full Time)'}</td></tr>
            <tr><td style="text-align:center;">13</td><td>Experience Certificate as given in Form(ii) (<i>Experience will be counted after obtaining qualifying degree (PG)</i>)</td><td style="text-align:center;">${!isFt ? '[ ✓ ] Verified' : 'N/A (Full Time)'}</td></tr>
            <tr><td style="text-align:center;">14</td><td>Proof of AICTE affiliation of Institute / Centrally Funded Research Institute candidates</td><td style="text-align:center;">${!isFt ? '[ ✓ ] Verified' : 'N/A (Full Time)'}</td></tr>
            <tr style="background-color:#f8fafc;"><td style="text-align:center; font-weight:bold;">15</td><td><b>Additional Documents For Other state candidates who claim OBC (if applicable)</b><br><i>To claim OBC status,(if applicable) non creamy layer OBC certificate dated on or after 24.08.2022 is to be produced</i></td><td style="text-align:center;">${(!isPuducherry && cat === 'OBC') ? '[ ✓ ] Verified (OBC)' : 'N/A'}</td></tr>
            <tr style="background-color:#f8fafc;"><td style="text-align:center; font-weight:bold;">16</td><td><b>Additional Document for the candidate who have applied under FN only:</b><br><i>Sponsorship certificate by Government of India or their respective Government on any exchange programme are admitted in this category.</i></td><td style="text-align:center;">N/A</td></tr>
            <tr style="background-color:#fff;"><td style="text-align:center; font-weight:bold;">17</td><td colspan="2"><b>Additional Comments/ Remarks</b><br>1. <i>Candidates from Polytechnic colleges and school will be considered only for Full –Time Ph.D mode</i><br>2. <i>The shortlisted candidates for Part time mode will be considered for admission only if their institute is recognized as Research centre by PTU fulfilling the conditions as in PTU Ph.D regulations.</i><br>3. <i>Admitted candidates (both part-time and full-time) have to do the coursework in PTU campus as per regulation (in offline mode only)</i></td></tr>
        `;
    }
}

// Attach change listener to admission form select
document.addEventListener('DOMContentLoaded', () => {
    const sel = document.getElementById('admission-form-app-select');
    if (sel) {
        sel.addEventListener('change', (e) => {
            renderAdmissionFormTab(e.target.value);
        });
    }
});

// Admin Navigation and Control Functions
// Global admin data cache for filtering
let _adminAppsCache = [];
let _adminCurrentPage = 1;
const _adminPageSize = 10;
let _selectedAdminAppId = null;

function resetAdminLoginButton() {
    const adminLoginForm = document.getElementById('admin-login-form');
    if (adminLoginForm) {
        const submitBtn = adminLoginForm.querySelector('button[type="submit"]');
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = 'AUTHENTICATE &amp; ENTER PORTAL &rarr;';
        }
    }
}
window.resetAdminLoginButton = resetAdminLoginButton;

function toggleAdminDeptRow() {
    resetAdminLoginButton();
    const role = document.getElementById('admin-login-role')?.value || '';
    const deptRow = document.getElementById('admin-login-dept-row');
    const deptSelect = document.getElementById('admin-login-dept');
    const committeeRow = document.getElementById('admin-login-committee-row');

    if (role === 'committee') {
        committeeRow?.classList.remove('hidden');
    } else {
        committeeRow?.classList.add('hidden');
    }

    const requiresDept = [
        'associate_dean',
        'supervisor',
        'qec_scrutinizer',
        'department_scrutinizer',
        'scrutinizer',
        'phd_admission_incharge',
        'hod',
        'entrance_exam_dept_incharge',
        'certification_incharge',
        'internal_examiner_1',
        'internal_examiner_2',
        'external_examiner_1',
        'external_examiner_2'
    ].includes(role);

    if (requiresDept) {
        deptRow?.classList.remove('hidden');
        if (deptSelect) deptSelect.required = true;
    } else {
        deptRow?.classList.add('hidden');
        if (deptSelect) {
            deptSelect.required = false;
            deptSelect.value = '';
        }
    }
}
window.toggleAdminDeptRow = toggleAdminDeptRow;

function setupAdminPortal() {
    const adminNavBtn = document.getElementById('nav-admin-btn');
    if (adminNavBtn) {
        adminNavBtn.addEventListener('click', (e) => {
            e.preventDefault();
            document.getElementById('dor-more-dropdown')?.classList.remove('show');
            showView('admin-view');
            checkAdminAuth();
            resetAdminLoginButton();
        });
    }

    // Admin Role switcher in Login Card
    const adminRoleSelect = document.getElementById('admin-login-role');
    if (adminRoleSelect) {
        const roleEmailMap = {
            'research_director':          'director.research@ptuniv.edu.in',
            'rd':                         'rd@ptuniv.edu.in',
            'associate_dean':             'assocdean@ptuniv.edu.in',
            'associate_dean_circuit':     'assocdean.circuit@ptuniv.edu.in',
            'associate_dean_computer':    'assocdean.computer@ptuniv.edu.in',
            'associate_dean_civil':       'assocdean.civil@ptuniv.edu.in',
            'associate_dean_mechanical':  'assocdean.mechanical@ptuniv.edu.in',
            'associate_dean_arts_science':'assocdean.arts@ptuniv.edu.in',
            'phd_admission_incharge':     'phd.admission.incharge@ptuniv.edu.in',
            'supervisor':                 'supervisor@ptuniv.edu.in',
            'committee':                  'committee@ptuniv.edu.in',
            'entrance_incharge':          'entrance.incharge@ptuniv.edu.in',
            'internal_examiner_1':        'internal.examiner1@ptuniv.edu.in',
            'internal_examiner_2':        'internal.examiner2@ptuniv.edu.in',
            'external_examiner_1':        'external.examiner1@ptuniv.edu.in',
            'external_examiner_2':        'external.examiner2@ptuniv.edu.in',
            'qec_scrutinizer':            'qec.scrutinizer@ptuniv.edu.in',
            'department_scrutinizer':     'scrutinizer@ptuniv.edu.in',
            'scrutinizer':                'scrutinizer@ptuniv.edu.in',
            'hod':                        'hod@ptuniv.edu.in',
            'entrance_exam_dept_incharge':'entrance.exam.dept.incharge@ptuniv.edu.in',
            'certification_incharge':     'certification.incharge@ptuniv.edu.in'
        };
        adminRoleSelect.addEventListener('change', (e) => {
            resetAdminLoginButton();
            hideError('admin-login-error');
            const emailInput = document.getElementById('admin-login-email');
            if (e.target.value === 'committee') {
                const subrole = document.getElementById('admin-login-committee-member')?.value || 'internal_expert_1';
                const memberEmails = {
                    'internal_expert_1': 'internal.expert1@ptuniv.edu.in',
                    'internal_expert_2': 'internal.expert2@ptuniv.edu.in'
                };
                if (emailInput && memberEmails[subrole]) {
                    emailInput.value = memberEmails[subrole];
                }
            } else if (emailInput && roleEmailMap[e.target.value]) {
                emailInput.value = roleEmailMap[e.target.value];
            }
            toggleAdminDeptRow();
        });

        const committeeMemberSelect = document.getElementById('admin-login-committee-member');
        if (committeeMemberSelect) {
            committeeMemberSelect.addEventListener('change', (e) => {
                const emailInput = document.getElementById('admin-login-email');
                const memberEmails = {
                    'internal_expert_1': 'internal.expert1@ptuniv.edu.in',
                    'internal_expert_2': 'internal.expert2@ptuniv.edu.in'
                };
                if (emailInput && memberEmails[e.target.value]) {
                    emailInput.value = memberEmails[e.target.value];
                }
            });
        }
    }

    const adminLoginForm = document.getElementById('admin-login-form');
    if (adminLoginForm) {
        adminLoginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            hideError('admin-login-error');

            const role = document.getElementById('admin-login-role')?.value || '';
            const username = document.getElementById('admin-login-email').value.trim();
            const password = document.getElementById('admin-login-password').value;
            const deptSelect = document.getElementById('admin-login-dept');
            const department = (deptSelect && deptSelect.value) || '';

            let effectiveRole = role;
            if (role === 'committee') {
                const subrole = document.getElementById('admin-login-committee-member')?.value || 'internal_expert_1';
                effectiveRole = subrole;
                localStorage.setItem('admin_committee_subrole', subrole);
            } else {
                localStorage.removeItem('admin_committee_subrole');
            }

            const submitBtn = adminLoginForm.querySelector('button[type="submit"]');
            const originalBtnText = submitBtn ? submitBtn.textContent : 'AUTHENTICATE & ENTER PORTAL \u2192';
            if (submitBtn) {
                submitBtn.disabled = true;
                if (['entrance_incharge', 'entrance_exam_dept_incharge'].includes(effectiveRole)) {
                    submitBtn.textContent = 'CONNECTING TO ENTRANCE EXAMINATION...';
                } else if (effectiveRole === 'rd') {
                    submitBtn.textContent = 'CONNECTING TO INTERVIEW PORTAL...';
                } else if (['supervisor', 'qec_scrutinizer', 'department_scrutinizer', 'scrutinizer', 'committee', 'internal_expert_1', 'internal_expert_2', 'external_expert_1', 'external_expert_2', 'hod_chairman'].includes(effectiveRole)) {
                    submitBtn.textContent = 'CONNECTING TO QUALIFYING EXAM...';
                } else {
                    submitBtn.textContent = 'AUTHENTICATING...';
                }
            }

            try {
                const res = await ApiClient.adminLogin({ username, password, role: effectiveRole, department });
                localStorage.setItem('admin_access_token', res.access_token);
                localStorage.setItem('admin_role', res.role || effectiveRole);
                localStorage.setItem('admin_name', res.name || 'Admin');
                if (department) {
                    localStorage.setItem('admin_department', department);
                } else {
                    localStorage.removeItem('admin_department');
                }

                // Entrance Exam In-charge & Dept Entrance In-charge direct entrance to POE-RP Examination portal
                const examDirectRoles = ['entrance_incharge', 'entrance_exam_dept_incharge'];
                if (examDirectRoles.includes(res.role || effectiveRole)) {
                    await launchDirectExamination(submitBtn);
                    return;
                }

                // RD direct entrance to Module 3 Interview portal (no Qualifying Exam, no intermediate RD portal)
                const interviewDirectRoles = ['rd'];
                if (interviewDirectRoles.includes(res.role || effectiveRole)) {
                    await launchDirectInterview(submitBtn);
                    return;
                }

                const qeDirectRoles = [
                    'supervisor',
                    'qec_scrutinizer',
                    'department_scrutinizer',
                    'scrutinizer',
                    'committee',
                    'internal_expert_1',
                    'internal_expert_2',
                    'external_expert_1',
                    'external_expert_2',
                    'hod_chairman'
                ];
                if (qeDirectRoles.includes(res.role || effectiveRole)) {
                    await launchDirectQualifyingExam(submitBtn);
                    return;
                }
                resetAdminLoginButton();
                checkAdminAuth();
            } catch (err) {
                resetAdminLoginButton();
                showError('admin-login-error', err.message || 'Invalid credentials');
            }
        });
    }

    const adminLogoutBtn = document.getElementById('admin-logout-btn');
    if (adminLogoutBtn) {
        adminLogoutBtn.addEventListener('click', () => {
            localStorage.removeItem('admin_access_token');
            localStorage.removeItem('admin_role');
            localStorage.removeItem('admin_name');
            localStorage.removeItem('admin_department');
            resetAdminLoginButton();
            checkAdminAuth();
        });
    }

    const rdLogoutBtn = document.getElementById('rd-logout-btn');
    if (rdLogoutBtn) {
        rdLogoutBtn.addEventListener('click', () => {
            localStorage.removeItem('admin_access_token');
            localStorage.removeItem('admin_role');
            localStorage.removeItem('admin_name');
            localStorage.removeItem('admin_department');
            resetAdminLoginButton();
            checkAdminAuth();
        });
    }

    // Initialise dynamic department row visibility on page load
    toggleAdminDeptRow();

    // Filter event listeners
    document.getElementById('admin-filter-dept')?.addEventListener('change', () => {
        _adminCurrentPage = 1;
        renderAdminAppsTable();
    });
    document.getElementById('admin-filter-category')?.addEventListener('change', () => {
        _adminCurrentPage = 1;
        renderAdminAppsTable();
    });
    document.getElementById('admin-filter-region')?.addEventListener('change', () => {
        _adminCurrentPage = 1;
        renderAdminAppsTable();
    });
    document.getElementById('admin-search-input')?.addEventListener('input', () => {
        _adminCurrentPage = 1;
        renderAdminAppsTable();
    });

    // Pagination buttons
    document.getElementById('admin-page-prev')?.addEventListener('click', () => {
        if (_adminCurrentPage > 1) {
            _adminCurrentPage--;
            renderAdminAppsTable();
        }
    });
    document.getElementById('admin-page-next')?.addEventListener('click', () => {
        _adminCurrentPage++;
        renderAdminAppsTable();
    });

    // Scrutiny & Eligible filter listeners
    document.getElementById('admin-scrutiny-filter-dept')?.addEventListener('change', () => {
        renderAdminScrutinyTable();
    });
    document.getElementById('admin-scrutiny-filter-status')?.addEventListener('change', () => {
        renderAdminScrutinyTable();
    });
    document.getElementById('admin-scrutiny-search')?.addEventListener('input', () => {
        renderAdminScrutinyTable();
    });
    document.getElementById('admin-eligible-filter-dept')?.addEventListener('change', () => {
        loadAdminEligibleList();
    });

    const adminEvalForm = document.getElementById('admin-evaluation-form');
    if (adminEvalForm) {
        adminEvalForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            hideError('admin-msg-box');
            const appId = document.getElementById('admin-app-select')?.value || _selectedAdminAppId;
            if (!appId) {
                alert('Please select a candidate to evaluate.');
                return;
            }

            const updateData = {
                entrance_status: document.getElementById('adm-ent-status').value,
                entrance_date: document.getElementById('adm-ent-date').value,
                entrance_time: document.getElementById('adm-ent-time').value,
                entrance_venue: document.getElementById('adm-ent-venue').value,
                entrance_mode: document.getElementById('adm-ent-mode')?.value || null,
                entrance_marks: document.getElementById('adm-ent-marks').value !== '' ? parseFloat(document.getElementById('adm-ent-marks').value) : null,
                entrance_rank: document.getElementById('adm-ent-rank').value || null,
                entrance_result: document.getElementById('adm-ent-result').value,
                entrance_message: document.getElementById('adm-ent-msg').value,

                interview_status: document.getElementById('adm-int-status').value,
                interview_date: document.getElementById('adm-int-date').value,
                interview_time: document.getElementById('adm-int-time').value,
                interview_venue: document.getElementById('adm-int-venue').value,
                interview_mode: document.getElementById('adm-int-mode')?.value || null,
                interview_marks: document.getElementById('adm-int-marks').value !== '' ? parseFloat(document.getElementById('adm-int-marks').value) : null,
                interview_rank: document.getElementById('adm-int-rank').value || null,
                interview_result: document.getElementById('adm-int-result').value,
                interview_message: document.getElementById('adm-int-msg').value
            };

            try {
                const token = localStorage.getItem('admin_access_token');
                const response = await fetch(`/api/admin/applications/${appId}/entrance-interview`, {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify(updateData)
                });
                const resData = await response.json();
                if (!response.ok) {
                    throw new Error(resData.detail || 'Failed to update evaluation details');
                }
                alert(`Success! Updated Entrance & Interview evaluation for Application ID ${appId}.`);
                await loadAdminApplicationsList();
                await loadAdminAppDetails(appId);
            } catch (err) {
                showError('admin-msg-box', err.message);
            }
        });
    }
}

async function checkAdminAuth() {
    const adminToken = localStorage.getItem('admin_access_token');
    const adminRole = localStorage.getItem('admin_role') || 'scrutiny';
    const loginCard = document.getElementById('admin-login-card');
    const panelContent = document.getElementById('admin-panel-content');
    const rdPanelContent = document.getElementById('rd-panel-content');
    const dicPanelContent = document.getElementById('dic-panel-content');

    function hideAllPanels() {
        panelContent?.classList.add('hidden');
        rdPanelContent?.classList.add('hidden');
        dicPanelContent?.classList.add('hidden');
        Object.keys(AD_ROLE_TO_KEY).forEach(function(role) {
            var key = AD_ROLE_TO_KEY[role];
            var panel = document.getElementById('ad-panel-' + key);
            if (panel) panel.classList.add('hidden');
        });
    }

    if (!adminToken) {
        loginCard?.classList.remove('hidden');
        hideAllPanels();
        resetAdminLoginButton();
        return;
    }

    loginCard?.classList.add('hidden');
    updateModuleButtonsVisibility(adminRole);

    const ROLE_TITLES = {
        'rd': 'RD',
        'entrance_incharge': 'Entrance In-charge',
        'internal_examiner_1': 'Internal Examiner 1',
        'internal_examiner_2': 'Internal Examiner 2',
        'external_examiner_1': 'External Examiner 1',
        'external_examiner_2': 'External Examiner 2',
        'hod': 'HOD',
        'certification_incharge': 'Certification In-charge',
        'entrance_exam_dept_incharge': 'Entrance Exam Department In-charge',
        'qec_scrutinizer': 'QEC Scrutinizer',
        'supervisor': 'Supervisor'
    };

    const adminHeaderTitle = document.getElementById('admin-panel-header-title');
    if (adminHeaderTitle) {
        if (ROLE_TITLES[adminRole]) {
            const adminDept = localStorage.getItem('admin_department');
            const deptSuffix = adminDept ? ` (${adminDept})` : '';
            adminHeaderTitle.textContent = `🏛️ Directorate of Research — ${ROLE_TITLES[adminRole]} Dashboard${deptSuffix}`;
        } else {
            adminHeaderTitle.textContent = '🏛️ Directorate of Research — Scrutiny Dashboard';
        }
    }

    if (adminRole === 'research_director' || window.location.hash === '#rd') {
        hideAllPanels();
        rdPanelContent?.classList.remove('hidden');
        closeRdCandidateDetails();
        loadRdCandidatesDashboard();
    } else if (adminRole === 'rd') {
        hideAllPanels();
        loginCard?.classList.remove('hidden');
        resetAdminLoginButton();
        const roleSel = document.getElementById('admin-login-role');
        if (roleSel) {
            roleSel.value = 'rd';
            toggleAdminDeptRow();
        }
        return;
    } else if (isAssociateDeanRole(adminRole)) {
        hideAllPanels();
        showAssociateDeanDashboard(adminRole);
    } else if (adminRole === 'phd_admission_incharge') {
        hideAllPanels();
        dicPanelContent?.classList.remove('hidden');
        loadDicDashboard();
    } else if (['supervisor', 'qec_scrutinizer', 'department_scrutinizer', 'scrutinizer', 'committee', 'internal_expert_1', 'internal_expert_2', 'external_expert_1', 'external_expert_2', 'hod_chairman'].includes(adminRole)) {
        hideAllPanels();
        loginCard?.classList.remove('hidden');
        resetAdminLoginButton();
        const roleSel = document.getElementById('admin-login-role');
        if (roleSel) {
            roleSel.value = adminRole === 'scrutinizer' ? 'department_scrutinizer' : adminRole;
            toggleAdminDeptRow();
        }
    } else {
        hideAllPanels();
        panelContent?.classList.remove('hidden');
        const EXAM_ONLY_ROLES = ['entrance_incharge', 'entrance_exam_dept_incharge'];
        const INTERVIEW_ONLY_ROLES = ['internal_examiner_1', 'internal_examiner_2', 'external_examiner_1', 'external_examiner_2', 'certification_incharge'];
        if (EXAM_ONLY_ROLES.includes(adminRole)) {
            switchAdminSubtab('exam');
        } else if (INTERVIEW_ONLY_ROLES.includes(adminRole)) {
            switchAdminSubtab('interview');
        } else if (adminRole === 'hod') {
            switchAdminSubtab('hod');
        } else {
            switchAdminSubtab('scrutiny');
        }
    }
}

function updateModuleButtonsVisibility(adminRole) {
    const EXAM_ROLES = [
        "research_director", "dean",
        "associate_dean_circuit", "associate_dean_computer", "associate_dean_civil",
        "associate_dean_mechanical", "associate_dean_arts_science",
        "entrance_incharge", "entrance_exam_dept_incharge", "hod"
    ];
    const INTERVIEW_ROLES = [
        "certification_incharge", "rd",
        "internal_examiner_1", "internal_examiner_2",
        "external_examiner_1", "external_examiner_2",
        "hod", "research_director"
    ];

    const canExam = EXAM_ROLES.includes(adminRole);
    const canInterview = INTERVIEW_ROLES.includes(adminRole);

    const QUALIFYING_EXAM_ROLES = [
        "research_director",
        "dean",
        "associate_dean", "associate_dean_circuit", "associate_dean_computer", "associate_dean_civil",
        "associate_dean_mechanical", "associate_dean_arts_science",
        "hod", "supervisor", "qec_scrutinizer", "department_scrutinizer", "scrutinizer", "committee",
        "internal_examiner_1", "internal_examiner_2",
        "external_examiner_1", "external_examiner_2",
        "internal_expert_1", "internal_expert_2",
        "external_expert_1", "external_expert_2", "hod_chairman"
    ];
    const canQualifyingExam = QUALIFYING_EXAM_ROLES.includes(adminRole);

    // RD Panel Buttons
    const rdExamBtn = document.getElementById('rd-entrance-exam-btn');
    const rdInterviewBtn = document.getElementById('rd-interview-btn');
    const rdQualifyingExamBtn = document.getElementById('rd-qualifying-exam-btn');
    if (rdExamBtn) rdExamBtn.style.display = canExam ? 'inline-block' : 'none';
    if (rdInterviewBtn) rdInterviewBtn.style.display = canInterview ? 'inline-block' : 'none';
    if (rdQualifyingExamBtn) rdQualifyingExamBtn.style.display = canQualifyingExam ? 'inline-block' : 'none';

    // DIC Panel Buttons
    const dicExamBtn = document.getElementById('dic-entrance-exam-btn');
    const dicInterviewBtn = document.getElementById('dic-interview-btn');
    const dicQualifyingExamBtn = document.getElementById('dic-qualifying-exam-btn');
    if (dicExamBtn) dicExamBtn.style.display = canExam ? 'inline-block' : 'none';
    if (dicInterviewBtn) dicInterviewBtn.style.display = canInterview ? 'inline-block' : 'none';
    if (dicQualifyingExamBtn) dicQualifyingExamBtn.style.display = canQualifyingExam ? 'inline-block' : 'none';

    // Subtab Buttons
    const subtabScrutinyBtn = document.getElementById('admin-subtab-btn-scrutiny');
    const subtabEligibleBtn = document.getElementById('admin-subtab-btn-eligible');
    const subtabExamBtn = document.getElementById('admin-subtab-btn-exam');
    const subtabInterviewBtn = document.getElementById('admin-subtab-btn-interview');
    const subtabQualifyingExamBtn = document.getElementById('admin-subtab-btn-qualifying-exam');

    const NO_SCRUTINY_ROLES = [
        'entrance_incharge', 'entrance_exam_dept_incharge', 'hod',
        'internal_examiner_1', 'internal_examiner_2',
        'external_examiner_1', 'external_examiner_2',
        'certification_incharge'
    ];
    const hideScrutiny = (adminRole === 'rd') || NO_SCRUTINY_ROLES.includes(adminRole);
    // Scrutiny & Department-wise Eligible tabs are completely removed from RD dashboard navigation
    if (subtabScrutinyBtn) subtabScrutinyBtn.style.display = hideScrutiny ? 'none' : 'inline-block';
    if (subtabEligibleBtn) subtabEligibleBtn.style.display = hideScrutiny ? 'none' : 'inline-block';

    if (subtabExamBtn) subtabExamBtn.style.display = canExam ? 'inline-block' : 'none';
    if (subtabInterviewBtn) subtabInterviewBtn.style.display = canInterview ? 'inline-block' : 'none';
    if (subtabQualifyingExamBtn) subtabQualifyingExamBtn.style.display = canQualifyingExam ? 'inline-block' : 'none';

    if (typeof AD_ROLE_TO_KEY !== 'undefined') {
        Object.keys(AD_ROLE_TO_KEY).forEach(function(role) {
            var key = AD_ROLE_TO_KEY[role];
            var adQeBtn = document.getElementById('ad-' + key + '-qualifying-exam-btn');
            if (adQeBtn) adQeBtn.style.display = canQualifyingExam ? 'inline-block' : 'none';
        });
    }
}
window.updateModuleButtonsVisibility = updateModuleButtonsVisibility;


// =========================================================================
// ASSOCIATE DEAN DASHBOARD LOGIC (Separate from Research Director)
// =========================================================================

const AD_DEPARTMENTS = {
    'circuit': ['EEE', 'EIE', 'ECE'],
    'computer': ['CSE', 'IT'],
    'civil': ['CE', 'CHE'],
    'mechanical': ['ME'],
    'arts_science': ['PHY', 'CHY', 'MAT', 'ENG', 'CS']
};

const AD_ROLE_TO_KEY = {
    'associate_dean_circuit': 'circuit',
    'associate_dean_computer': 'computer',
    'associate_dean_civil': 'civil',
    'associate_dean_mechanical': 'mechanical',
    'associate_dean_arts_science': 'arts_science'
};

const AD_DEPT_TITLES = {
    'EEE': 'EEE', 'EIE': 'EIE', 'ECE': 'ECE',
    'CSE': 'CSE', 'IT': 'IT',
    'CE': 'CE', 'CHE': 'CHE',
    'ME': 'ME',
    'PHY': 'PHY', 'CHY': 'Chemistry', 'Chemistry': 'Chemistry', 'MAT': 'MAT', 'ENG': 'ENG', 'CS': 'CS'
};

let _currentAdDeptKey = null;
let _currentAdDeptCode = null;

const DEPT_TO_AD_BRANCH = {
    'EEE': 'circuit', 'EIE': 'circuit', 'ECE': 'circuit',
    'CSE': 'computer', 'IT': 'computer',
    'CE': 'civil', 'CHE': 'civil',
    'ME': 'mechanical',
    'PHY': 'arts_science', 'CHY': 'arts_science', 'Chemistry': 'arts_science',
    'MAT': 'arts_science', 'ENG': 'arts_science', 'CS': 'arts_science'
};

function isAssociateDeanRole(role) {
    return (role in AD_ROLE_TO_KEY) || (role === 'associate_dean');
}

function showAssociateDeanDashboard(role) {
    const dept = (localStorage.getItem('admin_department') || '').trim().toUpperCase();
    const deptKey = AD_ROLE_TO_KEY[role] || DEPT_TO_AD_BRANCH[dept] || 'circuit';
    if (!deptKey) return;

    Object.keys(AD_ROLE_TO_KEY).forEach(r => {
        const key = AD_ROLE_TO_KEY[r];
        const panel = document.getElementById('ad-panel-' + key);
        if (panel) panel.classList.add('hidden');
    });

    const panel = document.getElementById('ad-panel-' + deptKey);
    if (panel) panel.classList.remove('hidden');

    loadAdDeptCards(deptKey);
}

function loadAdDeptCards(deptKey) {
    const depts = AD_DEPARTMENTS[deptKey] || [];
    const container = document.getElementById('ad-' + deptKey + '-dept-cards');
    if (!container) return;

    container.innerHTML = '';
    depts.forEach(function(dept) {
        var card = document.createElement('div');
        card.className = 'ad-dept-card';
        card.onclick = function() { loadAdCandidates(deptKey, dept); };
        card.innerHTML =
            '<div class="ad-dept-icon">' + escapeHtml(dept) + '</div>' +
            '<h3 class="ad-dept-name">' + escapeHtml(AD_DEPT_TITLES[dept] || dept) + '</h3>' +
            '<div class="ad-dept-code">' + escapeHtml(dept) + '</div>' +
            '<div id="ad-' + deptKey + '-card-count-' + dept + '" class="ad-dept-count" style="font-size: 12px; color: #1E3A8A; font-weight: 700; margin-top: 8px;">Loading...</div>';
        container.appendChild(card);

        // Fetch forwarded-candidate count per department
        ApiClient.getAdForwardedCandidates().then(function(res) {
            var list = Array.isArray(res) ? res : [];
            var deptList = list.filter(function(c) {
                var code = String(c.department_code || '').toUpperCase();
                var target = String(dept).toUpperCase();
                if (target === 'CHEMISTRY' || target === 'CHY') return code === 'CHEMISTRY' || code === 'CHY' || code === 'CHEM';
                return code === target;
            });
            var countEl = document.getElementById('ad-' + deptKey + '-card-count-' + dept);
            if (countEl) {
                countEl.textContent = deptList.length + ' Forwarded Applicant' + (deptList.length !== 1 ? 's' : '');
            }
        }).catch(function(e) {
            var countEl = document.getElementById('ad-' + deptKey + '-card-count-' + dept);
            if (countEl) countEl.textContent = 'View Applicants';
        });
    });
}


function showAdDeptCards(deptKey) {
    _currentAdDeptKey = null;
    _currentAdDeptCode = null;
    var candContainer = document.getElementById('ad-' + deptKey + '-candidates-container');
    if (candContainer) candContainer.classList.add('hidden');
    var cardsContainer = document.getElementById('ad-' + deptKey + '-dept-cards');
    if (cardsContainer && cardsContainer.parentNode) cardsContainer.parentNode.style.display = 'block';
    loadAdDeptCards(deptKey);
}

async function loadAdCandidates(deptKey, deptCode, silent) {
    _currentAdDeptKey = deptKey;
    _currentAdDeptCode = deptCode;

    var tbody = document.getElementById('ad-' + deptKey + '-candidate-tbody');
    var container = document.getElementById('ad-' + deptKey + '-candidates-container');
    var countBadge = document.getElementById('ad-' + deptKey + '-candidate-count');
    var deptTitle = document.getElementById('ad-' + deptKey + '-candidate-dept-title');

    if (!tbody || !container) return;

    container.classList.remove('hidden');
    var cardsContainer = document.getElementById('ad-' + deptKey + '-dept-cards');
    if (cardsContainer && cardsContainer.parentNode) cardsContainer.parentNode.style.display = 'none';

    if (!silent) {
        tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:#64748b;padding:20px;">Loading forwarded applicants...</td></tr>';
        if (countBadge) countBadge.textContent = 'Loading...';
    }
    if (deptTitle) deptTitle.textContent = escapeHtml(AD_DEPT_TITLES[deptCode] || deptCode) + ' — Forwarded Applicants';

    try {
        // Fetch all forwarded-to-AD candidates for this AD's faculty group, then filter by specific dept
        var allForwarded = await ApiClient.getAdForwardedCandidates();
        var list = Array.isArray(allForwarded) ? allForwarded : [];

        // Filter to this specific department tab
        var deptList = list.filter(function(c) {
            var code = String(c.department_code || '').toUpperCase();
            var target = String(deptCode).toUpperCase();
            if (target === 'CHEMISTRY') return code === 'CHEMISTRY' || code === 'CHY' || code === 'CHEM';
            return code === target;
        });

        if (countBadge) countBadge.textContent = deptList.length + ' Forwarded';
        tbody.innerHTML = '';

        if (deptList.length === 0) {
            tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:#64748b;padding:20px;">No applicants forwarded for ' + escapeHtml(AD_DEPT_TITLES[deptCode] || deptCode) + ' yet.</td></tr>';
        } else {
            deptList.forEach(function(c) {
                var internalAppId = c.internal_application_id || c.application_id || '';
                var alreadyForwarded = c.forwarded_to_di;
                var diDecision = c.di_decision || '';
                var eligBg = c.system_eligibility === 'ELIGIBLE' ? '#16a34a' : (c.system_eligibility === 'INELIGIBLE' ? '#dc2626' : '#64748b');

                var forwardCell;
                if (diDecision) {
                    var decBg = diDecision === 'APPROVED' ? '#16a34a' : (diDecision === 'REJECTED' ? '#dc2626' : '#64748b');
                    forwardCell = '<span style="background:' + decBg + ';color:#fff;font-size:11px;padding:3px 8px;border-radius:4px;font-weight:600;">In-charge: ' + escapeHtml(diDecision) + '</span>';
                } else if (alreadyForwarded) {
                    forwardCell = '<span style="background:#16a34a;color:#fff;font-size:11px;padding:3px 8px;border-radius:4px;font-weight:600;">✓ Forwarded to In-charge</span>';
                } else {
                    forwardCell = '<button class="btn btn-blue btn-sm" style="font-size:11px;padding:4px 9px;" onclick="adForwardToDi(\'' + escapeHtml(internalAppId) + '\', this)">Forward to In-charge →</button>';
                }

                var pgScore = c.pg_score != null ? c.pg_score : (c.pg_percentage != null ? c.pg_percentage + '%' : '—');
                var adDeptId = c.department_id || c.permanent_application_id || '';
                var adDeptIdCell = adDeptId
                    ? '<code style="font-size:11px;font-weight:700;color:#1e3a8a;">' + escapeHtml(adDeptId) + '</code>'
                    : '<span style="font-size:11px;color:#94a3b8;font-style:italic;">—</span>';
                var adIdCell = '<div style="font-weight:600;color:#1e3a8a;font-size:12px;">' + escapeHtml(c.applicant_id || '-') + '</div>';
                var tr = document.createElement('tr');
                tr.innerHTML =
                    '<td style="padding:9px 10px;">' + adIdCell + '</td>' +
                    '<td style="padding:9px 10px;font-size:12px;"><div style="font-weight:600;">' + escapeHtml(c.scholar_name || '-') + '</div><div style="font-size:11px;color:#64748b;">' + escapeHtml(c.email || '') + '</div></td>' +
                    '<td style="padding:9px 10px;font-size:12px;">' + escapeHtml(c.ug_degree || '-') + '<br><span style="font-size:11px;color:#64748b;">' + escapeHtml(c.ug_branch || '') + '</span></td>' +
                    '<td style="padding:9px 10px;font-size:12px;">' + escapeHtml(c.pg_degree || '-') + '<br><span style="font-size:11px;color:#64748b;">' + escapeHtml(c.pg_branch || '') + '</span></td>' +
                    '<td style="padding:9px 10px;font-size:12px;">' + escapeHtml(String(pgScore)) + '</td>' +
                    '<td style="padding:9px 10px;">' + adDeptIdCell + '</td>' +
                    '<td style="padding:9px 10px;"><span style="background:' + eligBg + ';color:#fff;font-size:11px;padding:2px 7px;border-radius:4px;">' + escapeHtml(c.system_eligibility || 'N/A') + '</span></td>' +
                    '<td style="padding:9px 10px;"><button class="btn btn-white btn-sm" style="font-size:11px;padding:3px 7px;border:1.5px solid #1e3a8a;color:#1e3a8a;" onclick="openAdApplicantDetail(\'' + escapeHtml(c.applicant_id || '') + '\')">View</button></td>' +
                    '<td style="padding:9px 10px;">' + forwardCell + '</td>';
                tbody.appendChild(tr);
            });
        }
    } catch (err) {
        console.error('Failed to load AD forwarded candidates:', err);
        if (!silent) {
            tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:#dc2626;padding:20px;">Failed to load: ' + escapeHtml(err.message) + '</td></tr>';
        }
    }
}

// Update AD dept card counts to show forwarded count
async function loadAdDeptCardsForwarded(deptKey) {
    var depts = AD_DEPARTMENTS[deptKey] || [];
    try {
        var allForwarded = await ApiClient.getAdForwardedCandidates();
        var list = Array.isArray(allForwarded) ? allForwarded : [];
        depts.forEach(function(dept) {
            var countEl = document.getElementById('ad-' + deptKey + '-card-count-' + dept);
            var deptList = list.filter(function(c) {
                var code = String(c.department_code || '').toUpperCase();
                var target = String(dept).toUpperCase();
                if (target === 'CHEMISTRY' || target === 'CHY') return code === 'CHEMISTRY' || code === 'CHY' || code === 'CHEM';
                return code === target;
            });
            if (countEl) countEl.textContent = deptList.length + ' Forwarded Applicant' + (deptList.length !== 1 ? 's' : '');
        });
    } catch (e) {
        // ignore count errors silently
    }
}

async function adForwardToDi(appId, btnEl) {
    if (!appId) return;
    if (btnEl) { btnEl.disabled = true; btnEl.textContent = 'Forwarding...'; }
    try {
        await ApiClient.forwardToDi(appId, '');
        if (_currentAdDeptKey && _currentAdDeptCode) {
            await loadAdCandidates(_currentAdDeptKey, _currentAdDeptCode, true);
            await loadAdDeptCardsForwarded(_currentAdDeptKey);
        }
    } catch (err) {
        alert('Failed to forward to In-charge: ' + (err.message || 'Unknown error'));
        if (btnEl) { btnEl.disabled = false; btnEl.textContent = 'Forward to In-charge →'; }
    }
}
window.adForwardToDi = adForwardToDi;

async function adForwardAllToDi(deptKey, btnEl) {
    var deptCode = _currentAdDeptCode || '';
    if (btnEl) { btnEl.disabled = true; btnEl.textContent = 'Checking...'; }

    try {
        var allForwarded = await ApiClient.getAdForwardedCandidates();
        var list = Array.isArray(allForwarded) ? allForwarded : [];
        var targetList = list;
        if (deptCode) {
            targetList = list.filter(function(c) {
                var code = String(c.department_code || '').toUpperCase();
                var target = String(deptCode).toUpperCase();
                if (target === 'CHEMISTRY') return code === 'CHEMISTRY' || code === 'CHY' || code === 'CHEM';
                return code === target;
            });
        }
        var unforwarded = targetList.filter(function(c) {
            return !c.forwarded_to_di;
        });

        if (unforwarded.length === 0) {
            alert('All applicants ' + (deptCode ? 'for ' + (AD_DEPT_TITLES[deptCode] || deptCode) + ' ' : '') + 'are already forwarded to In-charge.');
            if (btnEl) { btnEl.disabled = false; btnEl.textContent = 'Forward All to In-charge →'; }
            return;
        }

        var promptMsg = deptCode
            ? 'Are you sure you want to forward all ' + unforwarded.length + ' unforwarded applicant(s) for ' + (AD_DEPT_TITLES[deptCode] || deptCode) + ' to Department In-charge? Already forwarded applicants will remain unchanged.'
            : 'Are you sure you want to forward all ' + unforwarded.length + ' unforwarded applicant(s) in your handled departments to Department In-charge? Already forwarded applicants will remain unchanged.';
        if (!confirm(promptMsg)) {
            if (btnEl) { btnEl.disabled = false; btnEl.textContent = 'Forward All to In-charge →'; }
            return;
        }

        if (btnEl) { btnEl.textContent = 'Forwarding All...'; }

        var res = await ApiClient.forwardAllToDi(deptCode, '');
        if (_currentAdDeptKey && _currentAdDeptCode) {
            await loadAdCandidates(_currentAdDeptKey, _currentAdDeptCode, true);
        }
        var activeKey = deptKey || _currentAdDeptKey;
        if (activeKey) {
            await loadAdDeptCardsForwarded(activeKey);
        }
        alert(res.message || 'All unforwarded applicants have been forwarded to Department In-charge.');
    } catch (err) {
        alert('Failed to forward all to In-charge: ' + (err.message || 'Unknown error'));
    } finally {
        if (btnEl) { btnEl.disabled = false; btnEl.textContent = 'Forward All to In-charge →'; }
    }
}
window.adForwardAllToDi = adForwardAllToDi;

// =========================================================================
// SHARED ADMIN APPLICANT DETAIL MODAL (used by AD and DIC panels)
// =========================================================================

function closeAdminDetailModal() {
    window._currentAdminDetailApplicantId = null;
    var modal = document.getElementById('admin-applicant-detail-modal');
    if (modal) modal.classList.add('hidden');
}
window.closeAdminDetailModal = closeAdminDetailModal;

// Close modal on backdrop click
document.addEventListener('click', function(e) {
    var modal = document.getElementById('admin-applicant-detail-modal');
    if (modal && e.target === modal) closeAdminDetailModal();
});

function renderAdminDetailModal(data) {
    var body = document.getElementById('admin-detail-modal-body');
    var subtitle = document.getElementById('admin-detail-modal-subtitle');
    if (!body) return;

    var academic = data.academic_details || data;
    var apps = Array.isArray(data.applications) ? data.applications : [];
    var docs = Array.isArray(data.documents)
        ? data.documents
        : (Array.isArray(data.uploaded_documents) ? data.uploaded_documents : []);

    if (subtitle) subtitle.textContent = 'Applicant ID: ' + escapeHtml(data.applicant_id || '-') + ' | ' + escapeHtml(data.scholar_name || data.name || '');

    // Personal info table
    var personalRows = [
        ['Name', data.scholar_name || data.name || '-'],
        ['Email', data.email || '-'],
        ['Date of Birth', data.dob || data.date_of_birth || '-'],
        ['Age', (data.age != null) ? (data.age + ' yrs') : (data.dob ? (calculateAge(data.dob) + ' yrs') : '-')],
        ['Gender', data.gender || '-'],
        ['Category', data.category || '-'],
        ['State / UT', data.state_ut_os || '-'],
        ['Mobile', data.mobile || data.phone || '-']
    ];
    var personalHtml = personalRows.map(function(r) {
        return '<tr><th style="padding:5px 8px;color:#64748b;font-weight:600;font-size:12px;width:38%;">'
            + escapeHtml(r[0]) + '</th><td style="padding:5px 8px;font-weight:700;font-size:12.5px;">'
            + escapeHtml(String(r[1])) + '</td></tr>';
    }).join('');

    // Academic info — backend returns UG/PG as nested objects (data.ug.*, data.pg.*)
    var ug = (data.ug && typeof data.ug === 'object') ? data.ug : {};
    var pg = (data.pg && typeof data.pg === 'object') ? data.pg : {};
    var pgScore = pg.pg_score != null ? pg.pg_score : (data.pg_score != null ? data.pg_score : '-');
    var fmtVal = function(v) { return (v !== null && v !== undefined && String(v).trim() !== '') ? escapeHtml(String(v)) : '-'; };
    var acRows = [
        ['UG Degree', fmtVal(ug.degree)],
        ['UG Branch', fmtVal(ug.branch)],
        ['UG University', fmtVal(ug.university)],
        ['UG College', fmtVal(ug.college)],
        ['UG Mark Type', fmtVal(ug.mark_type)],
        ['UG Mark Value', fmtVal(ug.mark_value)],
        ['UG Percentage', fmtVal(ug.percentage)],
        ['PG Degree', fmtVal(pg.degree)],
        ['PG Branch', fmtVal(pg.branch)],
        ['PG University', fmtVal(pg.university)],
        ['PG College', fmtVal(pg.college)],
        ['PG Mark Type', fmtVal(pg.mark_type)],
        ['PG Mark Value', fmtVal(pg.mark_value)],
        ['PG Percentage', fmtVal(pg.percentage)],
        ['PG Score', fmtVal(pgScore)],
        ['Eligibility', data.system_eligibility || '-']
    ];
    var acHtml = acRows.map(function(r) {
        return '<tr><th style="padding:5px 8px;color:#64748b;font-weight:600;font-size:12px;width:38%;">'
            + r[0] + '</th><td style="padding:5px 8px;font-weight:700;font-size:12.5px;">'
            + r[1] + '</td></tr>';
    }).join('');

    // Applied departments
    var appsHtml = '';
    if (apps.length > 0) {
        appsHtml = '<table style="width:100%;border-collapse:collapse;font-size:12px;">'
            + '<thead><tr>'
            + '<th style="background:#1e3a8a;color:#fff;padding:7px 10px;text-align:left;">Department</th>'
            + '<th style="background:#1e3a8a;color:#fff;padding:7px 10px;text-align:left;">Dept. ID</th>'
            + '<th style="background:#1e3a8a;color:#fff;padding:7px 10px;text-align:left;">Eligibility</th>'
            + '<th style="background:#1e3a8a;color:#fff;padding:7px 10px;text-align:left;">RD → AD</th>'
            + '<th style="background:#1e3a8a;color:#fff;padding:7px 10px;text-align:left;">AD → In-charge</th>'
            + '<th style="background:#1e3a8a;color:#fff;padding:7px 10px;text-align:left;">In-charge Decision</th>'
            + '<th style="background:#1e3a8a;color:#fff;padding:7px 10px;text-align:left;">Fee Status</th>'
            + '</tr></thead><tbody>';
        apps.forEach(function(app) {
            var dept = escapeHtml(app.department_code || app.department || '-');
            var rawAppDeptId = app.department_id || app.permanent_application_id || app.dept_id || '';
            var appDeptId = (rawAppDeptId && String(rawAppDeptId).trim())
                ? String(rawAppDeptId).trim()
                : (app.application_id && /^26[A-Z]{2,5}\d{4}$/.test(String(app.application_id).trim()) ? String(app.application_id).trim() : '');
            var deptIdHtml = appDeptId
                ? '<code style="font-weight:700;color:#1e3a8a;font-size:12px;">' + escapeHtml(appDeptId) + '</code>'
                : '<span style="color:#64748b;font-style:italic;font-size:11px;">Not Generated</span>';
            var elig = (app.system_eligibility || app.eligibility || 'PENDING').toUpperCase();
            var eligBg = elig === 'ELIGIBLE' ? '#16a34a' : (elig === 'INELIGIBLE' ? '#dc2626' : '#64748b');
            var eligReason = app.eligibility_reason || app.rejection_reason || '';
            var eligHtml = '<span style="background:' + eligBg + ';color:#fff;font-size:10.5px;padding:2px 7px;border-radius:4px;font-weight:600;">' + escapeHtml(elig) + '</span>'
                + (eligReason ? '<div style="font-size:10.5px;color:#64748b;margin-top:2px;max-width:140px;">' + escapeHtml(eligReason) + '</div>' : '');

            var fwdAD = app.forwarded_to_ad
                ? '<span style="background:#16a34a;color:#fff;font-size:10.5px;padding:2px 6px;border-radius:4px;font-weight:600;">✓ Forwarded</span>'
                : '<span style="background:#64748b;color:#fff;font-size:10.5px;padding:2px 6px;border-radius:4px;">Pending</span>';

            var fwdDI = (app.forwarded_to_di || app.forwarded_to_incharge || app.forwarded_to_dic)
                ? '<span style="background:#16a34a;color:#fff;font-size:10.5px;padding:2px 6px;border-radius:4px;font-weight:600;">✓ Forwarded</span>'
                : '<span style="background:#64748b;color:#fff;font-size:10.5px;padding:2px 6px;border-radius:4px;">Pending</span>';

            var diDec = (app.di_decision || 'PENDING').toUpperCase();
            var diBg = diDec === 'APPROVED' ? '#16a34a' : (diDec === 'REJECTED' ? '#dc2626' : '#64748b');
            var diRemarks = app.di_remarks || app.rejection_reason || '';
            var diHtml = '<span style="background:' + diBg + ';color:#fff;font-size:10.5px;padding:2px 7px;border-radius:4px;font-weight:600;">' + escapeHtml(diDec) + '</span>'
                + (diDec === 'REJECTED' && diRemarks ? '<div style="font-size:10px;color:#b91c1c;margin-top:2px;max-width:140px;font-weight:500;">' + escapeHtml(diRemarks) + '</div>' : '');

            var fee = (app.fee_status || (app.status === 'PAID' ? 'PAID' : 'PENDING')).toUpperCase();
            var feeBg = fee === 'PAID' ? '#16a34a' : '#d97706';
            var feeHtml = '<span style="background:' + feeBg + ';color:#fff;font-size:10.5px;padding:2px 6px;border-radius:4px;font-weight:600;">' + escapeHtml(fee) + '</span>';

            appsHtml += '<tr style="border-bottom:1px solid #f1f5f9;">'
                + '<td style="padding:6px 10px;font-weight:600;">' + dept + '</td>'
                + '<td style="padding:6px 10px;">' + deptIdHtml + '</td>'
                + '<td style="padding:6px 10px;">' + eligHtml + '</td>'
                + '<td style="padding:6px 10px;">' + fwdAD + '</td>'
                + '<td style="padding:6px 10px;">' + fwdDI + '</td>'
                + '<td style="padding:6px 10px;">' + diHtml + '</td>'
                + '<td style="padding:6px 10px;">' + feeHtml + '</td></tr>';
        });
        appsHtml += '</tbody></table>';
    } else {
        appsHtml = '<div style="color:#64748b;font-size:13px;padding:8px 0;">No department applications found.</div>';
    }

    // Documents — collected from all applications (backend nests docs inside each app)
    var adminToken = localStorage.getItem('admin_access_token') || '';
    var allDocs = [];
    if (Array.isArray(data.documents)) {
        allDocs = allDocs.concat(data.documents);
    }
    if (Array.isArray(data.uploaded_documents)) {
        allDocs = allDocs.concat(data.uploaded_documents);
    }
    apps.forEach(function(app) {
        if (Array.isArray(app.documents)) {
            allDocs = allDocs.concat(app.documents);
        }
    });
    // Deduplicate by document_id
    var seenIds = {};
    var docs = allDocs.filter(function(d) {
        var id = d.document_id || d.url || d.path || JSON.stringify(d);
        if (seenIds[id]) return false;
        seenIds[id] = true;
        return true;
    });
    var DOC_TYPE_LABELS = {
        'BIRTH_OR_HS_CERTIFICATE':        'Birth / High School Certificate',
        'HSC_MARK_SHEET':                 'H.Sc. Mark Sheet (10+2)',
        'UG_CERTIFICATE':                 'UG Degree Certificate',
        'PG_DEGREE_CERTIFICATE':          'PG Degree Certificate',
        'PG_COURSE_COMPLETION_CERTIFICATE':'PG Course Completion Certificate',
        'PG_MARK_SHEETS':                 'PG Mark Sheets',
        'TC_CONDUCT_CERTIFICATE':         'Transfer & Conduct Certificate',
        'RESIDENCE_CERTIFICATE':          'Residence Certificate',
        'COMMUNITY_CERTIFICATE':          'Community Certificate',
        'OBC_CERTIFICATE':                'OBC Certificate',
        'SC_CERTIFICATE':                 'SC Certificate',
        'ST_CERTIFICATE':                 'ST Certificate',
        'EWS_CERTIFICATE':                'EWS Certificate',
        'DISABILITY_CERTIFICATE':         'Disability Certificate',
        'RESEARCH_PROPOSAL':              'Research Proposal',
        'RESEARCH_PUBLICATIONS':          'Research Publications',
        'NOC_CERTIFICATE':                'No Objection Certificate (NOC)',
        'EXPERIENCE_CERTIFICATE':         'Experience Certificate',
        'AICTE_AFFILIATION_PROOF':        'AICTE Affiliation Proof',
        'OTHER_STATE_OBC_CERTIFICATE':    'Other State OBC Certificate',
        'FN_SPONSORSHIP_CERTIFICATE':     'FN Sponsorship Certificate',
        'PHOTOGRAPH':                     'Passport-size Photograph',
        'SIGNATURE':                      'Specimen Signature'
    };
    var docsHtml = '';
    if (docs.length > 0) {
        docsHtml = '<table style="width:100%;border-collapse:collapse;font-size:12.5px;">'
            + '<thead><tr>'
            + '<th style="background:#1e3a8a;color:#fff;padding:7px 10px;text-align:left;font-weight:700;">Document</th>'
            + '<th style="background:#1e3a8a;color:#fff;padding:7px 10px;text-align:left;font-weight:700;">Filename</th>'
            + '<th style="background:#1e3a8a;color:#fff;padding:7px 10px;text-align:left;font-weight:700;">Status</th>'
            + '<th style="background:#1e3a8a;color:#fff;padding:7px 10px;text-align:center;font-weight:700;">View</th>'
            + '</tr></thead><tbody>';
        docs.forEach(function(d) {
            var rawType = d.document_type || '';
            var label = DOC_TYPE_LABELS[rawType] || rawType.replace(/_/g, ' ') || 'Document';
            var filename = d.original_filename || d.filename || '-';
            var vStatus = d.verification_status || 'PENDING';
            var vBg = vStatus === 'VERIFIED' ? '#16a34a' : (vStatus === 'REJECTED' ? '#dc2626' : '#64748b');
            var url = d.file_url || d.url || d.path || '';
            var viewCell = '-';
            if (url) {
                var fullUrl = url.startsWith('/') ? (window.location.origin + url) : url;
                if (adminToken && fullUrl.indexOf('token=') === -1) {
                    fullUrl += (fullUrl.indexOf('?') === -1 ? '?' : '&') + 'token=' + encodeURIComponent(adminToken);
                }
                viewCell = '<a href="' + escapeHtml(fullUrl) + '" target="_blank" rel="noopener" '
                    + 'style="color:#0052cc;font-weight:700;font-size:12px;text-decoration:none;padding:3px 10px;'
                    + 'border:1.5px solid #bfdbfe;border-radius:4px;background:#eff6ff;display:inline-block;">View ↗</a>';
            }
            docsHtml += '<tr style="border-bottom:1px solid #f1f5f9;">'
                + '<td style="padding:7px 10px;font-weight:600;">' + escapeHtml(label) + '</td>'
                + '<td style="padding:7px 10px;color:#374151;word-break:break-all;">' + escapeHtml(filename) + '</td>'
                + '<td style="padding:7px 10px;"><span style="background:' + vBg + ';color:#fff;font-size:11px;padding:2px 7px;border-radius:4px;font-weight:600;">' + escapeHtml(vStatus) + '</span></td>'
                + '<td style="padding:7px 10px;text-align:center;">' + viewCell + '</td>'
                + '</tr>';
        });
        docsHtml += '</tbody></table>';
    } else {
        docsHtml = '<div style="color:#64748b;font-size:13px;padding:8px 0;">No documents uploaded.</div>';
    }

    function section(title, content) {
        return '<div style="background:#fff;border:1.5px solid #e2e8f0;border-radius:8px;padding:14px 18px;margin-bottom:14px;">'
            + '<div style="font-size:13.5px;font-weight:800;color:#1e3a8a;border-bottom:2px solid #dbeafe;padding-bottom:6px;margin-bottom:10px;">' + escapeHtml(title) + '</div>'
            + content + '</div>';
    }

    body.innerHTML =
        section('Personal Information', '<table style="width:100%;border-collapse:collapse;">' + personalHtml + '</table>') +
        section('Academic Qualifications', '<table style="width:100%;border-collapse:collapse;">' + acHtml + '</table>') +
        section('Applied Departments', appsHtml) +
        section('Uploaded Documents', docsHtml);
}

async function openAdminDetailModal(applicantId) {
    if (!applicantId) return;
    window._currentAdminDetailApplicantId = applicantId;
    var modal = document.getElementById('admin-applicant-detail-modal');
    var body = document.getElementById('admin-detail-modal-body');
    var subtitle = document.getElementById('admin-detail-modal-subtitle');
    if (!modal) return;
    modal.classList.remove('hidden');
    if (body) body.innerHTML = '<div style="text-align:center;padding:40px;color:#64748b;">Loading applicant details...</div>';
    if (subtitle) subtitle.textContent = 'Loading...';

    try {
        var data = await ApiClient.getRdCandidateDetails(applicantId);
        renderAdminDetailModal(data);
    } catch (err) {
        if (body) body.innerHTML = '<div style="text-align:center;padding:30px;color:#dc2626;">Failed to load details: '
            + escapeHtml(err.message || 'Unknown error') + '</div>';
    }
}
window.openAdminDetailModal = openAdminDetailModal;

function openAdApplicantDetail(applicantId) {
    if (!applicantId) return;
    openAdminDetailModal(applicantId);
}
window.openAdApplicantDetail = openAdApplicantDetail;


// Associate Dean logout handlers
Object.keys(AD_ROLE_TO_KEY).forEach(function(role) {
    var key = AD_ROLE_TO_KEY[role];
    var btn = document.getElementById('ad-' + key + '-logout-btn');
    if (btn) {
        btn.addEventListener('click', function() {
            localStorage.removeItem('admin_access_token');
            localStorage.removeItem('admin_role');
            localStorage.removeItem('admin_name');
            localStorage.removeItem('admin_department');
            resetAdminLoginButton();
            checkAdminAuth();
        });
    }
});

// =========================================================================
// POE-RP EXAMINATION SSO MODAL & NAVIGATION LOGIC
// =========================================================================
function openExamSelectionModal() {
    const modal = document.getElementById('exam-selection-modal');
    if (!modal) return;
    const role = localStorage.getItem('admin_role') || '';
    const dept = localStorage.getItem('admin_department') || '';

    let roleDisplay = role.replace(/_/g, ' ').toUpperCase();
    if (dept) roleDisplay += ` (${dept})`;

    let targetDisplay = 'POE-RP Examination Dashboard';
    if (role === 'research_director') {
        targetDisplay = 'Research Director Dashboard';
    } else if (role.startsWith('associate_dean')) {
        targetDisplay = 'Associate Dean Dashboard';
    } else if (role === 'dean') {
        targetDisplay = 'Dean Dashboard';
    } else if (role === 'hod') {
        targetDisplay = 'HOD Examination Dashboard';
    } else if (role === 'entrance_exam_dept_incharge') {
        targetDisplay = 'Department In-charge Dashboard';
    }

    const roleEl = document.getElementById('sso-modal-role-label');
    if (roleEl) roleEl.textContent = roleDisplay;
    const targetEl = document.getElementById('sso-modal-target-label');
    if (targetEl) targetEl.textContent = targetDisplay;

    const errorEl = document.getElementById('sso-error-alert');
    if (errorEl) {
        errorEl.classList.add('hidden');
        errorEl.textContent = '';
    }

    const launchBtn = document.getElementById('sso-launch-btn');
    if (launchBtn) {
        launchBtn.disabled = false;
        launchBtn.textContent = 'Open POE-RP Dashboard →';
    }

    modal.style.display = 'flex';
}

function closeExamSelectionModal() {
    const modal = document.getElementById('exam-selection-modal');
    if (modal) modal.style.display = 'none';
}

async function launchPoeRpWithSso() {
    const examSelect = document.getElementById('sso-exam-select');
    const examId = (examSelect && examSelect.value) || 'PHD_ENTRANCE_2026_27';
    const launchBtn = document.getElementById('sso-launch-btn');
    const errorEl = document.getElementById('sso-error-alert');

    if (launchBtn) {
        launchBtn.disabled = true;
        launchBtn.textContent = 'Generating Secure SSO Code...';
    }

    try {
        const res = await ApiClient.requestSsoCode(examId);
        if (res.target_url) {
            window.location.href = res.target_url;
        } else {
            throw new Error('Target SSO redirect URL not returned by server');
        }
    } catch (err) {
        if (errorEl) {
            errorEl.classList.remove('hidden');
            errorEl.textContent = err.message || 'Failed to authenticate Single Sign-On session.';
        }
        if (launchBtn) {
            launchBtn.disabled = false;
            launchBtn.textContent = 'Open POE-RP Dashboard →';
        }
    }
}

function normalizeSsoUrl(targetUrl) {
    if (!targetUrl) return targetUrl;
    try {
        const url = new URL(targetUrl);
        const curHost = window.location.hostname;
        if (curHost && (curHost === '127.0.0.1' || curHost === 'localhost')) {
            url.hostname = curHost;
            return url.toString();
        }
    } catch (_) {}
    return targetUrl;
}

async function launchDirectExamination(targetBtn) {
    if (targetBtn) {
        targetBtn.disabled = true;
        targetBtn.textContent = 'Launching POE-RP...';
    }

    try {
        const examId = 'PHD_ENTRANCE_2026_27';
        const res = await ApiClient.requestSsoCode(examId);
        if (res.target_url) {
            window.location.href = normalizeSsoUrl(res.target_url);
            setTimeout(() => { resetAdminLoginButton(); }, 3500);
        } else {
            throw new Error('Target SSO redirect URL not returned by server');
        }
    } catch (err) {
        console.error('Direct SSO launch failed:', err);
        resetAdminLoginButton();
        openExamSelectionModal();
        const errorEl = document.getElementById('sso-error-alert');
        if (errorEl) {
            errorEl.classList.remove('hidden');
            errorEl.textContent = err.message || 'Failed to authenticate Single Sign-On session.';
        }
    }
}

window.openExamSelectionModal = openExamSelectionModal;
window.closeExamSelectionModal = closeExamSelectionModal;
window.launchPoeRpWithSso = launchPoeRpWithSso;
window.launchDirectExamination = launchDirectExamination;

async function launchDirectInterview(targetBtn) {
    if (targetBtn) {
        targetBtn.disabled = true;
        targetBtn.textContent = 'Launching Interview & DRC...';
    }

    try {
        const cycleId = 'PHD_INTERVIEW_2026_27';
        const res = await ApiClient.requestInterviewSsoCode(cycleId);
        if (res.target_url) {
            window.location.href = normalizeSsoUrl(res.target_url);
            setTimeout(() => { resetAdminLoginButton(); }, 3500);
        } else {
            throw new Error('Target Interview SSO redirect URL not returned by server');
        }
    } catch (err) {
        console.error('Interview SSO launch failed:', err);
        resetAdminLoginButton();
        alert(err.message || 'Failed to authenticate Single Sign-On session for Interview module.');
    }
}
window.launchDirectInterview = launchDirectInterview;

async function launchDirectQualifyingExam(targetBtn) {
    if (targetBtn) {
        targetBtn.disabled = true;
        targetBtn.textContent = 'Launching Qualifying Exam...';
    }

    try {
        const res = await ApiClient.requestQualifyingExamSsoCode();
        if (res.target_url) {
            window.location.href = normalizeSsoUrl(res.target_url);
            setTimeout(() => { resetAdminLoginButton(); }, 3500);
        } else {
            throw new Error('Target Qualifying Exam SSO redirect URL not returned by server');
        }
    } catch (err) {
        console.error('Qualifying Exam SSO launch failed:', err);
        resetAdminLoginButton();
        alert(err.message || 'Failed to authenticate Single Sign-On session for Qualifying Examination.');
    }
}
window.launchDirectQualifyingExam = launchDirectQualifyingExam;

// Research Director Qualifying Examination button -> direct navigation
var rdQualifyingBtn = document.getElementById('rd-qualifying-exam-btn');
if (rdQualifyingBtn) {
    rdQualifyingBtn.addEventListener('click', function(e) {
        e.preventDefault();
        launchDirectQualifyingExam(rdQualifyingBtn);
    });
}

// Associate Dean Qualifying Examination buttons -> direct navigation
if (typeof AD_ROLE_TO_KEY !== 'undefined') {
    Object.keys(AD_ROLE_TO_KEY).forEach(function(role) {
        var key = AD_ROLE_TO_KEY[role];
        var btn = document.getElementById('ad-' + key + '-qualifying-exam-btn');
        if (btn) {
            btn.addEventListener('click', function(e) {
                e.preventDefault();
                launchDirectQualifyingExam(btn);
            });
        }
    });
}

// Research Director Interview button -> direct navigation
var rdInterviewBtn = document.getElementById('rd-interview-btn');
if (rdInterviewBtn) {
    rdInterviewBtn.addEventListener('click', function(e) {
        e.preventDefault();
        launchDirectInterview(rdInterviewBtn);
    });
}

// Associate Dean Entrance Examination buttons -> direct navigation
Object.keys(AD_ROLE_TO_KEY).forEach(function(role) {
    var key = AD_ROLE_TO_KEY[role];
    var btn = document.getElementById('ad-' + key + '-entrance-exam-btn');
    if (btn) {
        btn.addEventListener('click', function(e) {
            e.preventDefault();
            launchDirectExamination(btn);
        });
    }
});

// Research Director Entrance Examination button -> direct navigation to RD Overview!
var rdEntranceBtn = document.getElementById('rd-entrance-exam-btn');
if (rdEntranceBtn) {
    rdEntranceBtn.addEventListener('click', function(e) {
        e.preventDefault();
        launchDirectExamination(rdEntranceBtn);
    });
}

// =========================================================================
// RESEARCH DIRECTOR PORTAL LOGIC
// =========================================================================
let _rdCandidatesCache = [];

async function loadRdCandidatesDashboard(silent) {
    const puduContainer = document.getElementById('rd-puducherry-cards-container');
    const otherContainer = document.getElementById('rd-other-state-cards-container');
    if (!silent) {
        const loadMsg = '<div style="padding: 20px; color: #64748b; font-style: italic;">Loading applicants...</div>';
        if (puduContainer) puduContainer.innerHTML = loadMsg;
        if (otherContainer) otherContainer.innerHTML = loadMsg;
    }

    try {
        // Load ALL submitted applicants (scrutiny endpoint), not just eligible ones
        const applicants = await ApiClient.getRdAllApplicants();
        _rdCandidatesCache = Array.isArray(applicants) ? applicants : [];

        // Populate department filter dropdown
        const deptSelect = document.getElementById('rd-filter-dept');
        if (deptSelect) {
            const currentVal = deptSelect.value;
            const depts = new Map();
            _rdCandidatesCache.forEach(c => {
                const code = c.department_code || '';
                const name = c.department_name || code;
                if (code) depts.set(code, name);
            });
            let optionsHtml = '<option value="">All Departments</option>';
            Array.from(depts.entries()).sort((a, b) => a[1].localeCompare(b[1])).forEach(([code, name]) => {
                optionsHtml += `<option value="${escapeHtml(code)}">${escapeHtml(name)}</option>`;
            });
            deptSelect.innerHTML = optionsHtml;
            if (currentVal) deptSelect.value = currentVal;
        }

        renderRdCandidateCards();
    } catch (err) {
        console.error('Failed to load RD applicants:', err);
        const errMsg = `<div class="rd-empty-card" style="color:#dc2626;">Failed to load applicants: ${escapeHtml(err.message)}</div>`;
        if (puduContainer) puduContainer.innerHTML = errMsg;
        if (otherContainer) otherContainer.innerHTML = errMsg;
    }
}
window.loadRdCandidatesDashboard = loadRdCandidatesDashboard;


// =========================================================================
// REAL-TIME DATABASE SYNCHRONIZATION ENGINE
// =========================================================================
async function refreshActiveDashboard(silent) {
    try {
        // 1. Candidate Portal: refresh profile and applications if user is logged in
        if (ApiClient.getToken()) {
            var dashView = document.getElementById('dashboard-view');
            if (dashView && !dashView.classList.contains('hidden')) {
                await loadDashboard();
            }
        }

        // 2. Admin Dashboards
        var adminToken = localStorage.getItem('admin_access_token');
        var adminRole = localStorage.getItem('admin_role');
        if (adminToken) {
            // Research Director
            var rdPanel = document.getElementById('rd-panel-content');
            if (adminRole === 'research_director' && rdPanel && !rdPanel.classList.contains('hidden')) {
                await loadRdCandidatesDashboard(true);
            }

            // Associate Dean
            if (isAssociateDeanRole(adminRole)) {
                if (_currentAdDeptKey && _currentAdDeptCode) {
                    var candContainer = document.getElementById('ad-' + _currentAdDeptKey + '-candidates-container');
                    if (candContainer && !candContainer.classList.contains('hidden')) {
                        await loadAdCandidates(_currentAdDeptKey, _currentAdDeptCode, true);
                    }
                    await loadAdDeptCardsForwarded(_currentAdDeptKey);
                } else {
                    var deptKey = AD_ROLE_TO_KEY[adminRole];
                    if (deptKey) {
                        var panel = document.getElementById('ad-panel-' + deptKey);
                        if (panel && !panel.classList.contains('hidden')) {
                            loadAdDeptCards(deptKey);
                            await loadAdDeptCardsForwarded(deptKey);
                        }
                    }
                }
            }

            // Department In-charge
            if (adminRole === 'phd_admission_incharge') {
                var dicPanel = document.getElementById('dic-panel-content');
                if (dicPanel && !dicPanel.classList.contains('hidden')) {
                    await loadDicDashboard(true);
                }
            }

            // Scrutiny Committee / Super Admin
            var adminPanel = document.getElementById('admin-panel-content');
            if (adminPanel && !adminPanel.classList.contains('hidden')) {
                var scrutinyPane = document.getElementById('admin-pane-scrutiny');
                var eligiblePane = document.getElementById('admin-pane-eligible');
                var evalPane = document.getElementById('admin-pane-eval');
                if (scrutinyPane && !scrutinyPane.classList.contains('hidden')) {
                    await loadAdminScrutinyList();
                } else if (eligiblePane && !eligiblePane.classList.contains('hidden')) {
                    await loadAdminEligibleList();
                } else if (evalPane && !evalPane.classList.contains('hidden')) {
                    await loadAdminApplicationsList();
                }
            }

            // If Applicant Detail Modal is currently open, refresh its data too
            if (window._currentAdminDetailApplicantId) {
                var modal = document.getElementById('admin-applicant-detail-modal');
                if (modal && !modal.classList.contains('hidden')) {
                    var modalData = await ApiClient.getRdCandidateDetails(window._currentAdminDetailApplicantId);
                    renderAdminDetailModal(modalData);
                }
            }
        }
    } catch (e) {
        if (!silent) console.error('Dashboard synchronization error:', e);
    }
}
window.refreshActiveDashboard = refreshActiveDashboard;

// Unified Periodic Refresh (every 15 seconds)
setInterval(function() {
    refreshActiveDashboard(true);
}, 15000);

// Auto-refresh when tab/window gains focus
window.addEventListener('focus', function() {
    refreshActiveDashboard(true);
});

// Auto-refresh on visibility change (user returns to browser tab)
document.addEventListener('visibilitychange', function() {
    if (document.visibilityState === 'visible') {
        refreshActiveDashboard(true);
    }
});

function applyRdCandidateFilters() {
    renderRdCandidateCards();
}
window.applyRdCandidateFilters = applyRdCandidateFilters;

function isPuducherryCandidate(cand) {
    const s = String(cand.state_ut_os || '').trim().toLowerCase();
    const r = String(cand.region || '').trim().toUpperCase();
    return s === 'puducherry' || s === 'pondicherry' || s === 'ut' || s === 'union territory' || r === 'UT';
}

function renderRdCandidateCards() {
    const deptFilter = (document.getElementById('rd-filter-dept')?.value || '').trim().toLowerCase();
    const searchFilter = (document.getElementById('rd-search-input')?.value || '').trim().toLowerCase();

    const filtered = _rdCandidatesCache.filter(c => {
        if (deptFilter) {
            const cCode = String(c.department_code || '').trim().toLowerCase();
            const cName = String(c.department_name || '').trim().toLowerCase();
            if (cCode !== deptFilter && cName !== deptFilter) return false;
        }
        if (searchFilter) {
            const name = String(c.scholar_name || '').toLowerCase();
            const appId = String(c.applicant_id || '').toLowerCase();
            const deptN = String(c.department_name || '').toLowerCase();
            const state = String(c.state_ut_os || '').toLowerCase();
            const appCode = String(c.application_id || '').toLowerCase();
            if (!name.includes(searchFilter) && !appId.includes(searchFilter) &&
                !deptN.includes(searchFilter) && !state.includes(searchFilter) &&
                !appCode.includes(searchFilter)) return false;
        }
        return true;
    });

    const puduList = filtered.filter(c => isPuducherryCandidate(c));
    const otherList = filtered.filter(c => !isPuducherryCandidate(c));

    // Update counts
    const puduCountEl = document.getElementById('rd-puducherry-count');
    const otherCountEl = document.getElementById('rd-other-state-count');
    const totalCountEl = document.getElementById('rd-total-count');
    const puduBadge = document.getElementById('rd-puducherry-header-badge');
    const otherBadge = document.getElementById('rd-other-state-header-badge');
    if (puduCountEl) puduCountEl.textContent = puduList.length;
    if (otherCountEl) otherCountEl.textContent = otherList.length;
    if (totalCountEl) totalCountEl.textContent = filtered.length;
    if (puduBadge) puduBadge.textContent = `${puduList.length} Applicants`;
    if (otherBadge) otherBadge.textContent = `${otherList.length} Applicants`;

    // Build a table row for each applicant-department pair
    const renderTableRows = (list) => {
        if (list.length === 0) return '<tr><td colspan="9" style="text-align:center;padding:20px;color:#64748b;">No applicants in this category.</td></tr>';
        return list.map(c => {
            const appId = escapeHtml(c.applicant_id || 'N/A');
            const name = escapeHtml(c.scholar_name || 'N/A');
            const dept = escapeHtml(c.department_name || c.department_code || 'N/A');
            const deptCode = c.department_code || '';
            const internalAppId = c.internal_application_id || c.application_id || '';
const eligBg = c.system_eligibility === 'ELIGIBLE' ? '#16a34a' : (c.system_eligibility === 'INELIGIBLE' ? '#dc2626' : '#64748b');
            const eligLabel = escapeHtml(c.system_eligibility || 'PENDING');
            const forwarded = c.forwarded_to_ad;
            const forwardBtn = forwarded
                ? `<span style="background:#16a34a;color:#fff;font-size:11px;padding:3px 8px;border-radius:4px;font-weight:600;">✓ Forwarded to AD</span>`
                : `<button class="btn btn-blue btn-sm" style="font-size:11.5px;padding:5px 10px;" onclick="rdForwardToAd('${escapeHtml(internalAppId)}', this)" title="Forward to Associate Dean">Forward to AD →</button>`;
            const pgScore = c.pg_score != null ? escapeHtml(String(c.pg_score)) : (c.pg_percentage != null ? escapeHtml(String(c.pg_percentage)) + '%' : '—');
            const rdDeptId = c.department_id || c.permanent_application_id || '';
            const rdDeptIdCell = rdDeptId
                ? '<code style="font-size:11px;font-weight:700;color:#1e3a8a;">' + escapeHtml(rdDeptId) + '</code>'
                : '<span style="font-size:11px;color:#94a3b8;font-style:italic;">—</span>';
            return `<tr>
                <td style="padding:10px 12px;font-weight:600;color:#1e3a8a;">${appId}</td>
                <td style="padding:10px 12px;">
                    <div style="font-weight:600;">${name}</div>
                    <div style="font-size:11.5px;color:#64748b;">${escapeHtml(c.email || '')}</div>
                </td>
                <td style="padding:10px 12px;">${dept}<div style="font-size:11px;color:#64748b;">${escapeHtml(deptCode)}</div></td>
                <td style="padding:10px 12px;">${rdDeptIdCell}</td>
                <td style="padding:10px 12px;font-size:12px;">${pgScore}</td>
                <td style="padding:10px 12px;"><span style="background:${eligBg};color:#fff;font-size:11px;padding:3px 7px;border-radius:4px;">${eligLabel}</span></td>
                <td style="padding:10px 12px;">
                    <button class="btn btn-white btn-sm" style="font-size:11px;padding:4px 8px;border:1.5px solid #1e3a8a;color:#1e3a8a;" onclick="openRdCandidateDetails('${escapeHtml(c.applicant_id || '')}')">View Details</button>
                </td>
                <td style="padding:10px 12px;">${forwardBtn}</td>
            </tr>`;
        }).join('');
    };

    const tableWrap = (rows) => `
        <div style="overflow-x:auto;">
            <table style="width:100%;border-collapse:collapse;font-size:13px;">
                <thead><tr style="background:#f1f5f9;border-bottom:2px solid #e2e8f0;">
                    <th style="padding:10px 12px;text-align:left;font-weight:700;color:#1e3a8a;">Applicant ID</th>
                    <th style="padding:10px 12px;text-align:left;font-weight:700;color:#1e3a8a;">Name / Email</th>
                    <th style="padding:10px 12px;text-align:left;font-weight:700;color:#1e3a8a;">Department</th>
                    <th style="padding:10px 12px;text-align:left;font-weight:700;color:#1e3a8a;">Dept ID</th>
                    <th style="padding:10px 12px;text-align:left;font-weight:700;color:#1e3a8a;">PG Score</th>
                    <th style="padding:10px 12px;text-align:left;font-weight:700;color:#1e3a8a;">Eligibility</th>
                    <th style="padding:10px 12px;text-align:left;font-weight:700;color:#1e3a8a;">Details</th>
                    <th style="padding:10px 12px;text-align:left;font-weight:700;color:#1e3a8a;">Forward</th>
                </tr></thead>
                <tbody>${rows}</tbody>
            </table>
        </div>`;

    const puduContainer = document.getElementById('rd-puducherry-cards-container');
    const otherContainer = document.getElementById('rd-other-state-cards-container');
    if (puduContainer) puduContainer.innerHTML = tableWrap(renderTableRows(puduList));
    if (otherContainer) otherContainer.innerHTML = tableWrap(renderTableRows(otherList));
}
window.renderRdCandidateCards = renderRdCandidateCards;

async function rdForwardToAd(appId, btnEl) {
    if (!appId) return;
    if (btnEl) { btnEl.disabled = true; btnEl.textContent = 'Forwarding...'; }
    try {
        await ApiClient.forwardToAd(appId, '');
        // Reload silently to update status
        await loadRdCandidatesDashboard(true);
        renderRdCandidateCards();
    } catch (err) {
        alert('Failed to forward: ' + (err.message || 'Unknown error'));
        if (btnEl) { btnEl.disabled = false; btnEl.textContent = 'Forward to AD →'; }
    }
}
window.rdForwardToAd = rdForwardToAd;

async function rdForwardAllToAd(btnEl) {
    var deptFilter = (document.getElementById('rd-filter-dept')?.value || '').trim();
    var unforwarded = _rdCandidatesCache.filter(function(c) {
        if (c.forwarded_to_ad) return false;
        if (deptFilter) {
            var cCode = String(c.department_code || '').trim().toLowerCase();
            var cName = String(c.department_name || '').trim().toLowerCase();
            if (cCode !== deptFilter.toLowerCase() && cName !== deptFilter.toLowerCase()) return false;
        }
        return true;
    });

    if (unforwarded.length === 0) {
        alert('All applicants ' + (deptFilter ? 'for ' + deptFilter + ' ' : '') + 'are already forwarded to Associate Dean.');
        return;
    }

    var promptMsg = deptFilter
        ? 'Are you sure you want to forward all ' + unforwarded.length + ' unforwarded applicant(s) for ' + deptFilter + ' to Associate Dean? Already forwarded applicants will remain unchanged.'
        : 'Are you sure you want to forward all ' + unforwarded.length + ' unforwarded applicant(s) to Associate Dean? Already forwarded applicants will remain unchanged.';
    if (!confirm(promptMsg)) {
        return;
    }

    if (btnEl) { btnEl.disabled = true; btnEl.textContent = 'Forwarding All...'; }
    try {
        var res = await ApiClient.forwardAllToAd(deptFilter, '');
        await loadRdCandidatesDashboard(true);
        renderRdCandidateCards();
        alert(res.message || 'All unforwarded applicants have been forwarded to Associate Dean.');
    } catch (err) {
        alert('Failed to forward all: ' + (err.message || 'Unknown error'));
    } finally {
        if (btnEl) { btnEl.disabled = false; btnEl.textContent = 'Forward All to AD →'; }
    }
}
window.rdForwardAllToAd = rdForwardAllToAd;



function closeRdCandidateDetails() {
    document.getElementById('rd-candidate-detail-view')?.classList.add('hidden');
    document.getElementById('rd-candidates-list-view')?.classList.remove('hidden');
}
window.closeRdCandidateDetails = closeRdCandidateDetails;

async function openRdCandidateDetails(identifier) {
    if (!identifier) return;

    document.getElementById('rd-candidates-list-view')?.classList.add('hidden');
    const detailView = document.getElementById('rd-candidate-detail-view');
    const container = document.getElementById('rd-candidate-detail-container');
    detailView?.classList.remove('hidden');

    if (container) {
        container.innerHTML = `
            <div style="padding: 60px 20px; text-align: center;">
                <div class="spinner"></div>
                <div style="margin-top: 15px; color: #64748b; font-weight: 600;">Loading full candidate dossier...</div>
            </div>
        `;
    }

    try {
        const cand = await ApiClient.getRdCandidateDetails(identifier);
        renderRdCandidateDetailsView(cand);
    } catch (err) {
        console.error('Failed to load candidate details:', err);
        if (container) {
            container.innerHTML = `
                <div class="portal-card" style="padding: 30px; text-align: center;">
                    <div style="color: #dc2626; font-size: 16px; font-weight: 700; margin-bottom: 10px;">Failed to load candidate details</div>
                    <div style="color: #64748b; margin-bottom: 20px;">${escapeHtml(err.message)}</div>
                    <button type="button" class="btn btn-blue btn-sm" onclick="closeRdCandidateDetails()">&larr; Return to Candidate List</button>
                </div>
            `;
        }
    }
}
window.openRdCandidateDetails = openRdCandidateDetails;

function renderRdCandidateDetailsView(cand) {
    const container = document.getElementById('rd-candidate-detail-container');
    if (!container) return;

    const ug = cand.ug || {};
    const pg = cand.pg || {};
    const apps = Array.isArray(cand.applications) ? cand.applications : [];
    const isUt = (cand.region === 'UT') || (String(cand.state_ut_os || '').toLowerCase() === 'puducherry');

    const formatVal = (v) => (v !== null && v !== undefined && String(v).trim() !== '') ? escapeHtml(String(v)) : '<span style="color: #94a3b8; font-weight: 400;">Not Available</span>';
    const formatScore = (v, suffix = '') => (v !== null && v !== undefined && String(v).trim() !== '') ? `${escapeHtml(String(v))}${suffix}` : '<span style="color: #94a3b8; font-weight: 400;">-</span>';

    // Build Applied Departments section
    let appsHtml = '';
    if (apps.length === 0) {
        appsHtml = '<div style="color: #94a3b8; font-style: italic; padding: 10px 0;">No applied department records found.</div>';
    } else {
        appsHtml = apps.map((app, idx) => {
            const ent = app.entrance || {};
            const intv = app.interview || {};

                    const rawDeptId = app.department_id || app.permanent_application_id || app.dept_id || '';
                    const displayDeptId = (rawDeptId && String(rawDeptId).trim())
                        ? String(rawDeptId).trim()
                        : (app.application_id && /^26[A-Z]{2,5}\d{4}$/.test(String(app.application_id).trim()) ? String(app.application_id).trim() : '');
                    const diDec = (app.di_decision || 'PENDING').toUpperCase();
                    const diRemarks = app.di_remarks || app.rejection_reason || '';

                    return `
                <div style="background: #f8fafc; border: 1.5px solid #e2e8f0; border-radius: 8px; padding: 18px 20px; margin-bottom: 16px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 12px; border-bottom: 1px solid #e2e8f0; padding-bottom: 10px;">
                        <div>
                            <span class="badge" style="background: #1e3a8a; color: #fff; font-size: 11.5px; padding: 3px 8px; border-radius: 4px; margin-right: 6px;">Dept #${idx + 1}</span>
                            <strong style="font-size: 15px; color: #1e3a8a;">${escapeHtml(app.department_name || app.department_code || 'N/A')}</strong>
                            <span style="font-size: 12px; color: #64748b; margin-left: 6px;">(${escapeHtml(app.department_code || '')})</span>
                        </div>
                        <div style="display: flex; gap: 8px; align-items: center;">
                            <span class="badge ${app.is_published ? 'badge-success' : 'badge-warning'}">${app.is_published ? '✓ Published on Portal' : 'Unpublished'}</span>
                            <span class="badge ${app.fee_status === 'PAID' ? 'badge-success' : 'badge-warning'}">${app.fee_status === 'PAID' ? 'PAID' : 'PENDING'}</span>
                        </div>
                    </div>

                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 14px; margin-bottom: 16px; font-size: 13px;">
                        <div>
                            <span style="color: #64748b; font-size: 12px; display: block;">Department ID:</span>
                            ${displayDeptId ? `<strong style="font-family: monospace; color: #1e3a8a; font-size: 13px;">${escapeHtml(displayDeptId)}</strong>` : '<span style="color: #64748b; font-style: italic; font-size: 12px;">Not Generated</span>'}
                        </div>
                        <div>
                            <span style="color: #64748b; font-size: 12px; display: block;">System Eligibility:</span>
                            <strong class="${app.system_eligibility === 'ELIGIBLE' ? 'text-success' : 'text-danger'}">${escapeHtml(app.system_eligibility || '-')}</strong>
                            ${app.eligibility_reason ? `<div style="font-size: 11.5px; color: #64748b;">${escapeHtml(app.eligibility_reason)}</div>` : ''}
                        </div>
                        <div>
                            <span style="color: #64748b; font-size: 12px; display: block;">Forwarding Workflow:</span>
                            <div style="font-size: 11.5px; margin-top: 2px;">
                                <span class="badge" style="background:${app.forwarded_to_ad ? '#16a34a' : '#64748b'};color:#fff;font-size:10px;padding:2px 5px;border-radius:3px;">${app.forwarded_to_ad ? '✓ To AD' : 'RD Pending'}</span>
                                <span class="badge" style="background:${app.forwarded_to_di ? '#16a34a' : '#64748b'};color:#fff;font-size:10px;padding:2px 5px;border-radius:3px;margin-left:3px;">${app.forwarded_to_di ? '✓ To In-charge' : 'AD Pending'}</span>
                            </div>
                        </div>
                        <div>
                            <span style="color: #64748b; font-size: 12px; display: block;">In-charge Decision:</span>
                            <strong class="${diDec === 'APPROVED' ? 'text-success' : (diDec === 'REJECTED' ? 'text-danger' : 'text-warning')}">${escapeHtml(diDec)}</strong>
                            ${diDec === 'REJECTED' && diRemarks ? `<div style="font-size: 11.5px; color: #dc2626; font-weight: 500;">${escapeHtml(diRemarks)}</div>` : ''}
                        </div>
                    </div>

                    <!-- Evaluation Scores Grid -->
                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 14px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 6px; padding: 14px;">
                        <!-- Entrance Examination Scores -->
                        <div>
                            <div style="font-size: 13px; font-weight: 800; color: #1e40af; margin-bottom: 8px; border-bottom: 1px dashed #cbd5e1; padding-bottom: 4px;">
                                📝 Entrance Examination Evaluation
                            </div>
                            <table class="rd-info-table" style="font-size: 12px;">
                                <tr><th>Status:</th><td>${formatScore(ent.status)}</td></tr>
                                <tr><th>Entrance Marks:</th><td><strong>${formatScore(ent.marks, ' / 100')}</strong></td></tr>
                                <tr><th>Entrance Rank:</th><td>${formatScore(ent.rank)}</td></tr>
                            </table>
                        </div>

                        <!-- Interview Evaluation Scores -->
                        <div>
                            <div style="font-size: 13px; font-weight: 800; color: #047857; margin-bottom: 8px; border-bottom: 1px dashed #cbd5e1; padding-bottom: 4px;">
                                🗣️ Interview (DRC) Evaluation
                            </div>
                            <table class="rd-info-table" style="font-size: 12px;">
                                <tr><th>Status:</th><td>${formatScore(intv.status)}</td></tr>
                                <tr><th>Interview Marks:</th><td><strong>${formatScore(intv.marks, ' / 30')}</strong></td></tr>
                                <tr><th>Merit Rank:</th><td>${formatScore(intv.rank)}</td></tr>
                                <tr><th>DRC Recommendation:</th><td>${intv.result ? `<span class="badge ${intv.result === 'RECOMMENDED' ? 'badge-success' : 'badge-danger'}">${escapeHtml(intv.result)}</span>` : '<span style="color: #94a3b8;">-</span>'}</td></tr>
                                <tr><th>Committee Remarks:</th><td>${formatScore(intv.message)}</td></tr>
                            </table>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    container.innerHTML = `
        <!-- CANDIDATE DOSSIER TOP BANNER -->
        <div class="rd-detail-header-card">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:15px;">
                <div>
                    <div style="display:flex; align-items:center; gap:10px; margin-bottom:8px; flex-wrap:wrap;">
                        <span class="rd-app-id-pill" style="background:#ffffff; color:#1e3a8a; font-size:14px; padding:4px 12px; font-weight:800;">
                            ${escapeHtml(cand.applicant_id || 'N/A')}
                        </span>
                        <span class="badge" style="background:${isUt ? '#3b82f6' : '#10b981'}; color:#fff; font-size:12px; padding:4px 12px; border-radius:12px; font-weight:700;">
                            ${isUt ? '🌴 Puducherry Candidate' : '🌐 Other State Candidate'}
                        </span>
                        <span class="badge" style="background:rgba(255,255,255,0.2); color:#fff; font-size:12px; padding:4px 12px; border-radius:12px;">
                            Category: ${escapeHtml(cand.category || 'General')}
                        </span>
                    </div>
                    <h2 style="font-size:26px; font-weight:800; margin:0 0 6px 0; color:#fff;">${escapeHtml(cand.name || 'Candidate Name')}</h2>
                    <div style="font-size:13.5px; color:#cbd5e1;">
                        Mode of Study: <strong>${escapeHtml(cand.mode_of_study || 'Full-Time')}</strong> 
                        ${cand.fn_category ? ' • <span class="badge badge-warning">Foreign National</span>' : ''}
                    </div>
                </div>
                <div style="text-align:right;">
                    <div style="font-size:11.5px; color:#94a3b8; text-transform:uppercase; letter-spacing:0.5px; font-weight:700;">DIRECTORATE OF RESEARCH</div>
                    <div style="font-size:13px; color:#e2e8f0; margin-top:4px;">Official Candidate Dossier</div>
                </div>
            </div>
        </div>

        <div class="rd-detail-grid">
            <!-- SECTION 1: PERSONAL & CONTACT IDENTIFICATION -->
            <div class="rd-detail-section">
                <div class="rd-detail-section-title">
                    <span>👤</span> Personal &amp; Contact Identification
                </div>
                <table class="rd-info-table">
                    <tr><th>Applicant ID:</th><td><code style="font-weight:700; color:#1e3a8a;">${formatVal(cand.applicant_id)}</code></td></tr>
                    <tr><th>Full Name:</th><td><strong>${formatVal(cand.name)}</strong></td></tr>
                    <tr><th>Email Address:</th><td><a href="mailto:${escapeHtml(cand.email || '')}" style="color:#2563eb; text-decoration:none;">${formatVal(cand.email)}</a></td></tr>
                    <tr><th>Phone / Mobile:</th><td>${formatVal(cand.phone)}</td></tr>
                    <tr><th>Gender:</th><td>${formatVal(cand.gender)}</td></tr>
                    <tr><th>Category:</th><td><span class="badge badge-info" style="font-size:12px;">${formatVal(cand.category)}</span></td></tr>
                    <tr><th>State / UT:</th><td><strong>${formatVal(cand.state_ut_os)}</strong></td></tr>
                    <tr><th>Region Classification:</th><td><span class="badge ${isUt ? 'badge-primary' : 'badge-success'}">${isUt ? 'Puducherry (UT)' : 'Other State (OS)'}</span></td></tr>
                </table>
            </div>

            <!-- SECTION 2: ACADEMIC DETAILS - UNDERGRADUATE (UG) -->
            <div class="rd-detail-section">
                <div class="rd-detail-section-title">
                    <span>🎓</span> Academic Details — Undergraduate (UG)
                </div>
                <table class="rd-info-table">
                    <tr><th>Degree:</th><td><strong>${formatVal(ug.degree)}</strong></td></tr>
                    <tr><th>Branch / Specialization:</th><td>${formatVal(ug.branch)}</td></tr>
                    <tr><th>College / Institute:</th><td>${formatVal(ug.college)}</td></tr>
                    <tr><th>University:</th><td>${formatVal(ug.university)}</td></tr>
                    <tr><th>Mark Evaluation Type:</th><td>${formatVal(ug.mark_type)}</td></tr>
                    <tr><th>Marks / CGPA:</th><td>${formatScore(ug.mark_value)}</td></tr>
                    <tr><th>Percentage (%):</th><td><strong>${formatScore(ug.percentage, '%')}</strong></td></tr>
                </table>
            </div>

            <!-- SECTION 3: ACADEMIC DETAILS - POSTGRADUATE (PG) -->
            <div class="rd-detail-section" style="grid-column: 1 / -1;">
                <div class="rd-detail-section-title">
                    <span>🔬</span> Academic Details — Postgraduate (PG)
                </div>
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px;">
                    <table class="rd-info-table">
                        <tr><th>Degree:</th><td><strong>${formatVal(pg.degree)}</strong></td></tr>
                        <tr><th>Branch / Specialization:</th><td>${formatVal(pg.branch)}</td></tr>
                        <tr><th>College / Institute:</th><td>${formatVal(pg.college)}</td></tr>
                        <tr><th>University:</th><td>${formatVal(pg.university)}</td></tr>
                    </table>
                    <table class="rd-info-table">
                        <tr><th>Mark Evaluation Type:</th><td>${formatVal(pg.mark_type)}</td></tr>
                        <tr><th>Marks / CGPA:</th><td>${formatScore(pg.mark_value)}</td></tr>
                        <tr><th>Percentage (%):</th><td><strong>${formatScore(pg.percentage, '%')}</strong></td></tr>
                        <tr><th>Calculated PG Score (/20):</th><td><span class="badge badge-success" style="font-size: 13px; font-weight: 800;">${formatScore(pg.pg_score, ' / 20')}</span></td></tr>
                    </table>
                </div>
            </div>

            <!-- SECTION 4: APPLIED DEPARTMENTS & EVALUATION -->
            <div class="rd-detail-section" style="grid-column: 1 / -1;">
                <div class="rd-detail-section-title">
                    <span>🏛️</span> Applied Department(s), Scrutiny &amp; Evaluation Results
                </div>
                ${appsHtml}
            </div>
        </div>
    `;
}
window.renderRdCandidateDetailsView = renderRdCandidateDetailsView;

async function loadAdminApplicationsList() {
    try {
        const token = localStorage.getItem('admin_access_token');
        const res = await fetch('/api/admin/applications', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!res.ok) {
            if (res.status === 401 || res.status === 403) {
                localStorage.removeItem('admin_access_token');
                checkAdminAuth();
                return;
            }
            throw new Error('Failed to load admin applications');
        }
        const apps = await res.json();
        _adminAppsCache = apps;

        // Populate filter dropdowns
        populateAdminFilters(apps);

        // Render table
        renderAdminAppsTable();

        // Update count badge
        const badge = document.getElementById('admin-apps-count-badge');
        if (badge) badge.textContent = `${apps.length} Candidates`;

    } catch (e) {
        showError('admin-msg-box', e.message);
    }
}

function populateAdminFilters(apps) {
    const deptSelect = document.getElementById('admin-filter-dept');
    const catSelect = document.getElementById('admin-filter-category');
    if (!deptSelect || !catSelect) return;

    const currentDept = deptSelect.value;
    const currentCat = catSelect.value;

    // Unique departments
    const depts = [...new Set(apps.map(a => a.department).filter(Boolean))].sort();
    deptSelect.innerHTML = '<option value="">All Departments</option>';
    depts.forEach(d => {
        const opt = document.createElement('option');
        opt.value = d;
        opt.textContent = d;
        deptSelect.appendChild(opt);
    });
    if (currentDept && depts.includes(currentDept)) deptSelect.value = currentDept;

    // Unique categories
    const cats = [...new Set(apps.map(a => a.category).filter(Boolean))].sort();
    catSelect.innerHTML = '<option value="">All Categories</option>';
    cats.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c;
        opt.textContent = c;
        catSelect.appendChild(opt);
    });
    if (currentCat && cats.includes(currentCat)) catSelect.value = currentCat;
}

function renderAdminAppsTable() {
    const tbody = document.getElementById('admin-apps-tbody');
    if (!tbody) return;

    const deptFilter = document.getElementById('admin-filter-dept')?.value || '';
    const catFilter = document.getElementById('admin-filter-category')?.value || '';
    const regionFilter = document.getElementById('admin-filter-region')?.value || '';
    const searchVal = (document.getElementById('admin-search-input')?.value || '').toLowerCase().trim();

    let filtered = _adminAppsCache;

    if (deptFilter) {
        filtered = filtered.filter(a => a.department === deptFilter);
    }
    if (catFilter) {
        filtered = filtered.filter(a => a.category === catFilter);
    }
    if (regionFilter) {
        filtered = filtered.filter(a => (a.region || (a.state_ut_os === 'Puducherry' ? 'UT' : 'OS')) === regionFilter);
    }
    if (searchVal) {
        filtered = filtered.filter(a =>
            (a.applicant_name || '').toLowerCase().includes(searchVal) ||
            (a.application_id || '').toLowerCase().includes(searchVal) ||
            (a.applicant_email || '').toLowerCase().includes(searchVal)
        );
    }

    const totalCount = filtered.length;
    const totalPages = Math.ceil(totalCount / _adminPageSize) || 1;
    if (_adminCurrentPage > totalPages) _adminCurrentPage = totalPages;
    if (_adminCurrentPage < 1) _adminCurrentPage = 1;

    const startIdx = (_adminCurrentPage - 1) * _adminPageSize;
    const pageItems = filtered.slice(startIdx, startIdx + _adminPageSize);

    // Update pagination controls
    const infoText = document.getElementById('admin-table-info-text');
    if (infoText) {
        if (totalCount === 0) {
            infoText.textContent = 'Showing 0 candidates';
        } else {
            const endIdx = Math.min(startIdx + _adminPageSize, totalCount);
            infoText.textContent = `Showing ${startIdx + 1}–${endIdx} of ${totalCount} candidates`;
        }
    }

    const pageNum = document.getElementById('admin-page-num');
    if (pageNum) pageNum.textContent = `Page ${_adminCurrentPage} of ${totalPages}`;

    const prevBtn = document.getElementById('admin-page-prev');
    if (prevBtn) prevBtn.disabled = (_adminCurrentPage <= 1);

    const nextBtn = document.getElementById('admin-page-next');
    if (nextBtn) nextBtn.disabled = (_adminCurrentPage >= totalPages);

    const badge = document.getElementById('admin-apps-count-badge');
    if (badge) {
        if (deptFilter || catFilter || regionFilter || searchVal) {
            badge.textContent = `${totalCount} of ${_adminAppsCache.length} Shown`;
        } else {
            badge.textContent = `${_adminAppsCache.length} Candidates`;
        }
    }

    if (pageItems.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; color: var(--ptu-text-muted); padding: 30px;">No candidate records found matching current filters.</td></tr>';
        return;
    }

    function esc(str) {
        if (!str) return '-';
        const d = document.createElement('div');
        d.textContent = str;
        return d.innerHTML;
    }

    function renderExamCell(status, marks) {
        const s = (status || 'PENDING').toUpperCase();
        if (s === 'COMPLETED') {
            const marksStr = marks != null ? ` <strong style="color: #065f46; font-size: 11.5px;">(${marks})</strong>` : '';
            return `<span class="badge-status-completed">COMPLETED</span>${marksStr}`;
        }
        if (s === 'SCHEDULED') return `<span class="badge-status-scheduled">SCHEDULED</span>`;
        return `<span class="badge-status-pending">PENDING</span>`;
    }

    tbody.innerHTML = pageItems.map(app => {
        const isSelected = (_selectedAdminAppId === app.application_id);
        const regionVal = app.region || (app.state_ut_os === 'Puducherry' ? 'UT' : 'OS');
        const regionBadgeClass = regionVal === 'UT' ? 'badge-region-ut' : 'badge-region-os';

        return `
            <tr class="${isSelected ? 'active-selected-row' : ''}" onclick="adminSelectApplicant('${esc(app.application_id)}')">
                <td><a href="#" class="admin-app-id-link" onclick="event.preventDefault(); adminSelectApplicant('${esc(app.application_id)}')">${esc(app.application_id)}</a></td>
                <td>
                    <span class="admin-scholar-name">${esc(app.applicant_name)}</span>
                    <span class="admin-scholar-email">${esc(app.applicant_email)}</span>
                </td>
                <td><div class="admin-dept-cell">${esc(app.department)}</div></td>
                <td class="text-center"><span style="font-weight: 600; font-size: 12px; color: #172033;">${esc(app.category || 'General')}</span></td>
                <td class="text-center"><span class="${regionBadgeClass}">${regionVal}</span></td>
                <td>${renderExamCell(app.entrance_status, app.entrance_marks)}</td>
                <td>${renderExamCell(app.interview_status, app.interview_marks)}</td>
                <td class="text-center">
                    <button type="button" class="btn-admin-eval" onclick="event.stopPropagation(); adminSelectApplicant('${esc(app.application_id)}')">View &amp; Evaluate</button>
                </td>
            </tr>
        `;
    }).join('');
}

// Called when admin clicks a row or "View & Evaluate" button
function adminSelectApplicant(appId) {
    _selectedAdminAppId = appId;
    switchAdminSubtab('eval');
    const hiddenSelect = document.getElementById('admin-app-select');
    if (hiddenSelect) {
        hiddenSelect.value = appId;
    }
    // Update active highlight in table
    const tbody = document.getElementById('admin-apps-tbody');
    if (tbody) {
        tbody.querySelectorAll('tr').forEach(tr => tr.classList.remove('active-selected-row'));
        const activeLink = tbody.querySelector(`a[onclick*="${appId}"]`);
        if (activeLink) {
            activeLink.closest('tr')?.classList.add('active-selected-row');
        }
    }
    loadAdminAppDetails(appId);
}

async function loadAdminAppDetails(appId) {
    try {
        const token = localStorage.getItem('admin_access_token');
        const res = await fetch(`/api/admin/applications/${appId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!res.ok) throw new Error('Failed to fetch application details');
        const app = await res.json();
        _selectedAdminAppId = appId;

        // Show dossier and evaluation form cards
        document.getElementById('admin-applicant-info-card')?.classList.remove('hidden');
        document.getElementById('admin-edit-form-card')?.classList.remove('hidden');

        // --- A. SCHOLAR PROFILE & APPLICATION INFO ---
        const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val || '-'; };

        setTxt('adm-info-appid', app.application_id);
        setTxt('adm-info-name', app.applicant?.name);
        setTxt('adm-info-dept', app.department);
        setTxt('adm-info-category', app.applicant?.category || 'General');
        setTxt('adm-info-gender', app.applicant?.gender);
        setTxt('adm-info-mode', app.applicant?.mode_of_study || 'Full-Time');
        setTxt('adm-info-email', app.applicant?.email);
        setTxt('adm-info-phone', app.applicant?.mobile_number);
        setTxt('adm-info-state', `${app.applicant?.state_ut_os || 'Puducherry'} (${app.applicant?.region || (app.applicant?.state_ut_os === 'Puducherry' ? 'UT' : 'OS')})`);

        // Application Fee Status
        const feeEl = document.getElementById('adm-info-fee');
        if (feeEl) {
            const paid = app.fee_status === 'PAID';
            feeEl.textContent = paid ? 'PAID' : 'PENDING';
            feeEl.className = `badge ${paid ? 'badge-success' : 'badge-warning'}`;
        }

        // Status badge
        const statusBadge = document.getElementById('adm-info-status-badge');
        if (statusBadge) {
            statusBadge.textContent = app.fee_status === 'PAID' ? 'APPLICATION SUBMITTED' : (app.status || 'PAYMENT PENDING');
        }

        // --- B. ACADEMIC DETAILS (UG & PG) ---
        const ac = app.academic || {};
        setTxt('adm-info-ug-deg', ac.ug_degree);
        setTxt('adm-info-ug-branch', ac.ug_branch);
        setTxt('adm-info-ug-college', ac.ug_college);
        setTxt('adm-info-ug-univ', ac.ug_university);
        const ugScore = ac.ug_percentage || ac.ug_mark_value;
        setTxt('adm-info-ug-score', ugScore ? `${ugScore}${ac.ug_mark_type ? ' (' + ac.ug_mark_type + ')' : ''}` : null);

        setTxt('adm-info-pg-deg', ac.pg_degree);
        setTxt('adm-info-pg-branch', ac.pg_branch);
        setTxt('adm-info-pg-college', ac.pg_college);
        setTxt('adm-info-pg-univ', ac.pg_university);
        const pgScore = ac.pg_percentage || ac.pg_mark_value;
        setTxt('adm-info-pg-score', pgScore ? `${pgScore}${ac.pg_mark_type ? ' (' + ac.pg_mark_type + ')' : ''}` : null);

        // --- C. ENTRANCE EXAM FIELDS ---
        const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val ?? ''; };

        setVal('adm-ent-status', (app.entrance_status || 'PENDING').toUpperCase());
        setVal('adm-ent-date', app.entrance_date);
        setVal('adm-ent-time', app.entrance_time);
        setVal('adm-ent-venue', app.entrance_venue);
        setVal('adm-ent-mode', app.entrance_mode || 'Offline');
        setVal('adm-ent-marks', app.entrance_marks != null ? app.entrance_marks : '');
        setVal('adm-ent-rank', app.entrance_rank);
        setVal('adm-ent-result', (app.entrance_result || 'PENDING').toUpperCase());
        setVal('adm-ent-msg', app.entrance_message);

        // --- D. INTERVIEW FIELDS ---
        setVal('adm-int-status', (app.interview_status || 'PENDING').toUpperCase());
        setVal('adm-int-date', app.interview_date);
        setVal('adm-int-time', app.interview_time);
        setVal('adm-int-venue', app.interview_venue);
        setVal('adm-int-mode', app.interview_mode || 'Offline');
        setVal('adm-int-marks', app.interview_marks != null ? app.interview_marks : '');
        setVal('adm-int-rank', app.interview_rank);
        setVal('adm-int-result', (app.interview_result || 'PENDING').toUpperCase());
        setVal('adm-int-msg', app.interview_message);

        // Scroll to dossier smoothly
        document.getElementById('admin-applicant-info-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

    } catch (e) {
        showError('admin-msg-box', e.message);
    }
}

// =========================================================
// SCRUTINY COMMITTEE DASHBOARD & ELIGIBLE LISTS
// =========================================================

const ALL_DEPARTMENTS_LIST = [
    { code: 'CSE', name: 'Computer Science and Engineering' },
    { code: 'CS', name: 'Computer Science' },
    { code: 'IT', name: 'Information Technology' },
    { code: 'ECE', name: 'Electronics and Communication Engineering' },
    { code: 'EEE', name: 'Electrical and Electronics Engineering' },
    { code: 'EIE', name: 'Electronics and Instrumentation Engineering' },
    { code: 'CE', name: 'Civil Engineering' },
    { code: 'ME', name: 'Mechanical Engineering' },
    { code: 'CHE', name: 'Chemical Engineering' },
    { code: 'Chemistry', name: 'Chemistry' },
    { code: 'PHY', name: 'Physics' },
    { code: 'MAT', name: 'Mathematics' },
    { code: 'ENG', name: 'English' }
];

function getDeptDisplayLabel(d) {
    if (!d) return '';
    return (d.code === d.name) ? d.name : `${d.code} – ${d.name}`;
}

let _adminScrutinyCache = [];
let _scrutinyActiveStatusFilter = '';
let _publishedDeptCodes = new Set();

function switchAdminSubtab(subtab) {
    const adminRole = localStorage.getItem('admin_role') || 'scrutiny';
    const NO_SCRUTINY_ROLES = [
        'rd', 'entrance_incharge', 'entrance_exam_dept_incharge', 'hod',
        'internal_examiner_1', 'internal_examiner_2',
        'external_examiner_1', 'external_examiner_2',
        'certification_incharge'
    ];
    if (NO_SCRUTINY_ROLES.includes(adminRole) && (subtab === 'scrutiny' || subtab === 'eligible')) {
        return;
    }

    // 1. Update subtab button styles
    document.querySelectorAll('.admin-subtab-btn').forEach(btn => {
        btn.classList.remove('btn-blue', 'active');
        btn.classList.add('btn-white');
        btn.style.color = 'var(--ptu-blue)';
        btn.style.border = '1.5px solid var(--ptu-blue)';
    });

    const activeBtn = document.getElementById(`admin-subtab-btn-${subtab}`);
    if (activeBtn) {
        activeBtn.classList.remove('btn-white');
        activeBtn.classList.add('btn-blue', 'active');
        activeBtn.style.color = '#fff';
        activeBtn.style.border = 'none';
    }

    // 2. Toggle panes
    document.querySelectorAll('.admin-subtab-pane').forEach(pane => {
        pane.classList.add('hidden');
    });

    if (subtab === 'scrutiny') {
        document.getElementById('admin-pane-scrutiny')?.classList.remove('hidden');
        loadAdminScrutinyList();
    } else if (subtab === 'eligible') {
        document.getElementById('admin-pane-eligible')?.classList.remove('hidden');
        loadAdminEligibleList();
    } else if (subtab === 'eval') {
        document.getElementById('admin-pane-eval')?.classList.remove('hidden');
        loadAdminApplicationsList();
    } else if (subtab === 'interview') {
        document.getElementById('admin-pane-interview')?.classList.remove('hidden');
    } else if (subtab === 'exam') {
        document.getElementById('admin-pane-exam')?.classList.remove('hidden');
    } else if (subtab === 'hod') {
        document.getElementById('admin-pane-hod')?.classList.remove('hidden');
    }
}
window.switchAdminSubtab = switchAdminSubtab;

function setAdminScrutinyStatusFilter(status, btnEl) {
    _scrutinyActiveStatusFilter = status;
    document.querySelectorAll('.scrutiny-tab-btn').forEach(b => {
        b.classList.remove('btn-blue', 'active');
        b.classList.add('btn-white');
    });
    if (btnEl) {
        btnEl.classList.remove('btn-white');
        btnEl.classList.add('btn-blue', 'active');
    }
    renderAdminScrutinyTable();
}
window.setAdminScrutinyStatusFilter = setAdminScrutinyStatusFilter;

function applyAdminScrutinyFilters() {
    renderAdminScrutinyTable();
}
window.applyAdminScrutinyFilters = applyAdminScrutinyFilters;

async function loadAdminScrutinyList() {
    const adminRole = localStorage.getItem('admin_role') || '';
    const NO_SCRUTINY_ROLES = [
        'rd', 'entrance_incharge', 'entrance_exam_dept_incharge', 'hod',
        'internal_examiner_1', 'internal_examiner_2',
        'external_examiner_1', 'external_examiner_2',
        'certification_incharge'
    ];
    if (NO_SCRUTINY_ROLES.includes(adminRole)) return;

    const tbody = document.getElementById('admin-scrutiny-tbody');
    const badge = document.getElementById('admin-scrutiny-count-badge');
    const deptSelect = document.getElementById('admin-scrutiny-filter-dept');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; color: var(--ptu-text-muted); padding: 30px;">Loading scrutiny records...</td></tr>';

    try {
        const raw = await ApiClient.getScrutinyCandidates();
        _adminScrutinyCache = Array.isArray(raw) ? raw : (raw.candidates || []);

        // Populate dept filter dropdown with all 13 departments
        if (deptSelect && deptSelect.options.length <= 1) {
            ALL_DEPARTMENTS_LIST.forEach(d => {
                const opt = document.createElement('option');
                opt.value = d.code;
                opt.textContent = getDeptDisplayLabel(d);
                deptSelect.appendChild(opt);
            });
        }

        renderAdminScrutinyTable();

    } catch (e) {
        tbody.innerHTML = `<tr><td colspan="9" style="text-align: center; color: #b91c1c; padding: 25px;">Failed to load scrutiny list: ${e.message}</td></tr>`;
    }
}
window.loadAdminScrutinyList = loadAdminScrutinyList;

function renderAdminScrutinyTable() {
    const tbody = document.getElementById('admin-scrutiny-tbody');
    const badge = document.getElementById('admin-scrutiny-count-badge');
    if (!tbody) return;

    const deptFilter = document.getElementById('admin-scrutiny-filter-dept')?.value || '';
    const searchVal = (document.getElementById('admin-scrutiny-search')?.value || '').toLowerCase().trim();

    // 1. Calculate live counts for status tabs per Requirement 4:
    // All = all candidates
    // Pending = pending scrutiny candidates
    // Eligible = eligible candidates (system_eligibility == 'ELIGIBLE')
    // Ineligible = ineligible candidates (system_eligibility == 'INELIGIBLE')
    const countAll = _adminScrutinyCache.length;
    const countPending = _adminScrutinyCache.filter(c => {
        const s = (c.scrutiny_status || '').toUpperCase();
        return s === 'PENDING' || s === 'PENDING REVIEW';
    }).length;
    const countEligible = _adminScrutinyCache.filter(c => {
        const sys = (c.system_eligibility || '').toUpperCase();
        const scr = (c.scrutiny_status || '').toUpperCase();
        return sys === 'ELIGIBLE' || scr === 'ELIGIBLE' || scr === 'APPROVED';
    }).length;
    const countIneligible = _adminScrutinyCache.filter(c => {
        const sys = (c.system_eligibility || '').toUpperCase();
        const scr = (c.scrutiny_status || '').toUpperCase();
        return sys === 'INELIGIBLE' || scr === 'INELIGIBLE' || scr === 'REJECTED';
    }).length;

    const elCountAll = document.getElementById('count-all');
    if (elCountAll) elCountAll.textContent = countAll;
    const elCountPending = document.getElementById('count-pending');
    if (elCountPending) elCountPending.textContent = countPending;
    const elCountEligible = document.getElementById('count-eligible');
    if (elCountEligible) elCountEligible.textContent = countEligible;
    const elCountIneligible = document.getElementById('count-ineligible');
    if (elCountIneligible) elCountIneligible.textContent = countIneligible;

    // 2. Filter data
    let filtered = _adminScrutinyCache;

    if (_scrutinyActiveStatusFilter) {
        if (_scrutinyActiveStatusFilter === 'PENDING') {
            filtered = filtered.filter(c => {
                const s = (c.scrutiny_status || '').toUpperCase();
                return s === 'PENDING' || s === 'PENDING REVIEW';
            });
        } else if (_scrutinyActiveStatusFilter === 'ELIGIBLE') {
            filtered = filtered.filter(c => {
                const sys = (c.system_eligibility || '').toUpperCase();
                const scr = (c.scrutiny_status || '').toUpperCase();
                return sys === 'ELIGIBLE' || scr === 'ELIGIBLE' || scr === 'APPROVED';
            });
        } else if (_scrutinyActiveStatusFilter === 'INELIGIBLE') {
            filtered = filtered.filter(c => {
                const sys = (c.system_eligibility || '').toUpperCase();
                const scr = (c.scrutiny_status || '').toUpperCase();
                return sys === 'INELIGIBLE' || scr === 'INELIGIBLE' || scr === 'REJECTED';
            });
        } else {
            filtered = filtered.filter(c => (c.scrutiny_status || '').toUpperCase() === _scrutinyActiveStatusFilter);
        }
    }
    if (deptFilter) {
        filtered = filtered.filter(c => (c.department_code || '') === deptFilter || (c.department_name || '') === deptFilter);
    }
    if (searchVal) {
        filtered = filtered.filter(c =>
            (c.scholar_name || '').toLowerCase().includes(searchVal) ||
            (c.applicant_id || '').toLowerCase().includes(searchVal) ||
            (c.department_name || '').toLowerCase().includes(searchVal) ||
            (c.department_code || '').toLowerCase().includes(searchVal)
        );
    }

    if (badge) badge.textContent = `${filtered.length} Applications`;

    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; color: var(--ptu-text-muted); padding: 30px;">No department applications match the current filters.</td></tr>';
        return;
    }

    function esc(str) {
        if (!str) return '-';
        const d = document.createElement('div');
        d.textContent = str;
        return d.innerHTML;
    }

    tbody.innerHTML = filtered.map(c => {
        const pgScoreStr = (c.pg_score != null)
            ? `<strong style="color: var(--ptu-blue); font-size: 13px;">${Number(c.pg_score).toFixed(2)}</strong><span style="font-size: 10px; color: #64748b;"> / 20</span>`
            : '<span style="color:#94a3b8; font-size:11px;">Pending</span>';

        const docsCount = Array.isArray(c.documents) ? c.documents.length : 0;
        const docsHtml = docsCount > 0
            ? `<button type="button" class="btn btn-white btn-sm" onclick="openAdminDocsModal('${escapeAttr(c.applicant_id)}', '${escapeAttr(c.scholar_name)}')" style="font-size: 10.5px; padding: 2px 6px; border: 1px solid var(--ptu-blue); color: var(--ptu-blue); font-weight:700;" title="Click to review uploaded certificates">${docsCount} File${docsCount > 1 ? 's' : ''} 👁</button>`
            : `<span style="font-size: 10.5px; color: #94a3b8;">None</span>`;

        let curStatus = (c.scrutiny_status || 'PENDING').toUpperCase();
        if (curStatus === 'ELIGIBLE') curStatus = 'APPROVED';
        if (curStatus === 'INELIGIBLE') curStatus = 'REJECTED';
        if (curStatus === 'PENDING REVIEW') curStatus = 'PENDING';

        const isSysElig = (c.system_eligibility === 'ELIGIBLE');
        const sysBadge = isSysElig
            ? `<span class="badge" style="background:#16a34a;color:#fff;font-size:10.5px;padding:3px 7px;border-radius:4px;font-weight:700;">ELIGIBLE</span>`
            : `<span class="badge" style="background:#dc2626;color:#fff;font-size:10.5px;padding:3px 7px;border-radius:4px;font-weight:700;">INELIGIBLE</span>`;

        const rowAppId = c.internal_application_id || c.application_id;
        const globalAppId = (c.applicant_id || c.application_id || '').replace(/-[A-Z0-9]+$/, '');

        return `
            <tr>
                <td><span class="admin-app-id-link" style="overflow-wrap: anywhere; font-weight:700;">${esc(globalAppId)}</span></td>
                <td>
                    <div class="admin-scholar-name" style="font-size: 13px;">${esc(c.scholar_name)}</div>
                    <div class="admin-scholar-email" style="overflow-wrap: anywhere; font-size:11px;">${esc(c.email || '')}</div>
                </td>
                <td class="admin-dept-cell">
                    <strong style="color: #1E3A8A; font-size: 12.5px;">${esc(c.department_name || c.department_code)}</strong>
                    <div style="font-size: 11px; color: #64748b;">${esc(c.department_code || '')}</div>
                </td>
                <td>
                    <div style="font-weight: 600; font-size: 12px; overflow-wrap: anywhere;">${esc(c.pg_degree || '-')}</div>
                    <div style="font-size: 11px; color: #334155; overflow-wrap: anywhere;">${esc(c.pg_branch || '-')}</div>
                </td>
                <td>
                    <div>${sysBadge}</div>
                    <div style="font-size: 11px; color: #475569; margin-top: 3px; line-height: 1.25;">${esc(c.eligibility_reason || '')}</div>
                </td>
                <td style="text-align: center;">
                    <div>${pgScoreStr}</div>
                    <div style="margin-top: 3px;">${docsHtml}</div>
                </td>
                <td style="text-align: center;">
                    <select id="sel-dec-${esc(rowAppId)}" class="admin-filter-control admin-cell-control" style="font-size:12px;">
                        <option value="PENDING" ${curStatus === 'PENDING' ? 'selected' : ''}>PENDING</option>
                        <option value="APPROVED" ${curStatus === 'APPROVED' ? 'selected' : ''} ${!isSysElig ? 'title="System ineligible"' : ''}>APPROVED</option>
                        <option value="REJECTED" ${curStatus === 'REJECTED' ? 'selected' : ''}>REJECTED</option>
                    </select>
                </td>
                <td>
                    <input type="text" id="rem-${esc(rowAppId)}" class="form-control admin-cell-control" value="${esc(c.scrutiny_remarks || '')}" placeholder="Remarks" style="font-size:11.5px;">
                </td>
                <td style="text-align: center;">
                    <button type="button" class="btn btn-blue btn-sm" onclick="saveScrutinyDecisionRow('${esc(rowAppId)}')" style="padding: 5px 10px; font-size: 11.5px; white-space: nowrap;">
                        Save
                    </button>
                </td>
            </tr>
        `;
    }).join('');
}

async function saveScrutinyDecisionRow(appId) {
    const selEl = document.getElementById(`sel-dec-${appId}`);
    const remEl = document.getElementById(`rem-${appId}`);
    if (!selEl) return;

    const decision = selEl.value;
    const remarks = remEl ? remEl.value.trim() : '';

    try {
        await ApiClient.saveScrutinyDecision({
            application_id: appId,
            decision: decision,
            remarks: remarks
        });

        // Refetch authoritative data from backend instead of optimistically updating cache.
        // This ensures the frontend always reflects the backend source of truth.
        await loadAdminScrutinyList();
        alert(`Scrutiny status successfully updated to ${decision}.`);
    } catch (e) {
        alert('Failed to save scrutiny decision: ' + (e.message || 'Unknown error'));
    }
}
window.saveScrutinyDecisionRow = saveScrutinyDecisionRow;

async function handleDownloadAdminEligiblePdf() {
    const eligiblePane = document.getElementById('admin-pane-eligible');
    const onEligiblePane = eligiblePane && !eligiblePane.classList.contains('hidden');
    const deptSelect = document.getElementById(onEligiblePane ? 'admin-eligible-filter-dept' : 'admin-scrutiny-filter-dept');
    const deptCode = deptSelect ? deptSelect.value.trim() : '';
    if (!deptCode) {
        alert('Please select a specific department from the dropdown to download its official eligible candidates PDF list.');
        return;
    }
    try {
        const token = localStorage.getItem('admin_access_token') || '';
        const url = `/api/admin/eligible-candidates/pdf?department_code=${encodeURIComponent(deptCode)}&token=${encodeURIComponent(token)}`;
        const response = await fetch(url, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            throw new Error(errData.detail || `Failed to download department PDF (${response.status})`);
        }
        const blob = await response.blob();
        const blobUrl = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = `PTU_PhD_Eligible_Candidates_${deptCode}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(blobUrl);
    } catch (e) {
        alert('Department PDF download error: ' + (e.message || 'Unknown error'));
    }
}
window.handleDownloadAdminEligiblePdf = handleDownloadAdminEligiblePdf;

function openAdminDocsModal(applicantId, scholarName) {
    const modal = document.getElementById('admin-docs-modal');
    const subTitle = document.getElementById('admin-docs-modal-subtitle');
    const listEl = document.getElementById('admin-docs-modal-list');
    if (!modal || !listEl) return;

    if (subTitle) subTitle.textContent = `${scholarName} (${applicantId})`;
    listEl.innerHTML = '<div style="text-align:center; padding:20px; color:#64748b;">Loading uploaded documents...</div>';
    modal.classList.remove('hidden');

    const appMatches = _adminScrutinyCache.filter(c => c.applicant_id === applicantId);
    let allDocs = [];
    appMatches.forEach(a => {
        if (Array.isArray(a.documents)) {
            a.documents.forEach(d => {
                if (!allDocs.some(x => (x.document_id && x.document_id === d.document_id) || (x.filename && x.filename === d.filename))) {
                    allDocs.push(d);
                }
            });
        }
    });

    if (allDocs.length === 0) {
        listEl.innerHTML = '<div style="text-align:center; padding:25px; color:#64748b;">No documents uploaded yet by this applicant.</div>';
        return;
    }

    listEl.innerHTML = `
        <table class="checklist-table" style="width:100%;">
            <thead>
                <tr>
                    <th style="width:42%;">Certificate / Document</th>
                    <th style="width:38%;">Uploaded Filename</th>
                    <th style="width:20%; text-align:center;">Action</th>
                </tr>
            </thead>
            <tbody>
                ${allDocs.map(d => {
                    const docId = d.document_id || '';
                    const fname = d.filename || 'Uploaded File';
                    const docType = d.document_type || '';
                    return `
                        <tr>
                            <td><strong>${escapeHtml(d.title || d.document_type || 'Certificate')}</strong></td>
                            <td><span style="font-size:12px; color:#1e40af; word-break:break-all;">📎 ${escapeHtml(fname)}</span></td>
                            <td style="text-align:center;">
                                <button type="button" class="btn btn-blue btn-sm" onclick="openDocumentPreview('${escapeAttr(docId)}', '${escapeAttr(fname)}', '${escapeAttr(docType)}')" style="font-size:11.5px; padding:4px 10px;">
                                    👁 View Preview
                                </button>
                            </td>
                        </tr>
                    `;
                }).join('')}
            </tbody>
        </table>
    `;
}
window.openAdminDocsModal = openAdminDocsModal;

function closeAdminDocsModal() {
    const modal = document.getElementById('admin-docs-modal');
    if (modal) modal.classList.add('hidden');
}
window.closeAdminDocsModal = closeAdminDocsModal;

async function loadAdminEligibleList() {
    const adminRole = localStorage.getItem('admin_role') || '';
    const NO_SCRUTINY_ROLES = [
        'rd', 'entrance_incharge', 'entrance_exam_dept_incharge', 'hod',
        'internal_examiner_1', 'internal_examiner_2',
        'external_examiner_1', 'external_examiner_2',
        'certification_incharge'
    ];
    if (NO_SCRUTINY_ROLES.includes(adminRole)) return;

    const tbody = document.getElementById('admin-eligible-tbody');
    const badge = document.getElementById('admin-eligible-count-badge');
    const pubBadge = document.getElementById('admin-eligible-publish-badge');
    const pubBtn = document.getElementById('admin-publish-list-btn');
    const unpubBtn = document.getElementById('admin-unpublish-list-btn');
    const filterDept = document.getElementById('admin-eligible-filter-dept');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; color: var(--ptu-text-muted); padding: 30px;">Loading eligible candidates...</td></tr>';

    try {
        const deptCode = filterDept ? filterDept.value : '';

        // Populate department filter with all 13 departments
        if (filterDept && filterDept.options.length <= 1) {
            ALL_DEPARTMENTS_LIST.forEach(d => {
                const opt = document.createElement('option');
                opt.value = d.code;
                opt.textContent = getDeptDisplayLabel(d);
                filterDept.appendChild(opt);
            });
            if (deptCode) filterDept.value = deptCode;
        }

        const [res, publishedDepts] = await Promise.all([
            ApiClient.getAdminEligibleCandidates(deptCode),
            ApiClient.getPublishedDepartments().catch(() => [])
        ]);

        _publishedDeptCodes = new Set(Array.isArray(publishedDepts) ? publishedDepts : (publishedDepts.published_departments || []));

        const candidates = Array.isArray(res) ? res : (res.eligible_candidates || []);

        // Deduplicate: PHD applicant ID + department code must yield exactly one row
        const seenKeys = new Set();
        const dedupedCandidates = [];
        for (const c of candidates) {
            const key = String(c.applicant_id || '') + '|' + String(c.department_code || c.dept_code || '');
            if (!seenKeys.has(key)) {
                seenKeys.add(key);
                dedupedCandidates.push(c);
            }
        }

        function getDeptSeq(c) {
            const id = String(c.dept_id || c.application_id || '');
            const m = id.match(/(\d{3})$/);
            return m ? parseInt(m[1], 10) : (parseInt(id.slice(-3), 10) || 0);
        }

        dedupedCandidates.sort((a, b) => {
            const deptA = String(a.department_code || a.dept_code || '');
            const deptB = String(b.department_code || b.dept_code || '');
            if (deptA !== deptB) return deptA.localeCompare(deptB);
            return getDeptSeq(a) - getDeptSeq(b);
        });

        // Update publication state controls
        const isCurrentDeptPublished = deptCode ? _publishedDeptCodes.has(deptCode) : false;
        if (pubBadge) {
            if (deptCode) {
                pubBadge.textContent = isCurrentDeptPublished ? '📢 PUBLISHED' : 'UNPUBLISHED';
                pubBadge.className = isCurrentDeptPublished ? 'badge badge-success' : 'badge badge-warning';
                pubBadge.style.display = 'inline-block';
            } else {
                pubBadge.textContent = `${_publishedDeptCodes.size} / 13 Published`;
                pubBadge.className = 'badge badge-info';
            }
        }
        if (pubBtn && unpubBtn) {
            if (deptCode && isCurrentDeptPublished) {
                pubBtn.classList.add('hidden');
                unpubBtn.classList.remove('hidden');
            } else if (deptCode) {
                pubBtn.classList.remove('hidden');
                unpubBtn.classList.add('hidden');
            } else {
                pubBtn.classList.add('hidden');
                unpubBtn.classList.add('hidden');
            }
        }

        if (badge) badge.textContent = `${dedupedCandidates.length} Eligible`;

        if (dedupedCandidates.length === 0) {
            tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; color: var(--ptu-text-muted); padding: 30px;">No candidates declared ELIGIBLE for this department yet.</td></tr>';
            return;
        }

        function esc(str) {
            if (!str) return '-';
            const d = document.createElement('div');
            d.textContent = str;
            return d.innerHTML;
        }

        tbody.innerHTML = dedupedCandidates.map((c) => {
            const appFeeStatus = (c.fee_status || 'PAID').toUpperCase();
            const feeBadge = appFeeStatus === 'PAID'
                ? `<span class="badge badge-success">✓ PAID</span>`
                : `<span class="badge badge-warning">PENDING</span>`;
            return `
            <tr>
                <td><strong style="color: var(--ptu-navy); font-size: 13.5px; overflow-wrap: anywhere;">${esc(c.applicant_id)}</strong></td>
                <td><code style="font-size: 13px; font-weight: 700; color: #1e3a8a;">${esc(c.dept_id || c.application_id)}</code></td>
                <td><div style="font-weight: 700; color: #172033;">${esc(c.scholar_name || c.name)}</div></td>
                <td><div style="font-size: 12px; color: #475569;">${esc(c.email || c.mail_id || '-')}</div></td>
                <td><div style="font-size: 12px; color: #475569;">${esc(c.phone_no || c.mobile_number || '-')}</div></td>
                <td style="text-align: center;"><span class="badge badge-success">✓ ${esc(c.eligibility || 'ELIGIBLE')}</span></td>
                <td><div style="font-size: 12px; color: #475569;">${esc(c.remarks || '-')}</div></td>
                <td style="text-align: center;">${feeBadge}</td>
            </tr>
            `;
        }).join('');
    } catch (e) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; color: #b91c1c; padding: 25px;">Failed to load eligible list: ${e.message}</td></tr>`;
    }
}
window.loadAdminEligibleList = loadAdminEligibleList;

async function handlePublishList(publish) {
    const filterDept = document.getElementById('admin-eligible-filter-dept');
    const deptCode = filterDept ? filterDept.value : '';
    if (!deptCode) {
        alert('Please select a specific department to publish or unpublish its eligible list.');
        return;
    }

    try {
        await ApiClient.publishEligibleList(deptCode, publish);
        alert(`Department ${deptCode} eligible candidates list is now ${publish ? 'PUBLISHED' : 'UNPUBLISHED'}.`);
        await loadAdminEligibleList();
    } catch (e) {
        alert('Failed to update publication status: ' + e.message);
    }
}
window.handlePublishList = handlePublishList;

// WORKFLOW STEP FUNCTIONS
// =========================================================

async function openDocumentsUploadStep() {
    showView('application-wizard-view');
    document.getElementById('step-2-docs')?.classList.remove('hidden');
    document.getElementById('step-interested-depts')?.classList.add('hidden');
    document.getElementById('step-3-payment')?.classList.add('hidden');
    document.getElementById('step-4-success')?.classList.add('hidden');

    updateWizardStepper(3);

    try {
        ApiClient.updateRegistrationStage('documents').catch(() => {});
    } catch (e) {}

    if (currentApplicantProfile && currentApplicantProfile.applicant_id) {
        await loadDynamicChecklist(currentApplicantProfile.applicant_id, 'wizard-checklist-body');
    }
}
window.openDocumentsUploadStep = openDocumentsUploadStep;

async function openInterestedDepartmentsStep() {
    showView('application-wizard-view');
    document.getElementById('step-2-docs')?.classList.add('hidden');
    document.getElementById('step-interested-depts')?.classList.remove('hidden');
    document.getElementById('step-3-payment')?.classList.add('hidden');
    document.getElementById('step-4-success')?.classList.add('hidden');

    updateWizardStepper(4);
    hideError('dept-interest-error');

    try {
        ApiClient.updateRegistrationStage('departments').catch(() => {});
    } catch (e) {}

    // Fetch existing applied departments if any
    let existingCodes = new Set();
    try {
        const apps = await ApiClient.getApplications();
        if (Array.isArray(apps)) {
            apps.forEach(a => existingCodes.add(a.department_code));
        }
    } catch (e) {}

    // Enforce maximum 3 departments limit
    if (existingCodes.size >= 3) {
        document.getElementById('dept-single-select-box')?.classList.add('hidden');
        const promptBox = document.getElementById('dept-another-prompt-box');
        if (promptBox) {
            promptBox.classList.remove('hidden');
            const titleEl = document.getElementById('dept-prompt-selected-title');
            if (titleEl) titleEl.textContent = 'Maximum Department Limit Reached (3/3)';
            const listEl = document.getElementById('dept-prompt-selected-list');
            if (listEl) {
                listEl.innerHTML = 'You have opted for the maximum allowed limit of <strong>3 departments</strong>. No additional departments can be selected.';
            }
            const yesBtn = document.getElementById('btn-apply-another-yes');
            if (yesBtn) yesBtn.style.display = 'none';
            const noBtn = document.getElementById('btn-apply-another-no');
            if (noBtn) noBtn.textContent = 'Proceed to Dashboard →';
        }
        return;
    }

    // Show single select box, hide prompt box
    document.getElementById('dept-single-select-box')?.classList.remove('hidden');
    document.getElementById('dept-another-prompt-box')?.classList.add('hidden');

    // Populate all 13 departments as single-select radios
    const grid = document.getElementById('dept-interest-grid');
    if (grid) {
        grid.innerHTML = ALL_DEPARTMENTS_LIST.map(d => {
            const isAlreadyApplied = existingCodes.has(d.code);
            const deptLabel = getDeptDisplayLabel(d);
            if (isAlreadyApplied) {
                return `
                    <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 16px; border: 1.5px solid #e2e8f0; border-radius: 6px; background: #f1f5f9; opacity: 0.75;">
                        <div>
                            <strong style="color: var(--ptu-navy); font-size: 13.5px;">${escapeHtml(deptLabel)}</strong>
                        </div>
                        <span class="badge badge-success" style="font-size:11px;">Already Applied</span>
                    </div>
                `;
            }
            return `
                <label style="display: flex; align-items: center; gap: 12px; padding: 14px 16px; border: 1.5px solid var(--ptu-border); border-radius: 6px; background: #fff; cursor: pointer; transition: border-color 0.2s;">
                    <input type="radio" name="interested_dept" value="${d.code}" style="transform: scale(1.3);">
                    <div>
                        <strong style="color: var(--ptu-navy); font-size: 13.5px;">${escapeHtml(deptLabel)}</strong>
                    </div>
                </label>
            `;
        }).join('');
    }
}
window.openInterestedDepartmentsStep = openInterestedDepartmentsStep;

async function showApplyAnotherDeptPrompt(lastDeptCode) {
    document.getElementById('dept-single-select-box')?.classList.add('hidden');
    const promptBox = document.getElementById('dept-another-prompt-box');
    if (promptBox) {
        promptBox.classList.remove('hidden');
        const deptObj = ALL_DEPARTMENTS_LIST.find(d => d.code === lastDeptCode);
        const deptTitle = deptObj ? getDeptDisplayLabel(deptObj) : lastDeptCode;
        
        let existingCodes = new Set();
        try {
            const apps = await ApiClient.getApplications();
            if (Array.isArray(apps)) {
                apps.forEach(a => existingCodes.add(a.department_code));
            }
        } catch (e) {}
        
        const count = existingCodes.size;
        const listEl = document.getElementById('dept-prompt-selected-list');
        const yesBtn = document.getElementById('btn-apply-another-yes');
        const noBtn = document.getElementById('btn-apply-another-no');
        const titleEl = document.getElementById('dept-prompt-selected-title');
        
        if (count >= 3) {
            if (titleEl) titleEl.textContent = 'Department Applied (Maximum 3/3 Reached)';
            if (listEl) {
                listEl.innerHTML = `Successfully applied for: <strong>${escapeHtml(deptTitle)}</strong>.<br><span style="color:#b45309; font-weight:600; margin-top:6px; display:inline-block;">You have reached the maximum allowed limit of 3 departments.</span>`;
            }
            if (yesBtn) yesBtn.style.display = 'none';
            if (noBtn) noBtn.textContent = 'Proceed to Dashboard →';
        } else {
            if (titleEl) titleEl.textContent = 'Department Applied Successfully!';
            if (listEl) {
                listEl.innerHTML = `Successfully applied for: <strong>${escapeHtml(deptTitle)}</strong>. (${count} of 3 departments selected).`;
            }
            if (yesBtn) {
                yesBtn.style.display = '';
                yesBtn.textContent = `Yes, Apply Another (${count}/3)`;
            }
            if (noBtn) noBtn.textContent = 'No, Continue →';
        }
    }
}

function backToDocsStep() {
    document.getElementById('step-interested-depts')?.classList.add('hidden');
    document.getElementById('step-2-docs')?.classList.remove('hidden');
    updateWizardStepper(4);
}
window.backToDocsStep = backToDocsStep;

async function loadCandidateEligibleList() {
    const tbody = document.getElementById('cand-eligible-table-body');
    const filterDept = document.getElementById('cand-eligible-dept-filter');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: var(--ptu-text-muted); padding: 30px;">Loading published eligible lists...</td></tr>';

    try {
        const publishedDeptsRaw = await ApiClient.getPublishedDepartments().catch(() => []);
        const publishedCodes = Array.isArray(publishedDeptsRaw)
            ? publishedDeptsRaw.map(c => String(c).toUpperCase())
            : [];

        if (filterDept) {
            const previous = (filterDept.value || '').toUpperCase();
            filterDept.innerHTML = '<option value="">All Published Departments</option>';
            ALL_DEPARTMENTS_LIST.filter(d => publishedCodes.includes(d.code)).forEach(d => {
                const opt = document.createElement('option');
                opt.value = d.code;
                opt.textContent = getDeptDisplayLabel(d);
                filterDept.appendChild(opt);
            });
            if (previous && publishedCodes.includes(previous)) {
                filterDept.value = previous;
            }
        }

        if (publishedCodes.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: var(--ptu-text-muted); padding: 30px;">No department eligible list has been published yet.</td></tr>';
            return;
        }

        const deptCode = filterDept ? filterDept.value : '';
        const res = await ApiClient.getEligibleCandidates(deptCode);
        const candidates = Array.isArray(res) ? res : (res.eligible_candidates || []);

        // Deduplicate: PHD applicant ID + department code must yield exactly one row
        const seenKeys = new Set();
        const dedupedCandidates = [];
        for (const c of candidates) {
            const key = String(c.applicant_id || '') + '|' + String(c.department_code || c.dept_code || '');
            if (!seenKeys.has(key)) {
                seenKeys.add(key);
                dedupedCandidates.push(c);
            }
        }
        const publishedCandidates = dedupedCandidates.filter(c => {
            const code = String(c.department_code || '').toUpperCase();
            const publishedFlag = c.is_published === true || c.is_published === 'true';
            return publishedCodes.includes(code) && publishedFlag;
        });

        function getDeptSeq(c) {
            const id = String(c.dept_id || c.application_id || '');
            const m = id.match(/(\d{3})$/);
            return m ? parseInt(m[1], 10) : (parseInt(id.slice(-3), 10) || 0);
        }

        publishedCandidates.sort((a, b) => {
            const deptA = String(a.department_code || a.dept_code || '');
            const deptB = String(b.department_code || b.dept_code || '');
            if (deptA !== deptB) return deptA.localeCompare(deptB);
            return getDeptSeq(a) - getDeptSeq(b);
        });

        if (publishedCandidates.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: var(--ptu-text-muted); padding: 30px;">No published eligible candidate list available for this department yet.</td></tr>';
            return;
        }

        function esc(str) {
            if (!str) return '-';
            const d = document.createElement('div');
            d.textContent = str;
            return d.innerHTML;
        }

        tbody.innerHTML = publishedCandidates.map((c) => `
            <tr>
                <td><strong style="color: var(--ptu-navy); font-size: 13.5px; overflow-wrap: anywhere;">${esc(c.applicant_id)}</strong></td>
                <td><code style="font-size: 13px; font-weight: 700; color: #1e3a8a;">${esc(c.dept_id || c.application_id)}</code></td>
                <td><div style="font-weight: 700; color: #172033;">${esc(c.scholar_name || c.name)}</div></td>
                <td><div style="font-size: 12px; color: #475569;">${esc(c.email || c.mail_id || '-')}</div></td>
                <td><div style="font-size: 12px; color: #475569;">${esc(c.phone_no || c.mobile_number || '-')}</div></td>
                <td style="text-align: center;"><span class="badge badge-success">✓ ${esc(c.eligibility || 'ELIGIBLE')}</span></td>
                <td><div style="font-size: 12px; color: #475569;">${esc(c.remarks || '-')}</div></td>
            </tr>
        `).join('');
    } catch (e) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: #b91c1c; padding: 25px;">Failed to load eligible list: ${e.message}</td></tr>`;
    }
}
window.loadCandidateEligibleList = loadCandidateEligibleList;

// =========================================================
// ENTRANCE EXAMINATION SECTION (REQUIREMENT 11 & 12)
// =========================================================

function loadEntranceExamTab() {
    const container = document.getElementById('entrance-exam-content');
    if (!container) return;

    const allApps = window.currentApplicantApps || [];
    // Entrance Examination must show ONLY candidates whose department has:
    // system_eligibility = ELIGIBLE AND scrutiny_status = APPROVED AND eligibility is published.
    const apps = allApps.filter(app => {
        const sysElig = (app.system_eligibility || '').toUpperCase().trim();
        const scrutiny = (app.scrutiny_status || '').toUpperCase().trim();
        const isPublished = app.is_published === true || String(app.is_published) === 'true' || app.publication_status === 'PUBLISHED';
        return (sysElig === 'ELIGIBLE') &&
               (scrutiny === 'APPROVED' || scrutiny === 'ELIGIBLE') &&
               isPublished;
    });

    if (!apps || apps.length === 0) {
        container.innerHTML = `
            <div style="text-align:center; padding:35px 20px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px;">
                <div style="font-size:28px; margin-bottom:8px;">📝</div>
                <h4 style="color:#002147; margin-bottom:6px;">No Published Eligible Applications</h4>
                <p style="font-size:13px; color:#64748b; max-width:500px; margin:0 auto;">
                    Entrance examination is scheduled only for candidates whose department applications are evaluated as ELIGIBLE, APPROVED by the Scrutiny Committee, and published.
                </p>
            </div>
        `;
        return;
    }

    container.innerHTML = `
        <div style="margin-bottom:20px;">
            <table class="checklist-table" style="width:100%;">
                <thead>
                    <tr>
                        <th style="width:28%;">Department</th>
                        <th style="width:22%;">Application ID</th>
                        <th style="width:18%;">Department Fee</th>
                        <th style="width:32%;">Application Fee Status</th>
                    </tr>
                </thead>
                <tbody>
                    ${apps.map(app => {
                        const isDeptPaid = (app.fee_status === 'PAID' || app.status === 'PAID');
                        const feeAmt = getApplicantFeeAmount(app);

                        let feeStatusHtml = '';

                        if (!isDeptPaid) {
                            const eligStr = (app.eligibility || app.system_eligibility || '').toUpperCase();
                            const scrutinyStatus = (app.scrutiny_status || '').toUpperCase();
                            const isEligibleAndApproved = (eligStr === 'ELIGIBLE' && (scrutinyStatus === 'APPROVED' || scrutinyStatus === 'ELIGIBLE'));
                            
                            if (isEligibleAndApproved) {
                                feeStatusHtml = `
                                    <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                                        <span class="badge badge-warning">FEE UNPAID</span>
                                        <button type="button" class="btn btn-blue btn-sm" onclick="openDepartmentPayment('${app.application_id}')" style="font-size:12px; font-weight:700; padding:6px 14px;">💳 Pay Department Fee (₹${feeAmt.toLocaleString('en-IN')}) &rarr;</button>
                                    </div>
                                `;
                            } else {
                                feeStatusHtml = `
                                    <div style="display:flex; align-items:center; gap:8px;">
                                        <span class="badge badge-secondary" style="background:#f1f5f9; color:#64748b;">AWAITING SCRUTINY</span>
                                        <span style="font-size:12px; color:#64748b;">Available after scrutiny approval</span>
                                    </div>
                                `;
                            }
                        } else {
                            feeStatusHtml = `
                                <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                                    <span class="badge badge-success">✓ PAID</span>
                                    <button type="button" class="btn btn-blue btn-sm" onclick="downloadPdfReceipt('${app.application_id}')" style="font-size:12px; font-weight:700; padding:6px 14px;">📥 Download Fee Receipt</button>
                                </div>
                            `;
                        }

                        return `
                            <tr>
                                <td><strong style="color:#1E3A8A; font-size:13.5px;">${escapeHtml(app.department)}</strong></td>
                                <td><code style="font-size:13px; font-weight:700; color:var(--ptu-navy);">${escapeHtml(app.application_id)}</code></td>
                                <td><strong style="color:var(--ptu-navy);">₹${formatRupees(feeAmt)}</strong></td>
                                <td>${feeStatusHtml}</td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>
        </div>

        <!-- Official Examination Schedule & Results Notice -->
        ${apps.some(a => (a.fee_status === 'PAID' || a.status === 'PAID') || (a.entrance_marks !== null && a.entrance_marks !== undefined)) ? `
            <div style="margin-top:25px; border-top:1px solid #e2e8f0; padding-top:20px;">
                <h4 style="color:#002147; font-size:15px; margin-bottom:12px;">🏛️ Published Examination Details</h4>
                ${apps.filter(a => (a.fee_status === 'PAID' || a.status === 'PAID') || (a.entrance_marks !== null && a.entrance_marks !== undefined)).map(a => {
                    const hasAdminDetails = (a.entrance_date || a.entrance_venue || (a.entrance_marks !== undefined && a.entrance_marks !== null));
                    if (!hasAdminDetails) {
                        return `
                            <div style="padding:14px 18px; background:#f0f7ff; border:1px solid #bfdbfe; border-radius:6px; margin-bottom:12px;">
                                <div style="font-weight:700; color:#1E3A8A; font-size:13.5px;">${escapeHtml(a.department)} (${escapeHtml(a.application_id)})</div>
                                <div style="font-size:12.5px; color:#475569; margin-top:4px;">
                                    Department application fee paid. Entrance examination registered and available. Official exam date, timing, and venue will be published here by the Directorate of Research.
                                </div>
                            </div>
                        `;
                    }
                    return `
                        <div style="padding:16px 20px; background:#ffffff; border:1.5px solid #dbeafe; border-radius:8px; margin-bottom:14px;">
                            <div style="font-weight:700; color:#1E3A8A; font-size:14px; margin-bottom:10px;">${escapeHtml(a.department)} (${escapeHtml(a.application_id)})</div>
                            <div class="form-grid">
                                <div><label>Status:</label> <span class="badge ${a.entrance_result === 'QUALIFIED' ? 'badge-success' : 'badge-info'}">${escapeHtml(a.entrance_status || a.entrance_result || 'SCHEDULED')}</span></div>
                                <div><label>Entrance Marks:</label> <strong style="color:var(--ptu-blue);">${a.entrance_marks != null ? a.entrance_marks : '-'}</strong></div>
                                <div><label>Entrance Rank:</label> <strong>${a.entrance_rank ? '#' + a.entrance_rank : '-'}</strong></div>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        ` : ''}
    `;
}
window.loadEntranceExamTab = loadEntranceExamTab;

function openEntranceExamPaymentModal(applicationId, departmentName) {
    const modal = document.getElementById('payment-modal');
    const modalContent = document.getElementById('modal-dynamic-content');
    if (!modal || !modalContent) return;
    modal.classList.remove('hidden');

    modalContent.innerHTML = `
        <div style="text-align: center;">
            <div style="font-size: 13px; font-weight: 700; color: #1E3A8A; text-transform: uppercase; letter-spacing: 0.5px;">Ph.D. Entrance Examination Fee</div>
            <h4 style="color: #002147; margin: 6px 0 10px 0;">${escapeHtml(departmentName)}</h4>
            <p style="font-size: 12.5px; color: #64748b; margin-bottom: 14px;">Application ID: <strong>${escapeHtml(applicationId)}</strong></p>
            <div style="background:#f0f7ff; border:1px solid #bfdbfe; border-radius:6px; padding:12px; margin-bottom:16px;">
                <div style="font-size:12px; color:#475569;">Prescribed Entrance Examination Fee</div>
                <div style="font-size:24px; font-weight:800; color:var(--ptu-navy);">₹1,000.00</div>
            </div>

            <div style="text-align: left; margin-bottom: 15px;">
                <label style="font-size: 13px; font-weight: 700; color: var(--ptu-navy); display: block; margin-bottom: 8px;">Select Payment Method:</label>
                <div style="display: flex; flex-direction: column; gap: 8px;">
                    <label style="display:flex; align-items:center; gap:8px; padding:8px 12px; border:1px solid #cbd5e1; border-radius:6px; cursor:pointer;">
                        <input type="radio" name="ent_pay_method" value="UPI" checked>
                        <span style="font-size:13px; font-weight:600;">UPI (Google Pay, PhonePe, Paytm, QR)</span>
                    </label>
                    <label style="display:flex; align-items:center; gap:8px; padding:8px 12px; border:1px solid #cbd5e1; border-radius:6px; cursor:pointer;">
                        <input type="radio" name="ent_pay_method" value="NET_BANKING">
                        <span style="font-size:13px; font-weight:600;">Net Banking (All Indian Banks)</span>
                    </label>
                    <label style="display:flex; align-items:center; gap:8px; padding:8px 12px; border:1px solid #cbd5e1; border-radius:6px; cursor:pointer;">
                        <input type="radio" name="ent_pay_method" value="DEBIT_CARD">
                        <span style="font-size:13px; font-weight:600;">Debit Card / Credit Card</span>
                    </label>
                </div>
            </div>

            <button type="button" id="confirm-ent-pay-btn" class="btn btn-blue btn-block mt-20" style="padding:10px; font-weight:700;">Confirm & Pay ₹1,000 Now &rarr;</button>
            <button type="button" onclick="closePaymentModal()" class="btn btn-white btn-block" style="margin-top: 10px;">Cancel</button>
        </div>
    `;

    document.getElementById('confirm-ent-pay-btn').onclick = () => {
        const method = document.querySelector('input[name="ent_pay_method"]:checked')?.value || 'UPI';
        modalContent.innerHTML = `
            <div style="text-align: center; padding: 25px 0;">
                <div class="spinner"></div>
                <h4 style="color: #002147; margin-top: 15px;">Processing Secure Payment...</h4>
                <p style="font-size: 13px; color: #64748b; margin-top: 5px;">Connecting to Bank Gateway. Please do not close or refresh.</p>
            </div>
        `;

        setTimeout(async () => {
            try {
                const res = await ApiClient.processEntranceExamPayment(applicationId, method);
                
                modalContent.innerHTML = `
                    <div style="text-align: center; padding: 10px 0;">
                        <div style="font-size: 40px; color: #16a34a; margin-bottom: 8px;">✓</div>
                        <h3 style="color: #002147; margin-bottom: 6px;">Entrance Fee Paid Successfully!</h3>
                        <p style="font-size: 13px; color: #475569; margin-bottom: 12px;">You have successfully applied for the Ph.D. Entrance Examination.</p>
                        
                        <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:6px; padding:12px; text-align:left; font-size:13px; margin-bottom:18px;">
                            <div><strong>Department:</strong> ${escapeHtml(departmentName)}</div>
                            <div><strong>Application ID:</strong> ${escapeHtml(applicationId)}</div>
                            <div><strong>Transaction ID:</strong> <code>${escapeHtml(res.transaction_id)}</code></div>
                            <div><strong>Amount Paid:</strong> ₹1,000.00</div>
                        </div>

                        <button type="button" class="btn btn-blue btn-block" onclick="downloadEntranceExamReceipt('${applicationId}')" style="margin-bottom:10px;">
                            📥 Download Entrance Exam Fee Receipt (PDF)
                        </button>
                        <button type="button" class="btn btn-white btn-block" onclick="closePaymentModal(); loadDashboard(); switchDashboardTab('tab-entrance');">
                            Return to Entrance Examination Tab
                        </button>
                    </div>
                `;
                // Refresh applications in memory
                await refreshUserProfile();
                window.currentApplicantApps = await ApiClient.getApplications();
            } catch (err) {
                modalContent.innerHTML = `
                    <div style="text-align: center; padding: 15px 0;">
                        <div style="font-size: 36px; color: #dc2626; margin-bottom: 8px;">✕</div>
                        <h4 style="color: #dc2626; margin-bottom: 8px;">Payment Failed</h4>
                        <p style="font-size: 13px; color: #64748b; margin-bottom: 18px;">${escapeHtml(err.message)}</p>
                        <button type="button" onclick="closePaymentModal()" class="btn btn-white btn-block">Close</button>
                    </div>
                `;
            }
        }, 1200);
    };
}
window.openEntranceExamPaymentModal = openEntranceExamPaymentModal;

async function downloadEntranceExamReceipt(applicationId) {
    try {
        const token = ApiClient.getToken();
        const response = await fetch(`/api/receipts/entrance-exam/${applicationId}?token=${encodeURIComponent(token)}`, {
            headers: ApiClient.getHeaders()
        });
        if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            throw new Error(errData.detail || 'Failed to download Entrance Examination receipt');
        }
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `PTU_Entrance_Exam_Receipt_${applicationId}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
    } catch (e) {
        alert('Receipt download error: ' + e.message);
    }
}
window.downloadEntranceExamReceipt = downloadEntranceExamReceipt;





// =========================================================================
// APPLICANT SCRUTINY WORKFLOW: Research Director -> AD -> DI -> Approve/Reject
// =========================================================================

const AD_DEPT_TO_FACULTY = {
    'CSE': 'computer', 'CS': 'computer', 'IT': 'computer',
    'ECE': 'circuit', 'EEE': 'circuit', 'EIE': 'circuit',
    'CE': 'civil', 'CHE': 'civil',
    'ME': 'mechanical',
    'PHY': 'arts_science', 'CHY': 'arts_science', 'Chemistry': 'arts_science',
    'MAT': 'arts_science', 'ENG': 'arts_science'
};

const DEPT_CODE_TO_INCHARGE_ROLE = {
    'CSE': 'di_cse', 'CS': 'di_cs', 'IT': 'di_it',
    'ECE': 'di_ece', 'EEE': 'di_eee', 'EIE': 'di_eie',
    'CE': 'di_ce', 'CHE': 'di_che',
    'ME': 'di_me',
    'PHY': 'di_phy', 'Chemistry': 'di_chemistry', 'CHY': 'di_chemistry',
    'MAT': 'di_mat', 'ENG': 'di_eng'
};

async function forwardToAd(appId, remarks) {
    const token = localStorage.getItem('admin_access_token');
    try {
        const res = await fetch('/api/admin/forward-to-ad', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ application_id: appId, remarks: remarks || '' })
        });
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.detail || 'Failed to forward to Associate Dean');
        }
        return await res.json();
    } catch (err) {
        console.error('forwardToAd error:', err);
        throw err;
    }
}

async function forwardToDi(appId, remarks) {
    const token = localStorage.getItem('admin_access_token');
    try {
        const res = await fetch('/api/admin/forward-to-di', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ application_id: appId, remarks: remarks || '' })
        });
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.detail || 'Failed to forward to Department In-charge');
        }
        return await res.json();
    } catch (err) {
        console.error('forwardToDi error:', err);
        throw err;
    }
}

async function submitDiDecision(appId, decision, remarks) {
    const token = localStorage.getItem('admin_access_token');
    try {
        const res = await fetch('/api/admin/department-incharge-decision', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ application_id: appId, decision: decision, remarks: remarks || '' })
        });
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.detail || 'Failed to submit Department In-charge decision');
        }
        return await res.json();
    } catch (err) {
        console.error('submitDiDecision error:', err);
        throw err;
    }
}

function isResearchDirectorRole(role) {
    return role === 'research_director';
}

function isDeptInchargeRole(role) {
    return role === 'phd_admission_incharge' || (role && role.startsWith('di_'));
}

function getDeptCodeFromInchargeRole(role) {
    if (role === 'phd_admission_incharge') {
        return localStorage.getItem('admin_department') || '';
    }
    if (!role || !role.startsWith('di_')) return null;
    const code = role.substring(3);
    const mapping = {
        'cse': 'CSE', 'cs': 'CS', 'it': 'IT',
        'ece': 'ECE', 'eee': 'EEE', 'eie': 'EIE',
        'ce': 'CE', 'che': 'CHE',
        'me': 'ME',
        'phy': 'PHY', 'chemistry': 'Chemistry', 'mat': 'MAT', 'eng': 'ENG'
    };
    return mapping[code] || null;
}

// =========================================================================
// ADMISSION IN-CHARGE (DIC) DASHBOARD LOGIC
// =========================================================================

let _dicCandidatesCache = [];

async function loadDicDashboard(silent) {
    const dept = localStorage.getItem('admin_department') || '';
    const adminName = localStorage.getItem('admin_name') || 'Admission In-charge';

    // Update header badge and subtitle
    const badge = document.getElementById('dic-dept-badge');
    const subtitle = document.getElementById('dic-dashboard-subtitle');
    if (badge) badge.textContent = dept ? `In-charge — ${dept}` : 'In-charge';
    if (subtitle) subtitle.textContent = dept
        ? `Department: ${dept} — Forwarded Applicant Scrutiny & Decision Portal`
        : 'Department Applicant Scrutiny & Decision Portal';

    const tbody = document.getElementById('dic-candidate-tbody');
    if (!tbody) return;

    if (!silent) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:30px;color:#64748b;">Loading forwarded applicants...</td></tr>';
        const countBadge = document.getElementById('dic-candidate-count');
        if (countBadge) countBadge.textContent = 'Loading...';
    }

    try {
        const candidates = await ApiClient.getDicForwardedCandidates();
        _dicCandidatesCache = Array.isArray(candidates) ? candidates : [];
        renderDicCandidatesTable();
    } catch (err) {
        console.error('DIC dashboard load error:', err);
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:30px;color:#dc2626;">
            Failed to load candidates: ${escapeHtml(err.message || 'Unknown error')}<br>
            <small style="color:#64748b;">Ensure you are logged in with a department selected.</small>
        </td></tr>`;
        const countBadge = document.getElementById('dic-candidate-count');
        if (countBadge) countBadge.textContent = 'Error';
    }
}
window.loadDicDashboard = loadDicDashboard;

function renderDicCandidatesTable() {
    const tbody = document.getElementById('dic-candidate-tbody');
    const countBadge = document.getElementById('dic-candidate-count');
    if (!tbody) return;

    const search = (document.getElementById('dic-search-input')?.value || '').trim().toLowerCase();
    const statusFilter = (document.getElementById('dic-filter-status')?.value || '').trim().toUpperCase();

    const filtered = _dicCandidatesCache.filter(c => {
        if (search) {
            const name = String(c.scholar_name || '').toLowerCase();
            const appId = String(c.applicant_id || '').toLowerCase();
            const appCode = String(c.application_id || '').toLowerCase();
            const deptId = String(c.department_id || c.permanent_application_id || c.dept_id || c.application_id || '').toLowerCase();
            if (!name.includes(search) && !appId.includes(search) && !appCode.includes(search) && !deptId.includes(search)) return false;
        }
        if (statusFilter) {
            const isInelig = (c.system_eligibility || '').toUpperCase() === 'INELIGIBLE';
            const dec = String(c.di_decision || 'PENDING').toUpperCase();
            if (statusFilter === 'INELIGIBLE') {
                // Show all system-ineligible candidates regardless of di_decision
                if (!isInelig) return false;
            } else {
                if (dec !== statusFilter) return false;
            }
        }
        return true;
    });

    if (countBadge) countBadge.textContent = filtered.length + ' Candidate' + (filtered.length !== 1 ? 's' : '');

    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;padding:30px;color:#64748b;">No applicants found for the selected filter.</td></tr>';
        return;
    }

    tbody.innerHTML = '';
    filtered.forEach(c => {
        const decision = c.di_decision || '';
        const decisionBg = decision === 'APPROVED' ? '#16a34a' : (decision === 'REJECTED' ? '#dc2626' : '#64748b');
        const decisionLabel = decision || 'PENDING';
        const eligBg = c.system_eligibility === 'ELIGIBLE' ? '#16a34a' : (c.system_eligibility === 'INELIGIBLE' ? '#dc2626' : '#64748b');
        const eligLabel = c.system_eligibility || 'N/A';
        const internalAppId = c.internal_application_id || c.application_id || '';
        const pgScore = c.pg_score != null ? c.pg_score : (c.pg_percentage != null ? c.pg_percentage + '%' : '—');
        const rawDeptId = c.department_id || c.permanent_application_id || c.dept_id || '';
        const deptId = (rawDeptId && String(rawDeptId).trim())
            ? String(rawDeptId).trim()
            : (c.application_id && /^26[A-Z]{2,5}\d{4}$/.test(String(c.application_id).trim()) ? String(c.application_id).trim() : '');
        const deptIdHtml = deptId
            ? `<code style="font-size:12px;font-weight:700;color:#1e3a8a;">${escapeHtml(deptId)}</code>`
            : `<span style="color:#64748b;font-style:italic;font-size:11px;">Not Generated</span>`;

        const rejReason = c.di_remarks || c.rejection_reason || c.eligibility_reason || '';
        const finalApproval = (c.final_approval || '').toUpperCase();
        const isFeePaid = (c.fee_status || '').toUpperCase() === 'PAID';

        // Determine action cell based on state machine
        let actionCell = '';
        const isIneligible = c.system_eligibility === 'INELIGIBLE';
        const ineligReason = c.eligibility_reason || c.rejection_reason || c.di_remarks || '';
        
        if (isIneligible) {
            if (decision === 'REJECTED') {
                // Already formally rejected — show combined status, no further actions
                const rejRemarkText = rejReason || ineligReason;
                actionCell = `<div style="display:flex;flex-direction:column;gap:4px;">
                    <span style="background:#7f1d1d;color:#fff;font-size:11px;padding:3px 8px;border-radius:4px;font-weight:600;text-align:center;">INELIGIBLE – REJECTED</span>
                    ${rejRemarkText ? `<div style="font-size:10.5px;color:#dc2626;font-weight:500;max-width:140px;">${escapeHtml(rejRemarkText)}</div>` : ''}
                   </div>`;
            } else {
                // Not yet rejected — show Reject button only (no Approve)
                actionCell = `<div style="display:flex;flex-direction:column;gap:4px;">
                    <span style="background:#dc2626;color:#fff;font-size:11px;padding:3px 8px;border-radius:4px;font-weight:600;text-align:center;">INELIGIBLE</span>
                    ${ineligReason ? `<div style="font-size:10.5px;color:#dc2626;font-weight:500;max-width:140px;">${escapeHtml(ineligReason)}</div>` : ''}
                    <button class="btn btn-blue btn-sm" style="font-size:11px;padding:4px 8px;background:#dc2626;border-color:#dc2626;" onclick="dicRejectIneligible('${escapeHtml(internalAppId)}')">✗ Reject</button>
                   </div>`;
            }
        } else if (decision === 'REJECTED') {
            actionCell = `<div style="display:flex;flex-direction:column;gap:4px;">
                <span style="background:${decisionBg};color:#fff;font-size:11px;padding:3px 8px;border-radius:4px;font-weight:600;text-align:center;">${escapeHtml(decisionLabel)}</span>
                ${rejReason ? `<div style="font-size:10.5px;color:#dc2626;font-weight:500;">${escapeHtml(rejReason)}</div>` : ''}
                <button class="btn btn-white btn-sm" style="font-size:10.5px;padding:2px 6px;margin-top:2px;" onclick="dicChangeDecision('${escapeHtml(internalAppId)}')">Change</button>
               </div>`;
        } else if (finalApproval === 'APPROVED') {
            actionCell = `<div style="display:flex;flex-direction:column;gap:4px;">
                <span style="background:#16a34a;color:#fff;font-size:11px;padding:3px 8px;border-radius:4px;font-weight:600;text-align:center;">✓ Finally Approved</span>
                ${deptId ? `<div style="font-size:10.5px;color:#1e3a8a;font-weight:700;">Dept ID: ${escapeHtml(deptId)}</div>` : ''}
               </div>`;
        } else if (decision === 'APPROVED' && isFeePaid) {
            actionCell = `<div style="display:flex;flex-direction:column;gap:4px;">
                <span style="background:#16a34a;color:#fff;font-size:11px;padding:3px 8px;border-radius:4px;font-weight:600;text-align:center;">✓ Eligible</span>
                <span style="font-size:10px;color:#64748b;text-align:center;">Fee Paid</span>
                <button class="btn btn-white btn-sm" style="font-size:10.5px;padding:2px 6px;background:#7c3aed;border-color:#7c3aed;color:#fff;" onclick="dicFinalApproval('${escapeHtml(internalAppId)}')">◆ Final Approval</button>
               </div>`;
        } else if (decision === 'APPROVED' && !isFeePaid) {
            actionCell = `<div style="display:flex;flex-direction:column;gap:4px;">
                <span style="background:#16a34a;color:#fff;font-size:11px;padding:3px 8px;border-radius:4px;font-weight:600;text-align:center;">✓ Eligible</span>
                <span style="font-size:10px;color:#d97706;text-align:center;font-weight:600;">Awaiting Payment</span>
               </div>`;
        } else {
            actionCell = `<div style="display:flex;gap:5px;flex-wrap:wrap;">
                <button class="btn btn-blue btn-sm" style="font-size:11px;padding:4px 8px;background:#16a34a;border-color:#16a34a;" onclick="dicSubmitDecision('${escapeHtml(internalAppId)}','APPROVED')">✓ Approve</button>
                <button class="btn btn-blue btn-sm" style="font-size:11px;padding:4px 8px;background:#dc2626;border-color:#dc2626;" onclick="dicSubmitDecision('${escapeHtml(internalAppId)}','REJECTED')">✗ Reject</button>
               </div>`;
        }

        const tr = document.createElement('tr');
        tr.innerHTML =
            `<td style="padding:10px 11px;font-weight:600;color:#1e3a8a;font-size:12px;">${escapeHtml(c.applicant_id || 'N/A')}</td>` +
            `<td style="padding:10px 11px;font-size:12px;">${deptIdHtml}</td>` +
            `<td style="padding:10px 11px;font-size:12px;"><div style="font-weight:600;">${escapeHtml(c.scholar_name || 'N/A')}</div><div style="font-size:11px;color:#64748b;">${escapeHtml(c.email || '')}</div></td>` +
            `<td style="padding:10px 11px;font-size:12px;">${escapeHtml(c.category || 'General')}</td>` +
            `<td style="padding:10px 11px;font-size:12px;">${escapeHtml(c.ug_degree || '-')}<br><span style="font-size:11px;color:#64748b;">${escapeHtml(c.ug_branch || '')}</span></td>` +
            `<td style="padding:10px 11px;font-size:12px;">${escapeHtml(c.pg_degree || '-')}<br><span style="font-size:11px;color:#64748b;">${escapeHtml(c.pg_branch || '')}</span></td>` +
            `<td style="padding:10px 11px;"><span style="background:${eligBg};color:#fff;font-size:11px;padding:2px 7px;border-radius:4px;">${escapeHtml(eligLabel)}</span></td>` +
            `<td style="padding:10px 11px;">
                ${(isIneligible && decision === 'REJECTED')
                    ? `<span style="background:#7f1d1d;color:#fff;font-size:11px;padding:2px 7px;border-radius:4px;font-weight:600;">INELIGIBLE – REJECTED</span>
                       ${rejReason ? `<div style="font-size:10px;color:#dc2626;margin-top:3px;max-width:130px;font-weight:500;">${escapeHtml(rejReason)}</div>` : ''}`
                    : `<span style="background:${decisionBg};color:#fff;font-size:11px;padding:2px 7px;border-radius:4px;">${escapeHtml(decisionLabel)}</span>
                       ${decision === 'REJECTED' && rejReason ? `<div style="font-size:10px;color:#dc2626;margin-top:3px;max-width:130px;font-weight:500;">${escapeHtml(rejReason)}</div>` : ''}`
                }
            </td>` +
            `<td style="padding:10px 11px;"><button class="btn btn-white btn-sm" style="font-size:11px;padding:3px 8px;border:1.5px solid #1e3a8a;color:#1e3a8a;" onclick="openAdminDetailModal('${escapeHtml(c.applicant_id || '')}')">View</button></td>` +
            `<td style="padding:10px 11px;">${actionCell}</td>`;
        tbody.appendChild(tr);
    });
}
window.renderDicCandidatesTable = renderDicCandidatesTable;

async function dicSubmitDecision(appId, decision) {
    if (!appId) return;
    let remarks = '';
    if (decision === 'REJECTED') {
        remarks = window.prompt('Rejection Reason (required):');
        if (remarks === null) return; // user cancelled
        if (!remarks.trim()) {
            alert('Rejection reason is required. Please enter a reason.');
            return;
        }
    } else {
        // Optional approval remarks
        remarks = window.prompt('Approval remarks (optional — press OK to skip):') || '';
    }

    try {
        await ApiClient.submitDicDecision(appId, decision, remarks.trim());
        await loadDicDashboard(true);
    } catch (err) {
        alert('Failed to save decision: ' + (err.message || 'Unknown error'));
    }
}
window.dicSubmitDecision = dicSubmitDecision;

async function dicRejectIneligible(appId) {
    if (!appId) return;
    if (!window.confirm('This candidate is system-INELIGIBLE. Click OK to formally reject this application with a rejection remark.')) return;
    await dicSubmitDecision(appId, 'REJECTED');
}
window.dicRejectIneligible = dicRejectIneligible;

async function dicChangeDecision(appId) {
    const decision = window.confirm('Click OK to APPROVE, Cancel to REJECT.') ? 'APPROVED' : 'REJECTED';
    await dicSubmitDecision(appId, decision);
}
window.dicChangeDecision = dicChangeDecision;

async function dicFinalApproval(appId) {
    if (!appId) return;
    if (!window.confirm('Final Approval will generate the permanent Department ID. This action cannot be undone. Click OK to proceed.')) {
        return;
    }
    let remarks = window.prompt('Final approval remarks (optional — press OK to skip):') || '';
    try {
        const result = await ApiClient.submitFinalApproval(appId, remarks.trim());
        // Refresh the dashboard with fresh data from the backend
        await loadDicDashboard(true);
        // Show success message with the generated Department ID
        const deptId = result.department_id || '';
        if (deptId) {
            alert('Final Approval successful. Department ID: ' + deptId);
        } else {
            alert('Final Approval successful.');
        }
    } catch (err) {
        alert('Failed to save final approval: ' + (err.message || 'Unknown error'));
    }
}
window.dicFinalApproval = dicFinalApproval;

// DIC logout handler
document.addEventListener('DOMContentLoaded', function() {
    var dicLogoutBtn = document.getElementById('dic-logout-btn');
    if (dicLogoutBtn) {
        dicLogoutBtn.addEventListener('click', function() {
            localStorage.removeItem('admin_access_token');
            localStorage.removeItem('admin_role');
            localStorage.removeItem('admin_name');
            localStorage.removeItem('admin_department');
            resetAdminLoginButton();
            checkAdminAuth();
        });
    }
});

// =========================================================================
// PH.D. ENTRANCE EXAMINATION DEPARTMENT RESULTS MODAL LOGIC
// =========================================================================

let cachedDeptResults = [];

async function openPhdResultsModal() {
    const modal = document.getElementById('phd-results-modal');
    if (!modal) return;
    modal.style.display = 'flex';
    document.body.style.overflow = 'hidden';
    await fetchPublishedDepartmentResults();
}
window.openPhdResultsModal = openPhdResultsModal;

function closePhdResultsModal() {
    const modal = document.getElementById('phd-results-modal');
    if (!modal) return;
    modal.style.display = 'none';
    document.body.style.overflow = '';
}
window.closePhdResultsModal = closePhdResultsModal;

// Close modal when clicking outside card
window.addEventListener('click', (e) => {
    const modal = document.getElementById('phd-results-modal');
    if (e.target === modal) {
        closePhdResultsModal();
    }
});

async function fetchPublishedDepartmentResults() {
    const listEl = document.getElementById('phd-results-list');
    if (!listEl) return;
    listEl.innerHTML = '<div style="text-align:center;padding:32px;color:#64748b;font-size:13px;">⏳ Loading department publication status and result merit lists...</div>';

    let depts = [];
    try {
        let res = await fetch('/api/results/departments').catch(() => null);
        if (!res || !res.ok) {
            res = await fetch('http://127.0.0.1:5000/api/results/public/published-departments').catch(() => null);
        }
        if (res && res.ok) {
            const data = await res.json();
            depts = data.departments || [];
        }
    } catch (e) {
        console.warn('Could not fetch department publication state:', e);
    }

    if (!depts || depts.length === 0) {
        depts = [
            { code: 'CE', name: 'Civil Engineering', isPublished: false },
            { code: 'ME', name: 'Mechanical Engineering', isPublished: false },
            { code: 'ECE', name: 'Electronics and Communication Engineering', isPublished: false },
            { code: 'CSE', name: 'Computer Science and Engineering', isPublished: false },
            { code: 'EEE', name: 'Electrical and Electronics Engineering', isPublished: false },
            { code: 'IT', name: 'Information Technology', isPublished: false },
            { code: 'CHE', name: 'Chemical Engineering', isPublished: false },
            { code: 'EIE', name: 'Electronics and Instrumentation Engineering', isPublished: false },
            { code: 'CS', name: 'Computer Science', isPublished: false },
            { code: 'MATH', name: 'Mathematics', isPublished: false },
            { code: 'PHY', name: 'Physics', isPublished: false },
            { code: 'CHEM', name: 'Chemistry', isPublished: false },
            { code: 'ENG', name: 'English', isPublished: false }
        ];
    }

    cachedDeptResults = depts;
    renderDepartmentResultsList(depts);
}

function renderDepartmentResultsList(depts) {
    const listEl = document.getElementById('phd-results-list');
    if (!listEl) return;

    if (!depts || depts.length === 0) {
        listEl.innerHTML = '<div style="text-align:center;padding:24px;color:#64748b;font-size:13px;">No matching departments found.</div>';
        return;
    }

    let html = '';
    depts.forEach(d => {
        const code = (d.code || '').toUpperCase().trim();
        const name = d.name || code;
        const isPub = Boolean(d.isPublished);
        const pubDateStr = d.publishedAt ? new Date(d.publishedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
        const pdfLink = `/api/results/department-pdf/${code}`;

        html += `
        <div class="dept-result-item" data-code="${code}" data-name="${name.toLowerCase()}" style="display:flex;align-items:center;justify-content:space-between;padding:14px 18px;background:${isPub ? '#f0fdf4' : '#ffffff'};border:1px solid ${isPub ? '#bbf7d0' : '#e2e8f0'};border-radius:10px;gap:16px;transition:all 0.15s ease;">
            <div style="display:flex;align-items:center;gap:14px;min-width:0;flex:1;">
                <div style="width:48px;height:48px;border-radius:8px;background:${isPub ? '#003366' : '#f1f5f9'};color:${isPub ? '#ffffff' : '#475569'};display:flex;align-items:center;justify-content:center;font-weight:800;font-size:14px;letter-spacing:0.5px;flex-shrink:0;box-shadow:${isPub ? '0 2px 4px rgba(0,33,71,0.2)' : 'none'};">
                    ${code}
                </div>
                <div style="min-width:0;">
                    <div style="font-weight:700;font-size:14px;color:#0f172a;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                        ${name}
                    </div>
                    <div style="font-size:11.5px;color:#64748b;margin-top:3px;display:flex;align-items:center;gap:8px;">
                        <span>Department Code: <strong>${code}</strong></span>
                        ${isPub && pubDateStr ? `<span>• Published: ${pubDateStr}</span>` : ''}
                    </div>
                </div>
            </div>

            <div style="display:flex;align-items:center;gap:12px;flex-shrink:0;">
                ${isPub ? `
                    <span style="background:#dcfce7;color:#166534;border:1px solid #86efac;padding:4px 10px;border-radius:9999px;font-size:11.5px;font-weight:700;display:inline-flex;align-items:center;gap:4px;">
                        ✓ Published
                    </span>
                    <a href="${pdfLink}" target="_blank" rel="noopener noreferrer" style="background:#003366;color:#ffffff;padding:8px 16px;border-radius:6px;font-size:12.5px;font-weight:700;text-decoration:none;display:inline-flex;align-items:center;gap:6px;box-shadow:0 2px 4px rgba(0,0,0,0.1);transition:background 0.2s;" onmouseover="this.style.background='#002147'" onmouseout="this.style.background='#003366'">
                        📄 Download ${code} PDF
                    </a>
                ` : `
                    <span style="background:#f1f5f9;color:#64748b;border:1px solid #e2e8f0;padding:4px 10px;border-radius:9999px;font-size:11.5px;font-weight:600;">
                        Publication Awaited
                    </span>
                    <button type="button" disabled style="background:#f1f5f9;color:#94a3b8;border:1px solid #e2e8f0;padding:8px 14px;border-radius:6px;font-size:12px;font-weight:600;cursor:not-allowed;">
                        PDF Locked
                    </button>
                `}
            </div>
        </div>
        `;
    });

    listEl.innerHTML = html;
}

function filterResultsDepartments(query) {
    const q = (query || '').toLowerCase().trim();
    if (!q) {
        renderDepartmentResultsList(cachedDeptResults);
        return;
    }
    const filtered = cachedDeptResults.filter(d => {
        return (d.code || '').toLowerCase().includes(q) || (d.name || '').toLowerCase().includes(q);
    });
    renderDepartmentResultsList(filtered);
}
window.filterResultsDepartments = filterResultsDepartments;


// =========================================================
// DYNAMIC ENTRANCE EXAM ALL CANDIDATES TAB (poe_rp_db)
// =========================================================

// =========================================================
// CANDIDATE'S OWN ENTRANCE EXAMINATION DETAILS (poe_rp_db)
// =========================================================

async function loadMyEntranceExamTab() {
    const container = document.getElementById('entrance-exam-content');
    if (!container) return;

    container.innerHTML = `
        <div style="text-align:center; padding:30px 20px;">
            <div style="font-size:24px; margin-bottom:8px;">⏳</div>
            <p style="font-size:14px; color:#64748b;">Loading your entrance examination details...</p>
        </div>
    `;

    try {
        const records = await ApiClient.getMyEntranceExam();

        if (!records || records.length === 0) {
            container.innerHTML = `
                <div style="background-color:#f8fafc; border:1px dashed #cbd5e1; border-radius:6px; padding:25px; text-align:center;">
                    <div style="font-size:32px; margin-bottom:10px;">📝</div>
                    <h4 style="color:#002147; margin-bottom:6px;">Entrance Examination Status: Awaiting Publication</h4>
                    <p style="font-size:13.5px; color:#64748b; max-width:600px; margin:0 auto;">
                        Your Ph.D. Entrance Examination attendance date, marks scored, and clearance status will be updated here dynamically once evaluated and published by the university examination division.
                    </p>
                </div>
            `;
            return;
        }

        const rows = records.map(r => {
            const clearedBadge = r.is_cleared
                ? `<span class="badge badge-success">✓ CLEARED</span>`
                : `<span class="badge badge-danger">✕ NOT CLEARED</span>`;
            const isPresent = (r.attendance || '').toLowerCase() === 'present';
            const attBadge = isPresent
                ? `<span class="badge badge-success">Present</span>`
                : `<span class="badge badge-danger">Absent</span>`;
            const deptIdHtml = r.dept_id
                ? `<code style="font-size:12px;font-weight:700;color:#1e3a8a;background:#f0f7ff;padding:2px 6px;border-radius:4px;">${escapeHtml(r.dept_id)}</code>`
                : `<span style="color:#94a3b8;font-style:italic;">—</span>`;

            return `
                <tr>
                    <td><strong style="color:#1E3A8A; font-size:13.5px;">${escapeHtml(r.department)}</strong></td>
                    <td>${deptIdHtml}</td>
                    <td><strong style="color:var(--ptu-navy); font-size:13px;">${escapeHtml(r.date_attended || '—')}</strong></td>
                    <td>${attBadge}</td>
                    <td><strong style="color:var(--ptu-blue); font-size:14px;">${escapeHtml(String(r.marks_scored))}</strong></td>
                    <td>${clearedBadge}</td>
                </tr>
            `;
        }).join('');

        container.innerHTML = `
            <div style="margin-bottom:14px;">
                <div style="overflow-x:auto;">
                    <table class="checklist-table" style="width:100%;">
                        <thead>
                            <tr>
                                <th style="width:25%;">Department</th>
                                <th style="width:18%;">Department ID</th>
                                <th style="width:18%;">Date Attended</th>
                                <th style="width:13%;">Attendance</th>
                                <th style="width:13%;">Marks Scored</th>
                                <th style="width:13%;">Result Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rows}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    } catch (e) {
        console.error('Error loading my entrance exam details:', e);
        container.innerHTML = `
            <div style="background-color:#f8fafc; border:1px dashed #cbd5e1; border-radius:6px; padding:25px; text-align:center;">
                <div style="font-size:32px; margin-bottom:10px;">📋</div>
                <h4 style="color:#002147; margin-bottom:6px;">Entrance Examination Status: Details will be updated by the university</h4>
                <p style="font-size:13.5px; color:#64748b; max-width:600px; margin:0 auto;">
                    The Ph.D. Entrance Examination schedule, attendance, marks, and clearance status will be evaluated and published by the university examination division following document verification and scrutiny.
                </p>
            </div>
        `;
    }
}
window.loadMyEntranceExamTab = loadMyEntranceExamTab;
window.loadAllEntranceCandidatesTab = loadMyEntranceExamTab;


// =========================================================
// CANDIDATE'S OWN INTERVIEW EVALUATION DETAILS (feci)
// =========================================================

async function loadMyInterviewTab() {
    const container = document.getElementById('interview-eval-content');
    if (!container) return;

    container.innerHTML = `
        <div style="text-align:center; padding:30px 20px;">
            <div style="font-size:24px; margin-bottom:8px;">⏳</div>
            <p style="font-size:14px; color:#64748b;">Loading your interview evaluation details...</p>
        </div>
    `;

    try {
        const records = await ApiClient.getMyInterview();

        if (!records || records.length === 0) {
            container.innerHTML = `
                <div style="background-color:#f8fafc; border:1px dashed #cbd5e1; border-radius:6px; padding:25px; text-align:center;">
                    <div style="font-size:32px; margin-bottom:10px;">👥</div>
                    <h4 style="color:#002147; margin-bottom:6px;">Interview Evaluation Status: Awaiting Publication</h4>
                    <p style="font-size:13.5px; color:#64748b; max-width:600px; margin:0 auto;">
                        Your Ph.D. Interview committee evaluation, marks, and merit rank will appear here dynamically once evaluated and published by the respective Department Research Committee.
                    </p>
                </div>
            `;
            return;
        }

        const rows = records.map(r => {
            const statusUpper = (r.status || '').toUpperCase();
            let statusBadge = `<span class="badge badge-info">${escapeHtml(r.status || '—')}</span>`;
            if (statusUpper.includes('SELECTED') && !statusUpper.includes('NOT')) {
                statusBadge = `<span class="badge badge-success">${escapeHtml(r.status)}</span>`;
            } else if (statusUpper.includes('NOT SELECTED') || statusUpper.includes('NOT ELIGIBLE') || statusUpper.includes('NOT CLEARED')) {
                statusBadge = `<span class="badge badge-danger">${escapeHtml(r.status)}</span>`;
            }

            const attRaw = (r.attendance || '').trim();
            const attLower = attRaw.toLowerCase();
            let attBadge;
            if (attLower === 'present') {
                attBadge = `<span class="badge badge-success">Present</span>`;
            } else if (attLower === 'absent') {
                attBadge = `<span class="badge badge-danger">Absent</span>`;
            } else {
                attBadge = `<span class="badge badge-info">${escapeHtml(attRaw || '—')}</span>`;
            }

            const deptIdHtml = r.dept_id
                ? `<code style="font-size:12px;font-weight:700;color:#1e3a8a;background:#f0f7ff;padding:2px 6px;border-radius:4px;">${escapeHtml(r.dept_id)}</code>`
                : `<span style="color:#94a3b8;font-style:italic;">—</span>`;

            return `
                <tr>
                    <td><strong style="color:#1E3A8A; font-size:13.5px;">${escapeHtml(r.department)}</strong></td>
                    <td>${deptIdHtml}</td>
                    <td>${attBadge}</td>
                    <td><strong style="color:var(--ptu-blue); font-size:14px;">${escapeHtml(String(r.interview_marks))}</strong></td>
                    <td><strong style="color:var(--ptu-navy); font-size:14px;">${escapeHtml(String(r.total_merit_score))}</strong></td>
                    <td>${statusBadge}</td>
                    <td><strong style="color:#1e3a8a; font-size:13.5px;">${escapeHtml(r.rank || '—')}</strong></td>
                </tr>
            `;
        }).join('');

        container.innerHTML = `
            <div style="margin-bottom:14px;">
                <div style="overflow-x:auto;">
                    <table class="checklist-table" style="width:100%;">
                        <thead>
                            <tr>
                                <th style="width:24%;">Department</th>
                                <th style="width:16%;">Department ID</th>
                                <th style="width:12%;">Attendance</th>
                                <th style="width:14%;">Interview Marks</th>
                                <th style="width:14%;">Merit Score</th>
                                <th style="width:10%;">Status</th>
                                <th style="width:10%;">Rank</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rows}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    } catch (e) {
        console.error('Error loading my interview details:', e);
        container.innerHTML = `
            <div style="background-color:#f8fafc; border:1px dashed #cbd5e1; border-radius:6px; padding:25px; text-align:center;">
                <div style="font-size:32px; margin-bottom:10px;">👥</div>
                <h4 style="color:#002147; margin-bottom:6px;">Interview Evaluation Status: Details will be updated by the university</h4>
                <p style="font-size:13.5px; color:#64748b; max-width:600px; margin:0 auto;">
                    The Ph.D. Interview committee evaluation, schedule, and marks will be published by the respective department research committee after entrance examination results.
                </p>
            </div>
        `;
    }
}
window.loadMyInterviewTab = loadMyInterviewTab;
window.loadAllInterviewCandidatesTab = loadMyInterviewTab;


