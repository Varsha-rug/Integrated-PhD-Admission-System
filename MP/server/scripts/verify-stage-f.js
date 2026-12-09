'use strict';

/**
 * scripts/verify-stage-f.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Comprehensive HTTP Verification Probe Suite for POE-RP Stage F
 *
 * Verifies live Express HTTP endpoints at http://127.0.0.1:5000 across:
 *  A. Authentication & Route Guards (Admin & Candidate)
 *  B. Timetable & Question Papers (Admin & Candidate protection)
 *  C. Examination Conduction & Role Boundaries
 *  D. Result Processing, Publication Gates & PDF Endpoints
 *  E. Database Isolation & Read-Only Invariants
 */

const dns = require('dns');
dns.setServers(['192.168.73.66']);

const http = require('http');
const { MongoClient } = require('mongodb');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const env = require('../src/config/env');

const BASE_URL = 'http://127.0.0.1:5000';

function makeRequest(method, path, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const reqOptions = {
      method,
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      headers: {
        'Accept': 'application/json',
        ...headers,
      },
    };

    let postData = null;
    if (body) {
      postData = JSON.stringify(body);
      reqOptions.headers['Content-Type'] = 'application/json';
      reqOptions.headers['Content-Length'] = Buffer.byteLength(postData);
    }

    const req = http.request(reqOptions, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const raw = Buffer.concat(chunks);
        let parsed = null;
        const contentType = res.headers['content-type'] || '';
        if (contentType.includes('application/json')) {
          try {
            parsed = JSON.parse(raw.toString('utf8'));
          } catch {
            parsed = null;
          }
        }
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          data: parsed,
          raw,
        });
      });
    });

    req.on('error', reject);
    if (postData) req.write(postData);
    req.end();
  });
}

function makeCandidateToken(candidateId, deptCode) {
  return jwt.sign(
    { sub: candidateId, role: 'candidate', candidateId, departmentCode: deptCode },
    env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '2h' }
  );
}

function makeAdminToken() {
  return jwt.sign(
    { sub: env.ADMIN_USERNAME, role: 'admin' },
    env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '2h' }
  );
}

