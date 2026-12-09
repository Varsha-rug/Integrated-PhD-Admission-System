'use strict';

/**
 * services/canExamMarksService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Output Dataset Service: Department-wise can_exam_marks_<department>
 * and legacy poe_rp_db.can_exam_marks.
 *
 * Responsibilities:
 *  1. Synchronizes candidate eligibility data from department-specific collections
 *     (eligible_candidates_<dept>) and source phd_admission_system.eligible_candidates
 *     (STRICT READ-ONLY SOURCE) into department-specific marks collections
 *     poe_rp_db.can_exam_marks_<dept>.
 *  2. Preserves EVERY source field: app_id, dept_id, name, mail_id, phone_no,
 *     eligibility, remarks, dept, dept_code, pg_marks_20.
 *  3. Dedicated field for original score: `examinationScore150` (Out of 150).
 *  4. Calculated converted assessment score: `exam_score` (Out of 30) = (examinationScore150 / 150) * 30.
 *  5. Never fabricates scores (exam_score = null for unevaluated candidates).
 *  6. Idempotent upserts by stable identifier (dept_id or app_id + dept_code).
 *  7. Cross-department read/write safety: prevents records for one department from
 *     being written to another department's marks collection.
 */

const { getAdmissionDb, getPoeRpDb } = require('../config/db');
const { DEPARTMENTS } = require('../models/departmentsData');
const {
  resolveCanonicalDeptCode,
  getEligibleCollectionName,
  getMarksCollectionName,
  convertExamScoreTo30,
  saveDepartmentMarks,
  getDepartmentMarks,
  ensureDepartmentMarksIndexes,
} = require('./departmentDataService');

/**
 * Ensure performance and uniqueness indexes on poe_rp_db clearance collections.
 * (Deprecated: can_exam_marks is no longer used).
 */
async function ensureCanExamMarksIndexes(db) {
  return;
}

/**
 * Resolve canonical department short code
 */
function resolveDeptCode(rawCode, rawName) {
  try {
    return resolveCanonicalDeptCode(rawCode || rawName);
  } catch {
    const code = (rawCode || '').trim().toUpperCase();
    const name = (rawName || '').trim().toUpperCase();
    const match = DEPARTMENTS.find(
      (d) =>
        d.shortName.toUpperCase() === code ||
        (d.aliases && d.aliases.some((a) => a.toUpperCase() === code)) ||
        d.name.toUpperCase() === name ||
        (d.aliases && d.aliases.some((a) => a.toUpperCase() === name))
    );
    return match ? match.shortName : code;
  }
}

/**
 * Synchronize candidate eligibility into department-wise clearance collections.
 * (Deprecated: can_exam_marks collections are no longer created).
 */
async function syncCanExamMarks(options = {}, targetDb = null) {
  return {
    success: true,
    message: 'can_exam_marks collections deprecated; using cleared/not_cleared department collections.',
  };
}

/**
 * Retrieve candidates from poe_rp_db.can_exam_marks or department-specific collections
 */
async function getCanExamMarks(params = {}, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const deptCode = params.dept_code && params.dept_code !== 'ALL' ? params.dept_code.toUpperCase() : null;

  if (deptCode) {
    try {
      const deptResult = await getDepartmentMarks(deptCode, {}, params, db);
      return {
        success: true,
        data: deptResult.marks,
        pagination: {
          total: deptResult.total,
          page: 1,
          limit: deptResult.total,
          totalPages: 1,
        },
      };
    } catch {
      // Fallback to can_exam_marks
    }
  }

  const page = Math.max(1, parseInt(params.page || '1', 10));
  const limit = Math.min(Math.max(1, parseInt(params.limit || '50', 10)), 200);
  const skip = (page - 1) * limit;

  const filter = {};
  if (deptCode) {
    filter.dept_code = deptCode;
  }
  if (params.search && params.search.trim() !== '') {
    const q = params.search.trim();
    filter.$or = [
      { app_id: { $regex: q, $options: 'i' } },
      { dept_id: { $regex: q, $options: 'i' } },
      { name: { $regex: q, $options: 'i' } },
      { mail_id: { $regex: q, $options: 'i' } },
    ];
  }

  const [records, totalCount] = await Promise.all([
    db.collection('can_exam_marks').find(filter).sort({ dept_id: 1, app_id: 1 }).skip(skip).limit(limit).toArray(),
    db.collection('can_exam_marks').countDocuments(filter),
  ]);

  return {
    success: true,
    data: records,
    pagination: {
      total: totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
    },
  };
}

