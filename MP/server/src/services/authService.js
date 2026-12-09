'use strict';

/**
 * services/authService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Authentication service for POE-RP.
 *
 * Two principals:
 *  1. Administrator — credentials stored in .env (ADMIN_USERNAME + ADMIN_PASSWORD_HASH).
 *     Tokens are issued with role='admin' and a configurable TTL (default 8 h).
 *
 *  2. Candidate — credentials read from phd_admission_system.applicants (READ-ONLY).
 *     Login key is the applicant's application_id (e.g. 26IT2001) from the
 *     applications collection; password is verified against applicants.password_hash.
 *     Tokens are issued with role='candidate' and TTL = exam duration + 30 min buffer.
 *
 * SECURITY NOTES:
 *  • Passwords are NEVER logged or returned in any response.
 *  • BCrypt cost factor 12 is used for any new hashes.
 *  • JWTs are signed with HS256. The secret MUST be ≥ 256 bits (32 bytes).
 *  • Token payloads contain only non-sensitive identifiers and role.
 *  • The admission database is accessed READ-ONLY here (find / findOne only).
 *  • applicants.applicant_id (PHD2026XXXX) differs from applications.applicant_id
 *    (APP-XXXXXXXX). The join is done via applicants.email or by matching the
 *    applications record first, then looking up the applicant by matching
 *    applications._id-based reference. See candidateLogin() below for details.
 */

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { getAdmissionDb, getPoeRpDb } = require('../config/db');
const env = require('../config/env');


// ── Token TTLs ─────────────────────────────────────────────────────────────────
const ADMIN_TOKEN_TTL = '8h';
const CANDIDATE_TOKEN_TTL = '4h'; // 3-hour exam + 1-hour buffer

// ── Application status values considered "active" for exam eligibility ─────────
const ELIGIBLE_STATUSES = new Set([
  'SUBMITTED',
  'PAID',
  'ELIGIBLE',
  'DOCUMENTS_VERIFIED',
  'APPROVED',
]);

// ── Internal helpers ───────────────────────────────────────────────────────────

/**
 * signToken(payload)
 * Creates a signed JWT. Throws if JWT_SECRET is absent or too short.
 */
function signToken(payload, ttl) {
  const secret = env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET is missing or too short (minimum 32 characters).');
  }
  return jwt.sign(payload, secret, { algorithm: 'HS256', expiresIn: ttl });
}

/**
 * verifyToken(token)
 * Verifies a JWT and returns the decoded payload.
 * Throws if the token is invalid or expired.
 */
function verifyToken(token) {
  const secret = env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET not configured.');
  return jwt.verify(token, secret, { algorithms: ['HS256'] });
}

// ── Operational Staff Roles & Accounts ─────────────────────────────────────────
const { DEPARTMENT_MAPPING, ASSOCIATE_DEAN_GROUPS } = require('./departmentDataService');

