'use strict';

const path = require('path');
const dotenv = require('dotenv');
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const { MongoClient } = require('mongodb');

async function searchAll() {
  const uri = process.env.MONGODB_URI;
  const client = new MongoClient(uri);
  await client.connect();

  const dbs = ['poe_rp_db', 'phd_admission_system'];

  for (const dbName of dbs) {
    const db = client.db(dbName);
    const collections = await db.listCollections().toArray();
    console.log(`\n=== Database: ${dbName} (${collections.length} collections) ===`);

    for (const colInfo of collections) {
      const col = db.collection(colInfo.name);
      // Search for PHD20260051
      const countCand = await col.countDocuments({
        $or: [
          { candidateAppId: 'PHD20260051' },
          { app_id: 'PHD20260051' },
          { appId: 'PHD20260051' },
          { candidateId: 'PHD20260051' },
          { username: 'PHD20260051' }
        ]
      });
      if (countCand > 0) {
        console.log(`  Found in ${colInfo.name}: ${countCand} records`);
        const docs = await col.find({
          $or: [
            { candidateAppId: 'PHD20260051' },
            { app_id: 'PHD20260051' },
            { appId: 'PHD20260051' },
            { candidateId: 'PHD20260051' },
            { username: 'PHD20260051' }
          ]
        }).toArray();
        for (const d of docs) {
          console.log(`    Doc keys: ${Object.keys(d).join(', ')}`);
          if (d.answers) console.log(`    answers: count=${Object.keys(d.answers).length}, sample=${JSON.stringify(d.answers).slice(0, 100)}`);
          if (d.score !== undefined || d.totalScore !== undefined || d.marksObtained !== undefined || d.exam_score !== undefined) {
            console.log(`    scores: totalScore=${d.totalScore}, score=${d.score}, exam_score=${d.exam_score}, marksObtained=${d.marksObtained}, correctCount=${d.correctCount}`);
          }
          if (d.evaluatorNotes) console.log(`    evaluatorNotes: ${d.evaluatorNotes}`);
          if (d.remarks) console.log(`    remarks: ${d.remarks}`);
          if (d.breakdown) {
            const answered = d.breakdown.filter(b => b.candidateAnswer);
            console.log(`    breakdown: total=${d.breakdown.length}, answered=${answered.length}`);
          }
        }
      }

      // Also search if any doc has score 28 or 42 (28/100 -> 42/150)
      const count28 = await col.countDocuments({
        $or: [
          { totalScore: 28 },
          { score: 28 },
          { marksObtained: 28 },
          { correctCount: 28 },
          { score: 42 },
          { totalScore: 42 }
        ]
      });
      if (count28 > 0) {
        console.log(`  [Score 28/42 check] Found in ${colInfo.name}: ${count28} records`);
        const docs28 = await col.find({
          $or: [
            { totalScore: 28 },
            { score: 28 },
            { marksObtained: 28 },
            { correctCount: 28 },
            { score: 42 },
            { totalScore: 42 }
          ]
        }).toArray();
        for (const d of docs28) {
          console.log(`    Candidate: ${d.candidateAppId || d.app_id || d.appId}, totalScore=${d.totalScore}, correct=${d.correctCount}`);
        }
      }
    }
  }

  // Check audit logs or verification logs
  const verifLogs = await client.db('poe_rp_db').collection('evaluation_verification_logs').find({
    candidateAppId: 'PHD20260051'
  }).toArray();
  console.log('\nVerification logs for PHD20260051:', verifLogs);

  await client.close();
}

searchAll().catch(e => {
  console.error(e);
  process.exit(1);
});
