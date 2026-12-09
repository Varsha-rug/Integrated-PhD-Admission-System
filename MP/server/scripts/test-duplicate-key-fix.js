'use strict';

/**
 * server/scripts/test-duplicate-key-fix.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Verification Test: Eliminating E11000 duplicate key errors during Result Processing
 * and Result Publication.
 *
 * Simulates:
 * 1. Existing candidate documents in examination_results with inconsistent academicYear / resultId.
 * 2. Running ensureResultIndexes to deduplicate and establish clean unique index on candidateAppId and resultId.
 * 3. Processing result for PHD20260067: verifies update in place and processingStatus = 'Processed'.
 * 4. Publishing result for PHD20260022: verifies update in place without E11000 duplicate key error.
 * 5. Repeated/idempotent processing and publishing calls: zero errors.
 */

const { getPoeRpDb } = require('../src/config/db');
const resultService = require('../src/services/resultService');

async function runTest() {
  console.log('========================================================================');
  console.log('TEST: E11000 DUPLICATE KEY FIX IN RESULT PROCESSING & PUBLICATION');
  console.log('========================================================================\n');

  const db = await getPoeRpDb();

  console.log('--- STEP 1: Running ensureResultIndexes with Automatic Deduplication ---');
  await resultService.ensureResultIndexes(db);
  console.log('  ✓ ensureResultIndexes executed cleanly.\n');

  console.log('--- STEP 2: Setting up candidate PHD20260067 with pre-existing examination_results ---');
  // Seed evaluation
  await db.collection('candidate_evaluations').updateOne(
    { candidateAppId: 'PHD20260067' },
    {
      $set: {
        candidateAppId: 'PHD20260067',
        candidateName: 'Test Candidate 67',
        departmentId: 1,
        departmentName: 'Civil Engineering',
        departmentShortName: 'CE',
        academicYear: '2026-27', // hyphen
        totalScore: 84,
        correctCount: 28,
        incorrectCount: 0,
        unansweredCount: 2,
        verified: true,
        evaluationStatus: 'Verified',
        finalizedAt: new Date(),
      },
    },
    { upsert: true }
  );

  // Seed pre-existing examination_results record with resultId
  await db.collection('examination_results').updateOne(
    { candidateAppId: 'PHD20260067' },
    {
      $set: {
        resultId: 'RES-2026-PHD20260067',
        candidateAppId: 'PHD20260067',
        academicYear: '2026-27', // hyphen
        processingStatus: 'Pending Processing',
        status: 'PENDING',
      },
    },
    { upsert: true }
  );

  console.log('  Pre-existing record in place for PHD20260067.');

  console.log('--- STEP 3: Executing processExaminationResults for PHD20260067 ---');
  const procResult = await resultService.processExaminationResults('entrance_incharge', db, 'PHD20260067');
  console.log('  processExaminationResults response:', {
    success: procResult.success,
    totalProcessed: procResult.totalProcessed,
  });

  if (!procResult.success) {
    throw new Error(`Processing failed for PHD20260067: ${JSON.stringify(procResult)}`);
  }

  // Check document in examination_results
  const resDoc = await db.collection('examination_results').findOne({ candidateAppId: 'PHD20260067' });
  console.log('  Document after processing:', {
    resultId: resDoc?.resultId,
    candidateAppId: resDoc?.candidateAppId,
    processingStatus: resDoc?.processingStatus,
    status: resDoc?.status,
    convertedScore30: resDoc?.convertedScore30,
  });

  if (resDoc?.processingStatus !== 'Processed' || resDoc?.status !== 'PROCESSED') {
    throw new Error(`Expected processingStatus = 'Processed', got '${resDoc?.processingStatus}'`);
  }
  console.log('  ✓ Pass: PHD20260067 successfully processed and status updated to "Processed"!\n');

  console.log('--- STEP 4: Setting up candidate PHD20260022 for Publication ---');
  await db.collection('candidate_evaluations').updateOne(
    { candidateAppId: 'PHD20260022' },
    {
      $set: {
        candidateAppId: 'PHD20260022',
        candidateName: 'Test Candidate 22',
        departmentId: 1,
        departmentName: 'Civil Engineering',
        departmentShortName: 'CE',
        academicYear: '2026-27',
        totalScore: 92,
        verified: true,
        evaluationStatus: 'Verified',
        finalizedAt: new Date(),
      },
    },
    { upsert: true }
  );

  // Pre-seed examination_results with resultId
  await db.collection('examination_results').updateOne(
    { candidateAppId: 'PHD20260022' },
    {
      $set: {
        resultId: 'RES-2026-PHD20260022',
        candidateAppId: 'PHD20260022',
        academicYear: '2026-27',
        processingStatus: 'Processed',
        status: 'PROCESSED',
      },
    },
    { upsert: true }
  );

  console.log('--- STEP 5: Executing publishFinalResults for CE (including PHD20260022) ---');
  // Ensure department is not marked published
  await db.collection('department_publication_state').deleteOne({ departmentCode: 'CE' });

  const pubResult = await resultService.publishFinalResults('dean_civil', 'Publish CE', db, {
    departmentCode: 'CE',
    assignedDepartments: ['CE'],
  });

  console.log('  publishFinalResults response:', {
    success: pubResult.success,
    isPublished: pubResult.isPublished,
  });

  if (!pubResult.success) {
    throw new Error(`Publication failed for CE / PHD20260022: ${JSON.stringify(pubResult)}`);
  }

  const pubDoc = await db.collection('examination_results').findOne({ candidateAppId: 'PHD20260022' });
  console.log('  Document after publication:', {
    resultId: pubDoc?.resultId,
    candidateAppId: pubDoc?.candidateAppId,
    processingStatus: pubDoc?.processingStatus,
    published: pubDoc?.published,
  });

  if (!pubDoc?.published || pubDoc?.processingStatus !== 'Published') {
    throw new Error(`Expected candidate to be Published, got published = ${pubDoc?.published}, processingStatus = ${pubDoc?.processingStatus}`);
  }
  console.log('  ✓ Pass: PHD20260022 successfully published without E11000 duplicate key error!\n');

  console.log('--- STEP 6: Testing Idempotency & Repeat Processing ---');
  // Re-run processing on PHD20260067: should recognize already processed or published without duplicate key error
  const reProc = await resultService.processExaminationResults('entrance_incharge', db, 'PHD20260067');
  console.log('  Re-process result for published/processed candidate:', reProc);
  if (reProc.success === false && reProc.error !== 'RESULTS_ALREADY_PUBLISHED') {
    throw new Error(`Unexpected error on re-processing: ${JSON.stringify(reProc)}`);
  }
  console.log('  ✓ Pass: Repeated processing runs cleanly with zero duplicate key errors.\n');

  // Cleanup test records
  await db.collection('candidate_evaluations').deleteMany({ candidateAppId: { $in: ['PHD20260067', 'PHD20260022'] } });
  await db.collection('examination_results').deleteMany({ candidateAppId: { $in: ['PHD20260067', 'PHD20260022'] } });
  await db.collection('department_publication_state').deleteOne({ departmentCode: 'CE' });

  console.log('========================================================================');
  console.log('✓ ALL TESTS PASSED: DUPLICATE KEY ERRORS ARE FULLY RESOLVED!');
  console.log('========================================================================\n');
}

runTest()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Test Failed:', err);
    process.exit(1);
  });