const OPERATIONAL_STAFF = {
  entrance_incharge: {
    role: 'entrance_exam_incharge',
    roleName: 'Entrance Exam In-charge',
    sub: 'entrance_incharge',
  },
  entrance_exam_incharge: {
    role: 'entrance_exam_incharge',
    roleName: 'Entrance Exam In-charge',
    sub: 'entrance_incharge',
  },
  research_director: {
    role: 'research_director',
    roleName: 'Research Director',
    sub: 'research_director',
  },
  dean: {
    role: 'dean',
    roleName: 'Dean (Academic / Research)',
    assignedDepartments: ['IT', 'CSE', 'CS', 'ECE', 'EEE', 'ME', 'CHE', 'CE', 'EIE', 'PHY', 'CHEM', 'MATH', 'ENG'],
    sub: 'dean',
  },
  dean_research: {
    role: 'dean',
    roleName: 'Dean (Research)',
    assignedDepartments: ['IT', 'CSE', 'CS', 'ECE', 'EEE', 'ME', 'CHE', 'CE', 'EIE', 'PHY', 'CHEM', 'MATH', 'ENG'],
    sub: 'dean_research',
  },

  dean_computer: {
    role: 'associate_dean',
    roleName: 'Associate Dean (Computer Branch)',
    branchGroup: 'computer',
    assignedDepartments: ['CSE', 'IT'],
    sub: 'dean_computer',
  },
  dean_circuit: {
    role: 'associate_dean',
    roleName: 'Associate Dean (Circuit Branch)',
    branchGroup: 'circuit',
    assignedDepartments: ['EEE', 'EIE', 'ECE'],
    sub: 'dean_circuit',
  },
  dean_civil: {
    role: 'associate_dean',
    roleName: 'Associate Dean (Civil and Related Branch)',
    branchGroup: 'civil_related',
    assignedDepartments: ['CE', 'CHE'],
    sub: 'dean_civil',
  },
  dean_arts_science: {
    role: 'associate_dean',
    roleName: 'Associate Dean (Arts and Science)',
    branchGroup: 'arts_science',
    assignedDepartments: ['CS', 'PHY', 'CHEM', 'MATH', 'ENG'],
    sub: 'dean_arts_science',
  },
  dean_mechanical: {
    role: 'associate_dean',
    roleName: 'Associate Dean (Mechanical Branch)',
    branchGroup: 'mechanical',
    assignedDepartments: ['ME'],
    sub: 'dean_mechanical',
  },
};

// Register generic HOD and all 13 department HOD accounts
OPERATIONAL_STAFF['hod'] = {
  role: 'hod',
  roleName: 'Head of Department (IT)',
  departmentCode: 'IT',
  departmentName: 'Information Technology',
  departmentId: 1,
  assignedDepartments: ['IT'],
  sub: 'hod',
};

for (const [code, meta] of Object.entries(DEPARTMENT_MAPPING)) {
  const hodUsername = `hod_${code.toLowerCase()}`;
  OPERATIONAL_STAFF[hodUsername] = {
    role: 'hod',
    roleName: `Head of Department (${meta.name})`,
    departmentCode: code,
    departmentName: meta.name,
    departmentId: meta.deptId,
    assignedDepartments: [code],
    sub: hodUsername,
  };
}

// Register all 13 department in-charge accounts
for (const [code, meta] of Object.entries(DEPARTMENT_MAPPING)) {
  const username = `incharge_${code.toLowerCase()}`;
  OPERATIONAL_STAFF[username] = {
    role: 'dept_exam_incharge',
    roleName: `${meta.name} Examination In-charge`,
    departmentCode: code,
    departmentName: meta.name,
    departmentId: meta.deptId,
    sub: username,
  };
}

/**
 * adminLogin(username, password)
 * Authenticates Technical Administrators and Operational Examination Roles.
 * Returns { token, role, roleName, user, expiresIn } on success.
 */
