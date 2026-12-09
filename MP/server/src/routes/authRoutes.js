'use strict';

/**
 * routes/authRoutes.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Authentication routes.
 *
 * POST /api/auth/admin/login      — Admin credential login → JWT
 * POST /api/auth/candidate/login  — Candidate credential login → JWT
 * POST /api/auth/verify           — Verify an existing token
 */

const express = require('express');
const router = express.Router();
const {
  handleAdminLogin,
  handleCandidateLogin,
  handleVerifyToken,
  handleCandidateChangePassword,
  handleCandidateAccessTokenLogin,
  handleSsoExchange,
} = require('../controllers/authController');
const { requireCandidate } = require('../middleware/authMiddleware');

// Single Sign-On (SSO) authorization code exchange (asymmetric RS256 with replay protection)
router.post('/sso-exchange', handleSsoExchange);

// Admin login
router.post('/admin/login', handleAdminLogin);

// Candidate login (traditional application ID and password)
router.post('/candidate/login', handleCandidateLogin);

// Candidate access link authentication (token-based login without plaintext password exposure)
router.post('/candidate/access-token', handleCandidateAccessTokenLogin);

// Candidate password change (first login or voluntary)
router.post('/candidate/change-password', requireCandidate, handleCandidateChangePassword);

// Token verification (can be used by frontend to check if session is still valid)
router.post('/verify', handleVerifyToken);

module.exports = router;

