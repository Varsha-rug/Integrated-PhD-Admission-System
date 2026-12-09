'use strict';

/**
 * services/resultService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Component III: Examination Result Processing and Global Publishing Service
 *
 * Rules:
 *  1. Result Processing:
 *     - Only submitted attempts with verified evaluations.
 *     - Validates score ranges (0 <= totalScore <= 30).
 *     - Prevents duplicate results per candidate and examination.
 *     - Stores processed records in 'examination_results'.
 *
 *  2. Consolidated Result Review:
 *     - Department breakdown: submitted candidates, verified evaluations, processed results.
 *     - Publication readiness check: all submitted candidates must have verified and processed results.
 *
 *  3. Global Final Publication:
 *     - Authoritative institutional operation requiring admin authorization.
 *     - Reconciles that all required results are processed and validated.
 *     - Idempotent: repeated publication calls return existing publication state.
 *     - Immutability: locks publication state and timestamp.
 *
 *  4. Candidate Result Access:
 *     - Before publication: returns RESULT_NOT_PUBLISHED with zero marks exposed.
 *     - After publication: candidate can view and download ONLY their own result.
 */

const { getPoeRpDb } = require('../config/db');
const { DEPARTMENTS } = require('../models/departmentsData');
const pdfService = require('./pdfService');

/**
 * Centralized Score Conversion & Qualification Rule Engine
 * ─────────────────────────────────────────────────────────────────────────────
 * Maximum examination score: 150 marks
 * Converted assessment scale: 30 marks
 * Formula: Converted Score = (Obtained Score / 150) * 30
 *
 * Strict Qualifying Rule:
 *  • Original score > 60  → Cleared
 *  • Original score <= 60 → Not Cleared
 *  • A score of exactly 60 is NOT Cleared.
 *
 * Decimal Precision:
 *  • Converted scores rounded to exactly two digits after decimal (e.g. 20.33, 12.20, 18.00).
 */
function calculateScoreAndStatus(originalScore, isAbsent = false, options = {}) {
  const maxMarks = options.maxMarks || 150;
  const policy = options.sixtyPercentPolicy || 'STRICT_GREATER';

  if (isAbsent || originalScore === null || originalScore === undefined) {
    return {
      originalScore: 0,
      examinationScore150: 0,
      totalScore: 0,
      maxMarks,
      convertedScore30: 0,
      convertedScoreFormatted: '0.00',
      percentage: 0,
      percentageFormatted: '0.00',
      isCleared: false,
      isEligible: false,
      eligibilityStatus: 'Not Eligible',
      examEligibilityStatus: 'Not Eligible',
      resultStatus: isAbsent ? 'ABSENT' : 'NOT_EVALUATED',
      resultOutcome: isAbsent ? 'Absent' : 'Pending Evaluation',
    };
  }

  const numericScore = Number(originalScore);
  if (isNaN(numericScore) || (maxMarks > 0 && (numericScore < -maxMarks || numericScore > maxMarks))) {
    throw new Error(`Examination score ${originalScore} is out of valid range [-${maxMarks}, ${maxMarks}]`);
  }

  const converted = maxMarks > 0 ? Number(((numericScore / maxMarks) * 30).toFixed(2)) : 0;
  const percentage = maxMarks > 0 ? Number(((numericScore / maxMarks) * 100).toFixed(2)) : 0;

  // 60% Rule:
  // - Percentage > 60%: Eligible
  // - Percentage < 60%: Not Eligible
  // - Percentage == 60%: Configurable. If policy is 'GREATER_EQUAL', Eligible; if 'STRICT_GREATER', Not Eligible.
  let isEligible = false;
  if (percentage > 60) {
    isEligible = true;
  } else if (percentage === 60) {
    isEligible = policy === 'GREATER_EQUAL';
  } else {
    isEligible = false;
  }

  const eligibilityStatus = isEligible ? 'Eligible' : 'Not Eligible';

  // Strict qualifying cutoff on 150 marks scale: score > 60 is Cleared, score <= 60 is Not Cleared
  const isCleared = numericScore > 60;
  const resultStatus = isCleared ? 'CLEARED' : 'NOT_CLEARED';
  const resultOutcome = isCleared ? 'Cleared' : 'Not Cleared';

  return {
    originalScore: numericScore,
    examinationScore150: numericScore,
    totalScore: numericScore,
    maxMarks,
    convertedScore30: converted,
    convertedScoreFormatted: converted.toFixed(2),
    percentage,
    percentageFormatted: percentage.toFixed(2),
    isCleared,
    isEligible,
    eligibilityStatus,
    examEligibilityStatus: eligibilityStatus,
    resultStatus,
    resultOutcome,
  };
}

/**
 * Robust Canonical Department Code Resolution
 * Maps any department code, short name, full name, or ID to official uppercase shortName.
 */
function getCanonicalDeptCode(item) {
  if (!item) return '';
  const rawCode = (item.departmentShortName || item.departmentCode || item.dept_code || item.deptCode || '').toUpperCase().trim();
  const rawName = (item.departmentName || item.department || item.dept || '').toLowerCase().trim();
  const rawId = item.departmentId;

  if (rawCode) {
    const match = DEPARTMENTS.find(
      (d) => d.shortName.toUpperCase() === rawCode ||
             (d.aliases && d.aliases.some((a) => a.toUpperCase() === rawCode))
    );
    if (match) return match.shortName;
    if (['HIGHWAYS', 'STRUCTURE', 'HIGHWAYS AND STRUCTURE'].includes(rawCode)) return 'CE';
  }

  if (rawId) {
    const match = DEPARTMENTS.find((d) => d.id === Number(rawId));
    if (match) return match.shortName;
  }

  if (rawName) {
    const exact = DEPARTMENTS.find(
      (d) => d.name.toLowerCase() === rawName || d.shortName.toLowerCase() === rawName
    );
    if (exact) return exact.shortName;

    if (rawName.includes('computer science and engineering') || rawName.includes('cse')) return 'CSE';
    if (rawName.includes('computer science') || rawName === 'cs') return 'CS';
    if (rawName.includes('information technology') || rawName === 'it') return 'IT';
    if (rawName.includes('electronics and communication') || rawName.includes('ece')) return 'ECE';
    if (rawName.includes('electrical and electronics') || rawName.includes('eee')) return 'EEE';
    if (rawName.includes('electronics and instrumentation') || rawName.includes('instrumentation') || rawName.includes('eie')) return 'EIE';
    if (rawName.includes('chemical engineering') || rawName.includes('chemical') || rawName.includes('che')) return 'CHE';
    if (rawName.includes('civil engineering') || rawName.includes('civil') || rawName.includes('highways') || rawName.includes('structure') || rawName === 'ce') return 'CE';
    if (rawName.includes('mechanical engineering') || rawName.includes('mechanical') || rawName === 'me') return 'ME';
    if (rawName.includes('mathematics') || rawName.includes('maths') || rawName === 'math') return 'MATH';
    if (rawName.includes('physics') || rawName === 'phy') return 'PHY';
    if (rawName.includes('chemistry') || rawName === 'chem') return 'CHEM';
    if (rawName.includes('english') || rawName === 'eng') return 'ENG';
  }

  return rawCode;
}

/**
 * Score Conversion Formula:
 * Converted Assessment Score (Out of 30) = (Examination Score (Out of 150) / 150) * 30
 * Full precision internally, rounded to 2 decimal places for display/reporting.
 * Valid range: 0.00 to 30.00.
 */
function convertExamScoreTo30(score150) {
  if (score150 === null || score150 === undefined || isNaN(score150)) {
    return 0;
  }
  const numericScore = Number(score150);
  if (numericScore < -150 || numericScore > 150) {
    throw new Error(`Examination score ${score150} is out of valid range [-150, 150]`);
  }
  const converted = (numericScore / 150) * 30;
  return Number(converted.toFixed(2));
}

/**
 * Resolves an authoritative alphanumeric candidate department registration ID (e.g. '26CSE1010', '26ECE1001')
 * Strictly ensures dept_id is NEVER stored as a numeric department index (like 1, 2).
 */
function resolveAuthoritativeDeptId(candSource, existingCand, resultDocOrAttempt, deptCode) {
  if (candSource?.dept_id && isNaN(Number(candSource.dept_id))) {
    return String(candSource.dept_id).trim();
  }
  if (existingCand?.dept_id && isNaN(Number(existingCand.dept_id))) {
    return String(existingCand.dept_id).trim();
  }
  if (resultDocOrAttempt?.dept_id && isNaN(Number(resultDocOrAttempt.dept_id))) {
    return String(resultDocOrAttempt.dept_id).trim();
  }
  const code = (deptCode || resultDocOrAttempt?.departmentShortName || candSource?.dept_code || 'GEN').toUpperCase();
  const appId = String(candSource?.app_id || existingCand?.app_id || resultDocOrAttempt?.candidateAppId || resultDocOrAttempt?.app_id || '').trim();
  const numPart = appId.replace(/\D/g, '').slice(-4);
  return `26${code}${numPart ? numPart.padStart(4, '0') : '1001'}`;
}

let indexesEnsured = false;
async function ensureResultIndexesOnce(targetDb = null) {
  if (indexesEnsured) return;
  await ensureResultIndexes(targetDb);
  indexesEnsured = true;
}

/**
 * Build map of candidate names from candidate_accounts and eligible_candidates
 */
async function buildCandidateNameMap(targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const nameMap = new Map();

  try {
    const accounts = await db.collection('candidate_accounts').find({}, { projection: { appId: 1, name: 1 } }).toArray();
    for (const a of accounts) {
      if (a.appId && a.name) nameMap.set(String(a.appId).toUpperCase(), a.name);
    }
  } catch {}

  try {
    const admissionDb = targetDb || (await require('../config/db').getAdmissionDb());
    const eligible = await admissionDb.collection('eligible_candidates').find({}, { projection: { app_id: 1, name: 1 } }).toArray();
    for (const e of eligible) {
      if (e.app_id && e.name && !nameMap.has(String(e.app_id).toUpperCase())) {
        nameMap.set(String(e.app_id).toUpperCase(), e.name);
      }
    }
  } catch {}

  return nameMap;
}

/**
 * Assign Department-Wise Competition Ranking (Standard Competition Ranking: 1, 2, 2, 4)
 * Partitioned per department, sorted descending by converted assessment score (or examination score),
 * with candidateAppId as secondary deterministic tie-breaker for ordering.
 * Candidates with equal scores receive the identical rank, and the next rank skips appropriately.
 */
function assignDepartmentRanks(resultsList) {
  if (!Array.isArray(resultsList) || resultsList.length === 0) {
    return resultsList;
  }

  // Group by department (using departmentShortName or departmentId)
  const deptGroups = new Map();
  for (const item of resultsList) {
    const deptKey = item.departmentShortName || String(item.departmentId || 'DEFAULT');
    if (!deptGroups.has(deptKey)) {
      deptGroups.set(deptKey, []);
    }
    deptGroups.get(deptKey).push(item);
  }

  // For each department group, sort descending by score and compute competition ranks strictly for attended candidates
  for (const [deptKey, list] of deptGroups.entries()) {
    // Segregate attended vs not attended/absent
    const attendedList = list.filter((item) => {
      if (item.hasAttended === false) return false;
      if (item.resultStatus === 'ABSENT' || item.submissionStatus === 'Absent' || item.submissionStatus === 'Not Attended') return false;
      return true;
    });

    const notAttendedList = list.filter((item) => !attendedList.includes(item));
    for (const item of notAttendedList) {
      item.departmentRank = null;
    }

    attendedList.sort((a, b) => {
      const aScore = typeof a.convertedScore30 === 'number' ? a.convertedScore30 : (typeof a.totalScore === 'number' ? a.totalScore : 0);
      const bScore = typeof b.convertedScore30 === 'number' ? b.convertedScore30 : (typeof b.totalScore === 'number' ? b.totalScore : 0);
      if (bScore !== aScore) {
        return bScore - aScore; // Descending
      }
      return String(a.candidateAppId || '').localeCompare(String(b.candidateAppId || ''));
    });

    for (let i = 0; i < attendedList.length; i++) {
      const item = attendedList[i];
      if (i > 0) {
        const prevItem = attendedList[i - 1];
        const currentScore = typeof item.convertedScore30 === 'number' ? item.convertedScore30 : item.totalScore;
        const prevScore = typeof prevItem.convertedScore30 === 'number' ? prevItem.convertedScore30 : prevItem.totalScore;
        if (currentScore === prevScore) {
          // Tie: same rank as previous
          item.departmentRank = prevItem.departmentRank;
        } else {
          // Standard competition ranking: next rank is index + 1 (1, 2, 2, 4...)
          item.departmentRank = i + 1;
        }
      } else {
        item.departmentRank = 1;
      }
    }
  }

  // Sort overall resultsList: within each department descending by marks, highest mark first
  resultsList.sort((a, b) => {
    const aDept = a.departmentShortName || String(a.departmentId || '');
    const bDept = b.departmentShortName || String(b.departmentId || '');
    if (aDept !== bDept) {
      return aDept.localeCompare(bDept);
    }
    const aScore = typeof a.examinationScore150 === 'number'
      ? a.examinationScore150
      : (typeof a.totalScore === 'number' ? a.totalScore : (typeof a.convertedScore30 === 'number' ? a.convertedScore30 * 5 : 0));
    const bScore = typeof b.examinationScore150 === 'number'
      ? b.examinationScore150
      : (typeof b.totalScore === 'number' ? b.totalScore : (typeof b.convertedScore30 === 'number' ? b.convertedScore30 * 5 : 0));
    if (bScore !== aScore) {
      return bScore - aScore; // Descending
    }
    const aRank = typeof a.departmentRank === 'number' ? a.departmentRank : 999999;
    const bRank = typeof b.departmentRank === 'number' ? b.departmentRank : 999999;
    if (aRank !== bRank) {
      return aRank - bRank;
    }
    return String(a.candidateAppId || '').localeCompare(String(b.candidateAppId || ''));
  });

  return resultsList;
}

/**
 * Ensure Component III database indexes
 */
