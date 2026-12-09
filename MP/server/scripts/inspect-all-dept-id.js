const { getPoeRpDb, getAdmissionDb } = require('../src/config/db');

async function inspectAll() {
  const poeDb = await getPoeRpDb();
  const admDb = await getAdmissionDb();

  console.log('=== INSPECTING ADMISSION SYSTEM ELIGIBLE COLLECTIONS ===');
  const admCols = await admDb.listCollections().toArray();
  const eligibleCols = admCols.map(c => c.name).filter(n => n.startsWith('eligible_candidates'));

  for (const colName of eligibleCols) {
    const docs = await admDb.collection(colName).find({}).toArray();
    console.log(`\n[${colName}] count: ${docs.length}`);
    docs.slice(0, 4).forEach(d => {
      console.log(`  app_id: ${d.app_id}, dept_id: ${d.dept_id} (${typeof d.dept_id}), name: ${d.name}`);
    });
  }

  console.log('\n=== INSPECTING POE_RP_DB FOR ANY NUMERIC DEPT_ID ===');
  const poeCols = await poeDb.listCollections().toArray();
  for (const c of poeCols) {
    const docs = await poeDb.collection(c.name).find({}).toArray();
    const numericDocs = docs.filter(d => {
      const val = d.dept_id;
      return typeof val === 'number' || (typeof val === 'string' && /^\d+$/.test(val));
    });
    if (numericDocs.length > 0) {
      console.log(`[${c.name}] has ${numericDocs.length} numeric dept_id! Sample:`, numericDocs.slice(0, 3).map(d => ({ app_id: d.app_id || d.candidateAppId, dept_id: d.dept_id })));
    }
  }

  process.exit(0);
}

inspectAll().catch(console.error);
