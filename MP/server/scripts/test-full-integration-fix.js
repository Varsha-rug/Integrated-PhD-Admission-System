'use strict';

process.env.USE_LOCAL_DB = 'true';
const { getPoeRpDb, getAdmissionDb } = require('../src/config/db');
const applicantService = require('../src/services/applicantService');
const conductionService = require('../src/services/conductionService');
const departmentDataService = require('../src/services/departmentDataService');
const evaluationService = require('../src/services/evaluationService');
const resultService = require('../src/services/resultService');
const questionPaperService = require('../src/services/questionPaperService');
const schedulingService = require('../src/services/schedulingService');

const distributionService = require('../src/services/distributionService');

function assert(condition, message) {
  if (!condition) {
    console.error(`  [FAIL] ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
  console.log(`  [PASS] ${message}`);
}

async function runFullIntegrationTest() {
  console.log('========================================================================');
  console.log('POE-RP: COMPLETE APPLICATION INTEGRATION & DASHBOARDS VERIFICATION');
  console.log('========================================================================\n');

  const db = await getPoeRpDb();
  const admDb = await getAdmissionDb();

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 1: ADMIN DATA & CANDIDATE REGISTRY
  // ──────────────────────────────────────────────────────────────────────────
  console.log('--- TEST 1: ADMIN DASHBOARD DATA & APPLICANT INTEGRITY ---');
  const allCandidatesRes = await applicantService.getEligibleCandidates({});
  assert(allCandidatesRes.count > 0, `Admin retrieves candidate registry (${allCandidatesRes.count} candidates found)`);
  assert(allCandidatesRes.records.every(c => c.app_id && c.name), 'All candidate records have valid app_id and name');
  assert(allCandidatesRes.records.some(c => c.dept_code === 'CE'), 'Civil Engineering candidates exist');
  assert(allCandidatesRes.records.some(c => c.dept_code === 'EEE'), 'Electrical & Electronics Engineering candidates exist');
  assert(allCandidatesRes.records.some(c => c.dept_code === 'IT'), 'Information Technology candidates exist');

  // Verify projection contains mail_id and phone_no
  const sampleCand = allCandidatesRes.records[0];
  assert(sampleCand.mail_id !== undefined, `mail_id present in candidate projection (${sampleCand.mail_id})`);

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 2: DEPARTMENT IN-CHARGE ATTENDANCE REMARK & DEPARTMENT TABLES
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST 2: DEPARTMENT IN-CHARGE REMARKS & DEPARTMENT TABLES ---');
  // 2a. Pre-seed exam session for EEE
  await db.collection('exam_sessions').updateOne(
    { sessionId: 'SES_EEE_E2E' },
    { $set: { sessionId: 'SES_EEE_E2E', departmentShortName: 'EEE', status: 'ACTIVE', academicYear: '2026-27' } },
    { upsert: true }
  );

  // 2b. Save remark 'Present'
  const eeeAppId = 'PHD20260007';
  const saveRes = await conductionService.saveSessionAttendance({
    sessionId: 'SES_EEE_E2E',
    candidateAppId: eeeAppId,
    status: 'Present',
    user: { username: 'incharge_eee', departmentCode: 'EEE' },
  });
  assert(saveRes.success, 'Remark "Present" saved successfully by EEE In-Charge');

  // Verify written to can_exam_marks_eee
  const eeeRecord = await db.collection('can_exam_marks_eee').findOne({ app_id: eeeAppId });
  assert(eeeRecord !== null, 'Candidate record exists in can_exam_marks_eee');
  assert(eeeRecord.remark === 'Present', `can_exam_marks_eee has remark = "Present" (got: ${eeeRecord.remark})`);
  assert(eeeRecord.exam_score === null, 'Existing exam_score is NOT overwritten or fabricated');

  // Verify getSessionAttendance returns latest value
  let attendanceList = await conductionService.getSessionAttendance('SES_EEE_E2E', { departmentCode: 'EEE' });
  assert(attendanceList.some(r => r.candidateAppId === eeeAppId && r.remark === 'Present'), 'getSessionAttendance returns remark = "Present" for EEE candidate');

  // 2c. Update directly in database to 'Absent' (e.g. backend operation or external sync)
  await db.collection('can_exam_marks_eee').updateOne(
    { app_id: eeeAppId },
    { $set: { remark: 'Absent' } }
  );
  attendanceList = await conductionService.getSessionAttendance('SES_EEE_E2E', { departmentCode: 'EEE' });
  assert(attendanceList.some(r => r.candidateAppId === eeeAppId && r.remark === 'Absent'), 'Direct database remark update to "Absent" is immediately reflected when fetched');

  // 2d. Clear remark (empty before verification)
  await conductionService.saveSessionAttendance({
    sessionId: 'SES_EEE_E2E',
    candidateAppId: eeeAppId,
    status: '',
    user: { username: 'incharge_eee', departmentCode: 'EEE' },
  });
  const eeeCleared = await db.collection('can_exam_marks_eee').findOne({ app_id: eeeAppId });
  assert(eeeCleared.remark === '', 'Empty remark before verification clears remark cleanly in database');

  // 2e. Reject invalid remark
  let threwInvalid = false;
  try {
    await conductionService.saveSessionAttendance({
      sessionId: 'SES_EEE_E2E',
      candidateAppId: eeeAppId,
      status: 'UnknownStatus',
      user: { username: 'incharge_eee', departmentCode: 'EEE' },
    });
  } catch (err) {
    threwInvalid = true;
  }
  assert(threwInvalid, 'Invalid remark status is strictly rejected with validation error');

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 3: DEPARTMENT DATA ISOLATION (NO RECORD LEAKAGE)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST 3: DEPARTMENT DATA ISOLATION ---');
  await db.collection('exam_sessions').updateOne(
    { sessionId: 'SES_ECE_E2E' },
    { $set: { sessionId: 'SES_ECE_E2E', departmentShortName: 'ECE', status: 'ACTIVE' } },
    { upsert: true }
  );
  const eceAppId = 'PHD20260006';
  await conductionService.saveSessionAttendance({
    sessionId: 'SES_ECE_E2E',
    candidateAppId: eceAppId,
    status: 'Present',
    user: { username: 'incharge_ece', departmentCode: 'ECE' },
  });
  const eceDoc = await db.collection('can_exam_marks_ece').findOne({ app_id: eceAppId });
  assert(eceDoc !== null && eceDoc.remark === 'Present', 'ECE candidate remark saved to can_exam_marks_ece');

  // Verify ECE candidate does NOT exist in can_exam_marks_eee
  const leakDoc = await db.collection('can_exam_marks_eee').findOne({ app_id: eceAppId });
  assert(leakDoc === null, 'Department isolation verified: ECE candidate does not leak into can_exam_marks_eee');

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 4: ENTRANCE IN-CHARGE & RESEARCH DIRECTOR PAPER WORKFLOW
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST 4: QUESTION PAPER CONDUCTION WORKFLOW ---');
  // Check that department paper exists
  const paper = await questionPaperService.getDepartmentPaper(1); // IT
  assert(paper !== null, 'Question paper for IT department exists');

  // Entrance In-charge finalizes paper
  const finalizeRes = await distributionService.finalizeQuestionPaper(1, { username: 'entrance_incharge', role: 'entrance_exam_incharge' });
  assert(finalizeRes.success, 'Paper finalized by Entrance In-Charge');

  // Transfer to Research Director
  const transferRes = await distributionService.transferPapersToResearchDirector('IT', { username: 'entrance_incharge', role: 'entrance_exam_incharge' });
  assert(transferRes.success, 'Paper securely transferred to Research Director');

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 5: EVALUATION SCORE CONVERSION & PERSISTENCE (150 -> 30)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST 5: EVALUATION SCORE CONVERSION & CAN_EXAM_MARKS PERSISTENCE ---');
  const ceAppId = 'PHD20260001';
  // Save an evaluated mark of 120/150 for CE
  const evalSave = await departmentDataService.saveDepartmentMarks('CE', {
    app_id: ceAppId,
    name: 'R. Vigneshwar',
    examinationScore150: 120,
    status: 'EVALUATED',
  });
  assert(evalSave.success, 'Score saved to can_exam_marks_ce');
  assert(evalSave.exam_score === 24.00, `Score 120/150 converted to exactly 24.00 out of 30 (got: ${evalSave.exam_score})`);

  // Verify that setting an attendance remark preserves the evaluated score!
  await conductionService.saveSessionAttendance({
    sessionId: 'SES_CE_E2E',
    candidateAppId: ceAppId,
    status: 'Present',
    user: { username: 'incharge_ce', departmentCode: 'CE' },
  });
  const ceDocAfterAttendance = await db.collection('can_exam_marks_ce').findOne({ app_id: ceAppId });
  assert(ceDocAfterAttendance.remark === 'Present', 'Attendance remark "Present" recorded in can_exam_marks_ce');
  assert(ceDocAfterAttendance.exam_score === 24.00, 'Evaluated score 24.00 was PRESERVED and not overwritten by attendance update');
  assert(ceDocAfterAttendance.examinationScore150 === 120, 'Original score 120/150 was PRESERVED');

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 6: ASSOCIATE DEAN RESULT REVIEW & PUBLICATION
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST 6: ASSOCIATE DEAN RESULT REVIEW & PUBLISHING ---');
  // Associate dean for Civil & Related Branch: covers CE and CHE
  const deanGroup = departmentDataService.ASSOCIATE_DEAN_GROUPS.civil_related;
  assert(deanGroup !== undefined, 'Associate Dean group civil_related exists');
  assert(deanGroup.departments.includes('CE') && deanGroup.departments.includes('CHE'), 'Civil Associate Dean covers CE and CHE');

  // Get department marks for CE
  const ceMarks = await departmentDataService.getDepartmentMarks('CE');
  assert(ceMarks.success && ceMarks.marks.length > 0, `CE marks retrieved (${ceMarks.marks.length} candidates)`);
  assert(ceMarks.marks.some(m => m.app_id === ceAppId), 'CE evaluated candidate present in Associate Dean review list');

  console.log('\n========================================================================');
  console.log('ALL INTEGRATION TESTS PASSED SUCCESSFULLY! FULL DATA INTEGRITY CONFIRMED');
  console.log('========================================================================\n');
}

runFullIntegrationTest().catch((err) => {
  console.error('\nIntegration test suite failure:', err);
  process.exit(1);
});