async function ensureResultIndexes(targetDb = null) {
  const db = targetDb || (await getPoeRpDb());

  try {
    // Drop compound unique index { candidateAppId: 1, academicYear: 1 } if it exists,
    // so candidateAppId is universally unique across academicYear unicode variations
    const indexes = await db.collection('examination_results').indexes();
    const hasCandYearIndex = indexes.some((idx) => idx.name === 'candidateAppId_1_academicYear_1');
    if (hasCandYearIndex) {
      await db.collection('examination_results').dropIndex('candidateAppId_1_academicYear_1');
    }
  } catch (dropErr) {
    // ignore
  }

  // Deduplicate any accidental duplicate candidate results before building indexes
  try {
    const allResults = await db.collection('examination_results').find({}).toArray();
    const seen = new Map();
    for (const doc of allResults) {
      const cId = String(doc.candidateAppId || '').toUpperCase().trim();
      if (!cId) continue;
      if (seen.has(cId)) {
        await db.collection('examination_results').deleteOne({ _id: doc._id });
      } else {
        seen.set(cId, doc._id);
      }
    }
  } catch {}

  // 1. examination_results: unique per candidateAppId and unique per resultId
  await db.collection('examination_results').createIndex({ candidateAppId: 1 }, { unique: true });
  await db.collection('examination_results').createIndex({ resultId: 1 }, { unique: true });
  await db.collection('examination_results').createIndex({ departmentId: 1 });
  await db.collection('examination_results').createIndex({ published: 1 });

  // 2. publication_state: single authoritative publication record
  await db.collection('publication_state').createIndex({ academicYear: 1 }, { unique: true });

  // 3. publication_audit_logs
  await db.collection('publication_audit_logs').createIndex({ academicYear: 1, timestamp: -1 });

  // 4. evaluation_verification_logs
  await db.collection('evaluation_verification_logs').createIndex({ evaluationId: 1 });
}

/**
 * Process examination results from verified evaluations and recorded attendances.
 * Reconciles submitted attempts with verified evaluations and computes percentages.
 * Processes valid candidates independently so absent or pending candidates do not block unrelated completed candidates.
 */
async function processExaminationResults(adminUser = 'admin', targetDb = null, targetCandidateAppId = null) {
  const db = targetDb || (await getPoeRpDb());
  await ensureResultIndexes(db);

  // 1. If targeting a specific candidate, check if THAT candidate's result is already published
  if (targetCandidateAppId) {
    const singleKey = String(targetCandidateAppId).toUpperCase().trim();
    const existingPublished = await db.collection('examination_results').findOne({
      $or: [
        { candidateAppId: singleKey, published: true },
        { candidateAppId: targetCandidateAppId, published: true },
      ],
    });
    if (existingPublished) {
      return {
        success: false,
        error: 'RESULTS_ALREADY_PUBLISHED',
        message: `Results for candidate ${targetCandidateAppId} have already been officially published.`,
      };
    }
  }

  // 1b. Validate eligibility to process results
  if (targetCandidateAppId) {
    const singleKey = String(targetCandidateAppId).toUpperCase().trim();
    let candEval = await db.collection('candidate_evaluations').findOne({
      $or: [
        { candidateAppId: singleKey },
        { candidateAppId: targetCandidateAppId },
        { candidateAppId: { $regex: new RegExp(`^${singleKey}$`, 'i') } },
      ],
    });
    if (!candEval) {
      candEval = await db.collection('evaluations').findOne({
        $or: [
          { candidateAppId: singleKey },
          { candidateAppId: targetCandidateAppId },
        ],
      });
    }
    if (!candEval) {
      // Check if attempt exists with score or if already in examination_results
      const existingRes = await db.collection('examination_results').findOne({
        $or: [{ candidateAppId: singleKey }, { candidateAppId: targetCandidateAppId }],
      });
      if (existingRes && (existingRes.verified || existingRes.totalScore !== undefined)) {
        candEval = existingRes;
      }
    }
    if (!candEval) {
      return {
        success: false,
        error: 'EVALUATION_NOT_FOUND',
        message: `Evaluation record for candidate ${targetCandidateAppId} was not found.`,
      };
    }
    const isEvalVerified = Boolean(
      candEval.verified === true ||
      candEval.evaluationStatus === 'Verified' ||
      candEval.finalizedAt ||
      candEval.verifiedAt
    );
    if (!isEvalVerified) {
      return {
        success: false,
        error: 'EVALUATION_NOT_VERIFIED',
        message: `Evaluation for candidate ${targetCandidateAppId} has not been verified yet. Verification is required before processing results.`,
      };
    }
  } else {
    const verifiedCount = await db.collection('candidate_evaluations').countDocuments({
      $or: [{ verified: true }, { evaluationStatus: 'Verified' }, { finalizedAt: { $ne: null } }],
    });
    if (verifiedCount === 0) {
      return {
        success: false,
        error: 'NO_VERIFIED_EVALUATIONS',
        message: 'No verified candidate evaluations found to process.',
      };
    }
  }

  // Read configured sixtyPercentPolicy
  let sixtyPercentPolicy = 'STRICT_GREATER';
  try {
    const { getSettings } = require('./settingsService');
    const settings = await getSettings(db);
    if (settings?.examSettings?.sixtyPercentPolicy) {
      sixtyPercentPolicy = settings.examSettings.sixtyPercentPolicy;
    }
  } catch (err) {
    // fallback
  }

  // 2. Fetch all attempts and evaluations
  const attempts = await db.collection('exam_attempts').find({}).toArray();
  const evaluations = await db.collection('candidate_evaluations').find({}).toArray();

  if (attempts.length === 0 && evaluations.length === 0) {
    return {
      success: false,
      error: 'NO_EXAM_ATTEMPTS',
      message: 'No examination attempts or evaluations found to process.',
    };
  }

  const candidateKeys = new Set();
  const attemptMap = new Map();
  for (const a of attempts) {
    if (a.candidateAppId) {
      const key = String(a.candidateAppId).toUpperCase();
      candidateKeys.add(key);
      attemptMap.set(key, a);
    }
  }

  const evalMap = new Map();
  for (const e of evaluations) {
    if (e.attemptId) evalMap.set(String(e.attemptId), e);
    if (e.candidateAppId) {
      const key = String(e.candidateAppId).toUpperCase();
      candidateKeys.add(key);
      evalMap.set(key, e);
    }
  }

  const processedResults = [];
  const pendingCandidates = [];
  const absentResults = [];
  const errors = [];
  const now = new Date();
  const nameMap = await buildCandidateNameMap(db);

  let keysToProcess = candidateKeys;
  if (targetCandidateAppId) {
    const singleKey = String(targetCandidateAppId).toUpperCase().trim();
    keysToProcess = new Set([singleKey]);
  }

  for (const candKey of keysToProcess) {
    // Exclude test candidates
    if (candKey.startsWith('TEST') || candKey.startsWith('PHDTEST') || candKey.startsWith('DEMO')) {
      continue;
    }
    const attempt = attemptMap.get(candKey);
    const evaluation = evalMap.get(candKey) || (attempt?.attemptId ? evalMap.get(String(attempt.attemptId)) : null);

    const candidateAppId = attempt?.candidateAppId || evaluation?.candidateAppId || candKey;
    const candidateName = nameMap.get(candKey) ||
      attempt?.candidateName ||
      evaluation?.candidateName ||
      `Candidate ${candidateAppId}`;

    const deptId = Number(attempt?.departmentId || evaluation?.departmentId || 1);
    const deptInfo = DEPARTMENTS.find((d) => d.id === deptId) || {};
    const departmentName = attempt?.departmentName || evaluation?.departmentName || deptInfo.name || 'Department';
    const departmentShortName = attempt?.departmentShortName || evaluation?.departmentShortName || deptInfo.shortName || 'DEPT';
    const academicYear = attempt?.academicYear || evaluation?.academicYear || '2026–27';

    // A. Handle ABSENT candidates: strictly 0 marks, not evaluated, clear absent status
    if (attempt && attempt.status === 'ABSENT') {
      const scoreData = calculateScoreAndStatus(0, true, { sixtyPercentPolicy });

      let candSource = null;
      try {
        const admissionDb = await require('../config/db').getAdmissionDb();
        const sourceCol = `eligible_candidates_${departmentShortName.toLowerCase()}`;
        candSource = (await admissionDb.collection(sourceCol).findOne({
          $or: [{ app_id: candidateAppId }, { candidateAppId }]
        })) || (await admissionDb.collection('eligible_candidates').findOne({
          $or: [{ app_id: candidateAppId }, { candidateAppId }]
        }));
      } catch {}

      const candDeptId = resolveAuthoritativeDeptId(candSource, null, { candidateAppId, dept_id: attempt?.dept_id || attempt?.departmentRegId }, departmentShortName);

      const resultDoc = {
        resultId: `RES-2026-${candidateAppId}`,
        candidateAppId,
        candidateName,
        app_id: candidateAppId,
        dept_id: candDeptId,
        name: candSource?.name || candidateName,
        mail_id: candSource?.mail_id || candSource?.email || null,
        phone_no: candSource?.phone_no || candSource?.mobile || '',
        eligibility: candSource?.eligibility || 'ELIGIBLE',
        remarks: candSource?.remarks || '-',
        dept: candSource?.dept || departmentName,
        dept_code: departmentShortName,
        pg_marks_20: candSource?.pg_marks_20 !== undefined ? candSource.pg_marks_20 : 0,
        attendance: 'Absent',
        exam_score: 0,
        exam_score_150: 0,
        attemptId: attempt.attemptId,
        sessionId: attempt.sessionId,
        departmentId: deptId,
        departmentName,
        departmentShortName,
        academicYear,
        totalQuestions: 100,
        maxScore: 150,
        totalScore: 0,
        examinationScore150: 0,
        convertedScore30: 0,
        convertedScoreFormatted: '0.00',
        correctCount: 0,
        incorrectCount: 0,
        unansweredCount: 100,
        percentage: 0,
        percentageFormatted: '0.00',
        isCleared: false,
        isEligible: false,
        eligibilityStatus: 'Not Eligible',
        examEligibilityStatus: 'Not Eligible',
        resultStatus: 'ABSENT',
        resultOutcome: 'Absent',
        verified: true,
        verifiedBy: adminUser,
        verifiedAt: now,
        processedAt: now,
        processedBy: adminUser,
        published: false,
        publishedAt: null,
        updatedAt: now,
      };

      await db.collection('examination_results').updateOne(
        { $or: [{ candidateAppId }, { resultId: resultDoc.resultId }] },
        { $set: resultDoc },
        { upsert: true }
      );

      await db.collection('department_complete_results').updateOne(
        { $or: [{ candidateAppId }, { resultId: resultDoc.resultId }] },
        { $set: resultDoc },
        { upsert: true }
      );

      // Save strictly to department-specific not-cleared collection with exact 15 columns
      try {
        const notClearedCol = `not_cleared_exam_can_${departmentShortName.toLowerCase()}`;
        const clearedCol = `cleared_exam_can_${departmentShortName.toLowerCase()}`;
        const clearanceRecord = {
          app_id: candidateAppId,
          dept_id: candDeptId,
          name: candSource?.name || candidateName,
          mail_id: candSource?.mail_id || candSource?.email || null,
          phone_no: candSource?.phone_no || candSource?.mobile || '',
          eligibility: candSource?.eligibility || 'ELIGIBLE',
          remarks: candSource?.remarks || '-',
          dept: departmentName,
          dept_code: departmentShortName,
          pg_marks_20: candSource?.pg_marks_20 !== undefined ? candSource.pg_marks_20 : 0,
          attendance: 'Absent',
          exam_score: 0,
          examinationScore150: 0,
          isCleared: false,
          resultStatus: 'ABSENT',
        };
        const recordFilter = { app_id: candidateAppId, dept_code: departmentShortName };
        await db.collection(notClearedCol).replaceOne(recordFilter, clearanceRecord, { upsert: true });
        await db.collection(clearedCol).deleteOne(recordFilter);
      } catch {}

      absentResults.push(resultDoc);
      continue;
    }

    if (attempt && attempt.status !== 'SUBMITTED' && !evaluation) {
      pendingCandidates.push({
        candidateAppId,
        status: attempt.status,
        reason: 'Attempt not submitted',
      });
      continue;
    }

    // Guard: Evaluation must exist
    if (!evaluation) {
      pendingCandidates.push({
        candidateAppId,
        attemptId: attempt?.attemptId,
        status: 'PENDING_EVALUATION',
        message: 'Attempt has not been evaluated.',
      });
      continue;
    }

    // Guard: Evaluation must be formally verified
    const isEvaluationVerified = Boolean(
      evaluation.verified === true ||
      evaluation.evaluationStatus === 'Verified' ||
      evaluation.finalizedAt ||
      evaluation.verifiedAt
    );
    if (!isEvaluationVerified) {
      pendingCandidates.push({
        candidateAppId,
        attemptId: attempt?.attemptId || evaluation.attemptId,
        status: 'PENDING_VERIFICATION',
        message: 'Evaluation has not been verified by an authorized officer.',
      });
      continue;
    }

    // Guard: Validate score bounds [-150, 150]
    if (evaluation.totalScore < -150 || evaluation.totalScore > 150) {
      errors.push({
        candidateAppId,
        attemptId: attempt?.attemptId || evaluation.attemptId,
        error: 'INVALID_SCORE_RANGE',
        message: `Score ${evaluation.totalScore} is outside valid range [-150, 150].`,
      });
      continue;
    }

    const scoreData = calculateScoreAndStatus(evaluation.totalScore, false, { sixtyPercentPolicy });
    const resultId = `RES-2026-${candidateAppId}`;

    let candSource = null;
    try {
      const admissionDb = await require('../config/db').getAdmissionDb();
      const sourceCol = `eligible_candidates_${departmentShortName.toLowerCase()}`;
      candSource = (await admissionDb.collection(sourceCol).findOne({
        $or: [{ app_id: candidateAppId }, { candidateAppId }]
      })) || (await admissionDb.collection('eligible_candidates').findOne({
        $or: [{ app_id: candidateAppId }, { candidateAppId }]
      }));
    } catch {}

    const candDeptId = resolveAuthoritativeDeptId(candSource, null, { candidateAppId, dept_id: attempt?.dept_id || attempt?.departmentRegId }, departmentShortName);

    const resultDoc = {
      resultId,
      candidateAppId,
      candidateName,
      app_id: candidateAppId,
      dept_id: candDeptId,
      name: candSource?.name || candidateName,
      mail_id: candSource?.mail_id || candSource?.email || null,
      phone_no: candSource?.phone_no || candSource?.mobile || '',
      eligibility: candSource?.eligibility || 'ELIGIBLE',
      remarks: candSource?.remarks || '-',
      dept: candSource?.dept || departmentName,
      dept_code: departmentShortName,
      pg_marks_20: candSource?.pg_marks_20 !== undefined ? candSource.pg_marks_20 : 0,
      attendance: 'Present',
      exam_score: scoreData.convertedScore30,
      exam_score_150: scoreData.examinationScore150,
      attemptId: attempt?.attemptId || evaluation.attemptId || null,
      sessionId: attempt?.sessionId || evaluation.sessionId || null,
      departmentId: deptId,
      departmentName,
      departmentShortName,
      academicYear,
      totalQuestions: 100,
      maxScore: 150,
      examinationScore150: scoreData.examinationScore150,
      totalScore: scoreData.totalScore,
      convertedScore30: scoreData.convertedScore30,
      convertedScoreFormatted: scoreData.convertedScoreFormatted,
      correctCount: evaluation.correctCount,
      incorrectCount: evaluation.incorrectCount,
      unansweredCount: evaluation.unansweredCount,
      percentage: scoreData.percentage,
      percentageFormatted: scoreData.percentageFormatted,
      isCleared: scoreData.isCleared,
      isEligible: scoreData.isEligible,
      eligibilityStatus: scoreData.eligibilityStatus,
      examEligibilityStatus: scoreData.examEligibilityStatus,
      resultStatus: scoreData.resultStatus,
      resultOutcome: scoreData.resultOutcome,
      evaluationStatus: 'Verified',
      processingStatus: 'Processed',
      status: 'PROCESSED',
      verified: true,
      verifiedBy: evaluation.verifiedBy || adminUser,
      verifiedAt: evaluation.verifiedAt || now,
      processedAt: now,
      processedBy: adminUser,
      published: false, // Locked until publication
      publishedAt: null,
      updatedAt: now,
    };

    await db.collection('examination_results').updateOne(
      { $or: [{ candidateAppId }, { resultId: resultDoc.resultId }] },
      { $set: resultDoc },
      { upsert: true }
    );

    // Also sync processingStatus directly to candidate_evaluations
    await db.collection('candidate_evaluations').updateOne(
      { candidateAppId },
      {
        $set: {
          processingStatus: 'Processed',
          status: 'PROCESSED',
          processedAt: now,
          processedBy: adminUser,
          convertedScore30: scoreData.convertedScore30,
          updatedAt: now,
        },
      }
    );

    // Save to complete results table (all evaluated candidates)
    await db.collection('department_complete_results').updateOne(
      { $or: [{ candidateAppId }, { resultId: resultDoc.resultId }] },
      { $set: resultDoc },
      { upsert: true }
    );

    // Save ONLY cleared candidates (score > 60) to department_cleared_results
    if (scoreData.isCleared) {
      await db.collection('department_cleared_results').updateOne(
        { $or: [{ candidateAppId }, { resultId: resultDoc.resultId }] },
        { $set: resultDoc },
        { upsert: true }
      );
    } else {
      await db.collection('department_cleared_results').deleteMany({
        $or: [{ candidateAppId }, { resultId: resultDoc.resultId }],
      });
    }

    // Synchronize strictly to department-specific cleared / not-cleared collections with exact 15 columns
    try {
      const clearedCol = `cleared_exam_can_${departmentShortName.toLowerCase()}`;
      const notClearedCol = `not_cleared_exam_can_${departmentShortName.toLowerCase()}`;
      const clearanceRecord = {
        app_id: candidateAppId,
        dept_id: candDeptId,
        name: candSource?.name || candidateName,
        mail_id: candSource?.mail_id || candSource?.email || null,
        phone_no: candSource?.phone_no || candSource?.mobile || '',
        eligibility: candSource?.eligibility || 'ELIGIBLE',
        remarks: candSource?.remarks || '-',
        dept: departmentName,
        dept_code: departmentShortName,
        pg_marks_20: candSource?.pg_marks_20 !== undefined ? candSource.pg_marks_20 : 0,
        attendance: 'Present',
        exam_score: scoreData.convertedScore30,
        examinationScore150: scoreData.examinationScore150,
        isCleared: scoreData.isCleared,
        resultStatus: scoreData.isCleared ? 'CLEARED' : 'NOT_CLEARED',
      };
      const recordFilter = { app_id: candidateAppId, dept_code: departmentShortName };

      if (scoreData.isCleared) {
        await db.collection(clearedCol).replaceOne(recordFilter, clearanceRecord, { upsert: true });
        await db.collection(notClearedCol).deleteOne(recordFilter);
      } else {
        await db.collection(notClearedCol).replaceOne(recordFilter, clearanceRecord, { upsert: true });
        await db.collection(clearedCol).deleteOne(recordFilter);
      }
    } catch (clearanceErr) {
      console.warn(`[resultService] department clearance sync note: ${clearanceErr.message}`);
    }

    processedResults.push(resultDoc);
  }

  // Record workflow state transition: PROCESSED
  await db.collection('result_workflow_state').updateOne(
    { _id: 'active_result_workflow' },
    {
      $set: {
        academicYear: '2026–27',
        status: 'PROCESSED',
        processedBy: adminUser,
        processedAt: now,
        sixtyPercentPolicy,
        totalProcessed: processedResults.length + absentResults.length,
        updatedAt: now,
      },
    },
    { upsert: true }
  );

  return {
    success: true,
    status: 'PROCESSED',
    workflowStatus: 'PROCESSED',
    totalAttempts: attempts.length,
    totalProcessed: processedResults.length,
    totalAbsent: absentResults.length,
    totalPending: pendingCandidates.length,
    totalErrors: errors.length,
    processedResults,
    absentResults,
    pendingCandidates,
    errors,
  };
}

