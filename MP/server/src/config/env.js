'use strict';

/**
 * config/env.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Validates and exports all required environment variables.
 * The application fails fast at startup if a required variable is missing,
 * rather than failing silently at request time.
 *
 * SECURITY: This module never logs or exposes credential values.
 */

const path = require('path');
const dotenv = require('dotenv');

// Load environment variables from standard locations
const envCandidatePaths = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), 'server/.env'),
  path.resolve(__dirname, '../../.env'),
  path.resolve(__dirname, '../../../.env'),
];

for (const p of envCandidatePaths) {
  dotenv.config({ path: p });
}

// ── Required variables ────────────────────────────────────────────────────────
const REQUIRED_VARS = ['MONGODB_URI', 'ADMISSION_DB_NAME', 'JWT_SECRET', 'ADMIN_USERNAME', 'ADMIN_PASSWORD_HASH'];

const missing = REQUIRED_VARS.filter((key) => !process.env[key]);
if (missing.length > 0) {
  console.error(
    '[config/env] STARTUP FAILURE: The following required environment ' +
    'variables are not set:\n  ' +
    missing.join('\n  ') +
    '\n\nCopy server/.env.example to server/.env and fill in your values.'
  );
  process.exit(1);
}

// ── Exported configuration (safe — no credentials in values exposed to API) ──
module.exports = {
  PORT: parseInt(process.env.PORT || '5000', 10),
  NODE_ENV: process.env.NODE_ENV || 'development',

  // MongoDB connection string — used only inside db.js, never returned to clients
  MONGODB_URI: process.env.MONGODB_URI,

  // Admission database name (friend's existing database — read-only)
  ADMISSION_DB_NAME: process.env.ADMISSION_DB_NAME,

  // POE-RP database name (new examination system database)
  POERP_DB_NAME: process.env.POERP_DB_NAME || process.env.POE_DB_NAME || process.env.DB_NAME || 'poe_rp_db',

  // Active applicant collection — switch here when eligible_candidates is ready
  APPLICANT_SOURCE_COLLECTION:
    process.env.APPLICANT_SOURCE_COLLECTION || 'applicants',

  // Safety cap on records returned per API request
  MAX_RECORDS_PER_REQUEST: Math.min(
    parseInt(process.env.MAX_RECORDS_PER_REQUEST || '100', 10),
    500 // hard ceiling regardless of env setting
  ),

  // Configurable status filter for application co-selection extraction
  // Options: 'VALID_STATUSES' (default: SUBMITTED, PAID, ELIGIBLE, DOCUMENTS_VERIFIED),
  //          'ELIGIBLE_ONLY' (only ELIGIBLE),
  //          'ALL' (all non-ineligible records)
  ADMISSION_APPLICATION_STATUS_FILTER:
    process.env.ADMISSION_APPLICATION_STATUS_FILTER || 'VALID_STATUSES',

  // ── Authentication ──────────────────────────────────────────────────────────
  // JWT signing secret — MUST be at least 256 bits (32 characters). Set in .env.
  JWT_SECRET: process.env.JWT_SECRET,

  // Administrator credentials — username and bcrypt hash of the password.
  // Generate hash: node -e "console.log(require('bcryptjs').hashSync('YourPassword', 12))"
  ADMIN_USERNAME: process.env.ADMIN_USERNAME,
  ADMIN_PASSWORD_HASH: process.env.ADMIN_PASSWORD_HASH,

  // ── Email / SMTP Configuration ──────────────────────────────────────────────
  SMTP_HOST: process.env.SMTP_HOST || 'smtp.gmail.com',
  SMTP_PORT: parseInt(process.env.SMTP_PORT || '587', 10),
  SMTP_SECURE: process.env.SMTP_SECURE === 'true',
  SMTP_USER: process.env.SMTP_USER || 'ptuphdexamination@gmail.com',
  SMTP_PASS: process.env.SMTP_PASS || process.env.SMTP_PASSWORD || '',
  SMTP_PASSWORD: process.env.SMTP_PASS || process.env.SMTP_PASSWORD || '',
  SMTP_FROM: process.env.SMTP_FROM || process.env.EMAIL_FROM || 'Puducherry Technological University <ptuphdexamination@gmail.com>',
  EMAIL_FROM: process.env.SMTP_FROM || process.env.EMAIL_FROM || 'Puducherry Technological University <ptuphdexamination@gmail.com>',
  EMAIL_MOCK: process.env.EMAIL_MOCK === 'true',
  FRONTEND_BASE_URL: process.env.FRONTEND_BASE_URL || 'http://localhost:5173',
  PUBLIC_FRONTEND_URL: process.env.PUBLIC_FRONTEND_URL || null,
  SSO_PUBLIC_KEY_PATH: process.env.SSO_PUBLIC_KEY_PATH || path.resolve(__dirname, '../../keys/sso_public_key.pem'),
  MAIN_PORTAL_URL: process.env.MAIN_PORTAL_URL || 'http://127.0.0.1:8000',
};

