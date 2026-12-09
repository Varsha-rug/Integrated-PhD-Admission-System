'use strict';

/**
 * routes/hallTicketRoutes.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Routing for Hall Ticket Generation, Download, & QR Verification APIs
 */

const express = require('express');
const router = express.Router();
const controller = require('../controllers/hallTicketController');
const { requireAdmin, requireEntranceIncharge } = require('../middleware/authMiddleware');

// ── Public / Read Endpoints ──────────────────────────────────────────────────
router.get('/verify/:token', controller.verifyToken);
router.get('/:hallTicketNumber/pdf', controller.downloadPdf);
router.get('/summary', controller.getSummary);
router.get('/', controller.getAllTickets);

// ── Dispatch Job Progress & Status Endpoints ─────────────────────────────────
router.get('/dispatch-status/latest', requireEntranceIncharge, controller.getLatestDispatchStatus);
router.get('/dispatch-status/:jobId', requireEntranceIncharge, controller.getDispatchStatus);
router.get('/test-smtp', requireEntranceIncharge, controller.testSmtpConnection);

// ── Administrative Mutation Endpoints (Entrance In-Charge & Admin Authorized) ─
router.post('/sync', requireEntranceIncharge, controller.syncEligibleCandidates);
router.post('/generate', requireEntranceIncharge, controller.generateHallTickets);
router.post('/dispatch-notifications', requireEntranceIncharge, controller.dispatchNotifications);
router.post('/:hallTicketNumber/revoke', requireEntranceIncharge, controller.revokeTicket);
router.post('/test-email', requireEntranceIncharge, controller.testSendEmail);
router.post('/resend-notification', requireEntranceIncharge, controller.resendCandidateNotification);
router.post('/resend-all', requireEntranceIncharge, controller.resendAllCandidateNotifications);
router.post('/retry-notifications', requireEntranceIncharge, controller.retryNotifications);

module.exports = router;