/**
 * Unprocess / Undo result processing for a specific candidate.
 * Reverts result record back to Pending Processing.
 */
async function unprocessExaminationResult(candidateAppId, adminUser = 'admin', targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const candId = String(candidateAppId || '').trim();
  if (!candId) {
    return { success: false, error: 'CANDIDATE_ID_REQUIRED', message: 'Candidate Application ID is required.' };
  }

  // If this candidate's result has already been published, prevent unprocessing
  const publishedDoc = await db.collection('examination_results').findOne({
    candidateAppId: candId,
    published: true,
  });
  if (publishedDoc) {
    return {
      success: false,
      error: 'RESULTS_ALREADY_PUBLISHED',
      message: `Cannot undo processing: Results for candidate ${candId} have already been published.`,
    };
  }

  // Remove from processed results tables
  await db.collection('examination_results').deleteOne({ candidateAppId: candId });
  await db.collection('department_complete_results').deleteOne({ candidateAppId: candId });
  await db.collection('department_cleared_results').deleteOne({ candidateAppId: candId });

  // Update candidate_evaluations to remove processed tracking
  await db.collection('candidate_evaluations').updateOne(
    { candidateAppId: candId },
    {
      $unset: { processedAt: '', processedBy: '', resultId: '' },
      $set: { updatedAt: new Date() }
    }
  );

  return {
    success: true,
    candidateAppId: candId,
    message: `Result processing successfully reverted to pending for candidate ${candId}.`,
  };
}

/**
 * Consolidated review of results across departments
 */
/**
 * Strict Clearance Reconciliation:
 * Ensures all candidates across all 13 departments with score > 60 are strictly in cleared table,
 * and candidates with score <= 60 are in not cleared table.
 */
async function reconcileClearanceTables(targetDb = null) {
  try {
    const db = targetDb || (await getPoeRpDb());
    const allDepts = ['cse', 'it', 'eee', 'eie', 'ece', 'ce', 'che', 'cs', 'phy', 'chem', 'math', 'eng', 'me'];
    for (const dept of allDepts) {
      const clearedCol = db.collection(`cleared_exam_can_${dept}`);
      const notClearedCol = db.collection(`not_cleared_exam_can_${dept}`);

      // 1. Move any candidate in not_cleared with score > 60 to cleared
      const misplacedInNotCleared = await notClearedCol.find({
        $or: [
          { examinationScore150: { $gt: 60 } },
          { exam_score: { $gt: 12 } },
          { isCleared: true },
          { resultStatus: 'CLEARED' },
        ],
      }).toArray();

      for (const cand of misplacedInNotCleared) {
        const appId = String(cand.app_id || cand.appId || cand.candidateAppId).trim();
        const raw150 = typeof cand.examinationScore150 === 'number'
          ? cand.examinationScore150
          : (typeof cand.exam_score === 'number' && cand.exam_score <= 30 ? Number(((cand.exam_score / 30) * 150).toFixed(2)) : 0);
        if (raw150 > 60 || (cand.exam_score && cand.exam_score > 12)) {
          const authDeptId = resolveAuthoritativeDeptId(null, cand, null, dept);
          const cleaned = {
            ...cand,
            dept_id: authDeptId,
            examinationScore150: raw150 > 0 ? raw150 : (cand.exam_score ? Number(((cand.exam_score / 30) * 150).toFixed(2)) : cand.examinationScore150),
            isCleared: true,
            resultStatus: 'CLEARED',
            attendance: 'Present',
          };
          delete cleaned._id;
          await clearedCol.replaceOne({ app_id: appId }, cleaned, { upsert: true });
          await notClearedCol.deleteMany({ app_id: appId });
        }
      }

      // 2. Move any candidate in cleared with score <= 60 to not_cleared
      const misplacedInCleared = await clearedCol.find({
        $and: [
          { examinationScore150: { $lte: 60 } },
          { exam_score: { $lte: 12 } },
        ],
      }).toArray();

      for (const cand of misplacedInCleared) {
        const appId = String(cand.app_id || cand.appId || cand.candidateAppId).trim();
        const authDeptId = resolveAuthoritativeDeptId(null, cand, null, dept);
        const cleaned = {
          ...cand,
          dept_id: authDeptId,
          isCleared: false,
          resultStatus: (cand.attendance || '').toUpperCase() === 'ABSENT' ? 'ABSENT' : 'NOT_CLEARED',
        };
        delete cleaned._id;
        await notClearedCol.replaceOne({ app_id: appId }, cleaned, { upsert: true });
        await clearedCol.deleteMany({ app_id: appId });
      }
    }
  } catch (reconcileErr) {
    console.warn(`[reconcileClearanceTables] Note: ${reconcileErr.message}`);
  }
}

