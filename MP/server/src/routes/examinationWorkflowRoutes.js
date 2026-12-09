'use strict';

/**
 * routes/examinationWorkflowRoutes.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Post-Examination Forwarding Workflow Routes (/api/conduction/examination-workflow)
 * Candidate Submissions -> Research Director -> Dean -> HOD -> Department In-charge.
 */

const express = require('express');
const router = express.Router();
const controller = require('../controllers/examinationWorkflowController');
const {
  requireRoles,
  requireOperationalOrAdmin,
  requireResearchDirector,
  requireAssociateDean,
  requireDean,
  requireHOD,
} = require('../middleware/authMiddleware');

// Get forwarding workflow status overview (scoped by caller role)
router.get('/', requireOperationalOrAdmin, controller.getWorkflowSummary);

// Step 1: Research Director forwards completed examination details to the Dean
router.post('/forward-to-dean', requireResearchDirector, controller.forwardToDean);

// Step 2: Dean forwards details to the respective HOD (also supports Associate Dean in faculty branch capacity)
router.post('/forward-to-hod', requireRoles(['dean', 'associate_dean']), controller.forwardToHod);

// Step 3: HOD forwards details to the Department In-charge
router.post('/forward-to-incharge', requireHOD, controller.forwardToDeptIncharge);

// Get department candidate examination details (scoped by role and department)
router.get('/:deptCode', requireOperationalOrAdmin, controller.getDepartmentExamDetails);

module.exports = router;
