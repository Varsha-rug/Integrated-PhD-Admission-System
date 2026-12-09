'use strict';

/**
 * services/candidatesWrittenService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Manages the authoritative `candidates_wirtten` collection in poe_rp_db.
 *
 * Requirements:
 *  1. Exact collection name: `candidates_wirtten` (do not rename).
 *  2. Stores all candidates who attended/completed the online examination.
 *  3. Includes both Cleared (Score > 60) and Not-Cleared (Score <= 60) candidates.
 *  4. Excludes candidates who were Absent or never attended the examination.
 *  5. Prevents duplicate records using unique identifier (app_id / candidateAppId) via upsert.
 *  6. Stores relevant candidate details and examination information using existing data fields.
 */

const { getPoeRpDb, getAdmissionDb } = require('../config/db');
const { DEPARTMENT_MAPPING, resolveCanonicalDeptCode } = require('./departmentDataService');
const { DEPARTMENTS } = require('../models/departmentsData');
const PDFDocument = require('pdfkit');

const COLLECTION_NAME = 'candidates_wirtten';

/**
 * Ensures indexes exist on candidates_wirtten
 */
async function ensureCandidatesWrittenIndexes(db) {
  try {
    const col = db.collection(COLLECTION_NAME);
    if (typeof col.createIndex === 'function') {
      await col.createIndex({ app_id: 1 }, { unique: true });
      await col.createIndex({ candidateAppId: 1 });
      await col.createIndex({ dept_code: 1 });
      await col.createIndex({ departmentCode: 1 });
    }
  } catch (err) {
    // In-memory or index already exists
  }
}

/**
 * Synchronizes candidates who attended the online examination into `candidates_wirtten`.
 * Safe and idempotent: updates or inserts by candidate app_id, preventing duplicates.
 */
