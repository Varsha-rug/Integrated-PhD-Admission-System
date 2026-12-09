const { getPoeRpDb } = require('../src/config/db');

async function inspectEceEng() {
  const db = await getPoeRpDb();

  console.log('=== NOT CLEARED ECE ===');
  const notClearedEce = await db.collection('not_cleared_exam_can_ece').find({}).toArray();
  for (const c of notClearedEce) {
    console.log(`app_id: ${c.app_id} | name: ${c.name} | exam_score: ${c.exam_score} | examinationScore150: ${c.examinationScore150} | attendance: ${c.attendance} | isCleared: ${c.isCleared} | resultStatus: ${c.resultStatus}`);
  }

  console.log('\n=== CLEARED ECE ===');
  const clearedEce = await db.collection('cleared_exam_can_ece').find({}).toArray();
  for (const c of clearedEce) {
    console.log(`app_id: ${c.app_id} | name: ${c.name} | exam_score: ${c.exam_score} | examinationScore150: ${c.examinationScore150} | attendance: ${c.attendance} | isCleared: ${c.isCleared} | resultStatus: ${c.resultStatus}`);
  }

  console.log('\n=== NOT CLEARED ENG ===');
  const notClearedEng = await db.collection('not_cleared_exam_can_eng').find({}).toArray();
  for (const c of notClearedEng) {
    console.log(`app_id: ${c.app_id} | name: ${c.name} | exam_score: ${c.exam_score} | examinationScore150: ${c.examinationScore150} | attendance: ${c.attendance} | isCleared: ${c.isCleared} | resultStatus: ${c.resultStatus}`);
  }

  console.log('\n=== CLEARED ENG ===');
  const clearedEng = await db.collection('cleared_exam_can_eng').find({}).toArray();
  for (const c of clearedEng) {
    console.log(`app_id: ${c.app_id} | name: ${c.name} | exam_score: ${c.exam_score} | examinationScore150: ${c.examinationScore150} | attendance: ${c.attendance} | isCleared: ${c.isCleared} | resultStatus: ${c.resultStatus}`);
  }

  console.log('\n=== EXAMINATION_RESULTS FOR ECE & ENG ===');
  const examResults = await db.collection('examination_results').find({
    departmentShortName: { $in: ['ECE', 'ENG', 'English', 'ENGLISH'] }
  }).toArray();
  for (const r of examResults) {
    console.log(`app_id: ${r.candidateAppId || r.app_id} | dept: ${r.departmentShortName} | score150: ${r.examinationScore150} | score30: ${r.convertedScore30} | totalScore: ${r.totalScore} | isCleared: ${r.isCleared} | verified: ${r.verified} | published: ${r.published}`);
  }

  console.log('\n=== CANDIDATE_EVALUATIONS FOR ECE & ENG ===');
  const evals = await db.collection('candidate_evaluations').find({
    $or: [
      { departmentShortName: { $in: ['ECE', 'ENG', 'English', 'ENGLISH'] } },
      { departmentCode: { $in: ['ECE', 'ENG', 'English', 'ENGLISH'] } }
    ]
  }).toArray();
  for (const e of evals) {
    console.log(`candidateAppId: ${e.candidateAppId} | dept: ${e.departmentShortName || e.departmentCode} | totalScore: ${e.totalScore} | evaluationStatus: ${e.evaluationStatus} | processingStatus: ${e.processingStatus}`);
  }

  process.exit(0);
}

inspectEceEng().catch(console.error);
