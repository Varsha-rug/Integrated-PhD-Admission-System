'use strict';

/**
 * controllers/questionPaperController.js
 * ─────────────────────────────────────────────────────────────────────────────
 * HTTP Controller for Question Paper Management and Secure Distribution Workflow.
 */

const questionPaperService = require('../services/questionPaperService');
const distributionService = require('../services/distributionService');
const { DEPARTMENT_MAPPING } = require('../services/departmentDataService');
const { getPoeRpDb } = require('../config/db');

async function getAllPapersSummary(req, res) {
  try {
    const summary = await questionPaperService.getAllPapersSummary();
    return res.status(200).json({ success: true, data: summary });
  } catch (err) {
    console.error(`[questionPaperController.getAllPapersSummary] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to retrieve papers summary.' });
  }
}

async function getDepartmentPaper(req, res) {
  try {
    const paper = await questionPaperService.getDepartmentPaper(req.params.deptId);
    if (!paper) {
      return res.status(404).json({ success: false, error: 'Department not found.' });
    }
    return res.status(200).json({ success: true, data: paper });
  } catch (err) {
    console.error(`[questionPaperController.getDepartmentPaper] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to retrieve paper.' });
  }
}

async function addQuestion(req, res) {
  try {
    const result = await questionPaperService.addQuestion(req.params.deptId, req.body);
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.status(201).json(result);
  } catch (err) {
    console.error(`[questionPaperController.addQuestion] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to add question.' });
  }
}

async function updateQuestion(req, res) {
  try {
    const result = await questionPaperService.updateQuestion(
      req.params.deptId,
      req.params.questionId,
      req.body
    );
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[questionPaperController.updateQuestion] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to update question.' });
  }
}

async function validateAndSeal(req, res) {
  try {
    const result = await questionPaperService.validateAndSealPaper(req.params.deptId);
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[questionPaperController.validateAndSeal] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Validation failed.' });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// WORKFLOW DISTRIBUTION ENDPOINTS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * POST /api/question-papers/:deptId/finalize
 * Finalize paper (Entrance Exam In-charge)
 */
async function finalizePaper(req, res) {
  try {
    const result = await distributionService.finalizeQuestionPaper(req.params.deptId, req.auth);
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[questionPaperController.finalizePaper] Error: ${err.message}`);
    const status = err.status || 400;
    return res.status(status).json({ success: false, error: err.message });
  }
}

/**
 * POST /api/question-papers/transfer-to-director
 * Transfer finalized papers to Research Director (Entrance Exam In-charge)
 */
async function transferPapersToDirector(req, res) {
  try {
    const deptId = req.body?.deptId || 'ALL';
    const result = await distributionService.transferPapersToResearchDirector(deptId, req.auth, req.body || {});
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[questionPaperController.transferPapersToDirector] Error: ${err.message}`);
    const status = err.status || 400;
    return res.status(status).json({ success: false, error: err.message });
  }
}

/**
 * POST /api/question-papers/release-to-deans
 * Release papers to 5 Associate Deans 15m before session (Research Director)
 */
async function releasePapersToDeans(req, res) {
  try {
    const { sessionId, isEmergencyOverride, overrideReason } = req.body || {};
    if (!sessionId) {
      return res.status(400).json({ success: false, error: 'sessionId is required.' });
    }
    const result = await distributionService.releasePapersToAssociateDeans({
      sessionId,
      user: req.auth,
      isEmergencyOverride: Boolean(isEmergencyOverride),
      overrideReason,
    });
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[questionPaperController.releasePapersToDeans] Error: ${err.message}`);
    const status = err.status || (err.message.includes('FORBIDDEN') ? 403 : 400);
    return res.status(status).json({ success: false, error: err.message });
  }
}

/**
 * POST /api/question-papers/forward-to-dept
 * Forward paper to department examination in-charge 5m before session (Associate Dean)
 */