async function syncCandidatesWritten(targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  await ensureCandidatesWrittenIndexes(db);

  let admissionDb = null;
  try {
    admissionDb = await getAdmissionDb();
  } catch {}

  // 1. Build lookup maps for canonical candidate details (name, email, phone, authoritative dept_id)
  const candidateDetailMap = new Map();

  // Load from admission eligible_candidates collections
  if (admissionDb) {
    for (const code of Object.keys(DEPARTMENT_MAPPING)) {
      const colName = `eligible_candidates_${code.toLowerCase()}`;
      try {
        const docs = await admissionDb.collection(colName).find({}).toArray();
        if (Array.isArray(docs)) {
          for (const d of docs) {
            const appId = String(d.app_id || d.candidateAppId || d._id || '').toUpperCase().trim();
            if (appId) {
              const detailItem = {
                app_id: appId,
                dept_id: (d.dept_id && isNaN(Number(d.dept_id))) ? String(d.dept_id).trim() : `26${code}1001`,
                name: String(d.name || d.candidateName || '').trim(),
                mail_id: String(d.mail_id || d.email || '').trim(),
                phone_no: String(d.phone_no || d.phone || '').trim(),
                dept: d.dept || DEPARTMENT_MAPPING[code]?.name || `${code} Department`,
                dept_code: code,
              };
              candidateDetailMap.set(`${appId}_${code}`, detailItem);
              if (!candidateDetailMap.has(appId)) {
                candidateDetailMap.set(appId, detailItem);
              }
            }
          }
        }
      } catch {}
    }

    try {
      const masterDocs = await admissionDb.collection('eligible_candidates').find({}).toArray();
      if (Array.isArray(masterDocs)) {
        for (const d of masterDocs) {
          const appId = String(d.app_id || d.candidateAppId || d._id || '').toUpperCase().trim();
          if (appId && !candidateDetailMap.has(appId)) {
            let code = 'IT';
            try { code = resolveCanonicalDeptCode(d.dept_code || d.dept); } catch {}
            candidateDetailMap.set(appId, {
              app_id: appId,
              dept_id: (d.dept_id && isNaN(Number(d.dept_id))) ? String(d.dept_id).trim() : `26${code}1001`,
              name: String(d.name || d.candidateName || '').trim(),
              mail_id: String(d.mail_id || d.email || '').trim(),
              phone_no: String(d.phone_no || d.phone || '').trim(),
              dept: d.dept || DEPARTMENT_MAPPING[code]?.name || `${code} Department`,
              dept_code: code,
            });
          }
        }
      }
    } catch {}
  }

  // 2. Collect attended candidate records from all authoritative operational sources
  const attendedMap = new Map();

  function isAbsent(status) {
    const s = String(status || '').toUpperCase().trim();
    return s === 'ABSENT' || s === 'NOT_ATTENDED';
  }

  // Source A: examination_results
  try {
    const results = await db.collection('examination_results').find({}).toArray();
    if (Array.isArray(results)) {
      for (const r of results) {
        const appId = String(r.candidateAppId || r.app_id || '').toUpperCase().trim();
        if (!appId || appId.startsWith('TEST') || appId.startsWith('DEMO')) continue;

        // Skip absent examinees
        if (isAbsent(r.resultStatus) || isAbsent(r.attendanceStatus) || isAbsent(r.status)) continue;
        const hasAttended = r.hasAttended === true ||
          r.attendanceStatus === 'ATTENDED' ||
          r.attendance === 'Present' ||
          (typeof r.examinationScore150 === 'number' && r.examinationScore150 > 0) ||
          (typeof r.totalScore === 'number' && r.totalScore > 0) ||
          (typeof r.convertedScore30 === 'number' && r.convertedScore30 > 0);

        if (hasAttended) {
          let code = r.departmentShortName || r.dept_code || r.departmentCode;
          try { code = resolveCanonicalDeptCode(code || r.departmentName || r.dept); } catch {}
          const score150 = r.examinationScore150 ?? r.totalScore ?? 0;
          const score30 = r.convertedScore30 ?? Number(((score150 / 150) * 30).toFixed(2));
          const isCleared = r.isCleared !== undefined ? r.isCleared : score150 > 60;

          attendedMap.set(appId, {
            app_id: appId,
            candidateAppId: appId,
            candidateName: r.candidateName || r.name,
            name: r.candidateName || r.name,
            dept_id: r.dept_id,
            departmentShortName: code,
            dept_code: code,
            departmentCode: code,
            departmentName: r.departmentName || r.dept || DEPARTMENT_MAPPING[code]?.name,
            dept: r.departmentName || r.dept || DEPARTMENT_MAPPING[code]?.name,
            examinationScore150: score150,
            totalScore: score150,
            convertedScore30: score30,
            exam_score: score30,
            isCleared,
            resultStatus: isCleared ? 'CLEARED' : 'NOT_CLEARED',
            resultOutcome: isCleared ? 'Cleared' : 'Not Cleared',
            attendance: 'Present',
            attendanceStatus: 'ATTENDED',
            status: r.status || 'SUBMITTED',
            sessionId: r.sessionId || null,
            attemptId: r.attemptId || null,
            submittedAt: r.submittedAt || r.processedAt || new Date(),
          });
        }
      }
    }
  } catch {}

  // Source B: candidate_evaluations
  try {
    const evals = await db.collection('candidate_evaluations').find({}).toArray();
    if (Array.isArray(evals)) {
      for (const ev of evals) {
        const appId = String(ev.candidateAppId || ev.app_id || '').toUpperCase().trim();
        if (!appId || appId.startsWith('TEST') || appId.startsWith('DEMO')) continue;

        let code = ev.departmentShortName || ev.departmentCode;
        try { code = resolveCanonicalDeptCode(code || ev.departmentName); } catch {}
        const score150 = ev.totalScore ?? 0;
        const score30 = Number(((score150 / 150) * 30).toFixed(2));
        const isCleared = score150 > 60;

        const existing = attendedMap.get(appId) || {};
        attendedMap.set(appId, {
          app_id: appId,
          candidateAppId: appId,
          candidateName: existing.candidateName || ev.candidateName,
          name: existing.name || ev.candidateName,
          dept_id: existing.dept_id || ev.dept_id,
          departmentShortName: code || existing.dept_code,
          dept_code: code || existing.dept_code,
          departmentCode: code || existing.dept_code,
          departmentName: ev.departmentName || existing.dept || DEPARTMENT_MAPPING[code]?.name,
          dept: ev.departmentName || existing.dept || DEPARTMENT_MAPPING[code]?.name,
          examinationScore150: existing.examinationScore150 ?? score150,
          totalScore: existing.totalScore ?? score150,
          convertedScore30: existing.convertedScore30 ?? score30,
          exam_score: existing.exam_score ?? score30,
          isCleared: existing.isCleared ?? isCleared,
          resultStatus: existing.resultStatus ?? (isCleared ? 'CLEARED' : 'NOT_CLEARED'),
          resultOutcome: existing.resultOutcome ?? (isCleared ? 'Cleared' : 'Not Cleared'),
          attendance: 'Present',
          attendanceStatus: 'ATTENDED',
          status: 'SUBMITTED',
          sessionId: ev.sessionId || existing.sessionId || null,
          attemptId: ev.attemptId || existing.attemptId || null,
          submittedAt: ev.evaluatedAt || existing.submittedAt || new Date(),
        });
      }
    }
  } catch {}

  // Source C: exam_attempts (submitted attempts)
  try {
    const attempts = await db.collection('exam_attempts').find({
      $or: [{ status: 'SUBMITTED' }, { submittedAt: { $ne: null } }],
    }).toArray();
    if (Array.isArray(attempts)) {
      for (const att of attempts) {
        const appId = String(att.candidateAppId || att.appId || '').toUpperCase().trim();
        if (!appId || appId.startsWith('TEST') || appId.startsWith('DEMO')) continue;

        let code = att.departmentShortName || att.departmentCode;
        if (!code && att.departmentId) {
          const found = DEPARTMENTS.find((d) => d.id === att.departmentId);
          code = found?.shortName;
        }
        try { code = resolveCanonicalDeptCode(code); } catch {}

        const existing = attendedMap.get(appId) || {};
        attendedMap.set(appId, {
          ...existing,
          app_id: appId,
          candidateAppId: appId,
          candidateName: existing.candidateName || att.candidateName,
          name: existing.name || att.candidateName,
          departmentShortName: code || existing.dept_code,
          dept_code: code || existing.dept_code,
          departmentCode: code || existing.dept_code,
          departmentName: existing.dept || DEPARTMENT_MAPPING[code]?.name,
          dept: existing.dept || DEPARTMENT_MAPPING[code]?.name,
          attendance: 'Present',
          attendanceStatus: 'ATTENDED',
          status: 'SUBMITTED',
          sessionId: att.sessionId || existing.sessionId || null,
          attemptId: att.attemptId || existing.attemptId || null,
          submittedAt: att.submittedAt || existing.submittedAt || new Date(),
        });
      }
    }
  } catch {}

  // Source D: department cleared & not-cleared collections (cleared_exam_can_<dept>, not_cleared_exam_can_<dept>)
  for (const code of Object.keys(DEPARTMENT_MAPPING)) {
    const deptLower = code.toLowerCase();
    for (const prefix of ['cleared_exam_can_', 'not_cleared_exam_can_']) {
      const colName = `${prefix}${deptLower}`;
      try {
        const docs = await db.collection(colName).find({}).toArray();
        if (Array.isArray(docs)) {
          for (const d of docs) {
            const appId = String(d.app_id || d.candidateAppId || '').toUpperCase().trim();
            if (!appId || appId.startsWith('TEST') || appId.startsWith('DEMO')) continue;

            const attStatus = String(d.attendance || '').trim().toLowerCase();
            // Include if explicitly Present or scored > 0
            const isAttended = attStatus === 'present' || attStatus === 'attended' || Number(d.examinationScore150 || d.exam_score) > 0;
            if (isAttended && !isAbsent(d.attendance) && !isAbsent(d.resultStatus)) {
              const existing = attendedMap.get(appId) || {};
              const score150 = d.examinationScore150 ?? (d.exam_score ? Number(((d.exam_score / 30) * 150).toFixed(0)) : (existing.examinationScore150 ?? 0));
              const score30 = d.exam_score ?? Number(((score150 / 150) * 30).toFixed(2));
              const isCleared = d.isCleared !== undefined ? d.isCleared : score150 > 60;

              attendedMap.set(appId, {
                ...existing,
                app_id: appId,
                candidateAppId: appId,
                candidateName: existing.candidateName || d.name,
                name: existing.name || d.name,
                dept_id: existing.dept_id || d.dept_id,
                departmentShortName: code,
                dept_code: code,
                departmentCode: code,
                departmentName: d.dept || DEPARTMENT_MAPPING[code]?.name,
                dept: d.dept || DEPARTMENT_MAPPING[code]?.name,
                examinationScore150: score150,
                totalScore: score150,
                convertedScore30: score30,
                exam_score: score30,
                isCleared,
                resultStatus: isCleared ? 'CLEARED' : 'NOT_CLEARED',
                resultOutcome: isCleared ? 'Cleared' : 'Not Cleared',
                attendance: 'Present',
                attendanceStatus: 'ATTENDED',
                status: 'ATTENDED',
              });
            }
          }
        }
      } catch {}
    }
  }

  // 3. Upsert records into `candidates_wirtten` collection
  const now = new Date();
  const candidatesWrittenCol = db.collection(COLLECTION_NAME);
  const writtenList = [];

  for (const [appId, record] of attendedMap.entries()) {
    const canonicalDept = record.dept_code || 'IT';
    const detail = candidateDetailMap.get(`${appId}_${canonicalDept}`) || candidateDetailMap.get(appId) || {};
    const deptInfo = DEPARTMENT_MAPPING[canonicalDept] || {};

    let deptId = record.dept_id || detail.dept_id;
    if (!deptId || !isNaN(Number(deptId)) || !String(deptId).startsWith('26')) {
      deptId = `26${canonicalDept.toUpperCase()}1001`;
    }

    const candidateDoc = {
      app_id: appId,
      candidateAppId: appId,
      dept_id: deptId,
      name: record.name || detail.name || 'Candidate',
      candidateName: record.candidateName || detail.name || 'Candidate',
      mail_id: detail.mail_id || '',
      email: detail.mail_id || '',
      phone_no: detail.phone_no || '',
      dept: record.dept || detail.dept || deptInfo.name || `${canonicalDept} Department`,
      departmentName: record.departmentName || detail.dept || deptInfo.name || `${canonicalDept} Department`,
      dept_code: canonicalDept,
      departmentCode: canonicalDept,
      departmentShortName: canonicalDept,
      attendance: 'Present',
      attendanceStatus: 'ATTENDED',
      examinationScore150: record.examinationScore150 ?? 0,
      totalScore: record.totalScore ?? record.examinationScore150 ?? 0,
      convertedScore30: record.convertedScore30 ?? Number((((record.examinationScore150 ?? 0) / 150) * 30).toFixed(2)),
      exam_score: record.convertedScore30 ?? Number((((record.examinationScore150 ?? 0) / 150) * 30).toFixed(2)),
      isCleared: Boolean(record.isCleared),
      resultStatus: record.isCleared ? 'CLEARED' : 'NOT_CLEARED',
      resultOutcome: record.isCleared ? 'Cleared' : 'Not Cleared',
      status: record.status || 'ATTENDED',
      sessionId: record.sessionId || null,
      attemptId: record.attemptId || null,
      submittedAt: record.submittedAt || now,
      updatedAt: now,
    };

    // Safe upsert to prevent duplicates
    await candidatesWrittenCol.replaceOne(
      { app_id: appId },
      candidateDoc,
      { upsert: true }
    );

    writtenList.push(candidateDoc);
  }

  // Sort by dept_code, then app_id
  writtenList.sort((a, b) => {
    if (a.dept_code !== b.dept_code) return a.dept_code.localeCompare(b.dept_code);
    return a.app_id.localeCompare(b.app_id);
  });

  return writtenList;
}

