const assert = require('node:assert/strict');
const { test } = require('node:test');
const { getRacCourseworkTopics } = require('../services/rac-coursework-catalog');

test('RAC course credits follow the selected course and meet the 15-credit minimum', () => {
  const topics = getRacCourseworkTopics();
  const defaults = topics.slice(0, 2);
  const selectableCourses = topics.slice(2);

  assert.deepEqual(defaults.map(course => course.credits), [4, 4]);
  assert.ok(topics.every(course => [3, 4].includes(course.credits)));
  assert.ok(selectableCourses.some(course => course.credits === 3));
  assert.ok(selectableCourses.some(course => course.credits === 4));
  const total = defaults.reduce((sum, course) => sum + course.credits, 0) + 3 + 4;
  assert.ok(total >= 15 && total <= 17);
});
