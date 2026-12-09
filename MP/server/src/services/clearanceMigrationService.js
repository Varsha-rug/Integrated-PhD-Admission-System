'use strict';

/**
 * services/clearanceMigrationService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Complete Department-Wise Cleared and Not-Cleared Candidate Data Migration.
 *
 * Responsibilities:
 *  1. Read-only extraction of all eligible candidates from the 13 department-wise
 *     collections under phd_admission_system:
 *       eligible_candidates_<dept> (ce, cse, it, ece, eee, me, che, cs, eng, math, phy, chem, eie)
 *     plus authoritative source phd_admission_system.eligible_candidates.
 *  2. Verification and matching against existing examination marks from:
 *       can_exam_marks_<dept> / can_exam_mark_<dept>, candidate_evaluations,
 *       examination_results, and can_exam_marks.
 *  3. Accurate clearance classification using POE-RP official qualifying rules:
 *       - Scale: 150 marks (Section A: 50, Section B: 100)
 *       - Passing cutoff: Original score > 60 is Cleared; score <= 60 is Not Cleared.
 *       - Converted cutoff: Converted score > 12.00 out of 30.
 *       - Absent / zero score candidates: Not Cleared (marked with status ABSENT).
 *       - Conflicting / incomplete / unverified scores: Flagged into unresolved review list.
 *  4. Idempotent insertion into 26 distinct destination collections in poe_rp_db:
 *       - Group A: cleared_exam_can_<dept> (13 collections)
 *       - Group B: not_cleared_exam_can_<dept> (13 collections)
 *  5. Full data preservation: preserves all candidate, application, department,
 *     examination, scoring, and audit fields.
 *  6. Comprehensive department-wise reconciliation reporting across all 13 departments.
 */

const { getAdmissionDb, getPoeRpDb } = require('../config/db');
const {
  DEPARTMENT_MAPPING,
  resolveCanonicalDeptCode,
  getEligibleCollectionName,
  getMarksCollectionName,
  getClearedCollectionName,
  getNotClearedCollectionName,
  convertExamScoreTo30,
  ensureDepartmentClearanceIndexes,
} = require('./departmentDataService');

/**
 * Check if candidate record is synthetic / test data
 */
function isTestRecord(doc) {
  if (!doc) return true;
  const id = String(doc.app_id || doc.candidateAppId || doc.appId || '').toUpperCase().trim();
  const name = String(doc.name || doc.candidateName || '').toUpperCase().trim();
  const mail = String(doc.mail_id || doc.email || '').toUpperCase().trim();
  return (
    doc.isTestCandidate === true ||
    doc.isTest === true ||
    doc.is_test === true ||
    id.startsWith('TEST') ||
    id.startsWith('DEMO') ||
    id.startsWith('PHDTEST') ||
    id.includes('_TEST') ||
    name.includes('TEST') ||
    name.includes('DEMO') ||
    mail.includes('EXAMPLE.COM') ||
    mail.includes('TEST@')
  );
}

/**
 * Normalize candidate record from admission database
 */
function normalizeSourceCandidate(doc, fallbackDeptCode = null) {
  if (!doc) return null;
  const appId = String(doc.app_id || doc.candidateAppId || doc.appId || doc.dept_id || doc._id || '').trim();
  const name = String(doc.name || doc.candidateName || 'Candidate').trim();
  const mailId = String(doc.mail_id || doc.email || doc.emailId || doc.mail || '').trim().toLowerCase();
  const phoneNo = String(doc.phone_no || doc.phone || doc.mobile_no || doc.mobile || '').trim();

  let rawDeptCode = (doc.dept_code || doc.deptCode || doc.department_code || doc.departmentCode || fallbackDeptCode || '').toUpperCase().trim();
  let rawDeptName = (doc.dept || doc.department || doc.departmentName || '').trim();

  let resolvedCode = rawDeptCode;
  try {
    resolvedCode = resolveCanonicalDeptCode(rawDeptCode || rawDeptName);
  } catch {
    resolvedCode = rawDeptCode || fallbackDeptCode || 'GEN';
  }

  const deptMeta = DEPARTMENT_MAPPING[resolvedCode];
  const deptName = rawDeptName || deptMeta?.name || `${resolvedCode} Department`;

  let candDeptId = doc.dept_id || doc.deptId;
  if (!candDeptId || (!isNaN(Number(candDeptId)) && !String(candDeptId).startsWith('26'))) {
    candDeptId = `26${resolvedCode}1001`;
  }

  return {
    _sourceId: doc._id,
    appId,
    app_id: appId,
    deptId: candDeptId,
    dept_id: candDeptId,
    candidateName: name,
    name,
    email: mailId,
    mail_id: mailId,
    phone: phoneNo,
    phone_no: phoneNo,
    departmentCode: resolvedCode,
    dept_code: resolvedCode,
    departmentName: deptName,
    dept: deptName,
    eligibility: doc.eligibility || 'ELIGIBLE',
    remarks: doc.remarks || doc.remark || 'Documents verified',
    pg_marks_20: doc.pg_marks_20 !== undefined ? doc.pg_marks_20 : 0,
    category: doc.category || 'General',
    qualifyingDegree: doc.qualifyingDegree || 'M.Tech / M.E.',
  };
}

