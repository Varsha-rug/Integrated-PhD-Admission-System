'use strict';

/**
 * controllers/schedulingController.js
 * ─────────────────────────────────────────────────────────────────────────────
 * HTTP Controller for Examination Timetable Scheduling.
 *
 * Write endpoints are protected by requireAdmin JWT middleware applied in
 * schedulingRoutes.js. req.auth is populated by the middleware for all
 * authenticated requests.
 */

const schedulingService = require('../services/schedulingService');

async function getTimetable(req, res) {
  try {
    const timetable = await schedulingService.getTimetable();
    return res.status(200).json({ success: true, data: timetable });
  } catch (err) {
    console.error(`[schedulingController.getTimetable] Error: ${err.message}`);
    const isConnErr =
      err.message === 'DATABASE_CONNECTION_FAILED' ||
      err.message?.includes('ENOTFOUND') ||
      err.message?.includes('timed out');
    return res.status(isConnErr ? 503 : 500).json({
      success: false,
      error: isConnErr
        ? 'Database service is temporarily unavailable. Please retry shortly.'
        : 'Failed to retrieve timetable.',
    });
  }
}

async function generateTimetable(req, res) {
  // req.auth is guaranteed populated by requireAdmin middleware
  try {
    const config = req.body?.config || null;
    const replaceApproved = Boolean(req.body?.replaceApproved);
    const result = await schedulingService.generateTimetable(config, null, { replaceApproved }, req.auth);
    if (!result.success) {
      const statusCode = result.error === 'PUBLISHED_TIMETABLE_EXISTS' ? 409 : 422;
      return res.status(statusCode).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[schedulingController.generateTimetable] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Timetable generation failed.' });
  }
}

async function publishTimetable(req, res) {
  try {
    const publishedBy = req.auth?.username || req.auth?.sub || 'entrance_exam_incharge';
    const result = await schedulingService.publishTimetable(null, publishedBy);
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[schedulingController.publishTimetable] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Publish failed.' });
  }
}

async function unpublishAndAmend(req, res) {
  // req.auth is guaranteed populated by requireAdmin middleware
  try {
    const { amendmentReason } = req.body || {};
    const result = await schedulingService.unpublishAndAmendTimetable(amendmentReason);
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[schedulingController.unpublishAndAmend] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Amendment failed.' });
  }
}

async function getNotificationLogs(req, res) {
  try {
    const notificationService = require('../services/notificationService');
    const logs = await notificationService.getNotificationLogs();
    return res.status(200).json({ success: true, count: logs.length, data: logs });
  } catch (err) {
    console.error(`[schedulingController.getNotificationLogs] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to retrieve notification logs.' });
  }
}

async function retryNotifications(req, res) {
  try {
    const notificationService = require('../services/notificationService');
    const revision = req.body?.timetableRevision || 1;
    const result = await notificationService.retryFailedNotifications(revision);
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[schedulingController.retryNotifications] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to retry notifications.' });
  }
}

module.exports = {
  getTimetable,
  generateTimetable,
  publishTimetable,
  unpublishAndAmend,
  getNotificationLogs,
  retryNotifications,
};
