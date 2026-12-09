'use strict';

/**
 * routes/questionPaperRoutes.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Routing for Question Paper Management & Secure Distribution Workflow.
 */

const express = require('express');
const router = express.Router();
const controller = require('../controllers/questionPaperController');
const {
  requireAdmin,
  requireCandidate,
  requireEntranceIncharge,
  requireResearchDirector,
  requireAssociateDean,
  requireOperationalOrAdmin,
  validateDepartmentScope,
} = require('../middleware/authMiddleware');

// Summary list (Dashboard summary — questions & keys omitted)
router.get('/', requireOperationalOrAdmin, controller.getAllPapersSummary);

// Workflow state across all departments
router.get('/workflow/status', requireOperationalOrAdmin, controller.getWorkflowStatus);
router.get('/workflow/audit', requireOperationalOrAdmin, controller.getDistributionAudit);

// Workflow actions:
// 1. Finalize paper (Entrance Exam In-charge)
router.post('/:deptId/finalize', requireEntranceIncharge, controller.finalizePaper);

// 2. Transfer papers to Research Director (Entrance Exam In-charge)
router.post('/transfer-to-director', requireEntranceIncharge, controller.transferPapersToDirector);
router.post('/unsend-transfer', requireEntranceIncharge, controller.unsendTransferToDirector);

// 3. Release papers to Associate Deans (Research Director - 15m before)
router.post('/release-to-deans', requireResearchDirector, controller.releasePapersToDeans);
router.post('/unsend-release', requireResearchDirector, controller.unsendReleaseToDeans);

// 4. Forward paper to Department (Associate Dean - 5m before)
router.post('/forward-to-dept', requireAssociateDean, controller.forwardPaperToDept);
router.post('/unsend-forward', requireAssociateDean, controller.unsendForwardToDept);

// 5. Safe role-based paper view (timed access gate; questions redacted if not yet released)
router.get('/safe-view/:deptId', requireOperationalOrAdmin, validateDepartmentScope, controller.getSafePaperView);

// Session-Wise Question Papers (4 weekend sessions)
router.get('/sessions/overview', requireOperationalOrAdmin, controller.getSessionsOverview);
router.get('/sessions/:sessionSlotKey', requireOperationalOrAdmin, controller.getSessionPaper);
router.post('/sessions/:sessionSlotKey/generate', requireEntranceIncharge, controller.generateSessionPaper);
router.post('/sessions/:sessionSlotKey/regenerate', requireEntranceIncharge, controller.regenerateSessionPaper);

// Question bank analytics
router.get('/bank/analytics', requireOperationalOrAdmin, controller.getBankAnalytics);

// Detailed paper view (Entrance In-charge and Tech Admin only)
router.get('/:deptId', requireEntranceIncharge, controller.getDepartmentPaper);

// Question editing operations (Entrance Exam In-charge only; reverts status to Draft)
router.post('/:deptId/questions', requireEntranceIncharge, controller.addQuestion);
router.put('/:deptId/questions/:questionId', requireEntranceIncharge, controller.updateQuestion);

// Validation and sealing (Entrance Exam In-charge only; transitions status to Ready)
router.post('/:deptId/validate', requireEntranceIncharge, controller.validateAndSeal);

// Candidate delivery endpoint
router.get('/:deptId/candidate-delivery', requireCandidate, controller.getCandidateQuestions);

module.exports = router;
