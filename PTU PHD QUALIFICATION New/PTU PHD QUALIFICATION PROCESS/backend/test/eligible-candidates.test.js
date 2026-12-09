const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  dedupeEligibleCandidates,
  findEligibleCandidateByIdentity,
  getEligibleCandidatesByDepartment,
  mapCachedEligibleCandidate,
  normalizeEligibleCandidateDepartment
} = require("../services/eligible-candidates");

test("candidate deduplication keeps one FECI record per application and department", () => {
  assert.deepEqual(
    dedupeEligibleCandidates([
      { registration_number: "APP-1", department: "IT", full_name: "First" },
      { registration_number: " app-1 ", department: "it", full_name: "Duplicate" },
      { registration_number: "APP-1", department: "CSE", full_name: "Other department" }
    ]),
    [
      { registration_number: "APP-1", department: "IT", full_name: "First" },
      { registration_number: "APP-1", department: "CSE", full_name: "Other department" }
    ]
  );
});

test("candidate departments match their supervisor department aliases", () => {
  assert.equal(normalizeEligibleCandidateDepartment("CE"), "CIVIL");
  assert.equal(normalizeEligibleCandidateDepartment("CIVIL"), "CIVIL");
  assert.equal(normalizeEligibleCandidateDepartment("CHE"), "CHEMICAL");
  assert.equal(normalizeEligibleCandidateDepartment("ME"), "MECHANICAL");
  assert.equal(normalizeEligibleCandidateDepartment("EI"), "EIE");
  assert.equal(normalizeEligibleCandidateDepartment(" cse "), "CSE");
});

test("candidate API shape contains identity, department, and RAC status flags", () => {
  const candidate = mapCachedEligibleCandidate({
    source_collection: "consolidated_ce",
    source_id: "source-1",
    department: "CE",
    document_json: JSON.stringify({
      name: "Example Candidate",
      applicantId: 12345,
      phone_no: "private",
      mail_id: "private@example.test"
    })
  });

  assert.deepEqual(candidate, {
    full_name: "Example Candidate",
    registration_number: "12345",
    department: "CIVIL",
    is_eligible_candidate: true,
    is_hod_qualified: false
  });
});

test("candidate verification matches department candidate name and application ID", () => {
  const candidate = mapCachedEligibleCandidate({
    source_collection: "consolidated_it",
    source_id: "source-1",
    department: "IT",
    document_json: JSON.stringify({
      name: "Example Candidate",
      applicantId: "IT-123"
    })
  });

  assert.equal(
    findEligibleCandidateByIdentity(
      [candidate],
      " example candidate ",
      "it-123"
    ),
    candidate
  );
  assert.equal(
    findEligibleCandidateByIdentity(
      [candidate],
      "Different Name",
      "IT-123"
    ),
    undefined
  );
});

test("candidate lookup returns only candidates in the supervisor's department", async () => {
  const rows = [
    {
      source_collection: "consolidated_ce",
      source_id: "civil-1",
      department: "CE",
      document_json: JSON.stringify({
        name: "Civil Candidate",
        applicantId: "CE-1"
      })
    },
    {
      source_collection: "consolidated_it",
      source_id: "it-1",
      department: "IT",
      document_json: JSON.stringify({ name: "IT Candidate", applicantId: "IT-1" })
    },
    {
      source_collection: "consolidated_collection",
      source_id: "unscoped-1",
      department: "CIVIL",
      document_json: JSON.stringify({
        name: "Unscoped Candidate",
        applicantId: "UNSCOPED-1"
      })
    },
    {
      source_collection: "eligible_candidates_ce",
      source_id: "old-1",
      department: "CE",
      document_json: JSON.stringify({
        name: "Old Source Candidate",
        app_id: "OLD-1"
      })
    }
  ];
  const database = {
    all(sql, params, callback) {
      callback(null, rows);
    }
  };

  const candidates = await new Promise((resolve, reject) => {
    getEligibleCandidatesByDepartment(database, "CIVIL", (error, result) => {
      if (error) return reject(error);
      resolve(result);
    });
  });

  assert.deepEqual(candidates.map((candidate) => candidate.full_name), [
    "Civil Candidate"
  ]);
});

test("candidate lookup keeps HOD-qualified applicants visible and marks them blocked", async () => {
  const rows = [
    {
      source_collection: "consolidated_it",
      source_id: "it-1",
      department: "IT",
      document_json: JSON.stringify({ name: "Qualified Candidate", applicantId: "IT-1" })
    },
    {
      source_collection: "consolidated_it",
      source_id: "it-2",
      department: "IT",
      document_json: JSON.stringify({ name: "Pending Candidate", applicantId: "IT-2" })
    }
  ];
  const database = {
    all(sql, params, callback) {
      if (sql.includes("eligible_candidates_cache")) {
        callback(null, rows);
        return;
      }
      callback(null, [{ registration_number: "IT-1", department: "IT" }]);
    }
  };

  const candidates = await new Promise((resolve, reject) => {
    getEligibleCandidatesByDepartment(database, "IT", (error, result) => {
      if (error) return reject(error);
      resolve(result);
    });
  });

  assert.deepEqual(
    candidates.map(candidate => ({
      registration_number: candidate.registration_number,
      is_hod_qualified: candidate.is_hod_qualified
    })),
    [
      { registration_number: "IT-1", is_hod_qualified: true },
      { registration_number: "IT-2", is_hod_qualified: false }
    ]
  );
});
