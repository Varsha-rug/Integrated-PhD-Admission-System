const assert = require("node:assert/strict");
const { test } = require("node:test");
const sqlite3 = require("sqlite3");
const {
  getProfilesFromRows,
  syncEligibleCandidateAccounts
} = require("../services/eligible-candidate-accounts");

function makeCandidateRow(collection, id, appId, name, departmentCode, departmentId) {
  const department = collection.replace("consolidated_", "").toUpperCase();
  return {
    source_collection: collection,
    source_id: id,
    department,
    document_json: JSON.stringify({
      _id: id,
      applicantId: appId,
      name,
      dept_code: departmentCode,
      regNo: departmentId
    })
  };
}

function run(database, sql, params = []) {
  return new Promise((resolve, reject) => {
    database.run(sql, params, function (error) {
      if (error) return reject(error);
      resolve(this);
    });
  });
}

function get(database, sql, params = []) {
  return new Promise((resolve, reject) => {
    database.get(sql, params, (error, row) =>
      error ? reject(error) : resolve(row)
    );
  });
}

function close(database) {
  return new Promise((resolve, reject) => {
    database.close(error => error ? reject(error) : resolve());
  });
}

test("duplicate application IDs map to distinct department application profiles", () => {
  const profiles = getProfilesFromRows([
    makeCandidateRow(
      "consolidated_cse",
      "cse-1",
      "PHD20260007",
      "Aarav Kumar",
      "CSE",
      "26CSE1004"
    ),
    makeCandidateRow(
      "consolidated_cse",
      "cse-2",
      "PHD20260007",
      "Aarav Kumar",
      "CSE",
      "26CSE1011"
    ),
    makeCandidateRow(
      "consolidated_it",
      "it-1",
      "PHD20260007",
      "Aarav Kumar",
      "IT",
      "26IT1001"
    ),
    makeCandidateRow(
      "consolidated_it",
      "it-2",
      "PHD20260008",
      "Another Candidate",
      "IT",
      "26IT1002"
    ),
    makeCandidateRow(
      "consolidated_che",
      "ignored",
      "PHD20260009",
      "Not Included",
      "CHE",
      "26CHE1001"
    )
  ]);

  assert.equal(profiles.length, 5);
  assert.deepEqual(
    profiles
      .filter(profile => profile.registration_number === "PHD20260007")
      .map(profile => profile.username)
      .sort(),
    [
      "PHD20260007__CSE__26CSE1004",
      "PHD20260007__CSE__26CSE1011",
      "PHD20260007__IT__26IT1001"
    ]
  );
  assert.equal(
    profiles.find(profile => profile.registration_number === "PHD20260008").username,
    "PHD20260008"
  );
  assert.equal(
    profiles.find(profile => profile.registration_number === "PHD20260009").department,
    "CHEMICAL"
  );
});

test("department profiles use the consolidated collection code and source regNo", () => {
  const [profile] = getProfilesFromRows([
    {
      ...makeCandidateRow(
        "consolidated_eie",
        "eie-1",
        "APP-100",
        "Example Candidate",
        "EIE",
        "REG-EIE-100"
      ),
      department: "EI"
    }
  ]);

  assert.equal(profile.department, "EIE");
  assert.equal(profile.department_code, "EIE");
  assert.equal(profile.department_application_id, "REG-EIE-100");
});

test("candidate synchronization removes demo accounts and preserves staff and workflow history", async () => {
  const database = new sqlite3.Database(":memory:");
  try {
    await run(database, `CREATE TABLE users (
      username TEXT UNIQUE, password TEXT, role TEXT, department TEXT, full_name TEXT
    )`);
    await run(database, `CREATE TABLE scholars (
      username TEXT UNIQUE, full_name TEXT, registration_number TEXT,
      department TEXT, department_application_id TEXT
    )`);
    await run(database, `CREATE TABLE eligible_candidates_cache (
      source_collection TEXT, source_id TEXT, department TEXT, document_json TEXT
    )`);
    await run(database, "CREATE TABLE rac_submissions (id INTEGER PRIMARY KEY, scholar_name TEXT)");
    await run(database,
      "INSERT INTO users VALUES ('REG-001', 'ptu123', 'scholar', 'IT', 'Demo Scholar')");
    await run(database,
      "INSERT INTO users VALUES ('admin1', 'secret', 'admin', NULL, 'Administrator')");
    await run(database,
      "INSERT INTO scholars VALUES ('scholar1', 'Demo Scholar', 'REG-001', 'IT', NULL)");
    await run(database,
      "INSERT INTO rac_submissions (id, scholar_name) VALUES (1, 'Mohan')");

    const rows = [
      makeCandidateRow(
        "consolidated_cse",
        "cse-1",
        "PHD20260007",
        "Aarav Kumar",
        "CSE",
        "26CSE1004"
      ),
      makeCandidateRow(
        "consolidated_it",
        "it-1",
        "PHD20260007",
        "Aarav Kumar",
        "IT",
        "26IT1001"
      )
    ];
    for (const row of rows) {
      await run(
        database,
        "INSERT INTO eligible_candidates_cache VALUES (?, ?, ?, ?)",
        [
          row.source_collection,
          row.source_id,
          row.department,
          row.document_json
        ]
      );
    }

    const result = await syncEligibleCandidateAccounts(database);
    assert.deepEqual(result, { accounts: 1, profiles: 2 });
    assert.equal(
      await get(database, "SELECT username FROM users WHERE username = 'REG-001'"),
      undefined
    );
    assert.equal(
      (await get(database, "SELECT password FROM users WHERE username = 'PHD20260007'"))
        .password,
      "ptu123"
    );
    assert.equal(
      (await get(database, "SELECT username FROM users WHERE username = 'admin1'"))
        .username,
      "admin1"
    );
    assert.equal(
      (await get(database, "SELECT scholar_name FROM rac_submissions WHERE id = 1"))
        .scholar_name,
      "Mohan"
    );
    assert.equal(
      (await get(database, "SELECT COUNT(*) AS count FROM scholars")).count,
      2
    );
  } finally {
    await close(database);
  }
});

test("candidate account synchronization rejects application ID conflicts with staff accounts", async () => {
  const database = new sqlite3.Database(":memory:");
  try {
    await run(database, `CREATE TABLE users (
      username TEXT UNIQUE, password TEXT, role TEXT, department TEXT, full_name TEXT
    )`);
    await run(database, `CREATE TABLE scholars (
      username TEXT UNIQUE, full_name TEXT, registration_number TEXT,
      department TEXT, department_application_id TEXT
    )`);
    await run(database, `CREATE TABLE eligible_candidates_cache (
      source_collection TEXT, source_id TEXT, department TEXT, document_json TEXT
    )`);
    await run(database, "INSERT INTO users VALUES ('PHD20260007', 'secret', 'admin', NULL, 'Administrator')");
    const row = makeCandidateRow(
      "consolidated_cse",
      "cse-1",
      "PHD20260007",
      "Aarav Kumar",
      "CSE",
      "26CSE1004"
    );
    await run(
      database,
      "INSERT INTO eligible_candidates_cache VALUES (?, ?, ?, ?)",
      [row.source_collection, row.source_id, row.department, row.document_json]
    );

    await assert.rejects(
      syncEligibleCandidateAccounts(database),
      /non-scholar account/
    );
  } finally {
    await close(database);
  }
});
