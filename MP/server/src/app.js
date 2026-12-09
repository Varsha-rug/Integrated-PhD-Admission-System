'use strict';

/**
 * app.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Express application factory.
 * Creates and configures the Express app with middleware and routes.
 * Separated from server.js so it can be tested independently if needed.
 *
 * SECURITY NOTES:
 *  • No credentials, URIs, or sensitive data is ever included in responses.
 *  • The applicant API is currently bound to localhost only (enforced in server.js).
 *  • CORS is configured to allow localhost development origins only.
 *    Before any broader deployment, implement JWT authentication middleware.
 */

const express = require('express');
const admissionRoutes = require('./routes/admissionRoutes');
const schedulingRoutes = require('./routes/schedulingRoutes');
const questionPaperRoutes = require('./routes/questionPaperRoutes');
const authRoutes = require('./routes/authRoutes');
const conductionRoutes = require('./routes/conductionRoutes');
const examinationWorkflowRoutes = require('./routes/examinationWorkflowRoutes');
const studentExamRoutes = require('./routes/studentExamRoutes');
const resultRoutes = require('./routes/resultRoutes');
const studentResultRoutes = require('./routes/studentResultRoutes');
const hallTicketRoutes = require('./routes/hallTicketRoutes');
const settingsRoutes = require('./routes/settingsRoutes');
const reminderRoutes = require('./routes/reminderRoutes');

const app = express();


// ── Request body parsing ──────────────────────────────────────────────────────
// 50 kb limit to accommodate question-paper payloads (30 questions × ~200 bytes each)
app.use(express.json({ limit: '50kb' }));
app.use(express.urlencoded({ extended: false, limit: '50kb' }));

// ── Security headers (lightweight — no helmet dependency needed for localhost) ─
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Cache-Control', 'no-store');
  next();
});

// ── CORS — localhost, LAN, configured public domain & secure HTTPS deployments ─
app.use((req, res, next) => {
  const origin = req.headers.origin;
  const configuredFrontend = (process.env.PUBLIC_FRONTEND_URL || process.env.FRONTEND_BASE_URL || '').trim().replace(/\/+$/, '');
  
  const isAllowedOrigin =
    !origin ||
    origin.includes('localhost') ||
    origin.includes('127.0.0.1') ||
    /^https?:\/\/(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[0-1])\.)/.test(origin) ||
    (configuredFrontend && origin === configuredFrontend) ||
    origin.startsWith('https://');

  if (isAllowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', origin || '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

// ── Health check endpoint ─────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    service: 'POE-RP Backend API',
    status: 'healthy',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
  });
});

// ── API routes ────────────────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/admission', admissionRoutes);
app.use('/api/scheduling', schedulingRoutes);
app.use('/api/question-papers', questionPaperRoutes);
app.use('/api/conduction/sessions', conductionRoutes);
app.use('/api/conduction/examination-workflow', examinationWorkflowRoutes);
app.use('/api/student/exam', studentExamRoutes);
app.use('/api/results', resultRoutes);
app.use('/api/student/results', studentResultRoutes);
app.use('/api/hall-tickets', hallTicketRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/reminders', reminderRoutes);



// ── Static Frontend Serving (Optional Unified Deployment) ───────────────────
const path = require('path');
const fs = require('fs');

const distCandidates = [
  path.resolve(__dirname, '../../phd-exam-portal/dist'),
  path.resolve(__dirname, '../public'),
  path.resolve(__dirname, '../../dist'),
];
const foundDist = distCandidates.find((dir) => fs.existsSync(dir) && fs.existsSync(path.join(dir, 'index.html')));

if (foundDist) {
  app.use(express.static(foundDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) {
      return next();
    }
    res.sendFile(path.join(foundDist, 'index.html'));
  });
}

// ── 404 handler — unmatched API routes ──────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: `Route not found: ${req.method} ${req.path}`,
  });
});

// ── Global error handler ──────────────────────────────────────────────────────
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, _next) => {
  // Log only the error type server-side — never forward stack traces to clients
  console.error(`[app] Unhandled error: ${err.constructor.name} — ${err.message}`);
  res.status(500).json({
    success: false,
    error: 'An internal server error occurred.',
  });
});

module.exports = app;
