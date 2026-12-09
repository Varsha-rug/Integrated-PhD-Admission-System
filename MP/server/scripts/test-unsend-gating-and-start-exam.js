'use strict';

process.env.USE_LOCAL_DB = 'true';
const assert = require('assert');
const path = require('path');
const dotenv = require('dotenv');
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const distributionService = require('../src/services/distributionService');
const conductionService = require('../src/services/conductionService');
const conductionController = require('../src/controllers/conductionController');
const { getPoeRpDb } = require('../src/config/db');

async function runTests() {
  console.log('=== Running POE-RP Verification: Unsend, Gating & Candidate Start ===');
  const db = await getPoeRpDb();
  await db.collection('timetables').updateOne(
    { academicYear: '2026–27' },
    { $set: { status: 'PUBLISHED' } }
  );
  await conductionService.initializeSessionsFromTimetable('admin');
  await db.collection('exam_sessions').updateOne(
    { departmentShortName: 'CHE' },
    {
      $set: {
        sessionId: 'SES-2026-11-01-SundayFN-D7',
        academicYear: '2026–27',
        examinationName: 'Ph.D. Entrance Examination',
        departmentId: 7,
        departmentName: 'Chemical Engineering',
        departmentShortName: 'CHE',
        date: '2026-11-01',
        displayDate: '01.11.2026',
        dayName: 'Sunday',
        slotLabel: 'Sunday FN',
        startTime: '10:00',
        endTime: '13:00',
        timeLabel: '10:00 AM – 01:00 PM',
        candidateCount: 1,
        durationMinutes: 180,
        status: 'SCHEDULED',
        paperStatus: 'Ready',
        totalQuestions: 100,
      }
    },
    { upsert: true }
  );

  // Test 1: Unsend Transfer (Entrance In-Charge -> RD)
  console.log('\n--- 1. Testing Unsend Transfer to Research Director ---');
  const testDept = 'CHE';
  const entranceUser = { username: 'entrance_admin', role: 'entrance_exam_incharge' };
  const rdUser = { username: 'research_director', role: 'research_director' };
  const deanUser = { username: 'dean_civil', role: 'associate_dean', assignedDepartments: ['CE', 'CHE'] };

  // Make sure paper is finalized
  await db.collection('question_papers').updateOne(
    { departmentShortName: testDept },
    { $set: { workflowState: 'FINALIZED', status: 'Ready' } }
  );

  // Transfer to RD
  const transferRes = await distributionService.transferPapersToResearchDirector(testDept, entranceUser);
  assert(transferRes.success, 'Transfer should succeed');
  let paperDoc = await db.collection('question_papers').findOne({ departmentShortName: testDept });
  assert.strictEqual(paperDoc.workflowState, 'TRANSFERRED_TO_RESEARCH_DIRECTOR', 'State must be TRANSFERRED_TO_RESEARCH_DIRECTOR');
  console.log('✔ Paper transferred to RD successfully');

  // Unsend transfer
  const unsendTransferRes = await distributionService.unsendTransferToResearchDirector({
    departmentCodes: [testDept],
    user: entranceUser,
    reason: 'Testing unsend transfer'
  });
  assert(unsendTransferRes.success, 'Unsend transfer should succeed');
  paperDoc = await db.collection('question_papers').findOne({ departmentShortName: testDept });
  assert.strictEqual(paperDoc.workflowState, 'FINALIZED', 'State must revert to FINALIZED');
  console.log('✔ Unsend transfer succeeded, reverted to FINALIZED');

  // Test 2: Unsend Release (RD -> Associate Deans)
  console.log('\n--- 2. Testing Unsend Release to Associate Deans ---');
  // Re-transfer to RD first
  await distributionService.transferPapersToResearchDirector(testDept, entranceUser);
  
  // Find or pick session for CHE
  const cheSession = await db.collection('exam_sessions').findOne({ departmentShortName: testDept });
  assert(cheSession, 'CHE session must exist');

  // Release to Deans
  const releaseRes = await distributionService.releasePapersToAssociateDeans({
    sessionId: cheSession.sessionId,
    user: rdUser,
    isEmergencyOverride: true,
    overrideReason: 'Test release'
  });
  assert(releaseRes.success, 'Release to Deans should succeed');
  paperDoc = await db.collection('question_papers').findOne({ departmentShortName: testDept });
  assert.strictEqual(paperDoc.workflowState, 'RELEASED_TO_ASSOCIATE_DEANS', 'State must be RELEASED_TO_ASSOCIATE_DEANS');
  console.log('✔ Paper released to Associate Deans');

  // Unsend release
  const unsendReleaseRes = await distributionService.unsendReleaseToAssociateDeans({
    sessionId: cheSession.sessionId,
    user: rdUser,
    reason: 'Testing unsend release'
  });
  assert(unsendReleaseRes.success, 'Unsend release should succeed');
  paperDoc = await db.collection('question_papers').findOne({ departmentShortName: testDept });
  assert.strictEqual(paperDoc.workflowState, 'TRANSFERRED_TO_RESEARCH_DIRECTOR', 'State must revert to TRANSFERRED_TO_RESEARCH_DIRECTOR');
  console.log('✔ Unsend release succeeded, reverted to TRANSFERRED_TO_RESEARCH_DIRECTOR');

  // Test 3: Unsend Forward (Associate Dean -> Department)
  console.log('\n--- 3. Testing Unsend Forward to Department ---');
  // Re-release to Deans first
  await distributionService.releasePapersToAssociateDeans({
    sessionId: cheSession.sessionId,
    user: rdUser,
    isEmergencyOverride: true,
    overrideReason: 'Test re-release'
  });

  // Forward to Department
  const forwardRes = await distributionService.forwardPaperToDepartment({
    sessionId: cheSession.sessionId,
    user: deanUser,
    isEmergencyOverride: true,
    overrideReason: 'Test forwarding'
  });
  assert(forwardRes.success, 'Forward to Dept should succeed');
  paperDoc = await db.collection('question_papers').findOne({ departmentShortName: testDept });
  assert.strictEqual(paperDoc.workflowState, 'FORWARDED_TO_DEPARTMENTS', 'State must be FORWARDED_TO_DEPARTMENTS');
  console.log('✔ Paper forwarded to Department In-Charge');

  // Unsend forward
  const unsendForwardRes = await distributionService.unsendForwardToDepartment({
    sessionId: cheSession.sessionId,
    user: deanUser,
    reason: 'Testing unsend forward'
  });
  assert(unsendForwardRes.success, 'Unsend forward should succeed');
  paperDoc = await db.collection('question_papers').findOne({ departmentShortName: testDept });
  assert.strictEqual(paperDoc.workflowState, 'RELEASED_TO_ASSOCIATE_DEANS', 'State must revert to RELEASED_TO_ASSOCIATE_DEANS');
  console.log('✔ Unsend forward succeeded, reverted to RELEASED_TO_ASSOCIATE_DEANS');

  // Test 4: Gating - Civil vs Chemical Conduction Check
  console.log('\n--- 4. Testing Conduction Gating for Civil vs Chemical ---');
  // Civil session: ensure paper is NOT forwarded
  const civilSession = await db.collection('exam_sessions').findOne({ departmentShortName: 'CE' });
  if (civilSession) {
    await db.collection('exam_sessions').updateOne(
      { sessionId: civilSession.sessionId },
      { $set: { status: 'SCHEDULED', paperWorkflowState: 'TRANSFERRED_TO_RESEARCH_DIRECTOR' } }
    );
    await db.collection('question_papers').updateOne(
      { departmentShortName: 'CE' },
      { $set: { workflowState: 'TRANSFERRED_TO_RESEARCH_DIRECTOR' } }
    );

    const openCivilRes = await conductionService.openSession(civilSession.sessionId, 'civil_admin');
    assert.strictEqual(openCivilRes.success, false, 'Opening Civil exam without paper forwarded must fail');
    assert.strictEqual(openCivilRes.error, 'PAPER_NOT_FORWARDED', 'Error code must be PAPER_NOT_FORWARDED');
    console.log('✔ Civil exam correctly blocked when QP is not forwarded:', openCivilRes.message);
  }

  // Test 5: Candidate Start Examination without sessionId in req.body
  console.log('\n--- 5. Testing Candidate Start Exam (Auto-resolving Session ID) ---');
  // Forward CHE paper and open session for test candidate
  await distributionService.releasePapersToAssociateDeans({
    sessionId: cheSession.sessionId,
    user: rdUser,
    isEmergencyOverride: true,
  });
  await distributionService.forwardPaperToDepartment({
    sessionId: cheSession.sessionId,
    user: deanUser,
    isEmergencyOverride: true,
  });
  await db.collection('exam_sessions').updateOne(
    { sessionId: cheSession.sessionId },
    { $set: { status: 'SCHEDULED' } }
  );
  const openCheRes = await conductionService.openSession(cheSession.sessionId, 'che_admin');
  assert(openCheRes.success, 'Opening Chemical exam when QP is forwarded must succeed');
  console.log('✔ Chemical exam successfully opened');

  // Test candidate controller invocation with empty body ({})
  let mockResStatus = null;
  let mockResJson = null;
  const mockRes = {
    status(code) {
      mockResStatus = code;
      return this;
    },
    json(data) {
      mockResJson = data;
      return this;
    }
  };

  const mockReq = {
    body: {}, // No sessionId provided
    auth: {
      sub: 'PHD20260006',
      role: 'candidate',
      departmentShortName: 'CHE',
      departmentCode: 'CHE',
      departmentId: cheSession.departmentId,
    }
  };

  await conductionController.startAttempt(mockReq, mockRes);
  console.log('mockResStatus:', mockResStatus, 'mockResJson:', mockResJson);
  assert.strictEqual(mockResStatus, 200, `Candidate startAttempt with empty body should return 200, got ${mockResStatus}`);
  assert(mockResJson.success, 'Attempt must succeed');
  assert(mockResJson.attemptId, 'Attempt ID must be returned');
  console.log('✔ Candidate exam started successfully with auto-resolved sessionId! Attempt ID:', mockResJson.attemptId);

  console.log('\n=== ALL TESTS PASSED SUCCESSFULLY! ===');
  process.exit(0);
}

runTests().catch((err) => {
  console.error('Test error:', err);
  process.exit(1);
});
