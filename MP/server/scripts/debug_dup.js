'use strict';
const { MongoClient } = require('../node_modules/mongodb');
require('../node_modules/dotenv').config({ path: './.env' });

async function check() {
  const client = new MongoClient(process.env.MONGODB_URI);
  try {
    await client.connect();
    const db = client.db('poe_rp_db');
    const res22 = await db.collection('examination_results').find({
      $or: [{ candidateAppId: 'PHD20260022' }, { resultId: 'RES-2026-PHD20260022' }]
    }).toArray();
    console.log('examination_results for 22:', res22.map(r => ({ _id: r._id, resultId: r.resultId, candidateAppId: r.candidateAppId, published: r.published })));

    const eval22 = await db.collection('candidate_evaluations').find({ candidateAppId: 'PHD20260022' }).toArray();
    console.log('candidate_evaluations for 22 count:', eval22.length, eval22.map(e => ({ _id: e._id, candidateAppId: e.candidateAppId, verified: e.verified })));

    const res67 = await db.collection('examination_results').find({
      $or: [{ candidateAppId: 'PHD20260067' }, { resultId: 'RES-2026-PHD20260067' }]
    }).toArray();
    console.log('examination_results for 67:', res67.map(r => ({ _id: r._id, resultId: r.resultId, candidateAppId: r.candidateAppId, published: r.published })));

    const eval67 = await db.collection('candidate_evaluations').find({ candidateAppId: 'PHD20260067' }).toArray();
    console.log('candidate_evaluations for 67 count:', eval67.length, eval67.map(e => ({ _id: e._id, candidateAppId: e.candidateAppId, verified: e.verified })));

    const indexes = await db.collection('examination_results').indexes();
    console.log('examination_results indexes:', indexes.map(i => ({ name: i.name, key: i.key, unique: i.unique })));
  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    await client.close();
  }
}
check();
