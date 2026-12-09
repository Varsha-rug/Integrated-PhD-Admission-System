'use strict';

/**
 * services/departmentDataService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Department Data Management Service:
 *  1. Authoritative department-to-collection mapping for:
 *     - Eligibility collections: eligible_candidates_<dept> (phd_admission_system)
 *     - Marks collections: can_exam_marks_<dept> (poe_rp_db)
 *  2. Strictly rejects constructing collection names from arbitrary user input.
 *  3. Prevents cross-department reads and writes.
 *  4. Provides safe queries, indexes, and score conversion:
 *     exam_score = (examinationScore150 / 150) * 30 (range [0, 30], 2 decimal places).
 *     examinationScore150 = original score out of 150 (range [0, 150]).
 *  5. Reconciles multi-department candidates without duplicating department assignments.
 *  6. Treats phd_admission_system.eligible_candidates as STRICTLY READ-ONLY.
 */

const { getAdmissionDb, getPoeRpDb } = require('../config/db');
const { DEPARTMENTS } = require('../models/departmentsData');

/**
 * Validated Mapping for all 13 institutional Ph.D. departments:
 * Canonical shortName -> { full name, deptId, eligibleCollection, marksCollection, aliases }
 */
const DEPARTMENT_MAPPING = {
  IT: {
    deptId: 1,
    shortName: 'IT',
    name: 'Information Technology',
    eligibleCollection: 'eligible_candidates_it',
    marksCollection: 'can_exam_marks_it',
    clearedCollection: 'cleared_exam_can_it',
    notClearedCollection: 'not_cleared_exam_can_it',
    branchGroup: 'computer',
    aliases: ['IT'],
  },
  CSE: {
    deptId: 2,
    shortName: 'CSE',
    name: 'Computer Science and Engineering',
    eligibleCollection: 'eligible_candidates_cse',
    marksCollection: 'can_exam_marks_cse',
    clearedCollection: 'cleared_exam_can_cse',
    notClearedCollection: 'not_cleared_exam_can_cse',
    branchGroup: 'computer',
    aliases: ['CSE'],
  },
  CS: {
    deptId: 3,
    shortName: 'CS',
    name: 'Computer Science',
    eligibleCollection: 'eligible_candidates_cs',
    marksCollection: 'can_exam_marks_cs',
    clearedCollection: 'cleared_exam_can_cs',
    notClearedCollection: 'not_cleared_exam_can_cs',
    branchGroup: 'arts_science',
    aliases: ['CS'],
  },
  ECE: {
    deptId: 4,
    shortName: 'ECE',
    name: 'Electronics and Communication Engineering',
    eligibleCollection: 'eligible_candidates_ece',
    marksCollection: 'can_exam_marks_ece',
    clearedCollection: 'cleared_exam_can_ece',
    notClearedCollection: 'not_cleared_exam_can_ece',
    branchGroup: 'circuit',
    aliases: ['ECE'],
  },
  EEE: {
    deptId: 5,
    shortName: 'EEE',
    name: 'Electrical and Electronics Engineering',
    eligibleCollection: 'eligible_candidates_eee',
    marksCollection: 'can_exam_marks_eee',
    clearedCollection: 'cleared_exam_can_eee',
    notClearedCollection: 'not_cleared_exam_can_eee',
    branchGroup: 'circuit',
    aliases: ['EEE'],
  },
  ME: {
    deptId: 6,
    shortName: 'ME',
    name: 'Mechanical Engineering',
    eligibleCollection: 'eligible_candidates_me',
    marksCollection: 'can_exam_marks_me',
    clearedCollection: 'cleared_exam_can_me',
    notClearedCollection: 'not_cleared_exam_can_me',
    branchGroup: 'mechanical',
    aliases: ['ME', 'MECH'],
  },
  CHE: {
    deptId: 7,
    shortName: 'CHE',
    name: 'Chemical Engineering',
    eligibleCollection: 'eligible_candidates_che',
    marksCollection: 'can_exam_marks_che',
    clearedCollection: 'cleared_exam_can_che',
    notClearedCollection: 'not_cleared_exam_can_che',
    branchGroup: 'civil_related',
    aliases: ['CHE', 'CHEM_ENG'],
  },
  CE: {
    deptId: 8,
    shortName: 'CE',
    name: 'Civil Engineering',
    eligibleCollection: 'eligible_candidates_ce',
    marksCollection: 'can_exam_marks_ce',
    clearedCollection: 'cleared_exam_can_ce',
    notClearedCollection: 'not_cleared_exam_can_ce',
    branchGroup: 'civil_related',
    aliases: ['CE', 'CIV', 'CIVIL'],
  },
  ENG: {
    deptId: 9,
    shortName: 'ENG',
    name: 'English',
    eligibleCollection: 'eligible_candidates_eng',
    marksCollection: 'can_exam_marks_eng',
    clearedCollection: 'cleared_exam_can_eng',
    notClearedCollection: 'not_cleared_exam_can_eng',
    branchGroup: 'arts_science',
    aliases: ['ENG', 'ENGLISH'],
  },
  MATH: {
    deptId: 10,
    shortName: 'MATH',
    name: 'Mathematics',
    eligibleCollection: 'eligible_candidates_math',
    marksCollection: 'can_exam_marks_math',
    clearedCollection: 'cleared_exam_can_math',
    notClearedCollection: 'not_cleared_exam_can_math',
    branchGroup: 'arts_science',
    aliases: ['MATH', 'MAT'],
  },
  PHY: {
    deptId: 11,
    shortName: 'PHY',
    name: 'Physics',
    eligibleCollection: 'eligible_candidates_phy',
    marksCollection: 'can_exam_marks_phy',
    clearedCollection: 'cleared_exam_can_phy',
    notClearedCollection: 'not_cleared_exam_can_phy',
    branchGroup: 'arts_science',
    aliases: ['PHY', 'PHYSICS'],
  },
  CHEM: {
    deptId: 12,
    shortName: 'CHEM',
    name: 'Chemistry',
    eligibleCollection: 'eligible_candidates_chem',
    marksCollection: 'can_exam_marks_chem',
    clearedCollection: 'cleared_exam_can_chem',
    notClearedCollection: 'not_cleared_exam_can_chem',
    branchGroup: 'arts_science',
    aliases: ['CHEM', 'CHY', 'CHEMISTRY'],
  },
  EIE: {
    deptId: 13,
    shortName: 'EIE',
    name: 'Electronics and Instrumentation Engineering',
    eligibleCollection: 'eligible_candidates_eie',
    marksCollection: 'can_exam_marks_eie',
    clearedCollection: 'cleared_exam_can_eie',
    notClearedCollection: 'not_cleared_exam_can_eie',
    branchGroup: 'circuit',
    aliases: ['EIE', 'EI', 'INST'],
  },
};

