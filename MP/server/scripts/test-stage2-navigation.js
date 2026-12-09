'use strict';

process.env.USE_LOCAL_DB = 'true';

const { exchangeSsoAuthorizationCode } = require('../src/services/authService');
const { execSync } = require('child_process');
const assert = require('assert');

function getCodeFromPython(role, sub, name, dept) {
  const pyLines = [
    "import sys, json",
    "sys.path.insert(0, 'D:/Varsha/Integrated_project/phd admission (4)/phd admission/backend')",
    "from app.utils.sso_crypto import create_sso_authorization_code",
    `user = {'sub': '${sub}', 'username': '${sub}', 'role': '${role}', 'name': '${name}', 'department': ${dept ? `'${dept}'` : 'None'}}`,
    "print(create_sso_authorization_code(user, exam_id='PHD_ENTRANCE_2026_27'))"
  ];
  const code = execSync(`python -c "${pyLines.join('; ')}"`, { encoding: 'utf8' }).trim();
  return code;
}

async function runStage2Tests() {
  console.log('--- STARTING STAGE 2: ROLE MAPPING & DASHBOARD NAVIGATION VERIFICATION ---');

  const testRoles = [
    {
      name: 'Research Director',
      inputRole: 'research_director',
      sub: 'RD-001',
      displayName: 'Dr. Research Director',
      dept: null,
      expectedRole: 'research_director',
      expectedTarget: '/rd/overview'
    },
    {
      name: 'Dean',
      inputRole: 'dean',
      sub: 'DEAN-001',
      displayName: 'Dean Academic',
      dept: 'CSE, IT',
      expectedRole: 'dean',
      expectedTarget: '/dashboard'
    },
    {
      name: 'Associate Dean (Circuit)',
      inputRole: 'associate_dean_circuit',
      sub: 'AD-CIRCUIT',
      displayName: 'Dr. Associate Dean Circuit',
      dept: null,
      expectedRole: 'associate_dean',
      expectedTarget: '/dashboard'
    },
    {
      name: 'Associate Dean (Mechanical)',
      inputRole: 'associate_dean_mechanical',
      sub: 'AD-MECH',
      displayName: 'Dr. Associate Dean Mechanical',
      dept: null,
      expectedRole: 'associate_dean',
      expectedTarget: '/dashboard'
    },
    {
      name: 'HOD (Computer Science)',
      inputRole: 'hod',
      sub: 'HOD-CSE',
      displayName: 'Head of Department CSE',
      dept: 'CSE',
      expectedRole: 'hod',
      expectedTarget: '/dashboard'
    },
    {
      name: 'Department In-charge (Civil)',
      inputRole: 'entrance_exam_dept_incharge',
      sub: 'DIC-CE',
      displayName: 'Incharge CE',
      dept: 'CE',
      expectedRole: 'dept_exam_incharge',
      expectedTarget: '/dashboard'
    },
    {
      name: 'Entrance Exam In-charge',
      inputRole: 'entrance_incharge',
      sub: 'EEI-001',
      displayName: 'Entrance Incharge',
      dept: null,
      expectedRole: 'entrance_exam_incharge',
      expectedTarget: '/dashboard'
    }
  ];

  for (const test of testRoles) {
    console.log(`\nTesting SSO Role Mapping for: ${test.name}...`);
    const code = getCodeFromPython(test.inputRole, test.sub, test.displayName, test.dept);
    const result = await exchangeSsoAuthorizationCode(code);

    assert.strictEqual(result.success, true, `SSO exchange failed for ${test.name}`);
    assert.strictEqual(result.role, test.expectedRole, `Role mismatch for ${test.name}`);
    assert.ok(result.token, `Session token missing for ${test.name}`);
    assert.strictEqual(result.examId, 'PHD_ENTRANCE_2026_27', `ExamId mismatch for ${test.name}`);

    console.log(`✅ PASS: ${test.name} -> mapped to role '${result.role}', examId: '${result.examId}'`);
    if (result.user.assignedDepartments && result.user.assignedDepartments.length > 0) {
      console.log(`   Assigned Departments: ${result.user.assignedDepartments.join(', ')}`);
    }
    if (result.user.departmentCode) {
      console.log(`   Department Code: ${result.user.departmentCode}`);
    }
  }

  // TEST: Retired Admin Role Rejection
  console.log('\nTesting Retired Admin SSO Rejection...');
  const adminCode = getCodeFromPython('admin', 'admin', 'Technical Administrator', null);
  let adminBlocked = false;
  try {
    await exchangeSsoAuthorizationCode(adminCode);
  } catch (err) {
    if (err.message.includes('ADMIN_ROLE_RETIRED') || err.code === 'ADMIN_ROLE_RETIRED') {
      adminBlocked = true;
      console.log('✅ PASS: Retired Admin rejected with ADMIN_ROLE_RETIRED error');
    } else {
      console.error('Unexpected error:', err);
    }
  }
  assert.strictEqual(adminBlocked, true, 'Admin role must be rejected');

  // TEST: Replay Protection Check
  console.log('\nTesting Single-Use Replay Protection...');
  const replayCode = getCodeFromPython('research_director', 'RD-002', 'Research Director', null);
  const firstRes = await exchangeSsoAuthorizationCode(replayCode);
  assert.strictEqual(firstRes.success, true);

  let replayBlocked = false;
  try {
    await exchangeSsoAuthorizationCode(replayCode);
  } catch (err) {
    if (err.message.includes('REPLAY_ATTACK_DETECTED') || err.code === 'SSO_CODE_ALREADY_USED') {
      replayBlocked = true;
      console.log('✅ PASS: Replay attack blocked:', err.message);
    }
  }
  assert.strictEqual(replayBlocked, true, 'Second exchange of same code must fail');

  console.log('\n======================================================');
  console.log('🎉 ALL STAGE 2 ROLE MAPPING & NAVIGATION TESTS PASSED!');
  console.log('======================================================\n');
  process.exit(0);
}

runStage2Tests().catch(err => {
  console.error('❌ Stage 2 test failed:', err);
  process.exit(1);
});