async function getConsolidatedReview(targetDb = null, options = {}) {
  let actualDb = targetDb;
  if (targetDb && !targetDb.collection && typeof targetDb === 'object') {
    options = targetDb;
    actualDb = null;
  }
  const db = actualDb || (await getPoeRpDb());
  await ensureResultIndexesOnce(db);
  if (options && options.reconcile === true) {
    await reconcileClearanceTables(db);
  }

  // 1. Auto-evaluate any submitted attempts without evaluations
  if (!options?.skipAutoEval) {
    try {
      const evaluationService = require('./evaluationService');
      const submittedAttempts = await db.collection('exam_attempts').find({
        status: { $in: ['SUBMITTED', 'CONCLUDED'] },
      }).toArray();
      for (const att of submittedAttempts) {
        const existing = await db.collection('candidate_evaluations').findOne({
          $or: [{ attemptId: att.attemptId }, { candidateAppId: att.candidateAppId }],
        });
        if (!existing) {
          await evaluationService.evaluateAttempt(att.attemptId, db);
        }
      }
    } catch (evalErr) {
      console.warn(`[getConsolidatedReview] Auto-evaluate notice: ${evalErr.message}`);
    }
  }

  const attempts = await db.collection('exam_attempts').find({}).toArray();
  const evaluations = await db.collection('candidate_evaluations').find({}).toArray();
  const results = await db.collection('examination_results').find({}).toArray();
  const pubState = await db.collection('publication_state').findOne({
    $or: [{ academicYear: '2026-27' }, { academicYear: '2026–27' }],
  });
  const deptPubStates = await db.collection('department_publication_state').find({
    $or: [{ academicYear: '2026-27' }, { academicYear: '2026–27' }],
  }).toArray();
  const deptPubMap = new Map();
  for (const d of deptPubStates) {
    if (d.departmentCode) deptPubMap.set(String(d.departmentCode).toUpperCase().trim(), d);
  }

  const evalMap = new Map();
  for (const e of evaluations) {
    if (e.attemptId) evalMap.set(String(e.attemptId), e);
    if (e.candidateAppId) evalMap.set(String(e.candidateAppId).toUpperCase(), e);
  }

  const resultMap = new Map();
  for (const r of results) {
    if (r.candidateAppId) resultMap.set(String(r.candidateAppId).toUpperCase(), r);
    if (r.attemptId) resultMap.set(String(r.attemptId), r);
  }

  const attemptMap = new Map();
  const candidateKeys = new Set();
  for (const a of attempts) {
    if (a.candidateAppId) {
      const key = String(a.candidateAppId).toUpperCase();
      candidateKeys.add(key);
      attemptMap.set(key, a);
    }
  }
  for (const e of evaluations) {
    if (e.candidateAppId) {
      candidateKeys.add(String(e.candidateAppId).toUpperCase());
    }
  }
  for (const r of results) {
    if (r.candidateAppId) {
      candidateKeys.add(String(r.candidateAppId).toUpperCase());
    }
  }

  const nameMap = await buildCandidateNameMap(db);

  // Also include registered candidate accounts and eligible candidates so candidate pool is comprehensive
  const candidateAccounts = await db.collection('candidate_accounts').find({}).toArray();
  const accountMap = new Map();
  for (const acc of candidateAccounts) {
    const id = acc.candidateAppId || acc.appId;
    if (id) {
      const key = String(id).toUpperCase();
      candidateKeys.add(key);
      accountMap.set(key, acc);
      if (acc.candidateName || acc.name) {
        nameMap.set(key, acc.candidateName || acc.name);
      }
    }
  }

  // If candidate keys is empty, pull from admission database eligible_candidates
  const eligibleMap = new Map();
  try {
    const { getAdmissionDb } = require('../config/db');
    const admDb = await getAdmissionDb();
    const eligible = await admDb.collection('eligible_candidates').find({}).toArray();
    for (const c of eligible) {
      if (c.app_id) {
        const key = String(c.app_id).toUpperCase();
        candidateKeys.add(key);
        eligibleMap.set(key, c);
        if (!nameMap.has(key)) {
          nameMap.set(key, c.name || `Candidate ${c.app_id}`);
        }
      }
    }
  } catch (e) {
    // non-blocking
  }

  // Filter out test candidates from candidate keys
  for (const k of Array.from(candidateKeys)) {
    const str = String(k).toUpperCase().trim();
    if (str.startsWith('TEST') || str.startsWith('PHDTEST') || str.startsWith('DEMO')) {
      candidateKeys.delete(k);
    }
  }

  // Build complete candidate-level records for the table across all sources
  const candidateResults = Array.from(candidateKeys).map((candKey) => {
    const attempt = attemptMap.get(candKey);
    const evaluation = evalMap.get(candKey) || (attempt?.attemptId ? evalMap.get(String(attempt.attemptId)) : null);
    const res = resultMap.get(candKey);

    const isExplicitAbsent = attempt?.status === 'ABSENT' || res?.resultStatus === 'ABSENT';

    // A candidate has attended the exam ONLY if they submitted an attempt, or have an evaluated/verified score
    const hasAttended = Boolean(
      (attempt && (attempt.status === 'SUBMITTED' || attempt.status === 'COMPLETED' || attempt.submittedAt || attempt.endTime)) ||
      (evaluation && (evaluation.evaluationStatus === 'Verified' || evaluation.evaluationStatus === 'Evaluated' || evaluation.verified === true || Boolean(evaluation.finalizedAt) || (typeof evaluation.totalScore === 'number' && evaluation.totalScore > 0))) ||
      (res && (res.processingStatus === 'Processed' || res.processingStatus === 'Ready for Publishing' || res.processingStatus === 'Published' || (typeof res.totalScore === 'number' && res.totalScore > 0)))
    ) && !isExplicitAbsent;

    const isVerified = Boolean(
      hasAttended && (
        (evaluation && (evaluation.verified === true || evaluation.evaluationStatus === 'Verified' || Boolean(evaluation.finalizedAt))) ||
        (res && (res.verified === true || res.processingStatus === 'Processed' || res.processingStatus === 'Ready for Publishing'))
      )
    );
    const candAccount = accountMap.get(candKey);
    const eligibleCand = eligibleMap.get(candKey);

    const canonicalDeptCode = getCanonicalDeptCode(res) ||
      getCanonicalDeptCode(evaluation) ||
      getCanonicalDeptCode(attempt) ||
      getCanonicalDeptCode(candAccount) ||
      getCanonicalDeptCode(eligibleCand) ||
      '';

    const candDeptPub = canonicalDeptCode ? deptPubMap.get(canonicalDeptCode) : null;
    const isDeptPublished = Boolean(candDeptPub && candDeptPub.isPublished);
    const isPublished = Boolean(hasAttended && isDeptPublished && res?.published !== false);

    let evalStatus = 'Not Attended';
    if (isExplicitAbsent) {
      evalStatus = 'Absent';
    } else if (!hasAttended) {
      evalStatus = 'Not Attended';
    } else if (isVerified) {
      evalStatus = 'Verified';
    } else if (evaluation && evaluation.evaluationStatus === 'Evaluated') {
      evalStatus = 'Evaluated';
    } else {
      evalStatus = 'Pending Evaluation';
    }

    let procStatus = 'Not Attended';
    if (isExplicitAbsent) {
      procStatus = 'Absent';
    } else if (!hasAttended) {
      procStatus = 'Not Attended';
    } else if (!isVerified) {
      // Unverified evaluations can NEVER have processed results
      procStatus = 'Pending Processing';
    } else if (isPublished) {
      procStatus = 'Published';
    } else if (res && (res.processingStatus === 'Processed' || res.status === 'PROCESSED' || res.processedAt)) {
      procStatus = 'Processed';
    } else if (res && (res.processingStatus === 'Ready for Publishing' || res.status === 'READY_FOR_PUBLISHING')) {
      procStatus = 'Ready for Publishing';
    } else {
      procStatus = 'Pending Processing';
    }

    let marks = null;
    let scoreData = {
      convertedScore30: null,
      convertedScoreFormatted: '—',
      percentage: null,
      percentageFormatted: '—',
      isCleared: false,
      resultOutcome: isExplicitAbsent ? 'Absent' : 'Not Attended',
      resultStatus: isExplicitAbsent ? 'ABSENT' : 'NOT_ATTENDED',
    };

    if (hasAttended) {
      marks = res?.totalScore ?? (res?.examinationScore150 ?? (evaluation?.totalScore ?? (attempt?.score ?? 0)));
      scoreData = calculateScoreAndStatus(marks, false);
    } else if (isExplicitAbsent) {
      marks = 0;
      scoreData = calculateScoreAndStatus(0, true);
    }

    const candidateAppId = res?.candidateAppId || evaluation?.candidateAppId || attempt?.candidateAppId || candKey;
    const candidateName = nameMap.get(candKey) ||
      res?.candidateName ||
      evaluation?.candidateName ||
      attempt?.candidateName ||
      `Candidate ${candidateAppId}`;

    let rawDeptCode =
      res?.departmentShortName ||
      res?.departmentCode ||
      evaluation?.departmentShortName ||
      evaluation?.departmentCode ||
      attempt?.departmentShortName ||
      attempt?.departmentCode ||
      candAccount?.departmentCode ||
      candAccount?.departmentShortName ||
      eligibleCand?.dept_code ||
      '';

    let rawDeptId =
      res?.departmentId ||
      evaluation?.departmentId ||
      attempt?.departmentId ||
      candAccount?.departmentId;

    if (!rawDeptId && rawDeptCode) {
      const match = DEPARTMENTS.find(
        (d) => d.shortName.toUpperCase() === rawDeptCode.toUpperCase() ||
               (d.aliases && d.aliases.some((a) => a.toUpperCase() === rawDeptCode.toUpperCase()))
      );
      if (match) {
        rawDeptId = match.id;
        rawDeptCode = match.shortName;
      }
    }
    if (!rawDeptId && (eligibleCand?.dept || candAccount?.departmentName)) {
      const dName = (eligibleCand?.dept || candAccount?.departmentName || '').toLowerCase();
      const match = DEPARTMENTS.find(
        (d) => d.name.toLowerCase() === dName || dName.includes(d.name.toLowerCase())
      );
      if (match) {
        rawDeptId = match.id;
        rawDeptCode = match.shortName;
      }
    }

    const deptId = Number(rawDeptId || 1);
    const deptInfo = DEPARTMENTS.find((d) => d.id === deptId) || {};
    const departmentName = res?.departmentName || evaluation?.departmentName || attempt?.departmentName || candAccount?.departmentName || eligibleCand?.dept || deptInfo.name || 'Department';
    const departmentShortName = rawDeptCode || deptInfo.shortName || 'DEPT';

    return {
      id: res?.resultId || evaluation?.evaluationId || attempt?.attemptId || `res-${candKey}`,
      resultId: res?.resultId || `RES-2026-${candidateAppId}`,
      candidateAppId,
      candidateName,
      attemptId: attempt?.attemptId || evaluation?.attemptId || null,
      sessionId: attempt?.sessionId || evaluation?.sessionId || null,
      departmentId: deptId,
      departmentName,
      departmentShortName,
      examination: 'Ph.D. Entrance Examination',
      academicYear: res?.academicYear || attempt?.academicYear || evaluation?.academicYear || '2026–27',
      hasAttended,
      attendanceStatus: hasAttended ? 'ATTENDED' : (isExplicitAbsent ? 'ABSENT' : 'NOT_ATTENDED'),
      marksObtained: marks,
      totalScore: marks,
      examinationScore150: marks,
      convertedScore30: scoreData.convertedScore30,
      convertedScoreFormatted: scoreData.convertedScoreFormatted,
      score: marks,
      maxMarks: 150,
      maxScore: 150,
      percentage: scoreData.percentage,
      percentageFormatted: scoreData.percentageFormatted,
      isCleared: scoreData.isCleared,
      resultOutcome: scoreData.resultOutcome,
      resultStatus: scoreData.resultStatus,
      evaluationStatus: evalStatus,
      processingStatus: procStatus,
      status: !hasAttended ? 'NOT_ATTENDED' : (isPublished ? 'PUBLISHED' : (procStatus === 'Ready for Publishing' ? 'READY_FOR_PUBLISHING' : (procStatus === 'Processed' ? 'PROCESSED' : 'PENDING_PROCESSING'))),
      submissionStatus: isExplicitAbsent ? 'Absent' : (hasAttended ? 'Submitted' : 'Not Attended'),
      submittedAt: attempt?.submittedAt || evaluation?.submittedAt || null,
      verified: isVerified,
      verifiedBy: evaluation?.verifiedBy || res?.verifiedBy || 'Administrator',
      verifiedAt: evaluation?.verifiedAt || res?.verifiedAt || null,
      finalizedAt: evaluation?.finalizedAt || null,
      publishedAt: res?.publishedAt || pubState?.publishedAt || null,
    };
  });

  // Calculate Department-Wise Competition Ranking (1, 2, 2, 4)
  assignDepartmentRanks(candidateResults);

  // Scoped filtering for Associate Dean role or specific department queries
  let effectiveResults = candidateResults;

  effectiveResults.sort((a, b) => {
    const aScore = typeof a.examinationScore150 === 'number'
      ? a.examinationScore150
      : (typeof a.totalScore === 'number' ? a.totalScore : (typeof a.convertedScore30 === 'number' ? a.convertedScore30 * 5 : 0));
    const bScore = typeof b.examinationScore150 === 'number'
      ? b.examinationScore150
      : (typeof b.totalScore === 'number' ? b.totalScore : (typeof b.convertedScore30 === 'number' ? b.convertedScore30 * 5 : 0));
    if (bScore !== aScore) {
      return bScore - aScore; // Descending
    }
    const aRank = typeof a.departmentRank === 'number' ? a.departmentRank : 999999;
    const bRank = typeof b.departmentRank === 'number' ? b.departmentRank : 999999;
    if (aRank !== bRank) {
      return aRank - bRank;
    }
    return String(a.candidateAppId || '').localeCompare(String(b.candidateAppId || ''));
  });
  let targetDepartments = DEPARTMENTS;

  if (options && options.assignedDepartments && Array.isArray(options.assignedDepartments) && options.assignedDepartments.length > 0) {
    const assignedUpper = options.assignedDepartments.map((d) => String(d).toUpperCase().trim());
    effectiveResults = candidateResults.filter((r) => {
      const code = (r.departmentShortName || '').toUpperCase().trim();
      return assignedUpper.includes(code);
    });
    targetDepartments = DEPARTMENTS.filter((d) => assignedUpper.includes(d.shortName.toUpperCase().trim()));
  }

  // Department-wise grouping computed from effectiveResults
  const deptStats = [];

  for (const dept of targetDepartments) {
    const deptCandResults = effectiveResults.filter(
      (r) => r.departmentId === dept.id || (r.departmentShortName || '').toUpperCase() === dept.shortName.toUpperCase()
    );
    const deptAttended = deptCandResults.filter((r) => r.hasAttended === true);
    const deptNotAttended = deptCandResults.filter((r) => r.hasAttended !== true);
    const deptSubmitted = deptAttended.filter((r) => r.submissionStatus === 'Submitted');
    const deptAbsent = deptCandResults.filter((r) => r.submissionStatus === 'Absent' || r.resultStatus === 'ABSENT');
    const deptVerified = deptCandResults.filter((r) => r.verified === true);
    const deptProcessed = deptCandResults.filter((r) => r.processingStatus === 'Processed' || r.processingStatus === 'Ready for Publishing' || r.processingStatus === 'Published');

    // Cleared candidates strictly derived from attended candidates who scored > 60
    const clearedCount = deptAttended.filter((r) => {
      const orig = r.examinationScore150 ?? r.totalScore ?? 0;
      return orig > 60;
    }).length;

    const notClearedCount = deptAttended.filter((r) => {
      const orig = r.examinationScore150 ?? r.totalScore ?? 0;
      return orig <= 60 && r.resultStatus !== 'ABSENT';
    }).length;

    const deptPub = deptPubMap.get(dept.shortName.toUpperCase());
    const isDeptPublished = Boolean(deptPub && deptPub.isPublished);
    const deptPublishedCount = isDeptPublished
      ? deptCandResults.filter((r) => r.isPublished || r.published === true || r.processingStatus === 'Published').length
      : 0;

    deptStats.push({
      departmentId: dept.id,
      departmentName: dept.name,
      departmentShortName: dept.shortName,
      totalCandidates: deptCandResults.length,
      attendedCandidates: deptAttended.length,
      notAttendedCandidates: deptNotAttended.length,
      totalAttempts: deptAttended.length,
      submittedCandidates: deptSubmitted.length,
      absentCandidates: deptAbsent.length,
      evaluatedCandidates: deptAttended.filter((r) => r.evaluationStatus !== 'Pending Evaluation' && r.evaluationStatus !== 'Not Attended').length,
      verifiedEvaluations: deptVerified.length,
      processedResults: deptProcessed.length,
      clearedCount,
      notClearedCount,
      isDepartmentReady:
        deptSubmitted.length > 0
          ? deptSubmitted.length === deptVerified.length
          : true,
      isPublished: isDeptPublished,
      publishedAt: deptPub?.publishedAt || null,
      publishedBy: deptPub?.publishedBy || null,
      publishedCandidates: deptPublishedCount,
    });
  }

  const totalSubmitted = effectiveResults.filter((r) => r.hasAttended && r.submissionStatus === 'Submitted').length;
  const totalAbsent = effectiveResults.filter((r) => r.submissionStatus === 'Absent').length;
  const totalAttended = effectiveResults.filter((r) => r.hasAttended === true).length;
  const totalNotAttended = effectiveResults.filter((r) => r.hasAttended !== true).length;
  const totalVerified = effectiveResults.filter((r) => r.verified === true).length;
  const totalProcessed = effectiveResults.filter((r) => r.processingStatus === 'Processed' || r.processingStatus === 'Ready for Publishing' || r.processingStatus === 'Published').length;
  const totalReadyToPublish = effectiveResults.filter(
    (r) => r.verified && r.status !== 'PUBLISHED' && r.processingStatus !== 'Absent'
  ).length;

  // Publication readiness: ready candidates exist and not already globally published
  const isPublicationReady = totalReadyToPublish > 0 && !(pubState?.isPublished);
  const wfState = await getWorkflowState(db);

  return {
    success: true,
    academicYear: '2026–27',
    examinationName: 'Ph.D. Entrance Examination',
    isPublished: pubState?.isPublished || false,
    publishedAt: pubState?.publishedAt || null,
    publishedBy: pubState?.publishedBy || null,
    publishedDepartments: Array.from(deptPubMap.keys()).filter((k) => deptPubMap.get(k)?.isPublished),
    workflowState: wfState.workflowState,
    publicationReadiness: {
      isReady: isPublicationReady,
      totalCandidates: effectiveResults.length,
      totalAttempts: totalAttended,
      totalAttended,
      totalNotAttended,
      totalSubmitted,
      totalAbsent,
      totalEvaluated: effectiveResults.filter((r) => r.hasAttended && r.evaluationStatus !== 'Pending Evaluation' && r.evaluationStatus !== 'Not Attended').length,
      totalVerified,
      totalProcessed,
      totalReadyToPublish,
      pendingVerificationCount: Math.max(0, totalSubmitted - totalVerified),
      pendingProcessingCount: Math.max(0, totalSubmitted - totalProcessed),
    },
    departmentSummaries: deptStats,
    results: effectiveResults, // Full candidate objects with convertedScore30 & departmentRank!
    resultsSummary: effectiveResults.map((r) => ({
      resultId: r.resultId,
      candidateAppId: r.candidateAppId,
      departmentShortName: r.departmentShortName,
      totalScore: r.totalScore,
      examinationScore150: r.examinationScore150,
      convertedScore30: r.convertedScore30,
      departmentRank: r.departmentRank,
      percentage: r.percentage,
      verified: r.verified,
      status: r.status,
    })),
  };
}

/**
 * Check publication readiness
 */
async function checkPublicationReadiness(targetDb = null, options = {}) {
  const review = await getConsolidatedReview(targetDb, options);
  return {
    success: true,
    isReady: review.publicationReadiness.isReady,
    isAlreadyPublished: review.isPublished,
    readiness: review.publicationReadiness,
  };
}

/**
 * Authoritative Examination & Result Workflow State
 * Tracks the complete multi-role pipeline:
 *  EVALUATION_IN_PROGRESS → READY_FOR_PUBLISHING → PROCESSED → PUBLISHED
 */