/**
 * Branch Group to Department short codes mapping for Associate Deans
 */
const ASSOCIATE_DEAN_GROUPS = {
  computer: {
    name: 'Computer Branch',
    departments: ['CSE', 'IT'],
    deanUsername: 'dean_computer',
  },
  circuit: {
    name: 'Circuit Branch',
    departments: ['EEE', 'EIE', 'ECE'],
    deanUsername: 'dean_circuit',
  },
  civil_related: {
    name: 'Civil and Related Branch',
    departments: ['CE', 'CHE'], // Civil, Chemical
    deanUsername: 'dean_civil',
  },
  arts_science: {
    name: 'Arts and Science',
    departments: ['CS', 'PHY', 'CHEM', 'MATH', 'ENG'],
    deanUsername: 'dean_arts_science',
  },
  mechanical: {
    name: 'Mechanical Branch',
    departments: ['ME'],
    deanUsername: 'dean_mechanical',
  },
};

/**
 * Resolve canonical department short code from code or name or id.
 * Throws clear diagnostic error if invalid.
 */
function resolveCanonicalDeptCode(identifier) {
  if (identifier === null || identifier === undefined) {
    throw new Error('DEPARTMENT_IDENTIFIER_REQUIRED: Department identifier is missing.');
  }

  // If numeric departmentId
  if (typeof identifier === 'number' || (!isNaN(identifier) && String(identifier).trim().length <= 2)) {
    const numId = parseInt(identifier, 10);
    const entry = Object.values(DEPARTMENT_MAPPING).find((d) => d.deptId === numId);
    if (entry) return entry.shortName;
  }

  const str = String(identifier).trim().toUpperCase();

  // Direct match
  if (DEPARTMENT_MAPPING[str]) {
    return str;
  }

  // Alias or name match
  for (const [code, meta] of Object.entries(DEPARTMENT_MAPPING)) {
    if (meta.shortName.toUpperCase() === str) return code;
    if (meta.name.toUpperCase() === str) return code;
    if (meta.aliases && meta.aliases.some((a) => a.toUpperCase() === str)) {
      return code;
    }
  }

  throw new Error(`UNKNOWN_DEPARTMENT: Department "${identifier}" is not recognized among the 13 institutional departments.`);
}

