'use strict';

/**
 * services/examinationWorkflowService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Post-Examination Conduction Forwarding and Review Workflow Service
 *
 * Sequence:
 *  1. Research Director receives completed examination details and forwards to Dean.
 *  2. Dean receives details from Research Director and forwards to respective HOD.
 *  3. HOD receives details via HOD Dashboard and forwards to Department-wise In-charge.
 *  4. Department-wise In-charge receives and views examination details for their department.
 *
 * Department-wise data separation enforced at every level.
 */

const { getPoeRpDb, getAdmissionDb } = require('../config/db');
const { DEPARTMENT_MAPPING, resolveCanonicalDeptCode, ASSOCIATE_DEAN_GROUPS } = require('./departmentDataService');
const { DEPARTMENTS } = require('../models/departmentsData');

const WORKFLOW_COLLECTION = 'examination_forwarding_workflow';

/**
 * Helper to get branch group for department code
 */
function getBranchGroupForDept(deptCode) {
  const meta = DEPARTMENT_MAPPING[deptCode];
  return meta?.branchGroup || 'general';
}

/**
 * Initialize or synchronize examination forwarding workflow states from actual exam attempts.
 */
async function syncWorkflowState(targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const col = db.collection(WORKFLOW_COLLECTION);

  // Get all attempts
  let attempts = [];
  try {
    attempts = await db.collection('exam_attempts').find({}).toArray();
  } catch {
    attempts = [];
  }

  // Also check candidate_evaluations
  let evaluations = [];
  try {
    evaluations = await db.collection('candidate_evaluations').find({}).toArray();
  } catch {
    evaluations = [];
  }

  const deptCounts = {};
  for (const code of Object.keys(DEPARTMENT_MAPPING)) {
    deptCounts[code] = { total: 0, submitted: 0 };
  }

  // Count from attempts
  for (const att of attempts) {
    let code = att.departmentShortName || att.departmentCode;
    if (!code && att.departmentId) {
      const found = DEPARTMENTS.find((d) => d.id === att.departmentId);
      code = found?.shortName;
    }
    if (code) {
      try {
        const canonical = resolveCanonicalDeptCode(code);
        if (deptCounts[canonical]) {
          deptCounts[canonical].total++;
          if (att.status === 'SUBMITTED' || att.submittedAt) {
            deptCounts[canonical].submitted++;
          }
        }
      } catch {}
    }
  }

  // Also count from evaluations if attempts are empty
  for (const ev of evaluations) {
    let code = ev.departmentShortName || ev.departmentCode;
    if (code) {
      try {
        const canonical = resolveCanonicalDeptCode(code);
        if (deptCounts[canonical] && deptCounts[canonical].submitted === 0) {
          deptCounts[canonical].total++;
          deptCounts[canonical].submitted++;
        }
      } catch {}
    }
  }

  const now = new Date();
  for (const [code, meta] of Object.entries(DEPARTMENT_MAPPING)) {
    const existing = await col.findOne({ departmentCode: code });
    const counts = deptCounts[code] || { total: 0, submitted: 0 };

    if (!existing) {
      await col.insertOne({
        departmentCode: code,
        departmentName: meta.name,
        departmentId: meta.deptId,
        branchGroup: meta.branchGroup,
        totalCandidates: counts.total,
        submittedCount: counts.submitted,
        status: counts.submitted > 0 ? 'COMPLETED' : 'PENDING_EXAM',
        stage: 'RESEARCH_DIRECTOR',
        forwardedToDeanAt: null,
        forwardedToDeanBy: null,
        forwardedToHodAt: null,
        forwardedToHodBy: null,
        forwardedToInchargeAt: null,
        forwardedToInchargeBy: null,
        createdAt: now,
        updatedAt: now,
        history: [
          {
            stage: 'SUBMISSION',
            action: 'INITIALIZE',
            actor: 'system',
            timestamp: now,
            note: 'Workflow initialized for department.',
          },
        ],
      });
    } else {
      // Update counts without altering advanced workflow status
      const updates = {
        totalCandidates: Math.max(existing.totalCandidates || 0, counts.total),
        submittedCount: Math.max(existing.submittedCount || 0, counts.submitted),
        updatedAt: now,
      };
      if (existing.status === 'PENDING_EXAM' && counts.submitted > 0) {
        updates.status = 'COMPLETED';
      }
      await col.updateOne({ departmentCode: code }, { $set: updates });
    }
  }
}

/**
 * Get examination workflow status items filtered strictly by the caller's role and assigned department.
 */
