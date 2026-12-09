'use strict';

/**
 * routes/settingsRoutes.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Routes for portal settings management.
 */

const express = require('express');
const router = express.Router();
const settingsController = require('../controllers/settingsController');
const { requireAdmin } = require('../middleware/authMiddleware');

// GET /api/settings - Read current settings
router.get('/', settingsController.getSettings);

// PUT /api/settings/exam - Update examination parameters (Admin only)
router.put('/exam', requireAdmin, settingsController.updateExamSettings);

// PUT /api/settings/system - Update system configuration (Admin only)
router.put('/system', requireAdmin, settingsController.updateSystemSettings);

module.exports = router;