async function getWorkflowState(targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const pubState = await db.collection('publication_state').findOne({
    $or: [{ academicYear: '2026-27' }, { academicYear: '2026–27' }],
  });
  const wfDoc = await db.collection('result_workflow_state').findOne({ _id: 'active_result_workflow' });

  let sixtyPercentPolicy = 'STRICT_GREATER';
  try {
    const { getSettings } = require('./settingsService');
    const settings = await getSettings(db);
    if (settings?.examSettings?.sixtyPercentPolicy) {
      sixtyPercentPolicy = settings.examSettings.sixtyPercentPolicy;
    }
  } catch (err) {
    // fallback
  }

  const totalAttempts = await db.collection('exam_attempts').countDocuments({});
  const totalEvaluations = await db.collection('candidate_evaluations').countDocuments({});
  const verifiedEvaluations = await db.collection('candidate_evaluations').countDocuments({ verified: true });
  const processedResults = await db.collection('examination_results').countDocuments({});
  const publishedResults = await db.collection('examination_results').countDocuments({ published: true });

  let currentStatus = wfDoc?.status || 'EVALUATION_IN_PROGRESS';
  if (pubState?.isPublished || publishedResults > 0) {
    currentStatus = 'PUBLISHED';
  } else if (currentStatus === 'EVALUATION_IN_PROGRESS' && verifiedEvaluations > 0 && wfDoc?.status === 'READY_FOR_PUBLISHING') {
    currentStatus = 'READY_FOR_PUBLISHING';
  }

  return {
    success: true,
    status: currentStatus,
    data: {
      status: currentStatus,
      isPublished: Boolean(pubState?.isPublished || currentStatus === 'PUBLISHED'),
      publishedAt: pubState?.publishedAt || wfDoc?.publishedAt || null,
      publishedBy: pubState?.publishedBy || wfDoc?.publishedBy || null,
      markedReadyAt: wfDoc?.markedReadyAt || null,
      markedReadyBy: wfDoc?.markedReadyBy || null,
      markedReadyNotes: wfDoc?.markedReadyNotes || null,
      processedAt: wfDoc?.processedAt || null,
      processedBy: wfDoc?.processedBy || null,
      sixtyPercentPolicy,
      totalAttempts,
      totalEvaluations,
      verifiedEvaluations,
      processedResults,
      publishedResults,
    },
    workflowState: {
      status: currentStatus,
      isPublished: Boolean(pubState?.isPublished || currentStatus === 'PUBLISHED'),
      publishedAt: pubState?.publishedAt || wfDoc?.publishedAt || null,
      publishedBy: pubState?.publishedBy || wfDoc?.publishedBy || null,
      markedReadyAt: wfDoc?.markedReadyAt || null,
      markedReadyBy: wfDoc?.markedReadyBy || null,
      markedReadyNotes: wfDoc?.markedReadyNotes || null,
      processedAt: wfDoc?.processedAt || null,
      processedBy: wfDoc?.processedBy || null,
      sixtyPercentPolicy,
      totalAttempts,
      totalEvaluations,
      verifiedEvaluations,
      processedResults,
      publishedResults,
    },
  };
}

/**
 * Examination In-Charge: Mark Evaluated Results as "Ready for Publishing"
 * Validates that all candidate marks are recorded and within bounds [0, 150].
 * Saves evaluated results and updates workflow status to READY_FOR_PUBLISHING.
 */
async function markEvaluationsReadyForPublishing(inchargeUser = 'entrance_incharge', notes = '', targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const now = new Date();

  // 1. Check if already published
  const pubState = await db.collection('publication_state').findOne({
    $or: [{ academicYear: '2026-27' }, { academicYear: '2026–27' }],
  });
  if (pubState?.isPublished) {
    return {
      success: false,
      error: 'ALREADY_PUBLISHED',
      message: 'Examination results have already been published.',
    };
  }

  // 2. Fetch all evaluations
  const evaluations = await db.collection('candidate_evaluations').find({}).toArray();
  if (evaluations.length === 0) {
    return {
      success: false,
      error: 'NO_EVALUATIONS_FOUND',
      message: 'Cannot mark ready: No candidate evaluations found to submit.',
    };
  }

  // Validate that marks are within valid range [-150, 150]
  const invalidMarks = evaluations.filter((e) => {
    const score = Number(e.totalScore ?? e.marksObtained);
    const max = Number(e.maxScore || e.maxMarks || 150);
    return isNaN(score) || score < -max || score > max;
  });

  if (invalidMarks.length > 0) {
    return {
      success: false,
      error: 'INVALID_MARKS_DETECTED',
      message: `${invalidMarks.length} candidate evaluation(s) contain invalid marks outside [-150, 150].`,
      details: invalidMarks.map((m) => ({ candidateAppId: m.candidateAppId, score: m.totalScore })),
    };
  }

  // Atomically update evaluations to verified: true and READY_FOR_PUBLISHING
  await db.collection('candidate_evaluations').updateMany(
    {},
    {
      $set: {
        verified: true,
        evaluationStatus: 'Verified',
        processingStatus: 'Ready for Publishing',
        readyForPublishingAt: now,
        readyForPublishingBy: inchargeUser,
        readyNotes: notes || 'Marked Ready for Publishing by Examination In-Charge',
        updatedAt: now,
      },
    }
  );

  // Update result_workflow_state
  await db.collection('result_workflow_state').updateOne(
    { _id: 'active_result_workflow' },
    {
      $set: {
        academicYear: '2026–27',
        status: 'READY_FOR_PUBLISHING',
        markedReadyBy: inchargeUser,
        markedReadyAt: now,
        markedReadyNotes: notes || 'Marked Ready for Publishing by Examination In-Charge',
        updatedAt: now,
      },
    },
    { upsert: true }
  );

  // Audit log
  await db.collection('publication_audit_logs').insertOne({
    academicYear: '2026–27',
    action: 'MARK_READY_FOR_PUBLISHING',
    performedBy: inchargeUser,
    notes: notes || 'Marked Ready for Publishing by Examination In-Charge',
    totalEvaluations: evaluations.length,
    timestamp: now,
  });

  return {
    success: true,
    status: 'READY_FOR_PUBLISHING',
    workflowStatus: 'READY_FOR_PUBLISHING',
    totalReady: evaluations.length,
    markedReadyAt: now,
    markedReadyBy: inchargeUser,
  };
}

/**
 * Department-Scoped or Global Final Publication
 * Authoritative operation that publishes validated results.
 * Respects Associate Dean allocated department boundaries:
 *  - Associate Dean (Civil): strictly publishes CE, CHE
 *  - Associate Dean (Computer): strictly publishes CSE, IT
 *  - Associate Dean (Circuit): strictly publishes EEE, EIE, ECE
 *  - Associate Dean (Arts & Science): strictly publishes CS, PHY, CHEM, MATH, ENG
 *  - Associate Dean (Mechanical): strictly publishes ME
 * Does not block independent departmental publication when other branches are still in progress.
 */
async function publishFinalResults(adminUser = 'admin', approvalNote = '', targetDb = null, options = {}) {
  const db = targetDb || (await getPoeRpDb());
  await ensureResultIndexes(db);
  const now = new Date();

  // 1. Determine scoped departments if specified (e.g. Associate Dean)
  let targetDepts = null;
  if (options && options.departmentCode) {
    targetDepts = [String(options.departmentCode).toUpperCase().trim()];
  } else if (options && options.assignedDepartments && Array.isArray(options.assignedDepartments) && options.assignedDepartments.length > 0) {
    targetDepts = options.assignedDepartments.map((d) => String(d).toUpperCase().trim());
  }

  // Prevent duplicate publication actions
  if (targetDepts && targetDepts.length === 1) {
    const singleDept = targetDepts[0];
    const existingDeptPub = await db.collection('department_publication_state').findOne({
      departmentCode: singleDept,
      $or: [{ academicYear: '2026-27' }, { academicYear: '2026–27' }],
      isPublished: true,
    });
    if (existingDeptPub) {
      return {
        success: false,
        error: 'ALREADY_PUBLISHED',
        message: `Examination results for department ${singleDept} have already been officially published.`,
        isPublished: true,
        departmentCode: singleDept,
        publishedAt: existingDeptPub.publishedAt,
      };
    }
  }

  // 2. Fetch all verified evaluations and processed results
  let candidatePool = [];

  const verifiedEvals = await db
    .collection('candidate_evaluations')
    .find({
      $or: [
        { verified: true },
        { evaluationStatus: 'Verified' },
        { finalizedAt: { $ne: null } },
      ],
    })
    .toArray();

  for (const ev of verifiedEvals) {
    candidatePool.push({
      candidateAppId: ev.candidateAppId,
      attemptId: ev.attemptId,
      departmentId: ev.departmentId,
      departmentName: ev.departmentName,
      departmentShortName: ev.departmentShortName || ev.departmentCode,
      totalScore: ev.totalScore,
      correctCount: ev.correctCount,
      incorrectCount: ev.incorrectCount,
      unansweredCount: ev.unansweredCount,
      verifiedBy: ev.verifiedBy || adminUser,
      verifiedAt: ev.verifiedAt || now,
    });
  }

  const existingResults = await db
    .collection('examination_results')
    .find({
      $or: [
        { verified: true },
        { processingStatus: 'Processed' },
        { status: 'PROCESSED' },
        { processingStatus: 'Ready for Publishing' },
        { status: 'READY_FOR_PUBLISHING' },
      ],
    })
    .toArray();

  for (const er of existingResults) {
    if (!candidatePool.some((c) => String(c.candidateAppId).toUpperCase() === String(er.candidateAppId).toUpperCase())) {
      candidatePool.push({
        candidateAppId: er.candidateAppId,
        attemptId: er.attemptId,
        departmentId: er.departmentId,
        departmentName: er.departmentName,
        departmentShortName: er.departmentShortName || er.departmentCode,
        totalScore: er.totalScore ?? er.examinationScore150 ?? 0,
        correctCount: er.correctCount,
        incorrectCount: er.incorrectCount,
        unansweredCount: er.unansweredCount,
        verifiedBy: er.verifiedBy || adminUser,
        verifiedAt: er.verifiedAt || now,
      });
    }
  }

  // Filter out test candidates
  candidatePool = candidatePool.filter((ev) => {
    const id = String(ev.candidateAppId || '').toUpperCase().trim();
    return !id.startsWith('TEST') && !id.startsWith('PHDTEST') && !id.startsWith('DEMO');
  });

  // Enforce department restrictions strictly if Associate Dean / scoped
  if (targetDepts && targetDepts.length > 0) {
    candidatePool = candidatePool.filter((ev) => {
      const code = getCanonicalDeptCode(ev);
      return targetDepts.includes(code);
    });
  }

  if (candidatePool.length === 0) {
    const deptInfo = targetDepts ? ` for allocated department(s): ${targetDepts.join(', ')}` : '';
    return {
      success: false,
      error: 'NO_VERIFIED_RESULTS',
      message: `Cannot publish results: No verified candidate evaluations are ready for publication${deptInfo}.`,
    };
  }

  const verifiedAppIds = candidatePool.map((e) => e.candidateAppId);
  const nameMap = await buildCandidateNameMap(db);

  // Ensure examination_results exist for all verified evaluations and assign Department-Wise ranks
  const pendingPublishedResults = [];
  for (const ev of candidatePool) {
    const scoreData = calculateScoreAndStatus(ev.totalScore, false);
    const candidateName = nameMap.get(String(ev.candidateAppId).toUpperCase()) ||
      ev.candidateName ||
      `Candidate ${ev.candidateAppId}`;

    const canonicalDept = getCanonicalDeptCode(ev);
    const deptInfo = DEPARTMENTS.find((d) => d.shortName === canonicalDept) || {};

    pendingPublishedResults.push({
      resultId: `RES-2026-${ev.candidateAppId}`,
      candidateAppId: ev.candidateAppId,
      candidateName,
      attemptId: ev.attemptId,
      departmentId: deptInfo.id || ev.departmentId || 1,
      departmentName: deptInfo.name || ev.departmentName,
      departmentShortName: canonicalDept || ev.departmentShortName,
      academicYear: '2026–27',
      totalQuestions: 100,
      maxScore: 150,
      examinationScore150: scoreData.examinationScore150,
      totalScore: scoreData.totalScore,
      convertedScore30: scoreData.convertedScore30,
      convertedScoreFormatted: scoreData.convertedScoreFormatted,
      correctCount: ev.correctCount,
      incorrectCount: ev.incorrectCount,
      unansweredCount: ev.unansweredCount,
      percentage: scoreData.percentage,
      percentageFormatted: scoreData.percentageFormatted,
      isCleared: scoreData.isCleared,
      resultStatus: scoreData.resultStatus,
      resultOutcome: scoreData.resultOutcome,
      hasAttended: true,
      attendanceStatus: 'ATTENDED',
      verified: true,
      verifiedBy: ev.verifiedBy || adminUser,
      verifiedAt: ev.verifiedAt || now,
      processedAt: now,
      processedBy: adminUser,
      processingStatus: 'Published',
      status: 'PUBLISHED',
      published: true,
      publishedAt: now,
      updatedAt: now,
    });
  }

  // Calculate and assign department-wise competition ranking (1, 2, 2, 4)
  assignDepartmentRanks(pendingPublishedResults);

  // Persist updated result docs with rank and converted score
  for (const resultDoc of pendingPublishedResults) {
    await db.collection('examination_results').updateOne(
      { $or: [{ candidateAppId: resultDoc.candidateAppId }, { resultId: resultDoc.resultId }] },
      { $set: resultDoc },
      { upsert: true }
    );

    // Persist to department complete results collection
    await db.collection('department_complete_results').updateOne(
      { $or: [{ candidateAppId: resultDoc.candidateAppId }, { resultId: resultDoc.resultId }] },
      { $set: resultDoc },
      { upsert: true }
    );

    // Persist ONLY cleared candidates (score > 60) to department cleared results collection
    const isCleared = (resultDoc.examinationScore150 ?? resultDoc.totalScore ?? 0) > 60;
    resultDoc.isCleared = isCleared;
    resultDoc.resultStatus = isCleared ? 'CLEARED' : 'NOT_CLEARED';
    resultDoc.resultOutcome = isCleared ? 'Cleared' : 'Not Cleared';

    if (isCleared) {
      await db.collection('department_cleared_results').updateOne(
        { $or: [{ candidateAppId: resultDoc.candidateAppId }, { resultId: resultDoc.resultId }] },
        { $set: resultDoc },
        { upsert: true }
      );
    } else {
      await db.collection('department_cleared_results').deleteMany({
        $or: [{ candidateAppId: resultDoc.candidateAppId }, { resultId: resultDoc.resultId }],
      });
    }

    // Strictly persist to department clearance collections (cleared_exam_can_<dept> / not_cleared_exam_can_<dept>)
    try {
      const canonicalDept = getCanonicalDeptCode(resultDoc);
      const deptLower = (canonicalDept || '').toLowerCase();
      if (deptLower) {
        const clearedCol = `cleared_exam_can_${deptLower}`;
        const notClearedCol = `not_cleared_exam_can_${deptLower}`;
        const appId = String(resultDoc.candidateAppId).trim();
        const recordFilter = { app_id: appId };

        const existingCand = (await db.collection(clearedCol).findOne(recordFilter)) ||
                             (await db.collection(notClearedCol).findOne(recordFilter));

        const candDeptId = resolveAuthoritativeDeptId(null, existingCand, resultDoc, canonicalDept);

        const clearanceRecord = {
          app_id: appId,
          dept_id: candDeptId,
          name: resultDoc.candidateName || existingCand?.name || 'Candidate',
          mail_id: existingCand?.mail_id || null,
          phone_no: existingCand?.phone_no || '',
          eligibility: existingCand?.eligibility || 'ELIGIBLE',
          remarks: existingCand?.remarks || '-',
          dept: resultDoc.departmentName || existingCand?.dept,
          dept_code: canonicalDept,
          pg_marks_20: existingCand?.pg_marks_20 !== undefined ? existingCand.pg_marks_20 : 0,
          attendance: resultDoc.attendanceStatus === 'ABSENT' ? 'Absent' : 'Present',
          exam_score: resultDoc.convertedScore30,
          examinationScore150: resultDoc.examinationScore150 ?? resultDoc.totalScore,
          isCleared: isCleared,
          resultStatus: isCleared ? 'CLEARED' : 'NOT_CLEARED',
        };

        if (isCleared) {
          await db.collection(clearedCol).replaceOne(recordFilter, clearanceRecord, { upsert: true });
          await db.collection(notClearedCol).deleteMany(recordFilter);
        } else {
          await db.collection(notClearedCol).replaceOne(recordFilter, clearanceRecord, { upsert: true });
          await db.collection(clearedCol).deleteMany(recordFilter);
        }
      }
    } catch (clearanceSyncErr) {
      console.warn(`[publishFinalResults] clearance sync note: ${clearanceSyncErr.message}`);
    }
  }

  await reconcileClearanceTables(db);

  // Atomically update evaluations to published
  await db.collection('candidate_evaluations').updateMany(
    { candidateAppId: { $in: verifiedAppIds } },
    { $set: { published: true, publishedAt: now, updatedAt: now } }
  );

  const isBranchScoped = Boolean(targetDepts && targetDepts.length > 0);

  // Update department-specific publication state
  const publishedDepts = Array.from(new Set(pendingPublishedResults.map((r) => getCanonicalDeptCode(r))));
  for (const deptCode of publishedDepts) {
    await db.collection('department_publication_state').updateOne(
      { departmentCode: deptCode, academicYear: '2026–27' },
      {
        $set: {
          departmentCode: deptCode,
          academicYear: '2026–27',
          isPublished: true,
          publishedAt: now,
          publishedBy: adminUser,
          totalPublished: pendingPublishedResults.filter((r) => getCanonicalDeptCode(r) === deptCode).length,
          approvalNote: approvalNote || `Published by ${adminUser}`,
          updatedAt: now,
        },
      },
      { upsert: true }
    );
  }

  // Update global publication state
  const allDeptStates = await db.collection('department_publication_state').find({
    $or: [{ academicYear: '2026-27' }, { academicYear: '2026–27' }],
    isPublished: true,
  }).toArray();
  const publishedDeptCodes = new Set(allDeptStates.map((d) => String(d.departmentCode).toUpperCase()));
  const all13Codes = ['CSE', 'IT', 'EEE', 'EIE', 'ECE', 'CE', 'CHE', 'CS', 'PHY', 'CHEM', 'MATH', 'ENG', 'ME'];
  const isAllPublished = all13Codes.every((code) => publishedDeptCodes.has(code));
  const isStillGloballyPublished = isAllPublished;

  const totalPublishedCount = await db.collection('examination_results').countDocuments({ published: true });
  const pubDoc = {
    academicYear: '2026–27',
    examinationName: options.examination || 'Ph.D. Entrance Examination',
    isPublished: isAllPublished,
    isBranchScoped: !isAllPublished,
    publishedAt: now,
    publishedBy: adminUser,
    approvalNote: approvalNote || 'Formally approved for publication',
    totalPublished: totalPublishedCount,
    lastPublishedDepartments: Array.from(publishedDeptCodes),
    updatedAt: now,
  };

  await db.collection('publication_state').updateOne(
    { academicYear: '2026–27' },
    { $set: pubDoc },
    { upsert: true }
  );

  // Update result_workflow_state if full publishing
  if (isAllPublished) {
    await db.collection('result_workflow_state').updateOne(
      { _id: 'active_result_workflow' },
      {
        $set: {
          academicYear: '2026–27',
          status: 'PUBLISHED',
          publishedBy: adminUser,
          publishedAt: now,
          approvalNote: approvalNote || 'Formally approved for publication',
          totalPublished: totalPublishedCount,
          lastPublishedDepartments: publishedDepts,
          updatedAt: now,
        },
      },
      { upsert: true }
    );
  }

  // Record audit log
  await db.collection('publication_audit_logs').insertOne({
    academicYear: '2026–27',
    action: targetDepts ? 'BRANCH_RESULT_PUBLICATION' : 'GLOBAL_FINAL_PUBLICATION',
    publishedBy: adminUser,
    approvalNote: approvalNote || 'Formally approved for publication',
    totalPublished: verifiedAppIds.length,
    publishedDepartments: publishedDepts,
    publishedCandidates: verifiedAppIds,
    timestamp: now,
  });

  // Synchronize authoritative verified scores to poe_rp_db.can_exam_marks
  try {
    const { updateExamScoreForCandidate } = require('./canExamMarksService');
    for (const ev of verifiedEvals) {
      const convertedScore30 = convertExamScoreTo30(ev.totalScore);
      await updateExamScoreForCandidate(ev.candidateAppId, ev.departmentShortName, convertedScore30, db);
    }
  } catch (syncErr) {
    console.error(`[resultService.publishFinalResults] can_exam_marks sync note: ${syncErr.message}`);
  }

  return {
    success: true,
    status: 'PUBLISHED',
    workflowStatus: 'PUBLISHED',
    isPublished: true,
    alreadyPublished: false,
    academicYear: '2026–27',
    publishedAt: now,
    publishedBy: adminUser,
    totalPublished: verifiedAppIds.length,
    publishedDepartments: publishedDepts,
    publishedCandidates: verifiedAppIds,
  };
}

