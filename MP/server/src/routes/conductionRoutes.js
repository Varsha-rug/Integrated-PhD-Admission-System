'use strict';

/**
 * routes/conductionRoutes.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Administrative & Operational Exam Session Management Routes (/api/conduction/sessions)
 */

const express = require('express');
const router = express.Router();
const controller = require('../controllers/conductionController');
const {
  requireAdmin,
  requireOperationalOrAdmin,
  validateDepartmentScope,
} = require('../middleware/authMiddleware');

// Initialize sessions from timetable (Admin or Entrance In-charge)
router.post('/initialize', requireOperationalOrAdmin, controller.initializeSessions);

// View sessions (Operational roles see assigned departments; Admin sees all)
router.get('/', requireOperationalOrAdmin, controller.getAllSessions);
router.get('/:sessionId', requireOperationalOrAdmin, controller.getSessionById);

// Open & Close examination sessions
// STRICT RULE: Only the authorized Department Examination In-charge can open/close!
// Enforced in controller and distributionService.
router.post('/:sessionId/open', requireOperationalOrAdmin, controller.openSession);
router.post('/:sessionId/close', requireOperationalOrAdmin, controller.closeSession);

// Student Attendance Management (Department In-Charge only)
router.get('/:sessionId/attendance', requireOperationalOrAdmin, controller.getSessionAttendance);
router.post('/:sessionId/attendance', requireOperationalOrAdmin, controller.saveSessionAttendance);

module.exports = router;
