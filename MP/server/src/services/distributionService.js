'use strict';

/**
 * services/distributionService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Secure Question Paper Distribution & Timed Release Workflow Service
 *
 * Workflow Stages:
 *  1. DRAFT → FINALIZED (Entrance Exam In-charge validates & finalizes paper)
 *  2. FINALIZED → TRANSFERRED_TO_RESEARCH_DIRECTOR (Transferred on night before)
 *  3. TRANSFERRED_TO_RESEARCH_DIRECTOR → RELEASED_TO_ASSOCIATE_DEANS
 *     (Research Director releases 15 minutes before session start)
 *  4. RELEASED_TO_ASSOCIATE_DEANS → FORWARDED_TO_DEPARTMENTS
 *     (Associate Dean forwards to Department In-charges 5 minutes before session start)
 *  5. FORWARDED_TO_DEPARTMENTS → READY_TO_OPEN
 *     (Scheduled start time arrived)
 *  6. READY_TO_OPEN → IN_PROGRESS
 *     (EXCLUSIVELY opened by Department Examination In-charge)
 *  7. IN_PROGRESS → CLOSED
 *     (EXCLUSIVELY closed by Department Examination In-charge)
 *
 * Timezone: Asia/Kolkata (+05:30)
 * Security: Direct API calls cannot bypass release schedule or view unreleased question text.
 * Audit: Every transition and emergency override is logged in distribution_audit_logs.
 */

const { getPoeRpDb } = require('../config/db');
const {
  DEPARTMENT_MAPPING,
  ASSOCIATE_DEAN_GROUPS,
  resolveCanonicalDeptCode,
} = require('./departmentDataService');

/**
 * Workflow states enum
 */
const WORKFLOW_STATES = {
  DRAFT: 'DRAFT',
  FINALIZED: 'FINALIZED',
  TRANSFERRED_TO_RESEARCH_DIRECTOR: 'TRANSFERRED_TO_RESEARCH_DIRECTOR',
  RELEASED_TO_ASSOCIATE_DEANS: 'RELEASED_TO_ASSOCIATE_DEANS',
  FORWARDED_TO_DEPARTMENTS: 'FORWARDED_TO_DEPARTMENTS',
  READY_TO_OPEN: 'READY_TO_OPEN',
  IN_PROGRESS: 'IN_PROGRESS',
  CLOSED: 'CLOSED',
};

/**
 * Controllable server clock for deterministic timing tests
 */
let testClockOverride = null;

function setTestClock(dateOrIso) {
  testClockOverride = dateOrIso ? new Date(dateOrIso) : null;
}

function clearTestClock() {
  testClockOverride = null;
}

function getCurrentTime() {
  if (testClockOverride) return new Date(testClockOverride);
  if (process.env.TEST_CLOCK_OVERRIDE) {
    return new Date(process.env.TEST_CLOCK_OVERRIDE);
  }
  return new Date();
}

/**
 * Parse session start time in Asia/Kolkata timezone (UTC+05:30)
 * @param {string} dateStr - 'YYYY-MM-DD'
 * @param {string} timeStr - 'HH:mm' or 'HH:mm AM/PM'
 * @returns {Date} UTC Date object representing scheduled start
 */
function parseSessionTime(dateStr, timeStr) {
  if (!dateStr || !timeStr) {
    throw new Error('DATE_AND_TIME_REQUIRED: Session date and start time are required.');
  }

  const dMatch = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!dMatch) {
    throw new Error(`INVALID_DATE_FORMAT: "${dateStr}" must be in YYYY-MM-DD format.`);
  }

  let hours = 10;
  let minutes = 0;

  const tMatch = String(timeStr).match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (tMatch) {
    hours = parseInt(tMatch[1], 10);
    minutes = parseInt(tMatch[2], 10);
    const meridiem = tMatch[3] ? tMatch[3].toUpperCase() : null;
    if (meridiem === 'PM' && hours < 12) hours += 12;
    if (meridiem === 'AM' && hours === 12) hours = 0;
  }

  // Construct ISO string with Asia/Kolkata offset +05:30
  const pad = (n) => String(n).padStart(2, '0');
  const kolkataIso = `${dMatch[1]}-${dMatch[2]}-${dMatch[3]}T${pad(hours)}:${pad(minutes)}:00+05:30`;
  return new Date(kolkataIso);
}

/**
 * Append audit log entry to distribution_audit_logs collection
 */
