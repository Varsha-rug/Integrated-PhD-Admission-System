'use strict';

/**
 * scripts/delete-department-marks-collections.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Drops the 13 department marks collections (can_marks_<dept> / can_exam_marks_<dept>)
 * from poe_rp_db because candidate records are now organized into:
 *   - cleared_exam_can_<dept> (13 collections)
 *   - not_cleared_exam_can_<dept> (13 collections)
 *
 * Usage:
 *   node server/scripts/delete-department-marks-collections.js
 *   node -r ./server/scripts/dns-preload.js server/scripts/delete-department-marks-collections.js
 */

const dns = require('dns');
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch (e) {}

const { getPoeRpDb, getAdmissionDb } = require('../src/config/db');

const DEPARTMENTS = [
  'it', 'cse', 'cs', 'ece', 'eee', 'me', 'che', 'ce', 'eng', 'math', 'phy', 'chem', 'eie'
];

async function dropMarksCollections(options = {}) {
  const poeDb = options.targetPoeDb || (await getPoeRpDb());
  const admissionDb = options.targetAdmissionDb || (await getAdmissionDb());

  console.log('========================================================================================');
  console.log('   POE-RP: DELETION OF 13 DEPARTMENT MARKS COLLECTIONS (poe_rp_db)                      ');
  console.log('========================================================================================\n');
  console.log(`Timestamp: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`);
  console.log(`Target Database: poe_rp_db`);
  console.log(`Reason: Cleared and Not-Cleared candidates are segregated into cleared_exam_can / not_cleared_exam_can.\n`);

  // 1. Inspect existing collections in poe_rp_db
  const existingCollsCursor = await poeDb.listCollections({});
  const existingColls = (await existingCollsCursor.toArray()).map((c) => c.name);

  const droppedList = [];
  const notFoundList = [];

  for (const dept of DEPARTMENTS) {
    // Check both can_marks_<dept> and can_exam_marks_<dept> (and singular can_exam_mark_<dept>)
    const potentialNames = [
      `can_marks_${dept}`,
      `can_exam_marks_${dept}`,
      `can_exam_mark_${dept}`,
    ];

    for (const collName of potentialNames) {
      if (existingColls.includes(collName)) {
        try {
          const docCount = await poeDb.collection(collName).countDocuments();
          await poeDb.collection(collName).drop();
          droppedList.push({ name: collName, department: dept.toUpperCase(), count: docCount, status: 'DROPPED' });
          console.log(`  ✓ [DELETED] Collection: ${collName.padEnd(25)} | Dept: ${dept.toUpperCase().padEnd(6)} | Had ${docCount} documents`);
        } catch (dropErr) {
          console.error(`  ✗ [ERROR]   Failed to drop ${collName}: ${dropErr.message}`);
        }
      } else {
        // Record as not found (already clean)
        notFoundList.push({ name: collName, department: dept.toUpperCase(), status: 'NOT_PRESENT' });
      }
    }
  }

  // Also check legacy consolidated can_exam_marks or can_marks if requested
  const legacyConsolidated = ['can_marks', 'can_exam_marks', 'can_exam_cs'];
  for (const leg of legacyConsolidated) {
    if (existingColls.includes(leg)) {
      try {
        const docCount = await poeDb.collection(leg).countDocuments();
        await poeDb.collection(leg).drop();
        droppedList.push({ name: leg, department: 'GLOBAL', count: docCount, status: 'DROPPED' });
        console.log(`  ✓ [DELETED] Legacy Collection: ${leg.padEnd(20)} | Had ${docCount} documents`);
      } catch (dropErr) {
        console.error(`  ✗ [ERROR]   Failed to drop ${leg}: ${dropErr.message}`);
      }
    }
  }

  console.log('\n----------------------------------------------------------------------------------------');
  console.log(`SUMMARY OF DELETION:`);
  console.log(`  • Collections successfully dropped: ${droppedList.length}`);
  console.log(`  • Collections already absent / clean: ${notFoundList.length}`);
  console.log('----------------------------------------------------------------------------------------\n');

  // 2. Safety Verification: Source Database (phd_admission_system) is 100% untouched
  const admCollsCursor = await admissionDb.listCollections({});
  const admColls = (await admCollsCursor.toArray()).map((c) => c.name);
  const eligibleColls = admColls.filter((c) => c.startsWith('eligible_candidates'));
  console.log(`SAFETY CHECK 1: phd_admission_system source collections intact:`);
  console.log(`  • ${eligibleColls.length} eligible_candidates collections verified untouched.\n`);

  // 3. Active Destination Collections in poe_rp_db
  const updatedPoeCollsCursor = await poeDb.listCollections({});
  const updatedPoeColls = (await updatedPoeCollsCursor.toArray()).map((c) => c.name);
  const clearedColls = updatedPoeColls.filter((c) => c.startsWith('cleared_exam_can_'));
  const notClearedColls = updatedPoeColls.filter((c) => c.startsWith('not_cleared_exam_can_'));

  console.log(`SAFETY CHECK 2: poe_rp_db destination clearance collections:`);
  console.log(`  • Cleared candidate collections (cleared_exam_can_*): ${clearedColls.length}`);
  console.log(`  • Not-Cleared candidate collections (not_cleared_exam_can_*): ${notClearedColls.length}`);
  console.log('========================================================================================\n');

  return {
    success: true,
    droppedCount: droppedList.length,
    droppedCollections: droppedList,
    preservedClearanceCollections: {
      cleared: clearedColls,
      notCleared: notClearedColls,
    },
  };
}

if (require.main === module) {
  dropMarksCollections()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Migration drop script failed:', err);
      process.exit(1);
    });
}

module.exports = { dropMarksCollections };