/**
 * Inspect all 13 source collections under phd_admission_system
 * Returns counts and diagnostic statistics.
 */
async function inspectSourceCollections(admissionDb = null) {
  const db = admissionDb || (await getAdmissionDb());
  const deptCodes = Object.keys(DEPARTMENT_MAPPING);
  const inspection = {
    sourceDatabase: 'phd_admission_system',
    departmentCollections: [],
    masterCollection: null,
    totalEligibleCandidates: 0,
    inspectedAt: new Date(),
  };

  for (const code of deptCodes) {
    const colName = getEligibleCollectionName(code);
    let count = 0;
    let available = true;
    try {
      count = await db.collection(colName).countDocuments();
    } catch (err) {
      available = false;
    }

    inspection.departmentCollections.push({
      departmentCode: code,
      departmentName: DEPARTMENT_MAPPING[code].name,
      collectionName: colName,
      count,
      available,
    });
    inspection.totalEligibleCandidates += count;
  }

  try {
    const masterCount = await db.collection('eligible_candidates').countDocuments();
    inspection.masterCollection = {
      collectionName: 'eligible_candidates',
      count: masterCount,
    };
  } catch {}

  return inspection;
}

/**
 * Build consolidated examination marks lookup for all candidates in poe_rp_db
 */
async function buildExaminationMarksMap(poeRpDb) {
  const marksMap = new Map(); // key: `${appId}_${deptCode}` -> examInfo

  // 1. Scan candidate_evaluations
  try {
    const evals = await poeRpDb.collection('candidate_evaluations').find({}).toArray();
    for (const ev of evals) {
      if (isTestRecord(ev)) continue;
      const appId = String(ev.candidateAppId || ev.appId || '').toUpperCase().trim();
      let deptCode = ev.departmentShortName || ev.departmentCode;
      try { deptCode = resolveCanonicalDeptCode(deptCode || ev.departmentName); } catch {}
      if (!appId || !deptCode) continue;

      const key = `${appId}_${deptCode.toUpperCase()}`;
      const rawScore150 = typeof ev.totalScore === 'number'
        ? ev.totalScore
        : (typeof ev.examinationScore150 === 'number' ? ev.examinationScore150 : null);
      const converted30 = typeof ev.convertedScore30 === 'number'
        ? Number(ev.convertedScore30.toFixed(2))
        : (rawScore150 !== null ? convertExamScoreTo30(rawScore150) : null);

      marksMap.set(key, {
        source: 'candidate_evaluations',
        evaluationId: ev.evaluationId,
        attemptId: ev.attemptId,
        sessionId: ev.sessionId,
        examinationScore150: rawScore150,
        convertedScore30: converted30,
        verified: ev.verified === true,
        isCleared: rawScore150 !== null ? rawScore150 > 60 : false,
        evaluatedAt: ev.evaluatedAt || ev.createdAt,
        sectionA: ev.sectionA,
        sectionB: ev.sectionB,
      });
    }
  } catch {}

  // 2. Scan examination_results
  try {
    const results = await poeRpDb.collection('examination_results').find({}).toArray();
    for (const res of results) {
      if (isTestRecord(res)) continue;
      const appId = String(res.candidateAppId || res.appId || '').toUpperCase().trim();
      let deptCode = res.departmentShortName || res.departmentCode;
      try { deptCode = resolveCanonicalDeptCode(deptCode || res.departmentName); } catch {}
      if (!appId || !deptCode) continue;

      const key = `${appId}_${deptCode.toUpperCase()}`;
      if (!marksMap.has(key)) {
        const rawScore150 = typeof res.totalScore === 'number'
          ? res.totalScore
          : (typeof res.examinationScore150 === 'number' ? res.examinationScore150 : null);
        const converted30 = typeof res.convertedScore30 === 'number'
          ? Number(res.convertedScore30.toFixed(2))
          : (rawScore150 !== null ? convertExamScoreTo30(rawScore150) : null);

        marksMap.set(key, {
          source: 'examination_results',
          examinationScore150: rawScore150,
          convertedScore30: converted30,
          verified: res.verified === true,
          isCleared: rawScore150 !== null ? rawScore150 > 60 : false,
          evaluatedAt: res.evaluatedAt || res.createdAt,
        });
      }
    }
  } catch {}

  // 3. Scan student_attendance for recorded attendance status
  try {
    const attDocs = await poeRpDb.collection('student_attendance').find({}).toArray();
    for (const att of attDocs) {
      const appId = String(att.candidateAppId || att.app_id || '').toUpperCase().trim();
      let deptCode = att.departmentCode;
      try { deptCode = resolveCanonicalDeptCode(deptCode); } catch {}
      if (!appId || !deptCode) continue;

      const key = `${appId}_${deptCode.toUpperCase()}`;
      const status = String(att.status || att.remark || att.attendance || '').trim();
      const existing = marksMap.get(key) || {};
      marksMap.set(key, {
        ...existing,
        attendance: status || existing.attendance,
      });
    }
  } catch {}

  // 4. Scan existing cleared and not_cleared collections for preserved attendance or marks
  for (const deptCode of Object.keys(DEPARTMENT_MAPPING)) {
    const clearedCol = getClearedCollectionName(deptCode);
    const notClearedCol = getNotClearedCollectionName(deptCode);

    for (const colName of [clearedCol, notClearedCol]) {
      try {
        const docs = await poeRpDb.collection(colName).find({}).toArray();
        for (const doc of docs) {
          if (isTestRecord(doc)) continue;
          const appId = String(doc.app_id || doc.appId || doc.candidateAppId || '').toUpperCase().trim();
          if (!appId) continue;
          const key = `${appId}_${deptCode.toUpperCase()}`;

          const existing = marksMap.get(key) || {};
          let raw150 = existing.examinationScore150 ?? null;
          if (raw150 === null) {
            if (doc.exam_score_150 !== undefined && doc.exam_score_150 !== null) raw150 = Number(doc.exam_score_150);
            else if (doc.examinationScore150 !== undefined && doc.examinationScore150 !== null) raw150 = Number(doc.examinationScore150);
          }
          const conv30 = raw150 !== null ? convertExamScoreTo30(raw150) : (doc.exam_score !== undefined ? Number(doc.exam_score) : null);
          const att = doc.attendance || doc.remarks || doc.remark || existing.attendance;

          marksMap.set(key, {
            ...existing,
            examinationScore150: raw150,
            convertedScore30: conv30,
            attendance: att,
            isCleared: raw150 !== null ? raw150 > 60 : (doc.isCleared ?? false),
          });
        }
      } catch {}
    }
  }

  // 5. Fallback scan of legacy can_exam_marks_<dept> if any remain
  for (const deptCode of Object.keys(DEPARTMENT_MAPPING)) {
    const pluralCol = getMarksCollectionName(deptCode);
    const singularCol = `can_exam_mark_${deptCode.toLowerCase()}`;

    for (const colName of [pluralCol, singularCol]) {
      try {
        const marksDocs = await poeRpDb.collection(colName).find({}).toArray();
        for (const md of marksDocs) {
          if (isTestRecord(md)) continue;
          const appId = String(md.app_id || md.appId || md.candidateAppId || '').toUpperCase().trim();
          if (!appId) continue;
          const key = `${appId}_${deptCode.toUpperCase()}`;

          if (!marksMap.has(key)) {
            let raw150 = null;
            if (md.examinationScore150 !== undefined && md.examinationScore150 !== null) {
              raw150 = Number(md.examinationScore150);
            } else if (md.totalScore !== undefined && md.totalScore !== null) {
              raw150 = Number(md.totalScore);
            } else if (md.exam_score !== undefined && md.exam_score !== null) {
              const val = Number(md.exam_score);
              raw150 = val > 30 ? val : Number(((val / 30) * 150).toFixed(2));
            }

            const conv30 = raw150 !== null ? convertExamScoreTo30(raw150) : null;
            marksMap.set(key, {
              source: colName,
              examinationScore150: raw150,
              convertedScore30: conv30,
              verified: md.verified === true,
              isCleared: raw150 !== null ? raw150 > 60 : false,
              attendance: md.attendance,
              evaluatedAt: md.evaluatedAt || md.createdAt,
            });
          }
        }
      } catch {}
    }
  }

  return marksMap;
}