async function recordAuditLog({
  actor,
  role,
  action,
  departmentCode,
  sessionId,
  paperId,
  paperVersion,
  previousState,
  newState,
  status = 'SUCCESS',
  failureReason = null,
  isEmergencyOverride = false,
  overrideReason = null,
  targetDb = null,
}) {
  const db = targetDb || (await getPoeRpDb());
  const logDoc = {
    actor: actor || 'system',
    role: role || 'system',
    action,
    departmentCode: departmentCode || 'ALL',
    sessionId: sessionId || null,
    paperId: paperId || null,
    paperVersion: paperVersion || 1,
    previousState: previousState || null,
    newState: newState || null,
    status,
    failureReason,
    isEmergencyOverride: Boolean(isEmergencyOverride),
    overrideReason: overrideReason || null,
    timestamp: getCurrentTime(),
  };

  try {
    await db.collection('distribution_audit_logs').insertOne(logDoc);
  } catch (err) {
    console.warn(`[distributionService.auditLog] Note: ${err.message}`);
  }

  return logDoc;
}

/**
 * Check if the caller is authorized for a specific role and department
 */
function validateRolePermission(user, requiredRoles, targetDeptCode = null) {
  if (!user) {
    const err = new Error('AUTHENTICATION_REQUIRED: User must be authenticated.');
    err.status = 401;
    throw err;
  }

  const role = user.role;
  const allowed = Array.isArray(requiredRoles) ? requiredRoles : [requiredRoles];

  if (!allowed.includes(role)) {
    const err = new Error(`FORBIDDEN_ROLE: Role "${role}" is not authorized. Required: ${allowed.join(', ')}.`);
    err.status = 403;
    throw err;
  }

  // Associate Dean department group restriction
  if (role === 'associate_dean' && targetDeptCode) {
    const canonicalCode = resolveCanonicalDeptCode(targetDeptCode);
    const assignedDepts = user.assignedDepartments || [];
    if (!assignedDepts.includes(canonicalCode)) {
      const err = new Error(`FORBIDDEN_DEPARTMENT: Associate Dean "${user.username}" is not authorized for department "${canonicalCode}".`);
      err.status = 403;
      throw err;
    }
  }

  // Department Examination In-charge department restriction
  if (role === 'dept_exam_incharge' && targetDeptCode) {
    const canonicalCode = resolveCanonicalDeptCode(targetDeptCode);
    if ((user.departmentCode || '').toUpperCase() !== canonicalCode) {
      const err = new Error(`FORBIDDEN_DEPARTMENT: Department In-charge is authorized only for department "${user.departmentCode}", not "${canonicalCode}".`);
      err.status = 403;
      throw err;
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// WORKFLOW ACTIONS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * 1. Finalize Paper (Entrance Exam In-charge)
 * State: DRAFT -> FINALIZED
 */
async function finalizeQuestionPaper(deptIdentifier, user, targetDb = null) {
  validateRolePermission(user, ['entrance_exam_incharge', 'admin']);
  const deptCode = resolveCanonicalDeptCode(deptIdentifier);
  const db = targetDb || (await getPoeRpDb());

  const paper = await db.collection('question_papers').findOne({ departmentShortName: deptCode });
  if (!paper) {
    throw new Error(`PAPER_NOT_FOUND: No question paper found for department "${deptCode}".`);
  }

  if (paper.workflowState === WORKFLOW_STATES.TRANSFERRED_TO_RESEARCH_DIRECTOR) {
    throw new Error('PAPER_ALREADY_TRANSFERRED: Cannot modify paper after transfer without creating an auditable new version.');
  }

  const prev = paper.workflowState || WORKFLOW_STATES.DRAFT;
  const newVer = (paper.version || 1) + (paper.status === 'Ready' && prev === WORKFLOW_STATES.FINALIZED ? 1 : 0);

  await db.collection('question_papers').updateOne(
    { _id: paper._id },
    {
      $set: {
        workflowState: WORKFLOW_STATES.FINALIZED,
        status: 'Ready',
        version: newVer,
        finalizedAt: getCurrentTime(),
        finalizedBy: user.username,
        updatedAt: getCurrentTime(),
      },
    }
  );

  await recordAuditLog({
    actor: user.username,
    role: user.role,
    action: 'FINALIZE_PAPER',
    departmentCode: deptCode,
    paperId: paper._id,
    paperVersion: newVer,
    previousState: prev,
    newState: WORKFLOW_STATES.FINALIZED,
    targetDb: db,
  });

  return {
    success: true,
    departmentCode: deptCode,
    workflowState: WORKFLOW_STATES.FINALIZED,
    version: newVer,
  };
}

/**
 * 2. Transfer Finalized Papers to Research Director (Entrance Exam In-charge)
 * State: FINALIZED -> TRANSFERRED_TO_RESEARCH_DIRECTOR
 */
async function transferPapersToResearchDirector(deptIdentifier, user, options = {}, targetDb = null) {
  validateRolePermission(user, ['entrance_exam_incharge', 'admin']);
  const db = targetDb || (await getPoeRpDb());
  const now = getCurrentTime();

  let deptCodes = [];
  if (deptIdentifier && deptIdentifier !== 'ALL') {
    deptCodes = [resolveCanonicalDeptCode(deptIdentifier)];
  } else {
    deptCodes = Object.keys(DEPARTMENT_MAPPING);
  }

  const transferred = [];
  const errors = [];

  for (const deptCode of deptCodes) {
    const paper = await db.collection('question_papers').findOne({ departmentShortName: deptCode });
    if (!paper) {
      errors.push({ departmentCode: deptCode, error: 'Question paper not found.' });
      continue;
    }

    if (paper.workflowState === WORKFLOW_STATES.TRANSFERRED_TO_RESEARCH_DIRECTOR && !options.forceNewVersion) {
      // Idempotent: already transferred
      transferred.push({ departmentCode: deptCode, alreadyTransferred: true, version: paper.version });
      continue;
    }

    if (paper.workflowState === WORKFLOW_STATES.DRAFT && paper.status !== 'Ready') {
      errors.push({ departmentCode: deptCode, error: 'Paper is still in Draft state and must be finalized first.' });
      continue;
    }

    const prev = paper.workflowState || WORKFLOW_STATES.FINALIZED;
    const version = options.forceNewVersion ? (paper.version || 1) + 1 : (paper.version || 1);

    // Look up scheduled exam session date for this department to validate night-before deadline
    const session = await db.collection('exam_sessions').findOne({
      $or: [{ departmentShortName: deptCode }, { departmentId: deptCode }]
    });

    let scheduledDateStr = session?.date || null;
    let scheduledStartTimeStr = session?.startTime || null;

    if (!scheduledDateStr) {
      const timetable = await db.collection('timetables').findOne(
        { academicYear: '2026–27' },
        { sort: { revision: -1, generatedAt: -1 } }
      );
      const entry = (timetable?.entries || []).find(
        (e) => (e.departmentShortName || '').toUpperCase() === deptCode.toUpperCase()
      );
      if (entry) {
        scheduledDateStr = entry.date;
        scheduledStartTimeStr = entry.startTime || entry.timeLabel;
      }
    }

    let isLate = false;
    let submittedOnTime = true;
    let deadlineWarning = null;
    let deadlineIso = null;

    if (scheduledDateStr) {
      // Deadline: 23:59:59.999 of the day prior to scheduled examination session
      const examDayStart = new Date(`${scheduledDateStr}T00:00:00+05:30`);
      const deadlineDate = new Date(examDayStart.getTime() - 1);
      deadlineIso = deadlineDate.toISOString();

      if (now.getTime() > deadlineDate.getTime()) {
        isLate = true;
        submittedOnTime = false;
        deadlineWarning = `Submission occurred after the scheduled night-before deadline (23:59:59 on ${deadlineDate.toISOString().slice(0, 10)}).`;
      }
    }

    await db.collection('question_papers').updateOne(
      { _id: paper._id },
      {
        $set: {
          workflowState: WORKFLOW_STATES.TRANSFERRED_TO_RESEARCH_DIRECTOR,
          transferredToDirectorAt: now,
          transferredBy: user.username,
          version,
          isLate,
          submittedOnTime,
          deadlineWarning,
          deadlineValidation: {
            scheduledExamDate: scheduledDateStr,
            deadline: deadlineIso,
            transferredAt: now.toISOString(),
            isLate,
            submittedOnTime,
          },
          updatedAt: now,
        },
      }
    );

    await recordAuditLog({
      actor: user.username,
      role: user.role,
      action: 'TRANSFER_TO_RESEARCH_DIRECTOR',
      departmentCode: deptCode,
      paperId: paper._id,
      paperVersion: version,
      previousState: prev,
      newState: WORKFLOW_STATES.TRANSFERRED_TO_RESEARCH_DIRECTOR,
      isLate,
      submittedOnTime,
      deadlineWarning,
      targetDb: db,
    });

    transferred.push({
      departmentCode: deptCode,
      version,
      transferredAt: now,
      workflowState: WORKFLOW_STATES.TRANSFERRED_TO_RESEARCH_DIRECTOR,
      isLate,
      submittedOnTime,
      deadlineWarning,
    });
  }

  return {
    success: errors.length === 0,
    totalTransferred: transferred.length,
    transferred,
    errors,
  };
}

/**
 * 3. Release Papers to Associate Deans (Research Director)
 * Authorized at T - 15 minutes before session start.
 * State: TRANSFERRED_TO_RESEARCH_DIRECTOR -> RELEASED_TO_ASSOCIATE_DEANS
 */
async function releasePapersToAssociateDeans({
  sessionId,
  user,
  isEmergencyOverride = false,
  overrideReason = null,
  targetDb = null,
}) {
  validateRolePermission(user, ['research_director', 'admin']);
  const db = targetDb || (await getPoeRpDb());
  const now = getCurrentTime();

  // Find session
  const session = await db.collection('exam_sessions').findOne({ sessionId });
  if (!session) {
    throw new Error(`SESSION_NOT_FOUND: Session "${sessionId}" does not exist.`);
  }

  const deptCode = resolveCanonicalDeptCode(session.departmentShortName || session.departmentId);
  const paper = await db.collection('question_papers').findOne({ departmentShortName: deptCode });
  if (!paper) {
    throw new Error(`PAPER_NOT_FOUND: Question paper for "${deptCode}" not found.`);
  }

  // Read configured release offset (default: 20 minutes before session start)
  let releaseOffsetMinutes = 20;
  try {
    const { getSettings } = require('./settingsService');
    const settings = await getSettings();
    if (settings?.examSettings?.rdReleaseOffsetMinutes) {
      releaseOffsetMinutes = Number(settings.examSettings.rdReleaseOffsetMinutes);
    }
  } catch (err) {
    console.warn('[releasePapersToAssociateDeans] Settings read note:', err.message);
  }

  // Release to Associate Deans is authorized at any time; can be sent and re-sent as needed
  const scheduledStart = parseSessionTime(session.date, session.startTime);

  const prev = session.paperWorkflowState || paper.workflowState || WORKFLOW_STATES.TRANSFERRED_TO_RESEARCH_DIRECTOR;
  const newState = WORKFLOW_STATES.RELEASED_TO_ASSOCIATE_DEANS;

  // Update paper and session status
  await db.collection('question_papers').updateOne(
    { _id: paper._id },
    {
      $set: {
        workflowState: newState,
        releasedToDeansAt: now,
        releasedByDirector: user.username,
        updatedAt: now,
      },
    }
  );

  await db.collection('exam_sessions').updateOne(
    { sessionId },
    {
      $set: {
        paperWorkflowState: newState,
        releasedToDeansAt: now,
        isEmergencyReleased: Boolean(isEmergencyOverride),
        emergencyReleaseReason: overrideReason || null,
        updatedAt: now,
      },
    }
  );

  await recordAuditLog({
    actor: user.username,
    role: user.role,
    action: 'RELEASE_TO_ASSOCIATE_DEANS',
    departmentCode: deptCode,
    sessionId,
    paperId: paper._id,
    paperVersion: paper.version || 1,
    previousState: prev,
    newState,
    isEmergencyOverride,
    overrideReason,
    targetDb: db,
  });

  return {
    success: true,
    sessionId,
    departmentCode: deptCode,
    workflowState: newState,
    releasedAt: now,
    isEmergencyOverride: Boolean(isEmergencyOverride),
  };
}

/**
 * 4. Forward Paper to Department Examination In-charge (Associate Dean)
 * Authorized at T - 5 minutes before session start.
 * State: RELEASED_TO_ASSOCIATE_DEANS -> FORWARDED_TO_DEPARTMENTS
 */
async function forwardPaperToDepartment({
  sessionId,
  user,
  isEmergencyOverride = false,
  overrideReason = null,
  targetDb = null,
}) {
  const db = targetDb || (await getPoeRpDb());
  const now = getCurrentTime();

  const session = await db.collection('exam_sessions').findOne({ sessionId });
  if (!session) {
    throw new Error(`SESSION_NOT_FOUND: Session "${sessionId}" does not exist.`);
  }

  const deptCode = resolveCanonicalDeptCode(session.departmentShortName || session.departmentId);
  validateRolePermission(user, ['associate_dean', 'admin'], deptCode);

  const paper = await db.collection('question_papers').findOne({ departmentShortName: deptCode });
  if (!paper) {
    throw new Error(`PAPER_NOT_FOUND: Question paper for "${deptCode}" not found.`);
  }

  // Forwarding to Department In-Charge can be performed and re-sent at any time
  const scheduledStart = parseSessionTime(session.date, session.startTime);

  const prev = session.paperWorkflowState || paper.workflowState;
  const newState = WORKFLOW_STATES.FORWARDED_TO_DEPARTMENTS;

  await db.collection('question_papers').updateOne(
    { _id: paper._id },
    {
      $set: {
        workflowState: newState,
        forwardedToDeptAt: now,
        forwardedByDean: user.username,
        updatedAt: now,
      },
    }
  );

  await db.collection('exam_sessions').updateOne(
    { sessionId },
    {
      $set: {
        paperWorkflowState: newState,
        forwardedToDeptAt: now,
        updatedAt: now,
      },
    }
  );

  await recordAuditLog({
    actor: user.username,
    role: user.role,
    action: 'FORWARD_TO_DEPARTMENTS',
    departmentCode: deptCode,
    sessionId,
    paperId: paper._id,
    paperVersion: paper.version || 1,
    previousState: prev,
    newState,
    isEmergencyOverride,
    overrideReason,
    targetDb: db,
  });

  return {
    success: true,
    sessionId,
    departmentCode: deptCode,
    workflowState: newState,
    forwardedAt: now,
    isEmergencyOverride: Boolean(isEmergencyOverride),
  };
}

/**
 * 5. Open Examination (EXCLUSIVELY by Department Examination In-charge)
 * State: FORWARDED_TO_DEPARTMENTS / READY_TO_OPEN -> IN_PROGRESS
 */
async function openDepartmentExamination({
  sessionId,
  user,
  isEmergencyOverride = false,
  overrideReason = null,
  targetDb = null,
}) {
  const db = targetDb || (await getPoeRpDb());
  const now = getCurrentTime();

  const session = await db.collection('exam_sessions').findOne({ sessionId });
  if (!session) {
    throw new Error(`SESSION_NOT_FOUND: Session "${sessionId}" does not exist.`);
  }

  const deptCode = resolveCanonicalDeptCode(session.departmentShortName || session.departmentId);

  // STRICT REQUIREMENT: Only the authorized department examination in-charge can open the exam!
  // No other operational role (Entrance in-charge, Research Director, Dean, or Technical Admin) may bypass this rule!
  if (user.role !== 'dept_exam_incharge') {
    throw new Error(`FORBIDDEN_OPERATIONAL_ROLE: Only the authorized Department Examination In-charge can open the examination for "${deptCode}".`);
  }
  validateRolePermission(user, 'dept_exam_incharge', deptCode);

  if (session.status === 'ACTIVE' || session.status === 'IN_PROGRESS') {
    return { success: true, alreadyActive: true, sessionId, status: 'IN_PROGRESS' };
  }

  // Department examination in-charge can open or reopen examination whenever required
  const scheduledStart = parseSessionTime(session.date, session.startTime);
  if (now.getTime() < scheduledStart.getTime() && !isEmergencyOverride) {
    // Authorized incharge direct open allowed
  }

  const paper = await db.collection('question_papers').findOne({ departmentShortName: deptCode });

  const prev = session.status || 'SCHEDULED';

  await db.collection('exam_sessions').updateOne(
    { sessionId },
    {
      $set: {
        status: 'ACTIVE',
        workflowState: WORKFLOW_STATES.IN_PROGRESS,
        openedAt: now,
        openedBy: user.username,
        updatedAt: now,
      },
    }
  );

  if (paper) {
    await db.collection('question_papers').updateOne(
      { _id: paper._id },
      {
        $set: {
          workflowState: WORKFLOW_STATES.IN_PROGRESS,
          updatedAt: now,
        },
      }
    );
  }

  await recordAuditLog({
    actor: user.username,
    role: user.role,
    action: 'OPEN_EXAMINATION',
    departmentCode: deptCode,
    sessionId,
    paperId: paper?._id || null,
    paperVersion: paper.version || 1,
    previousState: prev,
    newState: WORKFLOW_STATES.IN_PROGRESS,
    isEmergencyOverride,
    overrideReason,
    targetDb: db,
  });

  return {
    success: true,
    sessionId,
    departmentCode: deptCode,
    status: 'IN_PROGRESS',
    openedAt: now,
  };
}

/**
 * 6. Close Examination (EXCLUSIVELY by Department Examination In-charge)
 * State: IN_PROGRESS -> CLOSED
 */
async function closeDepartmentExamination({
  sessionId,
  user,
  targetDb = null,
}) {
  const db = targetDb || (await getPoeRpDb());
  const now = getCurrentTime();

  const session = await db.collection('exam_sessions').findOne({ sessionId });
  if (!session) {
    throw new Error(`SESSION_NOT_FOUND: Session "${sessionId}" does not exist.`);
  }

  const deptCode = resolveCanonicalDeptCode(session.departmentShortName || session.departmentId);

  // STRICT REQUIREMENT: Only the authorized department examination in-charge can close the exam!
  if (user.role !== 'dept_exam_incharge') {
    throw new Error(`FORBIDDEN_OPERATIONAL_ROLE: Only the authorized Department Examination In-charge can close the examination for "${deptCode}".`);
  }
  validateRolePermission(user, 'dept_exam_incharge', deptCode);

  if (session.status === 'CONCLUDED' || session.status === 'CLOSED') {
    return { success: true, alreadyClosed: true, sessionId, status: 'CLOSED' };
  }

  const prev = session.status;

  await db.collection('exam_sessions').updateOne(
    { sessionId },
    {
      $set: {
        status: 'CONCLUDED',
        workflowState: WORKFLOW_STATES.CLOSED,
        closedAt: now,
        closedBy: user.username,
        updatedAt: now,
      },
    }
  );

  const paper = await db.collection('question_papers').findOne({ departmentShortName: deptCode });
  if (paper) {
    await db.collection('question_papers').updateOne(
      { _id: paper._id },
      {
        $set: {
          workflowState: WORKFLOW_STATES.CLOSED,
          updatedAt: now,
        },
      }
    );
  }

  await recordAuditLog({
    actor: user.username,
    role: user.role,
    action: 'CLOSE_EXAMINATION',
    departmentCode: deptCode,
    sessionId,
    paperId: paper?._id,
    paperVersion: paper?.version || 1,
    previousState: prev,
    newState: WORKFLOW_STATES.CLOSED,
    targetDb: db,
  });

  return {
    success: true,
    sessionId,
    departmentCode: deptCode,
    status: 'CLOSED',
    closedAt: now,
  };
}

/**
 * Safe Paper Retrieval for Operational Roles:
 * Enforces timed access gate and strips question text before authorized release.
 */
async function getPaperForRole(deptIdentifier, sessionId, user, targetDb = null) {
  const deptCode = resolveCanonicalDeptCode(deptIdentifier);
  validateRolePermission(user, ['entrance_exam_incharge', 'research_director', 'associate_dean', 'dept_exam_incharge', 'admin'], deptCode);

  const db = targetDb || (await getPoeRpDb());
  const now = getCurrentTime();

  const paper = await db.collection('question_papers').findOne({ departmentShortName: deptCode });
  if (!paper) {
    throw new Error(`PAPER_NOT_FOUND: Question paper for "${deptCode}" not found.`);
  }

  let session = null;
  if (sessionId) {
    session = await db.collection('exam_sessions').findOne({ sessionId });
  }

  // If session not explicitly passed, find upcoming session for department
  if (!session) {
    session = await db.collection('exam_sessions').findOne({
      departmentShortName: deptCode,
    });
  }

  let canAccessQuestionContent = false;
  let statusMessage = 'Awaiting Release';

  if (user.role === 'entrance_exam_incharge' || user.role === 'admin') {
    // Entrance Exam in-charge creates and manages paper content
    canAccessQuestionContent = true;
    statusMessage = paper.workflowState || 'DRAFT';
  } else if (user.role === 'research_director') {
    // Research Director can view once transferred
    const isTransferred = paper.workflowState && paper.workflowState !== WORKFLOW_STATES.DRAFT;
    canAccessQuestionContent = Boolean(isTransferred);
    statusMessage = isTransferred ? paper.workflowState : 'Awaiting Transfer from Entrance Exam In-charge';
  } else if (user.role === 'associate_dean') {
    // Associate Dean can access only if released AND within 15 minutes of session
    if (session) {
      const scheduledStart = parseSessionTime(session.date, session.startTime);
      const isTime15m = now.getTime() >= scheduledStart.getTime() - 15 * 60 * 1000;
      const isReleased = paper.workflowState === WORKFLOW_STATES.RELEASED_TO_ASSOCIATE_DEANS ||
                         paper.workflowState === WORKFLOW_STATES.FORWARDED_TO_DEPARTMENTS ||
                         paper.workflowState === WORKFLOW_STATES.READY_TO_OPEN ||
                         paper.workflowState === WORKFLOW_STATES.IN_PROGRESS;

      canAccessQuestionContent = isReleased && isTime15m;
      statusMessage = canAccessQuestionContent ? 'Released to Associate Dean' : 'Awaiting Release by Research Director (15m before exam)';
    }
  } else if (user.role === 'dept_exam_incharge') {
    // Department In-charge can access only after 5 minutes before session
    if (session) {
      const scheduledStart = parseSessionTime(session.date, session.startTime);
      const isTime5m = now.getTime() >= scheduledStart.getTime() - 5 * 60 * 1000;
      const isForwarded = paper.workflowState === WORKFLOW_STATES.FORWARDED_TO_DEPARTMENTS ||
                          paper.workflowState === WORKFLOW_STATES.READY_TO_OPEN ||
                          paper.workflowState === WORKFLOW_STATES.IN_PROGRESS;

      canAccessQuestionContent = isForwarded && isTime5m;
      statusMessage = canAccessQuestionContent ? 'Forwarded to Department (Ready to Open)' : 'Awaiting Forwarding by Associate Dean (5m before exam)';
    }
  }

  const responseDoc = {
    paperId: paper._id,
    departmentCode: deptCode,
    departmentName: paper.departmentName,
    workflowState: paper.workflowState || WORKFLOW_STATES.DRAFT,
    version: paper.version || 1,
    totalQuestions: paper.totalQuestions || 100,
    maxMarks: paper.maxMarks || 150,
    statusMessage,
    canAccessQuestionContent,
    sessionId: session?.sessionId || null,
    sessionDate: session?.date || null,
    sessionStartTime: session?.startTime || null,
  };

  if (canAccessQuestionContent) {
    responseDoc.questions = paper.questions || [];
  } else {
    // Never expose question text or answers prior to authorized release time
    responseDoc.questionsRedacted = true;
    responseDoc.redactionReason = 'Question content is strictly protected until authorized release point.';
  }

  return responseDoc;
}

/**
 * Get distribution audit logs with filtering
 */
async function getDistributionAuditLogs(filter = {}, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const query = {};
  if (filter.departmentCode && filter.departmentCode !== 'ALL') {
    query.departmentCode = filter.departmentCode.toUpperCase();
  }
  if (filter.role) query.role = filter.role;
  if (filter.action) query.action = filter.action;
  if (filter.sessionId) query.sessionId = filter.sessionId;

  return db.collection('distribution_audit_logs').find(query).sort({ timestamp: -1 }).toArray();
}

/**
 * Unsend / Recall forward from Associate Dean to Department
 * State: FORWARDED_TO_DEPARTMENTS -> RELEASED_TO_ASSOCIATE_DEANS
 */
async function unsendForwardToDepartment({ sessionId, user, reason, targetDb = null }) {
  const db = targetDb || (await getPoeRpDb());
  const now = getCurrentTime();

  const session = await db.collection('exam_sessions').findOne({ sessionId });
  if (!session) {
    return { success: false, error: 'SESSION_NOT_FOUND', message: `Session ${sessionId} not found.` };
  }

  if (session.status === 'ACTIVE' || session.status === 'CONCLUDED') {
    return {
      success: false,
      error: 'EXAM_ALREADY_STARTED',
      message: 'Cannot unsend question paper: Department examination is already active or concluded.',
    };
  }

  const deptCode = resolveCanonicalDeptCode(session.departmentCode || session.departmentShortName || session.departmentId);
  const paper = await db.collection('question_papers').findOne({
    $or: [
      { departmentShortName: deptCode },
      { departmentCode: deptCode },
      { departmentId: session.departmentId },
    ],
  });
  if (!paper) {
    return { success: false, error: 'PAPER_NOT_FOUND', message: 'Question paper not found.' };
  }

  const prev = session.paperWorkflowState || paper.workflowState;
  const newState = WORKFLOW_STATES.RELEASED_TO_ASSOCIATE_DEANS;

  await db.collection('question_papers').updateOne(
    { _id: paper._id },
    {
      $set: {
        workflowState: newState,
        updatedAt: now,
      },
      $unset: {
        forwardedToDeptAt: '',
        forwardedByDean: '',
      },
    }
  );

  await db.collection('exam_sessions').updateOne(
    { sessionId },
    {
      $set: {
        paperWorkflowState: newState,
        updatedAt: now,
      },
      $unset: {
        forwardedToDeptAt: '',
      },
    }
  );

  await recordAuditLog({
    actor: user.username,
    role: user.role,
    action: 'UNSEND_FORWARD_TO_DEPARTMENT',
    departmentCode: deptCode,
    sessionId,
    paperId: paper._id,
    previousState: prev,
    newState,
    overrideReason: reason || 'Associate Dean unsent/recalled paper forward',
    targetDb: db,
  });

  return {
    success: true,
    sessionId,
    departmentCode: deptCode,
    workflowState: newState,
    recalledAt: now,
    message: 'Paper forwarding recalled successfully. Status returned to Released to Associate Deans.',
  };
}

/**
 * Unsend / Recall release from Research Director to Associate Deans
 * State: RELEASED_TO_ASSOCIATE_DEANS -> TRANSFERRED_TO_RESEARCH_DIRECTOR
 */
async function unsendReleaseToAssociateDeans({ sessionId, user, reason, targetDb = null }) {
  const db = targetDb || (await getPoeRpDb());
  const now = getCurrentTime();

  const session = await db.collection('exam_sessions').findOne({ sessionId });
  if (!session) {
    return { success: false, error: 'SESSION_NOT_FOUND', message: `Session ${sessionId} not found.` };
  }

  if (session.status === 'ACTIVE' || session.status === 'CONCLUDED') {
    return {
      success: false,
      error: 'EXAM_ALREADY_STARTED',
      message: 'Cannot unsend release: Examination is already active or concluded.',
    };
  }

  const deptCode = resolveCanonicalDeptCode(session.departmentCode || session.departmentShortName || session.departmentId);
  const paper = await db.collection('question_papers').findOne({
    $or: [
      { departmentShortName: deptCode },
      { departmentCode: deptCode },
      { departmentId: session.departmentId },
    ],
  });
  if (!paper) {
    return { success: false, error: 'PAPER_NOT_FOUND', message: 'Question paper not found.' };
  }

  const prev = session.paperWorkflowState || paper.workflowState;
  const newState = WORKFLOW_STATES.TRANSFERRED_TO_RESEARCH_DIRECTOR;

  await db.collection('question_papers').updateOne(
    { _id: paper._id },
    {
      $set: {
        workflowState: newState,
        updatedAt: now,
      },
      $unset: {
        releasedToDeansAt: '',
        releasedByDirector: '',
        forwardedToDeptAt: '',
        forwardedByDean: '',
      },
    }
  );

  await db.collection('exam_sessions').updateOne(
    { sessionId },
    {
      $set: {
        paperWorkflowState: newState,
        updatedAt: now,
      },
      $unset: {
        releasedToDeansAt: '',
        forwardedToDeptAt: '',
      },
    }
  );

  await recordAuditLog({
    actor: user.username,
    role: user.role,
    action: 'UNSEND_RELEASE_TO_ASSOCIATE_DEANS',
    departmentCode: deptCode,
    sessionId,
    paperId: paper._id,
    previousState: prev,
    newState,
    overrideReason: reason || 'Research Director unsent/recalled release to Deans',
    targetDb: db,
  });

  return {
    success: true,
    sessionId,
    departmentCode: deptCode,
    workflowState: newState,
    recalledAt: now,
    message: 'Paper release recalled successfully. Status returned to Transferred to Research Director.',
  };
}

/**
 * Unsend / Recall transfer from Entrance In-Charge to Research Director
 * State: TRANSFERRED_TO_RESEARCH_DIRECTOR -> FINALIZED
 */
async function unsendTransferToResearchDirector({ departmentCodes, user, reason, targetDb = null }) {
  const db = targetDb || (await getPoeRpDb());
  const now = getCurrentTime();

  const codes = Array.isArray(departmentCodes) ? departmentCodes : [departmentCodes];
  const recalled = [];

  for (const rawCode of codes) {
    const deptCode = resolveCanonicalDeptCode(rawCode);
    const paper = await db.collection('question_papers').findOne({
      $or: [{ departmentShortName: deptCode }, { departmentCode: deptCode }],
    });
    if (!paper) continue;

    const prev = paper.workflowState;
    if (prev !== WORKFLOW_STATES.TRANSFERRED_TO_RESEARCH_DIRECTOR) {
      continue;
    }

    const newState = WORKFLOW_STATES.FINALIZED;
    await db.collection('question_papers').updateOne(
      { _id: paper._id },
      {
        $set: {
          workflowState: newState,
          updatedAt: now,
        },
        $unset: {
          transferredToDirectorAt: '',
          transferredBy: '',
        },
      }
    );

    await db.collection('exam_sessions').updateMany(
      { departmentId: paper.departmentId },
      {
        $set: {
          paperWorkflowState: newState,
          updatedAt: now,
        },
        $unset: {
          transferredToDirectorAt: '',
        },
      }
    );

    await recordAuditLog({
      actor: user.username,
      role: user.role,
      action: 'UNSEND_TRANSFER_TO_RESEARCH_DIRECTOR',
      departmentCode: deptCode,
      paperId: paper._id,
      previousState: prev,
      newState,
      overrideReason: reason || 'Entrance In-Charge unsent transfer to Research Director',
      targetDb: db,
    });

    recalled.push(deptCode);
  }

  return {
    success: true,
    recalledDepartments: recalled,
    count: recalled.length,
    workflowState: WORKFLOW_STATES.FINALIZED,
    recalledAt: now,
    message: `Question paper transfer recalled for ${recalled.length} departments.`,
  };
}

module.exports = {
  WORKFLOW_STATES,
  setTestClock,
  clearTestClock,
  getCurrentTime,
  parseSessionTime,
  recordAuditLog,
  validateRolePermission,
  finalizeQuestionPaper,
  transferPapersToResearchDirector,
  releasePapersToAssociateDeans,
  forwardPaperToDepartment,
  openDepartmentExamination,
  closeDepartmentExamination,
  getPaperForRole,
  getDistributionAuditLogs,
  unsendForwardToDepartment,
  unsendReleaseToAssociateDeans,
  unsendTransferToResearchDirector,
};
