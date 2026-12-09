const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  getInternalExpertQualification
} = require('../services/internal-expert-qualification');

test('average of exactly 65 qualifies for interview', () => {
  assert.deepEqual(getInternalExpertQualification(64, 66), {
    average: 65,
    qualified: true,
    overallStatus: 'Eligible for Interview',
    interviewStatus: 'Completed'
  });
});

test('average below 65 requires the scholar to present again', () => {
  assert.deepEqual(getInternalExpertQualification(64, 65), {
    average: 64.5,
    qualified: false,
    overallStatus: 'Present Again',
    interviewStatus: 'Re-evaluation Required'
  });
});

test('qualification uses the precise average rather than its rounded display value', () => {
  const result = getInternalExpertQualification(64.999, 64.999);
  assert.equal(result.average, 65);
  assert.equal(result.qualified, false);
  assert.equal(result.overallStatus, 'Present Again');
});

test('rejects marks outside the supported range', () => {
  assert.throws(() => getInternalExpertQualification(-1, 80), RangeError);
  assert.throws(() => getInternalExpertQualification(80, 101), RangeError);
});