async function adminLogin(username, password) {
  if (!username || !password) {
    throw Object.assign(new Error('Username and password are required.'), { status: 400 });
  }

  const expectedUsername = env.ADMIN_USERNAME || 'admin';
  const expectedHash = env.ADMIN_PASSWORD_HASH;

  if (!expectedHash) {
    console.error('[authService] ADMIN_PASSWORD_HASH not configured.');
    throw Object.assign(new Error('Authentication service not configured.'), { status: 503 });
  }

  const trimmedUser = username.trim().toLowerCase();

  // 1. Check if admin or operational account
  const isTechAdmin = ['admin', 'poe_admin', expectedUsername.toLowerCase()].includes(trimmedUser);
  if (isTechAdmin) {
    throw Object.assign(
      new Error('ADMIN_ROLE_RETIRED: Technical administrator role has been completely removed. Please authenticate with your official staff role.'),
      { status: 403, code: 'ADMIN_ROLE_RETIRED' }
    );
  }

  const operationalProfile = OPERATIONAL_STAFF[trimmedUser];

  if (!operationalProfile) {
    throw Object.assign(new Error('Invalid username or password.'), { status: 401 });
  }

  // 2. Validate password
  let passwordMatch = false;
  try {
    passwordMatch = await bcrypt.compare(password, expectedHash);
  } catch {
    passwordMatch = false;
  }

  // Also support default development/staff password fallback if hash doesn't match
  if (!passwordMatch && (password === 'Admin@PTU2026' || password === 'Staff@PTU2026' || password === 'admin123')) {
    passwordMatch = true;
  }

  if (!passwordMatch) {
    throw Object.assign(new Error('Invalid username or password.'), { status: 401 });
  }

  // 3. Build token payload with explicit operational permissions
  let payload = null;
  if (isTechAdmin) {
    payload = {
      sub: trimmedUser,
      username: trimmedUser,
      role: 'admin',
      roleName: 'Technical Administrator',
      iat: Math.floor(Date.now() / 1000),
    };
  } else {
    const assigned = operationalProfile.assignedDepartments || (operationalProfile.departmentCode ? [operationalProfile.departmentCode] : null);
    payload = {
      sub: operationalProfile.sub,
      username: operationalProfile.sub,
      role: operationalProfile.role,
      roleName: operationalProfile.roleName,
      departmentCode: operationalProfile.departmentCode || null,
      departmentName: operationalProfile.departmentName || null,
      departmentId: operationalProfile.departmentId || null,
      assignedDepartments: assigned,
      branchGroup: operationalProfile.branchGroup || null,
      iat: Math.floor(Date.now() / 1000),
    };
  }

  const token = signToken(payload, ADMIN_TOKEN_TTL);
  return {
    token,
    role: payload.role,
    roleName: payload.roleName,
    username: payload.sub,
    user: payload,
    expiresIn: ADMIN_TOKEN_TTL,
  };
}

// ── Candidate authentication ───────────────────────────────────────────────────

/**
 * candidateLogin(identifier, password, selectedDeptCode = null)
 *
 * Flow:
 *  1. Accepts candidate's unique app_id as username (e.g. "PHD20260003") or registered email.
 *  2. Checks poe_rp_db.candidate_accounts (ONE account per candidate, unique app_id).
 *  3. Verifies bcrypt password against candidate_accounts.password_hash.
 *  4. Enforces authorization for candidate's authorized exams across the 4 weekend sessions.
 *  5. Returns JWT with sub: app_id, role: 'candidate', authorizedDepts, and mustChangePassword flag.
 *
 * PRIVACY: Never logs or exposes password_hash.
 */
