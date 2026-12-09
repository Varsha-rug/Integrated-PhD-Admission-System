const { getPoeRpDb } = require('../src/config/db');

async function checkAll() {
  const db = await getPoeRpDb();
  const cols = await db.listCollections().toArray();
  const notClearedCols = cols.filter(c => c.name.startsWith('not_cleared_exam_can_')).map(c => c.name);

  console.log('--- CHECKING ALL not_cleared_exam_can_* FOR CANDIDATES WITH SCORE > 60 ---');
  let totalFound = 0;
  for (const cName of notClearedCols) {
    const wrongDocs = await db.collection(cName).find({
      $or: [
        { examinationScore150: { $gt: 60 } },
        { exam_score: { $gt: 12 } }
      ]
    }).toArray();
    if (wrongDocs.length > 0) {
      console.log(`Collection ${cName}: ${wrongDocs.length} candidate(s) with score > 60:`);
      for (const d of wrongDocs) {
        totalFound++;
        console.log(`  - ${d.app_id} | ${d.name} | exam150: ${d.examinationScore150} | score30: ${d.exam_score} | isCleared: ${d.isCleared} | resultStatus: ${d.resultStatus}`);
      }
    }
  }
  console.log(`\nTotal misplaced candidates found across all not_cleared collections: ${totalFound}`);

  const clearedCols = cols.filter(c => c.name.startsWith('cleared_exam_can_')).map(c => c.name);
  console.log('\n--- CHECKING ALL cleared_exam_can_* FOR CANDIDATES WITH SCORE <= 60 ---');
  let totalWrongCleared = 0;
  for (const cName of clearedCols) {
    const wrongDocs = await db.collection(cName).find({
      examinationScore150: { $lte: 60 }
    }).toArray();
    if (wrongDocs.length > 0) {
      console.log(`Collection ${cName}: ${wrongDocs.length} candidate(s) with score <= 60:`);
      for (const d of wrongDocs) {
        totalWrongCleared++;
        console.log(`  - ${d.app_id} | ${d.name} | exam150: ${d.examinationScore150} | score30: ${d.exam_score} | isCleared: ${d.isCleared} | resultStatus: ${d.resultStatus}`);
      }
    }
  }
  console.log(`Total misplaced candidates found across all cleared collections: ${totalWrongCleared}`);

  process.exit(0);
}

checkAll().catch(e => {
  console.error(e);
  process.exit(1);
});
