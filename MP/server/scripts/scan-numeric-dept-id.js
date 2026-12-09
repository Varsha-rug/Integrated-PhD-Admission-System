const { getPoeRpDb } = require('../src/config/db');

async function scan() {
  const db = await getPoeRpDb();
  const cols = await db.listCollections().toArray();
  const targetCols = cols.map(c => c.name).filter(n => n.startsWith('cleared_exam_can_') || n.startsWith('not_cleared_exam_can_'));

  console.log('--- SCANNING DEPT_ID ACROSS ALL 26 COLLECTIONS ---');
  let totalNumeric = 0;
  for (const c of targetCols) {
    const docs = await db.collection(c).find({}).toArray();
    const numericDocs = docs.filter(d => typeof d.dept_id === 'number' || (typeof d.dept_id === 'string' && /^\d+$/.test(d.dept_id)));
    if (numericDocs.length > 0) {
      totalNumeric += numericDocs.length;
      console.log(`${c}: ${numericDocs.length} / ${docs.length} have numeric dept_id:`);
      for (const d of numericDocs) {
        console.log(`   app_id: ${d.app_id}, dept_id: ${d.dept_id} (${typeof d.dept_id}), name: ${d.name}, dept_code: ${d.dept_code}`);
      }
    }
  }
  console.log(`\nTotal numeric dept_id in 26 clearance collections: ${totalNumeric}`);

  console.log('\n--- CHECKING examination_results ---');
  const examResults = await db.collection('examination_results').find({}).toArray();
  const numericExam = examResults.filter(d => typeof d.departmentId === 'number' || typeof d.dept_id === 'number');
  console.log(`examination_results: ${numericExam.length} / ${examResults.length} have numeric departmentId`);
  if (numericExam.length > 0) {
    console.log('Sample examination_results:', numericExam.slice(0, 5).map(d => ({
      candidateAppId: d.candidateAppId,
      departmentId: d.departmentId,
      dept_id: d.dept_id,
      departmentShortName: d.departmentShortName
    })));
  }

  process.exit(0);
}

scan().catch(console.error);
