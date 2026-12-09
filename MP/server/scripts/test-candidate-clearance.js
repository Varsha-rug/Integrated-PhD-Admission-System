const { getPoeRpDb } = require('../src/config/db');
const { updateExamScoreForCandidate } = require('../src/services/canExamMarksService');
const { convertExamScoreTo30 } = require('../src/services/departmentDataService');

async function testUpdate() {
  const db = await getPoeRpDb();

  console.log('Testing updateExamScoreForCandidate for PHD20260017 (ECE):');
  const ev = await db.collection('candidate_evaluations').findOne({ candidateAppId: 'PHD20260017' });
  console.log('Found eval:', ev.candidateAppId, 'totalScore:', ev.totalScore, 'dept:', ev.departmentShortName);
  const converted = convertExamScoreTo30(ev.totalScore);
  console.log('convertedScore30:', converted);

  const res = await updateExamScoreForCandidate(ev.candidateAppId, ev.departmentShortName, converted, db);
  console.log('Result of updateExamScoreForCandidate:', res);

  console.log('\nChecking not_cleared_exam_can_ece:');
  const notCl = await db.collection('not_cleared_exam_can_ece').findOne({ app_id: 'PHD20260017' });
  console.log('In not_cleared:', notCl ? 'YES' : 'NO');

  console.log('Checking cleared_exam_can_ece:');
  const cl = await db.collection('cleared_exam_can_ece').findOne({ app_id: 'PHD20260017' });
  console.log('In cleared:', cl ? 'YES' : 'NO');

  process.exit(0);
}

testUpdate().catch(console.error);
