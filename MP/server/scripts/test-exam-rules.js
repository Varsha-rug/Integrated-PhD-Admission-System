'use strict';

/**
 * scripts/test-exam-rules.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Comprehensive Test Suite for Updated Entrance-Test Examination Rules:
 *
 * Rules Verified:
 *  1. Total: 100 MCQs, 150 marks, 3 hours (180 minutes).
 *  2. Section A: English & Analytical Skills (50 questions × 1 mark = 50 marks).
 *  3. Section B: Discipline-Specific (50 questions × 2 marks = 100 marks).
 *     Matches national-level eligibility tests (GATE / CSIR-NET / UGC-NET standard).
 *  4. One common question paper per discipline across all 13 departments.
 *  5. Candidates in the same discipline receive the identical questions, randomized in order.
 *  6. Accurate evaluation: Section A = 1 mark each, Section B = 2 marks each, no negative marking.
 *  7. Result processing & bounds [0, 150], percentage = (score / 150) * 100.
 *  8. PDF rendering: Consolidated report and Scorecard PDF (/150, 100 MCQs).
 *  9. Read-only safety of phd_admission_system.eligible_candidates and preservation of accounts.
 */

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { getPoeRpDb } = require('../src/config/db');
const { DEPARTMENTS } = require('../src/models/departmentsData');
const questionPaperService = require('../src/services/questionPaperService');
const conductionService = require('../src/services/conductionService');
const evaluationService = require('../src/services/evaluationService');
const verificationService = require('../src/services/verificationService');
const resultService = require('../src/services/resultService');
const pdfService = require('../src/services/pdfService');

let passedTests = 0;
let failedTests = 0;

function assert(condition, testName, details = '') {
  if (condition) {
    passedTests++;
    console.log(`  ✓ PASS: ${testName}`);
  } else {
    failedTests++;
    console.error(`  ✗ FAIL: ${testName} ${details ? '(' + details + ')' : ''}`);
  }
}

