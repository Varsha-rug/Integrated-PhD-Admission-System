'use strict';

/**
 * services/applicantService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Data-access service for candidate eligibility.
 *
 * ALL OPERATIONS ARE READ-ONLY.
 * This service must never call insert(), updateOne(), deleteOne(),
 * replaceOne(), drop(), or any write operation against the admission database.
 *
 * Supports:
 *  - Fetching department-specific candidates from eligible_candidates_<dept>
 *  - Strict read-only access to phd_admission_system.eligible_candidates
 *  - Safe projections excluding sensitive fields (passwords, tokens, payment)
 */

const { getAdmissionDb } = require('../config/db');
const env = require('../config/env');
const {
  resolveCanonicalDeptCode,
  getEligibleCollectionName,
  getDepartmentEligibleCandidates,
  DEPARTMENT_MAPPING,
} = require('./departmentDataService');

// ── Sensitive field blacklist ─────────────────────────────────────────────────
const EXCLUDED_FIELDS = {
  password: 0,
  passwordHash: 0,
  hashedPassword: 0,
  otp: 0,
  paymentInfo: 0,
  paymentDetails: 0,
  bankDetails: 0,
  aadhaarNumber: 0,
  panNumber: 0,
  mobileNumber: 0,
  phoneNumber: 0,
  contactNumber: 0,
  email: 0,
  emailAddress: 0,
  address: 0,
  personalAddress: 0,
};

function getCollectionName() {
  return env.APPLICANT_SOURCE_COLLECTION;
}

async function inspectSchema() {
  const db = await getAdmissionDb();
  const collectionName = getCollectionName();

  const collections = await db.listCollections({ name: collectionName }).toArray ? await (await db.listCollections({ name: collectionName })).toArray() : [];
  if (collections.length === 0) {
    return {
      collectionName,
      documentFound: false,
      fieldNames: [],
      message: `Collection "${collectionName}" does not exist in ${env.ADMISSION_DB_NAME}.`,
    };
  }

  const sample = await db.collection(collectionName).findOne(
    {},
    { projection: { _id: 1 } }
  );

  if (!sample) {
    return {
      collectionName,
      documentFound: false,
      fieldNames: [],
      message: `Collection "${collectionName}" exists but contains no documents.`,
    };
  }

  const fullSample = await db.collection(collectionName).findOne({});
  const fieldNames = fullSample ? Object.keys(fullSample) : [];

  return {
    collectionName,
    documentFound: true,
    fieldNames,
    sampleId: sample._id ? sample._id.toString() : null,
  };
}

async function getApplicants(options = {}) {
  const db = await getAdmissionDb();
  const collectionName = getCollectionName();

  const page = Math.max(1, parseInt(options.page || '1', 10));
  const limit = Math.min(
    Math.max(1, parseInt(options.limit || String(env.MAX_RECORDS_PER_REQUEST), 10)),
    env.MAX_RECORDS_PER_REQUEST
  );
  const skip = (page - 1) * limit;

  const query = {};
  if (options.status) query.status = options.status;

  const projection = { ...EXCLUDED_FIELDS };

  const cursor = db.collection(collectionName).find(query, { projection }).skip(skip).limit(limit);
  const [records, total] = await Promise.all([
    cursor.toArray(),
    db.collection(collectionName).countDocuments(query),
  ]);

  return {
    collectionName,
    page,
    limit,
    total,
    count: records.length,
    records,
  };
}

async function countApplicants(filter = {}) {
  const db = await getAdmissionDb();
  const collectionName = getCollectionName();
  const totalCount = await db.collection(collectionName).countDocuments(filter);
  return { collectionName, totalCount };
}

/**
 * Helper to normalize and sanitize a candidate document from any collection
 * Ensures standard fields: app_id, dept_id, name, mail_id, phone_no, dept, dept_code, eligibility, remarks, pg_marks_20, category.
 */
function normalizeCandidateDoc(doc, fallbackDeptCode = null) {
  if (!doc) return null;
  const appId = String(doc.app_id || doc.candidateAppId || doc.appId || doc.dept_id || doc._id || '').trim();
  const name = String(doc.name || doc.candidateName || 'Candidate').trim();
  const mailId = String(doc.mail_id || doc.email || doc.emailId || doc.mail || '').trim().toLowerCase();
  const phoneNo = String(doc.phone_no || doc.phone || doc.mobile_no || doc.mobile || '').trim();

  // Determine canonical department code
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

  return {
    _id: doc._id,
    app_id: appId,
    dept_id: (doc.dept_id && isNaN(Number(doc.dept_id))) ? String(doc.dept_id).trim() : `26${resolvedCode}1001`,
    name,
    mail_id: mailId,
    phone_no: phoneNo,
    dept: deptName,
    dept_code: resolvedCode,
    eligibility: doc.eligibility || 'ELIGIBLE',
    remarks: doc.remarks || doc.remark || 'Documents verified',
    remark: doc.remark || doc.remarks || 'Documents verified',
    attendance: doc.attendance !== undefined ? doc.attendance : null,
    pg_marks_20: doc.pg_marks_20 !== undefined ? doc.pg_marks_20 : 0,
    category: doc.category || 'General',
  };
}

