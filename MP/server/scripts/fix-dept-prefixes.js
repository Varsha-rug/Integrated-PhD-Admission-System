const { getPoeRpDb, getAdmissionDb } = require('../src/config/db');

async function fixDeptPrefixes() {
  const db = await getPoeRpDb();
  const admDb = await getAdmissionDb();

  // Load admission mapping per dept
  const admCols = await admDb.listCollections().toArray();
  const eligibleCols = admCols.map(c => c.name).filter(n => n.startsWith('eligible_candidates_'));

  const deptMap = new Map(); // `${appId}_${deptCode}` -> dept_id
  for (const colName of eligibleCols) {
    const code = colName.replace('eligible_candidates_', '').toUpperCase();
    const docs = await admDb.collection(colName).find({}).toArray();
    for (const d of docs) {
      const key = String(d.app_id || '').trim().toUpperCase();
      if (key && d.dept_id) {
        deptMap.set(`${key}_${code}`, String(d.dept_id).trim());
        // Handle alias like MAT -> MATH, CHY -> CHEM
        if (code === 'MAT') deptMap.set(`${key}_MATH`, String(d.dept_id).trim());
        if (code === 'CHEMISTRY') deptMap.set(`${key}_CHEM`, String(d.dept_id).trim());
      }
    }
  }

  console.log(`Loaded ${deptMap.size} department-specific mappings from admission collections.`);

  // Check examination_results
  const examResults = await db.collection('examination_results').find({}).toArray();
  let fixedExam = 0;
  for (const r of examResults) {
    const appId = String(r.candidateAppId || r.app_id || '').toUpperCase().trim();
    const deptCode = String(r.departmentShortName || r.dept_code || '').toUpperCase().trim();
    const correctDeptId = deptMap.get(`${appId}_${deptCode}`);
    if (correctDeptId && r.dept_id !== correctDeptId) {
      console.log(`[examination_results] Fixing ${appId} in ${deptCode}: was ${r.dept_id} -> now ${correctDeptId}`);
      await db.collection('examination_results').updateOne(
        { _id: r._id },
        { $set: { dept_id: correctDeptId } }
      );
      fixedExam++;
    }
  }
  console.log(`Fixed ${fixedExam} records in examination_results.`);

  // Check candidates_wirtten
  const written = await db.collection('candidates_wirtten').find({}).toArray();
  let fixedWritten = 0;
  for (const r of written) {
    const appId = String(r.app_id || '').toUpperCase().trim();
    const deptCode = String(r.dept_code || '').toUpperCase().trim();
    const correctDeptId = deptMap.get(`${appId}_${deptCode}`);
    if (correctDeptId && r.dept_id !== correctDeptId) {
      console.log(`[candidates_wirtten] Fixing ${appId} in ${deptCode}: was ${r.dept_id} -> now ${correctDeptId}`);
      await db.collection('candidates_wirtten').updateOne(
        { _id: r._id },
        { $set: { dept_id: correctDeptId } }
      );
      fixedWritten++;
    }
  }
  console.log(`Fixed ${fixedWritten} records in candidates_wirtten.`);

  // Check clearance collections
  const poeCols = await db.listCollections().toArray();
  const clearCols = poeCols.map(c => c.name).filter(n => n.startsWith('cleared_exam_can_') || n.startsWith('not_cleared_exam_can_'));
  let fixedClear = 0;
  for (const c of clearCols) {
    let colDept = '';
    if (c.startsWith('cleared_exam_can_')) colDept = c.replace('cleared_exam_can_', '').toUpperCase();
    if (c.startsWith('not_cleared_exam_can_')) colDept = c.replace('not_cleared_exam_can_', '').toUpperCase();
    if (colDept === 'MAT') colDept = 'MATH';
    if (colDept === 'CHY' || colDept === 'CHEMISTRY') colDept = 'CHEM';

    const docs = await db.collection(c).find({}).toArray();
    for (const d of docs) {
      const appId = String(d.app_id || '').toUpperCase().trim();
      const targetDept = colDept || String(d.dept_code || '').toUpperCase().trim();
      const correctDeptId = deptMap.get(`${appId}_${targetDept}`);
      if (correctDeptId && d.dept_id !== correctDeptId) {
        console.log(`[${c}] Fixing ${appId} in ${targetDept}: was ${d.dept_id} -> now ${correctDeptId}`);
        await db.collection(c).updateOne(
          { _id: d._id },
          { $set: { dept_id: correctDeptId } }
        );
        fixedClear++;
      }
    }
  }
  console.log(`Fixed ${fixedClear} records in clearance collections.`);

  process.exit(0);
}

fixDeptPrefixes().catch(console.error);