async function forwardPaperToDept(req, res) {
  try {
    const { sessionId, isEmergencyOverride, overrideReason } = req.body || {};
    if (!sessionId) {
      return res.status(400).json({ success: false, error: 'sessionId is required.' });
    }
    const result = await distributionService.forwardPaperToDepartment({
      sessionId,
      user: req.auth,
      isEmergencyOverride: Boolean(isEmergencyOverride),
      overrideReason,
    });
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[questionPaperController.forwardPaperToDept] Error: ${err.message}`);
    const status = err.status || (err.message.includes('FORBIDDEN') ? 403 : 400);
    return res.status(status).json({ success: false, error: err.message });
  }
}

/**
 * POST /api/question-papers/unsend-transfer
 * Entrance In-charge unsends / recalls papers transferred to Research Director
 */
async function unsendTransferToDirector(req, res) {
  try {
    const departmentCodes = req.body?.departmentCodes || (req.body?.deptId ? [req.body.deptId] : []);
    const reason = req.body?.reason;
    const result = await distributionService.unsendTransferToResearchDirector({
      departmentCodes,
      user: req.auth,
      reason,
    });
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[questionPaperController.unsendTransferToDirector] Error: ${err.message}`);
    const status = err.status || 400;
    return res.status(status).json({ success: false, error: err.message });
  }
}

/**
 * POST /api/question-papers/unsend-release
 * Research Director unsends / recalls release to Associate Deans
 */
async function unsendReleaseToDeans(req, res) {
  try {
    const { sessionId, reason } = req.body || {};
    if (!sessionId) {
      return res.status(400).json({ success: false, error: 'sessionId is required.' });
    }
    const result = await distributionService.unsendReleaseToAssociateDeans({
      sessionId,
      user: req.auth,
      reason,
    });
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[questionPaperController.unsendReleaseToDeans] Error: ${err.message}`);
    const status = err.status || (err.message.includes('FORBIDDEN') ? 403 : 400);
    return res.status(status).json({ success: false, error: err.message });
  }
}

/**
 * POST /api/question-papers/unsend-forward
 * Associate Dean unsends / recalls forward to Department Examination In-charge
 */
async function unsendForwardToDept(req, res) {
  try {
    const { sessionId, reason } = req.body || {};
    if (!sessionId) {
      return res.status(400).json({ success: false, error: 'sessionId is required.' });
    }
    const result = await distributionService.unsendForwardToDepartment({
      sessionId,
      user: req.auth,
      reason,
    });
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[questionPaperController.unsendForwardToDept] Error: ${err.message}`);
    const status = err.status || (err.message.includes('FORBIDDEN') ? 403 : 400);
    return res.status(status).json({ success: false, error: err.message });
  }
}

/**
 * GET /api/question-papers/safe-view/:deptId
 * Safe paper retrieval respecting release schedule and role permissions
 */
async function getSafePaperView(req, res) {
  try {
    const result = await distributionService.getPaperForRole(
      req.params.deptId,
      req.query.sessionId,
      req.auth
    );
    return res.status(200).json({ success: true, data: result });
  } catch (err) {
    console.error(`[questionPaperController.getSafePaperView] Error: ${err.message}`);
    const status = err.status || (err.message.includes('FORBIDDEN') ? 403 : 400);
    return res.status(status).json({ success: false, error: err.message });
  }
}

/**
 * GET /api/question-papers/workflow/status
 * Returns live workflow distribution state across all departments
 */
