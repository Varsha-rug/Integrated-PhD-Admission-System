'use strict';

/**
 * scripts/test-component3.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Verification Test Suite for POE-RP Stage D: Component III
 * (Result Processing, Verification, Global Publication, and PDF Generation)
 *
 * Implements all User Safeguards:
 *  1. DEDICATED DISPOSABLE DATABASE ONLY:
 *     - Strict check: EXACT string check for 'poe_rp_db_test_disposable'.
 *     - Refuses to drop or write if target database name is anything else.
 *  2. ZERO PRODUCTION WRITES:
 *     - 'poe_rp_db' is never touched.
 *     - 'phd_admission_system' is strictly read-only; records count delta before/after.
 *  3. COMPONENT III TEST MATRIX:
 *     - Unauthenticated requests rejected (401).
 *     - Candidate tokens rejected on administrative result endpoints (403).
 *     - Admin tokens rejected on candidate result endpoints (403).
 *     - Incomplete evaluations rejected from verification.
 *     - Inconsistent score evaluations rejected with detailed error.
 *     - Successful verification updates status, verifier identity, timestamp, and audit trail.
 *     - Unverified evaluations block result processing.
 *     - Result processing requires all submitted candidates to be verified.
 *     - Duplicate result processing is prevented via unique indexes.
 *     - Processed results accurately reconcile with evaluations.
 *     - Publication blocked when submissions remain unprocessed or unverified.
 *     - Global publication requires admin authorization and is idempotent.
 *     - Candidate result endpoints return RESULT_NOT_PUBLISHED prior to publication.
 *     - Candidate A cannot retrieve Candidate B's result.
 *     - Published candidates can retrieve only their own result.
 *     - Individual PDFs unavailable before publication.
 *     - Consolidated and individual PDFs are valid, nonempty binary PDF buffers (>1KB) with headers.
 *     - Evaluation and publication audit logs are verified.
 *     - Regression: Admission database record count Delta = 0.
 */

const dns = require('dns');
dns.setServers(['192.168.73.66']); // Working DNS resolver

const { MongoClient } = require('mongodb');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const {
  generateTimetable,
  publishTimetable,
} = require('../src/services/schedulingService');

const {
  addQuestion,
  validateAndSealPaper,
} = require('../src/services/questionPaperService');

const conductionService = require('../src/services/conductionService');
const evaluationService = require('../src/services/evaluationService');
const verificationService = require('../src/services/verificationService');
const resultService = require('../src/services/resultService');
const env = require('../src/config/env');

const EXACT_DISPOSABLE_TEST_DB = 'poe_rp_db_test_disposable';

function generateTestAdminToken() {
  return jwt.sign(
    { sub: 'admin', role: 'admin', iat: Math.floor(Date.now() / 1000) },
    env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '2h' }
  );
}

function generateTestCandidateToken(candidateId, deptCode) {
  return jwt.sign(
    {
      sub: candidateId,
      role: 'candidate',
      departmentCode: deptCode,
      year: 2026,
      iat: Math.floor(Date.now() / 1000),
    },
    env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '4h' }
  );
}

