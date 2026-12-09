'use strict';
require('../node_modules/dotenv').config({ path: './server/.env' });
const { getPoeRpDb } = require('../src/config/db');

async function syncSessions() {
  const db = await getPoeRpDb();
  const timetable = await db
    .collection('timetables')
    .findOne({ academicYear: '2026–27' }, { sort: { revision: -1, generatedAt: -1 } });
  
  if (!timetable || !timetable.entries) {
    console.error('No timetable entries found');
    process.exit(1);
  }

  for (const entry of timetable.entries) {
    await db.collection('exam_sessions').updateOne(
      { departmentId: entry.departmentId },
      {
        $set: {
          candidateCount: entry.candidateCount || 0,
          status: 'SCHEDULED',
          paperStatus: 'Ready',
          totalQuestions: 100,
          openedAt: null,
          openedBy: null,
          closedAt: null,
          closedBy: null,
          updatedAt: new Date(),
        },
      }
    );
  }

  const all = await db.collection('exam_sessions').find({}).toArray();
  console.log('Synchronized sessions count:', all.length);
  for (const s of all) {
    console.log(`- [${s.sessionId}] ${s.departmentShortName}: status=${s.status}, candidates=${s.candidateCount}, date=${s.date}, slot=${s.slotLabel}`);
  }
  process.exit(0);
}

syncSessions().catch((err) => {
  console.error(err);
  process.exit(1);
});
