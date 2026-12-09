'use strict';

/**
 * routes/admissionRoutes.js
 * ─────────────────────────────────────────────────────────────────────────────
 * API route definitions for the admission/applicant data-access layer.
 *
 * All routes in this file are READ-ONLY.
 * Only GET methods are registered. No POST, PUT, PATCH, or DELETE routes exist.
 *
 * Mounted at: /api/admission
 *
 * Endpoints:
 *   GET /api/admission/schema
 *     → Inspect applicant collection field names (no values returned)
 *
 *   GET /api/admission/applicants
 *     → Retrieve paginated applicant records (limited fields)
 *     Query params: department, limit, skip
 *
 *   GET /api/admission/count
 *     → Return total document count only (no personal data)
 */

const express = require('express');
const router = express.Router();
const { getSchema, getApplicants, getCount, getEligibleCandidates } = require('../controllers/applicantController');

// Schema discovery — run this first to confirm actual field names
router.get('/schema', getSchema);

// Paginated applicant list (approved fields only, sensitive fields excluded)
router.get('/applicants', getApplicants);

// Department-wise eligible candidates from phd_admission_system.eligible_candidates
router.get('/eligible-candidates', getEligibleCandidates);

// Aggregate count only — no personal data
router.get('/count', getCount);

module.exports = router;

