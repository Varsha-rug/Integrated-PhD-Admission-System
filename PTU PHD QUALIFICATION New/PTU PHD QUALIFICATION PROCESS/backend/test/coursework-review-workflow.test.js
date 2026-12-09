const test = require('node:test');
const assert = require('node:assert/strict');
const {
  getCourseworkReviewStage,
  getCourseworkReviewTransition
} = require('../services/coursework-review-workflow');

test('coursework approvals advance in supervisor, scrutinizer, and HOD order', () => {
  assert.equal(
    getCourseworkReviewTransition('supervisor', 'APPROVED').nextStatus,
    'PENDING_DEPARTMENT_SCRUTINY'
  );
  assert.equal(
    getCourseworkReviewTransition('department_scrutinizer', 'APPROVED').nextStatus,
    'PENDING_HOD_REVIEW'
  );
  assert.equal(
    getCourseworkReviewTransition('department_hod', 'APPROVED').nextStatus,
    'QUALIFIED'
  );
});

test('each reviewer stage can request revision and returns to the scholar', () => {
  for (const role of ['supervisor', 'department_scrutinizer', 'department_hod']) {
    assert.equal(
      getCourseworkReviewTransition(role, 'REVISION_REQUESTED').nextStatus,
      'REVISION_REQUESTED'
    );
  }
});

test('initial QEC accounts and invalid decisions cannot approve coursework results', () => {
  assert.equal(getCourseworkReviewStage('qec_scrutinizer'), null);
  assert.equal(getCourseworkReviewTransition('department_hod', 'APPROVE'), null);
  assert.equal(getCourseworkReviewTransition('unknown', 'APPROVED'), null);
});