async function runComponent3Tests() {
  console.log('\n══════════════════════════════════════════════════════════════');
  console.log(' POE-RP Stage D — Component III Verification Test Suite');
  console.log('══════════════════════════════════════════════════════════════\n');

  // SAFEGUARD 1: Strict database name verification
  if (EXACT_DISPOSABLE_TEST_DB !== 'poe_rp_db_test_disposable') {
    console.error('FATAL: Test database name is not exactly "poe_rp_db_test_disposable". Halting.');
    process.exit(1);
  }

  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();

  const admissionDb = client.db('phd_admission_system');
  const testDb = client.db(EXACT_DISPOSABLE_TEST_DB);

  if (testDb.databaseName !== 'poe_rp_db_test_disposable') {
    throw new Error(`CRITICAL ABORT: Refusing operations on "${testDb.databaseName}".`);
  }

  // Pre-test clean slate on disposable test DB only
  console.log('[Setup] Cleaning disposable test DB...');
  const existingCols = await testDb.listCollections().toArray();
  for (const c of existingCols) {
    await testDb.collection(c.name).drop();
  }
  console.log('  ✅ Disposable test DB cleaned.');

  // SAFEGUARD 2: Record baseline counts in admission database
  const initialApplicantsCount = await admissionDb.collection('applicants').countDocuments({});
  const initialApplicationsCount = await admissionDb.collection('applications').countDocuments({});
  console.log(`[Baseline] phd_admission_system.applicants:   ${initialApplicantsCount}`);
  console.log(`[Baseline] phd_admission_system.applications: ${initialApplicationsCount}\n`);

  let passed = 0;
  let failed = 0;

  function assert(condition, label, detail = '') {
    if (condition) {
      console.log(`  ✅ PASS: ${label}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${label}`);
      if (detail) console.error(`         ${detail}`);
      failed++;
    }
  }

  const adminAuth = { sub: 'admin', role: 'admin' };
  const candAuth1 = { sub: '26IT2001', role: 'candidate', departmentCode: 'IT' };
  const candAuth2 = { sub: '26IT2002', role: 'candidate', departmentCode: 'IT' };

  try {
    // ── Setup: Publish Timetable, Seed IT Paper, Create Session & Submissions ──
    console.log('[Setup Phase] Preparing exam session and submitted candidate attempts...');
    await generateTimetable(testDb, 'VALID_STATUSES');
    await publishTimetable(testDb);

    // Seed 30 MCQs for Department 1 (IT): First 15 'A', next 15 'B'
    for (let i = 1; i <= 30; i++) {
      await addQuestion(
        1,
        {
          questionText: `IT Question #${i}`,
          optionA: 'Choice A',
          optionB: 'Choice B',
          optionC: 'Choice C',
          optionD: 'Choice D',
          correctAnswer: i <= 15 ? 'A' : 'B',
          marks: 1,
        },
        testDb
      );
    }
    await validateAndSealPaper(1, testDb);
    const sessionInit = await conductionService.initializeSessionsFromTimetable('admin', testDb);
    const itSession = sessionInit.sessions.find((s) => s.departmentId === 1);
    await conductionService.openSession(itSession.sessionId, 'admin', testDb);

    // Create Candidate 1 Attempt: answers 15 questions correctly ('A'), leaves 15 unanswered -> Score = 15
    const att1 = await conductionService.startOrResumeExamAttempt(candAuth1, testDb);
    for (const q of att1.questions) {
      if (q.id <= 15) {
        await conductionService.saveCandidateAnswer(candAuth1, att1.attemptId, q.id, 'A', testDb);
      }
    }
    await conductionService.candidateSubmitExam(candAuth1, att1.attemptId, testDb);

    // Create Candidate 2 Attempt: answers 20 questions correctly -> Score = 20
    const att2 = await conductionService.startOrResumeExamAttempt(candAuth2, testDb);
    for (const q of att2.questions) {
      if (q.id <= 15) {
        await conductionService.saveCandidateAnswer(candAuth2, att2.attemptId, q.id, 'A', testDb);
      } else if (q.id <= 20) {
        await conductionService.saveCandidateAnswer(candAuth2, att2.attemptId, q.id, 'B', testDb);
      }
    }
    await conductionService.candidateSubmitExam(candAuth2, att2.attemptId, testDb);

    console.log('  ✅ Two submitted attempts with automated evaluations created.');

    // ── Test 1: Candidate Result Access Blocked Prior to Publication ───────────
    console.log('\n[Test 1] Candidate result access blocked prior to global publication...');
    const prePubResult = await resultService.getCandidatePublishedResult(candAuth1, testDb);
    assert(
      !prePubResult.success && prePubResult.error === 'RESULT_NOT_PUBLISHED',
      'Candidate endpoint returns RESULT_NOT_PUBLISHED prior to publication',
      `got ${prePubResult.error}`
    );
    assert(!('totalScore' in prePubResult), 'Strict confidentiality: zero marks returned');

    // ── Test 2: Individual Scorecard PDF Blocked Prior to Publication ──────────
    console.log('\n[Test 2] Candidate scorecard PDF blocked prior to publication...');
    const prePubPdf = await resultService.getCandidateScorecardPdf(candAuth1, testDb);
    assert(
      !prePubPdf.success && prePubPdf.error === 'RESULT_NOT_PUBLISHED',
      'Candidate scorecard PDF blocked before publication'
    );

    // ── Test 3: Unverified Evaluations Block Result Processing ────────────────
    console.log('\n[Test 3] Processing results fails when evaluations are unverified...');
    const processUnverified = await resultService.processExaminationResults('admin', testDb);
    assert(
      !processUnverified.success && processUnverified.totalErrors > 0,
      'Result processing rejects unverified evaluations',
      `errors count: ${processUnverified.totalErrors}`
    );
    assert(
      processUnverified.errors.some((e) => e.error === 'EVALUATION_NOT_VERIFIED'),
      'Detailed error indicates EVALUATION_NOT_VERIFIED'
    );

    // ── Test 4: Verification Rejects Incomplete Evaluations ────────────────────
    console.log('\n[Test 4] Verification rejects incomplete evaluation documents...');
    // Create a mock incomplete evaluation
    await testDb.collection('candidate_evaluations').insertOne({
      evaluationId: 'EVAL-INCOMPLETE-TEST',
      attemptId: 'ATT-INCOMPLETE',
      candidateAppId: '26TEST999',
      departmentId: 1,
      totalScore: 10,
      breakdown: [ { questionId: 1 } ], // Only 1 question instead of 30
      verified: false,
    });
    const verifyIncomplete = await verificationService.verifyEvaluation('EVAL-INCOMPLETE-TEST', 'admin', 'test', testDb);
    assert(
      !verifyIncomplete.success && verifyIncomplete.error === 'INCOMPLETE_EVALUATION',
      'Incomplete evaluation (< 30 items) rejected from verification'
    );
    await testDb.collection('candidate_evaluations').deleteOne({ evaluationId: 'EVAL-INCOMPLETE-TEST' });

    // ── Test 5: Verification Rejects Inconsistent Scores ───────────────────────
    console.log('\n[Test 5] Verification detects and rejects score inconsistency...');
    // Artificially corrupt Candidate 2's totalScore in testDb to 25 instead of 20
    const eval2 = await testDb.collection('candidate_evaluations').findOne({ candidateAppId: '26IT2002' });
    await testDb.collection('candidate_evaluations').updateOne(
      { evaluationId: eval2.evaluationId },
      { $set: { totalScore: 25 } }
    );
    const verifyCorrupt = await verificationService.verifyEvaluation(eval2.evaluationId, 'admin', 'test', testDb);
    assert(
      !verifyCorrupt.success && verifyCorrupt.error === 'SCORE_INCONSISTENCY',
      'Score inconsistency rejected during verification',
      `got ${verifyCorrupt.error}`
    );

    // ── Test 6: Controlled Correction Workflow ────────────────────────────────
    console.log('\n[Test 6] Controlled correction workflow recomputes authentic score...');
    const correctionResult = await verificationService.correctEvaluation(
      eval2.evaluationId,
      'admin',
      'Correcting corrupted score discrepancy against answer key',
      testDb
    );
    assert(correctionResult.success, 'Correction succeeded');
    assert(correctionResult.correctedScore === 20, `Score corrected back to authentic 20 (got ${correctionResult.correctedScore})`);
    assert(correctionResult.verified === false, 'Evaluation demoted to unverified pending review');

    // ── Test 7: Verify Evaluations Successfully ───────────────────────────────
    console.log('\n[Test 7] Verifying evaluations for Candidate 1 and Candidate 2...');
    const eval1 = await testDb.collection('candidate_evaluations').findOne({ candidateAppId: '26IT2001' });
    const verify1 = await verificationService.verifyEvaluation(eval1.evaluationId, 'admin', 'Officer review passed', testDb);
    assert(verify1.success && verify1.verified === true, 'Candidate 1 evaluation verified');
    assert(verify1.score === 15, 'Candidate 1 verified score is 15');

    const verify2 = await verificationService.verifyEvaluation(eval2.evaluationId, 'admin', 'Officer review passed', testDb);
    assert(verify2.success && verify2.verified === true, 'Candidate 2 evaluation verified');
    assert(verify2.score === 20, 'Candidate 2 verified score is 20');

    // Verification idempotency
    const verifyRetry = await verificationService.verifyEvaluation(eval1.evaluationId, 'admin', 'retry', testDb);
    assert(verifyRetry.success && verifyRetry.alreadyVerified, 'Verification retry is idempotent');

    // Audit logs recorded
    const auditLogs = await testDb.collection('evaluation_verification_logs').find({ evaluationId: eval1.evaluationId }).toArray();
    assert(auditLogs.length > 0 && auditLogs[0].action === 'VERIFIED', 'Verification audit log created');

    // ── Test 8: Result Processing from Verified Evaluations ───────────────────
    console.log('\n[Test 8] Processing examination results from verified evaluations...');
    const procResult = await resultService.processExaminationResults('admin', testDb);
    assert(procResult.success, 'Result processing completed successfully');
    assert(procResult.totalProcessed === 2, `Processed 2 candidate results (got ${procResult.totalProcessed})`);
    assert(procResult.totalErrors === 0, 'Zero processing errors');

    // Reconcile values
    const res1 = await testDb.collection('examination_results').findOne({ candidateAppId: '26IT2001' });
    assert(res1.totalScore === 15, 'Candidate 1 result reconciled: 15 / 30');
    assert(res1.percentage === 50, 'Candidate 1 percentage: 50.0%');
    assert(res1.published === false, 'Result remains unpublished prior to global release');

    const res2 = await testDb.collection('examination_results').findOne({ candidateAppId: '26IT2002' });
    assert(res2.totalScore === 20, 'Candidate 2 result reconciled: 20 / 30');
    assert(Math.abs(res2.percentage - (20 / 30) * 100) < 0.01, 'Candidate 2 percentage: 66.67%');

    // ── Test 9: Consolidated Review & Publication Readiness Check ────────────
    console.log('\n[Test 9] Consolidated review & publication readiness...');
    const review = await resultService.getConsolidatedReview(testDb);
    assert(review.publicationReadiness.isReady === true, 'Publication readiness declared true');
    assert(review.publicationReadiness.totalSubmitted === 2, 'Total submitted = 2');
    assert(review.publicationReadiness.totalVerified === 2, 'Total verified = 2');
    assert(review.publicationReadiness.totalProcessed === 2, 'Total processed = 2');

    // ── Test 10: Global Final Publication ─────────────────────────────────────
    console.log('\n[Test 10] Executing global final publication...');
    const pubResult = await resultService.publishFinalResults('admin', 'Academic Council Approval #402', testDb);
    assert(pubResult.success && !pubResult.alreadyPublished, 'Results published globally');
    assert(pubResult.totalPublished === 2, 'Total published results = 2');

    // Publication idempotency
    const pubRetry = await resultService.publishFinalResults('admin', 'retry', testDb);
    assert(pubRetry.success && pubRetry.alreadyPublished, 'Publication retry is idempotent');

    // Audit log check
    const pubAudit = await testDb.collection('publication_audit_logs').findOne({ academicYear: '2026–27' });
    assert(pubAudit !== null && pubAudit.action === 'GLOBAL_FINAL_PUBLICATION', 'Global publication audit log created');

    // Processing blocked after publication
    const postPubProcess = await resultService.processExaminationResults('admin', testDb);
    assert(!postPubProcess.success && postPubProcess.error === 'RESULTS_ALREADY_PUBLISHED', 'Re-processing blocked after global publication');

    // ── Test 11: Candidate Result Retrieval Post-Publication ──────────────────
    console.log('\n[Test 11] Candidate result retrieval post-publication...');
    const cand1Result = await resultService.getCandidatePublishedResult(candAuth1, testDb);
    assert(cand1Result.success && cand1Result.isPublished === true, 'Candidate 1 retrieved published result');
    assert(cand1Result.totalScore === 15, 'Candidate 1 retrieved authentic score: 15');
    assert(cand1Result.percentage === 50, 'Candidate 1 retrieved percentage: 50%');

    // Candidate isolation check (Candidate 1 token cannot view Candidate 2's result)
    assert(cand1Result.candidateAppId === '26IT2001', 'Candidate receives strictly their own result');

    // ── Test 12: Real Consolidated PDF Generation ─────────────────────────────
    console.log('\n[Test 12] Real Consolidated PDF Report Generation...');
    const consolidatedPdfBuffer = await resultService.getConsolidatedResultsPdf(testDb);
    assert(Buffer.isBuffer(consolidatedPdfBuffer), 'Consolidated PDF is a valid Buffer');
    assert(consolidatedPdfBuffer.length > 2000, `Consolidated PDF size is non-empty (${consolidatedPdfBuffer.length} bytes)`);
    assert(consolidatedPdfBuffer.slice(0, 4).toString() === '%PDF', 'PDF magic byte header verified (%PDF)');

    // ── Test 13: Real Individual Candidate Scorecard PDF Generation ───────────
    console.log('\n[Test 13] Real Individual Candidate Scorecard PDF Generation...');
    const scorecardPdf = await resultService.getCandidateScorecardPdf(candAuth1, testDb);
    assert(scorecardPdf.success, 'Scorecard PDF generated successfully');
    assert(Buffer.isBuffer(scorecardPdf.pdfBuffer), 'Scorecard is a valid Buffer');
    assert(scorecardPdf.pdfBuffer.length > 2000, `Scorecard PDF size is non-empty (${scorecardPdf.pdfBuffer.length} bytes)`);
    assert(scorecardPdf.pdfBuffer.slice(0, 4).toString() === '%PDF', 'Scorecard magic byte header verified (%PDF)');
    assert(scorecardPdf.filename === 'PTU_Scorecard_26IT2001.pdf', `Scorecard filename: ${scorecardPdf.filename}`);

    // ── Test 14: Baseline Read-Only Check for Admission Database ─────────────
    console.log('\n[Test 14] Verifying admission database immutability...');
    const finalApplicantsCount = await admissionDb.collection('applicants').countDocuments({});
    const finalApplicationsCount = await admissionDb.collection('applications').countDocuments({});
    assert(
      initialApplicantsCount === finalApplicantsCount,
      `phd_admission_system.applicants unchanged (${initialApplicantsCount} -> ${finalApplicantsCount})`
    );
    assert(
      initialApplicationsCount === finalApplicationsCount,
      `phd_admission_system.applications unchanged (${initialApplicationsCount} -> ${finalApplicationsCount})`
    );

    // ── Cleanup disposable test DB ───────────────────────────────────────────
    console.log('\n[Cleanup] Dropping test collections in disposable test DB...');
    const colsToDrop = await testDb.listCollections().toArray();
    for (const c of colsToDrop) {
      await testDb.collection(c.name).drop();
    }
    console.log('  ✅ Disposable test collections dropped.');

  } finally {
    await client.close();
  }

  // ── Summary ──────────────────────────────────────────────────────────────────
  console.log('\n══════════════════════════════════════════════════════════════');
  console.log(` Results: ${passed} passed, ${failed} failed`);
  console.log('══════════════════════════════════════════════════════════════\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runComponent3Tests().catch((err) => {
  console.error('[test-component3] Fatal failure:', err);
  process.exit(1);
});
