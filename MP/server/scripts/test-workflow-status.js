const { getPoeRpDb } = require('../src/config/db');
const { DEPARTMENT_MAPPING } = require('../src/services/departmentDataService');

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

function getHighestWorkflowState(...states) {
  let highest = 'DRAFT';
  let maxRank = -1;
  for (const st of states) {
    if (!st || typeof st !== 'string') continue;
    const rank = WORKFLOW_HIERARCHY[st] !== undefined ? WORKFLOW_HIERARCHY[st] : 0;
    if (rank > maxRank) {
      maxRank = rank;
      highest = st;
    }
  }
  return highest;
}

async function testWorkflow() {
  const db = await getPoeRpDb();
  const papers = await db.collection('question_papers').find({}).toArray();
  const sessions = await db.collection('exam_sessions').find({}).toArray();

  const paperMap = {};
  for (const p of papers) {
    if (p.departmentShortName) {
      const code = p.departmentShortName.toUpperCase();
      if (!paperMap[code] || (!paperMap[code].workflowState && p.workflowState)) {
        paperMap[code] = p;
      }
    }
  }

  const sessionMap = {};
  for (const s of sessions) {
    if (s.departmentShortName) {
      sessionMap[s.departmentShortName.toUpperCase()] = s;
    }
  }

  console.log('=== WORKFLOW STATUS ACROSS ALL 13 DEPARTMENTS ===');
  for (const [code, meta] of Object.entries(DEPARTMENT_MAPPING)) {
    const p = paperMap[code];
    const s = sessionMap[code];

    const wfState = getHighestWorkflowState(
      s?.paperWorkflowState,
      p?.workflowState,
      s?.workflowState,
      p?.status === 'Ready' ? 'FINALIZED' : 'DRAFT'
    );

    const isReleased = [
      'RELEASED_TO_ASSOCIATE_DEANS',
      'FORWARDED_TO_DEPARTMENTS',
      'READY_TO_OPEN',
      'IN_PROGRESS',
      'CLOSED',
    ].includes(wfState);

    console.log(`${code.padEnd(5)} | State: ${wfState.padEnd(32)} | Released/Forwarded: ${isReleased ? 'YES (Shows "Released" & "Send Again")' : 'NO ("Release to Dean")'}`);
  }

  process.exit(0);
}

testWorkflow().catch(console.error);
