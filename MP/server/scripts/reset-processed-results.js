'use strict';

/**
 * server/scripts/reset-processed-results.js
 * 
 * Resets Result Processing state so all candidates start in "Pending Processing".
 * - Preserves authentic candidate evaluations and verified scores (e.g. PHD20260051: 28/100, verified=true).
 * - Clears bulk pre-processed records from examination_results, department_complete_results, and department_cleared_results.
 * - Removes processedAt tracking from candidate_evaluations.
 * - Cleans up any leftover test candidates (e.g. TESTCAND002, TEST*).
 */

const { getPoeRpDb } = require('../src/config/db');

async function resetProcessedResults() {
  console.log('[reset-processed-results] Connecting to MongoDB Atlas...');
  const db = await getPoeRpDb();

  // 1. Remove leftover test records across all relevant collections
  const testFilter = {
    $or: [
      { candidateAppId: { $regex: /^TEST/i } },
      { candidateAppId: { $regex: /^PHDTEST/i } },
      { candidateAppId: { $regex: /^DEMO/i } },
      { app_id: { $regex: /^TEST/i } },
      { app_id: { $regex: /^PHDTEST/i } },
      { app_id: { $regex: /^DEMO/i } },
      { isTestCandidate: true },
      { isTest: true },
    ]
  };

  const collectionsToCheck = [
    'examination_results',
    'department_complete_results',
    'department_cleared_results',
    'candidate_evaluations',
    'exam_attempts',
    'candidate_answers',
    'candidate_accounts',
  ];

  for (const collName of collectionsToCheck) {
    try {
      const delRes = await db.collection(collName).deleteMany(testFilter);
      if (delRes.deletedCount > 0) {
        console.log(`  ✓ Removed ${delRes.deletedCount} test records from ${collName}`);
      }
    } catch (err) {
      // ignore
    }
  }

  // 2. Clear pre-processed result records so everyone starts in "Pending Processing"
  const clearRes = await db.collection('examination_results').deleteMany({});
  console.log(`  ✓ Cleared ${clearRes.deletedCount} records from examination_results.`);

  const clearComplete = await db.collection('department_complete_results').deleteMany({});
  console.log(`  ✓ Cleared ${clearComplete.deletedCount} records from department_complete_results.`);

  const clearCleared = await db.collection('department_cleared_results').deleteMany({});
  console.log(`  ✓ Cleared ${clearCleared.deletedCount} records from department_cleared_results.`);

  // 3. Reset processedAt in candidate_evaluations
  const updateEval = await db.collection('candidate_evaluations').updateMany(
    {},
    {
      $unset: { processedAt: '', processedBy: '', resultId: '' },
      $set: { updatedAt: new Date() }
    }
  );
  console.log(`  ✓ Reset processed flags in ${updateEval.modifiedCount} candidate evaluations.`);

  // 4. Reset workflow status to EVALUATION_IN_PROGRESS
  await db.collection('result_workflow_state').updateOne(
    { _id: 'active_result_workflow' },
    {
      $set: {
        academicYear: '2026–27',
        status: 'EVALUATION_IN_PROGRESS',
        totalProcessed: 0,
        updatedAt: new Date(),
      }
    },
    { upsert: true }
  );
  console.log('  ✓ result_workflow_state set to EVALUATION_IN_PROGRESS.');

  // 5. Verify PHD20260051 evaluation status
  const cand51 = await db.collection('candidate_evaluations').findOne({ candidateAppId: 'PHD20260051' });
  if (cand51) {
    console.log(`  ✓ Candidate PHD20260051 verified status: score=${cand51.totalScore}, verified=${cand51.verified}, status=${cand51.evaluationStatus}`);
  } else {
    console.warn('  ! Candidate PHD20260051 evaluation not found.');
  }

  console.log('\n[reset-processed-results] Successfully reset all result processing state!');
  process.exit(0);
}

resetProcessedResults().catch((err) => {
  console.error('[reset-processed-results] Error:', err);
  process.exit(1);
});