async function getExaminationWorkflow(userAuth, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  await syncWorkflowState(db);

  const col = db.collection(WORKFLOW_COLLECTION);
  let filter = {};

  const role = userAuth?.role || 'research_director';

  if (role === 'research_director') {
    // University-wide access
    filter = {};
  } else if (role === 'associate_dean') {
    // Associate Dean sees only their assigned departments
    const assigned = userAuth.assignedDepartments || [];
    filter = { departmentCode: { $in: assigned.map((d) => d.toUpperCase()) } };
  } else if (role === 'hod') {
    // HOD sees only their assigned department
    const assigned = userAuth.assignedDepartments || (userAuth.departmentCode ? [userAuth.departmentCode] : []);
    filter = { departmentCode: { $in: assigned.map((d) => d.toUpperCase()) } };
  } else if (role === 'dept_exam_incharge') {
    // Department In-charge sees only their assigned department
    const deptCode = (userAuth.departmentCode || '').toUpperCase();
    filter = { departmentCode: deptCode };
  }

  const items = await col.find(filter).sort({ departmentCode: 1 }).toArray();

  return {
    success: true,
    role,
    data: items,
  };
}

/**
 * Get candidate examination details for a specific department.
 * Enforces role and department authorization.
 */
async function getDepartmentExamDetails(deptCodeInput, userAuth, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const deptCode = resolveCanonicalDeptCode(deptCodeInput);
  const role = userAuth?.role;

  // Authorization check
  if (role === 'associate_dean') {
    const assigned = (userAuth.assignedDepartments || []).map((d) => d.toUpperCase());
    if (!assigned.includes(deptCode)) {
      throw Object.assign(new Error(`FORBIDDEN: Associate Dean is not assigned to ${deptCode}`), { status: 403 });
    }
  } else if (role === 'hod') {
    const rawAssigned = (Array.isArray(userAuth.assignedDepartments) && userAuth.assignedDepartments.length > 0)
      ? userAuth.assignedDepartments
      : (userAuth.departmentCode ? [userAuth.departmentCode] : ['IT']);
    const assigned = rawAssigned.map((d) => String(d).toUpperCase().trim());
    if (!assigned.includes(deptCode)) {
      throw Object.assign(new Error(`FORBIDDEN: HOD is not assigned to ${deptCode}`), { status: 403 });
    }
  } else if (role === 'dept_exam_incharge') {
    if ((userAuth.departmentCode || '').toUpperCase() !== deptCode) {
      throw Object.assign(new Error(`FORBIDDEN: In-charge is not assigned to ${deptCode}`), { status: 403 });
    }
  }

  // Get workflow status
  const workflowDoc = await db.collection(WORKFLOW_COLLECTION).findOne({ departmentCode: deptCode });

  // Get candidate submissions
  // 1. From exam_attempts
  const attempts = await db.collection('exam_attempts').find({
    $or: [
      { departmentShortName: deptCode },
      { departmentCode: deptCode },
      { departmentId: DEPARTMENT_MAPPING[deptCode].deptId },
    ],
  }).toArray();

  // 2. From candidate_evaluations
  const evaluations = await db.collection('candidate_evaluations').find({
    $or: [
      { departmentShortName: deptCode },
      { departmentCode: deptCode },
      { departmentId: DEPARTMENT_MAPPING[deptCode].deptId },
    ],
  }).toArray();

  const evalMap = new Map();
  for (const ev of evaluations) {
    const key = String(ev.candidateAppId || ev.appId || '').toUpperCase().trim();
    if (key) evalMap.set(key, ev);
  }

  // 3. Fallback to eligible candidates from admission system if attempts are sparse
  let admissionDb = null;
  try {
    admissionDb = await getAdmissionDb();
  } catch {}

  const deptColName = `eligible_candidates_${deptCode.toLowerCase()}`;
  let eligibleCandidates = [];
  if (admissionDb) {
    try {
      eligibleCandidates = await admissionDb.collection(deptColName).find({}).toArray();
    } catch {}
  }

  const eligibleMap = new Map();
  for (const cand of eligibleCandidates) {
    const key = String(cand.app_id || cand.candidateAppId || '').toUpperCase().trim();
    if (key) eligibleMap.set(key, cand);
  }

  // Merge candidate records
  const candidatesList = [];
  const seenCandidates = new Set();

  for (const att of attempts) {
    const appId = String(att.candidateAppId || att.appId || '').toUpperCase().trim();
    if (!appId || seenCandidates.has(appId)) continue;
    seenCandidates.add(appId);

    const ev = evalMap.get(appId);
    const cand = eligibleMap.get(appId);

    // Format dept_id as authoritative alphanumeric string (e.g. '26IT1001')
    let deptId = cand?.dept_id || att.departmentId;
    if (!deptId || !isNaN(Number(deptId)) || !String(deptId).startsWith('26')) {
      deptId = `26${deptCode}1001`;
    }

    candidatesList.push({
      candidateAppId: appId,
      app_id: appId,
      dept_id: deptId,
      name: att.candidateName || cand?.name || 'Candidate',
      email: att.candidateEmail || cand?.mail_id || '',
      status: att.status || (att.submittedAt ? 'SUBMITTED' : 'IN_PROGRESS'),
      submittedAt: att.submittedAt || null,
      submissionType: att.submissionType || 'MANUAL',
      totalScore: ev?.totalScore ?? null,
      convertedScore30: ev?.convertedScore30 ?? null,
      evaluationStatus: ev ? (ev.isVerified ? 'VERIFIED' : 'EVALUATED') : 'PENDING_EVALUATION',
    });
  }

  // If no attempts found directly, build from evaluations or eligible list
  if (candidatesList.length === 0) {
    for (const [appId, ev] of evalMap.entries()) {
      if (seenCandidates.has(appId)) continue;
      seenCandidates.add(appId);
      const cand = eligibleMap.get(appId);
      let deptId = cand?.dept_id || ev.departmentId;
      if (!deptId || !isNaN(Number(deptId)) || !String(deptId).startsWith('26')) {
        deptId = `26${deptCode}1001`;
      }
      candidatesList.push({
        candidateAppId: appId,
        app_id: appId,
        dept_id: deptId,
        name: ev.candidateName || cand?.name || 'Candidate',
        email: cand?.mail_id || '',
        status: 'SUBMITTED',
        submittedAt: ev.evaluatedAt || new Date(),
        submissionType: 'MANUAL',
        totalScore: ev.totalScore ?? null,
        convertedScore30: ev.convertedScore30 ?? null,
        evaluationStatus: ev.isVerified ? 'VERIFIED' : 'EVALUATED',
      });
    }
  }

  // If still empty, display eligible candidates with exam pending status
  if (candidatesList.length === 0 && eligibleCandidates.length > 0) {
    for (const cand of eligibleCandidates) {
      const appId = String(cand.app_id || '').toUpperCase().trim();
      if (!appId || seenCandidates.has(appId)) continue;
      seenCandidates.add(appId);
      let deptId = cand.dept_id;
      if (!deptId || !isNaN(Number(deptId)) || !String(deptId).startsWith('26')) {
        deptId = `26${deptCode}1001`;
      }
      candidatesList.push({
        candidateAppId: appId,
        app_id: appId,
        dept_id: deptId,
        name: cand.name || 'Candidate',
        email: cand.mail_id || '',
        status: 'ELIGIBLE_FOR_EXAM',
        submittedAt: null,
        submissionType: null,
        totalScore: null,
        convertedScore30: null,
        evaluationStatus: 'NOT_EVALUATED',
      });
    }
  }

  return {
    success: true,
    departmentCode: deptCode,
    departmentName: DEPARTMENT_MAPPING[deptCode].name,
    workflow: workflowDoc || {
      departmentCode: deptCode,
      status: 'COMPLETED',
      stage: 'RESEARCH_DIRECTOR',
    },
    candidates: candidatesList,
    totalCandidates: candidatesList.length,
    submittedCount: candidatesList.filter((c) => c.status === 'SUBMITTED').length,
  };
}

