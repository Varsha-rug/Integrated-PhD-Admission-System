const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  getQualificationDashboardAccess
} = require('../services/qualification-dashboard-access');

test('Research Director access includes every department even if an account department is set', () => {
  assert.deepEqual(
    getQualificationDashboardAccess({
      username: 'research_director',
      role: 'research_director',
      department: 'IT'
    }),
    {}
  );
});

test('department stakeholders see only their own department', () => {
  assert.deepEqual(
    getQualificationDashboardAccess({
      username: 'qec_it',
      role: 'department_scrutinizer',
      department: 'IT'
    }),
    { department: 'IT' }
  );
});

test('scholars see only their own qualification record', () => {
  assert.deepEqual(
    getQualificationDashboardAccess({
      username: 'PHD20260038',
      role: 'scholar',
      department: 'IT'
    }),
    { scholarUsername: 'PHD20260038' }
  );
});

test('accounts without a department cannot access every department by default', () => {
  assert.equal(
    getQualificationDashboardAccess({ username: 'committee_member', role: 'committee' }),
    null
  );
  assert.equal(
    getQualificationDashboardAccess({ username: 'admin', role: 'admin' }),
    null
  );
});
