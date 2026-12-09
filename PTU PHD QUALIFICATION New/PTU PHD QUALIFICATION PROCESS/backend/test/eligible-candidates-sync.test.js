const assert = require("node:assert/strict");
const { test } = require("node:test");
const sqlite3 = require("sqlite3");
const {
  getDepartmentFromCollectionName,
  mapCandidateDocument,
  selectCandidateCollectionNames,
  syncEligibleCandidates
} = require("../scripts/sync-eligible-candidates");

function run(database, sql, params = []) {
  return new Promise((resolve, reject) => {
    database.run(sql, params, function (error) {
      if (error) return reject(error);
      resolve(this);
    });
  });
}

function all(database, sql, params = []) {
  return new Promise((resolve, reject) => {
    database.all(sql, params, (error, rows) =>
      error ? reject(error) : resolve(rows)
    );
  });
}

function close(database) {
  return new Promise((resolve, reject) => {
    database.close((error) => (error ? reject(error) : resolve()));
  });
}

test("sync selects department consolidated collections only", () => {
  assert.deepEqual(
    selectCandidateCollectionNames([
      { name: "consolidated_ce" },
      { name: "consolidated_che" },
      { name: "consolidated_collection" },
      { name: "eligible_candidates_ce" },
      { name: "other_collection" }
    ]),
    ["consolidated_ce", "consolidated_che"]
  );
  assert.equal(getDepartmentFromCollectionName("consolidated_eie"), "EIE");
});

test("sync maps consolidated applicant fields and excludes unrelated personal data", () => {
  const mapped = mapCandidateDocument(
    {
      _id: "candidate-1",
      department: "EI",
      dept_code: "EIE",
      name: " Example Candidate ",
      applicantId: " APP-123 ",
      regNo: "REG-123",
      phone: "private",
      email: "private@example.test"
    },
    "consolidated_eie"
  );

  assert.deepEqual(mapped, {
    sourceCollection: "consolidated_eie",
    sourceId: "candidate-1",
    department: "EIE",
    documentJson:
      '{"name":"Example Candidate","applicantId":"APP-123","dept_code":"EIE","regNo":"REG-123"}'
  });
});

test("sync accepts alternate application ID field names", () => {
  const mapped = mapCandidateDocument(
    { _id: "candidate-2", name: "Example", applicationId: "APP-2" },
    "consolidated_ce"
  );

  assert.equal(mapped.department, "CE");
  assert.equal(JSON.parse(mapped.documentJson).applicantId, "APP-2");
});

test("sync rejects candidate documents missing required identity fields", () => {
  assert.throws(
    () => mapCandidateDocument({ _id: "candidate-3", name: "Example" }, "consolidated_ce"),
    /name and applicantId/
  );
  assert.throws(
    () => mapCandidateDocument({ name: "Example" }, "consolidated_ce"),
    /_id/
  );
});

test("sync replaces the cache with only current department collections", async () => {
  const localDatabase = new sqlite3.Database(":memory:");
  try {
    await run(localDatabase, `CREATE TABLE eligible_candidates_cache (
      source_collection TEXT NOT NULL,
      source_id TEXT NOT NULL,
      department TEXT NOT NULL,
      document_json TEXT NOT NULL,
      synced_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (source_collection, source_id)
    )`);
    await run(
      localDatabase,
      `INSERT INTO eligible_candidates_cache
       (source_collection, source_id, department, document_json)
       VALUES (?, ?, ?, ?)`,
      [
        "eligible_candidates_cse",
        "old-candidate",
        "CSE",
        JSON.stringify({ name: "Old Candidate", app_id: "OLD-1" })
      ]
    );

    const remoteDatabase = {
      listCollections() {
        return {
          toArray: async () => [
            { name: "consolidated_eie" },
            { name: "consolidated_collection" },
            { name: "eligible_candidates_cse" }
          ]
        };
      },
      collection(name) {
        return {
          find() {
            return {
              toArray: async () => name === "consolidated_eie"
                ? [{
                    _id: "eie-1",
                    name: "EIE Candidate",
                    applicantId: "APP-EIE-1",
                    dept_code: "EIE",
                    regNo: "REG-EIE-1",
                    email: "private@example.test"
                  }]
                : []
            };
          }
        };
      }
    };

    const summary = await syncEligibleCandidates({
      remoteDatabase,
      localDatabase
    });

    assert.deepEqual(summary, { collections: 1, candidates: 1 });
    const rows = await all(
      localDatabase,
      "SELECT source_collection, department, document_json FROM eligible_candidates_cache"
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].source_collection, "consolidated_eie");
    assert.equal(rows[0].department, "EIE");
    assert.equal(rows[0].document_json.includes("private@example.test"), false);
  } finally {
    await close(localDatabase);
  }
});
