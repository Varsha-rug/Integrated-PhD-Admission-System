const assert = require("node:assert/strict");
const { test } = require("node:test");
const { getRacAssignmentRole } = require("../services/rac-assignments");
const { normalizeFacultyName } = require("../data/faculty-identifiers");

test("a faculty member selected as the external RAC member sees the assignment", () => {
  const row = {
    supervisor_username: "supervisor_cse",
    scholar_name: "Mohan",
    selected_parent_rac: "Dr. K. Sathiyamurthy",
    selected_other_rac: "Dr. S. Kanmani"
  };
  const kanmaniNames = new Set(
    ["Dr. S. Kanmani"].map(normalizeFacultyName)
  );

  assert.equal(getRacAssignmentRole(row, kanmaniNames), "External RAC Member");
});

test("a faculty member selected as the internal RAC member sees the assignment", () => {
  const row = {
    selected_parent_rac: "Dr. S. Kanmani",
    selected_other_rac: "Dr. K. Sathiyamurthy"
  };
  const normalizedNames = new Set([
    normalizeFacultyName("Dr. S. Kanmani")
  ]);

  assert.equal(
    getRacAssignmentRole(row, normalizedNames),
    "Internal RAC Member"
  );
});

test("unassigned faculty do not match an RAC submission", () => {
  const row = {
    selected_parent_rac: "Dr. K. Sathiyamurthy",
    selected_other_rac: "Dr. S. Kanmani"
  };
  assert.equal(
    getRacAssignmentRole(
      row,
      new Set([normalizeFacultyName("Dr. V. Geetha")])
    ),
    null
  );
});