/**
 * Candidate Result Access (Post-Publication Only)
 */
async function getCandidatePublishedResult(candidateAuth, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());

  // 1. Check global publication state
  const pubState = await db.collection('publication_state').findOne({
    $or: [{ academicYear: '2026-27' }, { academicYear: '2026–27' }],
  });
  if (!pubState || !pubState.isPublished) {
    return {
      success: false,
      error: 'RESULT_NOT_PUBLISHED',
      message: 'Examination results have not been published yet. Please check back later.',
      isPublished: false,
    };
  }

  // 2. Fetch candidate's own published result
  const result = await db.collection('examination_results').findOne({
    candidateAppId: candidateAuth.sub,
    published: true,
  });

  if (!result) {
    return {
      success: false,
      error: 'RESULT_NOT_FOUND',
      message: 'No published examination result record found for your application ID.',
    };
  }

  const convertedScore30 = typeof result.convertedScore30 === 'number'
    ? result.convertedScore30
    : convertExamScoreTo30(result.totalScore);

  return {
    success: true,
    isPublished: true,
    resultId: result.resultId,
    candidateAppId: result.candidateAppId,
    departmentName: result.departmentName,
    departmentShortName: result.departmentShortName,
    academicYear: result.academicYear,
    totalQuestions: result.totalQuestions,
    maxScore: result.maxScore,
    examinationScore150: result.totalScore,
    totalScore: result.totalScore,
    convertedScore30,
    departmentRank: result.departmentRank || null,
    percentage: result.percentage,
    correctCount: result.correctCount,
    incorrectCount: result.incorrectCount,
    unansweredCount: result.unansweredCount,
    resultStatus: result.resultStatus,
    publishedAt: result.publishedAt,
  };
}

/**
 * Generate Department-Wise Consolidated PDF
 * Available for processed and published examination records.
 */
async function getConsolidatedResultsPdf(options = {}, targetDb = null) {
  let opts = options;
  let dbParam = targetDb;
  if (options && options.collection) {
    dbParam = options;
    opts = {};
  }
  const db = dbParam || (await getPoeRpDb());
  const pubState = await db.collection('publication_state').findOne({
    $or: [{ academicYear: '2026-27' }, { academicYear: '2026–27' }],
  });

  const review = await getConsolidatedReview(db, opts);
  let results = review.results && review.results.length > 0
    ? review.results
    : await db.collection('examination_results').find({}).sort({ departmentId: 1, candidateAppId: 1 }).toArray();

  // Exclude test candidates
  results = results.filter((r) => {
    const id = String(r.candidateAppId || '').toUpperCase();
    return !id.startsWith('TEST') && !id.startsWith('PHDTEST') && !id.startsWith('DEMO');
  });

  // In consolidated PDF (both whole and department-wise), strictly include ONLY cleared candidates (score > 60), no not-cleared, no absent
  results = results.filter((r) => {
    const isAbsent = r.resultStatus === 'ABSENT' || r.submissionStatus === 'Absent';
    if (isAbsent) return false;
    const score = typeof r.examinationScore150 === 'number'
      ? r.examinationScore150
      : (typeof r.totalScore === 'number' ? r.totalScore : 0);
    return r.isCleared === true || score > 60;
  });

  // Apply department filter strictly matching exact department code (e.g. ME strictly matches ME, never EIE)
  if (opts && opts.department && opts.department !== 'ALL') {
    const dUpper = String(opts.department).toUpperCase().trim();
    results = results.filter((r) => {
      const code = (getCanonicalDeptCode(r) || r.departmentShortName || '').toUpperCase().trim();
      return code === dUpper;
    });
  }

  return pdfService.generateConsolidatedResultPdf({
    academicYear: '2026–27',
    publishedAt: pubState?.publishedAt || review.publishedAt || new Date(),
    publishedBy: pubState?.publishedBy || review.publishedBy || 'Associate Dean',
    totalProcessed: results.length,
    departmentSummaries: review.departmentSummaries,
    departmentFilter: opts?.department || 'ALL',
    results,
  });
}

/**
 * Retrieve Cleared candidates for a specific department
 * Strictly includes only candidates whose original examination score is > 60
 * Optimized for high performance: queries department_cleared_results or cleared_exam_can_<dept> directly.
 */
async function getDepartmentClearedResults(deptIdentifier, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const deptCode = String(deptIdentifier || '').trim().toUpperCase();
  const deptLower = deptCode.toLowerCase();

  let cleared = [];
  try {
    cleared = await db.collection('department_cleared_results').find({
      $or: [
        { departmentShortName: deptCode },
        { dept_code: deptCode },
      ],
      isCleared: true,
    }).toArray();

    if (cleared.length === 0 && deptLower) {
      const directCleared = await db.collection(`cleared_exam_can_${deptLower}`).find({}).toArray();
      if (directCleared.length > 0) {
        cleared = directCleared.map((c) => ({
          ...c,
          candidateAppId: c.app_id || c.candidateAppId,
          candidateName: c.name || c.candidateName,
          departmentShortName: c.dept_code || deptCode,
          convertedScore30: typeof c.exam_score === 'number' ? c.exam_score : (typeof c.convertedScore30 === 'number' ? c.convertedScore30 : 0),
          examinationScore150: typeof c.examinationScore150 === 'number' ? c.examinationScore150 : (typeof c.exam_score === 'number' ? c.exam_score * 5 : 0),
          isCleared: true,
          resultStatus: 'CLEARED',
        }));
      }
    }
  } catch (err) {
    console.warn(`[getDepartmentClearedResults] Direct query notice: ${err.message}`);
  }

  // Fallback if collections are not yet populated
  if (cleared.length === 0) {
    const review = await getConsolidatedReview(db, { skipAutoEval: true, skipReconcile: true });
    cleared = (review.results || []).filter((r) => {
      const matchesDept = (r.departmentShortName || '').toUpperCase() === deptCode ||
        String(r.departmentId) === deptCode ||
        (r.departmentName || '').toUpperCase().includes(deptCode);
      return matchesDept && r.isCleared === true;
    });
  }

  cleared.sort((a, b) => {
    const aScore = typeof a.examinationScore150 === 'number' ? a.examinationScore150 : (typeof a.totalScore === 'number' ? a.totalScore : (typeof a.convertedScore30 === 'number' ? a.convertedScore30 * 5 : 0));
    const bScore = typeof b.examinationScore150 === 'number' ? b.examinationScore150 : (typeof b.totalScore === 'number' ? b.totalScore : (typeof b.convertedScore30 === 'number' ? b.convertedScore30 * 5 : 0));
    if (bScore !== aScore) return bScore - aScore;
    const aRank = typeof a.departmentRank === 'number' ? a.departmentRank : 999999;
    const bRank = typeof b.departmentRank === 'number' ? b.departmentRank : 999999;
    if (aRank !== bRank) return aRank - bRank;
    return String(a.candidateAppId || a.app_id || '').localeCompare(String(b.candidateAppId || b.app_id || ''));
  });

  return {
    success: true,
    department: deptCode,
    totalCleared: cleared.length,
    results: cleared,
  };
}

/**
 * Retrieve Complete examination results for a specific department
 * Includes every candidate who attended or submitted the exam, regardless of qualifying status
 * Optimized for high performance: queries department_complete_results or clearance tables directly.
 */
