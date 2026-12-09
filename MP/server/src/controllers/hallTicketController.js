'use strict';

/**
 * controllers/hallTicketController.js
 * ─────────────────────────────────────────────────────────────────────────────
 * HTTP Controllers for Hall Ticket Generation, QR Verification, & Notification APIs
 */

const hallTicketService = require('../services/hallTicketService');
const notificationService = require('../services/notificationService');

/**
 * POST /api/hall-tickets/generate
 * Generate candidate accounts, individual hall tickets, and optional credential dispatch
 * Protected by requireAdmin
 */
async function generateHallTickets(req, res) {
  try {
    const { revision, dispatchNotifications = false } = req.body || {};

    const genResult = await hallTicketService.generateCandidateAccountsAndHallTickets({
      revision,
    });

    if (!genResult.success) {
      return res.status(400).json(genResult);
    }

    let dispatchResult = null;
    if (dispatchNotifications) {
      try {
        dispatchResult = await notificationService.dispatchCandidateCredentialsAndHallTickets({
          revision: genResult.timetableRevision,
          channel: 'EMAIL',
        });
      } catch (dispatchErr) {
        console.error(`[hallTicketController.generate] Dispatch error: ${dispatchErr.message}`);
        dispatchResult = { error: dispatchErr.message };
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Candidate accounts and hall tickets generated successfully.',
      generation: genResult,
      notifications: dispatchResult,
    });
  } catch (err) {
    console.error(`[hallTicketController.generateHallTickets] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to generate hall tickets.' });
  }
}

/**
 * POST /api/hall-tickets/sync
 * Synchronize newly eligible candidates from eligible_candidates source
 * Protected by requireAdmin
 */
async function syncEligibleCandidates(req, res) {
  try {
    const { revision } = req.body || {};
    const result = await hallTicketService.syncEligibleCandidates({ revision });
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.status(200).json({
      success: true,
      message: 'Candidate synchronization completed successfully.',
      ...result,
    });
  } catch (err) {
    console.error(`[hallTicketController.syncEligibleCandidates] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to synchronize eligible candidates.' });
  }
}

/**
 * GET /api/hall-tickets/summary
 * Summary metrics of candidates, accounts, tickets, email/whatsapp status
 * Supports ?sync=true to ensure newly eligible candidates are synchronized first
 * Protected by requireAdmin
 */
async function getSummary(req, res) {
  try {
    const sync = req.query.sync === 'true';
    const summary = await hallTicketService.getHallTicketsSummary({ sync });
    return res.status(200).json(summary);
  } catch (err) {
    console.error(`[hallTicketController.getSummary] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to retrieve hall tickets summary.' });
  }
}

/**
 * GET /api/hall-tickets
 * List all generated hall tickets (never exposes passwords or hashes)
 * Supports ?sync=true to synchronize newly eligible candidates first
 * Protected by requireAdmin
 */
async function getAllTickets(req, res) {
  try {
    const filter = {
      appId: req.query.appId,
      departmentCode: req.query.departmentCode,
      status: req.query.status,
      timetableRevision: req.query.timetableRevision,
      sync: req.query.sync === 'true',
    };
    const tickets = await hallTicketService.getAllHallTickets(filter);
    return res.status(200).json({ success: true, count: tickets.length, data: tickets });
  } catch (err) {
    console.error(`[hallTicketController.getAllTickets] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to retrieve hall tickets.' });
  }
}

/**
 * GET /api/hall-tickets/:hallTicketNumber/pdf
 * Download or view Hall Ticket PDF
 * Allowed for Admin OR Candidate owning the ticket
 */
async function downloadPdf(req, res) {
  try {
    const { hallTicketNumber } = req.params;
    const ticket = await hallTicketService.getHallTicketByNumber(hallTicketNumber);

    if (!ticket) {
      return res.status(404).json({ success: false, error: 'Hall ticket not found.' });
    }

    // Candidate authorization check: candidates can only download their own hall tickets
    if (req.auth && req.auth.role === 'candidate' && req.auth.sub !== ticket.appId) {
      return res.status(403).json({ success: false, error: 'Forbidden: Access to another candidate\'s hall ticket is denied.' });
    }

    const pdfBuffer = await hallTicketService.getHallTicketPdfBuffer(hallTicketNumber);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="PTU_HallTicket_${hallTicketNumber}.pdf"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.status(200).send(pdfBuffer);
  } catch (err) {
    console.error(`[hallTicketController.downloadPdf] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Failed to generate PDF.' });
  }
}

/**
 * GET /api/hall-tickets/verify/:token
 * PUBLIC endpoint for QR code verification
 * Scanned using phone camera; returns non-sensitive authentication status
 */
async function verifyToken(req, res) {
  try {
    const { token } = req.params;
    const verification = await hallTicketService.verifyHallTicketToken(token);

    if (!verification.valid && verification.error === 'TOKEN_NOT_FOUND') {
      return res.status(404).json(verification);
    }

    return res.status(200).json(verification);
  } catch (err) {
    console.error(`[hallTicketController.verifyToken] Error: ${err.message}`);
    return res.status(500).json({ valid: false, error: 'Verification failed.' });
  }
}

/**
 * POST /api/hall-tickets/:hallTicketNumber/revoke
 * Administrative revocation of a hall ticket
 * Protected by requireAdmin
 */
async function revokeTicket(req, res) {
  try {
    const { hallTicketNumber } = req.params;
    const { reason } = req.body || {};
    const adminUser = req.auth?.sub || 'admin';

    const result = await hallTicketService.revokeHallTicket(hallTicketNumber, reason, adminUser);
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[hallTicketController.revokeTicket] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'Revocation failed.' });
  }
}

/**
 * POST /api/hall-tickets/dispatch-notifications
 * Manual bulk hall ticket notification dispatch by channel (EMAIL or WHATSAPP)
 * Protected by requireAdmin
 */
async function dispatchNotifications(req, res) {
  try {
    const { channel, revision, retryOnly = false, forceResend = true } = req.body || {};

    if (!channel || !['EMAIL', 'WHATSAPP'].includes(channel.toUpperCase())) {
      return res.status(400).json({
        success: false,
        error: 'INVALID_CHANNEL',
        message: 'Notification channel must be either EMAIL or WHATSAPP.',
        totalEligible: 0,
        sentCount: 0,
        failedCount: 0,
        skippedCount: 0,
        pendingCount: 0,
        providerConfigured: false,
      });
    }

    const normalizedChannel = channel.toUpperCase();
    const portalUrl = req.body?.portalUrl || (req.headers.origin && req.headers.origin.startsWith('https://') ? req.headers.origin : null);

    const result = await notificationService.dispatchCandidateCredentialsAndHallTickets({
      revision: revision ? parseInt(revision, 10) : 1,
      channel: normalizedChannel,
      retryOnly: Boolean(retryOnly),
      forceResend: Boolean(forceResend),
      portalUrl,
    });

    return res.status(200).json(result);
  } catch (err) {
    console.error(`[hallTicketController.dispatchNotifications] Error: ${err.message}`);
    const isConflict = err.message && err.message.includes('in progress');
    return res.status(isConflict ? 409 : 500).json({
      success: false,
      error: isConflict ? 'DISPATCH_IN_PROGRESS' : 'DISPATCH_FAILED',
      message: err.message,
      totalEligible: 0,
      sentCount: 0,
      failedCount: 0,
      skippedCount: 0,
      pendingCount: 0,
      providerConfigured: false,
    });
  }
}

/**
 * POST /api/hall-tickets/retry-notifications
 * Retry failed notifications for a channel without creating duplicate accounts or changing passwords
 * Protected by requireAdmin
 */
async function retryNotifications(req, res) {
  try {
    const { timetableRevision = 1, channel = 'EMAIL', portalUrl } = req.body || {};
    const requestPortalUrl = portalUrl || (req.headers.origin && req.headers.origin.startsWith('https://') ? req.headers.origin : null);
    const result = await notificationService.retryFailedCandidateNotifications({
      timetableRevision: parseInt(timetableRevision, 10),
      channel: (channel || 'EMAIL').toUpperCase(),
      portalUrl: requestPortalUrl,
    });
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[hallTicketController.retryNotifications] Error: ${err.message}`);
    return res.status(500).json({
      success: false,
      error: 'RETRY_FAILED',
      message: err.message,
      totalEligible: 0,
      sentCount: 0,
      failedCount: 0,
      skippedCount: 0,
      pendingCount: 0,
      providerConfigured: false,
    });
  }
}

/**
 * POST /api/hall-tickets/test-email
 * Send authorized test email with real PDF attachment
 * Protected by requireAdmin
 */
async function testSendEmail(req, res) {
  try {
    const { testEmail, appId, revision } = req.body || {};
    const portalUrl = req.body?.portalUrl || (req.headers.origin && req.headers.origin.startsWith('https://') ? req.headers.origin : null);
    const result = await notificationService.testSendHallTicketEmail({
      testEmail,
      appId,
      revision,
      portalUrl,
    });
    const statusCode = result.success ? 200 : 400;
    return res.status(statusCode).json(result);
  } catch (err) {
    console.error(`[hallTicketController.testSendEmail] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'TEST_EMAIL_FAILED', message: err.message });
  }
}

/**
 * POST /api/hall-tickets/resend-notification
 * Resend notification to a specific candidate without regenerating tickets or modifying credentials
 * Protected by requireAdmin
 */
async function resendCandidateNotification(req, res) {
  try {
    const { appId, channel = 'EMAIL', reason, revision } = req.body || {};
    const portalUrl = req.body?.portalUrl || (req.headers.origin && req.headers.origin.startsWith('https://') ? req.headers.origin : null);
    const result = await notificationService.resendCandidateNotification({
      appId,
      channel,
      reason,
      revision,
      portalUrl,
    });
    const statusCode = result.success ? 200 : 400;
    return res.status(statusCode).json(result);
  } catch (err) {
    console.error(`[hallTicketController.resendCandidateNotification] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'RESEND_FAILED', message: err.message });
  }
}

/**
 * POST /api/hall-tickets/resend-all
 * Resend examination access emails with credentials and hall tickets to all eligible candidates
 * Protected by requireAdmin
 */
async function resendAllCandidateNotifications(req, res) {
  try {
    const { timetableRevision, portalUrl } = req.body || {};
    const requestPortalUrl = portalUrl || (req.headers.origin && req.headers.origin.startsWith('https://') ? req.headers.origin : null);
    const result = await notificationService.resendAllCandidateNotifications({
      revision: timetableRevision,
      channel: 'EMAIL',
      portalUrl: requestPortalUrl,
    });
    return res.status(200).json(result);
  } catch (err) {
    console.error(`[hallTicketController.resendAllCandidateNotifications] Error: ${err.message}`);
    const isConflict = err.message && err.message.includes('in progress');
    return res.status(isConflict ? 409 : 500).json({
      success: false,
      error: isConflict ? 'DISPATCH_IN_PROGRESS' : 'RESEND_ALL_FAILED',
      message: err.message,
    });
  }
}

/**
 * GET /api/hall-tickets/dispatch-status/:jobId
 * Check real-time progress and recipient status of an active or past dispatch job
 */
async function getDispatchStatus(req, res) {
  try {
    const { jobId } = req.params;
    const job = await notificationService.getDispatchJobStatus(jobId);
    if (!job) {
      return res.status(404).json({ success: false, error: 'JOB_NOT_FOUND', message: `Dispatch job ${jobId} not found.` });
    }
    return res.status(200).json({ success: true, data: job });
  } catch (err) {
    console.error(`[hallTicketController.getDispatchStatus] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'STATUS_FETCH_FAILED', message: err.message });
  }
}

/**
 * GET /api/hall-tickets/dispatch-status/latest
 * Retrieve the most recent dispatch job status
 */
async function getLatestDispatchStatus(req, res) {
  try {
    const job = await notificationService.getLatestDispatchJob();
    return res.status(200).json({ success: true, data: job || null });
  } catch (err) {
    console.error(`[hallTicketController.getLatestDispatchStatus] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'STATUS_FETCH_FAILED', message: err.message });
  }
}

/**
 * GET /api/hall-tickets/test-smtp
 * Verify real SMTP provider connection and credentials
 */
async function testSmtp(req, res) {
  try {
    const result = await notificationService.testSmtpConnection();
    const status = result.success ? 200 : 400;
    return res.status(status).json(result);
  } catch (err) {
    console.error(`[hallTicketController.testSmtp] Error: ${err.message}`);
    return res.status(500).json({ success: false, error: 'SMTP_TEST_FAILED', message: err.message });
  }
}

module.exports = {
  generateHallTickets,
  syncEligibleCandidates,
  getSummary,
  getAllTickets,
  downloadPdf,
  verifyToken,
  revokeTicket,
  dispatchNotifications,
  retryNotifications,
  testSendEmail,
  resendCandidateNotification,
  resendAllCandidateNotifications,
  getDispatchStatus,
  getLatestDispatchStatus,
  testSmtpConnection: testSmtp,
};
