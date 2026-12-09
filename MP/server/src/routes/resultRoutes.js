'use strict';

/**
 * routes/resultRoutes.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Institutional Results, Verification, Department-Wise Views & Publication Routes (/api/results)
 * Supports Associate Dean, Research Director, and Admin role permissions.
 */

const express = require('express');
const router = express.Router();
const controller = require('../controllers/resultController');
const { requireRoles } = require('../middleware/authMiddleware');

const allowAssociateDeanOrAdmin = requireRoles(['associate_dean', 'entrance_exam_incharge', 'admin']);
const allowDeanDirectorAdmin = requireRoles(['associate_dean', 'research_director', 'entrance_exam_incharge', 'admin']);
const allowEntranceInchargeOrAdmin = requireRoles(['entrance_exam_incharge', 'admin', 'associate_dean', 'research_director']);
const allowDirectorOrAdmin = requireRoles(['research_director', 'associate_dean', 'entrance_exam_incharge', 'admin']);
const allowOperational = requireRoles(['admin', 'entrance_exam_incharge', 'research_director', 'associate_dean', 'dept_exam_incharge']);
const allowResearchDirector = requireRoles(['research_director']);

// Workflow State endpoint
router.get('/workflow-state', allowOperational, controller.getWorkflowState);

// Verification operations (Examination In-Charge, Associate Dean & Admin)
router.get('/evaluations/pending', allowOperational, controller.getEvaluationsPendingVerification);
router.get('/evaluations/:evaluationId', allowOperational, controller.getEvaluationDetails);
router.post('/evaluations/:evaluationId/draft', allowEntranceInchargeOrAdmin, controller.saveDraftEvaluation);
router.post('/evaluations/:evaluationId/finalize', allowEntranceInchargeOrAdmin, controller.finalizeEvaluation);
router.post('/evaluations/:evaluationId/verify', allowAssociateDeanOrAdmin, controller.verifyEvaluation);
router.post('/evaluations/:evaluationId/correct', allowAssociateDeanOrAdmin, controller.correctEvaluation);

// Ready for Publishing (Examination In-Charge)
router.post('/mark-ready', allowEntranceInchargeOrAdmin, controller.markEvaluationsReady);

// Result processing operations (Result Director & Admin)
router.post('/process', allowDirectorOrAdmin, controller.processResults);
router.post('/unprocess', allowDirectorOrAdmin, controller.unprocessResult);
router.get('/consolidated-review', allowDeanDirectorAdmin, controller.getConsolidatedReview);
router.get('/readiness', allowDeanDirectorAdmin, controller.checkReadiness);

// Department-wise results (Associate Dean, Research Director & Admin)
router.get('/departments', allowDeanDirectorAdmin, controller.getAllDepartmentSummaries);
router.get('/departments/:departmentCode/cleared', allowDeanDirectorAdmin, controller.getDepartmentClearedResults);
router.get('/departments/:departmentCode/complete', allowDeanDirectorAdmin, controller.getDepartmentCompleteResults);

// Clearance Migration & 26 Department-Specific Groups (cleared_exam_can_<dept>, not_cleared_exam_can_<dept>)
router.post('/migration/clearance-groups', allowDirectorOrAdmin, controller.runClearanceMigration);
router.get('/migration/clearance-groups/summary', allowDeanDirectorAdmin, controller.getClearanceMigrationSummary);
router.delete('/migration/department-marks-collections', allowDirectorOrAdmin, controller.deleteDepartmentMarksCollections);
router.delete('/migration/legacy-not-cleared-collections', allowDirectorOrAdmin, controller.deleteLegacyNotClearedCollections);
router.delete('/migration/legacy-not-cleared-collections', allowDirectorOrAdmin, controller.deleteLegacyNotClearedCollections);
router.get('/departments/:departmentCode/cleared-candidates', allowDeanDirectorAdmin, controller.getDepartmentClearedExamCandidates);
router.get('/departments/:departmentCode/not-cleared-candidates', allowDeanDirectorAdmin, controller.getDepartmentNotClearedExamCandidates);

// Publication & Revocation operations (Associate Dean & Admin)
router.post('/publish', allowResearchDirector, controller.publishFinalResults);
router.post('/unpublish', allowResearchDirector, controller.unpublishResults);
router.get('/published-candidates', allowDeanDirectorAdmin, controller.getPublishedCandidates);

// Public Department Results endpoints for university home page & portal
router.get('/public/published-departments', controller.getPublicPublishedDepartments);
router.get('/public/department-pdf', controller.downloadPublicDepartmentPdf);

// Consolidated PDF download (Available strictly after publication)
router.get('/consolidated-pdf', allowDeanDirectorAdmin, controller.downloadConsolidatedPdf);

// Next module integration: output dataset poe_rp_db.can_exam_marks
router.get('/can-exam-marks', allowDeanDirectorAdmin, controller.getCanExamMarks);

// Cleared Candidates Excel Sheet operations (Research Director / Dean / Admin)
router.get('/cleared-excel', allowDeanDirectorAdmin, controller.downloadClearedCandidatesExcel);
router.post('/upload-cleared-excel', allowDeanDirectorAdmin, controller.uploadClearedCandidatesExcel);

module.exports = router;
