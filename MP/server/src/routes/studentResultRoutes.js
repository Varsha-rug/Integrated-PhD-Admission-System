'use strict';

/**
 * routes/studentResultRoutes.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Candidate Result & Scorecard Routes (/api/student/results)
 * Protected by requireCandidate.
 */

const express = require('express');
const router = express.Router();
const controller = require('../controllers/resultController');
const { requireCandidate } = require('../middleware/authMiddleware');

// Candidate post-publication endpoints
router.get('/my-result', requireCandidate, controller.getCandidateResult);
router.get('/scorecard-pdf', requireCandidate, controller.downloadCandidateScorecardPdf);

module.exports = router;
