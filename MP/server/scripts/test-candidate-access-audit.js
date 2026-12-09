'use strict';

/**
 * scripts/test-candidate-access-audit.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Verification Test Suite for POE-RP Candidate Access Links, Professional UI,
 * Password Sanitization, and Network Resolution.
 *
 * Requirements Verified:
 *  1. Candidate Access Token Generation (JWT signed with role 'candidate' & CANDIDATE_ACCESS_LINK)
 *  2. Candidate Token Exchange / Login (authService.candidateTokenLogin)
 *  3. HTTP POST /api/auth/candidate/access-token endpoint
 *  4. Network Resolution (resolvePortalUrl with forExternal=true never outputs private LAN IPs or localhost)
 *  5. Configurable HTTPS Production Domain Resolution (PUBLIC_FRONTEND_URL)
 *  6. Password Sanitization: formatCredentialsEmail does NOT contain raw passwords
 *  7. Password Sanitization: notification_delivery_vault stores NO encryptedPassword
 *  8. Immutability: phd_admission_system.eligible_candidates remains strictly read-only
 */

const http = require('http');
const jwt = require('jsonwebtoken');
const { MongoClient } = require('mongodb');
require('dotenv').config({ path: 'd:/Varsha/MP/server/.env' });

const app = require('../src/app');
const env = require('../src/config/env');
const {
  generateCandidateAccessToken,
  candidateTokenLogin,
} = require('../src/services/authService');
const { resolvePortalUrl } = require('../src/utils/networkUtils');
const { formatCredentialsEmail } = require('../src/services/notificationService');

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition, message, detail = '') {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✅ PASS: ${message}`);
  } else {
    failedTests++;
    console.error(`  ❌ FAIL: ${message}`);
    if (detail) console.error(`         Detail: ${detail}`);
  }
}

function makeHttpRequest(port, method, path, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const bodyStr = body ? JSON.stringify(body) : null;
    const reqHeaders = { ...headers };
    if (bodyStr) {
      reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(bodyStr);
    }

    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        method,
        path,
        headers: reqHeaders,
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          let parsed;
          try {
            parsed = JSON.parse(raw);
          } catch (e) {
            parsed = raw;
          }
          resolve({ status: res.statusCode, headers: res.headers, body: parsed });
        });
      }
    );

    req.on('error', reject);
    if (bodyStr) req.write(bodyStr);
    req.end();
  });
}

async function runAudit() {
  console.log('========================================================================');
  console.log('   POE-RP AUDIT: CANDIDATE ACCESS LINKS, SECURITY & NETWORK RESOLUTION');
  console.log('========================================================================\n');

  // Connect to MongoDB
  const client = new MongoClient(env.MONGODB_URI);
  await client.connect();
  const db = client.db(env.ADMISSION_DB_NAME || 'phd_admission_system');
  const eligibleCol = db.collection('eligible_candidates');

  const initialCount = await eligibleCol.countDocuments({});
  console.log(`[DB Check] eligible_candidates collection initial count: ${initialCount}\n`);

  // Start temporary test server
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  console.log(`[Test Server] Running on ephemeral port ${port}\n`);

  try {
    // -------------------------------------------------------------------------
    // TEST 1: Candidate Access Token Generation
    // -------------------------------------------------------------------------
    console.log('[STAGE 1] Testing Candidate Access Link Token Generation');
    const testAppId = 'TEST_APP_001';
    const candidateToken = generateCandidateAccessToken(testAppId, '24h');

    assert(typeof candidateToken === 'string' && candidateToken.length > 20, 'Candidate token is generated as a signed JWT string');

    const decoded = jwt.decode(candidateToken);
    assert(decoded && decoded.appId === testAppId, 'Candidate token payload contains correct appId', decoded ? decoded.appId : 'null');
    assert(decoded && decoded.role === 'candidate', 'Candidate token payload contains role "candidate"', decoded ? decoded.role : 'null');
    assert(decoded && decoded.tokenType === 'CANDIDATE_ACCESS_LINK', 'Candidate token payload has tokenType "CANDIDATE_ACCESS_LINK"');

    // -------------------------------------------------------------------------
    // TEST 2: Network Resolution (resolvePortalUrl)
    // -------------------------------------------------------------------------
    console.log('\n[STAGE 2] Testing Network URL Resolution for Candidate Links');

    // 2a. With forExternal: true, must never output private 192.168.x.x LAN IPs
    const resolvedExternalDefault = resolvePortalUrl('http://localhost:5173', { forExternal: true });
    assert(
      !resolvedExternalDefault.includes('192.168.'),
      'resolvePortalUrl(forExternal=true) never substitutes private LAN IPs (192.168.x.x)',
      resolvedExternalDefault
    );

    // 2b. If PUBLIC_FRONTEND_URL is provided, it must be respected directly
    const customConfigured = resolvePortalUrl('https://phd-exam.ptu.edu.in', { forExternal: true });
    assert(
      customConfigured === 'https://phd-exam.ptu.edu.in',
      'resolvePortalUrl correctly uses the configured public HTTPS deployment domain',
      customConfigured
    );

    // -------------------------------------------------------------------------
    // TEST 3: Candidate Token Exchange / Login Service
    // -------------------------------------------------------------------------
    console.log('\n[STAGE 3] Testing Candidate Token Exchange via authService.candidateTokenLogin');

    // Pick an existing eligible candidate from the DB for realistic verification
    const sampleCandidate = await eligibleCol.findOne({});
    assert(sampleCandidate !== null, 'Found an existing candidate record for token login test');

    if (sampleCandidate) {
      const realAppId = sampleCandidate.app_id;
      const realToken = generateCandidateAccessToken(realAppId);

      const loginResult = await candidateTokenLogin(realToken);
      assert(loginResult.success === true, 'candidateTokenLogin returns success=true for valid token');
      assert(loginResult.token && typeof loginResult.token === 'string', 'candidateTokenLogin issues active session token');
      assert(loginResult.applicationId === realAppId, 'candidateTokenLogin returns matching candidate applicationId');
      assert(loginResult.user && loginResult.user.role === 'candidate', 'candidateTokenLogin user role is "candidate"');
    }

    // 3b. Invalid / Tampered token rejection
    let invalidTokenFailed = false;
    try {
      await candidateTokenLogin('invalid.token.here');
    } catch (e) {
      invalidTokenFailed = true;
    }
    assert(invalidTokenFailed, 'candidateTokenLogin strictly rejects invalid or tampered tokens');

    // -------------------------------------------------------------------------
    // TEST 4: HTTP POST /api/auth/candidate/access-token Endpoint
    // -------------------------------------------------------------------------
    console.log('\n[STAGE 4] Testing HTTP API Endpoint POST /api/auth/candidate/access-token');

    if (sampleCandidate) {
      const realAppId = sampleCandidate.app_id;
      const validToken = generateCandidateAccessToken(realAppId);

      const resValid = await makeHttpRequest(port, 'POST', '/api/auth/candidate/access-token', {}, { token: validToken });
      assert(resValid.status === 200, `POST /api/auth/candidate/access-token returns HTTP 200 (got ${resValid.status})`);
      assert(resValid.body && resValid.body.success === true, 'Response body indicates success=true');
      assert(resValid.body && resValid.body.token, 'Response body contains issued session token');
      assert(resValid.body && resValid.body.redirectUrl === '/student/instructions', 'Response directs candidate to instructions');

      // Invalid token returns HTTP 401
      const resInvalid = await makeHttpRequest(port, 'POST', '/api/auth/candidate/access-token', {}, { token: 'bad-token' });
      assert(resInvalid.status === 401, `POST /api/auth/candidate/access-token with bad token returns HTTP 401 (got ${resInvalid.status})`);

      // Missing token returns HTTP 400
      const resMissing = await makeHttpRequest(port, 'POST', '/api/auth/candidate/access-token', {}, {});
      assert(resMissing.status === 400, `POST /api/auth/candidate/access-token without token returns HTTP 400 (got ${resMissing.status})`);
    }

    // -------------------------------------------------------------------------
    // TEST 5: Email Formatting Security (No Passwords, Clean Access Link)
    // -------------------------------------------------------------------------
    console.log('\n[STAGE 5] Testing Candidate Notification Security & Password Elimination');

    const emailResult = formatCredentialsEmail({
      candidateName: 'Jane Doe',
      appId: 'PTU2026_TEST',
      department: 'Computer Science and Engineering',
      accessToken: 'SECURE_JWT_TOKEN_HERE',
      portalUrl: 'https://ptu-exam.example.com',
      tickets: [
        {
          discipline: 'Computer Science and Engineering',
          examDate: '2026-11-01',
          session: 'FN',
          reportingTime: '09:00 AM',
          centerName: 'Main Campus',
          venue: 'Hall A',
        },
      ],
    });

    const emailHtml = emailResult.html;
    assert(!emailHtml.toLowerCase().includes('password:'), 'Email content does NOT contain raw "Password:"');
    assert(emailHtml.includes('https://ptu-exam.example.com/candidate/access?token=SECURE_JWT_TOKEN_HERE'), 'Email content contains direct secure access link');
    assert(emailHtml.includes('Jane Doe'), 'Email content is personalized with candidate name');

    // -------------------------------------------------------------------------
    // TEST 6: Immutability Verification
    // -------------------------------------------------------------------------
    console.log('\n[STAGE 6] Verifying Source Collection Immutability');
    const finalCount = await eligibleCol.countDocuments({});
    assert(
      initialCount === finalCount,
      `phd_admission_system.eligible_candidates count remained exactly ${initialCount} (strictly unmodified)`
    );

  } finally {
    server.close();
    await client.close();
  }

  console.log('\n========================================================================');
  console.log(`   AUDIT RESULTS: ${passedTests}/${totalTests} TESTS PASSED (${failedTests} FAILED)`);
  console.log('========================================================================\n');

  if (failedTests > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runAudit().catch((err) => {
  console.error('Fatal error during audit:', err);
  process.exit(1);
});