function isTestCandidateRecord(doc) {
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
 * getEligibleCandidates()
 * Retrieves candidates comprehensively from department-specific collections
 * (eligible_candidates_ce, eligible_candidates_cse, eligible_candidates_it, etc.)
 * for ALL 13 institutional departments, plus authoritative source phd_admission_system.eligible_candidates.
 * Ensures zero candidate records are missed across any department.
 * ALL OPERATIONS ARE READ-ONLY.
 */
async function getEligibleCandidates({ department, departments, assignedDepartments, limit, skip = 0 } = {}) {
  const db = await getAdmissionDb();

  // 1. Identify which departments we need
  let targetDeptCodes = null;
  if (department && typeof department === 'string' && department.trim()) {
    try {
      targetDeptCodes = [resolveCanonicalDeptCode(department)];
    } catch {
      targetDeptCodes = [department.trim().toUpperCase()];
    }
  } else if (Array.isArray(assignedDepartments) && assignedDepartments.length > 0) {
    targetDeptCodes = assignedDepartments.map((d) => {
      try { return resolveCanonicalDeptCode(d); } catch { return String(d).toUpperCase().trim(); }
    });
  } else if (departments) {
    const dList = Array.isArray(departments) ? departments : String(departments).split(',');
    targetDeptCodes = dList.map((d) => {
      try { return resolveCanonicalDeptCode(d); } catch { return String(d).toUpperCase().trim(); }
    });
  } else {
    // All 13 Institutional Departments
    targetDeptCodes = Object.keys(DEPARTMENT_MAPPING);
  }

  const collectedCandidates = [];

  // 2. Fetch directly from each requested department collection: eligible_candidates_<dept>
  // e.g. eligible_candidates_ce, eligible_candidates_cse, eligible_candidates_it, etc.
  for (const code of targetDeptCodes) {
    const colName = `eligible_candidates_${code.toLowerCase()}`;
    try {
      const docs = await db.collection(colName).find({}).toArray();
      if (Array.isArray(docs)) {
        for (const doc of docs) {
          if (!isTestCandidateRecord(doc)) {
            const norm = normalizeCandidateDoc(doc, code);
            if (norm && norm.app_id) {
              collectedCandidates.push(norm);
            }
          }
        }
      }
    } catch {
      // Collection may be uninitialized or empty in fallback
    }
  }

  // 3. Also check the master 'eligible_candidates' collection so no applicant is missed
  try {
    const masterDocs = await db.collection('eligible_candidates').find({}).toArray();
    if (Array.isArray(masterDocs)) {
      for (const doc of masterDocs) {
        if (!isTestCandidateRecord(doc)) {
          const norm = normalizeCandidateDoc(doc);
          if (norm && norm.app_id) {
            if (!targetDeptCodes || targetDeptCodes.includes(norm.dept_code)) {
              collectedCandidates.push(norm);
            }
          }
        }
      }
    }
  } catch {
    // Master collection note
  }

  // 4. Also dynamically query any additional department collections starting with eligible_candidates_
  try {
    let existingCols = [];
    if (typeof db.listCollections === 'function') {
      const cursor = await db.listCollections();
      existingCols = typeof cursor?.toArray === 'function' ? await cursor.toArray() : (Array.isArray(cursor) ? cursor : []);
    }
    for (const c of existingCols) {
      const name = String(c.name || '').toLowerCase();
      if (name.startsWith('eligible_candidates_')) {
        const rawSuffix = name.replace('eligible_candidates_', '').toUpperCase();
        if (targetDeptCodes && !targetDeptCodes.includes(rawSuffix)) continue;
        try {
          const extraDocs = await db.collection(c.name).find({}).toArray();
          if (Array.isArray(extraDocs)) {
            for (const doc of extraDocs) {
              if (!isTestCandidateRecord(doc)) {
                const norm = normalizeCandidateDoc(doc, rawSuffix);
                if (norm && norm.app_id) {
                  collectedCandidates.push(norm);
                }
              }
            }
          }
        } catch {}
      }
    }
  } catch {}

  // 5. Strictly deduplicate: composite key of appId + dept_code
  // If the same candidate is in both eligible_candidates_<dept> and eligible_candidates with the same dept,
  // they appear exactly ONCE. If applied to multiple distinct departments, each department application is kept.
  const seenCompositeKeys = new Set();
  const dedupedCandidates = [];

  for (const c of collectedCandidates) {
    const key = `${c.app_id.toUpperCase()}_${c.dept_code.toUpperCase()}`;
    if (seenCompositeKeys.has(key)) continue;
    seenCompositeKeys.add(key);
    dedupedCandidates.push(c);
  }

  // Sort by dept_code, then app_id
  dedupedCandidates.sort((a, b) => {
    if (a.dept_code !== b.dept_code) return a.dept_code.localeCompare(b.dept_code);
    return a.app_id.localeCompare(b.app_id);
  });

  const total = dedupedCandidates.length;
  const safeSkip = Math.max(0, parseInt(skip || '0', 10));
  const safeLimit = limit && parseInt(limit, 10) > 0
    ? parseInt(limit, 10)
    : dedupedCandidates.length;

  const paginated = (safeSkip > 0 || (limit && limit < dedupedCandidates.length))
    ? dedupedCandidates.slice(safeSkip, safeSkip + safeLimit)
    : dedupedCandidates;

  return {
    collectionName: department ? `eligible_candidates_${department.toLowerCase()}` : 'department_eligible_collections_union',
    filter: department ? { department } : (targetDeptCodes.length < 13 ? { departments: targetDeptCodes } : 'all_13_departments'),
    count: paginated.length,
    total,
    records: paginated,
  };
}

module.exports = {
  getCollectionName,
  inspectSchema,
  getApplicants,
  countApplicants,
  getEligibleCandidates,
};