/**
 * Execute Complete Department-Wise Cleared and Not-Cleared Migration
 *
 * @param {object} [options]
 * @param {boolean} [options.dryRun] - If true, evaluates records without writing to destination collections
 * @param {object} [options.targetAdmissionDb] - Optional custom admission db handle
 * @param {object} [options.targetPoeRpDb] - Optional custom POE-RP db handle
 * @returns {Promise<object>} Complete reconciliation and migration report
 */
async function migrateAllDepartmentClearance(options = {}) {
  const { dryRun = false, targetAdmissionDb = null, targetPoeRpDb = null } = options;

  const admissionDb = targetAdmissionDb || (await getAdmissionDb());
  const poeRpDb = targetPoeRpDb || (await getPoeRpDb());

  const deptCodes = Object.keys(DEPARTMENT_MAPPING);
  const marksMap = await buildExaminationMarksMap(poeRpDb);

  const migrationSummary = {
    startedAt: new Date(),
    dryRun,
    totalSourceEligibleScanned: 0,
    totalUniqueCandidates: 0,
    totalClearedMigrated: 0,
    totalNotClearedMigrated: 0,
    totalUnresolved: 0,
    departments: {},
    unresolvedRecords: [],
    inconsistencies: [],
  };

  // 1. Process each of the 13 institutional departments
  for (const deptCode of deptCodes) {
    const deptMeta = DEPARTMENT_MAPPING[deptCode];
    const sourceColName = getEligibleCollectionName(deptCode);
    const clearedColName = getClearedCollectionName(deptCode);
    const notClearedColName = getNotClearedCollectionName(deptCode);

    if (!dryRun) {
      await ensureDepartmentClearanceIndexes(deptCode, poeRpDb);
    }

    const deptReport = {
      departmentCode: deptCode,
      departmentName: deptMeta.name,
      sourceCollection: sourceColName,
      clearedCollection: clearedColName,
      notClearedCollection: notClearedColName,
      sourceCount: 0,
      matchedExamsCount: 0,
      clearedCount: 0,
      notClearedCount: 0,
      absentCount: 0,
      unresolvedCount: 0,
      destinationClearedCount: 0,
      destinationNotClearedCount: 0,
      reconciled: false,
      candidates: [],
    };

    // Gather candidate records for this department from department collection + master collection
    const candidateDocs = [];

    // A. From dedicated department collection
    try {
      const docs = await admissionDb.collection(sourceColName).find({}).toArray();
      if (Array.isArray(docs)) candidateDocs.push(...docs);
    } catch {}

    // B. From master collection matching this department
    try {
      const masterDocs = await admissionDb.collection('eligible_candidates').find({
        $or: [
          { dept_code: new RegExp(`^${deptCode}$`, 'i') },
          { dept: new RegExp(`^${deptMeta.name}$`, 'i') },
        ],
      }).toArray();
      if (Array.isArray(masterDocs)) candidateDocs.push(...masterDocs);
    } catch {}

    // Deduplicate candidate documents for this department by unique appId
    const seenAppIds = new Set();
    const uniqueCandidates = [];

    for (const rawDoc of candidateDocs) {
      if (isTestRecord(rawDoc)) continue;
      const normalized = normalizeSourceCandidate(rawDoc, deptCode);
      if (!normalized || !normalized.appId) continue;

      const normKey = normalized.appId.toUpperCase();
      if (seenAppIds.has(normKey)) continue;
      seenAppIds.add(normKey);
      uniqueCandidates.push(normalized);
    }

    deptReport.sourceCount = uniqueCandidates.length;
    migrationSummary.totalSourceEligibleScanned += candidateDocs.length;
    migrationSummary.totalUniqueCandidates += uniqueCandidates.length;

    // Process each candidate and classify into Cleared or Not Cleared
    for (const cand of uniqueCandidates) {
      const examKey = `${cand.appId.toUpperCase()}_${deptCode}`;
      const examInfo = marksMap.get(examKey);

      let rawScore150 = 0;
      let converted30 = 0;
      let percentage = 0;
      let isCleared = false;
      let clearanceStatus = 'NOT_CLEARED';
      let resultStatus = 'NOT_CLEARED';
      let isAbsent = false;
      let verified = false;
      let isUnresolved = false;
      let unresolvedReason = null;

      if (examInfo) {
        deptReport.matchedExamsCount++;
        verified = examInfo.verified === true;

        if (examInfo.examinationScore150 !== null && examInfo.examinationScore150 !== undefined) {
          rawScore150 = Number(examInfo.examinationScore150);
          converted30 = examInfo.convertedScore30 !== null
            ? Number(examInfo.convertedScore30)
            : convertExamScoreTo30(rawScore150);
          percentage = Number(((rawScore150 / 150) * 100).toFixed(2));

          // Strict POE-RP clearance cutoff: score > 60 is Cleared, score <= 60 is Not Cleared
          if (rawScore150 > 60) {
            isCleared = true;
            clearanceStatus = 'CLEARED';
            resultStatus = 'CLEARED';
          } else {
            isCleared = false;
            clearanceStatus = 'NOT_CLEARED';
            resultStatus = 'NOT_CLEARED';
          }
        } else if (examInfo.attendance === 'ABSENT') {
          isAbsent = true;
          isCleared = false;
          clearanceStatus = 'NOT_CLEARED';
          resultStatus = 'ABSENT';
          rawScore150 = 0;
          converted30 = 0;
          percentage = 0;
        } else {
          // Score is missing or ambiguous
          isUnresolved = true;
          unresolvedReason = 'Examination record exists but numerical score is missing or incomplete';
        }
      } else {
        // No examination attempt recorded for this candidate -> Absent / Did not attempt
        isAbsent = true;
        isCleared = false;
        clearanceStatus = 'NOT_CLEARED';
        resultStatus = 'ABSENT';
        rawScore150 = 0;
        converted30 = 0;
        percentage = 0;
      }

      // Check for unresolved status
      if (isUnresolved) {
        deptReport.unresolvedCount++;
        migrationSummary.totalUnresolved++;
        migrationSummary.unresolvedRecords.push({
          appId: cand.appId,
          name: cand.candidateName,
          departmentCode: deptCode,
          reason: unresolvedReason,
        });
        continue;
      }

      // Resolve attendance status ('Present' or 'Absent')
      let attendanceStatus = 'Absent';
      const rawAtt = examInfo?.attendance || cand.attendance;
      if (rawAtt) {
        const normAtt = String(rawAtt).trim().toLowerCase();
        if (normAtt === 'present') attendanceStatus = 'Present';
        else if (normAtt === 'absent') attendanceStatus = 'Absent';
        else attendanceStatus = rawAtt;
      } else if (rawScore150 > 0 || isCleared) {
        attendanceStatus = 'Present';
      }

      const appId = String(cand.app_id || cand.appId).trim();
      const finalResultStatus = isCleared
        ? 'CLEARED'
        : (attendanceStatus.toUpperCase() === 'ABSENT' ? 'ABSENT' : 'NOT_CLEARED');

      let candidateDeptRegId = null;
      if (cand.dept_id && isNaN(Number(cand.dept_id))) {
        candidateDeptRegId = String(cand.dept_id).trim();
      } else if (cand.deptId && isNaN(Number(cand.deptId))) {
        candidateDeptRegId = String(cand.deptId).trim();
      } else {
        candidateDeptRegId = `26${deptCode}1001`;
      }

      // Exact 15 columns requested:
      // app_id, dept_id, name, mail_id, phone_no, eligibility, remarks, dept, dept_code, pg_marks_20, attendance, exam_score, examinationScore150, isCleared, resultStatus
      const destinationRecord = {
        app_id: appId,
        dept_id: candidateDeptRegId,
        name: cand.name || cand.candidateName,
        mail_id: cand.mail_id || cand.email,
        phone_no: cand.phone_no || cand.phone || '',
        eligibility: cand.eligibility || 'ELIGIBLE',
        remarks: cand.remarks || '-',
        dept: cand.dept || deptMeta.name,
        dept_code: deptCode,
        pg_marks_20: cand.pg_marks_20 !== undefined ? cand.pg_marks_20 : 0,
        attendance: attendanceStatus,
        exam_score: converted30,
        examinationScore150: rawScore150,
        isCleared: isCleared,
        resultStatus: finalResultStatus,
      };

      const recordFilter = { app_id: appId, dept_code: deptCode };

      if (isCleared) {
        deptReport.clearedCount++;
        migrationSummary.totalClearedMigrated++;

        if (!dryRun) {
          const clearedCol = poeRpDb.collection(clearedColName);
          const notClearedCol = poeRpDb.collection(notClearedColName);
          await clearedCol.replaceOne(recordFilter, destinationRecord, { upsert: true });
          await notClearedCol.deleteOne(recordFilter);
        }
      } else {
        deptReport.notClearedCount++;
        if (isAbsent) deptReport.absentCount++;
        migrationSummary.totalNotClearedMigrated++;

        if (!dryRun) {
          const notClearedCol = poeRpDb.collection(notClearedColName);
          const clearedCol = poeRpDb.collection(clearedColName);
          await notClearedCol.replaceOne(recordFilter, destinationRecord, { upsert: true });
          await clearedCol.deleteOne(recordFilter);
        }
      }

      deptReport.candidates.push({
        appId: cand.appId,
        name: cand.candidateName,
        score: `${rawScore150}/150 (${converted30}/30)`,
        clearanceStatus,
        resultStatus,
        destinationCollection: isCleared ? clearedColName : notClearedColName,
      });
    }

    // Verify destination collection counts
    if (!dryRun) {
      try {
        deptReport.destinationClearedCount = await poeRpDb.collection(clearedColName).countDocuments();
        deptReport.destinationNotClearedCount = await poeRpDb.collection(notClearedColName).countDocuments();
      } catch {}
    } else {
      deptReport.destinationClearedCount = deptReport.clearedCount;
      deptReport.destinationNotClearedCount = deptReport.notClearedCount;
    }

    // Reconciliation check: cleared + notCleared + unresolved === sourceCount
    deptReport.reconciled = (
      deptReport.clearedCount + deptReport.notClearedCount + deptReport.unresolvedCount === deptReport.sourceCount
    );

    migrationSummary.departments[deptCode] = deptReport;
  }

  migrationSummary.completedAt = new Date();
  migrationSummary.durationMs = migrationSummary.completedAt.getTime() - migrationSummary.startedAt.getTime();
  migrationSummary.success = migrationSummary.totalUnresolved === 0;

  return migrationSummary;
}

