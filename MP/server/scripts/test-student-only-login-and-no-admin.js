'use strict';

process.env.USE_LOCAL_DB = 'true';

/**
 * test-student-only-login-and-no-admin.js
 * 
 * Verifies:
 * 1. Admin login attempt is strictly rejected (403 Forbidden with ADMIN_ROLE_RETIRED).
 * 2. Candidate login works with existing credentials (app_id).
 * 3. Candidate token cannot access administrative/operational endpoints (403 Forbidden).
 * 4. Authorized operational roles (Research Director, Associate Dean, HOD, Dept Incharge, Entrance Incharge)
 *    authenticate successfully via staffLogin and receive their correct roles.
 * 5. dept_id in memoryMongo and admission collections preserves string format ('26IT1001', '26ECE1001', etc.).
 */

const assert = require('assert');
const { staffLogin, candidateLogin } = require('../src/services/authService');
const { getAdmissionDb, getPoeRpDb } = require('../src/config/db');

async function testWorkflow() {
  console.log('--- TEST 1: Admin role is completely retired & rejected ---');
  let adminBlocked = false;
  try {
    await staffLogin('admin', 'admin123');
  } catch (err) {
    if ((err.status === 403 || err.statusCode === 403) && (err.message.includes('Admin role has been completely removed') || err.message.includes('ADMIN_ROLE_RETIRED'))) {
      adminBlocked = true;
      console.log('✅ PASS: staffLogin for "admin" was rejected with 403 Forbidden (' + err.message + ')');
    } else {
      console.error('Unexpected error:', err);
    }
  }
  assert.strictEqual(adminBlocked, true, 'Admin login must be rejected with 403 Forbidden');

  console.log('\n--- TEST 2: Candidate login with application ID ---');
  // Candidate in test database: PHD20260007 (Aarav Kumar, IT) or PHD20260001
  const candLoginResult = await candidateLogin('PHD20260007', 'password123');
  console.log('Candidate login result:', {
    role: candLoginResult.role,
    applicationId: candLoginResult.applicationId,
    department: candLoginResult.department,
    hasToken: Boolean(candLoginResult.token)
  });
  assert.ok(candLoginResult.token, 'Token must be issued for candidate');
  assert.strictEqual(candLoginResult.role, 'candidate', 'Candidate role must be "candidate"');
  console.log('✅ PASS: Candidate logged in successfully with valid token');

  console.log('\n--- TEST 3: Candidate token cannot access operational endpoints ---');
  const jwt = require('jsonwebtoken');
  const env = require('../src/config/env');
  const decodedCand = jwt.verify(candLoginResult.token, env.JWT_SECRET);
  assert.strictEqual(decodedCand.role, 'candidate', 'Candidate role in JWT must be "candidate"');
  // Test middleware directly
  const { requireResearchDirector, requireAssociateDean, requireOperationalOrAdmin } = require('../src/middleware/authMiddleware');
  
  let rejectedCount = 0;
  const mockReqCand = {
    headers: { authorization: `Bearer ${candLoginResult.token}` },
    auth: decodedCand,
  };
  const mockRes = {
    status: (code) => ({
      json: (data) => {
        if (code === 403) rejectedCount++;
        return data;
      }
    })
  };
  const mockNext = () => {};

  requireResearchDirector(mockReqCand, mockRes, mockNext);
  requireAssociateDean(mockReqCand, mockRes, mockNext);
  requireOperationalOrAdmin(mockReqCand, mockRes, mockNext);

  assert.strictEqual(rejectedCount, 3, 'Candidate token must be rejected with 403 from all 3 operational checks');
  console.log('✅ PASS: Candidate token strictly rejected from all operational role checks');

  console.log('\n--- TEST 4: Authorized staff roles authenticate through internal staffLogin ---');
  const staffTestCases = [
    { username: 'research_director', expectedRole: 'research_director' },
    { username: 'dean_computer', expectedRole: 'associate_dean' },
    { username: 'hod_it', expectedRole: 'hod' },
    { username: 'incharge_it', expectedRole: 'dept_exam_incharge' },
    { username: 'entrance_incharge', expectedRole: 'entrance_exam_incharge' }
  ];

  for (const tc of staffTestCases) {
    const res = await staffLogin(tc.username, 'Staff@PTU2026');
    assert.strictEqual(res.success, true, `${tc.username} login should succeed`);
    assert.strictEqual(res.role, tc.expectedRole, `Role for ${tc.username} must match ${tc.expectedRole}`);
    console.log(`✅ PASS: ${tc.username} authenticated as ${res.role}`);
  }

  console.log('\n--- TEST 5: Verify dept_id format in candidate records ---');
  const admDb = await getAdmissionDb();
  const itCandidates = await admDb.collection('eligible_candidates_it').find({}).toArray();
  assert.ok(itCandidates.length > 0, 'Should have IT eligible candidates');
  for (const cand of itCandidates) {
    assert.ok(cand.dept_id, `Candidate ${cand.app_id} must have dept_id`);
    assert.ok(typeof cand.dept_id === 'string', `Candidate ${cand.app_id} dept_id must be a string`);
    assert.ok(/^[0-9]{2}[A-Z]+[0-9]+$/.test(cand.dept_id), `Candidate ${cand.app_id} dept_id ${cand.dept_id} must match pattern 26IT1001`);
    console.log(`  Candidate ${cand.app_id} (${cand.name}): dept_id = "${cand.dept_id}"`);
  }
  console.log('✅ PASS: All IT candidates have proper alphanumeric roll format dept_id (e.g. "26IT1001")');

  console.log('\n🎉 ALL VERIFICATION TESTS PASSED SUCCESSFULLY!');
}

testWorkflow().catch(err => {
  console.error('Test failed:', err);
  process.exit(1);
});