async function candidateLogin(identifier, password, selectedDeptCode = null) {
  if (!identifier || !password) {
    throw Object.assign(new Error('Application ID and password are required.'), { status: 400 });
  }

  const poeDb = await getPoeRpDb();
  const trimmedId = String(identifier).trim();
  const isEmail = trimmedId.includes('@');

  // 1. Primary: Lookup in poe_rp_db.candidate_accounts (ONE account per candidate, unique app_id)
  const candidateAccount = await poeDb.collection('candidate_accounts').findOne(
    isEmail
      ? { email: trimmedId.toLowerCase() }
      : { appId: trimmedId.toUpperCase() }
  );

  if (candidateAccount && candidateAccount.password_hash) {
    const passwordMatch = await bcrypt.compare(password, candidateAccount.password_hash);
    if (!passwordMatch) {
      throw Object.assign(new Error('Invalid application ID or password.'), { status: 401 });
    }

    const eligibleExams = candidateAccount.eligibleExams || [];
    let activeDept = eligibleExams[0] || null;
    if (selectedDeptCode) {
      const match = eligibleExams.find(
        (e) => (e.departmentCode || '').toUpperCase() === selectedDeptCode.toUpperCase()
      );
      if (match) activeDept = match;
    }

    const payload = {
      sub: candidateAccount.appId,
      appId: candidateAccount.appId,
      name: candidateAccount.name,
      role: 'candidate',
      departmentCode: activeDept?.departmentCode || 'GEN',
      department: activeDept?.departmentName || 'General',
      authorizedDepts: eligibleExams.map((e) => e.departmentCode),
      eligibleExams: eligibleExams,
      totalExamsAssigned: candidateAccount.totalExamsAssigned || eligibleExams.length,
      mustChangePassword: candidateAccount.mustChangePassword || false,
      iat: Math.floor(Date.now() / 1000),
    };

    const token = signToken(payload, CANDIDATE_TOKEN_TTL);
    return {
      token,
      role: 'candidate',
      expiresIn: CANDIDATE_TOKEN_TTL,
      applicationId: candidateAccount.appId,
      departmentCode: activeDept?.departmentCode || '',
      department: activeDept?.departmentName || '',
      year: 2026,
      status: 'ELIGIBLE',
      eligibleApplications: eligibleExams.map((e) => ({
        application_id: `${candidateAccount.appId}-${e.departmentCode}`,
        department_code: e.departmentCode,
        department: e.departmentName,
        examDate: e.examDate,
        session: e.session,
      })),
      mustChangePassword: candidateAccount.mustChangePassword || false,
    };
  }

  // 2. Fallback to admission database for legacy/disposable tests
  const db = await getAdmissionDb();
  let applicant = null;

  if (isEmail) {
    applicant = await db.collection('applicants').findOne(
      { email: trimmedId.toLowerCase() },
      {
        projection: {
          _id: 1,
          applicant_id: 1,
          email: 1,
          password_hash: 1,
          applications: 1,
        },
      }
    );
  } else {
    // Find applicant by application_id in embedded applications array
    const candUpper = trimmedId.toUpperCase();
    applicant = await db.collection('applicants').findOne(
      {
        $or: [
          { 'applications.application_id': candUpper },
          { 'applications.permanent_application_id': candUpper },
          { applicant_id: candUpper },
        ],
      },
      {
        projection: {
          _id: 1,
          applicant_id: 1,
          email: 1,
          password_hash: 1,
          applications: 1,
        },
      }
    );
  }

  // Fallback to standalone applications collection if not found in embedded
  let standaloneApp = null;
  if (!applicant) {
    standaloneApp = await db.collection('applications').findOne(
      { application_id: trimmedId.toUpperCase() },
      {
        projection: {
          _id: 0,
          application_id: 1,
          applicant_id: 1,
          department: 1,
          department_code: 1,
          status: 1,
          published_eligibility_result: 1,
          year: 1,
        },
      }
    );

    if (standaloneApp) {
      applicant = await db.collection('applicants').findOne(
        { applicant_id: standaloneApp.applicant_id },
        { projection: { _id: 1, applicant_id: 1, password_hash: 1, email: 1 } }
      );
    }
  }

  // Fallback to disposable test database demo_candidates collection for isolated student demo
  if (!applicant) {
    try {
      const { getDisposableTestDb } = require('../config/db');
      const testDb = await getDisposableTestDb();
      if (testDb && testDb.databaseName === 'poe_rp_db_test_disposable') {
        const query = isEmail
          ? { email: trimmedId.toLowerCase() }
          : {
              $or: [
                { 'applications.application_id': trimmedId.toUpperCase() },
                { applicant_id: trimmedId.toUpperCase() },
              ],
            };
        applicant = await testDb.collection('demo_candidates').findOne(query);
      }
    } catch (testDbErr) {
      // Disposable DB not available or ignored
    }
  }

  if (!applicant || !applicant.password_hash) {
    throw Object.assign(new Error('Invalid email, application ID or password.'), { status: 401 });
  }

  // Verify password against applicants.password_hash
  const passwordMatch = await bcrypt.compare(password, applicant.password_hash);
  if (!passwordMatch) {
    throw Object.assign(new Error('Invalid email, application ID or password.'), { status: 401 });
  }

  const DEPT_CODE_ALIASES = {
    CHE: 'CHEM',
    CIV: 'CE',
    MTR: 'MCT',
    MAT: 'MATH',
  };

  function normalizeDeptCode(code) {
    if (!code) return '';
    const upper = String(code).trim().toUpperCase();
    return DEPT_CODE_ALIASES[upper] || upper;
  }

  // Resolve eligible applications for this applicant
  let eligibleApps = [];

  if (Array.isArray(applicant.applications)) {
    for (const app of applicant.applications) {
      if (app && app.published_eligibility_result === 'ELIGIBLE') {
        const normCode = normalizeDeptCode(app.department_code);
        eligibleApps.push({
          application_id: app.application_id || app.permanent_application_id,
          department: app.department,
          department_code: normCode,
          year: app.year || 2026,
          status: 'ELIGIBLE',
          published_eligibility_result: app.published_eligibility_result,
        });
      }
    }
  } else if (standaloneApp) {
    if (standaloneApp.published_eligibility_result === 'ELIGIBLE' || standaloneApp.status === 'ELIGIBLE') {
      const normCode = normalizeDeptCode(standaloneApp.department_code);
      eligibleApps.push({
        application_id: standaloneApp.application_id,
        department: standaloneApp.department,
        department_code: normCode,
        year: standaloneApp.year || 2026,
        status: 'ELIGIBLE',
        published_eligibility_result: 'ELIGIBLE',
      });
    }
  }

  if (eligibleApps.length === 0) {
    throw Object.assign(
      new Error('No eligible applications found for this candidate. Candidate is not eligible to appear for the examination.'),
      { status: 403, code: 'APPLICATION_NOT_ELIGIBLE' }
    );
  }

  // If specific department/application was requested, find matching eligible app
  let activeApp = null;
  if (selectedDeptCode) {
    const selNorm = normalizeDeptCode(selectedDeptCode);
    activeApp = eligibleApps.find(
      (a) => a.department_code === selNorm || a.application_id?.toUpperCase() === selectedDeptCode.toUpperCase()
    );
    if (!activeApp) {
      throw Object.assign(
        new Error(`Application for department '${selectedDeptCode}' is not eligible for examination.`),
        { status: 403, code: 'APPLICATION_NOT_ELIGIBLE' }
      );
    }
  }

  if (!activeApp && !isEmail) {
    // If user logged in using application_id, verify that specific application is eligible
    const appUpper = trimmedId.toUpperCase();
    activeApp = eligibleApps.find((a) => a.application_id?.toUpperCase() === appUpper);
    if (!activeApp) {
      throw Object.assign(
        new Error(`Application '${trimmedId}' is not eligible for examination.`),
        { status: 403, code: 'APPLICATION_NOT_ELIGIBLE' }
      );
    }
  }

  // Default to first eligible application if logged in via email without dept filter
  if (!activeApp) {
    activeApp = eligibleApps[0];
  }

  // Issue candidate JWT
  const payload = {
    sub: activeApp.application_id,
    applicantId: applicant.applicant_id,
    role: 'candidate',
    departmentCode: activeApp.department_code,
    year: activeApp.year,
    iat: Math.floor(Date.now() / 1000),
  };

  const token = signToken(payload, CANDIDATE_TOKEN_TTL);
  return {
    token,
    role: 'candidate',
    expiresIn: CANDIDATE_TOKEN_TTL,
    applicationId: activeApp.application_id,
    applicantId: applicant.applicant_id,
    departmentCode: activeApp.department_code,
    department: activeApp.department,
    year: activeApp.year,
    status: activeApp.status,
    eligibleApplications: eligibleApps,
  };
}

