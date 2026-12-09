'use strict';

/**
 * controllers/applicantController.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Express request handlers for applicant endpoints.
 *
 * Each handler:
 *  • Validates and sanitises query parameters before passing to the service.
 *  • Returns only the data approved for POE-RP consumption.
 *  • Catches errors and converts them to safe HTTP responses — raw database
 *    errors and stack traces are NEVER forwarded to the client.
 *  • Logs errors server-side with error type only (no credentials, no PII).
 */

const applicantService = require('../services/applicantService');

// ── Helper: safe integer parser ───────────────────────────────────────────────
function parsePositiveInt(value, defaultVal, max) {
  const parsed = parseInt(value, 10);
  if (isNaN(parsed) || parsed < 1) return defaultVal;
  return Math.min(parsed, max);
}

// ── Helper: sanitise string query param ──────────────────────────────────────
function sanitiseString(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  // Reject obviously invalid inputs
  if (trimmed.length === 0 || trimmed.length > 100) return null;
  // Allow only alphanumeric, spaces, hyphens, underscores, ampersands
  if (!/^[\w\s\-&.]+$/.test(trimmed)) return null;
  return trimmed;
}

// ── Controller: GET /api/admission/schema ────────────────────────────────────
/**
 * Inspects the applicant collection schema.
 * Returns field names only — no document values.
 * Use this first to confirm actual field names before building queries.
 */
async function getSchema(req, res) {
  try {
    const result = await applicantService.inspectSchema();

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    console.error(`[applicantController.getSchema] Error: ${err.message}`);
    return res.status(503).json({
      success: false,
      error: 'Unable to inspect applicant schema. Check database connectivity.',
    });
  }
}

// ── Controller: GET /api/admission/applicants ────────────────────────────────
/**
 * Retrieves a paginated, field-limited list of applicant records.
 *
 * Query parameters:
 *   department  {string}  Optional. Filter by department name (partial match).
 *   limit       {number}  Optional. Max records (1–100, default 50).
 *   skip        {number}  Optional. Pagination offset (default 0).
 */
async function getApplicants(req, res) {
  // Validate and sanitise query parameters
  const department = sanitiseString(req.query.department);
  const limit = parsePositiveInt(req.query.limit, 50, 100);
  const skip = parsePositiveInt(req.query.skip, 0, 10000) - 1;
  const safeSkip = Math.max(0, skip === -1 ? 0 : skip);

  // Reject invalid department filter if it was provided but didn't pass sanitisation
  if (req.query.department !== undefined && department === null) {
    return res.status(400).json({
      success: false,
      error:
        'Invalid "department" query parameter. Use alphanumeric characters only (max 100 chars).',
    });
  }

  const eligibleOnly = req.query.eligibleOnly === 'true' || req.query.eligible === 'true';

  try {
    const result = await applicantService.getApplicants({
      department: department || undefined,
      limit,
      skip: safeSkip,
      eligibleOnly,
    });

    return res.status(200).json({
      success: true,
      meta: {
        collectionName: result.collectionName,
        appliedFilter: result.appliedFilter,
        returnedCount: result.count,
        limit,
        skip: safeSkip,
      },
      data: result.records,
    });
  } catch (err) {
    console.error(`[applicantController.getApplicants] Error type: ${err.constructor.name}`);

    if (err.message === 'DATABASE_CONNECTION_FAILED') {
      return res.status(503).json({
        success: false,
        error: 'Database is unavailable. Please try again later.',
      });
    }

    return res.status(500).json({
      success: false,
      error: 'An unexpected error occurred while retrieving applicant records.',
    });
  }
}

// ── Controller: GET /api/admission/count ─────────────────────────────────────
/**
 * Returns only the total applicant count.
 * No personal data is returned.
 */
async function getCount(req, res) {
  try {
    const result = await applicantService.countApplicants();
    return res.status(200).json({
      success: true,
      data: {
        collectionName: result.collectionName,
        totalCount: result.totalCount,
      },
    });
  } catch (err) {
    console.error(`[applicantController.getCount] Error: ${err.message}`);
    return res.status(503).json({
      success: false,
      error: 'Unable to retrieve applicant count. Check database connectivity.',
    });
  }
}

// ── Controller: GET /api/admission/eligible-candidates ────────────────────────
/**
 * Retrieves eligible candidates strictly from phd_admission_system.eligible_candidates.
 *
 * Query parameters:
 *   department  {string}  Optional. Filter by department code or name.
 *   limit       {number}  Optional. Max records (1–500).
 *   skip        {number}  Optional. Pagination offset.
 */
async function getEligibleCandidates(req, res) {
  const department = sanitiseString(req.query.department);
  const rawDepartments = req.query.departments ? String(req.query.departments).split(',').map((d) => d.trim()).filter(Boolean) : null;
  const assignedDepts = req.auth?.role === 'associate_dean' && Array.isArray(req.auth.assignedDepartments) && req.auth.assignedDepartments.length > 0
    ? req.auth.assignedDepartments
    : rawDepartments;
  const limit = req.query.limit !== undefined ? parsePositiveInt(req.query.limit, 100, 5000) : undefined;
  const skip = parsePositiveInt(req.query.skip, 0, 10000) - 1;
  const safeSkip = Math.max(0, skip === -1 ? 0 : skip);

  // Reject invalid department filter if provided but failing sanitation
  if (req.query.department !== undefined && department === null) {
    return res.status(400).json({
      success: false,
      error: 'Invalid "department" query parameter. Use alphanumeric characters only.',
    });
  }

  try {
    const result = await applicantService.getEligibleCandidates({
      department: department || undefined,
      assignedDepartments: assignedDepts || undefined,
      limit,
      skip: safeSkip,
    });

    return res.status(200).json({
      success: true,
      meta: {
        collectionName: result.collectionName,
        filter: result.filter,
        count: result.count,
        total: result.total,
        limit,
        skip: safeSkip,
      },
      data: result.records,
    });
  } catch (err) {
    console.error(`[applicantController.getEligibleCandidates] Error: ${err.message}`);
    return res.status(503).json({
      success: false,
      error: 'Unable to fetch eligible candidates. Check database connectivity.',
    });
  }
}

module.exports = { getSchema, getApplicants, getCount, getEligibleCandidates };

