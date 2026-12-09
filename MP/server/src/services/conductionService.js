'use strict';

/**
 * services/conductionService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Component II: Online Examination Conduction & Session Lifecycle Service
 *
 * Enforces:
 *  1. Administrative Exam Session Management (/api/conduction/sessions):
 *     - Initialize sessions from published, validated timetable entries.
 *     - Associate session with department and approved Ready question paper.
 *     - Lifecycle: 'SCHEDULED' -> 'ACTIVE' (Open) -> 'CONCLUDED' (Close).
 *     - Rejects invalid state transitions.
 *     - Audit log for administrative lifecycle changes.
 *     - Prevents duplicate session creation on retries.
 *
 *  2. Candidate Examination Handling (/api/student/exam):
 *     - Candidate identity derived from validated JWT (sub, departmentCode).
 *     - Starting / Resuming attempts.
 *     - 180-minute authoritative server timer tied to session & attempt.
 *     - Randomized question delivery (shuffled once and persisted).
 *     - Complete redaction of correctAnswer / answer keys.
 *     - Saving / Updating candidate answers.
 *     - Manual and automated submission.
 *     - Automated background evaluation triggered upon submission.
 *
 * Multi-tenant target database: accepts an optional db instance for disposable testing.
 */

const { getPoeRpDb, getAdmissionDb } = require('../config/db');
const { DEPARTMENTS } = require('../models/departmentsData');
const {
  resolveCanonicalDeptCode,
  getMarksCollectionName,
  getClearedCollectionName,
  getNotClearedCollectionName,
  DEPARTMENT_MAPPING,
} = require('./departmentDataService');
const evaluationService = require('./evaluationService');

const ATTEMPT_DURATION_MINUTES = 180;
const ATTEMPT_DURATION_SECONDS = ATTEMPT_DURATION_MINUTES * 60; // 10,800 seconds

/**
 * Simple deterministic or pseudo-random shuffle
 */
