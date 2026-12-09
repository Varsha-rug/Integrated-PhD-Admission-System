const path = require("node:path");
const { isDeepStrictEqual } = require("node:util");
const sqlite3 = require("sqlite3");
const { MongoClient } = require("mongodb");
require("dotenv").config();

const TABLE_COLLECTION_MAP = Object.freeze({
  exam_confirmation: "exam_confirmations"
});

function quoteIdentifier(identifier) {
  return `"${identifier.replace(/"/g, '""')}"`;
}

function mapRowToDocument(row) {
  if (!Object.prototype.hasOwnProperty.call(row, "id")) {
    throw new Error("A source row is missing its SQLite id.");
  }

  return { ...row, _id: row.id };
}

function recordsMatch(existing, expected) {
  return isDeepStrictEqual(existing, expected);
}

function openReadOnlyDatabase(databasePath) {
  return new Promise((resolve, reject) => {
    const db = new sqlite3.Database(
      databasePath,
      sqlite3.OPEN_READONLY,
      (error) => (error ? reject(error) : resolve(db))
    );
  });
}

function getAll(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (error, rows) =>
      error ? reject(error) : resolve(rows)
    );
  });
}

function getOne(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (error, row) =>
      error ? reject(error) : resolve(row)
    );
  });
}

function closeDatabase(db) {
  return new Promise((resolve, reject) => {
    db.close((error) => (error ? reject(error) : resolve()));
  });
}

async function ensureCollection(database, collectionName) {
  const exists = await database
    .listCollections({ name: collectionName }, { nameOnly: true })
    .hasNext();
  if (!exists) await database.createCollection(collectionName);
}

async function migrateTable(sqlite, mongoDatabase, tableName) {
  const collectionName = TABLE_COLLECTION_MAP[tableName] || tableName;
  await ensureCollection(mongoDatabase, collectionName);

  const collection = mongoDatabase.collection(collectionName);
  const columns = await getAll(
    sqlite,
    `PRAGMA table_info(${quoteIdentifier(tableName)})`
  );
  const columnNames = columns.map((column) => column.name);
  if (!columnNames.includes("id")) {
    throw new Error(`Table ${tableName} has no id column; migration stopped.`);
  }

  const rows = await getAll(
    sqlite,
    `SELECT * FROM ${quoteIdentifier(tableName)} ORDER BY id`
  );
  const expectedDocuments = rows.map(mapRowToDocument);
  const ids = expectedDocuments.map((document) => document._id);
  const existingDocuments = ids.length
    ? await collection.find({ _id: { $in: ids } }).toArray()
    : [];
  const existingById = new Map(
    existingDocuments.map((document) => [document._id, document])
  );
  const newDocuments = [];

  for (const expected of expectedDocuments) {
    const existing = existingById.get(expected._id);
    if (existing && !recordsMatch(existing, expected)) {
      throw new Error(
        `Existing MongoDB record conflicts with SQLite table ${tableName}, id ${expected.id}; no record was overwritten.`
      );
    }
    if (!existing) newDocuments.push(expected);
  }

  if (newDocuments.length) {
    await collection.insertMany(newDocuments, { ordered: true });
  }

  const indexes = await getAll(
    sqlite,
    `PRAGMA index_list(${quoteIdentifier(tableName)})`
  );
  for (const index of indexes.filter((entry) => entry.unique)) {
    const indexedColumns = await getAll(
      sqlite,
      `PRAGMA index_info(${quoteIdentifier(index.name)})`
    );
    const indexKeys = indexedColumns
      .sort((left, right) => left.seqno - right.seqno)
      .map((column) => column.name);

    if (indexKeys.length && !(indexKeys.length === 1 && indexKeys[0] === "id")) {
      await collection.createIndex(
        Object.fromEntries(indexKeys.map((column) => [column, 1])),
        { unique: true, name: `sqlite_${index.name}` }
      );
    }
  }

  const verificationDocuments = ids.length
    ? await collection.find({ _id: { $in: ids } }).toArray()
    : [];
  const verifiedById = new Map(
    verificationDocuments.map((document) => [document._id, document])
  );

  for (const expected of expectedDocuments) {
    if (!recordsMatch(verifiedById.get(expected._id), expected)) {
      throw new Error(
        `Post-migration verification failed for table ${tableName}, id ${expected.id}.`
      );
    }
  }

  return {
    table: tableName,
    collection: collectionName,
    migrated: newDocuments.length,
    verified: expectedDocuments.length
  };
}

async function migrate({ sourcePath, mongoClient }) {
  const sqlite = await openReadOnlyDatabase(sourcePath);
  try {
    const integrity = await getOne(sqlite, "PRAGMA integrity_check");
    if (integrity?.integrity_check !== "ok") {
      throw new Error("SQLite integrity check failed; migration stopped.");
    }

    const tables = await getAll(
      sqlite,
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
    );
    const database = mongoClient.db(process.env.EXAM_DATABASE_NAME);
    const results = [];

    for (const { name } of tables) {
      results.push(await migrateTable(sqlite, database, name));
    }

    return results;
  } finally {
    await closeDatabase(sqlite);
  }
}

async function main() {
  const uri = process.env.EXAM_MONGODB_URI;
  const databaseName = process.env.EXAM_DATABASE_NAME;
  if (!uri || !databaseName) {
    throw new Error(
      "EXAM_MONGODB_URI and EXAM_DATABASE_NAME must be configured."
    );
  }

  const sourceArgumentIndex = process.argv.indexOf("--source");
  const sourcePath =
    sourceArgumentIndex >= 0
      ? path.resolve(process.cwd(), process.argv[sourceArgumentIndex + 1] || "")
      : path.resolve(__dirname, "..", "database.db");

  const mongoClient = new MongoClient(uri, {
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 10000
  });

  try {
    await mongoClient.connect();
    const ping = await mongoClient.db(databaseName).command({ ping: 1 });
    if (ping.ok !== 1) throw new Error("MongoDB ping failed.");

    const results = await migrate({ sourcePath, mongoClient });
    console.log(`SQLite migration verified in ${databaseName}.`);
    for (const result of results) {
      console.log(
        `${result.table} -> ${result.collection}: ${result.migrated} inserted, ${result.verified} verified`
      );
    }
    console.log(
      `Total: ${results.reduce((sum, result) => sum + result.migrated, 0)} inserted; ${results.reduce((sum, result) => sum + result.verified, 0)} source rows verified.`
    );
  } finally {
    await mongoClient.close();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`SQLite migration failed: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = {
  mapRowToDocument,
  migrate,
  recordsMatch,
  TABLE_COLLECTION_MAP
};
