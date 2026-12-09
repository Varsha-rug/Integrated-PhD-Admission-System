'use strict';

/**
 * routes/reminderRoutes.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Reminder API Routes (/api/reminders)
 * Returns reminder status for the authenticated operational role.
 * Does NOT trigger any distribution action automatically.
 */

const express = require('express');
const router = express.Router();
const { getSessionReminders, getAllReminders } = require('../controllers/reminderController');
const { requireOperationalOrAdmin } = require('../middleware/authMiddleware');

// All reminder endpoints require an operational stakeholder or admin JWT
router.get('/', requireOperationalOrAdmin, getAllReminders);
router.get('/:sessionId', requireOperationalOrAdmin, getSessionReminders);

module.exports = router;
