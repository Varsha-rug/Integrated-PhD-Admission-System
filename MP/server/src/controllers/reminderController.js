'use strict';

/**
 * controllers/reminderController.js
 */

const { getReminderStatus, getAllRemindersForRole } = require('../services/reminderService');
const { getPoeRpDb } = require('../config/db');

/**
 * GET /api/reminders/:sessionId
 * Returns reminders for the authenticated user's role for a given session.
 */
async function getSessionReminders(req, res) {
  try {
    const { sessionId } = req.params;
    const user = req.user;
    const db = await getPoeRpDb();

    const result = await getReminderStatus(sessionId, user.role, user.departmentCode || null, db);

    if (!result.sessionFound) {
      return res.status(404).json({ success: false, error: `Session "${sessionId}" not found.` });
    }
    return res.json({ success: true, ...result });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * GET /api/reminders
 * Returns all pending/due reminders for the authenticated user's role.
 */
async function getAllReminders(req, res) {
  try {
    const user = req.user;
    const db = await getPoeRpDb();

    const results = await getAllRemindersForRole(user.role, user.departmentCode || null, db);
    return res.json({ success: true, role: user.role, sessions: results });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

module.exports = { getSessionReminders, getAllReminders };
