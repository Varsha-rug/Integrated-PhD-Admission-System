const { getPoeRpDb } = require('../src/config/db');

async function syncTickets() {
  const db = await getPoeRpDb();
  console.log('[1] Connected to Atlas DB.');

  const latestTimetable = await db.collection('timetables').findOne(
    { status: 'PUBLISHED' },
    { sort: { revision: -1 } }
  );
  const activeRevision = latestTimetable?.revision || 7;
  console.log(`[2] Active published timetable revision: ${activeRevision}`);

  // Fetch all tickets
  const tickets = await db.collection('hall_tickets').find({}).toArray();
  console.log(`[3] Total hall tickets in database: ${tickets.length}`);

  let updatedCount = 0;
  for (const t of tickets) {
    const token = t.verificationToken;
    const publicUrl = `https://poe-rp-new.onrender.com/verify-hall-ticket/${token}`;
    
    await db.collection('hall_tickets').updateOne(
      { _id: t._id },
      {
        $set: {
          verificationUrl: publicUrl,
          timetableRevision: activeRevision,
        },
      }
    );
    updatedCount++;
  }

  console.log(`[4] Successfully updated ${updatedCount} hall tickets with public HTTPS verification URL and revision ${activeRevision}.`);

  // Verify sample ticket
  const sample = await db.collection('hall_tickets').findOne({});
  console.log('\n--- SAMPLE UPDATED TICKET ---');
  console.log({
    hallTicketNumber: sample.hallTicketNumber,
    appId: sample.appId,
    candidateName: sample.candidateName,
    departmentName: sample.departmentName,
    timetableRevision: sample.timetableRevision,
    verificationUrl: sample.verificationUrl,
  });

  process.exit(0);
}

syncTickets().catch((err) => {
  console.error(err);
  process.exit(1);
});
