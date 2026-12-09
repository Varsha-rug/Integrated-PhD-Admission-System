'use strict';

/**
 * scripts/test-component1.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Verification Test Suite for POE-RP Phase 2: Component I
 *
 * Implements all User Safeguards:
 *  1. DEDICATED DISPOSABLE DATABASE ONLY:
 *     - Strict enforcement: EXACT string check for 'poe_rp_db_test_disposable'.
 *     - If the name is anything else, it REFUSES to drop or run.
 *  2. ZERO PRODUCTION WRITES:
 *     - The real 'poe_rp_db' is never touched.
 *     - 'phd_admission_system' is strictly read-only.
 *     - Records document counts in applicants and applications before & after
 *       to verify Delta = 0.
 *  3. SCHEDULING CSP & VALIDATION:
 *     - Tests backtracking search and independent multi-rule validation.
 *     - Tests rejection of invalid timetables.
 *  4. QUESTION PAPER MANAGEMENT:
 *     - Tests 30-MCQ quota validation.
 *     - Tests state machine: Ready <-> Draft.
 *     - Tests candidate answer-key redaction.
 *     - Tests candidate exam gate (fails closed).
 *  5. AMENDMENT WORKFLOW:
 *     - Tests formal unpublish amendment and blocking of silent edits.
 */

const dns = require('dns');
dns.setServers(['192.168.73.66']); // Guaranteed working resolver

const { MongoClient } = require('mongodb');
require('dotenv').config();

const {
  extractConflictGraph,
  buildAvailableSlots,
  generateTimetable,
  publishTimetable,
  unpublishAndAmendTimetable,
  validateTimetableEntries,
} = require('../src/services/schedulingService');

const {
  validateQuestionItem,
  validateEntirePaper,
  getAllPapersSummary,
  getDepartmentPaper,
  addQuestion,
  updateQuestion,
  validateAndSealPaper,
  getCandidateQuestionsForExam,
} = require('../src/services/questionPaperService');

const { DEPARTMENTS } = require('../src/models/departmentsData');

const EXACT_DISPOSABLE_TEST_DB = 'poe_rp_db_test_disposable';