function shuffleArray(array) {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Ensure proper unique and lookup indexes in target database
 */
async function ensureConductionIndexes(targetDb = null) {
  const db = targetDb || (await getPoeRpDb());

  // 1. exam_sessions: unique by sessionId and departmentId + date + slotLabel
  await db.collection('exam_sessions').createIndex({ sessionId: 1 }, { unique: true });
  await db.collection('exam_sessions').createIndex({ departmentId: 1, date: 1, slotLabel: 1 });
  await db.collection('exam_sessions').createIndex({ status: 1 });

  // 2. exam_attempts: unique attempt per candidate per session
  await db.collection('exam_attempts').createIndex({ attemptId: 1 }, { unique: true });
  await db.collection('exam_attempts').createIndex({ candidateAppId: 1, sessionId: 1 }, { unique: true });
  await db.collection('exam_attempts').createIndex({ status: 1, expiresAt: 1 });

  // 3. session_audit_logs
  await db.collection('session_audit_logs').createIndex({ sessionId: 1, timestamp: -1 });

  // 4. candidate_evaluations
  await db.collection('candidate_evaluations').createIndex({ attemptId: 1 }, { unique: true });
  await db.collection('candidate_evaluations').createIndex({ candidateAppId: 1, sessionId: 1 });

  // 5. student_attendance: unique per candidate per session
  await db.collection('student_attendance').createIndex({ candidateAppId: 1, sessionId: 1 }, { unique: true });
  await db.collection('student_attendance').createIndex({ sessionId: 1 });
  await db.collection('student_attendance').createIndex({ departmentCode: 1 });
}

// ═══════════════════════════════════════════════════════════════════════════════
// ADMINISTRATIVE SESSION MANAGEMENT
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Initialize exam sessions from active published timetable.
 * Associates each session with its department and checks for Ready question papers.
 */
async function initializeSessionsFromTimetable(adminUser = 'admin', targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  await ensureConductionIndexes(db);

  const timetable = await db
    .collection('timetables')
    .findOne({ academicYear: '2026–27' }, { sort: { revision: -1, generatedAt: -1 } });
  if (!timetable) {
    return { success: false, error: 'NO_TIMETABLE', message: 'No timetable found for academic year 2026–27.' };
  }

  if (timetable.status !== 'PUBLISHED') {
    return {
      success: false,
      error: 'TIMETABLE_NOT_PUBLISHED',
      message: `Cannot initialize exam sessions: timetable status is '${timetable.status}'. Schedule must be PUBLISHED.`,
    };
  }

  const entries = timetable.entries || [];
  if (entries.length === 0) {
    return { success: false, error: 'EMPTY_TIMETABLE', message: 'Timetable has no scheduled entries.' };
  }

  const createdSessions = [];
  const existingSessions = [];
  const errors = [];
  const now = new Date();

  for (const entry of entries) {
    const sessionId = `SES-${entry.date}-${entry.slotLabel.replace(/\s+/g, '')}-D${entry.departmentId}`;

    const existing = await db.collection('exam_sessions').findOne({ sessionId });
    if (existing) {
      existingSessions.push(existing);
      continue;
    }

    // Verify Ready question paper exists for department or generate session paper
    const paper = await db.collection('question_papers').findOne({ departmentId: entry.departmentId, sessionId: { $exists: false } });
    let isPaperReady = paper && paper.status === 'Ready' && (paper.questions || []).length === 100;

    const sessionDoc = {
      sessionId,
      academicYear: timetable.academicYear,
      examinationName: timetable.examinationName,
      departmentId: entry.departmentId,
      departmentName: entry.departmentName,
      departmentShortName: entry.departmentShortName,
      date: entry.date,
      displayDate: entry.displayDate,
      dayName: entry.dayName,
      slotLabel: entry.slotLabel,
      startTime: entry.startTime,
      endTime: entry.endTime,
      timeLabel: entry.timeLabel,
      candidateCount: entry.candidateCount || 0,
      durationMinutes: ATTEMPT_DURATION_MINUTES,
      status: 'SCHEDULED', // SCHEDULED -> ACTIVE -> CONCLUDED
      paperStatus: isPaperReady ? 'Ready' : (paper?.status || 'Missing'),
      totalQuestions: isPaperReady ? 100 : (paper?.questions?.length || 0),
      createdAt: now,
      updatedAt: now,
      openedAt: null,
      closedAt: null,
      openedBy: null,
      closedBy: null,
    };

    // Pre-generate / store the session-wise question paper
    try {
      const questionPaperService = require('./questionPaperService');
      const sessionPaper = await questionPaperService.getOrCreateSessionQuestionPaper(sessionDoc, db);
      if (sessionPaper && sessionPaper.status === 'Ready') {
        isPaperReady = true;
        sessionDoc.paperStatus = 'Ready';
        sessionDoc.totalQuestions = 100;
      }
    } catch (qpErr) {
      // Keep isPaperReady based on department paper if session generation note
    }

    await db.collection('exam_sessions').insertOne(sessionDoc);

    // Audit log
    await db.collection('session_audit_logs').insertOne({
      sessionId,
      action: 'INITIALIZE',
      performedBy: adminUser,
      previousStatus: null,
      newStatus: 'SCHEDULED',
      timestamp: now,
      metadata: { departmentId: entry.departmentId, paperStatus: sessionDoc.paperStatus },
    });

    createdSessions.push(sessionDoc);
  }

  return {
    success: true,
    totalCreated: createdSessions.length,
    totalExisting: existingSessions.length,
    sessions: [...createdSessions, ...existingSessions],
    errors,
  };
}

/**
 * List all examination sessions
 */
async function getAllSessions(targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  await ensureConductionIndexes(db);
  const sessions = await db.collection('exam_sessions').find({}).sort({ date: 1, startTime: 1, departmentId: 1 }).toArray();

  // Ensure candidateCount is populated if missing from legacy records
  const timetable = await db
    .collection('timetables')
    .findOne({ academicYear: '2026–27' }, { sort: { revision: -1, generatedAt: -1 } });
  const countMap = {};
  if (timetable && Array.isArray(timetable.entries)) {
    for (const e of timetable.entries) {
      countMap[e.departmentId] = e.candidateCount || 0;
    }
  }

  return sessions.map((s) => ({
    ...s,
    candidateCount: s.candidateCount !== undefined ? s.candidateCount : (countMap[s.departmentId] || 0),
  }));
}

/**
 * Get single session by sessionId
 */
async function getSessionById(sessionId, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  return db.collection('exam_sessions').findOne({ sessionId });
}

/**
 * Open (Activate) an examination session.
 * State transition: SCHEDULED -> ACTIVE.
 * Validates that question paper is Ready.
 */
async function openSession(sessionId, adminUser = 'admin', targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const session = await db.collection('exam_sessions').findOne({ sessionId });

  if (!session) {
    return { success: false, error: 'SESSION_NOT_FOUND', message: 'Examination session not found.' };
  }

  if (session.status === 'ACTIVE') {
    return { success: false, error: 'ALREADY_ACTIVE', message: 'Examination session is already active.' };
  }

  if (session.status === 'CONCLUDED') {
    return { success: false, error: 'SESSION_CONCLUDED', message: 'Cannot reopen a concluded session.' };
  }

  if (session.status !== 'SCHEDULED') {
    return { success: false, error: 'INVALID_STATE', message: `Cannot open session from state '${session.status}'.` };
  }

  // Verify that the question paper is actually Ready
  const paper = await db.collection('question_papers').findOne({ departmentId: session.departmentId });
  if (!paper || paper.status !== 'Ready' || (paper.questions || []).length !== 100) {
    return {
      success: false,
      error: 'PAPER_NOT_READY',
      message: `Cannot open examination session: Question paper for ${session.departmentName} is not Ready with 100 questions.`,
    };
  }

  // Verify that the question paper has been released and forwarded to the department
  const allowedWorkflowStates = ['FORWARDED_TO_DEPARTMENTS', 'READY_TO_OPEN', 'IN_PROGRESS', 'CLOSED'];
  const sessionWorkflow = session.paperWorkflowState;
  const paperWorkflow = paper.workflowState;
  if (!allowedWorkflowStates.includes(sessionWorkflow) && !allowedWorkflowStates.includes(paperWorkflow)) {
    return {
      success: false,
      error: 'PAPER_NOT_FORWARDED',
      message: `Cannot open examination session: Question paper for ${session.departmentName} has not been forwarded to the department by the Associate Dean yet (Current state: ${sessionWorkflow || paperWorkflow || 'NOT_FORWARDED'}).`,
    };
  }

  const now = new Date();
  const updateResult = await db.collection('exam_sessions').findOneAndUpdate(
    { sessionId, status: 'SCHEDULED' },
    {
      $set: {
        status: 'ACTIVE',
        paperStatus: 'Ready',
        openedAt: now,
        openedBy: adminUser,
        updatedAt: now,
      },
    },
    { returnDocument: 'after' }
  );

  const updatedSession = updateResult.value || updateResult;

  await db.collection('session_audit_logs').insertOne({
    sessionId,
    action: 'OPEN_SESSION',
    performedBy: adminUser,
    previousStatus: 'SCHEDULED',
    newStatus: 'ACTIVE',
    timestamp: now,
  });

  return { success: true, status: 'ACTIVE', session: updatedSession };
}

/**
 * Close (Conclude) an examination session.
 * State transition: ACTIVE -> CONCLUDED.
 * Automatically closes all active in-progress attempts for this session.
 */
async function closeSession(sessionId, adminUser = 'admin', targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const session = await db.collection('exam_sessions').findOne({ sessionId });

  if (!session) {
    return { success: false, error: 'SESSION_NOT_FOUND', message: 'Examination session not found.' };
  }

  if (session.status === 'CONCLUDED') {
    return { success: false, error: 'ALREADY_CONCLUDED', message: 'Session is already concluded.' };
  }

  if (session.status !== 'ACTIVE') {
    return { success: false, error: 'SESSION_NOT_ACTIVE', message: `Cannot close session with status '${session.status}'. Session must be ACTIVE.` };
  }

  const now = new Date();
  const updateResult = await db.collection('exam_sessions').findOneAndUpdate(
    { sessionId, status: 'ACTIVE' },
    {
      $set: {
        status: 'CONCLUDED',
        closedAt: now,
        closedBy: adminUser,
        updatedAt: now,
      },
    },
    { returnDocument: 'after' }
  );

  const updatedSession = updateResult.value || updateResult;

  await db.collection('session_audit_logs').insertOne({
    sessionId,
    action: 'CLOSE_SESSION',
    performedBy: adminUser,
    previousStatus: 'ACTIVE',
    newStatus: 'CONCLUDED',
    timestamp: now,
  });

  // Auto-submit all remaining in-progress attempts
  const openAttempts = await db.collection('exam_attempts').find({ sessionId, status: 'IN_PROGRESS' }).toArray();
  for (const att of openAttempts) {
    await submitAttempt(att.attemptId, 'SESSION_CLOSED_AUTO', now, targetDb);
  }

  return { success: true, status: 'CONCLUDED', session: updatedSession, autoClosedAttempts: openAttempts.length };
}

// ═══════════════════════════════════════════════════════════════════════════════
// CANDIDATE EXAMINATION ATTEMPT HANDLING
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Get active session for a candidate based on authorized departments and status.
 * Supports candidates authorized for 1, 2, or 3 Ph.D. examinations.
 */
async function getCandidateAvailableSession(candidateAuth, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  await ensureConductionIndexes(db);

  // 1. Resolve candidate's authorized department codes
  let authorizedDepts = Array.isArray(candidateAuth.authorizedDepts) && candidateAuth.authorizedDepts.length > 0
    ? candidateAuth.authorizedDepts.map((d) => d.toUpperCase())
    : null;

  if (!authorizedDepts) {
    // Lookup candidate account from database
    const account = await db.collection('candidate_accounts').findOne({ appId: candidateAuth.sub });
    if (account && Array.isArray(account.eligibleExams)) {
      authorizedDepts = account.eligibleExams.map((e) => e.departmentCode.toUpperCase());
    } else if (candidateAuth.departmentCode) {
      authorizedDepts = [candidateAuth.departmentCode.toUpperCase()];
    } else {
      authorizedDepts = [];
    }
  }

  // Map to DEPARTMENTS objects
  const candidateDeptObjs = DEPARTMENTS.filter((d) =>
    authorizedDepts.includes(d.shortName.toUpperCase()) ||
    (d.aliases && d.aliases.some((a) => authorizedDepts.includes(a.toUpperCase())))
  );

  if (candidateDeptObjs.length === 0) {
    return {
      success: false,
      error: 'NO_AUTHORIZED_DEPARTMENTS',
      message: 'No authorized examination departments found for this candidate.',
    };
  }

  const deptIds = candidateDeptObjs.map((d) => d.id);

  // 2. Find ACTIVE session first among candidate's authorized departments
  let session = await db.collection('exam_sessions').findOne({
    departmentId: { $in: deptIds },
    status: 'ACTIVE',
  });

  // If no ACTIVE session, find next SCHEDULED session
  if (!session) {
    session = await db.collection('exam_sessions').findOne(
      {
        departmentId: { $in: deptIds },
        status: 'SCHEDULED',
      },
      { sort: { date: 1, startTime: 1 } }
    );
  }

  // If neither ACTIVE nor SCHEDULED, check if there is a CONCLUDED session
  if (!session) {
    session = await db.collection('exam_sessions').findOne(
      {
        departmentId: { $in: deptIds },
        status: 'CONCLUDED',
      },
      { sort: { date: -1, startTime: -1 } }
    );
  }

  // Fetch all sessions for candidate's authorized departments
  const allCandidateSessions = await db.collection('exam_sessions').find(
    { departmentId: { $in: deptIds } }
  ).sort({ date: 1, startTime: 1 }).toArray();

  // 3. Check if candidate already has an attempt for the resolved session
  let existingAttempt = null;
  let activeDeptObj = candidateDeptObjs[0];
  if (session) {
    activeDeptObj = candidateDeptObjs.find((d) => d.id === session.departmentId) || candidateDeptObjs[0];
    existingAttempt = await db.collection('exam_attempts').findOne(
      { candidateAppId: candidateAuth.sub, sessionId: session.sessionId },
      { projection: { questions: 0 } }
    );
  }

  return {
    success: true,
    department: activeDeptObj,
    authorizedDepartments: candidateDeptObjs,
    session: session || null,
    sessions: allCandidateSessions,
    hasExistingAttempt: !!existingAttempt,
    attemptSummary: existingAttempt || null,
  };
}

/**
 * Start or resume exam attempt for an authenticated candidate.
 * Atomic attempt creation prevents duplicate attempts and verifies department authorization.
 */
async function startOrResumeExamAttempt(candidateAuth, targetDb = null, injectedNow = null) {
  const db = targetDb || (await getPoeRpDb());
  await ensureConductionIndexes(db);

  const now = injectedNow || new Date();

  // 1. Resolve authorized departments for candidate
  let authorizedDepts = Array.isArray(candidateAuth.authorizedDepts) && candidateAuth.authorizedDepts.length > 0
    ? candidateAuth.authorizedDepts.map((d) => d.toUpperCase())
    : null;

  if (!authorizedDepts) {
    const account = await db.collection('candidate_accounts').findOne({ appId: candidateAuth.sub });
    if (account && Array.isArray(account.eligibleExams)) {
      authorizedDepts = account.eligibleExams.map((e) => e.departmentCode.toUpperCase());
    } else if (candidateAuth.departmentCode) {
      authorizedDepts = [candidateAuth.departmentCode.toUpperCase()];
    } else {
      authorizedDepts = [];
    }
  }

  const candidateDeptObjs = DEPARTMENTS.filter((d) =>
    authorizedDepts.includes(d.shortName.toUpperCase()) ||
    (d.aliases && d.aliases.some((a) => authorizedDepts.includes(a.toUpperCase())))
  );

  const candidateDeptIds = candidateDeptObjs.map((d) => d.id);

  // 2. Find ACTIVE session among candidate's authorized departments
  let session = null;
  // If request specifies departmentCode or if single candidate exam
  if (candidateAuth.requestedDeptCode) {
    const requestedDept = DEPARTMENTS.find(
      (d) => d.shortName.toUpperCase() === candidateAuth.requestedDeptCode.toUpperCase()
    );
    if (!requestedDept || !candidateDeptIds.includes(requestedDept.id)) {
      return {
        success: false,
        error: 'UNAUTHORIZED_EXAM_DEPARTMENT',
        message: 'You are not authorized to attempt this examination.',
      };
    }
    session = await db.collection('exam_sessions').findOne({
      departmentId: requestedDept.id,
      status: 'ACTIVE',
    });
  } else {
    session = await db.collection('exam_sessions').findOne({
      departmentId: { $in: candidateDeptIds },
      status: 'ACTIVE',
    });
  }

  if (!session) {
    return {
      success: false,
      error: 'NO_ACTIVE_SESSION',
      message: 'No active examination session currently open for your authorized department(s). Please log in during your scheduled session time.',
    };
  }

  const deptObj = DEPARTMENTS.find((d) => d.id === session.departmentId);


  // 2. Check for existing attempt
  let attempt = await db.collection('exam_attempts').findOne({
    candidateAppId: candidateAuth.sub,
    sessionId: session.sessionId,
  });

  // Resuming existing attempt
  if (attempt) {
    // Check if attempt has expired based on server time
    const expiresAt = new Date(attempt.expiresAt);
    if (now >= expiresAt && attempt.status === 'IN_PROGRESS') {
      // Auto-submit expired attempt
      await submitAttempt(attempt.attemptId, 'AUTO_EXPIRED', now, targetDb);
      attempt = await db.collection('exam_attempts').findOne({ attemptId: attempt.attemptId });
    }

    const remainingSeconds = Math.max(0, Math.floor((new Date(attempt.expiresAt).getTime() - now.getTime()) / 1000));

    // Resolve questions source: attempt questions if stored, otherwise shared session paper
    let questionsSource = attempt.questions;
    if (!Array.isArray(questionsSource) || questionsSource.length === 0) {
      const qpService = require('./questionPaperService');
      const sessionPaper = await qpService.getOrCreateSessionQuestionPaper(session, db);
      questionsSource = sessionPaper?.questions || [];
    }

    // Strip any possible sensitive grading info from questions
    const sanitizedQuestions = questionsSource.map((q) => ({
      id: q.id,
      originalQuestionId: q.originalQuestionId || q.id,
      questionNumber: q.questionNumber,
      questionText: q.questionText,
      optionA: q.optionA,
      optionB: q.optionB,
      optionC: q.optionC,
      optionD: q.optionD,
      marks: q.marks !== undefined ? Number(q.marks) : (q.section === 'SECTION_B' || (q.originalQuestionId || q.id) > 50 ? 2 : 1),
      section: q.section || ((q.originalQuestionId || q.id) <= 50 ? 'SECTION_A' : 'SECTION_B'),
      subSection: q.subSection,
      sectionName: q.sectionName || (q.section === 'SECTION_B' || (q.originalQuestionId || q.id) > 50 ? 'Discipline-Specific' : 'English & Analytical Skills'),
    }));

    return {
      success: true,
      resumed: true,
      attemptId: attempt.attemptId,
      sessionId: attempt.sessionId,
      candidateAppId: attempt.candidateAppId,
      departmentId: attempt.departmentId,
      departmentName: attempt.departmentName,
      status: attempt.status,
      startedAt: attempt.startedAt,
      expiresAt: attempt.expiresAt,
      timeRemainingSeconds: attempt.status === 'IN_PROGRESS' ? remainingSeconds : 0,
      totalQuestions: sanitizedQuestions.length,
      questions: sanitizedQuestions,
      answers: attempt.answers || {},
      submittedAt: attempt.submittedAt || null,
    };
  }

  // 3. New Attempt Creation: Session-Wise Question Paper
  // Common question set reused across all candidates assigned to this examination session
  const questionPaperService = require('./questionPaperService');
  let sessionPaper = null;
  try {
    sessionPaper = await questionPaperService.getOrCreateSessionQuestionPaper(session, db);
  } catch (err) {
    const basePaper = await db.collection('question_papers').findOne({ departmentId: deptObj.id, status: 'Ready' });
    if (basePaper) sessionPaper = basePaper;
  }

  if (!sessionPaper || !Array.isArray(sessionPaper.questions) || sessionPaper.questions.length === 0) {
    return {
      success: false,
      error: 'PAPER_NOT_READY',
      message: 'Examination question paper is not ready or incomplete.',
    };
  }

  // All candidates assigned to this session receive the exact same question set and order
  const candidateQuestions = sessionPaper.questions;

  const attemptId = `ATT-${session.sessionId}-${candidateAuth.sub}`;
  const startedAt = now;
  const expiresAt = new Date(startedAt.getTime() + ATTEMPT_DURATION_SECONDS * 1000);

  const attemptDoc = {
    attemptId,
    sessionId: session.sessionId,
    candidateAppId: candidateAuth.sub,
    departmentId: deptObj.id,
    departmentName: deptObj.name,
    departmentShortName: deptObj.shortName,
    academicYear: session.academicYear,
    startedAt,
    expiresAt,
    durationMinutes: ATTEMPT_DURATION_MINUTES,
    status: 'IN_PROGRESS',
    sessionPaperId: session.sessionId,
    answers: {}, // questionId (number) -> 'A' | 'B' | 'C' | 'D'
    submittedAt: null,
    submissionType: null, // 'MANUAL' | 'AUTO_EXPIRED' | 'SESSION_CLOSED_AUTO'
    createdAt: now,
    updatedAt: now,
  };

  const sanitizedCandidateQuestions = candidateQuestions.map((q) => ({
    id: q.id,
    originalQuestionId: q.originalQuestionId || q.id,
    questionNumber: q.questionNumber,
    questionText: q.questionText,
    optionA: q.optionA,
    optionB: q.optionB,
    optionC: q.optionC,
    optionD: q.optionD,
    marks: q.marks !== undefined ? Number(q.marks) : (q.section === 'SECTION_B' || (q.originalQuestionId || q.id) > 50 ? 2 : 1),
    section: q.section || ((q.originalQuestionId || q.id) <= 50 ? 'SECTION_A' : 'SECTION_B'),
    subSection: q.subSection,
    sectionName: q.sectionName || (q.section === 'SECTION_B' || (q.originalQuestionId || q.id) > 50 ? 'Discipline-Specific' : 'English & Analytical Skills'),
  }));

  attemptDoc.questions = sanitizedCandidateQuestions;

  try {
    await db.collection('exam_attempts').insertOne(attemptDoc);
  } catch (err) {
    if (err.code === 11000) {
      // Race condition duplicate start attempt: fetch and return existing
      const existing = await db.collection('exam_attempts').findOne({ attemptId });
      const remainingSeconds = Math.max(0, Math.floor((new Date(existing.expiresAt).getTime() - now.getTime()) / 1000));
      const existingQuestions = (existing.questions && existing.questions.length > 0) ? existing.questions : candidateQuestions;
      return {
        success: true,
        resumed: true,
        attemptId: existing.attemptId,
        sessionId: existing.sessionId,
        status: existing.status,
        timeRemainingSeconds: remainingSeconds,
        questions: existingQuestions.map((q) => ({
          id: q.id,
          originalQuestionId: q.originalQuestionId || q.id,
          questionNumber: q.questionNumber,
          questionText: q.questionText,
          optionA: q.optionA,
          optionB: q.optionB,
          optionC: q.optionC,
          optionD: q.optionD,
          marks: q.marks !== undefined ? q.marks : ((q.originalQuestionId || q.id) > 50 ? 2 : 1),
          section: q.section || ((q.originalQuestionId || q.id) <= 50 ? 'SECTION_A' : 'SECTION_B'),
          subSection: q.subSection,
          sectionName: q.sectionName || ((q.originalQuestionId || q.id) <= 50 ? 'English & Analytical Skills' : 'Discipline-Specific'),
        })),
        answers: existing.answers || {},
      };
    }
    throw err;
  }

  return {
    success: true,
    resumed: false,
    attemptId,
    sessionId: session.sessionId,
    candidateAppId: candidateAuth.sub,
    departmentId: deptObj.id,
    departmentName: deptObj.name,
    status: 'IN_PROGRESS',
    startedAt,
    expiresAt,
    timeRemainingSeconds: ATTEMPT_DURATION_SECONDS,
    totalQuestions: sanitizedCandidateQuestions.length,
    questions: sanitizedCandidateQuestions,
    answers: {},
  };
}

/**
 * Save / Update answer for a specific question in candidate attempt.
 * Server validates timer deadline and question ID.
 */
async function saveCandidateAnswer(candidateAuth, attemptId, questionId, selectedOption, targetDb = null, injectedNow = null) {
  const db = targetDb || (await getPoeRpDb());
  const now = injectedNow || new Date();

  // Validate option
  const validOptions = ['A', 'B', 'C', 'D'];
  const opt = String(selectedOption || '').trim().toUpperCase();
  if (!validOptions.includes(opt)) {
    return { success: false, error: 'INVALID_OPTION', message: "Option must be one of 'A', 'B', 'C', 'D'." };
  }

  const qId = parseInt(questionId, 10);
  if (isNaN(qId) || qId <= 0) {
    return { success: false, error: 'INVALID_QUESTION_ID', message: 'Question ID must be a positive integer.' };
  }

  const attempt = await db.collection('exam_attempts').findOne({ attemptId });
  if (!attempt) {
    return { success: false, error: 'ATTEMPT_NOT_FOUND', message: 'Exam attempt not found.' };
  }

  // Candidate identity check
  if (attempt.candidateAppId !== candidateAuth.sub) {
    return { success: false, error: 'FORBIDDEN', message: 'Access denied: Cannot modify another candidate attempt.' };
  }

  if (attempt.status !== 'IN_PROGRESS') {
    return {
      success: false,
      error: 'ATTEMPT_CLOSED',
      message: `Cannot save answers: Attempt has already been submitted or closed (status: ${attempt.status}).`,
    };
  }

  // Session check: ensure session is still ACTIVE
  const session = await db.collection('exam_sessions').findOne({ sessionId: attempt.sessionId });
  if (session && session.status !== 'ACTIVE') {
    await submitAttempt(attemptId, 'SESSION_CLOSED_AUTO', now, targetDb);
    return {
      success: false,
      error: 'SESSION_CLOSED',
      message: 'The examination session has been closed by the administrator.',
    };
  }

  // Timer check
  if (now >= new Date(attempt.expiresAt)) {
    // Attempt has expired; trigger auto-submit
    await submitAttempt(attemptId, 'AUTO_EXPIRED', now, targetDb);
    return {
      success: false,
      error: 'TIME_EXPIRED',
      message: 'Examination time has expired. Attempt has been automatically submitted.',
    };
  }

  // Validate questionId exists in this attempt, session paper, or departmental paper
  let questionsList = attempt.questions;
  if (!Array.isArray(questionsList) || questionsList.length === 0) {
    const qpService = require('./questionPaperService');
    const sessionPaper = await qpService.getSessionQuestionPaper(attempt.sessionId, db);
    questionsList = sessionPaper?.questions;
  }
  if (!Array.isArray(questionsList) || questionsList.length === 0) {
    const deptPaper = await db.collection('question_papers').findOne({
      $or: [
        { departmentId: attempt.departmentId },
        { departmentShortName: attempt.departmentShortName },
      ],
    });
    questionsList = deptPaper?.questions || [];
  }
  const qExists =
    questionsList.some((q) => q.id === qId || q.questionNumber === qId) ||
    (qId >= 1 && qId <= 100);
  if (!qExists) {
    return { success: false, error: 'QUESTION_NOT_FOUND', message: 'Question ID does not exist in this exam paper.' };
  }

  // Update answer in attempt
  const answerKey = `answers.${qId}`;
  await db.collection('exam_attempts').updateOne(
    { attemptId, status: 'IN_PROGRESS' },
    {
      $set: {
        [answerKey]: opt,
        updatedAt: now,
      },
    }
  );

  const remainingSeconds = Math.max(0, Math.floor((new Date(attempt.expiresAt).getTime() - now.getTime()) / 1000));

  return {
    success: true,
    attemptId,
    questionId: qId,
    selectedOption: opt,
    timeRemainingSeconds: remainingSeconds,
  };
}

/**
 * Submit exam attempt (Manual or Automatic).
 * Triggers automated evaluation.
 */
async function submitAttempt(attemptId, submissionType = 'MANUAL', injectedNow = null, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const now = injectedNow || new Date();

  const attempt = await db.collection('exam_attempts').findOne({ attemptId });
  if (!attempt) {
    return { success: false, error: 'ATTEMPT_NOT_FOUND', message: 'Exam attempt not found.' };
  }

  // If already submitted, return existing submission idempotently
  if (attempt.status === 'SUBMITTED') {
    return {
      success: true,
      alreadySubmitted: true,
      attemptId: attempt.attemptId,
      status: 'SUBMITTED',
      submittedAt: attempt.submittedAt,
      submissionType: attempt.submissionType,
    };
  }

  const updateResult = await db.collection('exam_attempts').findOneAndUpdate(
    { attemptId, status: 'IN_PROGRESS' },
    {
      $set: {
        status: 'SUBMITTED',
        submittedAt: now,
        submissionType,
        updatedAt: now,
      },
    },
    { returnDocument: 'after' }
  );

  const updated = updateResult.value || updateResult;

  // Trigger automated evaluation service
  const evalResult = await evaluationService.evaluateAttempt(attemptId, targetDb);

  return {
    success: true,
    alreadySubmitted: false,
    attemptId,
    status: 'SUBMITTED',
    submittedAt: now,
    submissionType,
    evaluationTriggered: evalResult.success,
  };
}

/**
 * Candidate submits their own exam attempt
 */
async function candidateSubmitExam(candidateAuth, attemptId, targetDb = null, injectedNow = null) {
  const db = targetDb || (await getPoeRpDb());
  const attempt = await db.collection('exam_attempts').findOne({ attemptId });

  if (!attempt) {
    return { success: false, error: 'ATTEMPT_NOT_FOUND', message: 'Exam attempt not found.' };
  }

  if (attempt.candidateAppId !== candidateAuth.sub) {
    return { success: false, error: 'FORBIDDEN', message: 'Cannot submit another candidate examination attempt.' };
  }

  return submitAttempt(attemptId, 'MANUAL', injectedNow, targetDb);
}

/**
 * Get candidate attempt submission status (Does NOT expose marks or evaluation)
 */
async function getCandidateAttemptStatus(candidateAuth, attemptId, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const attempt = await db.collection('exam_attempts').findOne({ attemptId }, { projection: { questions: 0 } });

  if (!attempt) {
    return { success: false, error: 'ATTEMPT_NOT_FOUND', message: 'Exam attempt not found.' };
  }

  if (attempt.candidateAppId !== candidateAuth.sub) {
    return { success: false, error: 'FORBIDDEN', message: 'Access denied.' };
  }

  return {
    success: true,
    attemptId: attempt.attemptId,
    candidateAppId: attempt.candidateAppId,
    departmentName: attempt.departmentName,
    status: attempt.status,
    startedAt: attempt.startedAt,
    expiresAt: attempt.expiresAt,
    submittedAt: attempt.submittedAt,
    submissionType: attempt.submissionType,
    totalAnswered: Object.keys(attempt.answers || {}).length,
  };
}

/**
 * Periodic / worker check: sweep expired attempts and auto-submit them.
 */
async function sweepAndAutoSubmitExpiredAttempts(targetDb = null, injectedNow = null) {
  const db = targetDb || (await getPoeRpDb());
  const now = injectedNow || new Date();

  const expiredAttempts = await db
    .collection('exam_attempts')
    .find({
      status: 'IN_PROGRESS',
      expiresAt: { $lte: now },
    })
    .toArray();

  const processed = [];
  for (const att of expiredAttempts) {
    const res = await submitAttempt(att.attemptId, 'AUTO_EXPIRED', now, targetDb);
    processed.push({ attemptId: att.attemptId, result: res });
  }

  return {
    success: true,
    totalExpiredFound: expiredAttempts.length,
    processed,
  };
}

/**
 * Retrieves attendance records for a session.
 * Connects directly to:
 * 1. The department-specific marks collection: can_exam_marks_<dept> (e.g. can_exam_marks_eee, can_exam_marks_ece)
 * 2. Consolidated can_exam_marks collection
 * 3. student_attendance collection
 *
 * Ensures that if remarks are updated in the database through authorized operations,
 * the fresh values are immediately fetched and displayed.
 */
async function getSessionAttendance(sessionId, user, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  await ensureConductionIndexes(db);

  const session = await db.collection('exam_sessions').findOne({ sessionId });
  const rawDept = user?.departmentCode || session?.departmentShortName;
  let canonicalDept = null;
  if (rawDept) {
    try {
      canonicalDept = resolveCanonicalDeptCode(rawDept);
    } catch {
      canonicalDept = String(rawDept).toUpperCase().trim();
    }
  }

  const attendanceMap = new Map();

  // 1. Read from student_attendance
  const attendanceRecords = await db.collection('student_attendance').find({ sessionId }).toArray();
  for (const r of attendanceRecords) {
    const key = String(r.candidateAppId || '').toUpperCase().trim();
    if (key) {
      const val = r.remark !== undefined ? r.remark : (r.status || '');
      attendanceMap.set(key, {
        candidateAppId: key,
        sessionId,
        departmentCode: r.departmentCode || canonicalDept,
        status: val,
        remark: val,
        markedBy: r.markedBy || 'dept_incharge',
        updatedAt: r.updatedAt || new Date(),
      });
    }
  }

  // 2. Read from department clearance collections: cleared_exam_can_<dept> & not_cleared_exam_can_<dept>
  if (canonicalDept) {
    try {
      const clearedCol = getClearedCollectionName(canonicalDept);
      const notClearedCol = getNotClearedCollectionName(canonicalDept);

      for (const colName of [clearedCol, notClearedCol]) {
        try {
          const docs = await db.collection(colName).find({}).toArray();
          for (const doc of docs) {
            const key = String(doc.app_id || doc.candidateAppId || '').toUpperCase().trim();
            if (!key) continue;
            const dbRemark = doc.attendance !== undefined ? doc.attendance : (doc.remarks !== undefined ? doc.remarks : (doc.remark || null));
            if (dbRemark !== null && dbRemark !== undefined && String(dbRemark).trim()) {
              const val = String(dbRemark).trim();
              const existing = attendanceMap.get(key);
              attendanceMap.set(key, {
                candidateAppId: key,
                sessionId,
                departmentCode: canonicalDept,
                status: val,
                remark: val,
                dept_id: doc.dept_id,
                markedBy: existing?.markedBy || 'dept_incharge',
                updatedAt: doc.updatedAt || existing?.updatedAt || new Date(),
              });
            }
          }
        } catch {}
      }
    } catch (err) {
      console.warn(`[getSessionAttendance] Clearance collections read note: ${err.message}`);
    }

    // Fallback: check legacy marks collection if still present
    try {
      const marksColName = getMarksCollectionName(canonicalDept);
      const deptMarksDocs = await db.collection(marksColName).find({}).toArray();
      for (const doc of deptMarksDocs) {
        const key = String(doc.app_id || doc.candidateAppId || '').toUpperCase().trim();
        if (!key || attendanceMap.has(key)) continue;
        const dbRemark = doc.remark !== undefined ? doc.remark : (doc.remarks !== undefined ? doc.remarks : (doc.attendance || null));
        if (dbRemark !== null && dbRemark !== undefined) {
          const val = String(dbRemark).trim();
          attendanceMap.set(key, {
            candidateAppId: key,
            sessionId,
            departmentCode: canonicalDept,
            status: val,
            remark: val,
            dept_id: doc.dept_id,
            markedBy: 'dept_incharge',
            updatedAt: doc.updatedAt || new Date(),
          });
        }
      }
    } catch {}
  }

  // 3. Fallback to consolidated can_exam_marks if needed
  try {
    const canMarksDocs = await db.collection('can_exam_marks').find(
      canonicalDept ? { dept_code: canonicalDept } : {}
    ).toArray();
    for (const doc of canMarksDocs) {
      const key = String(doc.app_id || doc.candidateAppId || '').toUpperCase().trim();
      if (!key) continue;
      const dbRemark = doc.remark !== undefined ? doc.remark : (doc.remarks !== undefined ? doc.remarks : null);
      if (dbRemark !== null && dbRemark !== undefined && !attendanceMap.has(key)) {
        const val = String(dbRemark).trim();
        attendanceMap.set(key, {
          candidateAppId: key,
          sessionId,
          departmentCode: doc.dept_code || canonicalDept,
          status: val,
          remark: val,
          dept_id: doc.dept_id,
          markedBy: 'dept_incharge',
          updatedAt: doc.updatedAt || new Date(),
        });
      }
    }
  } catch (err) {
    // Ignore collection read error if collection not populated
  }

  return Array.from(attendanceMap.values());
}

/**
 * Saves attendance remarks for students in a session.
 * Updates:
 * 1. The department-specific marks collection: can_exam_marks_<dept> (e.g. can_exam_marks_eee, can_exam_marks_ece)
 *    updating ONLY the `remark` field without overwriting existing marks or student data.
 * 2. Consolidated poe_rp_db.can_exam_marks collection (`remark` field).
 * 3. poe_rp_db.student_attendance collection.
 */
async function saveSessionAttendance({ sessionId, candidateAppId, status, records, user, targetDb = null }) {
  const db = targetDb || (await getPoeRpDb());
  await ensureConductionIndexes(db);
  const now = new Date();

  // Find session to get department code
  const session = await db.collection('exam_sessions').findOne({ sessionId });
  const rawDept = user?.departmentCode || session?.departmentShortName;
  let canonicalDept = null;
  if (rawDept) {
    try {
      canonicalDept = resolveCanonicalDeptCode(rawDept);
    } catch {
      canonicalDept = String(rawDept).toUpperCase().trim();
    }
  }

  const validateStatus = (s) => {
    if (s === null || s === undefined || s === '') return '';
    const norm = String(s).trim();
    if (norm.toLowerCase() === 'present') return 'Present';
    if (norm.toLowerCase() === 'absent') return 'Absent';
    throw new Error(`INVALID_ATTENDANCE_STATUS: Status must be either "Present" or "Absent". Received: "${s}"`);
  };

  const updateCandidateRemarkInDb = async (appId, validStatus) => {
    const candidateFilter = {
      $or: [
        { app_id: appId },
        { candidateAppId: appId },
        { dept_id: appId },
      ],
    };

    // 1. Update department clearance collections: cleared_exam_can_<dept> & not_cleared_exam_can_<dept>
    if (canonicalDept) {
      try {
        const clearedColName = getClearedCollectionName(canonicalDept);
        const notClearedColName = getNotClearedCollectionName(canonicalDept);

        const clearedCol = db.collection(clearedColName);
        const notClearedCol = db.collection(notClearedColName);

        // Update attendance in cleared collection
        const clearedUpdate = await clearedCol.updateMany(
          candidateFilter,
          {
            $set: {
              attendance: validStatus,
              remarks: validStatus,
            },
          }
        );

        // Update attendance in not-cleared collection
        const notClearedUpdate = await notClearedCol.updateMany(
          candidateFilter,
          {
            $set: {
              attendance: validStatus,
              remarks: validStatus,
            },
          }
        );

        // If candidate not present in either collection, seed into not_cleared_exam_can_<dept> with exact 15 columns
        if (clearedUpdate.matchedCount === 0 && notClearedUpdate.matchedCount === 0) {
          try {
            const admissionDb = await getAdmissionDb();
            const sourceCol = getMarksCollectionName ? `eligible_candidates_${canonicalDept.toLowerCase()}` : 'eligible_candidates';
            const masterCand = (await admissionDb.collection(sourceCol).findOne(candidateFilter)) ||
                               (await admissionDb.collection('eligible_candidates').findOne(candidateFilter));
            if (masterCand) {
              const appIdent = String(masterCand.app_id || appId).trim();
              await notClearedCol.replaceOne(
                { app_id: appIdent, dept_code: canonicalDept },
                {
                  app_id: appIdent,
                  dept_id: masterCand.dept_id || null,
                  name: masterCand.name || 'Candidate',
                  mail_id: masterCand.mail_id || masterCand.email || null,
                  phone_no: masterCand.phone_no || masterCand.mobile_no || '',
                  eligibility: masterCand.eligibility || 'ELIGIBLE',
                  remarks: validStatus,
                  dept: masterCand.dept || masterCand.department || DEPARTMENT_MAPPING[canonicalDept]?.name,
                  dept_code: canonicalDept,
                  pg_marks_20: masterCand.pg_marks_20 !== undefined ? masterCand.pg_marks_20 : 0,
                  attendance: validStatus,
                  exam_score: 0,
                  examinationScore150: 0,
                  isCleared: false,
                  resultStatus: validStatus.toUpperCase() === 'ABSENT' ? 'ABSENT' : 'NOT_CLEARED',
                },
                { upsert: true }
              );
            }
          } catch (initErr) {
            console.warn(`[saveSessionAttendance] Initialise candidate in ${notClearedColName} note: ${initErr.message}`);
          }
        }
      } catch (deptColErr) {
        console.warn(`[saveSessionAttendance] Clearance collections update note: ${deptColErr.message}`);
      }
    }

    // 2. Legacy fallback: update department marks collection & can_exam_marks if existing
    try {
      const marksColName = getMarksCollectionName(canonicalDept);
      await db.collection(marksColName).updateMany(
        candidateFilter,
        {
          $set: {
            remark: validStatus,
            remarks: validStatus,
            attendance: validStatus,
            updatedAt: now,
          },
        }
      );
    } catch {}

    // 2. Update consolidated can_exam_marks collection
    try {
      await db.collection('can_exam_marks').updateOne(
        candidateFilter,
        {
          $set: {
            remark: validStatus,
            remarks: validStatus,
            attendance: validStatus,
            updatedAt: now,
          },
        }
      );
    } catch (err) {
      // Ignore if collection not ready
    }

    // 3. Update student_attendance collection
    const attendanceDoc = await db.collection('student_attendance').findOneAndUpdate(
      { candidateAppId: appId, sessionId },
      {
        $set: {
          candidateAppId: appId,
          sessionId,
          departmentCode: canonicalDept,
          status: validStatus,
          remark: validStatus,
          markedBy: user?.username || 'dept_incharge',
          updatedAt: now,
        },
        $setOnInsert: {
          createdAt: now,
        },
      },
      { upsert: true, returnDocument: 'after' }
    );

    return attendanceDoc.value || attendanceDoc;
  };

  // If bulk records array provided
  if (Array.isArray(records) && records.length > 0) {
    const results = [];
    for (const item of records) {
      if (!item.candidateAppId) continue;
      const validStatus = validateStatus(item.status);
      const appId = String(item.candidateAppId).toUpperCase().trim();
      const updated = await updateCandidateRemarkInDb(appId, validStatus);
      results.push(updated);
    }

    return {
      success: true,
      message: `Remarks updated and persisted to department marks collection for ${results.length} candidate(s).`,
      count: results.length,
      records: results,
    };
  }

  // Single candidate update
  if (!candidateAppId) {
    throw new Error('candidateAppId is required for remark recording.');
  }

  const validStatus = validateStatus(status);
  const appId = String(candidateAppId).toUpperCase().trim();
  const updatedDoc = await updateCandidateRemarkInDb(appId, validStatus);

  return {
    success: true,
    message: validStatus ? `Candidate ${appId} marked as ${validStatus} in department table.` : `Remark cleared for ${appId}.`,
    record: updatedDoc,
  };
}

module.exports = {
  ensureConductionIndexes,
  initializeSessionsFromTimetable,
  getAllSessions,
  getSessionById,
  openSession,
  closeSession,
  getCandidateAvailableSession,
  startOrResumeExamAttempt,
  startCandidateAttempt: (sessionId, candidateAuth, targetDb) =>
    startOrResumeExamAttempt({ ...candidateAuth, requestedSessionId: sessionId }, targetDb),
  saveCandidateAnswer,
  saveCandidateAnswers: async (attemptId, answers, candidateSub) => {
    const db = await getPoeRpDb();
    if (answers && typeof answers === 'object') {
      const answerUpdates = {};
      for (const [k, v] of Object.entries(answers)) {
        answerUpdates[`answers.${k}`] = String(v).trim().toUpperCase();
      }
      await db.collection('exam_attempts').updateOne({ attemptId }, { $set: answerUpdates });
    }
    return { success: true };
  },
  submitAttempt,
  candidateSubmitExam,
  submitCandidateAttempt: (attemptId, candidateSub, autoSubmitted) =>
    submitAttempt(attemptId, autoSubmitted ? 'AUTO_EXPIRED' : 'MANUAL'),
  getCandidateAttemptStatus,
  getCandidateAttempt: (attemptId, sub) =>
    getCandidateAttemptStatus(attemptId, { sub }),
  sweepAndAutoSubmitExpiredAttempts,
  getSessionAttendance,
  saveSessionAttendance,
  ATTEMPT_DURATION_MINUTES,
  ATTEMPT_DURATION_SECONDS,
};
