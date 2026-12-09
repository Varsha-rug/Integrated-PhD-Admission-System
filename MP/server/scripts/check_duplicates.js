const dns = require('dns');
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch (e) {}

const { getAdmissionDb, getExamDb } = require('../src/config/db');

async function test() {
  try {
    const admDb = await getAdmissionDb();
    console.log('--- ADMISSION COLLECTIONS ---');
    let cols = [];
    if (typeof admDb.listCollections === 'function') {
      const cursor = admDb.listCollections();
      cols = typeof cursor.toArray === 'function' ? await cursor.toArray() : (Array.isArray(cursor) ? cursor : []);
    }
    for (const c of cols) {
      if (c.name.includes('candidate') || c.name.includes('eligible') || c.name.includes('applicant')) {
        const count = await admDb.collection(c.name).countDocuments();
        console.log('Collection:', c.name, 'Count:', count);
        const matches = await admDb.collection(c.name).find({
          $or: [
            { name: { $regex: 'rugmani', $options: 'i' } },
            { app_id: 'PHD20260060' }
          ]
        }).toArray();
        if (matches.length > 0) {
          console.log(`  Found ${matches.length} matches in ${c.name}:`);
          matches.forEach(m => console.log('    _id:', m._id, 'app_id:', m.app_id, 'name:', m.name, 'dept:', m.dept_code || m.dept));
        }
      }
    }

    const exDb = await getExamDb();
    console.log('\n--- EXAM COLLECTIONS ---');
    let exCols = [];
    if (typeof exDb.listCollections === 'function') {
      const cursor = exDb.listCollections();
      exCols = typeof cursor.toArray === 'function' ? await cursor.toArray() : (Array.isArray(cursor) ? cursor : []);
    }
    for (const c of exCols) {
      if (c.name.includes('candidate') || c.name.includes('ticket') || c.name.includes('account') || c.name.includes('eval') || c.name.includes('result')) {
        const count = await exDb.collection(c.name).countDocuments();
        console.log('Collection:', c.name, 'Count:', count);
        const matches = await exDb.collection(c.name).find({
          $or: [
            { candidateName: { $regex: 'rugmani', $options: 'i' } },
            { name: { $regex: 'rugmani', $options: 'i' } },
            { appId: 'PHD20260060' },
            { app_id: 'PHD20260060' },
            { candidateAppId: 'PHD20260060' }
          ]
        }).toArray();
        if (matches.length > 0) {
          console.log(`  Found ${matches.length} matches in ${c.name}:`);
          matches.forEach(m => console.log('    _id:', m._id, 'appId:', m.appId || m.candidateAppId || m.app_id, 'name:', m.candidateName || m.name));
        }
      }
    }
  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

test();
