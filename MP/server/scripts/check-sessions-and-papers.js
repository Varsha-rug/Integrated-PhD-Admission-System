const { getPoeRpDb } = require('../src/config/db');

async function run() {
  const db = await getPoeRpDb();
  console.log('--- EXAM SESSIONS ---');
  const sessions = await db.collection('exam_sessions').find({}).toArray();
  for (const s of sessions) {
    console.log(`Session: "${s.sessionId}" | deptId: ${s.departmentId} | deptShort: "${s.departmentShortName}" | paperWorkflow: "${s.paperWorkflowState}"`);
  }

  console.log('\n--- QUESTION PAPERS ---');
  const papers = await db.collection('question_papers').find({}).toArray();
  for (const p of papers) {
    console.log(`Paper deptShort: "${p.departmentShortName}" | deptId: ${p.departmentId} | workflowState: "${p.workflowState}" | title: "${p.title}"`);
  }
  process.exit(0);
}

run().catch(console.error);
