const { getPoeRpDb } = require('../src/config/db');

async function check() {
  const db = await getPoeRpDb();
  const csSession = await db.collection('exam_sessions').findOne({ sessionId: 'SES-2026-09-26-SaturdayFN-D3' });
  console.log('CS Session:');
  console.log('  workflowState:', csSession?.workflowState);
  console.log('  paperWorkflowState:', csSession?.paperWorkflowState);

  const eceSession = await db.collection('exam_sessions').findOne({ sessionId: 'SES-2026-09-26-SaturdayFN-D4' });
  console.log('ECE Session:');
  console.log('  workflowState:', eceSession?.workflowState);
  console.log('  paperWorkflowState:', eceSession?.paperWorkflowState);

  const csPaper = await db.collection('question_papers').findOne({ departmentShortName: 'CS' });
  console.log('CS Paper:');
  console.log('  workflowState:', csPaper?.workflowState);

  const ecePaper = await db.collection('question_papers').findOne({ departmentShortName: 'ECE' });
  console.log('ECE Paper:');
  console.log('  workflowState:', ecePaper?.workflowState);

  process.exit(0);
}

check().catch(console.error);