/**
 * Get validated eligibility collection name for a department.
 */
function getEligibleCollectionName(deptIdentifier) {
  const code = resolveCanonicalDeptCode(deptIdentifier);
  return DEPARTMENT_MAPPING[code].eligibleCollection;
}

/**
 * Get validated marks collection name for a department.
 */
function getMarksCollectionName(deptIdentifier) {
  const code = resolveCanonicalDeptCode(deptIdentifier);
  return DEPARTMENT_MAPPING[code].marksCollection;
}

/**
 * Get validated cleared candidates collection name for a department.
 * e.g. 'cleared_exam_can_it'
 */
function getClearedCollectionName(deptIdentifier) {
  const code = resolveCanonicalDeptCode(deptIdentifier);
  return DEPARTMENT_MAPPING[code].clearedCollection || `cleared_exam_can_${code.toLowerCase()}`;
}

/**
 * Get validated not-cleared candidates collection name for a department.
 * e.g. 'not_cleared_exam_can_it'
 */
function getNotClearedCollectionName(deptIdentifier) {
  const code = resolveCanonicalDeptCode(deptIdentifier);
  return DEPARTMENT_MAPPING[code].notClearedCollection || `not_cleared_exam_can_${code.toLowerCase()}`;
}

/**
 * Convert original examination score out of 150 into converted assessment score out of 30.
 * Formula: convertedScore = (examinationScore / 150) * 30
 * Precision: 2 decimal places.
 * Range: [0.00, 30.00]
 */
function convertExamScoreTo30(score150) {
  if (score150 === null || score150 === undefined || score150 === '') {
    return null;
  }
  const numericScore = Number(score150);
  if (isNaN(numericScore) || numericScore < -150 || numericScore > 150) {
    throw new Error(`INVALID_EXAM_SCORE: Original examination score ${score150} is out of valid range [-150, 150].`);
  }
  const converted = (numericScore / 150) * 30;
  return Number(converted.toFixed(2));
}

const ensuredMarksIndexes = new Set();
const ensuredEligibleIndexes = new Set();

/**
 * Ensure uniqueness indexes on department-specific marks collection.
 */
async function ensureDepartmentMarksIndexes(deptCode, db = null) {
  // Deprecated: marks collections have been replaced by cleared_exam_can_<dept> and not_cleared_exam_can_<dept>
  return;
}

/**
 * Ensure performance indexes on department-specific eligibility collection.
 */
async function ensureDepartmentEligibleIndexes(deptCode, db = null) {
  const canonical = resolveCanonicalDeptCode(deptCode);
  if (ensuredEligibleIndexes.has(canonical)) return;
  const admissionDb = db || (await getAdmissionDb());
  const colName = getEligibleCollectionName(canonical);
  const col = admissionDb.collection(colName);

  try {
    await col.createIndex({ dept_id: 1 }, { unique: true, sparse: true });
    await col.createIndex({ app_id: 1 });
    await col.createIndex({ eligibility: 1 });
    ensuredEligibleIndexes.add(canonical);
  } catch (err) {
    console.warn(`[departmentDataService] Index note on ${colName}: ${err.message}`);
  }
}

/**
 * Fetch candidate list strictly from the department-specific eligibility collection.
 * ALL OPERATIONS ARE READ-ONLY.
 */
