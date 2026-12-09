'use strict';
process.env.USE_LOCAL_DB = 'true';
const resultService = require('../src/services/resultService');
const { getPoeRpDb } = require('../src/config/db');

async function testPublish() {
  const db = await getPoeRpDb();
  // Insert a mock verified eval in CHE
  await db.collection('candidate_evaluations').updateOne(
    { candidateAppId: 'PHD20260009' },
    {
      $set: {
        candidateAppId: 'PHD20260009',
        departmentShortName: 'CHE',
        departmentId: 7,
        totalScore: 75,
        verified: true,
        evaluationStatus: 'Verified',
        finalizedAt: new Date(),
      },
    },
    { upsert: true }
  );

  const pubRes = await resultService.publishFinalResults('dean_civil', 'Approved by Dean Civil', db, {
    assignedDepartments: ['CE', 'CHE'],
  });
  console.log('Publish result success:', pubRes.success);
  console.log('Total published:', pubRes.totalPublished);
  console.log('Published candidates:', pubRes.publishedCandidates);
  console.log('Published depts:', pubRes.publishedDepartments);

  // Check that department_publication_state has CHE published
  const deptState = await db.collection('department_publication_state').findOne({ departmentCode: 'CHE' });
  console.log('CHE department publication state:', deptState ? deptState.isPublished : 'NOT FOUND');

  // Check that global publication state is NOT locked for all depts
  const globalState = await db.collection('publication_state').findOne({ academicYear: '2026–27' });
  console.log('Global publication state isPublished:', globalState ? globalState.isPublished : 'NOT FOUND');
  console.log('Global publication state isBranchScoped:', globalState ? globalState.isBranchScoped : 'NOT FOUND');
}

testPublish().catch((e) => {
  console.error('Error:', e);
  process.exit(1);
});
