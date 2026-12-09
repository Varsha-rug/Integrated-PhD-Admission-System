const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  mapRowToDocument,
  recordsMatch,
  TABLE_COLLECTION_MAP
} = require("../scripts/migrate-sqlite-to-mongodb");

test("migration preserves SQLite fields and keeps the numeric primary key", () => {
  const row = {
    id: 17,
    username: "sample-user",
    password: "existing-password-hash",
    role: "scholar",
    created_at: null
  };

  assert.deepEqual(mapRowToDocument(row), {
    ...row,
    _id: 17
  });
});

test("migration requires a stable SQLite id", () => {
  assert.throws(() => mapRowToDocument({ username: "sample-user" }), /id/);
});

test("confirmation table maps to the existing application collection", () => {
  assert.equal(TABLE_COLLECTION_MAP.exam_confirmation, "exam_confirmations");
});

test("existing migration records must match before they are reused", () => {
  assert.equal(recordsMatch({ _id: 1, id: 1, name: "same" }, { _id: 1, id: 1, name: "same" }), true);
  assert.equal(recordsMatch({ _id: 1, id: 1, name: "old" }, { _id: 1, id: 1, name: "new" }), false);
});
