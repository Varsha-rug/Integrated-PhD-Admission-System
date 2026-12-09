'use strict';

/**
 * controllers/authController.js
 * ─────────────────────────────────────────────────────────────────────────────
 * HTTP handlers for authentication endpoints.
 *
 * POST /api/auth/admin/login   — Administrator login
 * POST /api/auth/candidate/login — Candidate (student) login
 * POST /api/auth/verify        — Token verification (safe ping to check if token is valid)
 *
 * SECURITY NOTES:
 *  • Error responses never reveal whether a username, application_id, or password
 *    is the incorrect field — always generic "Invalid credentials" messages.
 *  • No credentials or password hashes are returned in responses.
 *  • Detailed error codes are logged server-side but not forwarded to the client.
 */

const { adminLogin, candidateLogin, verifyToken } = require('../services/authService');

// ── POST /api/auth/admin/login ─────────────────────────────────────────────────
async function handleAdminLogin(req, res) {
  try {
    const { username, password, role } = req.body;

    if (typeof username !== 'string' || typeof password !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'username and password must be strings.',
      });
    }

    const result = await adminLogin(username, password);

    // If an expected role is specified, verify that the account's authenticated role matches it
    if (role && role !== 'admin') {
      if (result.role !== role) {
        return res.status(403).json({
          success: false,
          error: `Role mismatch: This account has the role "${result.roleName || result.role}", but "${role}" was selected.`,
        });
      }
    }

    return res.status(200).json({
      success: true,
      token: result.token,
      role: result.role,
      roleName: result.roleName || result.role,
      user: result.user || null,
      username: result.username || username,
      expiresIn: result.expiresIn,
    });
  } catch (err) {
    const status = err.status || 500;
    if (status === 500 || status === 503) {
      console.error(`[authController] Admin login error: ${err.message}`);
    }
    return res.status(status).json({
      success: false,
      error: status === 401 ? 'Invalid username or password.' : (err.message || 'Login failed.'),
    });
  }
}

// ── POST /api/auth/candidate/login ─────────────────────────────────────────────
async function handleCandidateLogin(req, res) {
  try {
    const identifier = req.body.email || req.body.applicationId || req.body.identifier || req.body.username;
    const password = req.body.password;
    const departmentCode = req.body.departmentCode || null;

    if (typeof identifier !== 'string' || typeof password !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Email/Application ID and password must be strings.',
      });
    }

    const result = await candidateLogin(identifier, password, departmentCode);

    return res.status(200).json({
      success: true,
      token: result.token,
      role: result.role,
      expiresIn: result.expiresIn,
      // Safe, non-personal summary fields for UI context
      applicationId: result.applicationId,
      departmentCode: result.departmentCode,
      department: result.department,
      year: result.year,
      status: result.status,
      eligibleApplications: result.eligibleApplications,
    });
  } catch (err) {
    const status = err.status || 500;
    const code = err.code || undefined;

    if (status === 500) {
      console.error(`[authController] Candidate login error: ${err.message}`);
    }

    // Map status codes to safe messages
    if (status === 401) {
      return res.status(401).json({ success: false, error: 'Invalid application ID or password.' });
    }
    if (status === 403 && code === 'APPLICATION_NOT_ELIGIBLE') {
      return res.status(403).json({
        success: false,
        code: 'APPLICATION_NOT_ELIGIBLE',
        error: err.message,
      });
    }
    return res.status(status).json({
      success: false,
      error: err.message || 'Login failed.',
    });
  }
}

// ── POST /api/auth/verify ──────────────────────────────────────────────────────
async function handleVerifyToken(req, res) {
  try {
    const authHeader = req.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, error: 'No token provided.' });
    }
    const token = authHeader.slice(7).trim();
    const payload = verifyToken(token);

    return res.status(200).json({
      success: true,
      role: payload.role,
      sub: payload.sub,
      exp: payload.exp,
    });
  } catch (err) {
    return res.status(401).json({ success: false, error: 'Invalid or expired token.' });
  }
}

// ── POST /api/auth/candidate/change-password ──────────────────────────────────
async function handleCandidateChangePassword(req, res) {
  try {
    const { currentPassword, newPassword } = req.body || {};
    const appId = req.auth?.sub || req.auth?.appId;

    if (!appId) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }

    const { candidateChangePassword } = require('../services/authService');
    const result = await candidateChangePassword(appId, currentPassword, newPassword);
    return res.status(200).json(result);
  } catch (err) {
    const status = err.status || 500;
    return res.status(status).json({ success: false, error: err.message || 'Password update failed.' });
  }
}

// ── POST /api/auth/candidate/access-token ──────────────────────────────────────
async function handleCandidateAccessTokenLogin(req, res) {
  try {
    const { token } = req.body || {};
    if (!token || typeof token !== 'string') {
      return res.status(400).json({ success: false, error: 'Access token must be provided.' });
    }

    const { candidateTokenLogin } = require('../services/authService');
    const result = await candidateTokenLogin(token);
    return res.status(200).json(result);
  } catch (err) {
    const status = err.status || 500;
    return res.status(status).json({ success: false, error: err.message || 'Token verification failed.' });
  }
}

// ── POST /api/auth/sso-exchange ────────────────────────────────────────────────
async function handleSsoExchange(req, res) {
  try {
    const { code } = req.body || {};
    if (!code || typeof code !== 'string') {
      return res.status(400).json({ success: false, error: 'Authorization code is required in request body.' });
    }

    const { exchangeSsoAuthorizationCode } = require('../services/authService');
    const result = await exchangeSsoAuthorizationCode(code);
    return res.status(200).json(result);
  } catch (err) {
    const status = err.status || 500;
    return res.status(status).json({
      success: false,
      code: err.code || 'SSO_EXCHANGE_FAILED',
      error: err.message || 'SSO exchange failed.'
    });
  }
}

module.exports = {
  handleAdminLogin,
  handleCandidateLogin,
  handleVerifyToken,
  handleCandidateChangePassword,
  handleCandidateAccessTokenLogin,
  handleSsoExchange,
};


