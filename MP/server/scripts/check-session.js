'use strict';

const path = require('path');
const dotenv = require('dotenv');
dotenv.config({ path: path.join(__dirname, '..', '.env') });
const { MongoClient } = require('mongodb');

async function main() {
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const db = client.db('poe_rp_db');
  const session = await db.collection('exam_sessions').findOne({ sessionId: 'SES-2026-09-26-SaturdayFN-D7' });
  console.log('Session:', session);
  const allSessions = await db.collection('exam_sessions').find({}).toArray();
  console.log('All sessions count:', allSessions.length);
  for (const s of allSessions) {
    console.log(`  id=${s.sessionId}, dept=${s.departmentShortName || s.departmentCode}, status=${s.status}`);
  }
  await client.close();
}

main().catch(console.error);
