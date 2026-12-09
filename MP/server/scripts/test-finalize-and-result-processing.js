'use strict';

process.env.USE_LOCAL_DB = 'true';
const path = require('path');
const dotenv = require('dotenv');
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const { getPoeRpDb } = require('../src/config/db');
const conductionController = require('../src/controllers/conductionController');
const verificationService = require('../src/services/verificationService');
const resultService = require('../src/services/resultService');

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

async function run() {
  console.log('Connecting to database...');
  const db = await getPoeRpDb();

  const testAppId = `PHDTEST${Date.now()}`;
  console.log(`\n=== 1. Setting up candidate & session: ${testAppId} ===`);

  // Ensure IT question paper is Ready
  await db.collection('question_papers').updateOne(
    { departmentShortName: 'IT' },
    { $set: { status: 'Ready', workflowState: 'FORWARDED_TO_DEPARTMENTS' } }
  );

  const testSessionId = `SES-2026-IT-${Date.now()}`;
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

  // Candidate account
  await db.collection('candidate_accounts').updateOne(
    { appId: testAppId },
    {
      $set: {
        appId: testAppId,
        candidateAppId: testAppId,
        name: 'Dr. Test Candidate Alpha',
        candidateName: 'Dr. Test Candidate Alpha',
        email: `${testAppId.toLowerCase()}@test.ptu.ac.in`,
        department: 'Information Technology',
        departmentCode: 'IT',
        departmentId: 1,
        eligibleExams: [{ departmentCode: 'IT', departmentName: 'Information Technology', departmentId: 1 }],
      }
    },
    { upsert: true }
  );

  const candidateAuth = {
    sub: testAppId,
    role: 'candidate',
    departmentCode: 'IT',
    departmentShortName: 'IT',
    departmentId: 1,
  };

  // Start attempt
  const startReq = { body: { sessionId: testSessionId }, auth: candidateAuth };
  const startRes = createMockRes();
  await conductionController.startAttempt(startReq, startRes);

  console.log('Start attempt status:', startRes.statusCode, 'Attempt ID:', startRes.body?.attemptId);
  const attemptId = startRes.body.attemptId;

  // Save answers
  const saveReq = {
    params: { attemptId },
    auth: candidateAuth,
    body: {
      answers: { 1: 'A', 2: 'B', 3: 'C', 4: 'D', 5: 'A' },
    },
  };
  const saveRes = createMockRes();
  await conductionController.saveAnswers(saveReq, saveRes);
  console.log('Save answers status:', saveRes.statusCode);

  // Submit attempt
  const submitReq = {
    params: { attemptId },
    auth: candidateAuth,
    body: { submissionType: 'MANUAL_SUBMIT' },
  };
  const submitRes = createMockRes();
  await conductionController.submitAttempt(submitReq, submitRes);
  console.log('Submit attempt status:', submitRes.statusCode, 'body:', submitRes.body);

  console.log('\n=== 2. Testing finalizeEvaluation by candidateAppId ===');
  const finalizeRes = await verificationService.finalizeEvaluation(attemptId, 'admin', 'Evaluator finalized test notes', db, testAppId);
  console.log('Finalize result:', finalizeRes);
  if (!finalizeRes.success) {
    throw new Error(`finalizeEvaluation failed: ${finalizeRes.message || finalizeRes.error}`);
  }

  console.log('\n=== 3. Testing verifyEvaluation by candidateAppId ===');
  const verifyRes = await verificationService.verifyEvaluation(finalizeRes.evaluationId, 'admin', 'Consistent verification', db, testAppId);
  console.log('Verify result:', verifyRes);
  if (!verifyRes.success) {
    throw new Error(`verifyEvaluation failed: ${verifyRes.message || verifyRes.error}`);
  }

  console.log('\n=== 4. Checking getConsolidatedReview() ===');
  const review = await resultService.getConsolidatedReview(db);
  console.log('Total candidates in review:', review.results.length);

  const foundRecord = review.results.find((r) => r.candidateAppId === testAppId);
  console.log('Found candidate record in review:', foundRecord ? {
    candidateAppId: foundRecord.candidateAppId,
    candidateName: foundRecord.candidateName,
    departmentShortName: foundRecord.departmentShortName,
    evaluationStatus: foundRecord.evaluationStatus,
    processingStatus: foundRecord.processingStatus,
    marksObtained: foundRecord.marksObtained,
    convertedScore30: foundRecord.convertedScore30,
  } : 'NOT FOUND');

  if (!foundRecord) {
    throw new Error(`Candidate ${testAppId} not found in getConsolidatedReview!`);
  }
  if (!foundRecord.candidateName || foundRecord.candidateName.includes('Candidate PHDTEST')) {
    throw new Error(`Candidate name was not properly resolved: ${foundRecord.candidateName}`);
  }

  console.log('\n=== 5. Testing processExaminationResults() ===');
  const procRes = await resultService.processExaminationResults('admin', db);
  console.log('Process results status:', procRes.status, 'Total processed:', procRes.totalProcessed);

  console.log('\n>>> ALL FINALIZATION AND RESULT PROCESSING TESTS PASSED! <<<');
  process.exit(0);
}

run().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
