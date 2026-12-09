'use strict';

/**
 * controllers/settingsController.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Controller for retrieving and updating portal settings.
 */

const settingsService = require('../services/settingsService');

async function getSettings(req, res) {
  try {
    const data = await settingsService.getSettings();
    return res.status(200).json({
      success: true,
      data,
    });
  } catch (err) {
    console.error('[settingsController:getSettings] Error:', err);
    return res.status(500).json({
      success: false,
      error: 'Failed to retrieve portal settings.',
    });
  }
}

async function updateExamSettings(req, res) {
  try {
    const username = req.auth?.username || req.auth?.sub || 'admin';
    const updated = await settingsService.updateExamSettings(req.body, username);
    return res.status(200).json({
      success: true,
      message: 'Examination settings saved successfully.',
      data: updated,
    });
  } catch (err) {
    console.error('[settingsController:updateExamSettings] Error:', err);
    const statusCode = err.statusCode || 500;
    return res.status(statusCode).json({
      success: false,
      error: err.message || 'Failed to save examination settings.',
    });
  }
}

async function updateSystemSettings(req, res) {
  try {
    const username = req.auth?.username || req.auth?.sub || 'admin';
    const updated = await settingsService.updateSystemSettings(req.body, username);
    return res.status(200).json({
      success: true,
      message: 'System settings saved successfully.',
      data: updated,
    });
  } catch (err) {
    console.error('[settingsController:updateSystemSettings] Error:', err);
    const statusCode = err.statusCode || 500;
    return res.status(statusCode).json({
      success: false,
      error: err.message || 'Failed to save system settings.',
    });
  }
}

module.exports = {
  getSettings,
  updateExamSettings,
  updateSystemSettings,
};
