require("dotenv").config();

const { MongoClient } = require("mongodb");

const COLLECTION_PATTERN = /^consolidated_(?!collection$)[a-z0-9_-]+$/i;
const DEFAULT_DATABASE_NAME = "feci";

function selectCandidateCollectionNames(collections) {
  return collections
    .map((collection) =>
      typeof collection === "string" ? collection : collection.name
    )
    .filter((name) => COLLECTION_PATTERN.test(name))
    .sort((left, right) => left.localeCompare(right));
}

function getDepartmentFromCollectionName(collectionName) {
  const match = /^consolidated_(?!collection$)([a-z0-9_-]+)$/i.exec(
    collectionName
  );
  if (!match) {
    throw new Error(
      `Cannot determine department from collection ${collectionName}.`
    );
  }
  return match[1].toUpperCase();
}

function mapCandidateDocument(document, collectionName) {
  if (!document || typeof document !== "object" || document._id == null) {
    throw new Error(`A document in ${collectionName} is missing its _id.`);
  }

  const name = typeof document.name === "string" ? document.name.trim() : "";
  const applicationId = [
    document.applicantId,
    document.applicationId,
    document.app_id
  ].find((value) => value != null && String(value).trim());
  if (!name || applicationId == null) {
    throw new Error(
      `Candidate ${document._id} in ${collectionName} must have a name and applicantId.`
    );
  }

  const department = getDepartmentFromCollectionName(collectionName);
  const departmentApplicationId = [
    document.regNo,
    document.dept_id,
    document.candidateId
  ].find((value) => value != null && String(value).trim());
  const documentJson = JSON.stringify({
    name,
    applicantId: String(applicationId).trim(),
    dept_code: String(document.dept_code || department).trim(),
    ...(departmentApplicationId == null
      ? {}
      : { regNo: String(departmentApplicationId).trim() })
  });

  return {
    sourceCollection: collectionName,
    sourceId: document._id.toString(),
    department,
    documentJson
  };
}

function runSql(database, sql, params = []) {
  return new Promise((resolve, reject) => {
    database.run(sql, params, function (error) {
      if (error) return reject(error);
      resolve(this);
    });
  });
}

function closeSqlite(database) {
  return new Promise((resolve, reject) => {
    database.close((error) => (error ? reject(error) : resolve()));
  });
}

async function readCandidateCollections(database) {
  const collections = await database
    .listCollections(
      {
        name: {
          $regex: "^consolidated_(?!collection$)[a-z0-9_-]+$",
          $options: "i"
        }
      },
      { nameOnly: true }
    )
    .toArray();
  const collectionNames = selectCandidateCollectionNames(collections);

  if (collectionNames.length === 0) {
    throw new Error("No consolidated_<department> collections were found in feci.");
  }

  const records = [];
  for (const collectionName of collectionNames) {
    const documents = await database
      .collection(collectionName)
      .find({})
      .toArray();
    records.push(
      ...documents.map((document) =>
        mapCandidateDocument(document, collectionName)
      )
    );
  }

  return { collectionNames, records };
}

async function ensureLocalCache(database) {
  await runSql(
    database,
    `CREATE TABLE IF NOT EXISTS eligible_candidates_cache (
      source_collection TEXT NOT NULL,
      source_id TEXT NOT NULL,
      department TEXT NOT NULL,
      document_json TEXT NOT NULL,
      synced_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (source_collection, source_id)
    )`
  );
  await runSql(
    database,
    `CREATE INDEX IF NOT EXISTS idx_eligible_candidates_department
     ON eligible_candidates_cache (department COLLATE NOCASE)`
  );
}

async function replaceLocalCache(database, records) {
  await runSql(database, "BEGIN IMMEDIATE");
  try {
    await runSql(database, "DELETE FROM eligible_candidates_cache");

    for (const record of records) {
      await runSql(
        database,
        `INSERT INTO eligible_candidates_cache
          (source_collection, source_id, department, document_json, synced_at)
         VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)`,
        [
          record.sourceCollection,
          record.sourceId,
          record.department,
          record.documentJson
        ]
      );
    }

    await runSql(database, "COMMIT");
  } catch (error) {
    try {
      await runSql(database, "ROLLBACK");
    } catch (rollbackError) {
      console.error("Could not roll back the local candidate sync transaction.");
    }
    throw error;
  }
}

async function syncEligibleCandidates({
  remoteDatabase,
  localDatabase
}) {
  const { collectionNames, records } =
    await readCandidateCollections(remoteDatabase);
  await ensureLocalCache(localDatabase);
  await replaceLocalCache(localDatabase, records);

  return {
    collections: collectionNames.length,
    candidates: records.length
  };
}

async function syncEligibleCandidatesFromMongo({
  uri = process.env.ELIGIBLE_CANDIDATES_MONGODB_URI,
  databaseName =
    process.env.ELIGIBLE_CANDIDATES_DATABASE_NAME || DEFAULT_DATABASE_NAME,
  localDatabase
} = {}) {
  if (!uri) {
    throw new Error(
      "Set ELIGIBLE_CANDIDATES_MONGODB_URI in backend/.env to the dedicated read-only MongoDB URI."
    );
  }
  if (!localDatabase) {
    throw new Error("A local database is required to cache candidate records.");
  }

  const mongoClient = new MongoClient(uri, {
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 10000
  });

  try {
    await mongoClient.connect();
    return await syncEligibleCandidates({
      remoteDatabase: mongoClient.db(databaseName),
      localDatabase
    });
  } finally {
    await mongoClient.close();
  }
}

async function main() {
  const localDatabase = require("../config/db");
  try {
    const summary = await syncEligibleCandidatesFromMongo({ localDatabase });
    console.log(
      `Synced ${summary.candidates} candidates from ${summary.collections} feci department collections into the local SQLite cache.`
    );
  } finally {
    await closeSqlite(localDatabase);
  }
}

if (require.main === module) {
  main().catch((error) => {
    const message =
      error instanceof Error ? error.message : "Unknown sync error.";
    console.error(`Eligible-candidate sync failed: ${message}`);
    process.exitCode = 1;
  });
}

module.exports = {
  getDepartmentFromCollectionName,
  mapCandidateDocument,
  selectCandidateCollectionNames,
  syncEligibleCandidates,
  syncEligibleCandidatesFromMongo
};
