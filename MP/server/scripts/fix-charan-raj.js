const { getPoeRpDb } = require('../src/config/db');

async function fixCharanRaj() {
  const db = await getPoeRpDb();
  console.log('[1] Connected to DB.');

  const filter = { app_id: 'PHD20260011' };

  // Find doc in not_cleared_exam_can_cse
  const notClearedDoc = await db.collection('not_cleared_exam_can_cse').findOne(filter);
  console.log('[2] not_cleared_exam_can_cse record:', notClearedDoc);

  if (notClearedDoc) {
    const clearedDoc = {
      ...notClearedDoc,
      isCleared: true,
      resultStatus: 'CLEARED',
    };

    // Upsert into cleared_exam_can_cse
    await db.collection('cleared_exam_can_cse').replaceOne(filter, clearedDoc, { upsert: true });
    console.log('[3] Upserted into cleared_exam_can_cse with isCleared: true, resultStatus: CLEARED.');

    // Delete from not_cleared_exam_can_cse
    await db.collection('not_cleared_exam_can_cse').deleteOne(filter);
    console.log('[4] Removed from not_cleared_exam_can_cse.');
  }

  // Verification
  const checkCleared = await db.collection('cleared_exam_can_cse').findOne(filter);
  const checkNotCleared = await db.collection('not_cleared_exam_can_cse').findOne(filter);

  console.log('\n--- VERIFICATION RESULT ---');
  console.log('In cleared_exam_can_cse:', checkCleared ? {
    app_id: checkCleared.app_id,
    name: checkCleared.name,
    examinationScore150: checkCleared.examinationScore150,
    exam_score: checkCleared.exam_score,
    isCleared: checkCleared.isCleared,
    resultStatus: checkCleared.resultStatus,
  } : 'NOT FOUND');
  console.log('In not_cleared_exam_can_cse:', checkNotCleared ? 'STILL FOUND (ERROR)' : 'CONFIRMED REMOVED (SUCCESS)');

  process.exit(0);
}

fixCharanRaj().catch(e => {
  console.error(e);
  process.exit(1);
});
