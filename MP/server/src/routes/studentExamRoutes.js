'use strict';

/**
 * routes/studentExamRoutes.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Candidate Examination Routes (/api/student/exam)
 * All endpoints protected by requireCandidate.
 */

const express = require('express');
const router = express.Router();
const controller = require('../controllers/conductionController');
const { requireCandidate } = require('../middleware/authMiddleware');

// All candidate endpoints require verified candidate JWT
router.get('/available-session', requireCandidate, controller.getCandidateSession);
router.post('/start-or-resume', requireCandidate, controller.startAttempt);
router.post('/attempts/:attemptId/answers', requireCandidate, controller.saveAnswers);
router.post('/attempts/:attemptId/submit', requireCandidate, controller.submitAttempt);
router.get('/attempts/:attemptId/status', requireCandidate, controller.getAttempt);

module.exports = router;
