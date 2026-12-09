'use strict';

process.env.USE_LOCAL_DB = 'true';
const assert = require('assert');
const path = require('path');
const dotenv = require('dotenv');
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const { getPoeRpDb } = require('../src/config/db');
const conductionController = require('../src/controllers/conductionController');
const conductionService = require('../src/services/conductionService');
const verificationService = require('../src/services/verificationService');
const distributionService = require('../src/services/distributionService');

async function runTest() {
  console.log('=== Testing Candidate Test Attendance, Submission & Evaluation ===');
  const db = await getPoeRpDb();

  // 1. Prepare an active session for Information Technology (IT - dept 1)
  const deptCode = 'IT';
  await db.collection('question_papers').updateOne(
    { departmentShortName: deptCode },
    { $set: { status: 'Ready', workflowState: 'FORWARDED_TO_DEPARTMENTS' } }
  );

  const testSessionId = 'SES-2026-10-31-SaturdayFN-D1';
  await db.collection('exam_sessions').updateOne(
    { sessionId: testSessionId },
    {
      $set: {
        sessionId: testSessionId,
        departmentId: 1,
        departmentShortName: 'IT',
        departmentName: 'Information Technology',
        status: 'ACTIVE',
        paperStatus: 'Ready',
        paperWorkflowState: 'FORWARDED_TO_DEPARTMENTS',
      }
    },
    { upsert: true }
  );

  // 2. Candidate attends test (New candidate test ID)
  const candidateAppId = 'PHD2026NEW99';
  const candidateAuth = {
    sub: candidateAppId,
    role: 'candidate',
    departmentCode: 'IT',
    departmentShortName: 'IT',
    departmentId: 1,
  };

  // Ensure candidate account exists so candidate name is resolved
  await db.collection('candidate_accounts').updateOne(
    { appId: candidateAppId },
    {
      $set: {
        appId: candidateAppId,
        name: 'Sivaranjani M',
        email: 'sivaranjani.m@gmail.com',
        department: 'Information Technology',
        departmentCode: 'IT',
        departmentId: 1,
        eligibleExams: [{ departmentCode: 'IT', departmentName: 'Information Technology', departmentId: 1 }],
      }
    },
    { upsert: true }
  );

  // Helper for mock Express req/res
  function createMockRes() {
    return {
      statusCode: 200,
      body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(data) {
        this.body = data;
        return this;
      }
    };
  }

  // 3. Start Exam Attempt
  console.log('\n--- Step 1: Candidate Starts Exam ---');
  const startReq = {
    body: { sessionId: testSessionId },
    auth: candidateAuth,
  };
  const startRes = createMockRes();
  await conductionController.startAttempt(startReq, startRes);

  assert.strictEqual(startRes.statusCode, 200, `startAttempt returned ${startRes.statusCode}`);
  assert(startRes.body.success, 'startAttempt should succeed');
  const attemptId = startRes.body.attemptId;
  assert(attemptId, 'attemptId must be generated');
  console.log('✔ Candidate started exam attempt:', attemptId);

  // 4. Save Candidate Answers (Single and Bulk)
  console.log('\n--- Step 2: Candidate Answers Questions ---');
  // Single answer save (as sent by studentExamApi.saveAnswer)
  const saveReq1 = {
    params: { attemptId },
    body: { questionId: 1, selectedOption: 'B' },
    auth: candidateAuth,
  };
  const saveRes1 = createMockRes();
  await conductionController.saveAnswers(saveReq1, saveRes1);
  if (saveRes1.statusCode !== 200) console.log('saveRes1 error body:', saveRes1.body);
  assert.strictEqual(saveRes1.statusCode, 200, 'Saving single answer should succeed');
  console.log('✔ Answer saved for Q1: B');

  // Bulk answer save (as sent by auto-sync)
  const saveReq2 = {
    params: { attemptId },
    body: {
      answers: {
        2: 'A',
        3: 'C',
        51: 'D',
        52: 'B',
      }
    },
    auth: candidateAuth,
  };
  const saveRes2 = createMockRes();
  await conductionController.saveAnswers(saveReq2, saveRes2);
  assert.strictEqual(saveRes2.statusCode, 200, 'Saving bulk answers should succeed');
  console.log('✔ Answers saved for Q2, Q3, Q51, Q52');

  // Verify answers in database
  const attemptInDb = await db.collection('exam_attempts').findOne({ attemptId });
  assert.strictEqual(attemptInDb.answers['1'], 'B', 'Q1 answer must be saved');
  assert.strictEqual(attemptInDb.answers['2'], 'A', 'Q2 answer must be saved');
  console.log('✔ Answers verified in exam_attempts DB:', attemptInDb.answers);

  // 5. Submit Examination
  console.log('\n--- Step 3: Candidate Submits Examination ---');
  const submitReq = {
    params: { attemptId },
    body: {
      answers: {
        ...attemptInDb.answers,
        5: 'A', // extra answered at submit time
      }
    },
    auth: candidateAuth,
  };
  const submitRes = createMockRes();
  await conductionController.submitAttempt(submitReq, submitRes);

  assert.strictEqual(submitRes.statusCode, 200, `submitAttempt returned ${submitRes.statusCode}`);
  assert(submitRes.body.success, 'submitAttempt should succeed');
  console.log('✔ Exam submitted successfully!');

  // Verify attempt is marked SUBMITTED
  const submittedAttempt = await db.collection('exam_attempts').findOne({ attemptId });
  assert.strictEqual(submittedAttempt.status, 'SUBMITTED', 'Attempt status must be SUBMITTED');
  assert(submittedAttempt.submittedAt, 'submittedAt must be populated');
  console.log('✔ Attempt in DB marked SUBMITTED at:', submittedAttempt.submittedAt);

  // 6. Verify Automated Evaluation Was Created
  console.log('\n--- Step 4: Automated Evaluation Verification ---');
  const evalDoc = await db.collection('candidate_evaluations').findOne({ attemptId });
  assert(evalDoc !== null, 'candidate_evaluations record must exist');
  assert.strictEqual(evalDoc.candidateAppId, candidateAppId, 'candidateAppId must match');
  assert.strictEqual(evalDoc.candidateName, 'Sivaranjani M', 'candidateName must be populated');
  assert(evalDoc.totalQuestions === 100, 'totalQuestions must be 100');
  assert(evalDoc.maxScore === 150, 'maxScore must be 150');
  assert(typeof evalDoc.totalScore === 'number', 'totalScore must be calculated');
  assert(typeof evalDoc.convertedScore30 === 'number', 'convertedScore30 must be calculated');
  console.log(`✔ Evaluation generated: ID ${evalDoc.evaluationId}, Score: ${evalDoc.totalScore}/150, Converted (out of 30): ${evalDoc.convertedScore30}`);

  // 7. Verify Exam Evaluation Retrieval via verificationService (Evaluation Management Page)
  console.log('\n--- Step 5: Verification Service Listing (Evaluation Management) ---');
  const evaluationsList = await verificationService.getEvaluationsForVerification({ all: true });
  assert(Array.isArray(evaluationsList), 'Must return array of evaluations');
  const found = evaluationsList.find((e) => e.candidateAppId === candidateAppId);
  assert(found !== undefined, `Candidate ${candidateAppId} MUST be present in Evaluation Management list!`);
  assert.strictEqual(found.departmentShortName, 'IT');
  assert(found.questions.length === 100, 'Enriched evaluation must contain all 100 questions with text');
  console.log(`✔ Candidate ${candidateAppId} (${found.candidateName}) successfully retrieved in Evaluation Management!`);
  console.log(`  - Questions in breakdown: ${found.questions.length}`);
  console.log(`  - Score: ${found.totalScore} / 150 (30-scale: ${found.convertedScore30})`);
  console.log(`  - Evaluation Status: ${found.verified ? 'Verified' : 'Evaluated'}`);

  console.log('\n=== ALL TESTS PASSED SUCCESSFULLY! ===');
  process.exit(0);
}

runTest().catch((err) => {
  console.error('Test error:', err);
  process.exit(1);
});
