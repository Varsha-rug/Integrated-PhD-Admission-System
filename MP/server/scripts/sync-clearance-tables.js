const { getPoeRpDb } = require('../src/config/db');
const { DEPARTMENT_MAPPING } = require('../src/services/departmentDataService');

async function syncAllClearanceTables() {
  console.log('=== SYNCHRONIZING CLEARED AND NOT-CLEARED EXAM TABLES ACROSS ATLAS ===');
  const db = await getPoeRpDb();

  const evalDocs = await db.collection('candidate_evaluations').find({}).toArray();
  const examResultDocs = await db.collection('examination_results').find({}).toArray();

  const scoreMap = new Map();
  for (const e of evalDocs) {
    const key = String(e.candidateAppId).toUpperCase().trim();
    scoreMap.set(key, {
      examinationScore150: Number(e.totalScore || e.examinationScore150 || 0),
      convertedScore30: Number(((Number(e.totalScore || 0) / 150) * 30).toFixed(2)),
      deptCode: (e.departmentShortName || e.departmentCode || '').toUpperCase(),
    });
  }

  for (const r of examResultDocs) {
    const key = String(r.candidateAppId || r.app_id).toUpperCase().trim();
    const existing = scoreMap.get(key);
    const score150 = Number(r.examinationScore150 || r.totalScore || existing?.examinationScore150 || 0);
    const score30 = Number(r.convertedScore30 || ((score150 / 150) * 30).toFixed(2));
    scoreMap.set(key, {
      examinationScore150: score150,
      convertedScore30: score30,
      deptCode: (r.departmentShortName || r.departmentCode || existing?.deptCode || '').toUpperCase(),
    });
  }

  let movedToCleared = 0;
  let verifiedNotCleared = 0;

  for (const [deptCode, meta] of Object.entries(DEPARTMENT_MAPPING)) {
    const deptLower = deptCode.toLowerCase();
    const clearedCol = `cleared_exam_can_${deptLower}`;
    const notClearedCol = `not_cleared_exam_can_${deptLower}`;

    const clearedRecords = await db.collection(clearedCol).find({}).toArray();
    const notClearedRecords = await db.collection(notClearedCol).find({}).toArray();
    const allRecords = [...clearedRecords, ...notClearedRecords];

    const seen = new Set();
    for (const rec of allRecords) {
      const appId = String(rec.app_id || rec.candidateAppId || '').trim();
      if (!appId || seen.has(appId)) continue;
      seen.add(appId);

      const appKey = appId.toUpperCase();
      const authoritative = scoreMap.get(appKey);

      let finalScore150 = rec.examinationScore150;
      let finalScore30 = rec.exam_score;

      if (authoritative) {
        finalScore150 = authoritative.examinationScore150;
        finalScore30 = authoritative.convertedScore30;
      }

      const isAbsent = String(rec.attendance || '').toLowerCase() === 'absent';
      const isCleared = !isAbsent && finalScore150 > 60;
      const resultStatus = isAbsent ? 'ABSENT' : (isCleared ? 'CLEARED' : 'NOT_CLEARED');

      const updatedRecord = {
        ...rec,
        examinationScore150: finalScore150,
        exam_score: finalScore30,
        attendance: isAbsent ? 'Absent' : (finalScore150 > 0 ? 'Present' : (rec.attendance || '-')),
        isCleared,
        resultStatus,
      };

      const filter = { app_id: appId };

      if (isCleared) {
        await db.collection(clearedCol).replaceOne(filter, updatedRecord, { upsert: true });
        await db.collection(notClearedCol).deleteOne(filter);
        if (notClearedRecords.some(r => r.app_id === appId)) {
          console.log(`[${deptCode}] Moved ${appId} (${rec.name}) from not_cleared to CLEARED (Score: ${finalScore150}/150)`);
          movedToCleared++;
        }
      } else {
        await db.collection(notClearedCol).replaceOne(filter, updatedRecord, { upsert: true });
        await db.collection(clearedCol).deleteOne(filter);
        verifiedNotCleared++;
      }
    }
  }

  console.log(`\nSynchronization complete:`);
  console.log(`Moved to CLEARED: ${movedToCleared}`);
  console.log(`Retained in NOT_CLEARED: ${verifiedNotCleared}`);

  process.exit(0);
}

syncAllClearanceTables().catch(console.error);
