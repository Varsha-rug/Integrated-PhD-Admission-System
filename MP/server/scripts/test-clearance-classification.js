'use strict';

const dns = require('dns');
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch (e) {}

const { getAdmissionDb, getPoeRpDb } = require('../src/config/db');
const { migrateAllDepartmentClearance, getClearanceMigrationSummary } = require('../src/services/clearanceMigrationService');
const { getDepartmentClearedExamCandidates, getDepartmentNotClearedExamCandidates } = require('../src/services/departmentDataService');

async function testClearance() {
  console.log('--- Testing Complete Clearance Classification & Department Migration ---\n');

  const admDb = await getAdmissionDb();
  const poeDb = await getPoeRpDb();

  // Seed sample verified evaluations in poeDb for testing
  // 1. IT: K. Balaji (PHD20260004) - Score 82/150 (CLEARED)
  await poeDb.collection('candidate_evaluations').updateOne(
    { candidateAppId: 'PHD20260004' },
    {
      $set: {
        evaluationId: 'EVAL-IT-0004',
        candidateAppId: 'PHD20260004',
        candidateName: 'K. Balaji',
        departmentShortName: 'IT',
        departmentName: 'Information Technology',
        totalScore: 82,
        examinationScore150: 82,
        convertedScore30: 16.4,
        verified: true,
        isCleared: true,
      },
    },
    { upsert: true }
  );

  // 2. IT: V. Jayanthi (PHD20260010) - Score 48/150 (NOT CLEARED)
  await poeDb.collection('candidate_evaluations').updateOne(
    { candidateAppId: 'PHD20260010' },
    {
      $set: {
        evaluationId: 'EVAL-IT-0010',
        candidateAppId: 'PHD20260010',
        candidateName: 'V. Jayanthi',
        departmentShortName: 'IT',
        departmentName: 'Information Technology',
        totalScore: 48,
        examinationScore150: 48,
        convertedScore30: 9.6,
        verified: true,
        isCleared: false,
      },
    },
    { upsert: true }
  );

  // 3. CSE: A. Muthu (PHD20260003) - Score 95/150 (CLEARED)
  await poeDb.collection('candidate_evaluations').updateOne(
    { candidateAppId: 'PHD20260003' },
    {
      $set: {
        evaluationId: 'EVAL-CSE-0003',
        candidateAppId: 'PHD20260003',
        candidateName: 'A. Muthu',
        departmentShortName: 'CSE',
        departmentName: 'Computer Science and Engineering',
        totalScore: 95,
        examinationScore150: 95,
        convertedScore30: 19.0,
        verified: true,
        isCleared: true,
      },
    },
    { upsert: true }
  );

  // Execute migration
  const result = await migrateAllDepartmentClearance({
    dryRun: false,
    targetAdmissionDb: admDb,
    targetPoeRpDb: poeDb,
  });

  console.log('Migration Execution Complete:');
  console.log(`  Total Cleared: ${result.totalClearedMigrated}`);
  console.log(`  Total Not-Cleared: ${result.totalNotClearedMigrated}`);
  console.log(`  Total Unresolved: ${result.totalUnresolved}`);

  // Query IT cleared
  const itCleared = await getDepartmentClearedExamCandidates('IT', {}, {}, poeDb);
  console.log('\nIT Cleared Candidates in cleared_exam_can_it:');
  itCleared.candidates.forEach(c => {
    console.log(`  [CLEARED] ${c.appId} - ${c.candidateName}: ${c.examinationScore150}/150 (${c.convertedScore30}/30) | Status: ${c.clearanceStatus}`);
  });

  // Query IT not-cleared
  const itNotCleared = await getDepartmentNotClearedExamCandidates('IT', {}, {}, poeDb);
  console.log('\nIT Not-Cleared Candidates in not_cleared_exam_can_it:');
  itNotCleared.candidates.forEach(c => {
    console.log(`  [NOT-CLEARED] ${c.appId} - ${c.candidateName}: ${c.examinationScore150}/150 (${c.convertedScore30}/30) | Status: ${c.clearanceStatus} (${c.resultStatus})`);
  });

  // Query CSE cleared
  const cseCleared = await getDepartmentClearedExamCandidates('CSE', {}, {}, poeDb);
  console.log('\nCSE Cleared Candidates in cleared_exam_can_cse:');
  cseCleared.candidates.forEach(c => {
    console.log(`  [CLEARED] ${c.appId} - ${c.candidateName}: ${c.examinationScore150}/150 (${c.convertedScore30}/30) | Status: ${c.clearanceStatus}`);
  });

  // Test idempotency: Run migration second time and verify counts don't double
  console.log('\n--- Testing Idempotency (Second Migration Run) ---');
  const secondRun = await migrateAllDepartmentClearance({
    dryRun: false,
    targetAdmissionDb: admDb,
    targetPoeRpDb: poeDb,
  });

  const itClearedSecond = await getDepartmentClearedExamCandidates('IT', {}, {}, poeDb);
  const itNotClearedSecond = await getDepartmentNotClearedExamCandidates('IT', {}, {}, poeDb);

  console.log(`IT Cleared Count after 2nd run: ${itClearedSecond.total} (Expected: 1)`);
  console.log(`IT Not-Cleared Count after 2nd run: ${itNotClearedSecond.total} (Expected: 1)`);

  if (itClearedSecond.total === 1 && itNotClearedSecond.total === 1) {
    console.log('\nIDEMPOTENCY TEST PASSED: No duplicate records created on repeated migration runs.');
  } else {
    console.error('\nIDEMPOTENCY TEST FAILED: Counts changed on repeated run.');
  }

  process.exit(0);
}

testClearance().catch(err => {
  console.error('Test error:', err);
  process.exit(1);
});