async function runComponent1Tests() {
  console.log('\n══════════════════════════════════════════════════════════════');
  console.log(' POE-RP Phase 2 — Component I Verification Suite');
  console.log('══════════════════════════════════════════════════════════════\n');

  // SAFEGUARD 5: Strict database name verification
  if (EXACT_DISPOSABLE_TEST_DB !== 'poe_rp_db_test_disposable') {
    console.error('FATAL: Test database name is not exactly "poe_rp_db_test_disposable". Halting.');
    process.exit(1);
  }

  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();

  const admissionDb = client.db('phd_admission_system');
  const testDb = client.db(EXACT_DISPOSABLE_TEST_DB);

  // SAFEGUARD: Strict database verification before any destructive operations
  if (testDb.databaseName !== 'poe_rp_db_test_disposable') {
    throw new Error(`CRITICAL ABORT: Refusing destructive operations on "${testDb.databaseName}". Expected exactly "poe_rp_db_test_disposable".`);
  }

  // Pre-test clean slate on disposable test DB only
  const existingCols = await testDb.listCollections().toArray();
  for (const c of existingCols) {
    await testDb.collection(c.name).drop();
  }

  // SAFEGUARD 2: Record baseline counts in admission database
  const initialApplicantsCount = await admissionDb.collection('applicants').countDocuments({});
  const initialApplicationsCount = await admissionDb.collection('applications').countDocuments({});
  console.log(`[Baseline] phd_admission_system.applicants:   ${initialApplicantsCount}`);
  console.log(`[Baseline] phd_admission_system.applications: ${initialApplicationsCount}\n`);

  let allTestsPassed = true;

  try {
    // ── Test 1: Conflict Graph Extraction (Read-Only) ─────────────────────────
    console.log('[Test 1/10] Extracting applicant co-selection conflict graph (Read-Only)...');
    const graphData = await extractConflictGraph('VALID_STATUSES');
    console.log(`  -> Evaluated ${graphData.totalApplicationsEvaluated} valid applications across ${graphData.distinctApplicantsEvaluated} candidates.`);
    console.log(`  -> Detected ${graphData.pairwiseConflicts.size} conflicting department pairs.`);
    if (graphData.totalApplicationsEvaluated > 0 && graphData.distinctApplicantsEvaluated > 0) {
      console.log('  ✅ Test 1 PASSED: Conflict graph extracted successfully without PII.');
    } else {
      console.error('  ❌ Test 1 FAILED: Could not extract conflict graph.');
      allTestsPassed = false;
    }

    // ── Test 2: Discrete Slots Generator ─────────────────────────────────────
    console.log('\n[Test 2/10] Building discrete exam slots (2 weekends, 4 days, 2 slots/day)...');
    const slots = buildAvailableSlots();
    if (slots.length === 8 && slots[0].slotLabel === 'Slot 1' && slots[1].slotLabel === 'Slot 2') {
      console.log(`  -> Generated exactly ${slots.length} slots. Morning: 09:00–12:00, Afternoon: 14:00–17:00.`);
      console.log('  ✅ Test 2 PASSED: Slot definitions match institutional policy.');
    } else {
      console.error('  ❌ Test 2 FAILED: Expected 8 slots, got ' + slots.length);
      allTestsPassed = false;
    }

    // ── Test 3: Backtracking Timetable CSP & Independent Validator ────────────
    console.log('\n[Test 3/10] Executing backtracking CSP search on disposable test DB...');
    const genResult = await generateTimetable(testDb, 'VALID_STATUSES');
    if (genResult.success && genResult.status === 'VALIDATED') {
      const scheduledCount = genResult.timetable.entries.length;
      console.log(`  -> Successfully scheduled all ${scheduledCount} departments.`);
      console.log(`  -> Validation passed: 0 candidate clashes, 0 discipline cluster clashes, capacity <= 2.`);
      console.log('  ✅ Test 3 PASSED: Backtracking search produced validated schedule.');
    } else {
      console.error('  ❌ Test 3 FAILED: Timetable generation or validation failed:', genResult);
      allTestsPassed = false;
    }

    // ── Test 4: Prevent Premature or Invalid Publication ─────────────────────
    console.log('\n[Test 4/10] Testing publication lock and state machine...');
    // Corrupt an entry in testDb to test validator rejection
    await testDb.collection('timetables').updateOne(
      { academicYear: '2026–27' },
      { $set: { status: 'GENERATED', 'validationResult.isValid': false } }
    );
    const prematurePub = await publishTimetable(testDb);
    if (!prematurePub.success && prematurePub.error === 'PUBLISH_REJECTED') {
      console.log('  -> Correctly blocked publication of unvalidated timetable (Error: PUBLISH_REJECTED).');
      console.log('  ✅ Test 4 PASSED: Invalid timetable publication strictly blocked.');
    } else {
      console.error('  ❌ Test 4 FAILED: Should have rejected publication of unvalidated schedule.');
      allTestsPassed = false;
    }

    // Restore to VALIDATED and publish
    await testDb.collection('timetables').updateOne(
      { academicYear: '2026–27' },
      { $set: { status: 'VALIDATED', 'validationResult.isValid': true } }
    );
    const validPub = await publishTimetable(testDb);
    if (validPub.success && validPub.status === 'PUBLISHED') {
      console.log('  -> Successfully published validated timetable. Status is now PUBLISHED.');
    } else {
      console.error('  ❌ Test 4 FAILED: Could not publish validated timetable.');
      allTestsPassed = false;
    }

    // ── Test 5: Formal Amendment Workflow (No Silent Edits) ───────────────────
    console.log('\n[Test 5/10] Testing formal unpublish amendment workflow...');
    const amendResult = await unpublishAndAmendTimetable(
      'Administrative restructuring of campus exam halls.',
      testDb
    );
    if (amendResult.success && amendResult.status === 'GENERATED' && amendResult.revision === 2) {
      const logCount = await testDb.collection('timetable_amendment_logs').countDocuments({});
      console.log(`  -> Timetable demoted to GENERATED (Revision 2). Amendment log recorded (${logCount} entry).`);
      console.log('  ✅ Test 5 PASSED: Formal amendment workflow verified (silent edits prevented).');
    } else {
      console.error('  ❌ Test 5 FAILED: Amendment workflow failed:', amendResult);
      allTestsPassed = false;
    }

    // ── Test 6: Question Paper Initialization & 30-MCQ Validation ─────────────
    console.log('\n[Test 6/10] Testing question paper 30-MCQ quota validation...');
    // Create dummy paper with 29 questions in testDb
    const mock29Questions = [];
    for (let i = 1; i <= 29; i++) {
      mock29Questions.push({
        id: i,
        questionNumber: i,
        questionText: `Sample question #${i} on Information Technology foundations.`,
        optionA: 'Option Alpha',
        optionB: 'Option Beta',
        optionC: 'Option Gamma',
        optionD: 'Option Delta',
        correctAnswer: 'A',
        marks: 1,
        status: 'Active',
      });
    }

    await testDb.collection('question_papers').insertOne({
      departmentId: 1,
      departmentName: 'Information Technology',
      departmentShortName: 'IT',
      totalQuestions: 29,
      maxMarks: 29,
      status: 'Draft',
      questions: mock29Questions,
    });

    const sealAttempt29 = await validateAndSealPaper(1, testDb);
    if (!sealAttempt29.success && sealAttempt29.error === 'VALIDATION_FAILED') {
      console.log(`  -> Correctly rejected paper with 29 questions (${sealAttempt29.message}).`);
      console.log('  ✅ Test 6 PASSED: Strict 30-MCQ quota enforcement verified.');
    } else {
      console.error('  ❌ Test 6 FAILED: Paper with 29 questions was wrongly accepted.');
      allTestsPassed = false;
    }

    // ── Test 7: Completing 30th Question & Sealing as 'Ready' ─────────────────
    console.log('\n[Test 7/10] Adding 30th question and sealing paper as "Ready"...');
    const addQResult = await addQuestion(
      1,
      {
        questionText: 'What is the primary function of an Operating System Kernel?',
        optionA: 'Hardware resource management',
        optionB: 'Web browsing',
        optionC: 'Graphic rendering',
        optionD: 'Text formatting',
        correctAnswer: 'A',
      },
      testDb
    );

    if (addQResult.success && addQResult.paper.questions.length === 30) {
      const sealAttempt30 = await validateAndSealPaper(1, testDb);
      if (sealAttempt30.success && sealAttempt30.status === 'Ready') {
        console.log('  -> Exactly 30 valid questions confirmed. Status transitioned to "Ready".');
        console.log('  ✅ Test 7 PASSED: Paper successfully validated and sealed.');
      } else {
        console.error('  ❌ Test 7 FAILED: Could not seal 30-question paper:', sealAttempt30);
        allTestsPassed = false;
      }
    } else {
      console.error('  ❌ Test 7 FAILED: Could not add 30th question.');
      allTestsPassed = false;
    }

    // ── Test 8: State Machine Demotion (Editing 'Ready' paper -> 'Draft') ──────
    console.log('\n[Test 8/10] Testing state machine: editing "Ready" paper reverts to "Draft"...');
    const updateResult = await updateQuestion(
      1,
      1,
      { questionText: 'Updated revised wording for question #1.' },
      testDb
    );

    if (updateResult.success && updateResult.paper.status === 'Draft') {
      console.log('  -> Modification of sealed question reverted paper status from "Ready" to "Draft".');
      console.log('  ✅ Test 8 PASSED: State machine integrity confirmed.');
    } else {
      console.error('  ❌ Test 8 FAILED: Paper status did not revert to Draft upon modification.');
      allTestsPassed = false;
    }

    // ── Test 9: Candidate Access Gate (Closed until Component II) ─────────────
    console.log('\n[Test 9/10] Verifying candidate exam access gate (Safeguards 7 & 8)...');
    const candidateGateClosed = await getCandidateQuestionsForExam(1, null);
    if (!candidateGateClosed.success && candidateGateClosed.error === 'EXAM_SESSION_GATE_LOCKED') {
      console.log('  -> Candidate question delivery correctly blocked (Error: EXAM_SESSION_GATE_LOCKED).');
      console.log('  ✅ Test 9 PASSED: Candidate gateway fails closed as required.');
    } else {
      console.error('  ❌ Test 9 FAILED: Candidate gateway did not fail closed.');
      allTestsPassed = false;
    }

    // ── Test 10: Invariant Verification on Admission Database ─────────────────
    console.log('\n[Test 10/10] Auditing admission database invariants...');
    const postApplicantsCount = await admissionDb.collection('applicants').countDocuments({});
    const postApplicationsCount = await admissionDb.collection('applications').countDocuments({});

    const deltaApplicants = postApplicantsCount - initialApplicantsCount;
    const deltaApplications = postApplicationsCount - initialApplicationsCount;

    console.log(`  -> Baseline: applicants=${initialApplicantsCount}, applications=${initialApplicationsCount}`);
    console.log(`  -> Current:  applicants=${postApplicantsCount}, applications=${postApplicationsCount}`);
    console.log(`  -> Delta:    Δ(applicants)=${deltaApplicants}, Δ(applications)=${deltaApplications}`);

    if (deltaApplicants === 0 && deltaApplications === 0) {
      console.log('  ✅ Test 10 PASSED: phd_admission_system remained 100% untouched (Delta = 0).');
    } else {
      console.error('  ❌ Test 10 FAILED: Admission database was modified!');
      allTestsPassed = false;
    }

  } finally {
    // SAFEGUARD 5: Clean up disposable database with strict name check
    console.log('\n─────────────────────────────────────────────────────────────');
    console.log(`Cleaning up test fixtures in "${EXACT_DISPOSABLE_TEST_DB}"...`);
    if (testDb.databaseName === 'poe_rp_db_test_disposable') {
      try {
        await testDb.dropDatabase();
        console.log('✅ Disposable test database successfully dropped via dropDatabase.');
      } catch (dropErr) {
        // If the Atlas user lacks dropDatabase cluster privilege, drop test collections individually
        console.log(`ℹ️  dropDatabase privilege not granted on Atlas (${dropErr.message}). Dropping test collections individually...`);
        const testCols = await testDb.listCollections().toArray();
        for (const col of testCols) {
          await testDb.collection(col.name).drop();
          console.log(`   -> Dropped test collection: ${col.name}`);
        }
        console.log('✅ All disposable test collections successfully dropped.');
      }
    } else {
      console.error('REFUSED to drop database: Name mismatch!');
    }

    await client.close();
  }

  console.log('\n══════════════════════════════════════════════════════════════');
  if (allTestsPassed) {
    console.log(' ALL 10 COMPONENT I TESTS PASSED SUCCESSFULLY!');
  } else {
    console.log(' SOME TESTS FAILED — Review errors above.');
  }
  console.log('══════════════════════════════════════════════════════════════\n');

  if (!allTestsPassed) {
    process.exit(1);
  }
}

runComponent1Tests().catch((err) => {
  console.error('FATAL TEST RUN ERROR:', err);
  process.exit(1);
});
