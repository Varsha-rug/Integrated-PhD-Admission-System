'use strict';
/**
 * scripts/test-auth.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Stage A/B verification: Tests the authentication module and the newly-secured
 * admin write endpoints without connecting to the live server.
 *
 * Tests performed (all read-only or in-memory):
 *  1. env.js loads JWT_SECRET, ADMIN_USERNAME, ADMIN_PASSWORD_HASH correctly
 *  2. adminLogin() rejects wrong password
 *  3. adminLogin() succeeds with correct credentials
 *  4. verifyToken() validates the returned JWT and extracts correct role/sub
 *  5. verifyToken() rejects a tampered token
 *  6. verifyToken() rejects an expired token
 *  7. requireAdmin middleware rejects missing Authorization header → 401
 *  8. requireAdmin middleware rejects wrong role ('candidate') → 403
 *  9. requireAdmin middleware accepts valid admin JWT → calls next()
 * 10. requireCandidate middleware rejects admin JWT → 403
 * 11. candidateLogin() rejects non-existent application_id (live DB, read-only)
 *
 * DNS override MUST be set first (before any mongodb require).
 * No writes to any database.
 */

// ── DNS override — must be first ──────────────────────────────────────────────
const dns = require('dns');
dns.setServers(['192.168.73.66']);

// ── Helpers ───────────────────────────────────────────────────────────────────
let passed = 0;
let failed = 0;

function pass(label) {
  console.log(`  ✅ PASS: ${label}`);
  passed++;
}

function fail(label, detail) {
  console.error(`  ❌ FAIL: ${label}`);
  if (detail) console.error(`         ${detail}`);
  failed++;
}

function assert(condition, label, detail) {
  if (condition) pass(label);
  else fail(label, detail || '');
}

// ── Import modules (after DNS override) ───────────────────────────────────────
const { adminLogin, candidateLogin, verifyToken } = require('../src/services/authService');
const { requireAdmin, requireCandidate } = require('../src/middleware/authMiddleware');
const env = require('../src/config/env');

