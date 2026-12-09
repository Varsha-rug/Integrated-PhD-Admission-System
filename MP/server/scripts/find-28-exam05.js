'use strict';

const path = require('path');
const dotenv = require('dotenv');
dotenv.config({ path: path.join(__dirname, '..', '.env') });
const { MongoClient } = require('mongodb');

async function main() {
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const poeDb = client.db('poe_rp_db');
  const admDb = client.db('phd_admission_system');

  // Search for any candidate who took exam 05 or has 28
  const allAccounts = await poeDb.collection('candidate_accounts').find({}).toArray();
  console.log('Total candidate_accounts:', allAccounts.length);
  for (const acc of allAccounts) {
    const examNos = (acc.eligibleExams || []).map(e => e.examNo);
    if (examNos.some(n => String(n).includes('5') || String(n).includes('05'))) {
      console.log(`Account with Exam 5/05: appId=${acc.appId}, name=${acc.name}, exams=${JSON.stringify(examNos)}`);
    }
  }

  // Check candidate PHD20260051 in all collections
  const p51Adm = await admDb.collection('eligible_candidates').findOne({ app_id: 'PHD20260051' });
  console.log('\nPHD20260051 in eligible_candidates:', p51Adm);

  // Check all collections for any mention of 28
  const collections = await poeDb.listCollections().toArray();
  for (const col of collections) {
    const found = await poeDb.collection(col.name).find({
      $or: [
        { totalScore: 28 },
        { score: 28 },
        { marksObtained: 28 },
        { correctAnswers: 28 },
        { correctCount: 28 },
        { answersCount: 28 },
        { score: '28' },
        { totalScore: '28' }
      ]
    }).toArray();
    if (found.length > 0) {
      console.log(`\nFound 28 in ${col.name}:`, found.map(f => ({ cand: f.candidateAppId || f.app_id || f.appId, id: f._id, score: f.totalScore || f.score || f.correctCount })));
    }
  }

  await client.close();
}

main().catch(console.error);