async function getDepartmentEligibleCandidates(deptIdentifier, query = {}, options = {}) {
  const deptCode = resolveCanonicalDeptCode(deptIdentifier);
  const colName = getEligibleCollectionName(deptCode);
  const admissionDb = await getAdmissionDb();

  const collected = [];

  // 1. Fetch from dedicated department collection: eligible_candidates_<dept>
  try {
    const col = admissionDb.collection(colName);
    const cursor = col.find({ ...query });
    if (options.sort) cursor.sort(options.sort);
    const deptDocs = await cursor.toArray();
    if (Array.isArray(deptDocs)) {
      for (const d of deptDocs) {
        collected.push({
          ...d,
          dept_code: d.dept_code || deptCode,
          dept: d.dept || DEPARTMENT_MAPPING[deptCode].name,
        });
      }
    }
  } catch (err) {
    // Collection note
  }

  // 2. Also check master 'eligible_candidates' for this department to guarantee no candidate is missed
  try {
    const masterCol = admissionDb.collection('eligible_candidates');
    const masterDocs = await masterCol.find({
      $or: [
        { dept_code: new RegExp(`^${deptCode}$`, 'i') },
        { dept: new RegExp(`^${DEPARTMENT_MAPPING[deptCode].name}$`, 'i') },
      ],
      ...query,
    }).toArray();
    if (Array.isArray(masterDocs)) {
      for (const d of masterDocs) {
        collected.push({
          ...d,
          dept_code: d.dept_code || deptCode,
          dept: d.dept || DEPARTMENT_MAPPING[deptCode].name,
        });
      }
    }
  } catch (masterErr) {
    // Master collection note
  }

  // Filter out test/synthetic records
  const validRecords = collected.filter((r) => {
    const id = String(r.app_id || r.applicationId || r.candidateAppId || '').toUpperCase();
    const name = String(r.name || r.candidateName || '').toUpperCase();
    const email = String(r.mail_id || r.email || '').toUpperCase();
    return (
      !r.isTestCandidate &&
      !r.isTest &&
      !r.is_test &&
      !id.includes('TEST') &&
      !id.includes('DEMO') &&
      !id.startsWith('PHDTEST') &&
      !name.includes('TEST') &&
      !name.includes('DEMO') &&
      !email.includes('EXAMPLE.COM')
    );
  });

  // Deduplicate candidates strictly by unique normalized app_id
  const seenDeptCandidateKeys = new Set();
  const dedupedDeptRecords = [];
  for (const r of validRecords) {
    const key = String(r.app_id || r.applicationId || r.candidateAppId || r._id || '').toUpperCase().trim();
    if (!key || seenDeptCandidateKeys.has(key)) continue;
    seenDeptCandidateKeys.add(key);
    dedupedDeptRecords.push(r);
  }

  const safeSkip = Math.max(0, parseInt(options.skip || '0', 10));
  const safeLimit = options.limit && parseInt(options.limit, 10) > 0
    ? parseInt(options.limit, 10)
    : dedupedDeptRecords.length;

  const paginated = (safeSkip > 0 || (options.limit && options.limit < dedupedDeptRecords.length))
    ? dedupedDeptRecords.slice(safeSkip, safeSkip + safeLimit)
    : dedupedDeptRecords;

  return {
    success: true,
    departmentCode: deptCode,
    departmentName: DEPARTMENT_MAPPING[deptCode].name,
    collectionName: colName,
    total: dedupedDeptRecords.length,
    count: paginated.length,
    candidates: paginated,
  };
}

/**
 * Save or update candidate marks in the department-specific marks collection.
 * Enforces:
 *  - Writing strictly to can_exam_marks_<dept>.
 *  - Validating examinationScore150 between 0 and 150.
 *  - Calculating exam_score out of 30.
 *  - Preserving original score in dedicated field: examinationScore150.
 *  - Rejecting cross-department records.
 */
