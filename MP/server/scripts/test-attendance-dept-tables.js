'use strict';

process.env.USE_LOCAL_DB = 'true';
const conductionService = require('../src/services/conductionService');
const { getPoeRpDb } = require('../src/config/db');

async function runTest() {
  const db = await getPoeRpDb();

  // 1. Pre-seed exam session for EEE
  await db.collection('exam_sessions').updateOne(
    { sessionId: 'SES_EEE_TEST' },
    { $set: { sessionId: 'SES_EEE_TEST', departmentShortName: 'EEE', status: 'ACTIVE' } },
    { upsert: true }
  );

  console.log('--- Test 1: saveSessionAttendance -> Present for EEE candidate PHD20260007 ---');
  const saveRes = await conductionService.saveSessionAttendance({
    sessionId: 'SES_EEE_TEST',
    candidateAppId: 'PHD20260007',
    status: 'Present',
    user: { username: 'incharge_eee', departmentCode: 'EEE' },
  });
  console.log('Save result:', saveRes.success, saveRes.message);

  // Check can_exam_marks_eee
  const eeeDoc = await db.collection('can_exam_marks_eee').findOne({ app_id: 'PHD20260007' });
  console.log('can_exam_marks_eee record:', eeeDoc?.app_id, 'remark:', eeeDoc?.remark, 'exam_score:', eeeDoc?.exam_score);
  if (eeeDoc?.remark !== 'Present') {
    throw new Error(`Expected remark "Present" in can_exam_marks_eee, got: ${eeeDoc?.remark}`);
  }

  // Check getSessionAttendance
  const attList = await conductionService.getSessionAttendance('SES_EEE_TEST', { departmentCode: 'EEE' });
  console.log('getSessionAttendance returned:', attList.length, 'records, status:', attList[0]?.status, 'remark:', attList[0]?.remark);
  if (attList[0]?.remark !== 'Present') {
    throw new Error(`Expected getSessionAttendance to return remark "Present", got: ${attList[0]?.remark}`);
  }

  // 2. Direct database modification to can_exam_marks_eee -> Absent
  console.log('\n--- Test 2: Direct DB update in can_exam_marks_eee -> Absent ---');
  await db.collection('can_exam_marks_eee').updateOne(
    { app_id: 'PHD20260007' },
    { $set: { remark: 'Absent' } }
  );

  const attListAfterDbChange = await conductionService.getSessionAttendance('SES_EEE_TEST', { departmentCode: 'EEE' });
  console.log('After DB change, getSessionAttendance returned:', attListAfterDbChange[0]?.remark);
  if (attListAfterDbChange[0]?.remark !== 'Absent') {
    throw new Error(`Expected getSessionAttendance to return "Absent" after direct DB update, got: ${attListAfterDbChange[0]?.remark}`);
  }

  // 3. Validation test: invalid remark rejected
  console.log('\n--- Test 3: Validation: invalid status rejected ---');
  try {
    await conductionService.saveSessionAttendance({
      sessionId: 'SES_EEE_TEST',
      candidateAppId: 'PHD20260007',
      status: 'InvalidStatus',
      user: { username: 'incharge_eee', departmentCode: 'EEE' },
    });
    throw new Error('FAILED: Invalid status should have thrown');
  } catch (err) {
    if (err.message.includes('INVALID_ATTENDANCE_STATUS')) {
      console.log('Validation correctly rejected invalid status:', err.message);
    } else {
      throw err;
    }
  }

  // 4. Test ECE Department Isolation
  console.log('\n--- Test 4: ECE Department Attendance Isolation ---');
  await db.collection('exam_sessions').updateOne(
    { sessionId: 'SES_ECE_TEST' },
    { $set: { sessionId: 'SES_ECE_TEST', departmentShortName: 'ECE', status: 'ACTIVE' } },
    { upsert: true }
  );

  await conductionService.saveSessionAttendance({
    sessionId: 'SES_ECE_TEST',
    candidateAppId: 'PHD20260006',
    status: 'Present',
    user: { username: 'incharge_ece', departmentCode: 'ECE' },
  });

  const eceDoc = await db.collection('can_exam_marks_ece').findOne({ app_id: 'PHD20260006' });
  console.log('can_exam_marks_ece record:', eceDoc?.app_id, 'remark:', eceDoc?.remark);
  if (eceDoc?.remark !== 'Present') {
    throw new Error(`Expected remark "Present" in can_exam_marks_ece, got: ${eceDoc?.remark}`);
  }

  // Verify ECE record does not leak into EEE
  const leakDoc = await db.collection('can_exam_marks_eee').findOne({ app_id: 'PHD20260006' });
  if (leakDoc) {
    throw new Error('CROSS-DEPARTMENT LEAK: ECE candidate found in can_exam_marks_eee!');
  }
  console.log('Confirmed: No cross-department leakage between ECE and EEE!');

  console.log('\n========================================');
  console.log('ALL DEPARTMENT TABLE ATTENDANCE TESTS PASSED!');
  console.log('========================================');
}

runTest().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
