'use strict';

const path = require('path');
const dotenv = require('dotenv');
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const { getPoeRpDb, getAdmissionDb } = require('../src/config/db');

async function inspect() {
  console.log('--- Inspecting DB for PHD20260051 and Test Records ---');
  const poeDb = await getPoeRpDb();
  const admDb = await getAdmissionDb();

  // 1. Check candidate in admission db
  const admCand = await admDb.collection('eligible_candidates').findOne({
    $or: [{ app_id: 'PHD20260051' }, { app_id: /PHD20260051/i }]
  });
  console.log('Admission DB Candidate PHD20260051:', admCand);

  // 2. Check candidate_accounts
  const candAcc = await poeDb.collection('candidate_accounts').findOne({
    $or: [{ appId: 'PHD20260051' }, { candidateAppId: 'PHD20260051' }]
  });
  console.log('Candidate Account PHD20260051:', candAcc);

  // 3. Check exam_attempts
  const attempts = await poeDb.collection('exam_attempts').find({
    $or: [{ candidateAppId: 'PHD20260051' }, { candidateAppId: /PHD20260051/i }]
  }).toArray();
  console.log('Exam Attempts for PHD20260051 count:', attempts.length);
  for (const a of attempts) {
    const answersKeys = a.answers ? Object.keys(a.answers) : [];
    console.log(`Attempt: id=${a.attemptId}, session=${a.sessionId}, status=${a.status}, submittedAt=${a.submittedAt}, answersCount=${answersKeys.length}, questionsCount=${a.questions?.length}`);
    if (answersKeys.length > 0) {
      console.log('Sample answers:', JSON.stringify(a.answers).slice(0, 200));
    }
  }

  // Also check candidate_exam_attempts if it exists
  try {
    const candExamAttempts = await poeDb.collection('candidate_exam_attempts').find({
      $or: [{ candidateAppId: 'PHD20260051' }, { candidateAppId: /PHD20260051/i }]
    }).toArray();
    console.log('candidate_exam_attempts for PHD20260051 count:', candExamAttempts.length);
  } catch (e) {}

  // 4. Check candidate_evaluations
  const evals = await poeDb.collection('candidate_evaluations').find({
    $or: [{ candidateAppId: 'PHD20260051' }, { candidateAppId: /PHD20260051/i }]
  }).toArray();
  console.log('Candidate Evaluations for PHD20260051 count:', evals.length);
  for (const e of evals) {
    console.log(`Evaluation: id=${e.evaluationId}, attempt=${e.attemptId}, totalScore=${e.totalScore}, convertedScore30=${e.convertedScore30}, correct=${e.correctCount}, answered=${e.attemptedCount || (100 - (e.unansweredCount || 0))}, status=${e.evaluationStatus}, verified=${e.verified}`);
    if (e.breakdown && e.breakdown.length > 0) {
      const answeredBreakdown = e.breakdown.filter(b => b.candidateAnswer);
      console.log(`Breakdown count=${e.breakdown.length}, non-empty candidateAnswer count=${answeredBreakdown.length}`);
    }
  }

  // 5. Check examination_results
  const results = await poeDb.collection('examination_results').find({
    $or: [{ candidateAppId: 'PHD20260051' }, { candidateAppId: /PHD20260051/i }]
  }).toArray();
  console.log('Examination Results for PHD20260051 count:', results.length);
  for (const r of results) {
    console.log(`Result: id=${r.resultId}, score=${r.totalScore || r.examinationScore150}, converted=${r.convertedScore30}, status=${r.status}, procStatus=${r.processingStatus}, verified=${r.verified}`);
  }

  // 6. Check department marks tables (can_exam_marks_che, etc.)
  try {
    const cheMarks = await poeDb.collection('can_exam_marks_che').find({
      $or: [{ app_id: 'PHD20260051' }, { candidateAppId: 'PHD20260051' }]
    }).toArray();
    console.log('can_exam_marks_che count:', cheMarks.length, cheMarks);
  } catch (e) {}

  try {
    const allMarks = await poeDb.collection('can_exam_marks').find({
      $or: [{ app_id: 'PHD20260051' }, { candidateAppId: 'PHD20260051' }]
    }).toArray();
    console.log('can_exam_marks count:', allMarks.length, allMarks);
  } catch (e) {}

  // 7. Check for TEST records across poeDb
  console.log('\n--- Checking for TEST records ---');
  const testAttempts = await poeDb.collection('exam_attempts').find({
    $or: [
      { candidateAppId: /TEST/i },
      { attemptId: /TEST/i },
      { candidateAppId: /PHDTEST/i }
    ]
  }).toArray();
  console.log('Test exam_attempts count:', testAttempts.length, testAttempts.map(a => a.candidateAppId));

  const testEvals = await poeDb.collection('candidate_evaluations').find({
    $or: [
      { candidateAppId: /TEST/i },
      { evaluationId: /TEST/i },
      { candidateAppId: /PHDTEST/i }
    ]
  }).toArray();
  console.log('Test candidate_evaluations count:', testEvals.length, testEvals.map(e => e.candidateAppId));

  const testResults = await poeDb.collection('examination_results').find({
    $or: [
      { candidateAppId: /TEST/i },
      { resultId: /TEST/i },
      { candidateAppId: /PHDTEST/i }
    ]
  }).toArray();
  console.log('Test examination_results count:', testResults.length, testResults.map(r => r.candidateAppId));

  process.exit(0);
}

inspect().catch(err => {
  console.error('Inspection failed:', err);
  process.exit(1);
});
