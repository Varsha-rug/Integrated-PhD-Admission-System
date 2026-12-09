'use strict';
const { getPoeRpDb } = require('../src/config/db');

async function resetWorkflow() {
  const db = await getPoeRpDb();
  const col = db.collection('examination_forwarding_workflow');
  const now = new Date();

  await col.updateOne(
    { departmentCode: 'IT' },
    {
      $set: {
        status: 'FORWARDED_TO_HOD',
        stage: 'HOD',
        forwardedToHodAt: now,
        forwardedToHodBy: 'dean_computer',
        forwardedToInchargeAt: null,
        forwardedToInchargeBy: null,
        updatedAt: now,
      },
    }
  );
  console.log('Successfully set IT workflow status to FORWARDED_TO_HOD');
  process.exit(0);
}

resetWorkflow().catch((err) => {
  console.error(err);
  process.exit(1);
});