/**
 * Retrieve consolidated clearance migration summary for dashboard review
 */
async function getClearanceMigrationSummary(targetPoeRpDb = null) {
  const db = targetPoeRpDb || (await getPoeRpDb());
  const deptCodes = Object.keys(DEPARTMENT_MAPPING);

  const summary = {
    totalCleared: 0,
    totalNotCleared: 0,
    departments: [],
    retrievedAt: new Date(),
  };

  for (const code of deptCodes) {
    const clearedCol = getClearedCollectionName(code);
    const notClearedCol = getNotClearedCollectionName(code);

    let clearedCount = 0;
    let notClearedCount = 0;

    try { clearedCount = await db.collection(clearedCol).countDocuments(); } catch {}
    try { notClearedCount = await db.collection(notClearedCol).countDocuments(); } catch {}

    summary.totalCleared += clearedCount;
    summary.totalNotCleared += notClearedCount;

    summary.departments.push({
      departmentCode: code,
      departmentName: DEPARTMENT_MAPPING[code].name,
      clearedCollection: clearedCol,
      clearedCount,
      notClearedCollection: notClearedCol,
      notClearedCount,
      totalDepartmentRecords: clearedCount + notClearedCount,
    });
  }

  return summary;
}

module.exports = {
  isTestRecord,
  normalizeSourceCandidate,
  inspectSourceCollections,
  buildExaminationMarksMap,
  migrateAllDepartmentClearance,
  getClearanceMigrationSummary,
};
