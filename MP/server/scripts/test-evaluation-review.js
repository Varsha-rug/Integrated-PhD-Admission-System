const { getPoeRpDb } = require('../src/config/db');
const verificationService = require('../src/services/verificationService');

async function testEvaluationReviewFlow() {
  console.log('--- Testing Evaluation Review & Marking Scheme Verification ---');
  const db = await getPoeRpDb();

  // 1. Check Read-Only DBs and candidate integrity
  const eligibleCandidatesCount = await db.client.db('phd_admission_system').collection('eligible_candidates').countDocuments();
  console.log(`[Read-Only Check] phd_admission_system.eligible_candidates count: ${eligibleCandidatesCount}`);
  if (eligibleCandidatesCount !== 69) {
    throw new Error(`Integrity violation: expected 69 eligible candidates, found ${eligibleCandidatesCount}`);
  }

  const candidateAccountsCount = await db.collection('candidate_accounts').countDocuments();
  console.log(`[Candidate Accounts Check] candidate_accounts count: ${candidateAccountsCount}`);

  // 2. Fetch evaluation list via verificationService
  console.log('\n--- 2. Fetching Evaluation List ---');
  const evaluations = await verificationService.getEvaluationsForVerification({});
  console.log(`Found ${evaluations.length} evaluation(s).`);

  const evalRecord = evaluations.find(e => e.candidateAppId === 'PHD20260050');
  if (!evalRecord) {
    throw new Error('Evaluation record for PHD20260050 not found in verification list!');
  }
  console.log(`Candidate: ${evalRecord.candidateAppId}`);
  console.log(`Evaluation ID: ${evalRecord.evaluationId}`);
  console.log(`Department ID: ${evalRecord.departmentId}`);

  // 3. Fetch detailed evaluation
  console.log('\n--- 3. Fetching Detailed Evaluation ---');
  const detailsRes = await verificationService.getEvaluationDetails(evalRecord.evaluationId, db);
  if (!detailsRes.success) {
    throw new Error(`getEvaluationDetails failed: ${detailsRes.message || detailsRes.error}`);
  }

  const evaluation = detailsRes.evaluation;
  const breakdown = evaluation.breakdown || evaluation.questions || [];

  console.log(`Total questions in breakdown: ${breakdown.length}`);
  if (breakdown.length !== 100) {
    throw new Error(`Expected exactly 100 MCQs, got ${breakdown.length}`);
  }

  // 4. Verify 100 MCQs and Marking Scheme: 50x1M (Section A) + 50x2M (Section B) = 150 Max Marks
  console.log('\n--- 4. Verifying Question Breakdown & Marking Scheme ---');
  let secACount = 0;
  let secBCount = 0;
  let calculatedMaxMarks = 0;
  let calculatedScore = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let attemptedCount = 0;

  for (let i = 0; i < breakdown.length; i++) {
    const q = breakdown[i];
    const qNo = q.questionNumber;

    if (!q.questionText || q.questionText.trim() === '') {
      throw new Error(`Question ${qNo} is missing questionText!`);
    }

    const isSecA = q.section === 'SECTION_A' || q.section === 'A' || q.maxMarks === 1;
    if (isSecA) {
      secACount++;
      if (q.maxMarks !== 1) {
        throw new Error(`Question ${qNo} in Section A should be 1 mark, got ${q.maxMarks}`);
      }
    } else {
      secBCount++;
      if (q.maxMarks !== 2) {
        throw new Error(`Question ${qNo} in Section B should be 2 marks, got ${q.maxMarks}`);
      }
    }

    calculatedMaxMarks += q.maxMarks;

    if (q.candidateAnswer && q.candidateAnswer !== 'Unanswered') {
      attemptedCount++;
    }

    if (q.isCorrect) {
      correctCount++;
      calculatedScore += q.score;
      if (q.score !== q.maxMarks) {
        throw new Error(`Correct question ${qNo} score should be ${q.maxMarks}, got ${q.score}`);
      }
    } else {
      incorrectCount++;
      if (q.score !== 0) {
        throw new Error(`Incorrect question ${qNo} score should be 0, got ${q.score}`);
      }
    }
  }

  console.log(`Section A (English & Analytical): ${secACount} questions (1 mark each)`);
  console.log(`Section B (Discipline-Specific): ${secBCount} questions (2 marks each)`);
  console.log(`Total Max Marks: ${calculatedMaxMarks} (Expected: 150)`);
  console.log(`Attempted: ${attemptedCount}/100, Correct: ${correctCount}, Incorrect: ${incorrectCount}`);
  console.log(`Total Score Awarded: ${calculatedScore} / ${calculatedMaxMarks} (${((calculatedScore / calculatedMaxMarks) * 100).toFixed(2)}%)`);

  if (calculatedMaxMarks !== 150) {
    throw new Error(`Total Max Marks must be 150, got ${calculatedMaxMarks}`);
  }

  // Sample question display
  console.log('\n--- Sample Question Checks ---');
  console.log(`Q1 (Sec B from DB): "${breakdown[0].questionText.substring(0, 60)}..."`);
  console.log(`   Candidate: Option ${breakdown[0].candidateAnswer} | Correct: Option ${breakdown[0].correctAnswer} | Max: ${breakdown[0].maxMarks} | Awarded: ${breakdown[0].awardedMarks}`);
  console.log(`Q51 (Sec A from DB): "${breakdown[50].questionText.substring(0, 60)}..."`);
  console.log(`   Candidate: Option ${breakdown[50].candidateAnswer} | Correct: Option ${breakdown[50].correctAnswer} | Max: ${breakdown[50].maxMarks} | Awarded: ${breakdown[50].awardedMarks}`);

  // Demote verification to allow draft/finalize/verify re-test (idempotent reset)
  console.log('\n--- 4b. Resetting evaluation to unverified state for workflow test ---');
  await db.collection('candidate_evaluations').updateOne(
    { evaluationId: evalRecord.evaluationId },
    { $set: { verified: false, evaluationStatus: 'Pending', verifiedAt: null, verifiedBy: null } }
  );

  // 5. Test Draft Save Flow
  console.log('\n--- 5. Testing Save Draft Flow ---');
  const draftRes = await verificationService.saveDraftEvaluation(evalRecord.evaluationId, {
    username: 'admin_evaluator',
    name: 'Evaluator Admin',
  }, {
    evaluatorNotes: 'Draft review checked by Evaluator. All 100 responses verified.',
  }, db);
  console.log(`Save draft status: ${draftRes.success ? 'SUCCESS' : 'FAILED'}`);
  if (!draftRes.success) throw new Error(`Draft save failed: ${draftRes.message}`);

  // 6. Test Finalize Evaluation Flow
  console.log('\n--- 6. Testing Finalize Evaluation Flow ---');
  const finalizeRes = await verificationService.finalizeEvaluation(
    evalRecord.evaluationId,
    { username: 'admin_evaluator', name: 'Evaluator Admin' },
    'Evaluation finalized with verified 100 MCQ breakdown (32/150 marks).',
    db
  );
  console.log(`Finalize status: ${finalizeRes.success ? 'SUCCESS' : 'FAILED'}`);
  if (!finalizeRes.success) throw new Error(`Finalize failed: ${finalizeRes.message}`);

  // Verify status is Evaluated
  const afterFinalize = await db.collection('candidate_evaluations').findOne({ evaluationId: evalRecord.evaluationId });
  console.log(`Post-finalize evaluation status: ${afterFinalize.evaluationStatus}`);
  if (afterFinalize.evaluationStatus !== 'Evaluated') {
    throw new Error(`Expected evaluationStatus 'Evaluated', got ${afterFinalize.evaluationStatus}`);
  }

  // 7. Test Verification Flow
  console.log('\n--- 7. Testing Verify Evaluation Flow ---');
  const verifyRes = await verificationService.verifyEvaluation(
    evalRecord.evaluationId,
    { username: 'chief_examiner', name: 'Chief Examiner' },
    'Certified and verified for result processing.',
    db
  );
  console.log(`Verification status: ${verifyRes.success ? 'SUCCESS' : 'FAILED'}`);
  if (!verifyRes.success) throw new Error(`Verification failed: ${verifyRes.message}`);

  const afterVerify = await db.collection('candidate_evaluations').findOne({ evaluationId: evalRecord.evaluationId });
  console.log(`Post-verify status: verified=${afterVerify.verified}, evaluationStatus=${afterVerify.evaluationStatus}`);
  if (!afterVerify.verified || afterVerify.evaluationStatus !== 'Verified') {
    throw new Error('Verification flags not updated properly!');
  }

  // 8. Re-check read-only collections
  const postEligibleCount = await db.client.db('phd_admission_system').collection('eligible_candidates').countDocuments();
  if (postEligibleCount !== 69) {
    throw new Error(`Read-only database was modified! Found ${postEligibleCount}`);
  }
  console.log(`[Read-Only Final Check] phd_admission_system.eligible_candidates remains untouched at ${postEligibleCount}.`);

  console.log('\n=============================================');
  console.log(' ALL EVALUATION REVIEW TESTS PASSED SUCCESSFULLY! ');
  console.log('=============================================');

  process.exit(0);
}

testEvaluationReviewFlow().catch(err => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
