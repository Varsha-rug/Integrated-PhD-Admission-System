'use strict';

/**
 * scripts/test-auth-dispatch.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Verification Test Suite for POE-RP Email Notification Authentication Flow
 *
 * Verifies:
 *  1. POST /api/hall-tickets/dispatch-notifications without token returns HTTP 401
 *     with "A valid authentication token is required."
 *  2. POST /api/hall-tickets/dispatch-notifications with expired/tampered token returns HTTP 401
 *  3. POST /api/hall-tickets/dispatch-notifications with candidate token returns HTTP 403
 *  4. POST /api/auth/admin/login with admin / Admin@123 generates valid admin JWT
 *  5. POST /api/hall-tickets/dispatch-notifications with valid admin token is authorized
 *     and passes the requireAdmin authentication gate
 *  6. Source collection immutability: phd_admission_system.eligible_candidates remains strictly read-only
 *  7. Preserves 52 candidate records without unauthorized dispatch
 */

const { MongoClient } = require('mongodb');
const http = require('http');
const jwt = require('jsonwebtoken');
require('dotenv').config({ path: 'd:/Varsha/MP/server/.env' });

const app = require('../src/app');
const { adminLogin } = require('../src/services/authService');
const env = require('../src/config/env');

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
    const options = {
      hostname: '127.0.0.1',
      port,
      path,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          const parsed = data ? JSON.parse(data) : {};
          resolve({ status: res.statusCode, headers: res.headers, body: parsed });
        } catch {
          resolve({ status: res.statusCode, headers: res.headers, raw: data });
        }
      });
    });

    req.on('error', reject);
    if (body) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