async function runTestSuite() {
  console.log('\n========================================================================');
  console.log('POE-RP ENTRANCE-TEST EXAMINATION RULES VERIFICATION SUITE');
  console.log('========================================================================\n');

  const db = await getPoeRpDb();

  // ───────────────────────────────────────────────────────────────────────────
  // TEST GROUP 1: SEEDING & QUESTION PAPER MANAGEMENT
  // ───────────────────────────────────────────────────────────────────────────
  console.log('--- Test Group 1: Question Paper Quotas, Breakdown & 13 Disciplines ---');

  // Seed default question papers
  await questionPaperService.seedDefaultQuestionPapers(db);

  const summary = await questionPaperService.getAllPapersSummary(db);
  assert(summary.length === 13, 'All 13 Ph.D. departments represented in summary');

  for (const dept of DEPARTMENTS) {
    const paper = await questionPaperService.getDepartmentPaper(dept.id, db);
    assert(paper !== null, `Department ${dept.shortName} (${dept.id}) paper exists`);
    assert(paper.totalQuestions === 100, `Department ${dept.shortName} has exactly 100 MCQs`, `found ${paper.totalQuestions}`);
    assert(paper.maxMarks === 150, `Department ${dept.shortName} has exactly 150 max marks`, `found ${paper.maxMarks}`);
    assert(paper.status === 'Ready', `Department ${dept.shortName} paper certified as Ready`);

    // Verify Section A: Questions 1 to 50
    const secA = paper.questions.slice(0, 50);
    const secAAll1Mark = secA.every((q) => Number(q.marks) === 1 && q.section === 'SECTION_A');
    assert(secAAll1Mark, `Department ${dept.shortName}: Section A has exactly 50 Qs @ 1 Mark (50 Marks)`);

    // Verify Section B: Questions 51 to 100
    const secB = paper.questions.slice(50, 100);
    const secBAll2Marks = secB.every((q) => Number(q.marks) === 2 && q.section === 'SECTION_B');
    assert(secBAll2Marks, `Department ${dept.shortName}: Section B has exactly 50 Qs @ 2 Marks (100 Marks)`);

    // Verify all 100 questions have 4 options and valid answer key
    const allValidOptions = paper.questions.every((q) => q.optionA && q.optionB && q.optionC && q.optionD && ['A', 'B', 'C', 'D'].includes(q.correctAnswer));
    assert(allValidOptions, `Department ${dept.shortName}: All 100 MCQs have 4 complete options & valid answer key`);
  }

  // Test State Machine: Editing reverts to Draft; Validate restores Ready
  const itDept = DEPARTMENTS.find((d) => d.shortName === 'IT');
  const updateRes = await questionPaperService.updateQuestion(itDept.id, 1, {
    questionText: "Updated: Choose the word most nearly OPPOSITE in meaning to 'EPHEMERAL':"
  }, db);
  assert(updateRes.success === true, 'Update question successfully performed');
  assert(updateRes.paper.status === 'Draft', "Editing a 'Ready' paper immediately reverts status to 'Draft'");

  const sealRes = await questionPaperService.validateAndSealPaper(itDept.id, db);
  assert(sealRes.success === true && sealRes.status === 'Ready', "Validation and sealing successfully transitions paper back to 'Ready'");

  // ───────────────────────────────────────────────────────────────────────────
  // TEST GROUP 2: CANDIDATE EXAM CONDUCTION & QUESTION ORDER RANDOMIZATION
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test Group 2: Conduction, Session Lifecycle & Candidate Randomization ---');

  // Initialize and open IT session for testing
  const initRes = await conductionService.initializeSessionsFromTimetable('admin', db);
  assert(initRes.success === true, 'Conduction sessions initialized from published timetable');

  const allSessions = await conductionService.getAllSessions(db);
  const itSession = allSessions.find((s) => s.departmentShortName === 'IT') || allSessions[0];
  assert(itSession !== undefined, 'Found IT examination session');
  assert(itSession.totalQuestions === 100, 'Session configured for 100 questions');
  assert(itSession.durationMinutes === 180, 'Session configured for 180 minutes (3 hours)');

  // Open the session
  if (itSession.status !== 'ACTIVE') {
    const openRes = await conductionService.openSession(itSession.sessionId, 'admin', db);
    assert(openRes.success === true, `Examination session ${itSession.sessionId} opened successfully`);
  }

  // Simulate two distinct candidates starting exam in the same discipline (IT)
  const candidate1Auth = { sub: 'TESTCAND001', departmentCode: 'IT', authorizedDepts: ['IT'] };
  const candidate2Auth = { sub: 'TESTCAND002', departmentCode: 'IT', authorizedDepts: ['IT'] };

  // Remove any previous test attempts for clean test
  await db.collection('exam_attempts').deleteMany({ candidateAppId: { $in: ['TESTCAND001', 'TESTCAND002'] } });
  await db.collection('candidate_evaluations').deleteMany({ candidateAppId: { $in: ['TESTCAND001', 'TESTCAND002'] } });

  const attempt1 = await conductionService.startOrResumeExamAttempt(candidate1Auth, db);
  const attempt2 = await conductionService.startOrResumeExamAttempt(candidate2Auth, db);

  assert(attempt1.success === true && attempt2.success === true, 'Both candidates successfully started exam attempt');
  assert(attempt1.totalQuestions === 100 && attempt2.totalQuestions === 100, 'Both candidate attempts contain exactly 100 MCQs');

  // Verify answer key redaction: neither candidate has correctAnswer in their questions
  const hasNoKeys1 = attempt1.questions.every((q) => q.correctAnswer === undefined);
  const hasNoKeys2 = attempt2.questions.every((q) => q.correctAnswer === undefined);
  assert(hasNoKeys1 && hasNoKeys2, 'Answer keys are strictly redacted from candidate-facing attempt payloads');

  // Verify questions set: Both candidates receive identical questions from the common paper
  const cand1OriginalIds = new Set(attempt1.questions.map((q) => q.originalQuestionId));
  const cand2OriginalIds = new Set(attempt2.questions.map((q) => q.originalQuestionId));
  assert(cand1OriginalIds.size === 100 && cand2OriginalIds.size === 100, 'Both candidates have 100 unique original question IDs');

  let identicalSet = true;
  for (const id of cand1OriginalIds) {
    if (!cand2OriginalIds.has(id)) {
      identicalSet = false;
      break;
    }
  }
  assert(identicalSet, 'Both candidates in the discipline received the EXACT SAME 100 questions');

  // Verify randomization: Question order is randomized between the two candidates
  const cand1Order = attempt1.questions.map((q) => q.originalQuestionId);
  const cand2Order = attempt2.questions.map((q) => q.originalQuestionId);
  const isOrderDifferent = cand1Order.some((id, idx) => id !== cand2Order[idx]);
  assert(isOrderDifferent, 'Question order is uniquely randomized for each candidate');

  // ───────────────────────────────────────────────────────────────────────────
  // TEST GROUP 3: ANSWER SAVING & AUTOMATED EVALUATION WITH 150 MARKS SCHEME
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test Group 3: Accurate Scoring (Section A @ 1M, Section B @ 2M, No Negative Marking) ---');

  // Candidate 1 answers:
  // - 40 questions in Section A correctly (40 x 1 = 40 marks)
  // - 10 questions in Section A incorrectly (0 marks)
  // - 30 questions in Section B correctly (30 x 2 = 60 marks)
  // - 20 questions in Section B incorrectly (0 marks)
  // Total Expected Score = 40 + 60 = 100 / 150 Marks.
  const authoritativePaper = await db.collection('question_papers').findOne({ departmentId: itDept.id });
  const keyMap = new Map(authoritativePaper.questions.map((q) => [q.id, q.correctAnswer]));

  let expectedSectionAScore = 0;
  let expectedSectionBScore = 0;
  let secACount = 0;
  let secBCount = 0;

  for (const q of attempt1.questions) {
    const origId = q.originalQuestionId;
    const correctOpt = keyMap.get(origId);
    const wrongOpt = correctOpt === 'A' ? 'B' : 'A';

    if (origId <= 50) {
      // Section A
      secACount++;
      if (secACount <= 40) {
        await conductionService.saveCandidateAnswer(candidate1Auth, attempt1.attemptId, q.id, correctOpt, db);
        expectedSectionAScore += 1;
      } else {
        await conductionService.saveCandidateAnswer(candidate1Auth, attempt1.attemptId, q.id, wrongOpt, db);
        // Wrong answer: 0 marks (No negative marking)
      }
    } else {
      // Section B
      secBCount++;
      if (secBCount <= 30) {
        await conductionService.saveCandidateAnswer(candidate1Auth, attempt1.attemptId, q.id, correctOpt, db);
        expectedSectionBScore += 2;
      } else {
        await conductionService.saveCandidateAnswer(candidate1Auth, attempt1.attemptId, q.id, wrongOpt, db);
        // Wrong answer: 0 marks (No negative marking)
      }
    }
  }

  const expectedTotalScore = expectedSectionAScore + expectedSectionBScore; // 40 + 60 = 100
  assert(expectedTotalScore === 100, 'Test setup calculated expected total score = 100 (40 x 1M + 30 x 2M)');

  // Submit attempt 1
  const submitRes = await conductionService.submitAttempt(attempt1.attemptId, 'MANUAL', new Date(), db);
  assert(submitRes.success === true, 'Candidate 1 submitted attempt successfully');
  assert(submitRes.evaluationTriggered === true, 'Automated background evaluation triggered upon submission');

  // Retrieve evaluation record
  const evalRecord = await evaluationService.getEvaluationByAttemptId(attempt1.attemptId, db);
  assert(evalRecord !== null, 'Evaluation record retrieved from database');
  assert(evalRecord.totalQuestions === 100, 'Evaluation total questions = 100');
  assert(evalRecord.maxScore === 150, 'Evaluation max score = 150');
  assert(evalRecord.totalScore === expectedTotalScore, `Accurate total score: ${evalRecord.totalScore} === ${expectedTotalScore}`);
  assert(evalRecord.sectionA.score === 40, `Section A score: ${evalRecord.sectionA.score} === 40 (40 Qs x 1 Mark)`);
  assert(evalRecord.sectionB.score === 60, `Section B score: ${evalRecord.sectionB.score} === 60 (30 Qs x 2 Marks)`);
  assert(evalRecord.correctCount === 70, `Total correct count: ${evalRecord.correctCount} (40 Sec A + 30 Sec B)`);
  assert(evalRecord.incorrectCount === 30, `Total incorrect count: ${evalRecord.incorrectCount} (10 Sec A + 20 Sec B)`);

  // Verify Candidate 2 Perfect Score (100 / 100 correct = 150 Marks)
  for (const q of attempt2.questions) {
    const origId = q.originalQuestionId;
    const correctOpt = keyMap.get(origId);
    await conductionService.saveCandidateAnswer(candidate2Auth, attempt2.attemptId, q.id, correctOpt, db);
  }
  await conductionService.submitAttempt(attempt2.attemptId, 'MANUAL', new Date(), db);
  const evalRecord2 = await evaluationService.getEvaluationByAttemptId(attempt2.attemptId, db);
  assert(evalRecord2.totalScore === 150, `Candidate 2 perfect score: ${evalRecord2.totalScore} / 150 Marks`);
  assert(evalRecord2.sectionA.score === 50, `Candidate 2 Section A: 50 / 50 Marks`);
  assert(evalRecord2.sectionB.score === 100, `Candidate 2 Section B: 100 / 100 Marks`);

  // ───────────────────────────────────────────────────────────────────────────
  // TEST GROUP 4: VERIFICATION & RESULT PROCESSING
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test Group 4: Verification, Score Bounds & Result Processing ---');

  // Verify Candidate 1 evaluation
  const verifyRes = await verificationService.verifyEvaluation(evalRecord.evaluationId, 'admin', 'Consistent with key', db);
  assert(verifyRes.success === true, 'Evaluation verified successfully against authoritative 100-MCQ paper');
  assert(verifyRes.score === 100, 'Verified score matches 100 / 150');

  // Verify Candidate 2 evaluation
  await verificationService.verifyEvaluation(evalRecord2.evaluationId, 'admin', 'Consistent with key', db);

  // Process results
  // Clean prior test result records
  await db.collection('examination_results').deleteMany({ candidateAppId: { $in: ['TESTCAND001', 'TESTCAND002'] } });

  const processRes = await resultService.processExaminationResults('admin', db);
  assert(processRes.success === true, 'Results processed from verified evaluations');

  const result1 = await db.collection('examination_results').findOne({ candidateAppId: 'TESTCAND001' });
  assert(result1 !== null, 'Candidate 1 result record created');
  assert(result1.totalQuestions === 100, 'Result record total questions = 100');
  assert(result1.maxScore === 150, 'Result record max score = 150');
  assert(result1.totalScore === 100, 'Result record total score = 100');
  const expectedPercentage = (100 / 150) * 100; // 66.6666...%
  assert(Math.abs(result1.percentage - expectedPercentage) < 0.001, `Result percentage accurate: ${result1.percentage.toFixed(2)}% === 66.67%`);

  const result2 = await db.collection('examination_results').findOne({ candidateAppId: 'TESTCAND002' });
  assert(result2.totalScore === 150, 'Candidate 2 result total score = 150');
  assert(Math.abs(result2.percentage - 100.0) < 0.001, 'Candidate 2 percentage = 100.00%');

  // ───────────────────────────────────────────────────────────────────────────
  // TEST GROUP 5: PDF SERVICE OUTPUT (100 MCQs, 150 MARKS)
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test Group 5: PDF Generation (/150 Marks, 100 MCQs) ---');

  const consolidatedPdfBuffer = await pdfService.generateConsolidatedResultPdf({
    academicYear: '2026–27',
    publishedAt: new Date(),
    totalProcessed: 2,
    departmentSummaries: [{ departmentId: itDept.id, name: 'IT' }],
    results: [result1, result2],
  });
  assert(Buffer.isBuffer(consolidatedPdfBuffer) && consolidatedPdfBuffer.length > 1000, 'Consolidated Results PDF generated as valid binary stream');

  const scorecardPdfBuffer = await pdfService.generateCandidateScorecardPdf(result1);
  assert(Buffer.isBuffer(scorecardPdfBuffer) && scorecardPdfBuffer.length > 1000, 'Candidate Scorecard PDF generated as valid binary stream');

  // ───────────────────────────────────────────────────────────────────────────
  // TEST GROUP 6: DATA PRESERVATION & SAFETY CONSTRAINTS
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test Group 6: Safety, Read-Only & Data Preservation ---');

  // Clean up disposable test records
  await db.collection('exam_attempts').deleteMany({ candidateAppId: { $in: ['TESTCAND001', 'TESTCAND002'] } });
  await db.collection('candidate_evaluations').deleteMany({ candidateAppId: { $in: ['TESTCAND001', 'TESTCAND002'] } });
  await db.collection('examination_results').deleteMany({ candidateAppId: { $in: ['TESTCAND001', 'TESTCAND002'] } });

  // Verify candidate accounts
  const accountCount = await db.collection('candidate_accounts').countDocuments();
  assert(accountCount === 52, `Candidate accounts preserved: exactly 52 accounts (found ${accountCount})`);

  // Verify hall tickets
  const ticketCount = await db.collection('hall_tickets').countDocuments();
  assert(ticketCount === 69, `Hall tickets preserved: exactly 69 tickets (found ${ticketCount})`);

  // Verify timetable
  const timetable = await db.collection('timetables').findOne({ academicYear: '2026–27' }, { sort: { revision: -1 } });
  assert(timetable && timetable.status === 'PUBLISHED', 'Timetable remains intact and PUBLISHED');

  // Verify read-only external database
  const client = db.client;
  const externalDb = client.db('phd_admission_system');
  const eligibleCount = await externalDb.collection('eligible_candidates').countDocuments();
  assert(eligibleCount === 69, `phd_admission_system.eligible_candidates strictly preserved (69 candidate rows)`);

  console.log('\n========================================================================');
  console.log(`TEST RESULTS: ${passedTests} PASSED, ${failedTests} FAILED`);
  console.log('========================================================================\n');

  if (failedTests > 0) {
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error('Test Suite encountered an unexpected error:', err);
  process.exit(1);
});
