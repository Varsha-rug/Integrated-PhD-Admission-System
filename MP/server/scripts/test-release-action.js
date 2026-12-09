const { getPoeRpDb } = require('../src/config/db');
const { releasePapersToAssociateDeans } = require('../src/services/distributionService');

async function testRelease() {
  const db = await getPoeRpDb();

  console.log('Testing releasePapersToAssociateDeans for CS using sessionId:');
  const res1 = await releasePapersToAssociateDeans({
    sessionId: 'SES-2026-09-26-SaturdayFN-D3',
    user: { username: 'director_test', role: 'research_director' },
    isEmergencyOverride: true,
    overrideReason: 'Test RD re-release',
    targetDb: db,
  });
  console.log('Result for CS (by sessionId):', res1.success, res1.workflowState);

  console.log('Testing releasePapersToAssociateDeans for ECE using departmentCode fallback:');
  const res2 = await releasePapersToAssociateDeans({
    sessionId: 'ECE', // Testing department code fallback!
    user: { username: 'director_test', role: 'research_director' },
    isEmergencyOverride: true,
    overrideReason: 'Test RD re-release fallback',
    targetDb: db,
  });
  console.log('Result for ECE (by dept code fallback):', res2.success, res2.workflowState);

  process.exit(0);
}

testRelease().catch(console.error);