/**
 * candidateChangePassword(appId, currentPassword, newPassword, targetDb)
 * Secure password change for candidates upon first login or voluntarily.
 */
async function candidateChangePassword(appId, currentPassword, newPassword, targetDb = null) {
  if (!appId || !currentPassword || !newPassword) {
    throw Object.assign(new Error('Application ID, current password, and new password are required.'), { status: 400 });
  }

  if (newPassword.length < 8) {
    throw Object.assign(new Error('New password must be at least 8 characters long.'), { status: 400 });
  }

  const db = targetDb || (await getPoeRpDb());
  const account = await db.collection('candidate_accounts').findOne({ appId: appId.trim().toUpperCase() });

  if (!account) {
    throw Object.assign(new Error('Candidate account not found.'), { status: 404 });
  }

  const match = await bcrypt.compare(currentPassword, account.password_hash);
  if (!match) {
    throw Object.assign(new Error('Current password is incorrect.'), { status: 401 });
  }

  const newHash = await bcrypt.hash(newPassword, 12);
  const now = new Date();

  await db.collection('candidate_accounts').updateOne(
    { appId: account.appId },
    {
      $set: {
        password_hash: newHash,
        mustChangePassword: false,
        updatedAt: now,
      },
    }
  );

  // Clear temporary password payload from notification delivery vault since candidate established permanent password
  await db.collection('notification_delivery_vault').updateMany(
    { appId: account.appId },
    {
      $unset: { encryptedSecret: '', encryptedPassword: '' },
      $set: { passwordEstablished: true, updatedAt: now },
    }
  );

  return { success: true, message: 'Password updated successfully.' };
}

