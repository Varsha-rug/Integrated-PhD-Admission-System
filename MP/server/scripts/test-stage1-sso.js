'use strict';

process.env.USE_LOCAL_DB = 'true';

const { exchangeSsoAuthorizationCode } = require('../src/services/authService');
const { execSync } = require('child_process');
const assert = require('assert');

function getCodeFromPython(role, sub, name) {
  const code = execSync('python -c "import sys, json; sys.path.insert(0, \'D:/Varsha/Integrated_project/phd admission (4)/phd admission/backend\'); from app.utils.sso_crypto import create_sso_authorization_code; print(create_sso_authorization_code({\'sub\': \'' + sub + '\', \'username\': \'' + sub + '\', \'role\': \'' + role + '\', \'name\': \'' + name + '\'}))"', { encoding: 'utf8' }).trim();
  return code;
}

const ssoCode = getCodeFromPython('research_director', 'RD-001', 'Research Director');
console.log('Got SSO code from Python Module 1, length:', ssoCode.length);


async function testSSO() {
  console.log('\n--- TEST 1: Exchange genuine RS256 authorization code ---');
  const result = await exchangeSsoAuthorizationCode(ssoCode);
  assert.strictEqual(result.success, true, 'SSO exchange must succeed');
  assert.strictEqual(result.role, 'research_director', 'Role must match research_director');
  assert.ok(result.token, 'A valid JWT session token must be issued');
  console.log('✅ PASS: SSO Exchange succeeded! Role:', result.role, 'Username:', result.username);

  console.log('\n--- TEST 2: Replay attack (same code must fail) ---');
  let replayBlocked = false;
  try {
    await exchangeSsoAuthorizationCode(ssoCode);
  } catch (err) {
    if (err.message.includes('REPLAY_ATTACK_DETECTED') || err.code === 'SSO_CODE_ALREADY_USED') {
      replayBlocked = true;
      console.log('✅ PASS: Replay attack blocked:', err.message);
    } else {
      console.error('Unexpected error:', err);
    }
  }
  assert.strictEqual(replayBlocked, true, 'Replayed code must be rejected with replay error');

  console.log('\n--- TEST 3: Admin role rejection in SSO ---');
  const adminCode = getCodeFromPython('admin', 'admin', 'Technical Administrator');


  let adminBlocked = false;
  try {
    await exchangeSsoAuthorizationCode(adminCode);
  } catch (err) {
    if (err.message.includes('ADMIN_ROLE_RETIRED') || err.code === 'ADMIN_ROLE_RETIRED') {
      adminBlocked = true;
      console.log('✅ PASS: Admin role rejected:', err.message);
    }
  }
  assert.strictEqual(adminBlocked, true, 'Admin role must be strictly rejected');

  console.log('\n======================================================');
  console.log('✅ ALL STAGE 1 BACKEND SSO TESTS PASSED SUCCESSFULLY!');
  console.log('======================================================');
}

testSSO().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