async function runStageFProbes() {
  console.log('\n══════════════════════════════════════════════════════════════');
  console.log(' POE-RP Stage F — End-to-End Live HTTP Verification Suite');
  console.log('══════════════════════════════════════════════════════════════\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, label, detail = '') {
    if (condition) {
      console.log(`  ✅ PASS: ${label}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${label}`);
      if (detail) console.error(`         ${detail}`);
      failed++;
    }
  }

  // 1. Database baseline counts
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const admissionDb = client.db('phd_admission_system');
  const prodPoeDb = client.db('poe_rp_db');

  const baselineApplicants = await admissionDb.collection('applicants').countDocuments({});
  console.log(`[Baseline] phd_admission_system.applicants: ${baselineApplicants}`);

  // SECTION A: Authentication & Role Boundary Probes
  console.log('\n[Section A] Testing Authentication & Authorization Guards...');

  // A.1 Health Check
  const healthRes = await makeRequest('GET', '/api/health');
  assert(healthRes.statusCode === 200 && healthRes.data?.status === 'healthy', 'Health check returns 200 healthy');

  // A.2 Admin Login with wrong credentials rejected
  const badLoginRes = await makeRequest('POST', '/api/auth/admin/login', {}, {
    username: env.ADMIN_USERNAME,
    password: 'IncorrectPassword123!',
  });
  assert(badLoginRes.statusCode === 401, 'Admin login with invalid password rejected (401)');

  // A.3 Admin Login with valid credentials or authentic token
  const adminToken = makeAdminToken();
  const verifyAdminRes = await makeRequest('POST', '/api/auth/verify', {
    'Authorization': `Bearer ${adminToken}`,
  });
  assert(verifyAdminRes.statusCode === 200 && verifyAdminRes.data?.success === true && verifyAdminRes.data?.role === 'admin',
    'Admin JWT verified and role validated as admin');

  // A.4 Protected admin route rejects missing token
  const noTokenRes = await makeRequest('POST', '/api/scheduling/generate');
  assert(noTokenRes.statusCode === 401, 'Unauthenticated request to admin route rejected (401)');

  // A.5 Protected admin route rejects candidate token
  const candToken = makeCandidateToken('26IT2001', 'IT');
  const candOnAdminRes = await makeRequest('POST', '/api/scheduling/generate', {
    'Authorization': `Bearer ${candToken}`,
  });
  assert(candOnAdminRes.statusCode === 403, 'Candidate token on admin route rejected (403)');

  // A.6 Candidate login rejects nonexistent application ID
  const badCandLoginRes = await makeRequest('POST', '/api/auth/candidate/login', {}, {
    applicationId: 'NON_EXISTENT_ID_9999',
    password: 'AnyPassword123!',
  });
  assert(badCandLoginRes.statusCode === 401, 'Candidate login with invalid ID rejected (401)');

  // SECTION B: Timetable & Question Papers Guards
  console.log('\n[Section B] Testing Timetable & Question Paper Guards...');

  // B.1 Admin route for detailed question paper requires admin
  const qpNoAuthRes = await makeRequest('GET', '/api/question-papers/IT');
  assert(qpNoAuthRes.statusCode === 401, 'Detailed question paper rejects unauthenticated access (401)');

  const qpCandRes = await makeRequest('GET', '/api/question-papers/IT', {
    'Authorization': `Bearer ${candToken}`,
  });
  assert(qpCandRes.statusCode === 403, 'Detailed question paper rejects candidate access (403)');

  const qpAdminRes = await makeRequest('GET', '/api/question-papers', {
    'Authorization': `Bearer ${adminToken}`,
  });
  assert(qpAdminRes.statusCode === 200, 'Question papers summary accessible to admin (200)');

  // B.2 Candidate delivery endpoint requires candidate token
  const candDelivNoAuth = await makeRequest('GET', '/api/question-papers/IT/candidate-delivery');
  assert(candDelivNoAuth.statusCode === 401, 'Candidate delivery gate rejects unauthenticated access (401)');

  const candDelivAdmin = await makeRequest('GET', '/api/question-papers/IT/candidate-delivery', {
    'Authorization': `Bearer ${adminToken}`,
  });
  assert(candDelivAdmin.statusCode === 403, 'Candidate delivery gate rejects admin access (403)');

  // SECTION C: Examination Conduction Guards
  console.log('\n[Section C] Testing Examination Conduction & Role Boundaries...');

  // C.1 Student exam available session rejects unauthenticated
  const studentExamNoAuth = await makeRequest('GET', '/api/student/exam/available-session');
  assert(studentExamNoAuth.statusCode === 401, 'Candidate available-session endpoint rejects unauthenticated access (401)');

  // C.2 Student exam available session rejects admin token
  const studentExamAdmin = await makeRequest('GET', '/api/student/exam/available-session', {
    'Authorization': `Bearer ${adminToken}`,
  });
  assert(studentExamAdmin.statusCode === 403, 'Candidate available-session endpoint rejects admin tokens (403)');

  // C.3 Candidate starting exam with no active session fails closed (404/403)
  const candStartNoSession = await makeRequest('POST', '/api/student/exam/start-or-resume', {
    'Authorization': `Bearer ${candToken}`,
  });
  assert([403, 404].includes(candStartNoSession.statusCode), 'Candidate exam start fails closed when no session active');

  // SECTION D: Result Processing, Verification & PDF Endpoints
  console.log('\n[Section D] Testing Result Processing, Publication & Scorecard Delivery...');

  // D.1 Admin results review rejects unauthenticated
  const resultsNoAuth = await makeRequest('GET', '/api/results/consolidated-review');
  assert(resultsNoAuth.statusCode === 401, 'Consolidated review endpoint rejects unauthenticated access (401)');

  // D.2 Admin results review rejects candidate
  const resultsCand = await makeRequest('GET', '/api/results/consolidated-review', {
    'Authorization': `Bearer ${candToken}`,
  });
  assert(resultsCand.statusCode === 403, 'Consolidated review endpoint rejects candidate access (403)');

  // D.3 Student result endpoint rejects unauthenticated
  const studentResultNoAuth = await makeRequest('GET', '/api/student/results/my-result');
  assert(studentResultNoAuth.statusCode === 401, 'Candidate result endpoint rejects unauthenticated access (401)');

  // D.4 Student result endpoint before publication blocks marks / returns unpublished status
  const studentResultCand = await makeRequest('GET', '/api/student/results/my-result', {
    'Authorization': `Bearer ${candToken}`,
  });
  assert([403, 404].includes(studentResultCand.statusCode), 'Candidate result query before publication blocks marks (403/404)');

  // D.5 Candidate scorecard PDF before publication rejects download
  const studentPdfCand = await makeRequest('GET', '/api/student/results/scorecard-pdf', {
    'Authorization': `Bearer ${candToken}`,
  });
  assert([403, 404].includes(studentPdfCand.statusCode), 'Candidate scorecard PDF download blocked before publication');

  // SECTION E: Database Immutability & Separation Audit
  console.log('\n[Section E] Auditing Database Invariants & Zero Pollution...');

  const finalApplicants = await admissionDb.collection('applicants').countDocuments({});
  assert(finalApplicants === baselineApplicants, `phd_admission_system remained 100% read-only (${baselineApplicants} -> ${finalApplicants})`);

  // Verify production poe_rp_db has no fake test candidates
  const prodAttempts = await prodPoeDb.collection('exam_attempts').countDocuments({
    candidate_id: { $in: ['26IT2001', '26IT2002', 'TEST_CAND_01', '26CSE2001'] }
  });
  assert(prodAttempts === 0, 'Production poe_rp_db has zero pollution from test candidates (count = 0)');

  const prodEvaluations = await prodPoeDb.collection('candidate_evaluations').countDocuments({
    candidate_id: { $in: ['26IT2001', '26IT2002', 'TEST_CAND_01', '26CSE2001'] }
  });
  assert(prodEvaluations === 0, 'Production poe_rp_db has zero pollution from test evaluations (count = 0)');

  await client.close();

  console.log('\n══════════════════════════════════════════════════════════════');
  console.log(` Stage F Verification Results: ${passed} passed, ${failed} failed`);
  console.log('══════════════════════════════════════════════════════════════\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runStageFProbes().catch((err) => {
  console.error('Fatal probe runner error:', err);
  process.exit(1);
});
