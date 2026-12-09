const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  isValidCourseworkCreditTotal
} = require('../services/coursework-credit-policy');

test('coursework totals from 15 through 17 credits are valid', () => {
  assert.equal(isValidCourseworkCreditTotal(15), true);
  assert.equal(isValidCourseworkCreditTotal(16), true);
  assert.equal(isValidCourseworkCreditTotal(17), true);
});

test('coursework totals below 15 or above 17 credits are invalid', () => {
  assert.equal(isValidCourseworkCreditTotal(14), false);
  assert.equal(isValidCourseworkCreditTotal(17.01), false);
});
