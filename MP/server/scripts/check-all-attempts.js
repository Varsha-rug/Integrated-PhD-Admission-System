'use strict';

const path = require('path');
const dotenv = require('dotenv');
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const { MongoClient } = require('mongodb');

async function checkCandidate() {
  const uri = process.env.MONGODB_URI;
  const client = new MongoClient(uri);
  await client.connect();
  const db = client.db('poe_rp_db');

  const attempt = await db.collection('exam_attempts').findOne({
    $or: [{ candidateAppId: 'PHD20260051' }, { attemptId: 'ATT-SES-2026-09-26-SaturdayFN-D7-PHD20260051' }]
  });
  console.log('Attempt:', JSON.stringify(attempt, null, 2));

  const allAttempts = await db.collection('exam_attempts').find({}).toArray();
  console.log(`\nAll exam_attempts (${allAttempts.length}):`);
  for (const a of allAttempts) {
    console.log(`  id=${a.attemptId}, cand=${a.candidateAppId}, status=${a.status}, submittedAt=${a.submittedAt}, answers=${JSON.stringify(a.answers || {})}`);
  }

  const allEvals = await db.collection('candidate_evaluations').find({}).toArray();
  console.log(`\nAll candidate_evaluations (${allEvals.length}):`);
  for (const e of allEvals) {
    console.log(`  id=${e.evaluationId}, cand=${e.candidateAppId}, score=${e.totalScore}, correct=${e.correctCount}, unans=${e.unansweredCount}, status=${e.evaluationStatus}, verified=${e.verified}`);
  }

  await client.close();
}

checkCandidate().catch(console.error);