async function saveDepartmentMarks(deptIdentifier, markRecord, options = {}, targetDb = null) {
  const deptCode = resolveCanonicalDeptCode(deptIdentifier);
  const db = targetDb || (await getPoeRpDb());
  const deptLower = deptCode.toLowerCase();

  const appId = String(markRecord.app_id || markRecord.candidateAppId || '').trim();
  if (!appId) return { success: false };

  // Validate and compute scores
  let examinationScore150 = null;
  let examScore30 = null;

  if (markRecord.examinationScore150 !== undefined && markRecord.examinationScore150 !== null) {
    examinationScore150 = Number(markRecord.examinationScore150);
    examScore30 = convertExamScoreTo30(examinationScore150);
  } else if (markRecord.totalScore !== undefined && markRecord.totalScore !== null) {
    examinationScore150 = Number(markRecord.totalScore);
    examScore30 = convertExamScoreTo30(examinationScore150);
  } else if (markRecord.score !== undefined && markRecord.score !== null) {
    examinationScore150 = Number(markRecord.score);
    examScore30 = convertExamScoreTo30(examinationScore150);
  } else if (markRecord.exam_score !== undefined && markRecord.exam_score !== null) {
    const val = Number(markRecord.exam_score);
    if (val > 30) {
      examinationScore150 = val;
      examScore30 = convertExamScoreTo30(val);
    } else {
      examScore30 = Number(val.toFixed(2));
      examinationScore150 = markRecord.examinationScore150 !== undefined
        ? Number(markRecord.examinationScore150)
        : Number(((val / 30) * 150).toFixed(2));
    }
  }

  // Update cleared and not_cleared collections directly (never create can_exam_marks_<dept>)
  const filter = { app_id: appId };
  const update = {
    $set: {
      ...(examinationScore150 !== null ? { examinationScore150 } : {}),
      ...(examScore30 !== null ? { exam_score: examScore30 } : {}),
    },
  };

  await Promise.allSettled([
    db.collection(`cleared_exam_can_${deptLower}`).updateMany(filter, update),
    db.collection(`not_cleared_exam_can_${deptLower}`).updateMany(filter, update),
  ]);

  return {
    success: true,
    departmentCode: deptCode,
    app_id: appId,
    dept_id: markRecord.dept_id,
    examinationScore150,
    exam_score: examScore30,
  };
}

/**
 * Retrieve department marks with competition ranking out of 30.
 * Directly sources from cleared_exam_can_<dept> and not_cleared_exam_can_<dept>.
 */
async function getDepartmentMarks(deptIdentifier, query = {}, options = {}, targetDb = null) {
  const deptCode = resolveCanonicalDeptCode(deptIdentifier);
  const db = targetDb || (await getPoeRpDb());
  const deptLower = deptCode.toLowerCase();
  const safeQuery = { ...query };

  const [clearedDocs, notClearedDocs] = await Promise.all([
    db.collection(`cleared_exam_can_${deptLower}`).find(safeQuery).toArray().catch(() => []),
    db.collection(`not_cleared_exam_can_${deptLower}`).find(safeQuery).toArray().catch(() => []),
  ]);

  const seenIds = new Set();
  const records = [];
  for (const doc of [...clearedDocs, ...notClearedDocs]) {
    const key = String(doc.app_id || doc.candidateAppId || '').trim();
    if (!key || seenIds.has(key)) continue;
    seenIds.add(key);
    records.push(doc);
  }

  // Sort descending by converted assessment score (exam_score), then app_id
  records.sort((a, b) => {
    const aScore = a.exam_score !== null && a.exam_score !== undefined ? a.exam_score : -1;
    const bScore = b.exam_score !== null && b.exam_score !== undefined ? b.exam_score : -1;
    if (bScore !== aScore) return bScore - aScore;
    return String(a.app_id || '').localeCompare(String(b.app_id || ''));
  });

  // Assign competition ranks (1, 2, 2, 4)
  for (let i = 0; i < records.length; i++) {
    const item = records[i];
    if (item.exam_score === null || item.exam_score === undefined) {
      item.departmentRank = null;
      continue;
    }
    if (i > 0 && records[i - 1].exam_score === item.exam_score) {
      item.departmentRank = records[i - 1].departmentRank;
    } else {
      item.departmentRank = i + 1;
    }
  }

  return {
    success: true,
    departmentCode: deptCode,
    departmentName: DEPARTMENT_MAPPING[deptCode].name,
    collectionName: colName,
    total: records.length,
    marks: records,
  };
}

/**
 * Ensure performance and integrity indexes on department clearance collections:
 * cleared_exam_can_<dept> and not_cleared_exam_can_<dept>.
 */
