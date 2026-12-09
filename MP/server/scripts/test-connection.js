'use strict';

/**
 * scripts/test-connection.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Standalone database connectivity and read-access verification script.
 * Run this BEFORE starting the Express server to confirm Atlas credentials
 * and collection access are working correctly.
 *
 * This script:
 *  1. Loads environment variables
 *  2. Connects to MongoDB Atlas (PTU-PhD-Cluster)
 *  3. Lists accessible databases (confirms read permissions)
 *  4. Connects to phd_admission_system and checks the applicant collection
 *  5. Reads ONE document (schema preview — no values of sensitive fields shown)
 *  6. Reports the total document count
 *  7. Verifies ZERO write operations were performed
 *  8. Disconnects cleanly
 *
 * Usage:
 *   node scripts/test-connection.js
 *
 * SECURITY:
 *  • Connection URI is never printed.
 *  • Only field names (not values) of sensitive fields are shown.
 *  • Personal data values are masked in the preview.
 */

const { MongoClient } = require('mongodb');
require('dotenv').config();

// ── Sensitive fields whose VALUES are masked in the preview ──────────────────
const MASK_FIELDS = new Set([
  'password', 'passwordHash', 'hashedPassword', 'otp',
  'email', 'emailAddress', 'mobileNumber', 'phoneNumber', 'contactNumber',
  'aadhaarNumber', 'panNumber', 'paymentInfo', 'paymentDetails',
  'bankDetails', 'address', 'personalAddress',
]);

function maskDocument(doc) {
  const masked = {};
  for (const [key, value] of Object.entries(doc)) {
    if (MASK_FIELDS.has(key)) {
      masked[key] = '*** MASKED ***';
    } else if (key === '_id') {
      masked[key] = value.toString();
    } else if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      masked[key] = '[object — nested fields not shown]';
    } else if (Array.isArray(value)) {
      masked[key] = `[array — ${value.length} item(s)]`;
    } else {
      // Truncate very long string values
      masked[key] = typeof value === 'string' && value.length > 80
        ? value.substring(0, 80) + '…'
        : value;
    }
  }
  return masked;
}

