/**
 * Clean duplicate question papers and synchronize exam_sessions workflowState
 */
const { getPoeRpDb } = require('../src/config/db');

async function cleanDuplicates() {
  const db = await getPoeRpDb();
  console.log('[1] Connected to DB.');

  const allPapers = await db.collection('question_papers').find({}).toArray();
  console.log(`Total question papers found: ${allPapers.length}`);

  // Canonical departments to keep
  const deptSeen = new Map();
  const toDelete = [];

  // Sort papers so ones with workflowState come first, then latest updatedAt
  allPapers.sort((a, b) => {
    const aHasState = Boolean(a.workflowState);
    const bHasState = Boolean(b.workflowState);
    if (aHasState && !bHasState) return -1;
    if (!aHasState && bHasState) return 1;
    return (b.updatedAt ? new Date(b.updatedAt).getTime() : 0) - (a.updatedAt ? new Date(a.updatedAt).getTime() : 0);
  });

  for (const p of allPapers) {
    const code = p.departmentShortName ? String(p.departmentShortName).toUpperCase().trim() : null;
    if (!code) {
      console.log(`Marking orphan paper without department for deletion: ${p._id}`);
      toDelete.push(p._id);
      continue;
    }

    if (deptSeen.has(code)) {
      console.log(`Marking duplicate paper for ${code} for deletion: ${p._id} (keeping ${deptSeen.get(code)._id})`);
      toDelete.push(p._id);
    } else {
      deptSeen.set(code, p);
    }
  }

  if (toDelete.length > 0) {
    const delRes = await db.collection('question_papers').deleteMany({ _id: { $in: toDelete } });
    console.log(`Deleted ${delRes.deletedCount} duplicate/orphan question papers.`);
  }

  // Ensure CS and ECE have workflowState: 'TRANSFERRED_TO_RESEARCH_DIRECTOR' and update their exam_sessions
  for (const code of ['CS', 'ECE']) {
    const paper = deptSeen.get(code);
    const now = new Date();
    await db.collection('question_papers').updateOne(
      { departmentShortName: code },
      {
        $set: {
          workflowState: 'TRANSFERRED_TO_RESEARCH_DIRECTOR',
          transferredToDirectorAt: paper?.transferredToDirectorAt || now,
          status: 'Ready',
          updatedAt: now,
        },
      }
    );

    await db.collection('exam_sessions').updateOne(
      { departmentShortName: code },
      {
        $set: {
          workflowState: 'TRANSFERRED_TO_RESEARCH_DIRECTOR',
          transferredToDirectorAt: paper?.transferredToDirectorAt || now,
        },
      }
    );
    console.log(`Synchronized ${code} question paper & exam session to TRANSFERRED_TO_RESEARCH_DIRECTOR.`);
  }

  // Check remaining question papers
  const remaining = await db.collection('question_papers').find({}, { projection: { departmentShortName: 1, departmentId: 1, workflowState: 1, status: 1 } }).toArray();
  console.log('\n--- REMAINING CLEAN QUESTION PAPERS ---');
  console.table(remaining);

  // Check exam sessions
  const sessions = await db.collection('exam_sessions').find({}, { projection: { sessionId: 1, departmentShortName: 1, workflowState: 1, status: 1 } }).toArray();
  console.log('\n--- EXAM SESSIONS ---');
  console.table(sessions);

  // Create unique index on departmentShortName so duplicates can NEVER be inserted again
  try {
    await db.collection('question_papers').createIndex({ departmentShortName: 1 }, { unique: true });
    console.log('Created unique index on question_papers.departmentShortName.');
  } catch (idxErr) {
    console.warn('Index notice:', idxErr.message);
  }

  console.log('\n✓ Clean-up complete!');
  process.exit(0);
}

cleanDuplicates().catch((err) => {
  console.error(err);
  process.exit(1);
});