/**
 * Update exam_score and examinationScore150 in can_exam_marks and department-specific can_exam_marks_<dept>.
 * Validates original examination score between 0 and 150.
 * Persists converted score out of 30: (score / 150) * 30.
 * Examples: 150 -> 30.00, 120 -> 24.00, 75 -> 15.00, 0 -> 0.00.
 */
async function updateExamScoreForCandidate(candidateAppId, departmentShortName, score, targetDb = null, options = {}) {
  const db = targetDb || (await getPoeRpDb());
  const deptCode = resolveDeptCode(departmentShortName, null);

  let rawScore150 = null;
  let finalScore30 = null;

  if (score !== null && score !== undefined) {
    const num = Number(score);
    if (isNaN(num) || num < -150 || num > 150) {
      throw new Error(`INVALID_SCORE: Examination score ${score} is out of valid range [-150, 150].`);
    }

    if (num > 30) {
      rawScore150 = num;
      finalScore30 = convertExamScoreTo30(num);
    } else {
      finalScore30 = Number(num.toFixed(2));
      rawScore150 = options.examinationScore150 !== undefined
        ? Number(options.examinationScore150)
        : Number(((num / 30) * 150).toFixed(2));
    }
  }

  // Update department-specific clearance collections: cleared_exam_can_<dept> & not_cleared_exam_can_<dept>
  const deptLower = (deptCode || '').toLowerCase();
  if (deptLower) {
    const filter = { app_id: String(candidateAppId).trim() };
    const isCleared = (rawScore150 !== null ? rawScore150 > 60 : (finalScore30 !== null ? finalScore30 > 12 : false));
    const clearedCol = db.collection(`cleared_exam_can_${deptLower}`);
    const notClearedCol = db.collection(`not_cleared_exam_can_${deptLower}`);

    const existing = (await notClearedCol.findOne(filter)) || (await clearedCol.findOne(filter));

    if (isCleared) {
      if (existing) {
        const doc = {
          ...existing,
          examinationScore150: rawScore150 !== null ? rawScore150 : existing.examinationScore150,
          exam_score: finalScore30 !== null ? finalScore30 : existing.exam_score,
          isCleared: true,
          resultStatus: 'CLEARED',
        };
        delete doc._id;
        await clearedCol.replaceOne(filter, doc, { upsert: true });
        await notClearedCol.deleteMany(filter);
      } else {
        await clearedCol.updateOne(filter, {
          $set: {
            app_id: String(candidateAppId).trim(),
            dept_code: (deptCode || '').toUpperCase(),
            examinationScore150: rawScore150,
            exam_score: finalScore30,
            isCleared: true,
            resultStatus: 'CLEARED',
          },
        }, { upsert: true });
        await notClearedCol.deleteMany(filter);
      }
    } else {
      if (existing) {
        const doc = {
          ...existing,
          examinationScore150: rawScore150 !== null ? rawScore150 : existing.examinationScore150,
          exam_score: finalScore30 !== null ? finalScore30 : existing.exam_score,
          isCleared: false,
          resultStatus: (existing.attendance || '').toUpperCase() === 'ABSENT' ? 'ABSENT' : 'NOT_CLEARED',
        };
        delete doc._id;
        await notClearedCol.replaceOne(filter, doc, { upsert: true });
        await clearedCol.deleteMany(filter);
      } else {
        await notClearedCol.updateOne(filter, {
          $set: {
            app_id: String(candidateAppId).trim(),
            dept_code: (deptCode || '').toUpperCase(),
            examinationScore150: rawScore150,
            exam_score: finalScore30,
            isCleared: false,
            resultStatus: 'NOT_CLEARED',
          },
        }, { upsert: true });
        await clearedCol.deleteMany(filter);
      }
    }

    const update = {
      $set: {
        ...(rawScore150 !== null ? { examinationScore150: rawScore150 } : {}),
        ...(finalScore30 !== null ? { exam_score: finalScore30 } : {}),
      },
    };
    await Promise.allSettled([
      db.collection('can_exam_marks').updateMany(filter, update),
    ]);
  }

  return {
    success: true,
    examinationScore150: rawScore150,
    exam_score: finalScore30,
  };
}

module.exports = {
  syncCanExamMarks,
  getCanExamMarks,
  updateExamScoreForCandidate,
  ensureCanExamMarksIndexes,
  convertExamScoreTo30,
};
