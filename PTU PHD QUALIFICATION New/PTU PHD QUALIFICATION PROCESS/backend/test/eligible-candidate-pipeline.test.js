const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  findEligibleCandidateByIdentity,
  getEligibleCandidatesByDepartment
} = require("../services/eligible-candidates");

const rows = [
  {
    source_collection: "consolidated_ce",
    source_id: "civil-1",
    department: "CE",
    document_json: JSON.stringify({
      name: "Aarav Kumar",
      applicantId: "PHD20260001"
    })
  },
  {
    source_collection: "consolidated_it",
    source_id: "it-1",
    department: "IT",
    document_json: JSON.stringify({
      name: "Meera Das",
      applicantId: "PHD20260002"
    })
  }
];

function getCandidates(database, department) {
  return new Promise((resolve, reject) => {
    getEligibleCandidatesByDepartment(database, department, (error, candidates) => {
      if (error) return reject(error);
      resolve(candidates);
    });
  });
}

test("complete eligible-candidate verification pipeline accepts a matching candidate", async () => {
  const database = {
    all(_sql, _params, callback) {
      callback(null, rows);
    }
  };

  const departmentCandidates = await getCandidates(database, "CIVIL");
  assert.equal(departmentCandidates.length, 1);
  assert.equal(departmentCandidates[0].registration_number, "PHD20260001");

  const match = findEligibleCandidateByIdentity(
    departmentCandidates,
    " aarav kumar ",
    "phd20260001"
  );
  assert.ok(match);
  assert.equal(match.full_name, "Aarav Kumar");
  assert.equal(match.is_eligible_candidate, true);
});

test("complete eligible-candidate verification pipeline rejects wrong department, name, or application ID", async () => {
  const database = {
    all(_sql, _params, callback) {
      callback(null, rows);
    }
  };

  const departmentCandidates = await getCandidates(database, "CE");
  assert.equal(
    findEligibleCandidateByIdentity(
      departmentCandidates,
      "Meera Das",
      "PHD20260002"
    ),
    undefined
  );
  assert.equal(
    findEligibleCandidateByIdentity(
      departmentCandidates,
      "Aarav Kumar",
      "PHD20269999"
    ),
    undefined
  );
  assert.equal(
    findEligibleCandidateByIdentity(
      departmentCandidates,
      "Different Name",
      "PHD20260001"
    ),
    undefined
  );
});

test("complete eligible-candidate verification pipeline reports database errors", async () => {
  const database = {
    all(_sql, _params, callback) {
      callback(new Error("Database unavailable"));
    }
  };

  await assert.rejects(getCandidates(database, "CIVIL"), /Database unavailable/);
});