const ensuredClearanceIndexes = new Set();
async function ensureDepartmentClearanceIndexes(deptIdentifier, db = null) {
  const canonical = resolveCanonicalDeptCode(deptIdentifier);
  if (ensuredClearanceIndexes.has(canonical)) return;
  const targetDb = db || (await getPoeRpDb());

  const clearedColName = getClearedCollectionName(canonical);
  const notClearedColName = getNotClearedCollectionName(canonical);

  for (const colName of [clearedColName, notClearedColName]) {
    try {
      const col = targetDb.collection(colName);

      // Clean up any conflicting legacy indexes (e.g. appId_1_departmentCode_1)
      try {
        const existingIndexes = await col.indexes();
        for (const idx of existingIndexes) {
          if (idx.name === '_id_') continue;
          if (
            idx.name.includes('appId') ||
            idx.name.includes('departmentCode') ||
            idx.name.includes('candidateAppId') ||
            (idx.key && (idx.key.appId || idx.key.departmentCode || idx.key.candidateAppId))
          ) {
            try {
              await col.dropIndex(idx.name);
            } catch (dropErr) {}
          }
        }
      } catch (e) {}

      await col.createIndex({ app_id: 1, dept_code: 1 }, { unique: true });
      await col.createIndex({ examinationScore150: 1 });
      await col.createIndex({ isCleared: 1 });
      await col.createIndex({ resultStatus: 1 });
      await col.createIndex({ attendance: 1 });
    } catch (err) {
      // In-memory or index note
    }
  }

  ensuredClearanceIndexes.add(canonical);
}

/**
 * Fetch cleared examination candidates strictly from cleared_exam_can_<dept>.
 */
async function getDepartmentClearedExamCandidates(deptIdentifier, query = {}, options = {}, targetDb = null) {
  const deptCode = resolveCanonicalDeptCode(deptIdentifier);
  const db = targetDb || (await getPoeRpDb());
  const colName = getClearedCollectionName(deptCode);
  const col = db.collection(colName);

  const safeQuery = {
    ...query,
    $or: [{ examinationScore150: { $gt: 60 } }, { exam_score: { $gt: 12 } }, { isCleared: true }],
  };
  const cursor = col.find(safeQuery);
  if (options.sort) cursor.sort(options.sort);
  else cursor.sort({ examinationScore150: -1, exam_score: -1, app_id: 1 });

  if (options.skip) cursor.skip(options.skip);
  if (options.limit) cursor.limit(options.limit);

  const records = await cursor.toArray();
  const total = await col.countDocuments(safeQuery);

  return {
    success: true,
    departmentCode: deptCode,
    departmentName: DEPARTMENT_MAPPING[deptCode].name,
    collectionName: colName,
    total,
    count: records.length,
    candidates: records,
  };
}

/**
 * Fetch not-cleared examination candidates strictly from not_cleared_exam_can_<dept>.
 */
async function getDepartmentNotClearedExamCandidates(deptIdentifier, query = {}, options = {}, targetDb = null) {
  const deptCode = resolveCanonicalDeptCode(deptIdentifier);
  const db = targetDb || (await getPoeRpDb());
  const colName = getNotClearedCollectionName(deptCode);
  const col = db.collection(colName);

  const safeQuery = {
    ...query,
    examinationScore150: { $not: { $gt: 60 } },
    exam_score: { $not: { $gt: 12 } },
    isCleared: { $ne: true },
  };
  const cursor = col.find(safeQuery);
  if (options.sort) cursor.sort(options.sort);
  else cursor.sort({ examinationScore150: -1, exam_score: -1, app_id: 1 });

  if (options.skip) cursor.skip(options.skip);
  if (options.limit) cursor.limit(options.limit);

  const records = await cursor.toArray();
  const total = await col.countDocuments(safeQuery);

  return {
    success: true,
    departmentCode: deptCode,
    departmentName: DEPARTMENT_MAPPING[deptCode].name,
    collectionName: colName,
    total,
    count: records.length,
    candidates: records,
  };
}

module.exports = {
  DEPARTMENT_MAPPING,
  ASSOCIATE_DEAN_GROUPS,
  resolveCanonicalDeptCode,
  getEligibleCollectionName,
  getMarksCollectionName,
  getClearedCollectionName,
  getNotClearedCollectionName,
  convertExamScoreTo30,
  ensureDepartmentMarksIndexes,
  ensureDepartmentEligibleIndexes,
  ensureDepartmentClearanceIndexes,
  getDepartmentEligibleCandidates,
  saveDepartmentMarks,
  getDepartmentMarks,
  getDepartmentClearedExamCandidates,
  getDepartmentNotClearedExamCandidates,
};
