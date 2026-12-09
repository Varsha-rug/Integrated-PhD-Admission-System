'use strict';

const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1', '192.168.1.1']);

const bcrypt = require('bcryptjs');
const { MongoClient } = require('mongodb');
require('dotenv').config();

const uri = process.env.MONGODB_URI;

async function seedDisposableDemoCandidate() {
  const client = new MongoClient(uri);
  await client.connect();
  const db = client.db('poe_rp_db_test_disposable');

  // Verify disposable DB name strictly
  if (db.databaseName !== 'poe_rp_db_test_disposable') {
    throw new Error('SAFETY ABORT: Refusing to seed demo candidate outside poe_rp_db_test_disposable');
  }

  const demoAppId = 'DEMO-STUDENT-2026';
  const demoEmail = 'demostudent@ptuniv.edu.in';
  const demoPassword = 'DemoStudent@2026';
  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(demoPassword, salt);

  const demoApplicant = {
    applicant_id: 'DEMO-CAND-001',
    name: 'Demo Student (PTU Verification)',
    email: demoEmail,
    password_hash: passwordHash,
    is_demo_account: true,
    applications: [
      {
        application_id: demoAppId,
        department: 'Information Technology',
        department_code: 'IT',
        status: 'ELIGIBLE',
        published_eligibility_result: 'ELIGIBLE',
        year: 2026,
      }
    ],
    created_at: new Date(),
  };

  await db.collection('demo_candidates').updateOne(
    { email: demoEmail },
    { $set: demoApplicant },
    { upsert: true }
  );

  console.log('Successfully seeded demo candidate into poe_rp_db_test_disposable.demo_candidates');
  console.log('Credentials:');
  console.log('  Email / Identifier:', demoEmail, 'or', demoAppId);
  console.log('  Password:', demoPassword);

  const readBack = await db.collection('demo_candidates').findOne({ email: demoEmail });
  console.log('Read-back verification:', {
    email: readBack.email,
    applicant_id: readBack.applicant_id,
    appCount: readBack.applications.length,
    eligible: readBack.applications[0].published_eligibility_result
  });

  await client.close();
}

seedDisposableDemoCandidate().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});
