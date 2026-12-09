'use strict';

const path = require('path');
const dotenv = require('dotenv');
dotenv.config({ path: path.join(__dirname, '..', '.env') });
const { MongoClient } = require('mongodb');
const resultService = require('../src/services/resultService');

async function testSuite() {
  const uri = process.env.MONGODB_URI;
  const client = new MongoClient(uri);
  await client.connect();
  const db = client.db('poe_rp_db');

  console.log('=== TEST SUITE: PROCESS/UNPROCESS & ASSOCIATE DEAN SCOPING ===\n');

  // Test 1: Single Candidate Processing and Unprocessing (Undo)
  console.log('--- 1. Testing Single Candidate Processing & Undo ---');
  const candId = 'PHD20260051';

  // Process candidate
  const procRes = await resultService.processExaminationResults('admin', db, candId);
  console.log(`Process Candidate ${candId}: success=${procRes.success}`);

  let resDoc = await db.collection('examination_results').findOne({ candidateAppId: candId });
  console.log(`Candidate ${candId} in examination_results: Score=${resDoc?.totalScore}, Status=${resDoc?.status}, ProcStatus=${resDoc?.processingStatus}`);
  if (!resDoc || resDoc.processingStatus !== 'Processed') {
    throw new Error(`Expected candidate ${candId} to be Processed in examination_results!`);
  }

  // Now test unprocess (Undo)
  const unprocRes = await resultService.unprocessExaminationResult(candId, 'admin', db);
  console.log(`Undo Processing for ${candId}: success=${unprocRes.success}, message=${unprocRes.message}`);

  resDoc = await db.collection('examination_results').findOne({ candidateAppId: candId });
  console.log(`Candidate ${candId} in examination_results after Undo:`, resDoc ? 'Still exists (ERROR)' : 'Deleted (OK)');
  if (resDoc) {
    throw new Error(`Expected candidate ${candId} record to be removed upon Undo!`);
  }

  const reviewAfterUndo = await resultService.getConsolidatedReview(db);
  const p51AfterUndo = reviewAfterUndo.results.find(r => r.candidateAppId === candId);
  console.log(`Candidate ${candId} review status after Undo: evaluationStatus=${p51AfterUndo?.evaluationStatus}, processingStatus=${p51AfterUndo?.processingStatus}`);
  if (p51AfterUndo?.processingStatus !== 'Pending Processing') {
    throw new Error(`Expected candidate ${candId} processingStatus to be 'Pending Processing', got: ${p51AfterUndo?.processingStatus}`);
  }
  console.log('✓ Undo functionality successfully reverted candidate to Pending Processing!');

  // Re-process candidate so candidate PHD20260051 remains in processed state
  await resultService.processExaminationResults('admin', db, candId);
  console.log(`✓ Candidate ${candId} re-processed and persisted.\n`);

  // Test 2: Associate Dean Department Scoping Verification
  console.log('--- 2. Testing Associate Dean Department Scoping ---');
  // Civil Dean: CE, CHE
  const civilReview = await resultService.getConsolidatedReview(db, { assignedDepartments: ['CE', 'CHE'] });
  console.log(`Civil Dean: Total Candidates=${civilReview.results.length}, Departments=${civilReview.departmentSummaries.length}`);
  const civilDepts = [...new Set(civilReview.results.map(r => r.departmentShortName))];
  console.log(`Civil Dean Department codes found: ${civilDepts.join(', ')}`);
  if (civilDepts.some(d => !['CE', 'CHE'].includes(d))) {
    throw new Error(`Found unexpected departments for Civil Dean: ${civilDepts}`);
  }

  // Computer Dean: CSE, IT
  const compReview = await resultService.getConsolidatedReview(db, { assignedDepartments: ['CSE', 'IT'] });
  console.log(`Computer Dean: Total Candidates=${compReview.results.length}, Departments=${compReview.departmentSummaries.length}`);
  const compDepts = [...new Set(compReview.results.map(r => r.departmentShortName))];
  console.log(`Computer Dean Department codes found: ${compDepts.join(', ')}`);
  if (compDepts.some(d => !['CSE', 'IT'].includes(d))) {
    throw new Error(`Found unexpected departments for Computer Dean: ${compDepts}`);
  }

  // Summary counts
  const civilTotal = civilReview.publicationReadiness.totalAttempts;
  const civilCleared = civilReview.departmentSummaries.reduce((sum, d) => sum + d.clearedCount, 0);
  const civilNotCleared = civilReview.departmentSummaries.reduce((sum, d) => sum + d.notClearedCount, 0);
  console.log(`Civil Dean KPI Metrics: Total=${civilTotal}, Cleared=${civilCleared}, Not Cleared=${civilNotCleared}`);
  console.log('✓ Department-specific counts strictly restricted to allocated branches!\n');

  // Test 3: Test Candidate Exclusion
  console.log('--- 3. Testing Test Candidates Exclusion ---');
  const anyTest = civilReview.results.find(r => r.candidateAppId.startsWith('TEST') || r.candidateAppId.startsWith('PHDTEST'));
  if (anyTest) {
    throw new Error(`Found test candidate in review!`);
  }
  console.log('✓ Confirmed 0 test candidates found.\n');

  await client.close();
  console.log('=== ALL TESTS PASSED! ===');
}

testSuite().catch((err) => {
  console.error('Test Suite Failed:', err);
  process.exit(1);
});
