'use strict';

/**
 * server/scripts/test-examination-workflow-and-roles.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Verification script for:
 * 1. Post-Examination Approval and Forwarding Sequence:
 *    Candidate Submissions -> Research Director -> Dean -> HOD -> Department In-charge.
 * 2. HOD Dashboard and department filtering.
 * 3. Entrance Exam In-charge evaluation (no processing or publishing).
 * 4. Associate Dean result processing (150 -> 30, ranking, verification) with publication authority removed.
 * 5. Research Director exclusive result publication authority (API enforcement returning 403 on unauthorized calls).
 * 6. Correct alphanumeric department registration ID format (e.g. 26IT1001, 26ECE1001).
 */

const { getPoeRpDb } = require('../src/config/db');
const authService = require('../src/services/authService');
const examWorkflowService = require('../src/services/examinationWorkflowService');
const resultService = require('../src/services/resultService');
const { DEPARTMENT_MAPPING } = require('../src/services/departmentDataService');

async function runTests() {
  console.log('================================================================');
  console.log('POE-RP WORKFLOW AND ROLE RESPONSIBILITIES VERIFICATION TEST');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`[PASS] ${message}`);
      passed++;
    } else {
      console.error(`[FAIL] ${message}`);
      failed++;
    }
  }

  const db = await getPoeRpDb();

  // ── TEST 1: Role Authentication and Setup ──
  console.log('\n--- 1. Testing Role Authentication & Accounts ---');
  const staffKeys = Object.keys(authService.OPERATIONAL_STAFF);

  assert(authService.OPERATIONAL_STAFF.research_director.role === 'research_director', 'Research Director account exists with role research_director');
  assert(authService.OPERATIONAL_STAFF.entrance_incharge.role === 'entrance_exam_incharge', 'Entrance Exam In-charge account exists with role entrance_exam_incharge');
  assert(authService.OPERATIONAL_STAFF.dean_computer.role === 'associate_dean', 'Associate Dean (dean_computer) exists with role associate_dean');
  assert(authService.OPERATIONAL_STAFF.hod.role === 'hod', 'Default HOD account exists with role hod');
  assert(authService.OPERATIONAL_STAFF.hod_it.role === 'hod' && authService.OPERATIONAL_STAFF.hod_it.departmentCode === 'IT', 'HOD for IT (hod_it) exists and is scoped to IT');
  assert(authService.OPERATIONAL_STAFF.hod_cse.role === 'hod' && authService.OPERATIONAL_STAFF.hod_cse.departmentCode === 'CSE', 'HOD for CSE (hod_cse) exists and is scoped to CSE');
  assert(authService.OPERATIONAL_STAFF.incharge_it.role === 'dept_exam_incharge', 'Department In-charge (incharge_it) exists with role dept_exam_incharge');

  // ── TEST 2: Step 1 - Completed Submissions Reach Research Director ──
  console.log('\n--- 2. Testing Step 1: Submissions reach Research Director ---');
  await examWorkflowService.syncWorkflowState(db);

  const rdAuth = {
    sub: 'research_director',
    username: 'research_director',
    role: 'research_director',
  };
  const rdWorkflow = await examWorkflowService.getExaminationWorkflow(rdAuth, db);
  assert(rdWorkflow.success === true, 'Research Director successfully retrieves examination workflow');
  assert(Array.isArray(rdWorkflow.data) && rdWorkflow.data.length === 13, 'Research Director sees all 13 institutional departments');

  // ── TEST 3: Step 1 Forwarding - Research Director Forwards to Dean ──
  console.log('\n--- 3. Testing Step 1: Research Director forwards to Dean ---');
  const forwardToDeanRes = await examWorkflowService.forwardToDean(['IT', 'CSE'], rdAuth, db);
  assert(forwardToDeanRes.success === true, 'Research Director successfully forwards IT & CSE examination details to Dean');
  assert(forwardToDeanRes.forwardedDepartments.includes('IT'), 'Forwarded departments include IT');

  // Verify status in DB
  const itWorkflowAfterRD = await db.collection('examination_forwarding_workflow').findOne({ departmentCode: 'IT' });
  assert(itWorkflowAfterRD.status === 'FORWARDED_TO_DEAN', 'IT examination workflow status is now FORWARDED_TO_DEAN');
  assert(itWorkflowAfterRD.forwardedToDeanBy === 'research_director', 'Audit recorded forwardedToDeanBy = research_director');

  // ── TEST 4: Step 2 - Dean Receives and Scoping Enforced ──
  console.log('\n--- 4. Testing Step 2: Dean receives and forwards to HOD ---');
  const deanComputerAuth = {
    sub: 'dean_computer',
    username: 'dean_computer',
    role: 'associate_dean',
    assignedDepartments: ['CSE', 'IT'],
  };
  const deanWorkflow = await examWorkflowService.getExaminationWorkflow(deanComputerAuth, db);
  assert(deanWorkflow.success === true, 'Dean (Computer) successfully fetches workflow');
  assert(deanWorkflow.data.length === 2, 'Dean (Computer) sees ONLY assigned departments (IT, CSE)');
  assert(!deanWorkflow.data.some((d) => d.departmentCode === 'ECE' || d.departmentCode === 'CE'), 'Dean (Computer) is strictly blocked from seeing unassigned departments (ECE, CE)');

  // Forward to HOD
  const forwardToHodRes = await examWorkflowService.forwardToHod('IT', deanComputerAuth, db);
  assert(forwardToHodRes.success === true, 'Dean successfully forwards IT examination details to HOD');

  const itWorkflowAfterDean = await db.collection('examination_forwarding_workflow').findOne({ departmentCode: 'IT' });
  assert(itWorkflowAfterDean.status === 'FORWARDED_TO_HOD', 'IT examination workflow status is now FORWARDED_TO_HOD');
  assert(itWorkflowAfterDean.forwardedToHodBy === 'dean_computer', 'Audit recorded forwardedToHodBy = dean_computer');

  // Verify cross-department forward rejection by Dean
  let deanUnauthorizedCrossDept = false;
  try {
    await examWorkflowService.forwardToHod('ECE', deanComputerAuth, db);
  } catch (err) {
    deanUnauthorizedCrossDept = true;
  }
  assert(deanUnauthorizedCrossDept === true, 'Dean (Computer) is REJECTED from forwarding unassigned department ECE to HOD');

  // ── TEST 5: Step 3 - HOD Receives in HOD Dashboard & Forwards to Dept In-charge ──
  console.log('\n--- 5. Testing Step 3: HOD Dashboard & Forwarding to In-charge ---');
  const hodItAuth = {
    sub: 'hod_it',
    username: 'hod_it',
    role: 'hod',
    departmentCode: 'IT',
    assignedDepartments: ['IT'],
  };

  const hodWorkflow = await examWorkflowService.getExaminationWorkflow(hodItAuth, db);
  assert(hodWorkflow.success === true, 'HOD (IT) successfully fetches workflow');
  assert(hodWorkflow.data.length === 1 && hodWorkflow.data[0].departmentCode === 'IT', 'HOD (IT) accesses ONLY IT department information');

  const hodExamDetails = await examWorkflowService.getDepartmentExamDetails('IT', hodItAuth, db);
  assert(hodExamDetails.success === true, 'HOD (IT) retrieves IT candidate examination details');
  assert(Array.isArray(hodExamDetails.candidates), 'Candidate examination responses list is returned');

  // Verify candidate dept_id format
  if (hodExamDetails.candidates.length > 0) {
    const sampleCand = hodExamDetails.candidates[0];
    assert(sampleCand.dept_id && isNaN(Number(sampleCand.dept_id)), `Candidate dept_id is authoritative alphanumeric (${sampleCand.dept_id}), never purely numeric`);
  }

  // HOD forwards to Department In-charge
  const forwardToInchargeRes = await examWorkflowService.forwardToDeptIncharge('IT', hodItAuth, db);
  assert(forwardToInchargeRes.success === true, 'HOD successfully forwards IT examination details to Department In-charge');

  const itWorkflowAfterHOD = await db.collection('examination_forwarding_workflow').findOne({ departmentCode: 'IT' });
  assert(itWorkflowAfterHOD.status === 'FORWARDED_TO_DEPT_INCHARGE', 'IT workflow status is now FORWARDED_TO_DEPT_INCHARGE');
  assert(itWorkflowAfterHOD.forwardedToInchargeBy === 'hod_it', 'Audit recorded forwardedToInchargeBy = hod_it');

  // Verify HOD cross-department access rejection
  let hodUnauthorizedAccess = false;
  try {
    await examWorkflowService.getDepartmentExamDetails('CSE', hodItAuth, db);
  } catch {
    hodUnauthorizedAccess = true;
  }
  assert(hodUnauthorizedAccess === true, 'HOD (IT) is REJECTED from accessing CSE department exam details (Strict 403)');

  // ── TEST 6: Step 4 - Department In-charge Receives Details ──
  console.log('\n--- 6. Testing Step 4: Department In-charge receives details ---');
  const inchargeItAuth = {
    sub: 'incharge_it',
    username: 'incharge_it',
    role: 'dept_exam_incharge',
    departmentCode: 'IT',
  };
  const inchargeDetails = await examWorkflowService.getDepartmentExamDetails('IT', inchargeItAuth, db);
  assert(inchargeDetails.success === true, 'Department In-charge (IT) receives and views IT examination details');
  assert(inchargeDetails.workflow.status === 'FORWARDED_TO_DEPT_INCHARGE', 'Department In-charge confirms status is FORWARDED_TO_DEPT_INCHARGE');

  let inchargeCrossDept = false;
  try {
    await examWorkflowService.getDepartmentExamDetails('ECE', inchargeItAuth, db);
  } catch {
    inchargeCrossDept = true;
  }
  assert(inchargeCrossDept === true, 'Department In-charge (IT) is REJECTED from accessing ECE details (Strict 403)');

  // ── TEST 7: Role Responsibilities - Result Processing & Publication Restrictions ──
  console.log('\n--- 7. Testing Result Processing & Publication Enforcement ---');

  // Test Controller enforcement on Result Processing:
  const resultController = require('../src/controllers/resultController');

  // Entrance In-charge attempting to process results -> Must be rejected
  let entranceExamProcessingBlocked = false;
  const mockReqEntrance = {
    auth: { sub: 'entrance_incharge', role: 'entrance_exam_incharge' },
    body: {},
  };
  const mockResEntrance = {
    status: (code) => ({
      json: (data) => {
        if (code === 403) entranceExamProcessingBlocked = true;
        return data;
      },
    }),
  };
  await resultController.processResults(mockReqEntrance, mockResEntrance);
  assert(entranceExamProcessingBlocked === true, 'Entrance Exam In-charge is BLOCKED from processing results (403 Forbidden)');

  // Entrance Exam In-charge evaluates candidate responses
  await db.collection('candidate_evaluations').updateOne(
    { candidateAppId: 'PHD20260007' },
    {
      $set: {
        evaluationId: 'EVAL_TEST_IT_01',
        candidateAppId: 'PHD20260007',
        examSessionId: 'SESSION_IT_01',
        departmentCode: 'IT',
        departmentShortName: 'IT',
        departmentName: 'Information Technology',
        totalScore: 78,
        correctCount: 52,
        incorrectCount: 20,
        unansweredCount: 28,
        verified: true,
        evaluationStatus: 'Verified',
        finalizedAt: new Date(),
        evaluatedBy: 'entrance_incharge',
        evaluatedAt: new Date(),
      },
    },
    { upsert: true }
  );

  // Associate Dean processes candidate examination scores (150 -> 30, ranking, verification)
  let associateDeanProcessingSuccess = false;
  const mockReqDeanProcess = {
    auth: { sub: 'dean_computer', role: 'associate_dean' },
    body: { examination: 'Ph.D. Entrance Examination' },
  };
  const mockResDeanProcess = {
    status: (code) => ({
      json: (data) => {
        if (code === 200 || data.success) associateDeanProcessingSuccess = true;
        return data;
      },
    }),
  };
  await resultController.processResults(mockReqDeanProcess, mockResDeanProcess);
  assert(associateDeanProcessingSuccess === true, 'Associate Dean processes and verifies results successfully (HTTP 200)');

  // Associate Dean attempting to publish results -> Must be rejected
  let associateDeanPublishBlocked = false;
  const mockReqDeanPublish = {
    auth: { sub: 'dean_computer', role: 'associate_dean' },
    body: {},
  };
  const mockResDeanPublish = {
    status: (code) => ({
      json: (data) => {
        if (code === 403) associateDeanPublishBlocked = true;
        return data;
      },
    }),
  };
  await resultController.publishFinalResults(mockReqDeanPublish, mockResDeanPublish);
  assert(associateDeanPublishBlocked === true, 'Associate Dean is BLOCKED from publishing final examination results (403 Forbidden)');

  // Entrance Exam In-charge attempting to publish results -> Must be rejected
  let entrancePublishBlocked = false;
  await resultController.publishFinalResults(mockReqEntrance, {
    status: (code) => ({
      json: (data) => {
        if (code === 403) entrancePublishBlocked = true;
        return data;
      },
    }),
  });
  assert(entrancePublishBlocked === true, 'Entrance Exam In-charge is BLOCKED from publishing final examination results (403 Forbidden)');

  // Research Director CAN publish
  let rdPublishAllowed = false;
  const mockReqRD = {
    auth: { sub: 'research_director', role: 'research_director' },
    body: { approvalNote: 'Approved by RD' },
  };
  const mockResRD = {
    status: (code) => ({
      json: (data) => {
        if (code === 200 || data.success) rdPublishAllowed = true;
        return data;
      },
    }),
  };
  await resultController.publishFinalResults(mockReqRD, mockResRD);
  assert(rdPublishAllowed === true, 'Research Director alone has authority to publish final results (HTTP 200)');

  // Reset IT workflow state to FORWARDED_TO_HOD so HOD can forward it interactively in the portal
  await db.collection('examination_forwarding_workflow').updateOne(
    { departmentCode: 'IT' },
    {
      $set: {
        status: 'FORWARDED_TO_HOD',
        stage: 'HOD',
        forwardedToHodAt: new Date(),
        forwardedToHodBy: 'dean_computer',
        forwardedToInchargeAt: null,
        forwardedToInchargeBy: null,
      },
    }
  );

  console.log('\n================================================================');
  console.log(`TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('================================================================\n');

  process.exit(failed === 0 ? 0 : 1);
}

runTests().catch((err) => {
  console.error('Fatal error running tests:', err);
  process.exit(1);
});