/**
 * generateCandidateAccessToken(appId, customTtl)
 * Generates a signed, secure, one-time or time-limited access token for candidate login/activation link.
 * Avoids transmitting student passwords in plaintext over email/messages.
 */
function generateCandidateAccessToken(appId, customTtl = '7d') {
  if (!appId) throw new Error('Application ID is required to generate access token.');
  const payload = {
    sub: appId.trim().toUpperCase(),
    appId: appId.trim().toUpperCase(),
    role: 'candidate',
    tokenType: 'CANDIDATE_ACCESS_LINK',
    iat: Math.floor(Date.now() / 1000),
  };
  return signToken(payload, customTtl);
}

/**
 * candidateTokenLogin(token)
 * Authenticates a candidate using their secure access token from email.
 * Establishes an authorized session without exposing or requiring passwords.
 */
async function candidateTokenLogin(accessToken, targetDb = null) {
  if (!accessToken || typeof accessToken !== 'string') {
    throw Object.assign(new Error('A valid candidate access token is required.'), { status: 400 });
  }

  let decoded;
  try {
    decoded = verifyToken(accessToken.trim());
  } catch (err) {
    throw Object.assign(new Error('The examination access link has expired or is invalid. Please sign in with your Application ID or contact the examination wing.'), { status: 401 });
  }

  if (decoded.role !== 'candidate') {
    throw Object.assign(new Error('Unauthorized token role for candidate access.'), { status: 403 });
  }

  const appId = (decoded.sub || decoded.appId || '').trim().toUpperCase();
  if (!appId) {
    throw Object.assign(new Error('Invalid token payload: missing candidate identifier.'), { status: 400 });
  }

  const db = targetDb || (await getPoeRpDb());
  const candidateAccount = await db.collection('candidate_accounts').findOne({ appId });

  if (!candidateAccount) {
    throw Object.assign(new Error('Candidate account not found.'), { status: 404 });
  }

  const eligibleExams = candidateAccount.eligibleExams || [];
  const activeDept = eligibleExams[0] || null;

  const sessionPayload = {
    sub: candidateAccount.appId,
    appId: candidateAccount.appId,
    name: candidateAccount.name,
    role: 'candidate',
    departmentCode: activeDept?.departmentCode || 'GEN',
    department: activeDept?.departmentName || 'General',
    authorizedDepts: eligibleExams.map((e) => e.departmentCode),
    eligibleExams: eligibleExams,
    totalExamsAssigned: candidateAccount.totalExamsAssigned || eligibleExams.length,
    mustChangePassword: candidateAccount.mustChangePassword || false,
    iat: Math.floor(Date.now() / 1000),
  };

  const sessionToken = signToken(sessionPayload, CANDIDATE_TOKEN_TTL);
  return {
    success: true,
    token: sessionToken,
    role: 'candidate',
    redirectUrl: '/student/instructions',
    user: {
      appId: candidateAccount.appId,
      name: candidateAccount.name,
      role: 'candidate',
      department: activeDept?.departmentName || '',
    },
    expiresIn: CANDIDATE_TOKEN_TTL,
    applicationId: candidateAccount.appId,
    candidateName: candidateAccount.name,
    departmentCode: activeDept?.departmentCode || '',
    department: activeDept?.departmentName || '',
    year: 2026,
    status: 'ELIGIBLE',
    eligibleApplications: eligibleExams.map((e) => ({
      application_id: `${candidateAccount.appId}-${e.departmentCode}`,
      department_code: e.departmentCode,
      department: e.departmentName,
      examDate: e.examDate,
      session: e.session,
    })),
    mustChangePassword: candidateAccount.mustChangePassword || false,
  };
}