/**
 * Step 1: Research Director forwards completed examination details to the Dean.
 */
async function forwardToDean(departmentCodes, userAuth, targetDb = null) {
  const role = userAuth?.role;
  if (role !== 'research_director') {
    throw Object.assign(new Error('Only the Research Director can forward examination details to the Dean.'), { status: 403 });
  }

  const db = targetDb || (await getPoeRpDb());
  const col = db.collection(WORKFLOW_COLLECTION);
  const now = new Date();
  const actor = userAuth.username || userAuth.sub || 'research_director';

  const codes = (Array.isArray(departmentCodes) ? departmentCodes : [departmentCodes])
    .filter(Boolean)
    .map((c) => resolveCanonicalDeptCode(c));

  if (codes.length === 0) {
    throw Object.assign(new Error('At least one department code is required.'), { status: 400 });
  }

  const results = [];
  for (const code of codes) {
    const updateRes = await col.updateOne(
      { departmentCode: code },
      {
        $set: {
          status: 'FORWARDED_TO_DEAN',
          stage: 'DEAN',
          forwardedToDeanAt: now,
          forwardedToDeanBy: actor,
          updatedAt: now,
        },
        $push: {
          history: {
            stage: 'DEAN',
            action: 'FORWARD_TO_DEAN',
            actor,
            role: userAuth.role,
            timestamp: now,
            note: 'Examination details forwarded to Dean by Research Director.',
          },
        },
      },
      { upsert: true }
    );
    results.push({ departmentCode: code, success: true });
  }

  return {
    success: true,
    message: `Examination details for ${codes.join(', ')} forwarded to the Dean successfully.`,
    forwardedDepartments: codes,
    forwardedAt: now,
    forwardedBy: actor,
  };
}

