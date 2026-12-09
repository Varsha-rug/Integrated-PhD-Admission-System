'use strict';

/**
 * controllers/conductionController.js
 * ─────────────────────────────────────────────────────────────────────────────
 * HTTP Controllers for Administrative Session Management & Candidate Examination APIs
 */

const conductionService = require('../services/conductionService');
const evaluationService = require('../services/evaluationService');
const distributionService = require('../services/distributionService');
const { getPoeRpDb } = require('../config/db');

// ═══════════════════════════════════════════════════════════════════════════════
// ADMINISTRATIVE & OPERATIONAL SESSION ENDPOINTS (/api/conduction/sessions)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * POST /api/conduction/sessions/initialize
 */
async function initializeSessions(req, res) {
  try {
    const adminUser = req.auth?.sub || 'admin';
    const result = await conductionService.initializeSessionsFromTimetable(adminUser);
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[conductionController.initializeSessions] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Session initialization failed.' });
  }
}

/**
 * GET /api/conduction/sessions
 * Returns sessions filtered by caller's role and assigned departments.
 */
async function getAllSessions(req, res) {
  try {
    let sessions = await conductionService.getAllSessions();
    const user = req.auth;

    // Filter by role assignment
    if (user && user.role === 'dept_exam_incharge' && user.departmentCode) {
      sessions = sessions.filter(
        (s) => (s.departmentShortName || '').toUpperCase() === user.departmentCode.toUpperCase()
      );
    } else if (user && user.role === 'associate_dean' && Array.isArray(user.assignedDepartments)) {
      sessions = sessions.filter((s) =>
        user.assignedDepartments.includes((s.departmentShortName || '').toUpperCase())
      );
    }

    return res.status(200).json({ success: true, data: sessions });
  } catch (err) {
    console.error(`[conductionController.getAllSessions] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to retrieve sessions.' });
  }
}

/**
 * GET /api/conduction/sessions/:sessionId
 */
async function getSessionById(req, res) {
  try {
    const session = await conductionService.getSessionById(req.params.sessionId);
    if (!session) {
      return res.status(404).json({ success: false, error: 'Session not found.' });
    }

    // Role-based department check
    const user = req.auth;
    if (user && user.role === 'dept_exam_incharge' && user.departmentCode) {
      if ((session.departmentShortName || '').toUpperCase() !== user.departmentCode.toUpperCase()) {
        return res.status(403).json({
          success: false,
          error: `FORBIDDEN: Department in-charge cannot access session for department "${session.departmentShortName}".`,
        });
      }
    } else if (user && user.role === 'associate_dean' && Array.isArray(user.assignedDepartments)) {
      if (!user.assignedDepartments.includes((session.departmentShortName || '').toUpperCase())) {
        return res.status(403).json({
          success: false,
          error: `FORBIDDEN: Associate Dean cannot access session for unassigned department "${session.departmentShortName}".`,
        });
      }
    }

    return res.status(200).json({ success: true, data: session });
  } catch (err) {
    console.error(`[conductionController.getSessionById] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to retrieve session.' });
  }
}

/**
 * POST /api/conduction/sessions/:sessionId/open
 * STRICT OPERATIONAL RULE:
 * Only the authorized Department Examination In-charge can open the examination!
 * Validates server schedule time and rejects early attempts unless authorized override.
 */
async function openSession(req, res) {
  try {
    const isEmergencyOverride = req.body?.isEmergencyOverride === true;
    const overrideReason = req.body?.overrideReason;

    const result = await distributionService.openDepartmentExamination({
      sessionId: req.params.sessionId,
      user: req.auth,
      isEmergencyOverride,
      overrideReason,
    });

    return res.status(200).json(result);
  } catch (err) {
    console.error(`[conductionController.openSession] Error: ${err.message}`);
    const status = err.status || (err.message.includes('FORBIDDEN') ? 403 : 400);
    return res.status(status).json({ success: false, error: err.message });
  }
}

/**
 * POST /api/conduction/sessions/:sessionId/close
 * STRICT OPERATIONAL RULE:
 * Only the authorized Department Examination In-charge can close the examination!
 */
async function closeSession(req, res) {
  try {
    const result = await distributionService.closeDepartmentExamination({
      sessionId: req.params.sessionId,
      user: req.auth,
    });

    return res.status(200).json(result);
  } catch (err) {
    console.error(`[conductionController.closeSession] Error: ${err.message}`);
    const status = err.status || (err.message.includes('FORBIDDEN') ? 403 : 400);
    return res.status(status).json({ success: false, error: err.message });
  }
}

/**
 * GET /api/conduction/sessions/:sessionId/attendance
 * Retrieves attendance records for the given examination session
 */
async function getSessionAttendance(req, res) {
  try {
    const records = await conductionService.getSessionAttendance(req.params.sessionId, req.auth);
    return res.status(200).json({ success: true, data: records });
  } catch (err) {
    console.error(`[conductionController.getSessionAttendance] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * POST /api/conduction/sessions/:sessionId/attendance
 * Saves attendance remarks (Present / Absent / blank) for students
 */
async function saveSessionAttendance(req, res) {
  try {
    const { sessionId } = req.params;
    const { candidateAppId, status, records } = req.body || {};

    const result = await conductionService.saveSessionAttendance({
      sessionId,
      candidateAppId,
      status,
      records,
      user: req.auth,
    });

    return res.status(200).json(result);
  } catch (err) {
    console.error(`[conductionController.saveSessionAttendance] Error: ${err.message}`);
    const statusCode = err.message.includes('INVALID_ATTENDANCE_STATUS') ? 400 : 500;
    return res.status(statusCode).json({ success: false, error: err.message });
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// CANDIDATE EXAMINATION ENDPOINTS (/api/student/exam)
// Protected by requireCandidate
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * GET /api/student/exam/available-session
 */
async function getCandidateSession(req, res) {
  try {
    const result = await conductionService.getCandidateAvailableSession(req.auth);
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[conductionController.getCandidateSession] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to retrieve candidate session.' });
  }
}

/**
 * POST /api/student/exam/start-attempt
 */
async function startAttempt(req, res) {
  try {
    let { sessionId } = req.body || {};
    if (!sessionId) {
      // Auto-resolve active or available session for this candidate
      const avail = await conductionService.getCandidateAvailableSession(req.auth);
      if (avail && avail.success && avail.session && avail.session.sessionId) {
        sessionId = avail.session.sessionId;
      }
    }
    const candidateAuth = {
      ...(req.auth || {}),
      ...(sessionId ? { requestedSessionId: sessionId } : {}),
    };
    const result = await conductionService.startOrResumeExamAttempt(candidateAuth);
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[conductionController.startAttempt] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to start examination attempt.' });
  }
}

/**
 * GET /api/student/exam/attempt/:attemptId
 */
async function getAttempt(req, res) {
  try {
    let attemptId = req.params?.attemptId;
    if (!attemptId || attemptId === 'LOCAL-ATTEMPT' || attemptId === 'current') {
      const db = await getPoeRpDb();
      const existing = await db.collection('exam_attempts').findOne(
        { candidateAppId: req.auth.sub },
        { sort: { startedAt: -1 } }
      );
      if (existing) {
        attemptId = existing.attemptId;
      }
    }
    const result = await conductionService.getCandidateAttemptStatus(attemptId, req.auth);
    if (!result.success) {
      const status = result.error === 'ATTEMPT_NOT_FOUND' ? 404 : 403;
      return res.status(status).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[conductionController.getAttempt] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to retrieve examination attempt.' });
  }
}

/**
 * POST / PUT /api/student/exam/attempts/:attemptId/answers
 */
async function saveAnswers(req, res) {
  try {
    let attemptId = req.params?.attemptId || req.body?.attemptId;
    const { questionId, selectedOption, answers } = req.body || {};

    if (!attemptId || attemptId === 'LOCAL-ATTEMPT' || attemptId === 'current') {
      const db = await getPoeRpDb();
      const existing = await db.collection('exam_attempts').findOne(
        { candidateAppId: req.auth.sub, status: 'IN_PROGRESS' },
        { sort: { startedAt: -1 } }
      );
      if (existing) {
        attemptId = existing.attemptId;
      }
    }

    if (!attemptId) {
      return res.status(400).json({ success: false, error: 'attemptId is required or no active attempt found.' });
    }

    // Support single answer save: { questionId, selectedOption }
    if (questionId !== undefined && selectedOption !== undefined) {
      const result = await conductionService.saveCandidateAnswer(
        req.auth,
        attemptId,
        questionId,
        selectedOption
      );
      if (!result.success) {
        return res.status(400).json(result);
      }
      return res.status(200).json(result);
    }

    // Support map of answers: { answers: { [qId]: selectedOption } }
    if (answers && typeof answers === 'object') {
      let lastResult = { success: true };
      for (const [qId, opt] of Object.entries(answers)) {
        lastResult = await conductionService.saveCandidateAnswer(
          req.auth,
          attemptId,
          qId,
          opt
        );
      }
      return res.status(200).json(lastResult);
    }

    return res.status(400).json({
      success: false,
      error: 'Either { questionId, selectedOption } or { answers } object is required in request body.',
    });
  } catch (err) {
    console.error(`[conductionController.saveAnswers] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to save answers.' });
  }
}

/**
 * POST /api/student/exam/attempts/:attemptId/submit
 */
async function submitAttempt(req, res) {
  try {
    let attemptId = req.params?.attemptId || req.body?.attemptId;
    const { answers, autoSubmitted } = req.body || {};
    const submissionType = autoSubmitted ? 'AUTO_EXPIRED' : 'MANUAL';

    const db = await getPoeRpDb();

    // If attemptId is 'current', 'LOCAL-ATTEMPT' or missing, resolve from candidateAppId
    if (!attemptId || attemptId === 'current' || attemptId === 'LOCAL-ATTEMPT') {
      const candidateAppId = req.auth?.sub;
      const latestAttempt = await db.collection('exam_attempts').findOne(
        { candidateAppId, status: { $in: ['IN_PROGRESS', 'SUBMITTED'] } },
        { sort: { startedAt: -1 } }
      );
      if (latestAttempt) {
        attemptId = latestAttempt.attemptId;
      }
    }

    if (!attemptId) {
      return res.status(400).json({ success: false, error: 'attemptId is required or no active attempt found.' });
    }

    // If answers were passed in submit body, persist them immediately
    if (answers && typeof answers === 'object' && Object.keys(answers).length > 0) {
      const answerUpdates = {};
      for (const [k, v] of Object.entries(answers)) {
        answerUpdates[`answers.${k}`] = String(v).trim().toUpperCase();
      }
      await db.collection('exam_attempts').updateOne(
        { attemptId },
        { $set: answerUpdates }
      );
    }

    const result = await conductionService.submitAttempt(
      attemptId,
      submissionType
    );
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[conductionController.submitAttempt] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to submit examination attempt.' });
  }
}

module.exports = {
  initializeSessions,
  getAllSessions,
  getSessionById,
  openSession,
  closeSession,
  getSessionAttendance,
  saveSessionAttendance,
  getCandidateSession,
  startAttempt,
  getAttempt,
  saveAnswers,
  submitAttempt,
};
