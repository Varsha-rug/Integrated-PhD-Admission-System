'use strict';

/**
 * test-session-control.js
 * ─────────────────────────────────────────────────────────────────────────────
 * End-to-end verification suite for Session-Wise Examination Control
 */

require('../node_modules/dotenv').config({ path: './server/.env' });
const { getPoeRpDb, getAdmissionDb } = require('../src/config/db');
const conductionService = require('../src/services/conductionService');

let passedTests = 0;
let failedTests = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ PASS: ${message}`);
    passedTests++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failedTests++;
  }
}

async function runSessionControlTests() {
  console.log('\n========================================================================');
  console.log('POE-RP SESSION-WISE EXAMINATION CONTROL VERIFICATION SUITE');
  console.log('========================================================================\n');

  const db = await getPoeRpDb();

  // Test Group 1: Grouped Session Structure (Date -> Slot -> Departments)
  console.log('--- Test Group 1: Session-Wise Data & Grouping Structure ---');
  const allSessions = await conductionService.getAllSessions();
  assert(allSessions.length === 13, `All 13 Ph.D. departments represented in exam_sessions (found ${allSessions.length})`);

  const uniqueDates = [...new Set(allSessions.map((s) => s.date))].sort();
  assert(uniqueDates.length === 2, `Schedule spans exactly 2 dates (found ${uniqueDates.join(', ')})`);

  const slots = [...new Set(allSessions.map((s) => s.slotLabel))];
  assert(slots.includes('Saturday FN') && slots.includes('Saturday AN') && slots.includes('Sunday FN') && slots.includes('Sunday AN'),
    'All 4 slots present: Saturday FN, Saturday AN, Sunday FN, Sunday AN');

  for (const s of allSessions) {
    assert(s.candidateCount > 0, `Session ${s.departmentShortName} has candidateCount = ${s.candidateCount}`);
    assert(s.paperStatus === 'Ready' && s.totalQuestions === 100, `Session ${s.departmentShortName} paperStatus is Ready with 100 Qs`);
  }

  // Test Group 2: Access Gate Before Opening (Session is SCHEDULED)
  console.log('\n--- Test Group 2: Candidate Gate Before Opening (SCHEDULED) ---');
  // Target Department: CS (id: 3, Saturday FN)
  const csSession = allSessions.find((s) => s.departmentShortName === 'CS');
  assert(csSession !== undefined, 'Found CS examination session');

  // Ensure CS session is SCHEDULED
  await db.collection('exam_sessions').updateOne(
    { sessionId: csSession.sessionId },
    { $set: { status: 'SCHEDULED', openedAt: null, openedBy: null, closedAt: null, closedBy: null } }
  );

  // Candidate with CS authorization checks available session
  const csCandidateAuth = {
    sub: 'PHD-TEST-CS-001',
    role: 'candidate',
    departmentCode: 'CS',
    authorizedDepts: ['CS'],
  };

  const availBefore = await conductionService.getCandidateAvailableSession(csCandidateAuth);
  assert(availBefore.success === true, 'Candidate available-session query succeeded');
  assert(availBefore.session && availBefore.session.status === 'SCHEDULED', 'Candidate sees session status as SCHEDULED');

  // Candidate tries to start exam before session is opened
  const startBefore = await conductionService.startOrResumeExamAttempt(csCandidateAuth);
  assert(startBefore.success === false, 'Candidate attempt start BLOCKED before session is opened');
  assert(startBefore.error === 'NO_ACTIVE_SESSION', `Correct error code returned: ${startBefore.error}`);

  // Test Group 3: Admin Opens Examination (SCHEDULED -> ACTIVE)
  console.log('\n--- Test Group 3: Admin Open Examination Action ---');
  const openRes = await conductionService.openSession(csSession.sessionId, 'admin');
  assert(openRes.success === true, 'Admin successfully opened CS examination session');
  assert(openRes.status === 'ACTIVE', 'Session transitioned to ACTIVE (In Progress)');

  const csSessionDb = await db.collection('exam_sessions').findOne({ sessionId: csSession.sessionId });
  assert(csSessionDb.status === 'ACTIVE', 'Database persistence confirmed: session status is ACTIVE');
  assert(csSessionDb.openedBy === 'admin' && csSessionDb.openedAt instanceof Date, 'Audit tracking confirmed: openedBy and openedAt persisted');

  // Candidate immediately sees ACTIVE status
  const availActive = await conductionService.getCandidateAvailableSession(csCandidateAuth);
  assert(availActive.session && availActive.session.status === 'ACTIVE', 'Candidate screen immediately reflects ACTIVE (In Progress) session status');

  // Test Group 4: Strict Candidate Access & Eligibility Gate
  console.log('\n--- Test Group 4: Eligibility & Authorization Enforcement ---');
  // Unauthorized candidate from ME trying to enter CS exam
  const meCandidateAuth = {
    sub: 'PHD-TEST-ME-001',
    role: 'candidate',
    departmentCode: 'ME',
    authorizedDepts: ['ME'],
  };
  const unauthAttempt = await conductionService.startOrResumeExamAttempt(meCandidateAuth);
  assert(unauthAttempt.success === false, 'Unauthorized candidate blocked from accessing un-opened or unauthorized session');
  assert(unauthAttempt.error === 'NO_ACTIVE_SESSION', 'ME candidate blocked from CS exam session');

  // Authorized candidate enters CS exam
  const startActive = await conductionService.startOrResumeExamAttempt(csCandidateAuth);
  assert(startActive.success === true, 'Authorized candidate successfully entered active CS examination');
  assert(startActive.questions && startActive.questions.length === 100, 'Candidate received exactly 100 randomized MCQs');
  assert(startActive.status === 'IN_PROGRESS', 'Attempt status is IN_PROGRESS');

  const attemptId = startActive.attemptId;

  // Candidate saves an answer
  const saveRes = await conductionService.saveCandidateAnswer(csCandidateAuth, attemptId, 1, 'B');
  assert(saveRes.success === true, 'Candidate successfully saved answer for Q1 = B');

  // Test Group 5: Admin Closes Examination (ACTIVE -> CONCLUDED)
  console.log('\n--- Test Group 5: Admin Close Examination Action & Concluded Gate ---');
  const closeRes = await conductionService.closeSession(csSession.sessionId, 'admin');
  assert(closeRes.success === true, 'Admin successfully closed CS examination session');
  assert(closeRes.status === 'CONCLUDED', 'Session status transitioned to CONCLUDED (Closed)');

  const csSessionClosed = await db.collection('exam_sessions').findOne({ sessionId: csSession.sessionId });
  assert(csSessionClosed.status === 'CONCLUDED', 'Database persistence confirmed: session is CONCLUDED');

  // Candidate attempt automatically finalized
  const attemptDb = await db.collection('exam_attempts').findOne({ attemptId });
  assert(attemptDb.status === 'SUBMITTED', 'Candidate attempt was automatically SUBMITTED upon session closure');

  // Candidate blocked from saving further answers after closure
  const saveAfterClose = await conductionService.saveCandidateAnswer(csCandidateAuth, attemptId, 2, 'C');
  assert(saveAfterClose.success === false, 'Further answer submission blocked after session is closed');

  // Candidate blocked from restarting exam
  const startAfterClose = await conductionService.startOrResumeExamAttempt(csCandidateAuth);
  assert(startAfterClose.success === false, 'Candidate blocked from restarting after session closed');

  // Test Group 6: Safety, Preservation & Read-Only Constraints
  console.log('\n--- Test Group 6: Data Safety, Integrity & Preservation ---');
  // Clean up the temporary test attempt
  await db.collection('exam_attempts').deleteMany({ candidateAppId: { $regex: /^PHD-TEST-/ } });
  await db.collection('candidate_evaluations').deleteMany({ candidateAppId: { $regex: /^PHD-TEST-/ } });

  // Reset CS session back to SCHEDULED
  await db.collection('exam_sessions').updateOne(
    { sessionId: csSession.sessionId },
    { $set: { status: 'SCHEDULED', openedAt: null, openedBy: null, closedAt: null, closedBy: null } }
  );

  const accountCount = await db.collection('candidate_accounts').countDocuments({});
  assert(accountCount === 52, `Candidate accounts preserved: exactly 52 accounts (found ${accountCount})`);

  const ticketCount = await db.collection('hall_tickets').countDocuments({});
  assert(ticketCount === 69, `Hall tickets preserved: exactly 69 tickets (found ${ticketCount})`);

  const timetable = await db.collection('timetables').findOne({ academicYear: '2026–27' }, { sort: { revision: -1, generatedAt: -1 } });
  assert(timetable && timetable.status === 'PUBLISHED', 'Timetable remains PUBLISHED');

  const admDb = await getAdmissionDb();
  const rawEligibleCount = await admDb.collection('eligible_candidates').countDocuments({});
  assert(rawEligibleCount === 69, `phd_admission_system.eligible_candidates strictly preserved (69 candidate rows)`);

  console.log('\n========================================================================');
  console.log(`TEST RESULTS: ${passedTests} PASSED, ${failedTests} FAILED`);
  console.log('========================================================================\n');

  process.exit(failedTests > 0 ? 1 : 0);
}

runSessionControlTests().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
