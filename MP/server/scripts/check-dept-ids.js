const { getPoeRpDb, getAdmissionDb } = require('../src/config/db');

async function check() {
  const poeDb = await getPoeRpDb();
  const admDb = await getAdmissionDb();

  console.log('--- Checking admission collections ---');
  const admCols = await admDb.listCollections().toArray();
  for (const c of admCols) {
    const doc = await admDb.collection(c.name).findOne({ dept_id: { $exists: true } });
    if (doc) {
      console.log('Admission col:', c.name, 'dept_id sample:', doc.dept_id, typeof doc.dept_id, 'app_id:', doc.app_id);
    }
  }

  console.log('\n--- Checking POE-RP collections for numeric dept_id ---');
  const poeCols = await poeDb.listCollections().toArray();
  for (const c of poeCols) {
    const docs = await poeDb.collection(c.name).find({ dept_id: { $exists: true } }).limit(5).toArray();
    if (docs.length > 0) {
      console.log(`POE-RP ${c.name} sample dept_id:`, docs.map(d => `${d.app_id || d.candidateAppId}=>${d.dept_id} (${typeof d.dept_id})`));
    }
    const numDocs = await poeDb.collection(c.name).find({
      $or: [
        { dept_id: { $type: 'number' } },
        { dept_id: /^[0-9]+$/ }
      ]
    }).toArray();
    if (numDocs.length > 0) {
      console.log(`*** POE-RP ${c.name} HAS ${numDocs.length} NUMERIC dept_id:`, numDocs.slice(0, 5).map(d => ({ app_id: d.app_id, dept_id: d.dept_id })));
    }
  }

  console.log('\n--- Checking examination_results & department collections ---');
  const examRes = await poeDb.collection('examination_results').find({}).limit(5).toArray();
  console.log('examination_results sample:', examRes.map(r => ({
    appId: r.candidateAppId,
    departmentId: r.departmentId,
    dept_id: r.dept_id,
    dept_code: r.departmentShortName
  })));

  process.exit(0);
}

check().catch(console.error);
