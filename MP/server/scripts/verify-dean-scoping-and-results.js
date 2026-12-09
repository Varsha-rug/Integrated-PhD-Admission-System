'use strict';

/**
 * server/scripts/verify-dean-scoping-and-results.js
 * Comprehensive verification of:
 * 1. Associate Dean department scoping (0 cross-branch leaks, specifically no CSE in dean_civil).
 * 2. Entrance In-Charge initial Result Processing state (starts Pending Processing, enable only for Verified).
 * 3. Process Result -> status becomes Processed -> Undo reverts to Pending Processing.
 */

const { getPoeRpDb, getAdmissionDb } = require('../src/config/db');
const applicantService = require('../src/services/applicantService');
const resultService = require('../src/services/resultService');

async function runVerification() {
  console.log('=== STARTING POE-RP COMPREHENSIVE VERIFICATION ===\n');

  // --- TEST 1: Associate Dean Scoping (AD 3 - Civil & Chemical Branch) ---
  console.log('1. Testing Associate Dean (Civil Branch) Scoping:');
  const civilDepts = ['CE', 'CHE'];
  const civilEligible = await applicantService.getEligibleCandidates({ assignedDepartments: civilDepts });

  console.log(`   Civil Eligible Candidates Found: ${civilEligible.count}`);
  const nonCivilCands = civilEligible.records.filter((c) => {
    const code = (c.dept_code || '').toUpperCase().trim();
    const dept = (c.dept || '').toLowerCase();
    // Fail if CSE, IT, ME, or anything not CE/CHE
    return code === 'CSE' || dept.includes('computer science and engineering') || (!civilDepts.includes(code) && !dept.includes('civil') && !dept.includes('chemical'));
  });

  if (nonCivilCands.length > 0) {
    console.error(`   ✗ FAILURE: ${nonCivilCands.length} cross-department candidate(s) leaked into Civil Dean:`);
    nonCivilCands.forEach(c => console.error(`     - AppId: ${c.app_id}, Dept: ${c.dept}, Code: ${c.dept_code}`));
    process.exit(1);
  } else {
    console.log('   ✓ SUCCESS: 0 CSE or foreign branch candidates leaked into Civil Dean!');
  }

  // --- TEST 2: Associate Dean Scoping (AD 1 - Computer Branch) ---
  console.log('\n2. Testing Associate Dean (Computer Branch) Scoping:');
  const compDepts = ['CSE', 'IT'];
  const compEligible = await applicantService.getEligibleCandidates({ assignedDepartments: compDepts });
  console.log(`   Computer Eligible Candidates Found: ${compEligible.count}`);
  const nonCompCands = compEligible.records.filter((c) => {
    const code = (c.dept_code || '').toUpperCase().trim();
    return !compDepts.includes(code);
  });
  if (nonCompCands.length > 0) {
    console.error(`   ✗ FAILURE: Non-computer candidate found in Computer Dean: ${nonCompCands.length}`);
    process.exit(1);
  } else {
    console.log('   ✓ SUCCESS: Computer Dean contains ONLY CSE and IT candidates!');
  }

  // --- TEST 3: Result Review Scoping for Civil Dean ---
  console.log('\n3. Testing Result Review Scoping for Civil Dean:');
  const civilReview = await resultService.getConsolidatedReview(null, { assignedDepartments: civilDepts });
  console.log(`   Civil Review Records Found: ${civilReview.results.length}`);
  const leakedResults = civilReview.results.filter(r => !civilDepts.includes(r.departmentShortName));
  if (leakedResults.length > 0) {
    console.error(`   ✗ FAILURE: ${leakedResults.length} leaked result records found in Civil Dean!`);
    process.exit(1);
  } else {
    console.log('   ✓ SUCCESS: Result Review strictly restricted to CE and CHE!');
  }

  // --- TEST 4: Initial Result Processing Status Check ---
  console.log('\n4. Testing Initial Result Processing Status (Entrance In-Charge):');
  const allReview = await resultService.getConsolidatedReview();
  const processedInitially = allReview.results.filter(r => r.processingStatus === 'Processed' || r.processingStatus === 'Published');
  console.log(`   Total Candidates in Queue: ${allReview.results.length}`);
  console.log(`   Initially Processed Candidates: ${processedInitially.length}`);

  if (processedInitially.length > 0) {
    console.error(`   ✗ FAILURE: Expected 0 initially processed candidates, found ${processedInitially.length}`);
    process.exit(1);
  } else {
    console.log('   ✓ SUCCESS: Initial Result Processing status is Pending Processing for all candidates!');
  }

  // Check Candidate PHD20260051 evaluation status
  const cand51 = allReview.results.find(r => r.candidateAppId === 'PHD20260051');
  if (!cand51) {
    console.error('   ✗ FAILURE: Candidate PHD20260051 not found in review queue!');
    process.exit(1);
  }
  console.log(`   Candidate PHD20260051 Status: Evaluation=${cand51.evaluationStatus}, Processing=${cand51.processingStatus}, Marks=${cand51.marksObtained}/150`);
  if (cand51.evaluationStatus !== 'Verified') {
    console.error('   ✗ FAILURE: Expected PHD20260051 evaluationStatus to be "Verified"!');
    process.exit(1);
  }
  if (cand51.processingStatus !== 'Pending Processing') {
    console.error('   ✗ FAILURE: Expected PHD20260051 processingStatus to be "Pending Processing" initially!');
    process.exit(1);
  }
  console.log('   ✓ SUCCESS: PHD20260051 is Verified and awaiting explicit Process Result action!');

  // --- TEST 5: Explicit Single Candidate Result Processing & Undo ---
  console.log('\n5. Testing Process Result -> Processed -> Undo Workflow:');
  const procRes = await resultService.processExaminationResults('entrance_incharge', null, 'PHD20260051');
  if (!procRes.success) {
    console.error(`   ✗ FAILURE: Process Result failed: ${procRes.error} - ${procRes.message}`);
    process.exit(1);
  }
  console.log('   ✓ Processed result successfully for PHD20260051!');

  const postProcReview = await resultService.getConsolidatedReview();
  const cand51Processed = postProcReview.results.find(r => r.candidateAppId === 'PHD20260051');
  console.log(`   Post-Processing Status: Processing=${cand51Processed?.processingStatus}, ConvertedScore=${cand51Processed?.convertedScore30}/30`);

  if (cand51Processed?.processingStatus !== 'Processed') {
    console.error('   ✗ FAILURE: Status did not become "Processed" after processing!');
    process.exit(1);
  }

  // Now Undo processing
  const undoRes = await resultService.unprocessExaminationResult('PHD20260051', 'entrance_incharge');
  if (!undoRes.success) {
    console.error(`   ✗ FAILURE: Undo processing failed: ${undoRes.message}`);
    process.exit(1);
  }
  console.log('   ✓ Undo result processing successfully for PHD20260051!');

  const postUndoReview = await resultService.getConsolidatedReview();
  const cand51Reverted = postUndoReview.results.find(r => r.candidateAppId === 'PHD20260051');
  console.log(`   Post-Undo Status: Processing=${cand51Reverted?.processingStatus}, Evaluation=${cand51Reverted?.evaluationStatus}`);

  if (cand51Reverted?.processingStatus !== 'Pending Processing') {
    console.error('   ✗ FAILURE: Status did not revert to "Pending Processing" after Undo!');
    process.exit(1);
  }

  console.log('\n=== ALL VERIFICATION TESTS PASSED SUCCESSFULLY! ===');
  process.exit(0);
}

runVerification().catch(err => {
  console.error('Test execution error:', err);
  process.exit(1);
});