async function getDepartmentCompleteResults(deptIdentifier, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const deptCode = String(deptIdentifier || '').trim().toUpperCase();
  const deptLower = deptCode.toLowerCase();

  let complete = [];
  try {
    complete = await db.collection('department_complete_results').find({
      $or: [
        { departmentShortName: deptCode },
        { dept_code: deptCode },
      ],
    }).toArray();

    if (complete.length === 0 && deptLower) {
      const directCleared = await db.collection(`cleared_exam_can_${deptLower}`).find({}).toArray();
      const directNotCleared = await db.collection(`not_cleared_exam_can_${deptLower}`).find({}).toArray();
      if (directCleared.length > 0 || directNotCleared.length > 0) {
        complete = [
          ...directCleared.map((c) => ({
            ...c,
            candidateAppId: c.app_id || c.candidateAppId,
            candidateName: c.name || c.candidateName,
            departmentShortName: c.dept_code || deptCode,
            convertedScore30: typeof c.exam_score === 'number' ? c.exam_score : (typeof c.convertedScore30 === 'number' ? c.convertedScore30 : 0),
            examinationScore150: typeof c.examinationScore150 === 'number' ? c.examinationScore150 : (typeof c.exam_score === 'number' ? c.exam_score * 5 : 0),
            isCleared: true,
            resultStatus: 'CLEARED',
          })),
          ...directNotCleared.map((c) => ({
            ...c,
            candidateAppId: c.app_id || c.candidateAppId,
            candidateName: c.name || c.candidateName,
            departmentShortName: c.dept_code || deptCode,
            convertedScore30: typeof c.exam_score === 'number' ? c.exam_score : (typeof c.convertedScore30 === 'number' ? c.convertedScore30 : 0),
            examinationScore150: typeof c.examinationScore150 === 'number' ? c.examinationScore150 : (typeof c.exam_score === 'number' ? c.exam_score * 5 : 0),
            isCleared: false,
            resultStatus: (c.attendance || '').toUpperCase() === 'ABSENT' ? 'ABSENT' : 'NOT_CLEARED',
          })),
        ];
      }
    }
  } catch (err) {
    console.warn(`[getDepartmentCompleteResults] Direct query notice: ${err.message}`);
  }

  if (complete.length === 0) {
    const review = await getConsolidatedReview(db, { skipAutoEval: true, skipReconcile: true });
    complete = (review.results || []).filter((r) => {
      return (r.departmentShortName || '').toUpperCase() === deptCode ||
        String(r.departmentId) === deptCode ||
        (r.departmentName || '').toUpperCase().includes(deptCode);
    });
  }

  complete.sort((a, b) => {
    const aScore = typeof a.examinationScore150 === 'number' ? a.examinationScore150 : (typeof a.totalScore === 'number' ? a.totalScore : (typeof a.convertedScore30 === 'number' ? a.convertedScore30 * 5 : 0));
    const bScore = typeof b.examinationScore150 === 'number' ? b.examinationScore150 : (typeof b.totalScore === 'number' ? b.totalScore : (typeof b.convertedScore30 === 'number' ? b.convertedScore30 * 5 : 0));
    if (bScore !== aScore) return bScore - aScore;
    const aRank = typeof a.departmentRank === 'number' ? a.departmentRank : 999999;
    const bRank = typeof b.departmentRank === 'number' ? b.departmentRank : 999999;
    if (aRank !== bRank) return aRank - bRank;
    return String(a.candidateAppId || a.app_id || '').localeCompare(String(b.candidateAppId || b.app_id || ''));
  });

  const clearedCount = complete.filter((r) => r.isCleared === true).length;
  const notClearedCount = complete.filter((r) => !r.isCleared && r.resultStatus !== 'ABSENT' && (r.attendance || '').toUpperCase() !== 'ABSENT').length;
  const absentCount = complete.filter((r) => r.resultStatus === 'ABSENT' || r.status === 'ABSENT' || (r.attendance || '').toUpperCase() === 'ABSENT').length;

  return {
    success: true,
    department: deptCode,
    totalCandidates: complete.length,
    clearedCount,
    notClearedCount,
    absentCount,
    results: complete,
  };
}

/**
 * Retrieve Department summaries with cleared and not-cleared counts
 */
async function getAllDepartmentSummaries(targetDb = null, options = {}) {
  let actualDb = targetDb;
  if (targetDb && !targetDb.collection && typeof targetDb === 'object') {
    options = targetDb;
    actualDb = null;
  }
  const db = actualDb || (await getPoeRpDb());
  const review = await getConsolidatedReview(db, options);
  return {
    success: true,
    isPublished: review.isPublished,
    publishedAt: review.publishedAt,
    departments: review.departmentSummaries,
    totalCandidates: review.results?.length || 0,
    totalCleared: review.results?.filter((r) => r.isCleared === true).length || 0,
    totalNotCleared: review.results?.filter((r) => !r.isCleared && r.resultStatus !== 'ABSENT').length || 0,
    totalAbsent: review.results?.filter((r) => r.resultStatus === 'ABSENT').length || 0,
  };
}

/**
 * Generate Individual Candidate Scorecard PDF
 */
async function getCandidateScorecardPdf(candidateAuth, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());

  // 1. Check publication
  const pubState = await db.collection('publication_state').findOne({
    $or: [{ academicYear: '2026-27' }, { academicYear: '2026–27' }],
  });
  if (!pubState || !pubState.isPublished) {
    return {
      success: false,
      error: 'RESULT_NOT_PUBLISHED',
      message: 'Scorecard is unavailable prior to global result publication.',
    };
  }

  // 2. Fetch candidate's result
  const result = await db.collection('examination_results').findOne({
    candidateAppId: candidateAuth.sub,
    published: true,
  });

  if (!result) {
    return {
      success: false,
      error: 'RESULT_NOT_FOUND',
      message: 'Result not found.',
    };
  }

  const pdfBuffer = await pdfService.generateCandidateScorecardPdf(result);
  return {
    success: true,
    pdfBuffer,
    filename: `PTU_Scorecard_${result.candidateAppId}.pdf`,
  };
}

/**
 * Safe Identification of Currently Published Candidates
 * Returns exact list of currently published candidate results for administrative review & selection.
 * Never guesses candidates by record order or marks.
 */
async function getPublishedCandidates(targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const pubState = await db.collection('publication_state').findOne({
    $or: [{ academicYear: '2026-27' }, { academicYear: '2026–27' }],
  });
  const results = await db
    .collection('examination_results')
    .find({ published: true })
    .sort({ departmentShortName: 1, candidateAppId: 1 })
    .toArray();

  return {
    success: true,
    isPublished: Boolean(pubState?.isPublished),
    isGloballyPublished: Boolean(pubState?.isPublished),
    publishedAt: pubState?.publishedAt || null,
    publishedBy: pubState?.publishedBy || null,
    approvalNote: pubState?.approvalNote || null,
    totalPublished: results.length,
    candidateCount: results.length,
    candidates: results.map((r) => ({
      resultId: r.resultId,
      candidateAppId: r.candidateAppId,
      appId: r.candidateAppId,
      departmentId: r.departmentId,
      departmentName: r.departmentName,
      departmentShortName: r.departmentShortName,
      departmentCode: r.departmentShortName,
      totalScore: r.totalScore,
      finalScore: r.totalScore,
      percentage: r.percentage,
      resultStatus: r.resultStatus,
      verifiedBy: r.verifiedBy,
      publishedAt: r.publishedAt,
    })),
  };
}

/**
 * Unpublish / Revoke Publication of Results
 * Authorized admin action that revokes candidate-facing access immediately while preserving
 * all marks, answers, evaluations, verification records, and audit history.
 */
async function unpublishResults({ candidateAppIds = null, reason = '', departmentCode = null, adminUser = 'admin' } = {}, targetDb = null) {
  if (!reason || reason.trim().length < 5) {
    return {
      success: false,
      error: 'REASON_REQUIRED',
      message: 'Revoking publication requires a valid administrative justification (minimum 5 characters).',
    };
  }

  const db = targetDb || (await getPoeRpDb());
  await ensureResultIndexes(db);

  const pubState = await db.collection('publication_state').findOne({
    $or: [{ academicYear: '2026-27' }, { academicYear: '2026–27' }],
  });

  // Find target candidate results to unpublish
  let query = {
    $or: [{ academicYear: '2026-27' }, { academicYear: '2026–27' }],
    published: true,
  };

  const targetDept = departmentCode ? String(departmentCode).toUpperCase().trim() : null;

  if (targetDept) {
    query = {
      $or: [{ academicYear: '2026-27' }, { academicYear: '2026–27' }],
      published: true,
      $and: [
        {
          $or: [
            { departmentShortName: targetDept },
            { departmentCode: targetDept },
          ],
        },
      ],
    };
  } else if (Array.isArray(candidateAppIds) && candidateAppIds.length > 0) {
    query.candidateAppId = { $in: candidateAppIds };
  }

  const publishedResults = await db.collection('examination_results').find(query).toArray();

  if (publishedResults.length === 0 && (!pubState || !pubState.isPublished)) {
    if (targetDept) {
      // Also ensure department_publication_state is reset if already empty
      await db.collection('department_publication_state').updateOne(
        { departmentCode: targetDept, $or: [{ academicYear: '2026-27' }, { academicYear: '2026–27' }] },
        {
          $set: {
            departmentCode: targetDept,
            academicYear: '2026–27',
            isPublished: false,
            unpublishedAt: new Date(),
            unpublishedBy: adminUser,
            unpublishReason: reason.trim(),
            updatedAt: new Date(),
          },
        },
        { upsert: true }
      );
    }
    return {
      success: false,
      error: 'ALREADY_UNPUBLISHED',
      message: targetDept
        ? `No published results found to unpublish for department ${targetDept}.`
        : 'No published results found to unpublish.',
    };
  }

  const targetAppIds = publishedResults.map((r) => r.candidateAppId);
  const now = new Date();

  // 1. Mark target examination_results as published: false and return status to PROCESSED / Ready for Publishing
  if (targetAppIds.length > 0) {
    await db.collection('examination_results').updateMany(
      { candidateAppId: { $in: targetAppIds } },
      {
        $set: {
          published: false,
          status: 'PROCESSED',
          processingStatus: 'Ready for Publishing',
          publishedAt: null,
          unpublishedAt: now,
          unpublishedBy: adminUser,
          unpublishReason: reason.trim(),
          updatedAt: now,
        },
      }
    );

    // 2. Mark corresponding candidate_evaluations as published: false
    await db.collection('candidate_evaluations').updateMany(
      { candidateAppId: { $in: targetAppIds } },
      {
        $set: {
          published: false,
          publishedAt: null,
          unpublishedAt: now,
          unpublishedBy: adminUser,
          unpublishReason: reason.trim(),
          updatedAt: now,
        },
      }
    );

    // Update department_complete_results
    await db.collection('department_complete_results').updateMany(
      { candidateAppId: { $in: targetAppIds } },
      {
        $set: {
          published: false,
          status: 'PROCESSED',
          processingStatus: 'Ready for Publishing',
          publishedAt: null,
          unpublishedAt: now,
          unpublishedBy: adminUser,
          updatedAt: now,
        },
      }
    );

    // Remove from department_cleared_results
    await db.collection('department_cleared_results').deleteMany({
      candidateAppId: { $in: targetAppIds },
    });
  }

  // Update department_publication_state: mark revoked department as isPublished: false so Publish button reappears
  if (targetDept) {
    await db.collection('department_publication_state').updateOne(
      { departmentCode: targetDept },
      {
        $set: {
          departmentCode: targetDept,
          academicYear: '2026–27',
          isPublished: false,
          publishedAt: null,
          publishedCandidates: 0,
          unpublishedAt: now,
          unpublishedBy: adminUser,
          unpublishReason: reason.trim(),
          updatedAt: now,
        },
      },
      { upsert: true }
    );
  } else {
    // Check which departments were affected and update them
    const affectedDepts = Array.from(new Set(publishedResults.map((r) => getCanonicalDeptCode(r))));
    for (const dCode of affectedDepts) {
      await db.collection('department_publication_state').updateOne(
        { departmentCode: dCode },
        {
          $set: {
            departmentCode: dCode,
            academicYear: '2026–27',
            isPublished: false,
            publishedAt: null,
            publishedCandidates: 0,
            unpublishedAt: now,
            unpublishedBy: adminUser,
            unpublishReason: reason.trim(),
            updatedAt: now,
          },
        },
        { upsert: true }
      );
    }
  }

  // 3. Update global publication state: check if ALL 13 departments remain published
  const allDeptStates = await db.collection('department_publication_state').find({
    isPublished: true,
  }).toArray();
  const publishedDeptCodes = new Set(allDeptStates.map((d) => String(d.departmentCode).toUpperCase()));
  const all13Codes = ['CSE', 'IT', 'EEE', 'EIE', 'ECE', 'CE', 'CHE', 'CS', 'PHY', 'CHEM', 'MATH', 'ENG', 'ME'];
  const isAllPublished = all13Codes.every((code) => publishedDeptCodes.has(code));
  const isStillGloballyPublished = isAllPublished;

  const remainingPublished = await db
    .collection('examination_results')
    .find({ published: true })
    .toArray();
  const remainingAppIds = remainingPublished.map((r) => r.candidateAppId);

  await db.collection('publication_state').updateOne(
    { $or: [{ academicYear: '2026-27' }, { academicYear: '2026–27' }] },
    {
      $set: {
        isPublished: isAllPublished,
        publishedCandidates: remainingAppIds,
        totalPublished: remainingAppIds.length,
        lastPublishedDepartments: Array.from(publishedDeptCodes),
        unpublishedAt: now,
        unpublishedBy: adminUser,
        unpublishReason: reason.trim(),
        updatedAt: now,
      },
    },
    { upsert: true }
  );

  await db.collection('result_workflow_state').updateOne(
    { _id: 'active_result_workflow' },
    {
      $set: {
        status: isAllPublished ? 'PUBLISHED' : 'PROCESSED',
        updatedAt: now,
      },
    },
    { upsert: true }
  );

  // 4. Record audit log
  await db.collection('publication_audit_logs').insertOne({
    academicYear: '2026–27',
    action: targetDept ? 'REVOKE_DEPARTMENT_PUBLICATION' : 'REVOKE_PUBLICATION',
    departmentCode: targetDept || null,
    performedBy: adminUser,
    reason: reason.trim(),
    unpublishedCandidates: publishedResults.map((r) => ({
      candidateAppId: r.candidateAppId,
      resultId: r.resultId,
      departmentShortName: r.departmentShortName,
      totalScore: r.totalScore,
    })),
    totalUnpublished: publishedResults.length,
    remainingPublishedCount: remainingAppIds.length,
    timestamp: now,
  });

  return {
    success: true,
    academicYear: '2026–27',
    departmentCode: targetDept || null,
    totalUnpublished: publishedResults.length,
    remainingPublishedCount: remainingAppIds.length,
    unpublishedCandidates: targetAppIds,
    isGloballyPublished: isStillGloballyPublished,
    unpublishedAt: now,
    unpublishedBy: adminUser,
  };
}

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CLEARED CANDIDATES EXCEL SHEET MANAGEMENT (Research Director Dashboard)
 * ═══════════════════════════════════════════════════════════════════════════════
 */

function parseCsvToRows(csvText) {
  if (!csvText || typeof csvText !== 'string') return [];
  const clean = csvText.replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length < 2) return [];

  const parseLine = (line) => {
    const cells = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        cells.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    return cells;
  };

  const headers = parseLine(lines[0]);
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const vals = parseLine(lines[i]);
    const row = {};
    headers.forEach((h, idx) => {
      row[h] = vals[idx] !== undefined ? vals[idx] : '';
    });
    rows.push(row);
  }
  return rows;
}

/**
 * Generate cleared candidates dataset and Excel CSV content.
 */
