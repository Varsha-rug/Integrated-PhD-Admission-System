'use strict';

process.env.USE_LOCAL_DB = 'true';
const path = require('path');
const dotenv = require('dotenv');
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const { getPoeRpDb } = require('../src/config/db');
const conductionService = require('../src/services/conductionService');
const evaluationService = require('../src/services/evaluationService');
const verificationService = require('../src/services/verificationService');
const resultService = require('../src/services/resultService');
const { DEPARTMENTS } = require('../src/models/departmentsData');

async function run() {
  console.log('Testing End-to-End Submission, Evaluation & Result Processing across departments...\n');
  const db = await getPoeRpDb();

  // Test across multiple departments: Chemical Engineering (CHE), Civil Engineering (CE), Mechanical Engineering (ME)
  const testDepts = ['CHE', 'CE', 'ME'];

  for (const deptCode of testDepts) {
    const dept = DEPARTMENTS.find(d => d.shortName === deptCode);
    const candidateAppId = `PHDTEST_${deptCode}_${Date.now()}`;
    const sessionId = `SES-2026-${deptCode}-${Date.now()}`;

    console.log(`\n========================================`);
    console.log(`TESTING DEPARTMENT: ${dept.name} (${deptCode})`);
    console.log(`Candidate: ${candidateAppId}, Session: ${sessionId}`);
    console.log(`========================================`);

    // 1. Create Active session
    await db.collection('exam_sessions').updateOne(
      { sessionId },
      {
        $set: {
          sessionId,
          departmentId: dept.id,
          departmentShortName: dept.shortName,
          departmentName: dept.name,
          academicYear: '2026–27',
          status: 'ACTIVE',
        }
      },
      { upsert: true }
    );

    // 2. Candidate starts exam
    const candidateAuth = {
      sub: candidateAppId,
      departmentCode: deptCode,
      authorizedDepts: [deptCode],
      requestedSessionId: sessionId,
      role: 'candidate',
    };

    const startRes = await conductionService.startOrResumeExamAttempt(candidateAuth);
    if (!startRes.success) {
      throw new Error(`Failed to start exam for ${deptCode}: ${startRes.error} - ${startRes.message}`);
    }
    const attemptId = startRes.attemptId;
    console.log(`[PASS] Exam started successfully. AttemptId: ${attemptId}`);

    // 3. Candidate answers questions and submits exam
    const mockAnswers = {};
    for (let q = 1; q <= 100; q++) {
      mockAnswers[q] = (q % 2 === 0) ? 'A' : 'B';
    }

    await db.collection('exam_attempts').updateOne(
      { attemptId },
      { $set: { answers: mockAnswers } }
    );

    const submitRes = await conductionService.submitAttempt(attemptId, 'MANUAL');
    if (!submitRes.success) {
      throw new Error(`Failed to submit exam for ${deptCode}: ${submitRes.error}`);
    }
    console.log(`[PASS] Exam submitted successfully.`);

    // 4. Verify candidate evaluation was generated with 100 questions
    const evalRecord = await db.collection('candidate_evaluations').findOne({
      $or: [{ attemptId }, { candidateAppId }],
    });
    if (!evalRecord) {
      throw new Error(`Evaluation record not created for ${deptCode}!`);
    }
    console.log(`[PASS] Evaluation generated. Score: ${evalRecord.totalScore}/150, Converted: ${evalRecord.convertedScore30}/30, Breakdown count: ${evalRecord.breakdown?.length}`);
    if (evalRecord.breakdown?.length !== 100) {
      throw new Error(`Breakdown must have 100 questions, got ${evalRecord.breakdown?.length}`);
    }

    // 5. Verify candidate appears in evaluations list
    const evalList = await verificationService.getEvaluationsForVerification({});
    const foundInList = evalList.find(e => e.candidateAppId === candidateAppId);
    if (!foundInList) {
      throw new Error(`Candidate ${candidateAppId} not found in getEvaluationsForVerification!`);
    }
    console.log(`[PASS] Candidate found in evaluation list with status: ${foundInList.evaluationStatus}`);

    // 6. Evaluator finalizes evaluation
    const finalizeRes = await verificationService.finalizeEvaluation(evalRecord.evaluationId, 'evaluator_che', 'Evaluation approved');
    if (!finalizeRes.success) {
      throw new Error(`Failed to finalize evaluation for ${deptCode}: ${finalizeRes.message}`);
    }
    console.log(`[PASS] Evaluation finalized. Status: ${finalizeRes.status}`);

    // 7. Verify Result Processing consolidated review contains candidate with Ready for Publishing
    const reviewRes = await resultService.getConsolidatedReview();
    const reviewResults = reviewRes?.results || reviewRes?.data?.results || [];
    const candidateInReview = reviewResults.find(r => r.candidateAppId === candidateAppId);
    if (!candidateInReview) {
      throw new Error(`Candidate ${candidateAppId} NOT found in Result Processing review for ${deptCode}!`);
    }
    console.log(`[PASS] Candidate found in Result Processing review!`);
    console.log(`       Dept: ${candidateInReview.departmentShortName} (${candidateInReview.departmentName})`);
    console.log(`       Evaluation Status: ${candidateInReview.evaluationStatus}`);
    console.log(`       Processing Status: ${candidateInReview.processingStatus}`);
    console.log(`       Score: ${candidateInReview.examinationScore150}/150, Converted: ${candidateInReview.convertedScore30}/30`);

    if (candidateInReview.departmentShortName !== deptCode) {
      throw new Error(`Department mismatch: expected ${deptCode}, got ${candidateInReview.departmentShortName}`);
    }
    if (candidateInReview.processingStatus !== 'Ready for Publishing') {
      throw new Error(`Expected 'Ready for Publishing', got '${candidateInReview.processingStatus}'`);
    }

    // 8. Process result
    const processRes = await resultService.processResults({
      academicYear: '2026–27',
      authorizedBy: 'admin',
    });
    if (!processRes.success) {
      throw new Error(`Result processing failed: ${processRes.error}`);
    }
    console.log(`[PASS] Result processed successfully.`);
  }

  console.log('\n========================================');
  console.log('ALL MULTI-DEPARTMENT TESTS PASSED SUCCESSFULLY!');
  console.log('========================================\n');
  process.exit(0);
}

run().catch(err => {
  console.error('\n[TEST FAILED]:', err);
  process.exit(1);
});
