const { connect, getAdmissionDb, getPoeRpDb, disconnect } = require('../src/config/db');

async function run() {
  try {
    await connect();
    const examDb = await getPoeRpDb();
    const admDb = await getAdmissionDb();

    console.log('Exam DB name:', examDb.databaseName);
    console.log('Admission DB name:', admDb.databaseName);

    // List collections in admDb
    const admColls = await admDb.listCollections().toArray();
    console.log('Admission DB collections:', admColls.map(c => c.name));

    for (const c of admColls) {
      if (c.name.startsWith('eligible_candidates_')) {
        const count = await admDb.collection(c.name).countDocuments();
        const sample = await admDb.collection(c.name).find().limit(5).toArray();
        console.log(`\n${c.name} (count: ${count}):`);
        console.log(sample.map(s => ({
          _id: s._id,
          app_id: s.app_id,
          dept_id: s.dept_id,
          name: s.name
        })));
      }
    }

    // List collections in examDb
    const examColls = await examDb.listCollections().toArray();
    console.log('\nExam DB collections:', examColls.map(c => c.name));

    for (const c of examColls) {
      if (c.name.includes('candidate') || c.name.includes('result') || c.name.includes('written') || c.name.includes('exam_marks')) {
        const count = await examDb.collection(c.name).countDocuments();
        const sample = await examDb.collection(c.name).find().limit(5).toArray();
        console.log(`\n${c.name} (count: ${count}):`);
        console.log(sample.map(s => ({
          _id: s._id,
          app_id: s.app_id,
          dept_id: s.dept_id,
          deptId: s.deptId,
          name: s.name,
          rollNo: s.rollNo,
          dept_code: s.dept_code,
          exam_score: s.exam_score
        })));
      }
    }
  } catch (err) {
    console.error('Error:', err);
  } finally {
    await disconnect();
  }
}

run();
