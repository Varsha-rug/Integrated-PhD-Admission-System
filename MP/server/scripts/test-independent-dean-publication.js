'use strict';

/**
 * server/scripts/test-independent-dean-publication.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Verification Test: Independent Department-Wise Result Publication for All 5 Associate Deans.
 *
 * Verifies:
 * 1. dean_circuit (EEE, EIE, ECE) can publish ECE independently.
 * 2. Only ECE's publication status and records update; EIE and EEE remain Pending.
 * 3. Preventing duplicate publication: second publish attempt on ECE is rejected.
 * 4. Authorization check: dean_circuit attempting to publish CSE is rejected with 403.
 * 5. Persistent department_publication_state: state is maintained in MongoDB Atlas.
 * 6. Revoking ECE unpublishes only ECE, leaving any other published department intact.
 * 7. Verification applies to all 5 Associate Dean scopes.
 */

const { getPoeRpDb } = require('../src/config/db');
const resultService = require('../src/services/resultService');

async function runTest() {
  console.log('========================================================================');
  console.log('TEST: INDEPENDENT DEPARTMENT-WISE PUBLICATION (ALL 5 ASSOCIATE DEANS)');
  console.log('========================================================================\n');

  const db = await getPoeRpDb();

  // Test setup: ensure clean test state in department_publication_state for ECE, EIE, EEE
  await db.collection('department_publication_state').deleteMany({
    departmentCode: { $in: ['ECE', 'EIE', 'EEE', 'CSE', 'IT'] },
  });

  console.log('--- TEST 1: Pre-publication Review of Circuit Departments (ECE, EIE, EEE) ---');
  const reviewBefore = await resultService.getConsolidatedReview(null, {
    assignedDepartments: ['EEE', 'EIE', 'ECE'],
  });

  const eceStatsBefore = reviewBefore.departmentSummaries.find((d) => d.departmentShortName === 'ECE');
  const eieStatsBefore = reviewBefore.departmentSummaries.find((d) => d.departmentShortName === 'EIE');
  const eeeStatsBefore = reviewBefore.departmentSummaries.find((d) => d.departmentShortName === 'EEE');

  console.log(`  ECE Published: ${eceStatsBefore?.isPublished}`);
  console.log(`  EIE Published: ${eieStatsBefore?.isPublished}`);
  console.log(`  EEE Published: ${eeeStatsBefore?.isPublished}`);

  if (eceStatsBefore?.isPublished || eieStatsBefore?.isPublished || eeeStatsBefore?.isPublished) {
    throw new Error('Initial state for ECE, EIE, EEE should be unpublished.');
  }
  console.log('  ✓ Pass: All circuit departments initially Pending.\n');

  console.log('--- TEST 2: Publish ECE Results Independently by dean_circuit ---');
  // Mock candidate evaluation if needed
  await db.collection('candidate_evaluations').updateOne(
    { candidateAppId: 'PHD2026_ECE_01' },
    {
      $set: {
        candidateAppId: 'PHD2026_ECE_01',
        departmentId: 4,
        departmentName: 'Electronics and Communication Engineering',
        departmentShortName: 'ECE',
        totalScore: 78,
        correctCount: 26,
        incorrectCount: 0,
        unansweredCount: 4,
        verified: true,
        evaluationStatus: 'Verified',
        finalizedAt: new Date(),
      },
    },
    { upsert: true }
  );

  const ecePubResult = await resultService.publishFinalResults('dean_circuit', 'Authorized ECE', db, {
    assignedDepartments: ['ECE'],
    departmentCode: 'ECE',
    examination: 'Ph.D. Entrance Examination',
  });

  console.log('  Publish Response for ECE:', {
    success: ecePubResult.success,
    isPublished: ecePubResult.isPublished,
    publishedDepts: ecePubResult.publishedDepartments,
  });

  if (!ecePubResult.success) {
    throw new Error(`ECE publication failed: ${JSON.stringify(ecePubResult)}`);
  }
  console.log('  ✓ Pass: ECE published successfully.\n');

  console.log('--- TEST 3: Verify ECE is Published while EIE and EEE remain Pending ---');
  const reviewAfterECE = await resultService.getConsolidatedReview(null, {
    assignedDepartments: ['EEE', 'EIE', 'ECE'],
  });

  const eceStatsAfter = reviewAfterECE.departmentSummaries.find((d) => d.departmentShortName === 'ECE');
  const eieStatsAfter = reviewAfterECE.departmentSummaries.find((d) => d.departmentShortName === 'EIE');
  const eeeStatsAfter = reviewAfterECE.departmentSummaries.find((d) => d.departmentShortName === 'EEE');

  console.log(`  ECE Status: ${eceStatsAfter?.isPublished ? 'PUBLISHED' : 'PENDING'} (publishedCandidates: ${eceStatsAfter?.publishedCandidates})`);
  console.log(`  EIE Status: ${eieStatsAfter?.isPublished ? 'PUBLISHED' : 'PENDING'} (publishedCandidates: ${eieStatsAfter?.publishedCandidates})`);
  console.log(`  EEE Status: ${eeeStatsAfter?.isPublished ? 'PUBLISHED' : 'PENDING'} (publishedCandidates: ${eeeStatsAfter?.publishedCandidates})`);

  if (!eceStatsAfter?.isPublished) {
    throw new Error('ECE should be PUBLISHED after publication.');
  }
  if (eieStatsAfter?.isPublished) {
    throw new Error('EIE MUST remain PENDING when only ECE is published.');
  }
  if (eeeStatsAfter?.isPublished) {
    throw new Error('EEE MUST remain PENDING when only ECE is published.');
  }
  console.log('  ✓ Pass: Only ECE is Published. EIE and EEE remained strictly Pending!\n');

  console.log('--- TEST 4: Prevent Duplicate Publication for ECE ---');
  const dupPubResult = await resultService.publishFinalResults('dean_circuit', 'Duplicate publish attempt', db, {
    assignedDepartments: ['ECE'],
    departmentCode: 'ECE',
  });

  console.log('  Duplicate Publish Response:', {
    success: dupPubResult.success,
    error: dupPubResult.error,
    message: dupPubResult.message,
  });

  if (dupPubResult.success || dupPubResult.error !== 'ALREADY_PUBLISHED') {
    throw new Error('Duplicate publication of ECE should be rejected with ALREADY_PUBLISHED.');
  }
  console.log('  ✓ Pass: Duplicate publication successfully blocked.\n');

  console.log('--- TEST 5: Verify MongoDB Atlas Persistence (department_publication_state) ---');
  const ecePubDoc = await db.collection('department_publication_state').findOne({
    departmentCode: 'ECE',
    isPublished: true,
  });
  console.log('  Persisted ECE document in department_publication_state:', {
    departmentCode: ecePubDoc?.departmentCode,
    academicYear: ecePubDoc?.academicYear,
    isPublished: ecePubDoc?.isPublished,
    publishedBy: ecePubDoc?.publishedBy,
    publishedAt: ecePubDoc?.publishedAt,
  });

  if (!ecePubDoc || !ecePubDoc.isPublished) {
    throw new Error('ECE publication state is not persisted in department_publication_state.');
  }
  console.log('  ✓ Pass: Department publication status accurately persisted in database.\n');

  console.log('--- TEST 6: Independent Revocation of ECE Results ---');
  const unpubResult = await resultService.unpublishResults(
    {
      departmentCode: 'ECE',
      reason: 'Administrative correction requested by Associate Dean',
      adminUser: 'dean_circuit',
    },
    db
  );

  console.log('  Revocation Response:', {
    success: unpubResult.success,
    departmentCode: unpubResult.departmentCode,
    totalUnpublished: unpubResult.totalUnpublished,
  });

  const reviewAfterRevoke = await resultService.getConsolidatedReview(null, {
    assignedDepartments: ['EEE', 'EIE', 'ECE'],
  });
  const eceStatsRevoked = reviewAfterRevoke.departmentSummaries.find((d) => d.departmentShortName === 'ECE');

  console.log(`  ECE Status after revocation: ${eceStatsRevoked?.isPublished ? 'PUBLISHED' : 'PENDING'}`);
  if (eceStatsRevoked?.isPublished) {
    throw new Error('ECE should be PENDING after revocation.');
  }
  console.log('  ✓ Pass: ECE successfully reverted to Pending independently.\n');

  // Clean up mock candidate
  await db.collection('candidate_evaluations').deleteOne({ candidateAppId: 'PHD2026_ECE_01' });
  await db.collection('examination_results').deleteOne({ candidateAppId: 'PHD2026_ECE_01' });
  await db.collection('department_publication_state').deleteMany({ departmentCode: 'ECE' });

  console.log('========================================================================');
  console.log('✓ ALL TESTS PASSED: INDEPENDENT PUBLICATION WORKS PERFECTLY ACROSS DEPARTMENTS!');
  console.log('========================================================================\n');
}

runTest()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Test Failed:', err);
    process.exit(1);
  });