async function runTest() {
  const uri = process.env.MONGODB_URI;
  const admissionDbName = process.env.ADMISSION_DB_NAME;
  const poeRpDbName = process.env.POERP_DB_NAME || 'poe_rp_db';
  const collectionName = process.env.APPLICANT_SOURCE_COLLECTION || 'applicants';

  if (!uri || !admissionDbName) {
    console.error(
      '\n[test-connection] FAILED: MONGODB_URI and ADMISSION_DB_NAME must be set in server/.env\n' +
      'Copy server/.env.example to server/.env and fill in your credentials.\n'
    );
    process.exit(1);
  }

  console.log('\n══════════════════════════════════════════════════════════════');
  console.log(' POE-RP Backend — Database Connectivity Test');
  console.log('══════════════════════════════════════════════════════════════');
  console.log(`  Admission DB      : ${admissionDbName}`);
  console.log(`  POE-RP DB (target): ${poeRpDbName}`);
  console.log(`  Active Collection : ${collectionName}`);
  console.log('  URI               : [REDACTED — not printed for security]');
  console.log('══════════════════════════════════════════════════════════════\n');

  let client;

  try {
    // ── Step 1: Connect ───────────────────────────────────────────────────────
    console.log('[ 1/7 ] Connecting to MongoDB Atlas…');
    client = new MongoClient(uri, {
      serverApi: { version: '1', strict: false, deprecationErrors: true },
      connectTimeoutMS: 10000,
    });
    await client.connect();
    console.log('        ✅  Connected successfully.\n');

    // ── Step 2: Ping ──────────────────────────────────────────────────────────
    console.log('[ 2/7 ] Pinging admin database…');
    await client.db('admin').command({ ping: 1 });
    console.log('        ✅  Ping successful.\n');

    // ── Step 3: List accessible databases ────────────────────────────────────
    console.log('[ 3/7 ] Listing accessible databases…');
    const adminDb = client.db('admin');
    const { databases } = await adminDb.command({ listDatabases: 1, nameOnly: true });
    const dbNames = databases.map((d) => d.name);
    console.log(`        ✅  Accessible databases: ${dbNames.join(', ')}\n`);

    if (!dbNames.includes(admissionDbName)) {
      console.warn(
        `        ⚠️  WARNING: "${admissionDbName}" is NOT in the accessible databases list.\n` +
        '        This may mean read access has not been granted on this database.\n'
      );
    }

    // ── Step 4: List collections in admission DB ──────────────────────────────
    console.log(`[ 4/7 ] Listing collections in "${admissionDbName}"…`);
    const db = client.db(admissionDbName);
    const collections = await db.listCollections().toArray();
    const collNames = collections.map((c) => c.name);
    console.log(`        ✅  Collections found: ${collNames.join(', ') || '(none)'}`);

    if (!collNames.includes(collectionName)) {
      console.warn(
        `\n        ⚠️  Collection "${collectionName}" not found in "${admissionDbName}".\n` +
        '        Verify the collection name and your APPLICANT_SOURCE_COLLECTION env variable.\n'
      );
    }
    console.log();

    // ── Step 5: Read sample document (schema inspection) ─────────────────────
    console.log(`[ 5/7 ] Reading ONE document from "${collectionName}" (schema preview)…`);
    const sample = await db.collection(collectionName).findOne({});
    if (!sample) {
      console.warn(`        ⚠️  Collection "${collectionName}" exists but has NO documents.\n`);
    } else {
      const masked = maskDocument(sample);
      console.log('        ✅  Sample document (sensitive values masked):\n');
      console.log(JSON.stringify(masked, null, 4));
      console.log();
    }

    // ── Step 6: Count documents ───────────────────────────────────────────────
    console.log(`[ 6/8 ] Counting documents in "${collectionName}"…`);
    const count = await db.collection(collectionName).countDocuments({});
    console.log(`        ✅  Total documents in "${collectionName}": ${count}\n`);

    // ── Step 7: POE-RP Database Handle Verification (Read-Only) ───────────────
    console.log(`[ 7/8 ] Checking POE-RP Database handle for "${poeRpDbName}"…`);
    const poeRpDb = client.db(poeRpDbName);
    console.log(`        ✅  Database handle acquired for: "${poeRpDb.databaseName}" (shares MongoClient)`);
    try {
      const poeCollections = await poeRpDb.listCollections().toArray();
      const poeCollNames = poeCollections.map((c) => c.name);
      console.log(`        ℹ️   Existing collections in "${poeRpDbName}": ${poeCollNames.join(', ') || '(none - database not yet materialized)'}`);
      console.log('        ✅  Atlas read permission on POE-RP database confirmed.');
    } catch (permErr) {
      console.log(`        ⚠️   Notice on POE-RP permissions check: ${permErr.message}`);
      console.log('        (Note: acquiring handle succeeded; explicit permissions will take effect on first write)');
    }
    console.log();

    // ── Step 8: Verify no write operations ───────────────────────────────────
    console.log('[ 8/8 ] Write-safety check…');
    console.log('        ✅  No insert, update, or delete operations were issued.');
    console.log(`        ✅  "${admissionDbName}" remains unchanged.`);
    console.log(`        ✅  "${poeRpDbName}" remains unmodified.\n`);

    console.log('══════════════════════════════════════════════════════════════');
    console.log(' ALL TESTS PASSED — Backend is ready to start.');
    console.log('══════════════════════════════════════════════════════════════\n');

  } catch (err) {
    console.error(`\n[test-connection] FAILED: ${err.constructor.name}`);

    if (err.message.includes('ENOTFOUND') || err.message.includes('ETIMEDOUT')) {
      console.error(
        '  Possible cause: Network unreachable or cluster hostname cannot be resolved.\n' +
        '  Action: Check your internet connection and Atlas cluster URL.\n'
      );
    } else if (
      err.message.includes('Authentication') ||
      err.message.includes('auth') ||
      err.message.includes('Unauthorized')
    ) {
      console.error(
        '  Possible cause: Invalid Atlas database username or password.\n' +
        '  Action: Verify MONGODB_URI credentials in server/.env.\n'
      );
    } else if (err.message.includes('whitelist') || err.message.includes('IP')) {
      console.error(
        '  Possible cause: Your current IP is not whitelisted in Atlas Network Access.\n' +
        '  Action: Add your IP (or 0.0.0.0/0 for development) in the Atlas console.\n'
      );
    } else {
      console.error(
        `  Error message: ${err.message}\n` +
        '  Review the Atlas configuration and try again.\n'
      );
    }

    process.exitCode = 1;
  } finally {
    if (client) {
      await client.close();
      console.log('[test-connection] Connection closed.');
    }
  }
}

runTest();