async function runTestSuite() {
  console.log('\n════════════════════════════════════════════════════════════════════');
  console.log(' AUTHENTICATION & NOTIFICATION DISPATCH VERIFICATION SUITE');
  console.log('════════════════════════════════════════════════════════════════════\n');

  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const admissionDb = client.db('phd_admission_system');
  const poeDb = client.db('poe_rp_db');

  const baselineSourceCount = await admissionDb.collection('eligible_candidates').countDocuments();
  console.log(`[Baseline] phd_admission_system.eligible_candidates: ${baselineSourceCount} records\n`);

  // Start Express server on ephemeral port
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  console.log(`[Test Server] Ephemeral server running on port ${port}\n`);

  try {
    // -------------------------------------------------------------------------
    // TEST 1: Unauthenticated request to dispatch-notifications
    // -------------------------------------------------------------------------
    console.log('── TEST 1: Unauthenticated Notification Request ──────────────────────');
    const resNoAuth = await makeHttpRequest(port, 'POST', '/api/hall-tickets/dispatch-notifications', {}, {
      channel: 'EMAIL',
      revision: 1,
    });
    assert(resNoAuth.status === 401, `Unauthenticated request receives 401 (got ${resNoAuth.status})`);
    assert(
      resNoAuth.body.error === 'A valid authentication token is required.',
      `Error message matches 'A valid authentication token is required.' (got "${resNoAuth.body.error}")`
    );
    assert(
      resNoAuth.body.code === 'AUTHENTICATION_REQUIRED',
      `Error code is AUTHENTICATION_REQUIRED (got "${resNoAuth.body.code}")`
    );

    // -------------------------------------------------------------------------
    // TEST 2: Invalid & Expired Token Rejection
    // -------------------------------------------------------------------------
    console.log('\n── TEST 2: Invalid & Expired Bearer Token Rejection ─────────────────');
    const resBadToken = await makeHttpRequest(
      port,
      'POST',
      '/api/hall-tickets/dispatch-notifications',
      { Authorization: 'Bearer this.is.an.invalid.token' },
      { channel: 'EMAIL', revision: 1 }
    );
    assert(resBadToken.status === 401, `Invalid token receives 401 (got ${resBadToken.status})`);
    assert(
      resBadToken.body.error === 'A valid authentication token is required.',
      'Invalid token rejected with AUTHENTICATION_REQUIRED error'
    );

    // Generate expired token
    const expiredToken = jwt.sign(
      { sub: 'admin', role: 'admin', iat: Math.floor(Date.now() / 1000) - 3600 },
      env.JWT_SECRET,
      { algorithm: 'HS256', expiresIn: '1s' }
    );
    await new Promise((r) => setTimeout(r, 1100));

    const resExpired = await makeHttpRequest(
      port,
      'POST',
      '/api/hall-tickets/dispatch-notifications',
      { Authorization: `Bearer ${expiredToken}` },
      { channel: 'EMAIL', revision: 1 }
    );
    assert(resExpired.status === 401, `Expired token receives 401 (got ${resExpired.status})`);

    // -------------------------------------------------------------------------
    // TEST 3: Non-Admin Role Authorization Check
    // -------------------------------------------------------------------------
    console.log('\n── TEST 3: Non-Admin Role Authorization Check ────────────────────────');
    const candidateToken = jwt.sign(
      { sub: 'candidate-1', role: 'candidate' },
      env.JWT_SECRET,
      { algorithm: 'HS256', expiresIn: '1h' }
    );
    const resCandidate = await makeHttpRequest(
      port,
      'POST',
      '/api/hall-tickets/dispatch-notifications',
      { Authorization: `Bearer ${candidateToken}` },
      { channel: 'EMAIL', revision: 1 }
    );
    assert(resCandidate.status === 403, `Candidate role receives 403 Forbidden (got ${resCandidate.status})`);
    assert(
      resCandidate.body.error === 'Administrator access required.',
      `Error specifies 'Administrator access required.' (got "${resCandidate.body.error}")`
    );

    // -------------------------------------------------------------------------
    // TEST 4: Official Admin Login Flow
    // -------------------------------------------------------------------------
    console.log('\n── TEST 4: Official Admin Login Authentication Flow ──────────────────');
    const resLogin = await makeHttpRequest(port, 'POST', '/api/auth/admin/login', {}, {
      username: 'admin',
      password: 'Admin@123',
    });
    assert(resLogin.status === 200, `Admin login succeeds with 200 OK (got ${resLogin.status})`);
    assert(resLogin.body.success === true, 'Admin login response success is true');
    assert(typeof resLogin.body.token === 'string' && resLogin.body.token.length > 30, 'Admin login returns signed JWT');
    const adminToken = resLogin.body.token;

    // -------------------------------------------------------------------------
    // TEST 5: Authenticated Admin Notification Request Passes Auth Gate
    // -------------------------------------------------------------------------
    console.log('\n── TEST 5: Authenticated Admin Passes Auth Middleware Gate ───────────');
    // Call dispatch-notifications with invalid channel just to verify auth passes
    // (should return 400 INVALID_CHANNEL, NOT 401 or 403!)
    const resAuthCheck = await makeHttpRequest(
      port,
      'POST',
      '/api/hall-tickets/dispatch-notifications',
      { Authorization: `Bearer ${adminToken}` },
      { channel: 'INVALID_CHANNEL' }
    );
    assert(
      resAuthCheck.status === 400,
      `Authenticated admin passes auth check; returns 400 for bad channel rather than 401/403 (got ${resAuthCheck.status})`
    );
    assert(
      resAuthCheck.body.error === 'INVALID_CHANNEL',
      `Endpoint error is business logic error, not auth error (got "${resAuthCheck.body.error}")`
    );

    // -------------------------------------------------------------------------
    // TEST 6: Candidate Records and DB Read-Only Integrity
    // -------------------------------------------------------------------------
    console.log('\n── TEST 6: Candidate Accounts & Read-Only Source Collection ──────────');
    const candidateAccounts = await poeDb.collection('candidate_accounts').countDocuments();
    assert(candidateAccounts === 52, `Candidate accounts preserved exactly at 52 (got ${candidateAccounts})`);

    const finalSourceCount = await admissionDb.collection('eligible_candidates').countDocuments();
    assert(
      finalSourceCount === baselineSourceCount,
      `Source collection phd_admission_system.eligible_candidates remains strictly read-only: ${baselineSourceCount} === ${finalSourceCount}`
    );

  } catch (err) {
    console.error('Unexpected error in test suite:', err);
    failedTests++;
  } finally {
    server.close();
    await client.close();
  }

  console.log('\n════════════════════════════════════════════════════════════════════');
  console.log(` TEST RESULTS: ${passedTests}/${totalTests} PASSED (${failedTests} FAILED)`);
  console.log('════════════════════════════════════════════════════════════════════\n');

  if (failedTests > 0) {
    process.exit(1);
  }
}

runTestSuite();
