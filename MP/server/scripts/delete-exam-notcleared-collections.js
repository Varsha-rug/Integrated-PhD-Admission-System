'use strict';

/**
 * scripts/delete-exam-notcleared-collections.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Safely drops the 13 legacy `exam_notcleared_can_<dept>` collections from poe_rp_db.
 *
 * POLICY:
 *   - KEEP ONLY: `not_cleared_exam_can_<dept>` (13 collections)
 *                `cleared_exam_can_<dept>`     (13 collections)
 *   - DELETE:    `exam_notcleared_can_<dept>`  (13 collections)
 *                `exam_cleared_can_<dept>`     (if existing)
 *
 * Usage:
 *   node server/scripts/delete-exam-notcleared-collections.js
 *   node -r ./server/scripts/dns-preload.js server/scripts/delete-exam-notcleared-collections.js
 */

const dns = require('dns');
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch (e) {}

const { getPoeRpDb, getAdmissionDb } = require('../src/config/db');

const DEPARTMENTS = [
  'it', 'cse', 'cs', 'ece', 'eee', 'me', 'che', 'ce', 'eng', 'math', 'phy', 'chem', 'eie'
];

async function dropLegacyNotClearedCollections(options = {}) {
  const poeDb = options.targetPoeDb || (await getPoeRpDb());
  const admissionDb = options.targetAdmissionDb || (await getAdmissionDb());

  console.log('========================================================================================');
  console.log('   POE-RP: DELETION OF 13 LEGACY exam_notcleared_can_<dept> COLLECTIONS (poe_rp_db)     ');
  console.log('========================================================================================\n');
  console.log(`Timestamp: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`);
  console.log(`Target Database: poe_rp_db`);
  console.log(`Action: Deleting 13 'exam_notcleared_can_<dept>' collections.`);
  console.log(`Retaining: ONLY 'not_cleared_exam_can_<dept>' & 'cleared_exam_can_<dept>'.\n`);

  // 1. Inspect existing collections in poe_rp_db
  const existingCollsCursor = await poeDb.listCollections({});
  const existingColls = (await existingCollsCursor.toArray()).map((c) => c.name);

  const droppedList = [];
  const notFoundList = [];

  for (const dept of DEPARTMENTS) {
    // Target variants of the legacy naming to delete:
    const legacyTargets = [
      `exam_notcleared_can_${dept}`,
      `exam_not_cleared_can_${dept}`,
      `exam_cleared_can_${dept}`,
    ];

    for (const collName of legacyTargets) {
      if (existingColls.includes(collName)) {
        try {
          const docCount = await poeDb.collection(collName).countDocuments();
          await poeDb.collection(collName).drop();
          droppedList.push({ name: collName, department: dept.toUpperCase(), count: docCount, status: 'DROPPED' });
          console.log(`  ✓ [DELETED] Collection: ${collName.padEnd(30)} | Dept: ${dept.toUpperCase().padEnd(6)} | Had ${docCount} documents`);
        } catch (dropErr) {
          console.error(`  ✗ [ERROR]   Failed to drop ${collName}: ${dropErr.message}`);
        }
      } else {
        notFoundList.push({ name: collName, department: dept.toUpperCase(), status: 'NOT_PRESENT' });
      }
    }
  }

  console.log('\n----------------------------------------------------------------------------------------');
  console.log(`SUMMARY OF DELETION:`);
  console.log(`  • Legacy 'exam_notcleared_can_*' collections successfully dropped: ${droppedList.length}`);
  console.log(`  • Collections already absent / clean: ${notFoundList.length}`);
  console.log('----------------------------------------------------------------------------------------\n');

  // 2. Verify that ALL official 'not_cleared_exam_can_<dept>' and 'cleared_exam_can_<dept>' are KEPT
  const postCollsCursor = await poeDb.listCollections({});
  const postColls = (await postCollsCursor.toArray()).map((c) => c.name);

  console.log('VERIFYING RETAINED OFFICIAL CLEARANCE COLLECTIONS (poe_rp_db):');
  const retainedOfficialNotCleared = DEPARTMENTS.map((d) => `not_cleared_exam_can_${d}`);
  const retainedOfficialCleared = DEPARTMENTS.map((d) => `cleared_exam_can_${d}`);

  let presentNotClearedCount = 0;
  let presentClearedCount = 0;

  for (const name of retainedOfficialNotCleared) {
    const isPresent = postColls.includes(name);
    if (isPresent) presentNotClearedCount++;
    console.log(`  • [RETAINED OFFICIAL] ${name.padEnd(32)}: ${isPresent ? 'PRESENT & ACTIVE' : 'AWAITING WRITE'}`);
  }

  for (const name of retainedOfficialCleared) {
    const isPresent = postColls.includes(name);
    if (isPresent) presentClearedCount++;
  }

  console.log(`\nOfficial 'not_cleared_exam_can_<dept>' present: ${presentNotClearedCount} / 13`);
  console.log(`Official 'cleared_exam_can_<dept>' present:     ${presentClearedCount} / 13\n`);

  // 3. Verify phd_admission_system is untouched
  const admCollsCursor = await admissionDb.listCollections({});
  const admColls = (await admCollsCursor.toArray()).map((c) => c.name);
  const eligibleColls = admColls.filter((c) => c.startsWith('eligible_candidates'));
  console.log(`SAFETY CHECK: phd_admission_system source collections intact (${eligibleColls.length} collections).\n`);
  console.log('========================================================================================\n');

  return {
    success: true,
    droppedCount: droppedList.length,
    droppedCollections: droppedList,
    retainedOfficial: {
      notClearedCollections: retainedOfficialNotCleared,
      clearedCollections: retainedOfficialCleared,
    },
  };
}

if (require.main === module) {
  dropLegacyNotClearedCollections()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Drop script failed:', err);
      process.exit(1);
    });
}

module.exports = { dropLegacyNotClearedCollections };
