'use strict';

/**
 * controllers/resultController.js
 * ─────────────────────────────────────────────────────────────────────────────
 * HTTP Controllers for Evaluation Verification, Result Processing,
 * Consolidated Review, Global Publication, and PDF Downloads.
 */

const verificationService = require('../services/verificationService');
const resultService = require('../services/resultService');

// ═══════════════════════════════════════════════════════════════════════════════
// ADMINISTRATIVE VERIFICATION & RESULTS ENDPOINTS (/api/results)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * GET /api/results/evaluations/pending
 * Supports query params: status, verified, departmentId
 */
async function getEvaluationsPendingVerification(req, res) {
  try {
    const filter = {};
    if (req.query.verified !== undefined) {
      filter.verified = req.query.verified === 'true';
    } else if (req.query.all !== 'true') {
      // Default behavior if not explicitly requesting all: pending verification
      filter.verified = false;
    }
    if (req.query.departmentId) {
      filter.departmentId = parseInt(req.query.departmentId, 10);
    }
    const list = await verificationService.getEvaluationsForVerification(filter);
    return res.status(200).json({ success: true, count: list.length, data: list });
  } catch (err) {
    console.error(`[resultController.getEvaluationsPendingVerification] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to retrieve evaluations.' });
  }
}

/**
 * GET /api/results/evaluations/:evaluationId
 */
async function getEvaluationDetails(req, res) {
  try {
    const result = await verificationService.getEvaluationDetails(req.params.evaluationId);
    if (!result.success) {
      return res.status(404).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[resultController.getEvaluationDetails] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to retrieve evaluation details.' });
  }
}

/**
 * POST /api/results/evaluations/:evaluationId/verify
 */
async function verifyEvaluation(req, res) {
  try {
    const adminUser = req.auth.sub || 'admin';
    const { remarks, candidateAppId } = req.body || {};
    const evalId = req.params.evaluationId;
    const result = await verificationService.verifyEvaluation(evalId, adminUser, remarks, null, candidateAppId);
    if (!result.success) {
      const status = result.error === 'EVALUATION_NOT_FOUND' ? 404 : 400;
      return res.status(status).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[resultController.verifyEvaluation] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Verification failed.' });
  }
}

/**
 * POST /api/results/evaluations/:evaluationId/correct
 */
async function correctEvaluation(req, res) {
  try {
    const adminUser = req.auth.sub || 'admin';
    const { justification } = req.body || {};
    const result = await verificationService.correctEvaluation(req.params.evaluationId, adminUser, justification);
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[resultController.correctEvaluation] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Correction failed.' });
  }
}

/**
 * POST /api/results/evaluations/:evaluationId/draft
 */
async function saveDraftEvaluation(req, res) {
  try {
    const adminUser = req.auth.sub || 'admin';
    const result = await verificationService.saveDraftEvaluation(req.params.evaluationId, adminUser, req.body || {});
    if (!result.success) {
      const status = result.error === 'EVALUATION_NOT_FOUND' ? 404 : 400;
      return res.status(status).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[resultController.saveDraftEvaluation] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to save draft evaluation.' });
  }
}

/**
 * POST /api/results/evaluations/:evaluationId/finalize
 */
async function finalizeEvaluation(req, res) {
  try {
    const adminUser = req.auth.sub || 'admin';
    const { notes, candidateAppId } = req.body || {};
    const evalId = req.params.evaluationId;
    const result = await verificationService.finalizeEvaluation(evalId, adminUser, notes, null, candidateAppId);
    if (!result.success) {
      const status = result.error === 'EVALUATION_NOT_FOUND' ? 404 : 400;
      return res.status(status).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[resultController.finalizeEvaluation] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Finalize evaluation failed.' });
  }
}

/**
 * POST /api/results/process
 */
async function processResults(req, res) {
  try {
    const role = req.auth?.role;
    if (role !== 'associate_dean') {
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        error: 'Only the Associate Dean has authority to process examination results.',
      });
    }

    const adminUser = req.auth?.sub || 'associate_dean';
    const { candidateAppId } = req.body || {};
    const result = await resultService.processExaminationResults(adminUser, null, candidateAppId);
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[resultController.processResults] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Result processing failed.' });
  }
}

/**
 * POST /api/results/unprocess
 */
async function unprocessResult(req, res) {
  try {
    const role = req.auth?.role;
    if (role !== 'associate_dean') {
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        error: 'Only the Associate Dean has authority to unprocess examination results.',
      });
    }

    const adminUser = req.auth?.sub || 'associate_dean';
    const { candidateAppId } = req.body || {};
    const result = await resultService.unprocessExaminationResult(candidateAppId, adminUser);
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[resultController.unprocessResult] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Unprocess result failed.' });
  }
}

function getAllowedDepartmentsForDean(auth) {
  if (!auth) return [];
  if (Array.isArray(auth.assignedDepartments) && auth.assignedDepartments.length > 0) {
    return auth.assignedDepartments.map((d) => String(d).toUpperCase().trim());
  }
  const u = String(auth.username || auth.sub || '').toLowerCase();
  const r = String(auth.roleName || '').toLowerCase();
  const b = String(auth.branchGroup || '').toLowerCase();
  if (u.includes('civil') || u.includes('dean_ce') || r.includes('civil') || b.includes('civil')) return ['CE', 'CHE'];
  if (u.includes('computer') || u.includes('dean_cse') || u.includes('dean_cs') || r.includes('computer') || b.includes('computer')) return ['CSE', 'IT'];
  if (u.includes('circuit') || u.includes('dean_eee') || u.includes('dean_ece') || r.includes('circuit') || b.includes('circuit')) return ['EEE', 'EIE', 'ECE'];
  if (u.includes('mech') || u.includes('dean_me') || r.includes('mech') || b.includes('mech')) return ['ME'];
  if (u.includes('arts') || u.includes('science') || r.includes('arts') || r.includes('science') || b.includes('arts')) return ['CS', 'PHY', 'CHEM', 'MATH', 'ENG'];
  return [];
}

function resolveAssignedDepartments(req) {
  // Check for specific department requested in body or query
  const specificDept =
    req.body?.departmentCode ||
    req.body?.department ||
    req.body?.dept ||
    req.query?.departmentCode ||
    req.query?.department ||
    req.query?.dept;

  if (specificDept && String(specificDept).toUpperCase().trim() !== 'ALL') {
    return [String(specificDept).toUpperCase().trim()];
  }

  if (req.body?.departments && Array.isArray(req.body.departments) && req.body.departments.length > 0) {
    return req.body.departments.map((d) => String(d).toUpperCase().trim());
  }
  if (req.query?.departments) {
    return String(req.query.departments).split(',').map((d) => d.toUpperCase().trim());
  }

  if (req.auth?.role === 'associate_dean') {
    const allowed = getAllowedDepartmentsForDean(req.auth);
    if (allowed.length > 0) return allowed;
  }
  return null;
}

/**
 * GET /api/results/consolidated-review
 */
async function getConsolidatedReview(req, res) {
  try {
    const options = {};
    const depts = resolveAssignedDepartments(req);
    if (depts && depts.length > 0) {
      options.assignedDepartments = depts;
    }
    const review = await resultService.getConsolidatedReview(null, options);
    return res.status(200).json({ success: true, data: review });
  } catch (err) {
    console.error(`[resultController.getConsolidatedReview] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to retrieve consolidated review.' });
  }
}

/**
 * GET /api/results/readiness
 */
async function checkReadiness(req, res) {
  try {
    const options = {};
    const depts = resolveAssignedDepartments(req);
    if (depts && depts.length > 0) {
      options.assignedDepartments = depts;
    }
    const readiness = await resultService.checkPublicationReadiness(null, options);
    return res.status(200).json(readiness);
  } catch (err) {
    console.error(`[resultController.checkReadiness] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to check publication readiness.' });
  }
}

/**
 * POST /api/results/publish
 */
async function publishFinalResults(req, res) {
  try {
    const role = req.auth?.role;
    if (role !== 'research_director') {
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        error: 'Only the Research Director has permission to publish final examination results. Associate Dean authority is restricted to result processing.',
      });
    }

    const adminUser = req.auth?.sub || 'research_director';
    const { approvalNote, examination } = req.body || {};
    const targetDepartments = resolveAssignedDepartments(req);
    const singleDept = targetDepartments && targetDepartments.length === 1 ? targetDepartments[0] : null;

    const result = await resultService.publishFinalResults(adminUser, approvalNote, null, {
      assignedDepartments: targetDepartments,
      departmentCode: singleDept,
      examination: examination || 'Ph.D. Entrance Examination',
    });
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[resultController.publishFinalResults] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: err.message || 'Publication failed.' });
  }
}

/**
 * GET /api/results/consolidated-pdf
 * Optional query parameter: ?dept=IT or ?department=Information+Technology
 */
async function downloadConsolidatedPdf(req, res) {
  try {
    const dept = req.query.dept || req.query.department || null;
    const pdfBuffer = await resultService.getConsolidatedResultsPdf({ department: dept });
    const filename = dept && dept !== 'ALL'
      ? `PTU_Consolidated_${String(dept).toUpperCase()}_Results_2026.pdf`
      : 'PTU_Consolidated_PhD_Results_2026.pdf';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.send(pdfBuffer);
  } catch (err) {
    console.error(`[resultController.downloadConsolidatedPdf] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: err.message || 'Failed to generate consolidated PDF.' });
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// CANDIDATE RESULT ACCESS (/api/student/results)
// Protected by requireCandidate
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * GET /api/student/results/my-result
 */
async function getCandidateResult(req, res) {
  try {
    const result = await resultService.getCandidatePublishedResult(req.auth);
    if (!result.success) {
      const status = result.error === 'RESULT_NOT_PUBLISHED' ? 403 : 404;
      return res.status(status).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[resultController.getCandidateResult] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to retrieve result.' });
  }
}

/**
 * GET /api/student/results/scorecard-pdf
 */
async function downloadCandidateScorecardPdf(req, res) {
  try {
    const result = await resultService.getCandidateScorecardPdf(req.auth);
    if (!result.success) {
      const status = result.error === 'RESULT_NOT_PUBLISHED' ? 403 : 404;
      return res.status(status).json(result);
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    res.setHeader('Content-Length', result.pdfBuffer.length);
    return res.send(result.pdfBuffer);
  } catch (err) {
    console.error(`[resultController.downloadCandidateScorecardPdf] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to generate scorecard PDF.' });
  }
}

/**
 * POST /api/results/unpublish
 * Revoke result publication with admin authorization and formal reason
 * Protected by requireAdmin
 */
async function unpublishResults(req, res) {
  try {
    const role = req.auth?.role;
    if (role !== 'research_director') {
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        error: 'Only the Research Director has permission to revoke examination results.',
      });
    }

    const adminUser = req.auth?.sub || 'research_director';
    const { candidateAppIds, reason, departmentCode, department } = req.body || {};
    const rawDept = departmentCode || department || req.query.departmentCode || req.query.dept;
    const targetDept = rawDept ? String(rawDept).toUpperCase().trim() : null;

    const result = await resultService.unpublishResults({
      candidateAppIds,
      reason,
      departmentCode: targetDept,
      adminUser,
    });
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[resultController.unpublishResults] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'UNPUBLISH_FAILED', message: err.message });
  }
}

/**
 * GET /api/results/published-candidates
 * Identifies exact published candidate results for safe review and selection
 * Protected by requireAdmin
 */
async function getPublishedCandidates(req, res) {
  try {
    const result = await resultService.getPublishedCandidates();
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[resultController.getPublishedCandidates] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'FETCH_FAILED', message: err.message });
  }
}

/**
 * GET /api/results/can-exam-marks
 * Retrieve candidates with exam_score from poe_rp_db.can_exam_marks (output dataset for next module)
 * Protected by requireAdmin
 */
async function getCanExamMarks(req, res) {
  try {
    const canService = require('../services/canExamMarksService');
    const result = await canService.getCanExamMarks(req.query);
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[resultController.getCanExamMarks] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'FETCH_FAILED', message: err.message });
  }
}

/**
 * GET /api/results/departments
 */
async function getAllDepartmentSummaries(req, res) {
  try {
    const options = {};
    if (req.auth?.role === 'associate_dean' && Array.isArray(req.auth.assignedDepartments) && req.auth.assignedDepartments.length > 0) {
      options.assignedDepartments = req.auth.assignedDepartments;
    } else if (req.query.departments) {
      options.assignedDepartments = String(req.query.departments).split(',').map((d) => d.trim());
    }
    const data = await resultService.getAllDepartmentSummaries(null, options);
    return res.status(200).json(data);
  } catch (err) {
    console.error(`[resultController.getAllDepartmentSummaries] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to retrieve department summaries.' });
  }
}

/**
 * GET /api/results/departments/:departmentCode/cleared
 */
async function getDepartmentClearedResults(req, res) {
  try {
    const { departmentCode } = req.params;
    const data = await resultService.getDepartmentClearedResults(departmentCode);
    return res.status(200).json(data);
  } catch (err) {
    console.error(`[resultController.getDepartmentClearedResults] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to retrieve department cleared results.' });
  }
}

/**
 * GET /api/results/departments/:departmentCode/complete
 */
async function getDepartmentCompleteResults(req, res) {
  try {
    const { departmentCode } = req.params;
    const data = await resultService.getDepartmentCompleteResults(departmentCode);
    return res.status(200).json(data);
  } catch (err) {
    console.error(`[resultController.getDepartmentCompleteResults] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to retrieve department complete results.' });
  }
}

/**
 * GET /api/results/workflow-state
 */
async function getWorkflowState(req, res) {
  try {
    const data = await resultService.getWorkflowState();
    return res.status(200).json(data);
  } catch (err) {
    console.error(`[resultController.getWorkflowState] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to retrieve result workflow state.' });
  }
}

/**
 * POST /api/results/mark-ready
 * Examination In-Charge marks evaluated results as Ready for Publishing
 */
async function markEvaluationsReady(req, res) {
  try {
    const inchargeUser = req.auth?.username || req.auth?.sub || 'entrance_incharge';
    const { notes } = req.body || {};
    const result = await resultService.markEvaluationsReadyForPublishing(inchargeUser, notes);
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[resultController.markEvaluationsReady] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: err.message || 'Failed to mark evaluations ready.' });
  }
}

/**
 * Trigger or rerun Complete Department-Wise Cleared and Not-Cleared Migration
 * POST /api/results/migration/clearance-groups
 */
async function runClearanceMigration(req, res) {
  try {
    const clearanceMigrationService = require('../services/clearanceMigrationService');
    const dryRun = req.query.dryRun === 'true' || req.body?.dryRun === true;
    const result = await clearanceMigrationService.migrateAllDepartmentClearance({ dryRun });
    return res.status(200).json({
      success: true,
      message: dryRun
        ? 'Dry-run clearance migration evaluation completed.'
        : 'Department-wise cleared and not-cleared migration executed successfully.',
      data: result,
    });
  } catch (err) {
    console.error(`[resultController.runClearanceMigration] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: err.message || 'Failed to execute clearance migration.' });
  }
}

/**
 * Retrieve Department-Wise Clearance Migration Summary
 * GET /api/results/migration/clearance-groups/summary
 */
async function getClearanceMigrationSummary(req, res) {
  try {
    const clearanceMigrationService = require('../services/clearanceMigrationService');
    const summary = await clearanceMigrationService.getClearanceMigrationSummary();
    return res.status(200).json({
      success: true,
      data: summary,
    });
  } catch (err) {
    console.error(`[resultController.getClearanceMigrationSummary] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: err.message || 'Failed to get migration summary.' });
  }
}

/**
 * Retrieve candidates strictly from cleared_exam_can_<dept>
 * GET /api/results/departments/:departmentCode/cleared-candidates
 */
async function getDepartmentClearedExamCandidates(req, res) {
  try {
    const departmentDataService = require('../services/departmentDataService');
    const deptCode = req.params.departmentCode;
    const data = await departmentDataService.getDepartmentClearedExamCandidates(deptCode, {}, {
      limit: parseInt(req.query.limit || '100', 10),
      skip: parseInt(req.query.skip || '0', 10),
    });
    return res.status(200).json(data);
  } catch (err) {
    console.error(`[resultController.getDepartmentClearedExamCandidates] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: err.message || 'Failed to fetch cleared candidates.' });
  }
}

/**
 * Retrieve candidates strictly from not_cleared_exam_can_<dept>
 * GET /api/results/departments/:departmentCode/not-cleared-candidates
 */
async function getDepartmentNotClearedExamCandidates(req, res) {
  try {
    const departmentDataService = require('../services/departmentDataService');
    const deptCode = req.params.departmentCode;
    const data = await departmentDataService.getDepartmentNotClearedExamCandidates(deptCode, {}, {
      limit: parseInt(req.query.limit || '100', 10),
      skip: parseInt(req.query.skip || '0', 10),
    });
    return res.status(200).json(data);
  } catch (err) {
    console.error(`[resultController.getDepartmentNotClearedExamCandidates] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: err.message || 'Failed to fetch not-cleared candidates.' });
  }
}

/**
 * Drop all 13 department marks collections (can_marks_<dept> / can_exam_marks_<dept>)
 * DELETE /api/results/migration/department-marks-collections
 */
async function deleteDepartmentMarksCollections(req, res) {
  try {
    const { dropMarksCollections } = require('../../scripts/delete-department-marks-collections');
    const result = await dropMarksCollections();
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[resultController.deleteDepartmentMarksCollections] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: err.message || 'Failed to drop department marks collections.' });
  }
}

/**
 * Drop 13 legacy exam_notcleared_can_<dept> collections, keeping only not_cleared_exam_can_<dept>
 * DELETE /api/results/migration/legacy-not-cleared-collections
 */
async function deleteLegacyNotClearedCollections(req, res) {
  try {
    const { dropLegacyNotClearedCollections } = require('../../scripts/delete-exam-notcleared-collections');
    const result = await dropLegacyNotClearedCollections();
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[resultController.deleteLegacyNotClearedCollections] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: err.message || 'Failed to drop legacy not-cleared collections.' });
  }
}

/**
 * GET /api/results/public/departments
 * Public endpoint for university portal / home page to fetch department publication status
 */
async function getPublicPublishedDepartments(req, res) {
  try {
    const db = await require('../config/db').getPoeRpDb();
    const pubState = await db.collection('publication_state').findOne({
      $or: [{ academicYear: '2026-27' }, { academicYear: '2026–27' }],
    });
    const deptPubStates = await db.collection('department_publication_state').find({}).toArray();
    const deptPubMap = new Map();
    for (const d of deptPubStates) {
      if (d.departmentCode) deptPubMap.set(String(d.departmentCode).toUpperCase().trim(), d);
    }
    const { DEPARTMENTS } = require('../models/departmentsData');
    const validDepts = DEPARTMENTS.filter((d) => !d.isPlaceholder);

    const depts = validDepts.map((d) => {
      const code = d.shortName.toUpperCase();
      const pubDoc = deptPubMap.get(code);
      const isPub = (pubDoc && pubDoc.isPublished === true) || (pubState && pubState.isPublished === true);
      return {
        code,
        name: d.name,
        isPublished: Boolean(isPub),
        publishedAt: pubDoc?.publishedAt || pubState?.publishedAt || null,
        pdfUrl: `/api/results/public/department-pdf?dept=${code}`,
      };
    });

    return res.status(200).json({
      success: true,
      isGloballyPublished: Boolean(pubState?.isPublished),
      departments: depts,
    });
  } catch (err) {
    console.error(`[resultController.getPublicPublishedDepartments] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * GET /api/results/public/department-pdf?dept=CSE
 * Public endpoint to stream the official published result PDF for a specific department
 */
async function downloadPublicDepartmentPdf(req, res) {
  try {
    const dept = req.query.dept || req.query.department || null;
    if (!dept) {
      return res.status(400).json({ success: false, error: 'Department code is required.' });
    }
    const cleanDept = String(dept).toUpperCase().trim();
    const db = await require('../config/db').getPoeRpDb();

    // Verify publication status for public safety
    const deptPub = await db.collection('department_publication_state').findOne({
      departmentCode: cleanDept,
      isPublished: true,
    });
    const globalPub = await db.collection('publication_state').findOne({
      $or: [{ academicYear: '2026-27' }, { academicYear: '2026–27' }],
      isPublished: true,
    });

    if (!deptPub && !globalPub) {
      return res.status(403).json({
        success: false,
        error: 'RESULT_NOT_PUBLISHED',
        message: `Results for department ${cleanDept} have not been published yet.`,
      });
    }

    const pdfBuffer = await resultService.getConsolidatedResultsPdf({ department: cleanDept });
    const filename = `PTU_Consolidated_${cleanDept}_Results_2026.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.send(pdfBuffer);
  } catch (err) {
    console.error(`[resultController.downloadPublicDepartmentPdf] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: err.message || 'Failed to generate department PDF.' });
  }
}

/**
 * GET /api/results/cleared-excel
 * Generate & download Cleared Candidates Excel Sheet (or get JSON)
 */
async function downloadClearedCandidatesExcel(req, res) {
  try {
    const dept = req.query.dept || req.query.department || null;
    const result = await resultService.getClearedCandidatesForExcel(dept);

    if (req.headers.accept?.includes('application/json') || req.query.json === 'true') {
      return res.status(200).json(result);
    }

    const filename = dept && dept !== 'ALL'
      ? `PTU_Cleared_Candidates_${String(dept).toUpperCase()}_2026.csv`
      : 'PTU_Cleared_Candidates_2026.csv';

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.status(200).send(result.csvContent);
  } catch (err) {
    console.error(`[resultController.downloadClearedCandidatesExcel] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to generate cleared candidates Excel sheet.' });
  }
}

/**
 * POST /api/results/upload-cleared-excel
 * Validate & update candidate records from uploaded Excel / CSV sheet
 */
async function uploadClearedCandidatesExcel(req, res) {
  try {
    const adminUser = req.auth?.sub || req.auth?.username || 'research_director';
    const payload = req.body;
    const result = await resultService.updateClearedCandidatesFromExcel(payload, adminUser);
    const statusCode = result.success ? 200 : 400;
    return res.status(statusCode).json(result);
  } catch (err) {
    console.error(`[resultController.uploadClearedCandidatesExcel] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: err.message || 'Failed to process uploaded Excel sheet.' });
  }
}

module.exports = {
  getEvaluationsPendingVerification,
  getEvaluationDetails,
  verifyEvaluation,
  correctEvaluation,
  saveDraftEvaluation,
  finalizeEvaluation,
  processResults,
  unprocessResult,
  getConsolidatedReview,
  checkReadiness,
  publishFinalResults,
  unpublishResults,
  getPublishedCandidates,
  getCanExamMarks,
  downloadConsolidatedPdf,
  getCandidateResult,
  downloadCandidateScorecardPdf,
  getAllDepartmentSummaries,
  getDepartmentClearedResults,
  getDepartmentCompleteResults,
  getWorkflowState,
  markEvaluationsReady,
  runClearanceMigration,
  getClearanceMigrationSummary,
  getDepartmentClearedExamCandidates,
  getDepartmentNotClearedExamCandidates,
  deleteDepartmentMarksCollections,
  deleteLegacyNotClearedCollections,
  getPublicPublishedDepartments,
  downloadPublicDepartmentPdf,
  downloadClearedCandidatesExcel,
  uploadClearedCandidatesExcel,
};