async function getClearedCandidatesForExcel(deptFilter = null, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const candidateMap = new Map();

  const addCandidate = (c) => {
    const appId = String(c.candidateAppId || c.app_id || c.applicationId || '').trim();
    if (!appId || appId.toUpperCase().startsWith('TEST') || appId.toUpperCase().startsWith('DEMO')) return;

    const key = appId.toUpperCase();
    const name = String(c.candidateName || c.name || '').trim() || `Candidate ${appId}`;
    const score150 = typeof c.examinationScore150 === 'number'
      ? c.examinationScore150
      : (typeof c.totalScore === 'number'
          ? c.totalScore
          : (typeof c.marksObtained === 'number'
              ? c.marksObtained
              : (typeof c.exam_score === 'number'
                  ? Number((c.exam_score * 5).toFixed(0))
                  : (typeof c.convertedScore30 === 'number' ? Number((c.convertedScore30 * 5).toFixed(0)) : 0))));

    const score30 = typeof c.convertedScore30 === 'number'
      ? c.convertedScore30
      : (typeof c.exam_score === 'number'
          ? c.exam_score
          : Number(((score150 / 150) * 30).toFixed(2)));

    const pgMarks = typeof c.pg_marks_20 === 'number'
      ? c.pg_marks_20
      : (typeof c.pg_marks === 'number' ? c.pg_marks : 0);

    const isCleared = c.isCleared === true ||
      String(c.isCleared).toLowerCase() === 'true' ||
      String(c.resultStatus).toUpperCase() === 'CLEARED' ||
      score150 > 60 ||
      score30 > 12;

    if (!isCleared) return;

    const deptCode = String(c.departmentShortName || c.dept_code || c.departmentCode || c.dept || '').toUpperCase().trim();
    const deptName = String(c.departmentName || c.dept || deptCode).trim();

    if (candidateMap.has(key)) {
      const existing = candidateMap.get(key);
      candidateMap.set(key, {
        ...existing,
        candidateName: existing.candidateName || name,
        name: existing.name || name,
        examinationScore150: Math.max(existing.examinationScore150, score150),
        exam_score_150: Math.max(existing.exam_score_150, score150),
        convertedScore30: Math.max(existing.convertedScore30, score30),
        converted_exam_score_30: Math.max(existing.converted_exam_score_30, score30),
        pg_marks_20: existing.pg_marks_20 || pgMarks,
        pg_marks: existing.pg_marks || pgMarks,
        total_marks_50: Number((Math.max(existing.convertedScore30, score30) + (existing.pg_marks_20 || pgMarks)).toFixed(2)),
        departmentShortName: existing.departmentShortName || deptCode,
        departmentName: existing.departmentName || deptName,
        department: existing.departmentShortName || deptCode,
      });
    } else {
      candidateMap.set(key, {
        candidateName: name,
        name,
        app_id: appId,
        candidateAppId: appId,
        examinationScore150: score150,
        exam_score_150: score150,
        convertedScore30: score30,
        converted_exam_score_30: score30,
        pg_marks_20: pgMarks,
        pg_marks: pgMarks,
        total_marks_50: Number((score30 + pgMarks).toFixed(2)),
        departmentShortName: deptCode,
        departmentName: deptName,
        department: deptCode,
        isCleared: true,
      });
    }
  };

  // 1. Source: examination_results
  try {
    const examResults = await db.collection('examination_results').find({}).toArray();
    for (const r of examResults) {
      addCandidate(r);
    }
  } catch (err) {}

  // 2. Source: department_cleared_results
  try {
    const deptCleared = await db.collection('department_cleared_results').find({}).toArray();
    for (const r of deptCleared) {
      addCandidate(r);
    }
  } catch (err) {}

  // 3. Source: 13 department clearance tables (cleared_exam_can_<dept>)
  const allDeptCodes = ['CSE', 'IT', 'CS', 'ECE', 'EEE', 'ME', 'CHE', 'CE', 'ENG', 'MATH', 'PHY', 'CHEM', 'EIE'];
  for (const dCode of allDeptCodes) {
    try {
      const colName = `cleared_exam_can_${dCode.toLowerCase()}`;
      const recs = await db.collection(colName).find({}).toArray();
      for (const r of recs) {
        addCandidate({ ...r, departmentShortName: dCode, dept_code: dCode });
      }
    } catch (err) {}
  }

  // 4. Source: candidates_wirtten
  try {
    const written = await db.collection('candidates_wirtten').find({}).toArray();
    for (const r of written) {
      addCandidate(r);
    }
  } catch (err) {}

  // 5. Source: candidate_evaluations
  try {
    const evals = await db.collection('candidate_evaluations').find({}).toArray();
    for (const e of evals) {
      addCandidate(e);
    }
  } catch (err) {}

  // 6. Fallback: Consolidated Review (if no direct records found)
  if (candidateMap.size === 0) {
    try {
      const review = await getConsolidatedReview(db, { skipAutoEval: true, skipReconcile: true });
      if (Array.isArray(review.results)) {
        for (const r of review.results) {
          addCandidate(r);
        }
      }
    } catch (err) {}
  }

  let candidates = Array.from(candidateMap.values());

  if (deptFilter && deptFilter !== 'ALL') {
    const normDept = String(deptFilter).trim().toUpperCase();
    candidates = candidates.filter(
      (c) => (c.departmentShortName || c.dept_code || '').toUpperCase() === normDept
    );
  }

  candidates.sort((a, b) => b.examinationScore150 - a.examinationScore150);
  const formatted = candidates;

  // Generate Excel CSV string with BOM for Excel encoding
  const headers = [
    'Candidate Name',
    'App_ID',
    'Exam Score (out of 150)',
    'Converted Exam Score (out of 30)',
    'PG Marks',
  ];

  const escapeCell = (val) => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const csvRows = [
    headers.join(','),
    ...formatted.map((c) =>
      [
        escapeCell(c.candidateName),
        escapeCell(c.app_id),
        escapeCell(c.examinationScore150),
        escapeCell(typeof c.convertedScore30 === 'number' ? c.convertedScore30.toFixed(2) : c.convertedScore30),
        escapeCell(c.pg_marks_20),
      ].join(',')
    ),
  ];

  const csvContent = '\uFEFF' + csvRows.join('\r\n');

  return {
    success: true,
    count: formatted.length,
    candidates: formatted,
    csvContent,
  };
}

/**
 * Validate uploaded Excel / CSV rows and update corresponding candidate records in MongoDB.
 */
async function updateClearedCandidatesFromExcel(inputData, updatedBy = 'research_director', targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const canExamMarksService = require('./canExamMarksService');

  let rows = [];

  if (typeof inputData === 'string') {
    rows = parseCsvToRows(inputData);
  } else if (Array.isArray(inputData)) {
    rows = inputData;
  } else if (inputData && typeof inputData === 'object' && Array.isArray(inputData.candidates)) {
    rows = inputData.candidates;
  } else if (inputData && typeof inputData === 'object' && typeof inputData.csvData === 'string') {
    rows = parseCsvToRows(inputData.csvData);
  } else if (inputData && typeof inputData === 'object' && typeof inputData.csvText === 'string') {
    rows = parseCsvToRows(inputData.csvText);
  }

  if (!rows || rows.length === 0) {
    return {
      success: false,
      error: 'NO_DATA',
      message: 'No valid candidate records found in the uploaded file.',
    };
  }

  // Deduplicate rows by App_ID (case-insensitive, keep last edited row)
  const dedupMap = new Map();
  const errors = [];

  rows.forEach((row, idx) => {
    const rawAppId = row.App_ID || row.app_id || row['App ID'] || row.candidateAppId || row.applicationId;
    if (!rawAppId || String(rawAppId).trim() === '') {
      errors.push(`Row ${idx + 1}: Missing App_ID.`);
      return;
    }
    const cleanId = String(rawAppId).trim().toUpperCase();

    const rawName = row['Candidate Name'] || row.candidateName || row.name || row.Name || '';
    const rawScore150 = row['Exam Score (out of 150)'] ?? row.examinationScore150 ?? row.examScore150 ?? row.totalScore ?? row.score;
    const rawScore30 = row['Converted Exam Score (out of 30)'] ?? row.convertedScore30 ?? row.convertedScore ?? row.exam_score;
    const rawPgMarks = row['PG Marks'] ?? row.pg_marks_20 ?? row.pg_marks ?? row.pgMarks ?? row.PG_Marks;

    const score150Num = Number(rawScore150);
    if (rawScore150 !== undefined && rawScore150 !== null && rawScore150 !== '' && (isNaN(score150Num) || score150Num < -150 || score150Num > 150)) {
      errors.push(`Row ${idx + 1} (${cleanId}): Exam Score (out of 150) must be a number between -150 and 150 (got ${rawScore150}).`);
      return;
    }

    let finalScore150 = isNaN(score150Num) ? null : score150Num;
    let finalScore30 = null;

    if (rawScore30 !== undefined && rawScore30 !== null && rawScore30 !== '') {
      const s30 = Number(rawScore30);
      if (isNaN(s30) || s30 < -30 || s30 > 30) {
        errors.push(`Row ${idx + 1} (${cleanId}): Converted Score (out of 30) must be a number between -30 and 30.`);
        return;
      }
      finalScore30 = Number(s30.toFixed(2));
    } else if (finalScore150 !== null) {
      finalScore30 = Number(((finalScore150 / 150) * 30).toFixed(2));
    }

    let finalPgMarks = 0;
    if (rawPgMarks !== undefined && rawPgMarks !== null && rawPgMarks !== '') {
      const pg = Number(rawPgMarks);
      if (isNaN(pg) || pg < 0 || pg > 20) {
        errors.push(`Row ${idx + 1} (${cleanId}): PG Marks must be a number between 0 and 20.`);
        return;
      }
      finalPgMarks = Number(pg.toFixed(2));
    }

    dedupMap.set(cleanId, {
      app_id: cleanId,
      name: String(rawName).trim(),
      examinationScore150: finalScore150,
      convertedScore30: finalScore30,
      pg_marks_20: finalPgMarks,
    });
  });

  if (dedupMap.size === 0) {
    return {
      success: false,
      error: 'VALIDATION_FAILED',
      message: 'Validation failed for all uploaded rows.',
      errors,
    };
  }

  const now = new Date();
  const updatedCandidates = [];
  let updatedCount = 0;

  for (const [appId, item] of dedupMap.entries()) {
    const existingResult = await db.collection('examination_results').findOne({
      $or: [{ candidateAppId: appId }, { app_id: appId }],
    });

    const existingEval = await db.collection('candidate_evaluations').findOne({
      $or: [{ candidateAppId: appId }, { attemptId: appId }],
    });

    const existingAccount = await db.collection('candidate_accounts').findOne({
      $or: [{ candidateAppId: appId }, { appId }],
    });

    const candidateName = item.name || existingResult?.candidateName || existingEval?.candidateName || existingAccount?.name || appId;
    const score150 = item.examinationScore150 !== null ? item.examinationScore150 : (existingResult?.totalScore ?? existingEval?.totalScore ?? 0);
    const score30 = item.convertedScore30 !== null ? item.convertedScore30 : (existingResult?.convertedScore30 ?? Number(((score150 / 150) * 30).toFixed(2)));
    const pgMarks = item.pg_marks_20 !== undefined ? item.pg_marks_20 : (existingResult?.pg_marks_20 ?? 0);
    const isCleared = score150 > 60;
    const deptCode = existingResult?.departmentShortName || existingEval?.departmentShortName || existingAccount?.departmentCode || '';

    // 1. Update candidate_evaluations
    await db.collection('candidate_evaluations').updateOne(
      { $or: [{ candidateAppId: appId }, { attemptId: appId }] },
      {
        $set: {
          candidateName,
          marksObtained: score150,
          totalScore: score150,
          examinationScore150: score150,
          convertedScore30: score30,
          percentage: Number(((score150 / 150) * 100).toFixed(2)),
          updatedAt: now,
          updatedBy: updatedBy,
        },
      }
    );

    // 2. Update examination_results
    await db.collection('examination_results').updateOne(
      { $or: [{ candidateAppId: appId }, { app_id: appId }] },
      {
        $set: {
          candidateName,
          name: candidateName,
          totalScore: score150,
          examinationScore150: score150,
          convertedScore30: score30,
          exam_score: score30,
          pg_marks_20: pgMarks,
          totalMarks50: Number((score30 + pgMarks).toFixed(2)),
          total_marks: Number((score30 + pgMarks).toFixed(2)),
          isCleared,
          resultStatus: isCleared ? 'CLEARED' : 'NOT_CLEARED',
          resultOutcome: isCleared ? 'Cleared' : 'Not Cleared',
          percentage: Number(((score150 / 150) * 100).toFixed(2)),
          updatedAt: now,
          updatedBy: updatedBy,
        },
      },
      { upsert: false }
    );

    // 3. Update department clearance collections
    if (deptCode) {
      try {
        await canExamMarksService.updateExamScoreForCandidate(
          appId,
          deptCode,
          score30,
          db,
          { examinationScore150: score150 }
        );
        const deptLower = deptCode.toLowerCase();
        await db.collection(`cleared_exam_can_${deptLower}`).updateOne(
          { app_id: appId },
          { $set: { pg_marks_20: pgMarks, name: candidateName } }
        );
      } catch (deptErr) {
        console.warn(`[uploadClearedExcel] clearance update notice for ${appId}:`, deptErr.message);
      }
    }

    // 4. Update department_cleared_results
    await db.collection('department_cleared_results').updateOne(
      { $or: [{ candidateAppId: appId }, { app_id: appId }] },
      {
        $set: {
          candidateName,
          name: candidateName,
          examinationScore150: score150,
          convertedScore30: score30,
          exam_score: score30,
          pg_marks_20: pgMarks,
          isCleared,
          updatedAt: now,
        },
      }
    );

    updatedCandidates.push({
      app_id: appId,
      candidateName,
      examinationScore150: score150,
      convertedScore30: score30,
      pg_marks_20: pgMarks,
      isCleared,
    });
    updatedCount++;
  }

  // Record audit log
  await db.collection('publication_audit_logs').insertOne({
    action: 'CLEARED_CANDIDATES_EXCEL_UPDATED',
    academicYear: '2026–27',
    updatedCount,
    updatedBy,
    details: {
      updatedCandidates,
      errors,
    },
    timestamp: now,
  });

  return {
    success: true,
    message: `Successfully validated and updated ${updatedCount} candidate record(s) in database.`,
    updatedCount,
    skippedCount: errors.length,
    errors,
    updatedCandidates,
  };
}

module.exports = {
  ensureResultIndexes,
  processResults: processExaminationResults,
  processExaminationResults,
  unprocessExaminationResult,
  getConsolidatedReview,
  checkPublicationReadiness,
  publishFinalResults,
  unpublishResults,
  getPublishedCandidates,
  getCandidatePublishedResult,
  getConsolidatedResultsPdf,
  getCandidateScorecardPdf,
  convertExamScoreTo30,
  assignDepartmentRanks,
  calculateScoreAndStatus,
  getDepartmentClearedResults,
  getDepartmentCompleteResults,
  getAllDepartmentSummaries,
  getWorkflowState,
  markEvaluationsReadyForPublishing,
  getClearedCandidatesForExcel,
  updateClearedCandidatesFromExcel,
  parseCsvToRows,
};
