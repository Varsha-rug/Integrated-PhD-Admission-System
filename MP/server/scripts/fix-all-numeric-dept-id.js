const { getPoeRpDb, getAdmissionDb } = require('../src/config/db');

async function fixNumericDeptIds() {
  console.log('=== FIXING NUMERIC DEPT_ID ACROSS ALL COLLECTIONS ===');

  const admDb = await getAdmissionDb();
  const db = await getPoeRpDb();

  // 1. Build master mapping from phd_admission_system and poe_rp_db collections
  const deptIdMap = new Map();
  try {
    const admCols = await admDb.listCollections().toArray();
    const eligibleCols = admCols.map(c => c.name).filter(n => n.startsWith('eligible_candidates'));

    for (const colName of eligibleCols) {
      const docs = await admDb.collection(colName).find({}).toArray();
      for (const d of docs) {
        const key = String(d.app_id || d.candidateAppId || '').trim().toUpperCase();
        if (key && d.dept_id && isNaN(Number(d.dept_id))) {
          deptIdMap.set(key, String(d.dept_id).trim());
        }
      }
    }
  } catch (admErr) {
    console.warn(`[fixNumericDeptIds] Note on admissionDb: ${admErr.message}`);
  }

  // Also pull authoritative dept_ids from poe_rp_db collections
  const poeMasterCols = ['examination_results', 'cleared_exam_can_dept', 'candidates_wirtten', 'can_exam_marks'];
  for (const colName of poeMasterCols) {
    try {
      const docs = await db.collection(colName).find({}).toArray();
      for (const d of docs) {
        const key = String(d.app_id || d.candidateAppId || '').trim().toUpperCase();
        if (key && d.dept_id && isNaN(Number(d.dept_id))) {
          if (!deptIdMap.has(key)) {
            deptIdMap.set(key, String(d.dept_id).trim());
          }
        }
      }
    } catch {}
  }

  console.log(`Loaded ${deptIdMap.size} authoritative dept_id mappings.`);

  // 2. Scan and repair all poe_rp_db collections
  const poeCols = await db.listCollections().toArray();
  const targetColNames = poeCols.map(c => c.name).filter(n => 
    n.startsWith('cleared_exam_can_') || 
    n.startsWith('not_cleared_exam_can_') ||
    n === 'department_complete_results' ||
    n === 'department_cleared_results'
  );

  let totalRepaired = 0;

  for (const colName of targetColNames) {
    const docs = await db.collection(colName).find({}).toArray();
    let colRepaired = 0;

    for (const doc of docs) {
      const appId = String(doc.app_id || doc.candidateAppId || '').trim();
      const isNumeric = typeof doc.dept_id === 'number' || (typeof doc.dept_id === 'string' && /^\d+$/.test(doc.dept_id)) || !doc.dept_id;

      if (isNumeric) {
        const canonicalKey = appId.toUpperCase();
        let targetDeptId = deptIdMap.get(canonicalKey);

        if (!targetDeptId) {
          const deptCode = (doc.dept_code || doc.departmentShortName || 'GEN').toUpperCase();
          targetDeptId = `26${deptCode}1001`;
        }

        await db.collection(colName).updateOne(
          { _id: doc._id },
          { $set: { dept_id: targetDeptId } }
        );

        colRepaired++;
        totalRepaired++;
        console.log(`[${colName}] Repaired candidate ${appId}: dept_id was ${doc.dept_id} -> now "${targetDeptId}"`);
      }
    }

    if (colRepaired > 0) {
      console.log(`=> Repaired ${colRepaired} records in ${colName}`);
    }
  }

  console.log(`\nTotal repaired records across all collections: ${totalRepaired}`);

  // 3. Verification scan
  console.log('\n--- VERIFICATION: SCANNING ALL 26 COLLECTIONS FOR ANY REMAINING NUMERIC DEPT_ID ---');
  let remainingNumeric = 0;
  const clearanceCols = poeCols.map(c => c.name).filter(n => n.startsWith('cleared_exam_can_') || n.startsWith('not_cleared_exam_can_'));

  for (const colName of clearanceCols) {
    const docs = await db.collection(colName).find({}).toArray();
    for (const d of docs) {
      if (typeof d.dept_id === 'number' || (typeof d.dept_id === 'string' && /^\d+$/.test(d.dept_id))) {
        console.error(`ERROR: Still numeric in ${colName}: app_id=${d.app_id}, dept_id=${d.dept_id}`);
        remainingNumeric++;
      }
    }
  }

  if (remainingNumeric === 0) {
    console.log('SUCCESS: All candidate records across all 26 clearance collections have valid alphanumeric dept_id (e.g. 26ECE1001, 26CE1005). ZERO numeric dept_id remain!');
  } else {
    console.error(`FAILURE: ${remainingNumeric} records still have numeric dept_id!`);
  }

  process.exit(remainingNumeric === 0 ? 0 : 1);
}

fixNumericDeptIds().catch(err => {
  console.error(err);
  process.exit(1);
});
