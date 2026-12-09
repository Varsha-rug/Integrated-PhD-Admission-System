'use strict';

const path = require('path');
const dotenv = require('dotenv');
dotenv.config({ path: path.join(__dirname, '..', '.env') });
const { MongoClient } = require('mongodb');

async function testFixes() {
  const uri = process.env.MONGODB_URI;
  const client = new MongoClient(uri);
  await client.connect();
  const db = client.db('poe_rp_db');

  console.log('=== VERIFICATION TEST SUITE ===\n');

  // 1. Verify Candidate PHD20260051
  console.log('--- 1. Testing Candidate PHD20260051 Data Consistency ---');
  const evalDoc = await db.collection('candidate_evaluations').findOne({ candidateAppId: 'PHD20260051' });
  console.log('Evaluation Document:');
  console.log(`  Candidate: ${evalDoc?.candidateAppId} (${evalDoc?.candidateName})`);
  console.log(`  Department: ${evalDoc?.departmentShortName} (${evalDoc?.departmentName})`);
  console.log(`  Score: ${evalDoc?.totalScore}/${evalDoc?.maxScore}`);
  console.log(`  Correct: ${evalDoc?.correctCount}, Unanswered: ${evalDoc?.unansweredCount}`);
  console.log(`  Verified: ${evalDoc?.verified}, Status: ${evalDoc?.evaluationStatus}`);
  
  if (evalDoc?.totalScore !== 28 || evalDoc?.correctCount !== 28 || !evalDoc?.verified) {
    throw new Error(`PHD20260051 evaluation data mismatch! Expected score 28 and verified.`);
  }

  const resultDoc = await db.collection('examination_results').findOne({ candidateAppId: 'PHD20260051' });
  console.log('Examination Result Document:');
  console.log(`  Result ID: ${resultDoc?.resultId}`);
  console.log(`  Score: ${resultDoc?.totalScore}/150, Converted: ${resultDoc?.convertedScore30}/30`);
  console.log(`  Processing Status: ${resultDoc?.processingStatus}, Status: ${resultDoc?.status}`);
  console.log(`  Outcome: ${resultDoc?.resultOutcome}, Cleared: ${resultDoc?.isCleared}`);
  
  if (resultDoc?.totalScore !== 28 || resultDoc?.convertedScore30 !== 5.60 || resultDoc?.processingStatus !== 'Processed') {
    throw new Error(`PHD20260051 result document mismatch!`);
  }

  const cheMarks = await db.collection('can_exam_marks_che').findOne({ app_id: 'PHD20260051' });
  console.log('CHE Marks Document:');
  console.log(`  App ID: ${cheMarks?.app_id}, Examination Score: ${cheMarks?.examinationScore150}, Converted Exam Score: ${cheMarks?.exam_score}`);
  if (cheMarks?.examinationScore150 !== 28 || cheMarks?.exam_score !== 5.60) {
    throw new Error(`can_exam_marks_che mismatch!`);
  }
  console.log('✓ Candidate PHD20260051 data verified across all collections!\n');

  // 2. Test Result Service Consolidated Review Scoping & Processing Status
  console.log('--- 2. Testing Consolidated Review & Scoping ---');
  const resultService = require('../src/services/resultService');

  // Full review (Admin view)
  const fullReview = await resultService.getConsolidatedReview(db);
  console.log(`Full Review: ${fullReview.results.length} total candidates across ${fullReview.departmentSummaries.length} departments`);

  // Associate Dean (Civil / Chemical) view: assignedDepartments = ['CE', 'CHE']
  const deanCivilReview = await resultService.getConsolidatedReview(db, { assignedDepartments: ['CE', 'CHE'] });
  console.log(`Dean Civil Review: ${deanCivilReview.results.length} candidates, ${deanCivilReview.departmentSummaries.length} departments`);
  
  // Verify that all candidates in deanCivilReview belong ONLY to CE or CHE
  const nonCivilDepts = deanCivilReview.results.filter(r => !['CE', 'CHE'].includes((r.departmentShortName || '').toUpperCase()));
  if (nonCivilDepts.length > 0) {
    throw new Error(`Associate Dean scoping leak! Found non-assigned department candidates: ${JSON.stringify(nonCivilDepts.map(c => c.candidateAppId))}`);
  }
  console.log('✓ Associate Dean scoping strictly enforced at backend level!\n');

  // 3. Test That Test Candidates are Excluded
  console.log('--- 3. Testing Test Candidate Exclusion ---');
  const testCandidatesFound = fullReview.results.filter(r => {
    const id = String(r.candidateAppId || '').toUpperCase();
    return id.startsWith('TEST') || id.startsWith('PHDTEST') || id.startsWith('DEMO');
  });
  if (testCandidatesFound.length > 0) {
    throw new Error(`Test candidates found in consolidated review: ${JSON.stringify(testCandidatesFound.map(c => c.candidateAppId))}`);
  }
  console.log('✓ Confirmed 0 test candidates in consolidated review results!\n');

  // 4. Test PHD20260051 in Consolidated Review
  const p51InReview = fullReview.results.find(r => r.candidateAppId === 'PHD20260051');
  console.log('PHD20260051 in Consolidated Review:');
  console.log(`  Candidate: ${p51InReview?.candidateAppId} - ${p51InReview?.candidateName}`);
  console.log(`  Department: ${p51InReview?.departmentShortName}`);
  console.log(`  Score: ${p51InReview?.examinationScore150}/150, Converted: ${p51InReview?.convertedScore30}/30`);
  console.log(`  Evaluation Status: ${p51InReview?.evaluationStatus}`);
  console.log(`  Processing Status: ${p51InReview?.processingStatus}`);
  
  if (p51InReview?.processingStatus !== 'Processed') {
    throw new Error(`Expected processingStatus to be 'Processed', got: ${p51InReview?.processingStatus}`);
  }
  if (p51InReview?.examinationScore150 !== 28) {
    throw new Error(`Expected examinationScore150 to be 28, got: ${p51InReview?.examinationScore150}`);
  }
  console.log('✓ PHD20260051 properly displays 28 marks with status Processed!\n');

  await client.close();
  console.log('=== ALL TESTS PASSED SUCCESSFULLY! ===');
}

testFixes().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
