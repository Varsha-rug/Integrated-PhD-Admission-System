const dns = require('dns');
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch (e) {}

const { getPoeRpDb } = require('../src/config/db');
const { getEligibleCandidates } = require('../src/services/applicantService');
const { saveDepartmentMarks } = require('../src/services/departmentDataService');

async function test() {
  try {
    console.log('=== TEST 1: Check if Rugmani is returned from eligible_candidates_it ===');
    const res = await getEligibleCandidates({ department: 'IT' });
    console.log(`IT candidate count: ${res.records.length}`);
    const rugmani = res.records.find(r => r.name.toLowerCase().includes('rugmani') || r.app_id === 'PHD20260060');
    if (rugmani) {
      console.log('SUCCESS: Rugmani found in IT:', rugmani.app_id, rugmani.name, rugmani.dept_code);
    } else {
      console.log('FAILED: Rugmani not found in IT records:', res.records.map(r => `${r.app_id} (${r.name})`));
    }

    console.log('\n=== TEST 2: Verify Cleared vs Not-Cleared Separation in Database ===');
    const db = await getPoeRpDb();

    // 1. Candidate who CLEARED (e.g. score = 85 / 150 > 60)
    const clearedCandidate = {
      app_id: 'PHD20260099',
      dept_id: '26CE1099',
      name: 'Cleared Student',
      dept_code: 'CE',
      examinationScore150: 85,
    };
    await saveDepartmentMarks('CE', clearedCandidate, {}, db);

    // Check where cleared candidate is stored
    const inClearedCol = await db.collection('can_exam_marks_ce').findOne({ app_id: 'PHD20260099' });
    const inExamClearedMaster = await db.collection('exam_cleared_can').findOne({ app_id: 'PHD20260099' });
    const inNotClearedCol = await db.collection('can_marks_ce').findOne({ app_id: 'PHD20260099' });
    const inExamNotClearedMaster = await db.collection('exam_notcleared_can').findOne({ app_id: 'PHD20260099' });

    console.log('Cleared student (Score 85):');
    console.log('  In can_exam_marks_ce (cleared table):', inClearedCol ? 'YES' : 'NO');
    console.log('  In exam_cleared_can (cleared master):', inExamClearedMaster ? 'YES' : 'NO');
    console.log('  In can_marks_ce (not-cleared table):', inNotClearedCol ? 'YES (SHOULD BE NO)' : 'NO (CORRECT)');
    console.log('  In exam_notcleared_can (not-cleared master):', inExamNotClearedMaster ? 'YES (SHOULD BE NO)' : 'NO (CORRECT)');

    // 2. Candidate who DID NOT CLEAR (e.g. score = 45 / 150 <= 60)
    const notClearedCandidate = {
      app_id: 'PHD20260098',
      dept_id: '26CE1098',
      name: 'Not Cleared Student',
      dept_code: 'CE',
      examinationScore150: 45,
    };
    await saveDepartmentMarks('CE', notClearedCandidate, {}, db);

    const ncInClearedCol = await db.collection('can_exam_marks_ce').findOne({ app_id: 'PHD20260098' });
    const ncInExamClearedMaster = await db.collection('exam_cleared_can').findOne({ app_id: 'PHD20260098' });
    const ncInNotClearedCol = await db.collection('can_marks_ce').findOne({ app_id: 'PHD20260098' });
    const ncInExamNotClearedMaster = await db.collection('exam_notcleared_can').findOne({ app_id: 'PHD20260098' });

    console.log('\nNot cleared student (Score 45):');
    console.log('  In can_exam_marks_ce (cleared table):', ncInClearedCol ? 'YES (SHOULD BE NO)' : 'NO (CORRECT)');
    console.log('  In exam_cleared_can (cleared master):', ncInExamClearedMaster ? 'YES (SHOULD BE NO)' : 'NO (CORRECT)');
    console.log('  In can_marks_ce (not-cleared table):', ncInNotClearedCol ? 'YES' : 'NO');
    console.log('  In exam_notcleared_can (not-cleared master):', ncInExamNotClearedMaster ? 'YES' : 'NO');

  } catch (err) {
    console.error('Error in test:', err);
  } finally {
    process.exit(0);
  }
}

test();