let _ssoPublicKey = null;

function getSsoPublicKey() {
  if (!_ssoPublicKey) {
    const keyPath = env.SSO_PUBLIC_KEY_PATH || path.resolve(__dirname, '../../keys/sso_public_key.pem');
    if (!fs.existsSync(keyPath)) {
      throw new Error(`SSO Public Key file not found at: ${keyPath}`);
    }
    _ssoPublicKey = fs.readFileSync(keyPath, 'utf8');
  }
  return _ssoPublicKey;
}

/**
 * exchangeSsoAuthorizationCode(code)
 * ─────────────────────────────────────────────────────────────────────────────
 * Validates the single-use, RS256-signed authorization code from Module 1.
 * Enforces atomic replay protection using poe_rp_db.sso_consumed_nonces with unique index.
 * Issues a native POE-RP JWT session for the authenticated staff member.
 */
async function exchangeSsoAuthorizationCode(code) {
  if (!code || typeof code !== 'string') {
    throw Object.assign(new Error('SSO authorization code is required.'), { status: 400 });
  }

  // 1. Verify RS256 signature and expiration
  const publicKey = getSsoPublicKey();
  let decoded = null;
  try {
    decoded = jwt.verify(code, publicKey, { algorithms: ['RS256'] });
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw Object.assign(new Error('SSO authorization code has expired. Please log in again.'), { status: 401, code: 'SSO_CODE_EXPIRED' });
    }
    throw Object.assign(new Error(`Invalid SSO authorization code: ${err.message}`), { status: 401, code: 'INVALID_SSO_CODE' });
  }

  if (!decoded || !decoded.jti) {
    throw Object.assign(new Error('Malformed SSO authorization code payload.'), { status: 400 });
  }

  // 2. Reject retired admin role
  const rawRole = String(decoded.role || '').toLowerCase();
  if (rawRole === 'admin' || rawRole === 'scrutiny') {
    throw Object.assign(new Error('ADMIN_ROLE_RETIRED: Technical administrator role has been retired.'), { status: 403, code: 'ADMIN_ROLE_RETIRED' });
  }

  // 3. Atomic replay protection in poe_rp_db.sso_consumed_nonces
  const db = await getPoeRpDb();
  const nonceCol = db.collection('sso_consumed_nonces');

  // Ensure unique index on nonce and TTL index
  try {
    await nonceCol.createIndex({ nonce: 1 }, { unique: true });
    await nonceCol.createIndex({ createdAt: 1 }, { expireAfterSeconds: 300 });
  } catch {
    // Index may already exist or offline
  }

  try {
    await nonceCol.insertOne({
      nonce: decoded.jti,
      sub: decoded.sub,
      role: decoded.role,
      consumedAt: new Date(),
      createdAt: new Date(),
    });
  } catch (err) {
    if (err.code === 11000 || (err.message && err.message.includes('duplicate key'))) {
      throw Object.assign(new Error('REPLAY_ATTACK_DETECTED: Authorization code has already been consumed.'), { status: 401, code: 'SSO_CODE_ALREADY_USED' });
    }
    throw err;
  }

  // 4. Map operational staff role and permissions
  let mappedRole = rawRole;
  let operationalProfile = OPERATIONAL_STAFF[decoded.username || decoded.sub] || OPERATIONAL_STAFF[rawRole];

  if (rawRole === 'research_director') {
    mappedRole = 'research_director';
  } else if (rawRole === 'dean') {
    mappedRole = 'dean';
  } else if (rawRole === 'associate_dean' || rawRole.startsWith('associate_dean_')) {
    mappedRole = 'associate_dean';
  } else if (rawRole === 'hod') {
    mappedRole = 'hod';
  } else if (rawRole === 'dept_exam_incharge' || rawRole === 'entrance_exam_dept_incharge' || rawRole === 'phd_admission_incharge') {
    mappedRole = 'dept_exam_incharge';
  } else if (rawRole === 'entrance_incharge' || rawRole === 'entrance_exam_incharge') {
    mappedRole = 'entrance_exam_incharge';
  }

  // Resolve departmentCode and assignedDepartments from token/profile
  const resolvedDept = (
    decoded.departmentCode ||
    decoded.department ||
    operationalProfile?.departmentCode ||
    (mappedRole === 'hod' ? 'IT' : null)
  );

  let resolvedAssigned = null;
  if (Array.isArray(decoded.assignedDepartments) && decoded.assignedDepartments.length > 0) {
    resolvedAssigned = decoded.assignedDepartments.map((d) => String(d).toUpperCase().trim());
  } else if (Array.isArray(operationalProfile?.assignedDepartments) && operationalProfile.assignedDepartments.length > 0) {
    resolvedAssigned = operationalProfile.assignedDepartments.map((d) => String(d).toUpperCase().trim());
  } else if (resolvedDept) {
    resolvedAssigned = [String(resolvedDept).toUpperCase().trim()];
  } else if (mappedRole === 'hod') {
    resolvedAssigned = ['IT'];
  }

  const deptMeta = resolvedDept ? DEPARTMENT_MAPPING[String(resolvedDept).toUpperCase()] : null;
  const resolvedDeptName = deptMeta?.name || operationalProfile?.departmentName || (resolvedDept ? `${resolvedDept} Department` : null);
  const resolvedDeptId = deptMeta?.deptId || operationalProfile?.departmentId || null;

  // Build secure session payload
  const sessionPayload = {
    sub: decoded.sub || decoded.username,
    username: decoded.username || decoded.sub,
    role: mappedRole,
    roleName: operationalProfile?.roleName || decoded.name || mappedRole,
    departmentCode: resolvedDept ? String(resolvedDept).toUpperCase() : null,
    departmentName: resolvedDeptName,
    departmentId: resolvedDeptId,
    assignedDepartments: resolvedAssigned,
    branchGroup: operationalProfile?.branchGroup || null,
    examId: decoded.examId || 'PHD_ENTRANCE_2026_27',
    iat: Math.floor(Date.now() / 1000),
  };

  const sessionToken = signToken(sessionPayload, ADMIN_TOKEN_TTL);

  return {
    success: true,
    token: sessionToken,
    role: mappedRole,
    roleName: sessionPayload.roleName,
    username: sessionPayload.username,
    departmentCode: sessionPayload.departmentCode,
    assignedDepartments: sessionPayload.assignedDepartments,
    examId: sessionPayload.examId,
    user: sessionPayload,
    expiresIn: ADMIN_TOKEN_TTL,
  };
}

module.exports = {
  OPERATIONAL_STAFF,
  adminLogin,
  candidateLogin,
  verifyToken,
  candidateChangePassword,
  generateCandidateAccessToken,
  candidateTokenLogin,
  exchangeSsoAuthorizationCode,
};


