'use strict';

/**
 * controllers/examinationWorkflowController.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Controller for Post-Examination Approval and Forwarding Workflow:
 * Candidate Submissions -> Research Director -> Dean -> HOD -> Department In-charge.
 */

const examWorkflowService = require('../services/examinationWorkflowService');

/**
 * GET /api/conduction/examination-workflow
 * Retrieves the forwarding workflow items filtered by caller role and department scope.
 */
async function getWorkflowSummary(req, res) {
  try {
    const result = await examWorkflowService.getExaminationWorkflow(req.auth);
    return res.status(200).json(result);
  } catch (err) {
    const status = err.status || 500;
    return res.status(status).json({
      success: false,
      error: err.message || 'Failed to retrieve examination workflow summary.',
    });
  }
}

/**
 * GET /api/conduction/examination-workflow/:deptCode
 * Retrieves candidate examination details for a specific department.
 */
async function getDepartmentExamDetails(req, res) {
  try {
    const { deptCode } = req.params;
    const result = await examWorkflowService.getDepartmentExamDetails(deptCode, req.auth);
    return res.status(200).json(result);
  } catch (err) {
    const status = err.status || 500;
    return res.status(status).json({
      success: false,
      error: err.message || 'Failed to retrieve department examination details.',
    });
  }
}

/**
 * POST /api/conduction/examination-workflow/forward-to-dean
 * Step 1: Research Director forwards examination details to the Dean.
 */
async function forwardToDean(req, res) {
  try {
    const { departmentCodes } = req.body || {};
    const result = await examWorkflowService.forwardToDean(departmentCodes, req.auth);
    return res.status(200).json(result);
  } catch (err) {
    const status = err.status || (err.message && err.message.includes('Only the Research Director') ? 403 : 500);
    return res.status(status).json({
      success: false,
      error: err.message || 'Failed to forward examination details to Dean.',
    });
  }
}

/**
 * POST /api/conduction/examination-workflow/forward-to-hod
 * Step 2: Associate Dean forwards examination details to the HOD.
 */
async function forwardToHod(req, res) {
  try {
    const { departmentCode } = req.body || {};
    const result = await examWorkflowService.forwardToHod(departmentCode, req.auth);
    return res.status(200).json(result);
  } catch (err) {
    const status = err.status || (err.message && err.message.includes('Associate Dean') ? 403 : 500);
    return res.status(status).json({
      success: false,
      error: err.message || 'Failed to forward examination details to HOD.',
    });
  }
}

/**
 * POST /api/conduction/examination-workflow/forward-to-incharge
 * Step 3: HOD forwards examination details to the Department In-charge.
 */
async function forwardToDeptIncharge(req, res) {
  try {
    const { departmentCode } = req.body || {};
    const result = await examWorkflowService.forwardToDeptIncharge(departmentCode, req.auth);
    return res.status(200).json(result);
  } catch (err) {
    const status = err.status || (err.message && err.message.includes('Head of Department') ? 403 : 500);
    return res.status(status).json({
      success: false,
      error: err.message || 'Failed to forward examination details to Department In-charge.',
    });
  }
}

module.exports = {
  getWorkflowSummary,
  getDepartmentExamDetails,
  forwardToDean,
  forwardToHod,
  forwardToDeptIncharge,
};