/**
 * Retrieves candidates from `candidates_wirtten` collection with optional department and search filters.
 */
async function getCandidatesWritten({ department, search, targetDb = null } = {}) {
  const db = targetDb || (await getPoeRpDb());
  const col = db.collection(COLLECTION_NAME);

  // Sync first to ensure authoritative freshness
  await syncCandidatesWritten(db);

  const query = {};
  if (department && department !== 'ALL') {
    const code = resolveCanonicalDeptCode(department);
    query.$or = [
      { dept_code: code },
      { departmentCode: code },
      { departmentShortName: code },
    ];
  }

  let list = await col.find(query).toArray();
  if (!Array.isArray(list)) list = [];

  // Filter out any test records
  list = list.filter((c) => {
    const id = String(c.app_id || c.candidateAppId || '').toUpperCase();
    return !id.startsWith('TEST') && !id.startsWith('DEMO');
  });

  // Apply search query if provided
  if (search && search.trim()) {
    const q = search.toLowerCase().trim();
    list = list.filter((c) => {
      const id = String(c.app_id || '').toLowerCase();
      const name = String(c.name || '').toLowerCase();
      const dept = String(c.dept || c.dept_code || '').toLowerCase();
      const deptId = String(c.dept_id || '').toLowerCase();
      return id.includes(q) || name.includes(q) || dept.includes(q) || deptId.includes(q);
    });
  }

  // Sort by dept_code, then by app_id
  list.sort((a, b) => {
    const cA = String(a.dept_code || '').toUpperCase();
    const cB = String(b.dept_code || '').toUpperCase();
    if (cA !== cB) return cA.localeCompare(cB);
    return String(a.app_id || '').localeCompare(String(b.app_id || ''));
  });

  const total = list.length;
  const clearedCount = list.filter((c) => c.isCleared === true).length;
  const notClearedCount = total - clearedCount;

  return {
    success: true,
    collectionName: COLLECTION_NAME,
    total,
    clearedCount,
    notClearedCount,
    candidates: list,
  };
}

