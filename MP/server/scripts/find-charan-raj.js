const { getPoeRpDb } = require('../src/config/db');

async function findCharanRaj() {
  const db = await getPoeRpDb();
  const client = db.client;
  const adminDb = client.db('phd_admission_system');
  const poeDb = client.db('poe_rp_db');

  console.log('--- SEARCHING CHARAN RAJ IN poe_rp_db ---');
  for (const colName of ['not_cleared_exam_can_cse', 'cleared_exam_can_cse', 'examination_results', 'candidate_evaluations', 'eligible_candidates_cse', 'eligible_candidates']) {
    try {
      const docs = await poeDb.collection(colName).find({
        $or: [
          { name: { $regex: 'charan', $options: 'i' } },
          { candidateName: { $regex: 'charan', $options: 'i' } },
        ]
      }).toArray();
      if (docs.length > 0) {
        console.log(`=== poe_rp_db.${colName} (${docs.length} found) ===`);
        for (const d of docs) {
          console.log(JSON.stringify(d, null, 2));
        }
      }
    } catch(e) {
      console.warn(`Error in ${colName}:`, e.message);
    }
  }

  console.log('\n--- SEARCHING CHARAN RAJ IN phd_admission_system ---');
  for (const colName of ['eligible_candidates_cse', 'eligible_candidates']) {
    try {
      const docs = await adminDb.collection(colName).find({
        $or: [
          { name: { $regex: 'charan', $options: 'i' } },
          { candidateName: { $regex: 'charan', $options: 'i' } }
        ]
      }).toArray();
      if (docs.length > 0) {
        console.log(`=== phd_admission_system.${colName} (${docs.length} found) ===`);
        for (const d of docs) {
          console.log(JSON.stringify(d, null, 2));
        }
      }
    } catch(e) {
      console.warn(`Error in ${colName}:`, e.message);
    }
  }

  process.exit(0);
}

findCharanRaj().catch(err => {
  console.error(err);
  process.exit(1);
});