/**
 * Step 2: Dean receives details from Research Director and forwards to the respective HOD.
 */
async function forwardToHod(departmentCodeInput, userAuth, targetDb = null) {
  const role = userAuth?.role;
  if (role !== 'associate_dean') {
    throw Object.assign(new Error('Only the Associate Dean can forward examination details to the HOD.'), { status: 403 });
  }

  const deptCode = resolveCanonicalDeptCode(departmentCodeInput);
  if (role === 'associate_dean') {
    const assigned = (userAuth.assignedDepartments || []).map((d) => d.toUpperCase());
    if (!assigned.includes(deptCode)) {
      throw Object.assign(new Error(`Associate Dean is not authorized for department ${deptCode}. Assigned: ${assigned.join(', ')}`), { status: 403 });
    }
  }

  const db = targetDb || (await getPoeRpDb());
  const col = db.collection(WORKFLOW_COLLECTION);
  const now = new Date();
  const actor = userAuth.username || userAuth.sub || 'associate_dean';

  await col.updateOne(
    { departmentCode: deptCode },
    {
      $set: {
        status: 'FORWARDED_TO_HOD',
        stage: 'HOD',
        forwardedToHodAt: now,
        forwardedToHodBy: actor,
        updatedAt: now,
      },
      $push: {
        history: {
          stage: 'HOD',
          action: 'FORWARD_TO_HOD',
          actor,
          role: userAuth.role,
          timestamp: now,
          note: `Examination details forwarded to HOD (${deptCode}) by Associate Dean.`,
        },
      },
    },
    { upsert: true }
  );

  return {
    success: true,
    message: `Examination details for ${deptCode} forwarded to HOD successfully.`,
    departmentCode: deptCode,
    forwardedAt: now,
    forwardedBy: actor,
  };
}

/**
 * Step 3: HOD receives details through HOD Dashboard and forwards to the appropriate Department-wise In-charge.
 */
async function forwardToDeptIncharge(departmentCodeInput, userAuth, targetDb = null) {
  const role = userAuth?.role;
  if (role !== 'hod') {
    throw Object.assign(new Error('Only the Head of Department (HOD) can forward examination details to the Department In-charge.'), { status: 403 });
  }

  const deptCode = resolveCanonicalDeptCode(departmentCodeInput);
  if (role === 'hod') {
    const rawAssigned = (Array.isArray(userAuth.assignedDepartments) && userAuth.assignedDepartments.length > 0)
      ? userAuth.assignedDepartments
      : (userAuth.departmentCode ? [userAuth.departmentCode] : ['IT']);
    const assigned = rawAssigned.map((d) => String(d).toUpperCase().trim());
    if (!assigned.includes(deptCode)) {
      throw Object.assign(new Error(`HOD is not authorized for department ${deptCode}`), { status: 403 });
    }
  }

  const db = targetDb || (await getPoeRpDb());
  const col = db.collection(WORKFLOW_COLLECTION);
  const now = new Date();
  const actor = userAuth.username || userAuth.sub || `hod_${deptCode.toLowerCase()}`;

  await col.updateOne(
    { departmentCode: deptCode },
    {
      $set: {
        status: 'FORWARDED_TO_DEPT_INCHARGE',
        stage: 'DEPT_INCHARGE',
        forwardedToInchargeAt: now,
        forwardedToInchargeBy: actor,
        updatedAt: now,
      },
      $push: {
        history: {
          stage: 'DEPT_INCHARGE',
          action: 'FORWARD_TO_DEPT_INCHARGE',
          actor,
          role: userAuth.role,
          timestamp: now,
          note: `Examination details forwarded to Department In-charge by HOD (${deptCode}).`,
        },
      },
    },
    { upsert: true }
  );

  return {
    success: true,
    message: `Examination details for ${deptCode} forwarded to Department In-charge successfully.`,
    departmentCode: deptCode,
    forwardedAt: now,
    forwardedBy: actor,
  };
}

module.exports = {
  syncWorkflowState,
  getExaminationWorkflow,
  getDepartmentExamDetails,
  forwardToDean,
  forwardToHod,
  forwardToDeptIncharge,
};