/**
 * Generates official PDF document buffer for candidates who attended the examination.
 * Includes all candidates who attended (both Cleared and Not-Cleared).
 */
async function generateCandidatesWrittenPdfBuffer(candidates, options = {}) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 30, size: 'A4', layout: 'landscape' });
      const buffers = [];

      doc.on('data', (chunk) => buffers.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', (err) => reject(err));

      const academicYear = options.academicYear || '2026–27';
      const departmentFilter = options.department || 'ALL';

      // Header
      doc.fontSize(14).font('Helvetica-Bold').text('PUDUCHERRY TECHNOLOGICAL UNIVERSITY', { align: 'center' });
      doc.fontSize(10).font('Helvetica').text('Puducherry – 605 014 | Office of the Research Director', { align: 'center' });
      doc.moveDown(0.3);
      doc.fontSize(11).font('Helvetica-Bold').text('Ph.D. ENTRANCE EXAMINATION – CANDIDATES WHO ATTENDED THE EXAMINATION', { align: 'center' });
      doc.fontSize(9).font('Helvetica').text(`Academic Year: ${academicYear} | Department Scope: ${departmentFilter}`, { align: 'center' });
      doc.moveDown(0.5);

      // Summary Stats Box
      const total = candidates.length;
      const cleared = candidates.filter((c) => c.isCleared === true).length;
      const notCleared = total - cleared;

      doc.rect(30, doc.y, 782, 22).fillAndStroke('#f1f5f9', '#cbd5e1');
      doc.fillColor('#0f172a').fontSize(9).font('Helvetica-Bold');
      doc.text(
        `Total Candidates Attended: ${total}    |    Cleared (Score > 60): ${cleared}    |    Not Cleared (Score <= 60): ${notCleared}    |    Status: Official Attendance Registry`,
        40,
        doc.y - 16
      );
      doc.moveDown(1);

      // Table Header
      const tableTop = doc.y;
      const headers = ['S.No', 'App ID', 'Reg ID', 'Candidate Name', 'Department', 'Attendance', 'Score / 150', 'Score / 30', 'Status'];
      const colWidths = [35, 75, 75, 170, 150, 70, 65, 65, 75];
      const colX = [30];
      for (let i = 0; i < colWidths.length - 1; i++) {
        colX.push(colX[i] + colWidths[i]);
      }

      doc.rect(30, tableTop, 782, 20).fillAndStroke('#0f172a', '#0f172a');
      doc.fillColor('#ffffff').fontSize(8).font('Helvetica-Bold');
      headers.forEach((h, i) => {
        const align = (i === 0 || i >= 5) ? 'center' : 'left';
        doc.text(h, colX[i] + 3, tableTop + 5, { width: colWidths[i] - 6, align });
      });

      let currentY = tableTop + 20;

      candidates.forEach((cand, idx) => {
        // Page break if near bottom
        if (currentY > 530) {
          doc.addPage({ margin: 30, size: 'A4', layout: 'landscape' });
          currentY = 40;
          // Re-draw table header on new page
          doc.rect(30, currentY, 782, 20).fillAndStroke('#0f172a', '#0f172a');
          doc.fillColor('#ffffff').fontSize(8).font('Helvetica-Bold');
          headers.forEach((h, i) => {
            const align = (i === 0 || i >= 5) ? 'center' : 'left';
            doc.text(h, colX[i] + 3, currentY + 5, { width: colWidths[i] - 6, align });
          });
          currentY += 20;
        }

        const isEven = idx % 2 === 0;
        doc.rect(30, currentY, 782, 18).fillAndStroke(isEven ? '#ffffff' : '#f8fafc', '#e2e8f0');

        doc.fillColor('#1e293b').fontSize(8).font('Helvetica');
        const rowData = [
          String(idx + 1).padStart(2, '0'),
          cand.app_id || cand.candidateAppId,
          cand.dept_id || '-',
          cand.name || cand.candidateName,
          `${cand.dept || cand.departmentName} (${cand.dept_code || cand.departmentCode})`,
          cand.attendance || 'Present',
          typeof cand.examinationScore150 === 'number' ? cand.examinationScore150.toFixed(0) : '0',
          typeof cand.convertedScore30 === 'number' ? cand.convertedScore30.toFixed(2) : '0.00',
          cand.isCleared ? 'CLEARED' : 'NOT CLEARED',
        ];

        rowData.forEach((val, i) => {
          const align = (i === 0 || i >= 5) ? 'center' : 'left';
          if (i === 8) {
            doc.font('Helvetica-Bold').fillColor(cand.isCleared ? '#047857' : '#b91c1c');
          } else {
            doc.font('Helvetica').fillColor('#1e293b');
          }
          doc.text(val, colX[i] + 3, currentY + 4, { width: colWidths[i] - 6, align });
        });

        currentY += 18;
      });

      // Footer
      doc.moveDown(2);
      const footerY = Math.min(550, currentY + 20);
      doc.fontSize(7).font('Helvetica-Oblique').fillColor('#64748b').text(
        `Certified official examination attendance record generated on ${new Date().toLocaleString('en-IN')}. Office of the Research Director, PTU.`,
        30,
        footerY,
        { align: 'center', width: 782 }
      );

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

module.exports = {
  COLLECTION_NAME,
  syncCandidatesWritten,
  getCandidatesWritten,
  generateCandidatesWrittenPdfBuffer,
};