async function getWorkflowStatus(req, res) {
  try {
    const db = await getPoeRpDb();
    const papers = await db.collection('question_papers').find({}).toArray();
    const sessions = await db.collection('exam_sessions').find({}).toArray();

    const paperMap = {};
    for (const p of papers) {
      if (p.departmentShortName) {
        paperMap[p.departmentShortName.toUpperCase()] = p;
      }
    }

    const sessionMap = {};
    for (const s of sessions) {
      if (s.departmentShortName) {
        sessionMap[s.departmentShortName.toUpperCase()] = s;
      }
    }

    const statusList = Object.entries(DEPARTMENT_MAPPING).map(([code, meta]) => {
      const p = paperMap[code];
      const s = sessionMap[code];
      return {
        departmentId: meta.deptId,
        departmentCode: code,
        departmentName: meta.name,
        branchGroup: meta.branchGroup,
        workflowState: s?.workflowState || p?.workflowState || (p?.status === 'Ready' ? 'FINALIZED' : 'DRAFT'),
        paperStatus: p?.status || 'Missing',
        paperVersion: p?.version || 1,
        totalQuestions: p?.totalQuestions || 100,
        sessionId: s?.sessionId || null,
        sessionStatus: s?.status || 'SCHEDULED',
        sessionDate: s?.date || null,
        sessionStartTime: s?.startTime || null,
        transferredToDirectorAt: p?.transferredToDirectorAt || null,
        releasedToDeansAt: s?.releasedToDeansAt || p?.releasedToDeansAt || null,
        forwardedToDeptAt: s?.forwardedToDeptAt || p?.forwardedToDeptAt || null,
        openedAt: s?.openedAt || null,
        closedAt: s?.closedAt || null,
      };
    });

    return res.status(200).json({ success: true, data: statusList });
  } catch (err) {
    console.error(`[questionPaperController.getWorkflowStatus] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to retrieve workflow status.' });
  }
}

/**
 * GET /api/question-papers/workflow/audit
 * Returns distribution audit logs
 */
async function getDistributionAudit(req, res) {
  try {
    const logs = await distributionService.getDistributionAuditLogs(req.query);
    return res.status(200).json({ success: true, data: logs });
  } catch (err) {
    console.error(`[questionPaperController.getDistributionAudit] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to retrieve audit logs.' });
  }
}

async function getCandidateQuestions(req, res) {
  try {
    const result = await questionPaperService.getCandidateQuestions(
      req.params.deptId,
      req.auth.sub
    );
    if (!result.success) {
      const status = result.code === 'EXAM_SESSION_GATE_LOCKED' ? 403 : 400;
      return res.status(status).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[questionPaperController.getCandidateQuestions] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to deliver questions.' });
  }
}

async function getBankAnalytics(req, res) {
  try {
    const candidateCount = parseInt(req.query.candidateCount || '10', 10);
    const analytics = await questionPaperService.getQuestionBankAnalytics({ candidateCount });
    return res.status(200).json(analytics);
  } catch (err) {
    console.error(`[questionPaperController.getBankAnalytics] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to retrieve question bank analytics.' });
  }
}

async function getSessionsOverview(req, res) {
  try {
    const sessions = await questionPaperService.getFourSessionsOverview();
    return res.status(200).json({ success: true, data: sessions });
  } catch (err) {
    console.error(`[questionPaperController.getSessionsOverview] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to retrieve sessions overview.' });
  }
}

async function getSessionPaper(req, res) {
  try {
    const { sessionSlotKey } = req.params;
    const paper = await questionPaperService.getSessionSectionAPaper(sessionSlotKey);
    if (!paper) {
      return res.status(404).json({ success: false, error: 'Session question paper not found.' });
    }
    return res.status(200).json({ success: true, data: paper });
  } catch (err) {
    console.error(`[questionPaperController.getSessionPaper] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to retrieve session paper.' });
  }
}

async function generateSessionPaper(req, res) {
  try {
    const { sessionSlotKey } = req.params;
    const paper = await questionPaperService.getOrCreateSessionSectionAPaper(sessionSlotKey);
    return res.status(200).json({ success: true, data: paper });
  } catch (err) {
    console.error(`[questionPaperController.generateSessionPaper] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to generate session paper.' });
  }
}

async function regenerateSessionPaper(req, res) {
  try {
    const { sessionSlotKey } = req.params;
    const result = await questionPaperService.regenerateSessionSectionAPaper(sessionSlotKey);
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[questionPaperController.regenerateSessionPaper] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to regenerate session paper.' });
  }
}

module.exports = {
  getAllPapersSummary,
  getDepartmentPaper,
  addQuestion,
  updateQuestion,
  validateAndSeal,
  finalizePaper,
  transferPapersToDirector,
  releasePapersToDeans,
  forwardPaperToDept,
  unsendTransferToDirector,
  unsendReleaseToDeans,
  unsendForwardToDept,
  getSafePaperView,
  getWorkflowStatus,
  getDistributionAudit,
  getCandidateQuestions,
  getBankAnalytics,
  getSessionsOverview,
  getSessionPaper,
  generateSessionPaper,
  regenerateSessionPaper,
};
