const { getPoeRpDb } = require('../src/config/db');

async function checkAndSyncSessions() {
  const db = await getPoeRpDb();
  const sessions = await db.collection('exam_sessions').find({}).toArray();
  const papers = await db.collection('question_papers').find({}).toArray();

  const paperMap = {};
  for (const p of papers) {
    if (p.departmentShortName) paperMap[p.departmentShortName.toUpperCase()] = p;
  }

  const WORKFLOW_HIERARCHY = {
    'DRAFT': 0,
    'FINALIZED': 1,
    'TRANSFERRED_TO_RESEARCH_DIRECTOR': 2,
    'RELEASED_TO_ASSOCIATE_DEANS': 3,
    'FORWARDED_TO_DEPARTMENTS': 4,
    'READY_TO_OPEN': 5,
    'IN_PROGRESS': 6,
    'CLOSED': 7,
  };

  let updatedCount = 0;
  for (const s of sessions) {
    const code = (s.departmentShortName || '').toUpperCase();
    const p = paperMap[code];

    const states = [s.workflowState, s.paperWorkflowState, p?.workflowState].filter(Boolean);
    let highest = 'DRAFT';
    let maxRank = -1;
    for (const st of states) {
      const rank = WORKFLOW_HIERARCHY[st] !== undefined ? WORKFLOW_HIERARCHY[st] : 0;
      if (rank > maxRank) {
        maxRank = rank;
        highest = st;
      }
    }

    if (s.workflowState !== highest || s.paperWorkflowState !== highest) {
      console.log(`Updating session ${s.sessionId} (${code}):`);
      console.log(`  workflowState was: "${s.workflowState}", paperWorkflowState was: "${s.paperWorkflowState}" -> new: "${highest}"`);
      await db.collection('exam_sessions').updateOne(
        { _id: s._id },
        { $set: { workflowState: highest, paperWorkflowState: highest } }
      );
      if (p && p.workflowState !== highest) {
        console.log(`  Updating question_papers ${code}: workflowState was: "${p.workflowState}" -> new: "${highest}"`);
        await db.collection('question_papers').updateOne(
          { _id: p._id },
          { $set: { workflowState: highest } }
        );
      }
      updatedCount++;
    }
  }

  console.log(`\nSynchronized ${updatedCount} sessions.`);
  process.exit(0);
}

checkAndSyncSessions().catch(console.error);
