'use strict';

/**
 * routes/schedulingRoutes.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Routing for Timetable Scheduling Module
 */

const express = require('express');
const router = express.Router();
const controller = require('../controllers/schedulingController');
const { requireEntranceIncharge } = require('../middleware/authMiddleware');

// Public / Read
router.get('/timetable', controller.getTimetable);

// Examination In-Charge or Admin Write Operations
router.post('/generate', requireEntranceIncharge, controller.generateTimetable);
router.post('/publish', requireEntranceIncharge, controller.publishTimetable);
router.post('/unpublish-amend', requireEntranceIncharge, controller.unpublishAndAmend);
router.get('/notifications', requireEntranceIncharge, controller.getNotificationLogs);
router.post('/notifications/retry', requireEntranceIncharge, controller.retryNotifications);
router.post('/notifications/resend-all', requireEntranceIncharge, (req, res, next) =>
  require('../controllers/hallTicketController').resendAllCandidateNotifications(req, res, next)
);

module.exports = router;
