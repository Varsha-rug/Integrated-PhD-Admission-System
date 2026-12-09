'use strict';

/**
 * middleware/authMiddleware.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Express middleware for JWT authentication and role-based authorization.
 *
 * Operational roles supported:
 *  - entrance_exam_incharge : Entrance Exam In-charge
 *  - research_director      : Research Director
 *  - associate_dean         : Associate Dean (restricted to assigned branch group)
 *  - dept_exam_incharge     : Department Examination In-charge (restricted to assigned department)
 *  - admin                  : Technical Administrator (kept separate from operational roles)
 *  - candidate              : Candidate taking the online examination
 */

const { verifyToken } = require('../services/authService');
const { resolveCanonicalDeptCode } = require('../services/departmentDataService');

function extractAndVerify(req) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;

  const token = authHeader.slice(7).trim();
  if (!token) return null;

  try {
    return verifyToken(token);
  } catch {
    return null;
  }
}

/**
 * Factory for role-checking middleware
 */
function requireRoles(allowedRoles) {
  const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

  return function (req, res, next) {
    const payload = extractAndVerify(req);

    if (!payload) {
      return res.status(401).json({
        success: false,
        code: 'AUTHENTICATION_REQUIRED',
        error: 'A valid authentication token is required.',
      });
    }

    if (payload.role === 'admin') {
      return res.status(403).json({
        success: false,
        code: 'ADMIN_ROLE_RETIRED',
        error: 'ADMIN_ROLE_RETIRED: Technical Administrator role has been completely removed.',
      });
    }

    if (!roles.includes(payload.role)) {
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        error: `Access denied. Role "${payload.role}" is not authorized for this operation. Required: ${roles.join(', ')}.`,
      });
    }

    req.auth = payload;
    next();
  };
}

/**
 * Technical Admin retired
 */
function requireAdmin(req, res, next) {
  return res.status(403).json({
    success: false,
    code: 'ADMIN_ROLE_RETIRED',
    error: 'ADMIN_ROLE_RETIRED: Technical Administrator role has been completely removed.',
  });
}

/**
 * Candidate only
 */
function requireCandidate(req, res, next) {
  return requireRoles(['candidate'])(req, res, next);
}

/**
 * Entrance Exam In-charge only
 */
function requireEntranceIncharge(req, res, next) {
  return requireRoles(['entrance_exam_incharge'])(req, res, next);
}

/**
 * Research Director only
 */
function requireResearchDirector(req, res, next) {
  return requireRoles(['research_director'])(req, res, next);
}

/**
 * Dean only
 */
function requireDean(req, res, next) {
  return requireRoles(['dean'])(req, res, next);
}

/**
 * Associate Dean only
 */
function requireAssociateDean(req, res, next) {
  return requireRoles(['associate_dean'])(req, res, next);
}

function requireHOD(req, res, next) {
  return requireRoles(['hod'])(req, res, next);
}

/**
 * Department Examination In-charge (Strictly dept_exam_incharge for opening/closing!)
 */
function requireDeptIncharge(req, res, next) {
  return requireRoles(['dept_exam_incharge'])(req, res, next);
}

/**
 * Operational role check (Entrance In-charge, RD, Dean, AD, HOD, Dept In-charge)
 */
function requireOperationalOrAdmin(req, res, next) {
  return requireRoles([
    'entrance_exam_incharge',
    'research_director',
    'dean',
    'associate_dean',
    'hod',
    'dept_exam_incharge',
  ])(req, res, next);
}


/**
 * Candidate or Admin
 */
function requireAdminOrCandidate(req, res, next) {
  const payload = extractAndVerify(req);
  if (!payload) {
    return res.status(401).json({
      success: false,
      code: 'AUTHENTICATION_REQUIRED',
      error: 'A valid authentication token is required.',
    });
  }
  if (payload.role !== 'admin' && payload.role !== 'candidate') {
    return res.status(403).json({
      success: false,
      code: 'FORBIDDEN',
      error: 'Valid user access required.',
    });
  }
  req.auth = payload;
  next();
}

/**
 * Enforce department assignment for Associate Deans and Department In-charges
 */
function validateDepartmentScope(req, res, next) {
  const payload = req.auth;
  if (!payload) return res.status(401).json({ success: false, error: 'Unauthorized' });

  // Admin and Entrance In-charge and Research Director have university-wide view
  if (payload.role === 'admin' || payload.role === 'entrance_exam_incharge' || payload.role === 'research_director') {
    return next();
  }

  const requestedDept = req.params.deptId || req.params.departmentId || req.query.department || req.body.departmentCode;
  if (!requestedDept) return next();

  let targetCode = null;
  try {
    targetCode = resolveCanonicalDeptCode(requestedDept);
  } catch {
    return res.status(400).json({ success: false, error: `Invalid department: ${requestedDept}` });
  }

  if (payload.role === 'dean') {
    const assigned = payload.assignedDepartments || [];
    if (assigned.length > 0 && !assigned.includes(targetCode)) {
      return res.status(403).json({
        success: false,
        error: `FORBIDDEN: Dean "${payload.sub}" is not assigned to department "${targetCode}". Assigned: ${assigned.join(', ')}.`,
      });
    }
  }

  if (payload.role === 'associate_dean') {
    const assigned = payload.assignedDepartments || [];
    if (!assigned.includes(targetCode)) {
      return res.status(403).json({
        success: false,
        error: `FORBIDDEN: Associate Dean "${payload.sub}" is not assigned to department "${targetCode}". Assigned: ${assigned.join(', ')}.`,
      });
    }
  }

  if (payload.role === 'hod') {
    const rawAssigned = (Array.isArray(payload.assignedDepartments) && payload.assignedDepartments.length > 0)
      ? payload.assignedDepartments
      : (payload.departmentCode ? [payload.departmentCode] : ['IT']);
    const assigned = rawAssigned.map((d) => String(d).toUpperCase().trim());
    if (!assigned.includes(targetCode)) {
      return res.status(403).json({
        success: false,
        error: `FORBIDDEN: HOD "${payload.sub}" is not assigned to department "${targetCode}".`,
      });
    }
  }

  if (payload.role === 'dept_exam_incharge') {
    if ((payload.departmentCode || '').toUpperCase() !== targetCode) {
      return res.status(403).json({
        success: false,
        error: `FORBIDDEN: Department Examination In-charge for "${payload.departmentCode}" cannot access department "${targetCode}".`,
      });
    }
  }

  next();
}

module.exports = {
  requireRoles,
  requireAdmin,
  requireCandidate,
  requireEntranceIncharge,
  requireResearchDirector,
  requireDean,
  requireAssociateDean,
  requireHOD,
  requireDeptIncharge,
  requireOperationalOrAdmin,
  requireAdminOrCandidate,
  validateDepartmentScope,
};