// ── Test runner ───────────────────────────────────────────────────────────────
async function runTests() {
  console.log('\n══════════════════════════════════════════════════════════');
  console.log('  POE-RP Stage A/B — Authentication Module Tests');
  console.log('══════════════════════════════════════════════════════════\n');

  // Test 1: env vars loaded
  console.log('[ 1 ] env.js loads authentication variables');
  assert(typeof env.JWT_SECRET === 'string' && env.JWT_SECRET.length >= 32,
    'JWT_SECRET present and ≥ 32 chars');
  assert(typeof env.ADMIN_USERNAME === 'string' && env.ADMIN_USERNAME.length > 0,
    'ADMIN_USERNAME present');
  assert(typeof env.ADMIN_PASSWORD_HASH === 'string' && env.ADMIN_PASSWORD_HASH.startsWith('$2'),
    'ADMIN_PASSWORD_HASH is bcrypt format');

  // Test 2: adminLogin rejects wrong password
  console.log('\n[ 2 ] adminLogin() rejects wrong password');
  try {
    await adminLogin('admin', 'WrongPassword!');
    fail('Should have thrown on wrong password');
  } catch (err) {
    assert(err.status === 401, 'Returns 401 on wrong password', `got status ${err.status}`);
  }

  // Test 3: adminLogin succeeds with correct credentials
  console.log('\n[ 3 ] adminLogin() succeeds with correct credentials');
  let adminToken = null;
  try {
    const result = await adminLogin('admin', 'Admin@123');
    assert(typeof result.token === 'string' && result.token.length > 20,
      'Returns a JWT token string');
    assert(result.role === 'admin', 'Role is admin');
    adminToken = result.token;
  } catch (err) {
    fail('adminLogin threw unexpectedly', err.message);
  }

  // Test 4: verifyToken decodes admin token correctly
  console.log('\n[ 4 ] verifyToken() validates admin JWT');
  if (adminToken) {
    try {
      const payload = verifyToken(adminToken);
      assert(payload.role === 'admin', 'Decoded role = admin');
      assert(payload.sub === 'admin', 'Decoded sub = admin');
    } catch (err) {
      fail('verifyToken threw unexpectedly', err.message);
    }
  } else {
    fail('No admin token to verify (Test 3 failed)');
  }

  // Test 5: verifyToken rejects tampered token
  console.log('\n[ 5 ] verifyToken() rejects tampered token');
  if (adminToken) {
    try {
      const parts = adminToken.split('.');
      parts[1] = Buffer.from(JSON.stringify({ role: 'admin', sub: 'hacker' })).toString('base64url');
      verifyToken(parts.join('.'));
      fail('Should have rejected tampered token');
    } catch {
      pass('Tampered token correctly rejected');
    }
  } else {
    fail('No admin token to tamper (Test 3 failed)');
  }

  // Test 6: verifyToken rejects expired token
  console.log('\n[ 6 ] verifyToken() rejects expired token');
  try {
    const jwt = require('jsonwebtoken');
    const expiredToken = jwt.sign(
      { sub: 'admin', role: 'admin', iat: Math.floor(Date.now() / 1000) - 7200 },
      env.JWT_SECRET,
      { algorithm: 'HS256', expiresIn: '1s' }
    );
    // Wait a tick so it's definitely expired
    await new Promise(r => setTimeout(r, 1100));
    try {
      verifyToken(expiredToken);
      fail('Should have rejected expired token');
    } catch {
      pass('Expired token correctly rejected');
    }
  } catch (err) {
    fail('Could not create expired token for test', err.message);
  }

  // Test 7: requireAdmin rejects missing token → 401
  console.log('\n[ 7 ] requireAdmin middleware — rejects missing Authorization header → 401');
  {
    const mockReq = { headers: {} };
    let statusCode = null;
    let body = null;
    const mockRes = {
      status(code) { statusCode = code; return this; },
      json(b) { body = b; return this; },
    };
    requireAdmin(mockReq, mockRes, () => {});
    assert(statusCode === 401, `Returns 401 (got ${statusCode})`);
    assert(body && body.code === 'AUTHENTICATION_REQUIRED', 'Error code is AUTHENTICATION_REQUIRED');
  }

  // Test 8: requireAdmin rejects candidate-role JWT → 403
  console.log('\n[ 8 ] requireAdmin middleware — rejects candidate-role JWT → 403');
  {
    const jwt = require('jsonwebtoken');
    const candidateToken = jwt.sign(
      { sub: '26IT2001', role: 'candidate', departmentCode: 'IT' },
      env.JWT_SECRET,
      { algorithm: 'HS256', expiresIn: '4h' }
    );
    const mockReq = { headers: { authorization: `Bearer ${candidateToken}` } };
    let statusCode = null;
    let body = null;
    const mockRes = {
      status(code) { statusCode = code; return this; },
      json(b) { body = b; return this; },
    };
    requireAdmin(mockReq, mockRes, () => {});
    assert(statusCode === 403, `Returns 403 (got ${statusCode})`);
    assert(body && body.code === 'FORBIDDEN', 'Error code is FORBIDDEN');
  }

  // Test 9: requireAdmin accepts valid admin JWT → calls next()
  console.log('\n[ 9 ] requireAdmin middleware — accepts valid admin JWT → next() called');
  if (adminToken) {
    const mockReq = { headers: { authorization: `Bearer ${adminToken}` }, auth: null };
    let nextCalled = false;
    const mockRes = {
      status() { return this; },
      json() { return this; },
    };
    requireAdmin(mockReq, mockRes, () => { nextCalled = true; });
    assert(nextCalled, 'next() was called for valid admin token');
    assert(mockReq.auth && mockReq.auth.role === 'admin', 'req.auth.role = admin');
  } else {
    fail('No admin token for Test 9 (Test 3 failed)');
  }

  // Test 10: requireCandidate rejects admin-role JWT → 403
  console.log('\n[10] requireCandidate middleware — rejects admin-role JWT → 403');
  if (adminToken) {
    const mockReq = { headers: { authorization: `Bearer ${adminToken}` } };
    let statusCode = null;
    const mockRes = {
      status(code) { statusCode = code; return this; },
      json() { return this; },
    };
    requireCandidate(mockReq, mockRes, () => {});
    assert(statusCode === 403, `Returns 403 (got ${statusCode})`);
  } else {
    fail('No admin token for Test 10 (Test 3 failed)');
  }

  // Test 11: candidateLogin() rejects non-existent application_id (live DB, read-only)
  console.log('\n[11] candidateLogin() — rejects nonexistent application_id (live DB read-only)');
  try {
    await candidateLogin('INVALID-APP-0000', 'SomePassword');
    fail('Should have thrown on invalid application_id');
  } catch (err) {
    assert(err.status === 401, `Returns 401 for invalid app ID (got ${err.status})`,
      err.message);
  }

  // ── Summary ──────────────────────────────────────────────────────────────────
  console.log('\n══════════════════════════════════════════════════════════');
  console.log(`  Results: ${passed} passed, ${failed} failed`);
  console.log('══════════════════════════════════════════════════════════\n');

  if (failed > 0) {
    process.exitCode = 1;
  }

  // Disconnect MongoDB
  try {
    const db = require('../src/config/db');
    await db.disconnect();
  } catch { /* ignore */ }
}

runTests().catch((err) => {
  console.error('[test-auth] Fatal error:', err.message);
  process.exit(1);
});
