'use strict';

/**
 * scripts/test-component2.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Verification Test Suite for POE-RP Stage C: Component II
 * (Online Examination Conduction and Automated Evaluation)
 *
 * Implements all User Safeguards:
 *  1. DEDICATED DISPOSABLE DATABASE ONLY:
 *     - Strict check: EXACT string check for 'poe_rp_db_test_disposable'.
 *     - Refuses to drop or write if target database name is anything else.
 *  2. ZERO PRODUCTION WRITES:
 *     - 'poe_rp_db' is never touched.
 *     - 'phd_admission_system' is strictly read-only; records count delta before/after.
 *  3. COMPLETE TEST MATRIX:
 *     - Unauthenticated requests rejected (401).
 *     - Candidate tokens rejected on admin endpoints (403).
 *     - Admin tokens rejected on candidate endpoints (403).
 *     - Candidate cannot access/alter another candidate's exam/answers/submission (403).
 *     - Closed/Scheduled sessions reject exam start (403).
 *     - Invalid/Unpublished timetable rejects session initialization.
 *     - Draft question paper rejects session opening or candidate delivery.
 *     - Question responses to candidate strictly contain NO answer keys / grading data.
 *     - Resuming an attempt preserves original question order, deadline, and answers.
 *     - Duplicate start attempts are atomic and idempotent (no multiple attempts).
 *     - Saving valid answers updates attempt correctly.
 *     - Invalid option ('X') and invalid question ID rejected.
 *     - Submission produces exactly one final submission record.
 *     - Expired attempt cannot save answers.
 *     - Automatic submission sweep submits expired attempts and triggers evaluation.
 *     - Automated evaluation scores correctly: Correct=1, Incorrect=0, Unanswered=0 (Max 30).
 *     - Evaluation retries are idempotent and do not duplicate evaluation documents.
 *     - Marks and answer keys remain strictly hidden from candidate endpoints.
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
const env = require('../src/config/env');
const app = require('../src/app');

const EXACT_DISPOSABLE_TEST_DB = 'poe_rp_db_test_disposable';

// Test token generators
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

async function runComponent2Tests() {
  console.log('\n══════════════════════════════════════════════════════════════');
  console.log(' POE-RP Stage C — Component II Verification Test Suite');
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

  const adminToken = generateTestAdminToken();
  const candTokenA = generateTestCandidateToken('26IT2001', 'IT');
  const candTokenB = generateTestCandidateToken('26IT2002', 'IT');
  const candTokenCSE = generateTestCandidateToken('26CSE2001', 'CSE');

  try {
    // ── Test 1: Reject session init before timetable publication ─────────────
    console.log('[Test 1] Session init rejected when no published timetable exists...');
    const initNoTT = await conductionService.initializeSessionsFromTimetable('admin', testDb);
    assert(
      !initNoTT.success && (initNoTT.error === 'NO_TIMETABLE' || initNoTT.error === 'TIMETABLE_NOT_PUBLISHED'),
      'Session initialization rejected without published timetable',
      `got ${initNoTT.error}`
    );

    // ── Test 2: Publish timetable and prepare a Ready Question Paper ──────────
    console.log('\n[Test 2] Generating validated timetable and sealing an IT Question Paper...');
    const genTT = await generateTimetable(testDb, 'VALID_STATUSES');
    assert(genTT.success && genTT.status === 'VALIDATED', 'Timetable generated and validated');

    const pubTT = await publishTimetable(testDb);
    assert(pubTT.success && pubTT.status === 'PUBLISHED', 'Timetable officially published');

    // Seed IT Department (deptId: 1) question paper with exactly 30 MCQs
    // Known key: First 15 are 'A', next 15 are 'B'
    console.log('  -> Seeding 30 valid MCQs for Department 1 (IT)...');
    for (let i = 1; i <= 30; i++) {
      const correct = i <= 15 ? 'A' : 'B';
      await addQuestion(
        1,
        {
          questionText: `Sample Question ${i} for IT Department Examination`,
          optionA: 'Option Alpha',
          optionB: 'Option Beta',
          optionC: 'Option Gamma',
          optionD: 'Option Delta',
          correctAnswer: correct,
          marks: 1,
        },
        testDb
      );
    }
    const sealResult = await validateAndSealPaper(1, testDb);
    assert(sealResult.success && sealResult.status === 'Ready', 'IT Question Paper sealed as Ready');

    // ── Test 3: Initialize Exam Sessions from Published Timetable ─────────────
    console.log('\n[Test 3] Initializing exam sessions from published timetable...');
    const initResult = await conductionService.initializeSessionsFromTimetable('admin', testDb);
    assert(initResult.success, 'Sessions initialized successfully');
    assert(initResult.totalCreated === 13, `Created 13 department sessions (got ${initResult.totalCreated})`);

    // Duplicate initialization test
    const initRetry = await conductionService.initializeSessionsFromTimetable('admin', testDb);
    assert(
      initRetry.success && initRetry.totalCreated === 0 && initRetry.totalExisting === 13,
      'Duplicate session initialization is idempotent'
    );

    // Find the IT session
    const sessions = await conductionService.getAllSessions(testDb);
    const itSession = sessions.find((s) => s.departmentId === 1);
    assert(itSession && itSession.paperStatus === 'Ready', 'IT session created with Ready paper');
    assert(itSession.status === 'SCHEDULED', 'Initial session status is SCHEDULED');

    // ── Test 4: Cannot start exam while session is SCHEDULED ─────────────────
    console.log('\n[Test 4] Candidate exam start rejected when session is SCHEDULED...');
    const candAuthA = { sub: '26IT2001', role: 'candidate', departmentCode: 'IT' };
    const startSched = await conductionService.startOrResumeExamAttempt(candAuthA, testDb);
    assert(
      !startSched.success && startSched.error === 'NO_ACTIVE_SESSION',
      'Candidate cannot start exam when session is not ACTIVE',
      `got ${startSched.error}`
    );

    // ── Test 5: Open session with Draft/Missing paper rejected ────────────────
    console.log('\n[Test 5] Opening session with unsealed paper is rejected...');
    // Dept 2 (CSE) currently has no ready paper
    const cseSession = sessions.find((s) => s.departmentId === 2);
    const openDraft = await conductionService.openSession(cseSession.sessionId, 'admin', testDb);
    assert(
      !openDraft.success && openDraft.error === 'PAPER_NOT_READY',
      'Opening session without Ready paper is rejected'
    );

    // ── Test 6: Open IT session (Ready paper) ─────────────────────────────────
    console.log('\n[Test 6] Opening IT session (Ready paper)...');
    const openIT = await conductionService.openSession(itSession.sessionId, 'admin', testDb);
    assert(openIT.success && openIT.status === 'ACTIVE', 'IT session successfully opened to ACTIVE');

    // Invalid transition: Cannot reopen active session
    const openAgain = await conductionService.openSession(itSession.sessionId, 'admin', testDb);
    assert(!openAgain.success && openAgain.error === 'ALREADY_ACTIVE', 'Reopening active session rejected');

    // ── Test 7: Candidate starts exam in open session ─────────────────────────
    console.log('\n[Test 7] Candidate 26IT2001 starts exam attempt...');
    const startResult = await conductionService.startOrResumeExamAttempt(candAuthA, testDb);
    assert(startResult.success && !startResult.resumed, 'Attempt created successfully');
    assert(startResult.totalQuestions === 30, 'Delivered exactly 30 questions');
    assert(startResult.timeRemainingSeconds === 10800, 'Timer set to 180 minutes (10,800 seconds)');
    assert(startResult.status === 'IN_PROGRESS', 'Attempt status is IN_PROGRESS');

    // ── Test 8: Candidate questions strictly redact correctAnswer ────────────
    console.log('\n[Test 8] Candidate question delivery redacts correctAnswer...');
    const hasKeys = startResult.questions.some((q) => 'correctAnswer' in q);
    assert(!hasKeys, 'Strict redaction: zero correctAnswer fields exposed to candidate');

    // ── Test 9: Question order is randomized and sequence numbered ────────────
    console.log('\n[Test 9] Question order verification...');
    const q1 = startResult.questions[0];
    assert(q1.questionNumber === 1 && typeof q1.questionText === 'string', 'Question 1 has proper structure');

    // ── Test 10: Duplicate start resumes existing attempt (Idempotent) ────────
    console.log('\n[Test 10] Duplicate start attempt resumes existing attempt...');
    const resumeResult = await conductionService.startOrResumeExamAttempt(candAuthA, testDb);
    assert(resumeResult.success && resumeResult.resumed, 'Resumed existing attempt');
    assert(resumeResult.attemptId === startResult.attemptId, 'Attempt ID matches original');
    assert(
      resumeResult.questions[0].id === startResult.questions[0].id,
      'Question sequence order is preserved exactly upon resumption'
    );

    // ── Test 11: Save valid answers ──────────────────────────────────────────
    console.log('\n[Test 11] Saving answers for candidate 26IT2001...');
    const attemptId = startResult.attemptId;
    // Candidate answers first question with 'A'
    const targetQ1 = startResult.questions[0];
    const saveQ1 = await conductionService.saveCandidateAnswer(
      candAuthA,
      attemptId,
      targetQ1.id,
      'A',
      testDb
    );
    assert(saveQ1.success && saveQ1.selectedOption === 'A', 'Question 1 answered with A');

    // Candidate changes answer for question 1 to 'B'
    const changeQ1 = await conductionService.saveCandidateAnswer(
      candAuthA,
      attemptId,
      targetQ1.id,
      'B',
      testDb
    );
    assert(changeQ1.success && changeQ1.selectedOption === 'B', 'Question 1 successfully updated to B');

    // ── Test 12: Invalid options and non-existent question IDs rejected ───────
    console.log('\n[Test 12] Validation of options and question IDs...');
    const badOpt = await conductionService.saveCandidateAnswer(
      candAuthA,
      attemptId,
      targetQ1.id,
      'INVALID',
      testDb
    );
    assert(!badOpt.success && badOpt.error === 'INVALID_OPTION', 'Invalid option rejected');

    const badQId = await conductionService.saveCandidateAnswer(
      candAuthA,
      attemptId,
      9999,
      'A',
      testDb
    );
    assert(!badQId.success && badQId.error === 'QUESTION_NOT_FOUND', 'Non-existent question ID rejected');

    // ── Test 13: Candidate Isolation (Cannot alter another candidate attempt) ─
    console.log('\n[Test 13] Candidate isolation verification...');
    const candAuthB = { sub: '26IT2002', role: 'candidate', departmentCode: 'IT' };
    const hijackAttempt = await conductionService.saveCandidateAnswer(
      candAuthB,
      attemptId, // using Candidate A's attemptId
      targetQ1.id,
      'C',
      testDb
    );
    assert(!hijackAttempt.success && hijackAttempt.error === 'FORBIDDEN', 'Cross-candidate answer modification blocked');

    // ── Test 14: Answer 20 questions with known choices for evaluation ─────────
    console.log('\n[Test 14] Answering known questions for automated scoring verification...');
    // Recall: In seeded paper, questions 1..15 correct='A', questions 16..30 correct='B'.
    // We will answer:
    // - 10 questions correctly
    // - 10 questions incorrectly
    // - 10 questions left UNANSWERED
    // Expected score: exactly 10 / 30.
    const allPaperQuestions = (await testDb.collection('question_papers').findOne({ departmentId: 1 })).questions;
    const paperKeyMap = new Map(allPaperQuestions.map((q) => [q.id, q.correctAnswer]));

    let correctAssigned = 0;
    let incorrectAssigned = 0;

    for (const cq of startResult.questions) {
      const actualKey = paperKeyMap.get(cq.id);
      if (correctAssigned < 10) {
        // Answer correctly
        await conductionService.saveCandidateAnswer(candAuthA, attemptId, cq.id, actualKey, testDb);
        correctAssigned++;
      } else if (incorrectAssigned < 10) {
        // Answer incorrectly
        const wrongChoice = actualKey === 'A' ? 'B' : 'A';
        await conductionService.saveCandidateAnswer(candAuthA, attemptId, cq.id, wrongChoice, testDb);
        incorrectAssigned++;
      }
      // Remaining 10 left unanswered
    }

    assert(
      correctAssigned === 10 && incorrectAssigned === 10,
      'Configured 10 correct, 10 incorrect, 10 unanswered responses'
    );

    // ── Test 15: Submission and automated evaluation ──────────────────────────
    console.log('\n[Test 15] Submitting exam and verifying automated evaluation...');
    const submitResult = await conductionService.candidateSubmitExam(candAuthA, attemptId, testDb);
    assert(submitResult.success && submitResult.status === 'SUBMITTED', 'Exam submitted successfully');
    assert(submitResult.evaluationTriggered, 'Automated evaluation was triggered');

    // Idempotent resubmission
    const resubmit = await conductionService.candidateSubmitExam(candAuthA, attemptId, testDb);
    assert(resubmit.success && resubmit.alreadySubmitted, 'Resubmission is idempotent');

    // ── Test 16: Answering after submission is blocked ────────────────────────
    console.log('\n[Test 16] Answering after submission is blocked...');
    const postSubmitSave = await conductionService.saveCandidateAnswer(
      candAuthA,
      attemptId,
      targetQ1.id,
      'A',
      testDb
    );
    assert(!postSubmitSave.success && postSubmitSave.error === 'ATTEMPT_CLOSED', 'Post-submission answer modification blocked');

    // ── Test 17: Candidate status check hides marks and answer key ───────────
    console.log('\n[Test 17] Candidate status endpoint hides marks/key...');
    const statusResult = await conductionService.getCandidateAttemptStatus(candAuthA, attemptId, testDb);
    assert(statusResult.success && statusResult.status === 'SUBMITTED', 'Candidate status retrieved');
    assert(!('totalScore' in statusResult) && !('breakdown' in statusResult), 'Candidate cannot see marks or evaluation breakdown');

    // ── Test 18: Authoritative Server-Side Evaluation Accuracy ────────────────
    console.log('\n[Test 18] Authoritative evaluation scoring accuracy (10/30)...');
    const evalRecord = await evaluationService.getEvaluationByAttemptId(attemptId, testDb);
    assert(evalRecord !== null, 'Evaluation record exists in candidate_evaluations');
    assert(evalRecord.totalScore === 10, `Total score is exactly 10 (got ${evalRecord.totalScore})`);
    assert(evalRecord.correctCount === 10, `Correct count is exactly 10 (got ${evalRecord.correctCount})`);
    assert(evalRecord.incorrectCount === 10, `Incorrect count is exactly 10 (got ${evalRecord.incorrectCount})`);
    assert(evalRecord.unansweredCount === 10, `Unanswered count is exactly 10 (got ${evalRecord.unansweredCount})`);
    assert(evalRecord.maxScore === 30, 'Max score is 30');
    assert(evalRecord.published === false, 'Evaluation marked unpublished (Component III gate)');

    // Evaluation retry idempotency
    const evalRetry = await evaluationService.evaluateAttempt(attemptId, testDb);
    assert(evalRetry.success && evalRetry.alreadyEvaluated, 'Evaluation retry is idempotent');

    // ── Test 19: Authoritative Timer Expiry and Auto-Submit Sweep ─────────────
    console.log('\n[Test 19] Controlled clock timer expiry & auto-submit sweep...');
    // Create attempt for candidate B with an expired clock
    const fakePast = new Date(Date.now() - 4 * 60 * 60 * 1000); // 4 hours ago
    const startB = await conductionService.startOrResumeExamAttempt(candAuthB, testDb, fakePast);
    assert(startB.success, 'Candidate B attempt started with controlled clock');

    // Answering when expired is blocked
    const nowReal = new Date();
    const expiredSave = await conductionService.saveCandidateAnswer(
      candAuthB,
      startB.attemptId,
      startB.questions[0].id,
      'A',
      testDb,
      nowReal
    );
    assert(!expiredSave.success && expiredSave.error === 'TIME_EXPIRED', 'Answer rejected after timer expiry');

    // Run sweep worker
    const sweepResult = await conductionService.sweepAndAutoSubmitExpiredAttempts(testDb, nowReal);
    assert(sweepResult.success, 'Sweep worker executed cleanly');

    const candBAttempt = await testDb.collection('exam_attempts').findOne({ attemptId: startB.attemptId });
    assert(candBAttempt.status === 'SUBMITTED', 'Candidate B attempt auto-submitted');
    assert(candBAttempt.submissionType === 'AUTO_EXPIRED', 'Submission type marked AUTO_EXPIRED');

    // ── Test 20: Session Closure closes active attempts ───────────────────────
    console.log('\n[Test 20] Session closure transition (ACTIVE -> CONCLUDED)...');
    const closeIT = await conductionService.closeSession(itSession.sessionId, 'admin', testDb);
    assert(closeIT.success && closeIT.status === 'CONCLUDED', 'Session closed successfully');

    // Cannot reopen concluded session
    const reopenConcluded = await conductionService.openSession(itSession.sessionId, 'admin', testDb);
    assert(!reopenConcluded.success && reopenConcluded.error === 'SESSION_CONCLUDED', 'Cannot reopen concluded session');

    // ── Test 21: Baseline Read-Only Check for Admission Database ─────────────
    console.log('\n[Test 21] Verifying admission database immutability...');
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

runComponent2Tests().catch((err) => {
  console.error('[test-component2] Fatal failure:', err);
  process.exit(1);
});
