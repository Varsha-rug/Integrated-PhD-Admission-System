const { getPoeRpDb, getAdmissionDb } = require('../src/config/db');

async function fix68() {
  const db = await getPoeRpDb();
  const admDb = await getAdmissionDb();

  const admDoc = await admDb.collection('eligible_candidates_che').findOne({ app_id: 'PHD20260068' });
  console.log('PHD20260068 in admission db:', admDoc);

  const poeDoc = await db.collection('cleared_exam_can_dept').findOne({ app_id: 'PHD20260068' });
  console.log('PHD20260068 in cleared_exam_can_dept:', poeDoc);

  if (admDoc && admDoc.dept_id) {
    await db.collection('cleared_exam_can_dept').updateOne(
      { app_id: 'PHD20260068' },
      { $set: { dept_id: admDoc.dept_id } }
    );
    console.log('Fixed cleared_exam_can_dept PHD20260068 to:', admDoc.dept_id);
  }

  process.exit(0);
}

fix68().catch(console.error);
