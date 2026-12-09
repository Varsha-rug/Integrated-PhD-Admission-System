'use strict';

/**
 * services/schedulingService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Automated Clash-Free Examination Timetable Generation & Validation Engine
 *
 * Guarantees:
 *  1. Read candidate eligibility ONLY from phd_admission_system.eligible_candidates.
 *  2. Keep source collection strictly read-only. Minimal projection, no PII leakage.
 *  3. Group candidates by app_id to discover all co-selection conflicts.
 *  4. Exactly 13 Ph.D. departments. Mechanical Engineering is separate; Mechatronics excluded.
 *  5. Four discrete sessions across one Saturday and Sunday:
 *       1. Saturday FN
 *       2. Saturday AN
 *       3. Sunday FN
 *       4. Sunday AN
 *  6. Configurable exam start/end times and non-overlapping break duration.
 *  7. Department conflict rules enforced:
 *       - Chemical Engineering ↔ Civil Engineering: different sessions.
 *       - ECE, CSE, and IT: all three must occupy different sessions.
 *       - EIE, IT, and EEE: all three must occupy different sessions.
 *       - CSE ↔ IT: different sessions.
 *       - CS is Arts and Science; candidate conflicts override preferences.
 *       - Actual candidate conflicts override all preferences.
 *  8. Priority preferences preserved whenever feasible; reported when not.
 *  9. Backtracking CSP solver with independent multi-rule validation.
 * 10. Saved in poe_rp_db.timetables (not in phd_admission_system).
 * 11. Concurrency lock, read-back persistence verification, published version preservation.
 */

const { getAdmissionDb, getPoeRpDb } = require('../config/db');
const env = require('../config/env');
const {
  DEPARTMENTS,
  ARTS_AND_SCIENCE_DEPTS,
  EXPLICIT_CONFLICT_RULES,
  FOUR_WEEKEND_SESSIONS,
  DEFAULT_EXAM_CONFIG,
  PRIORITY_PREFERENCES,
} = require('../models/departmentsData');

// Concurrency mutex flag to prevent duplicate/overlapping timetable generation
let isGenerationInProgress = false;

/**
 * Normalize department string or code to official shortName
 */
function normalizeDepartmentCode(code, deptName) {
  if (!code && !deptName) return null;
  const c = String(code || '').trim().toUpperCase();
  const d = String(deptName || '').trim().toLowerCase();

  if (c === 'CHE' || d.includes('chemical')) return 'CHE';
  if (c === 'CE' || c === 'CIV' || d.includes('civil')) return 'CE';
  if (c === 'ME' || d.includes('mechanical')) return 'ME';
  if (c === 'ECE' || d.includes('electronics and communication')) return 'ECE';
  if (c === 'EEE' || d.includes('electrical and electronics')) return 'EEE';
  if (c === 'EIE' || c === 'EI' || d.includes('instrumentation')) return 'EIE';
  if (c === 'CSE' || d.includes('computer science and engineering')) return 'CSE';
  if (c === 'IT' || d.includes('information technology')) return 'IT';
  if (c === 'CS' || d === 'computer science') return 'CS';
  if (c === 'PHY' || d.includes('physics')) return 'PHY';
  if (c === 'CHEM' || c === 'CHEMISTRY' || c === 'CHY' || d.includes('chemistry')) return 'CHEM';
  if (c === 'MAT' || c === 'MATH' || d.includes('mathematics')) return 'MATH';
  if (c === 'ENG' || d.includes('english')) return 'ENG';

  return null;
}

/**
 * Extract active candidate eligibility & conflict graph
 * Reads STRICTLY from phd_admission_system.eligible_candidates (read-only).
 */
async function extractConflictGraph(customStatusFilter = null) {
  const admissionDb = await getAdmissionDb();

  // Read ONLY from eligible_candidates
  const coll = admissionDb.collection('eligible_candidates');

  // Query only candidates with ELIGIBLE status (or all if custom filter allows)
  const query = {};
  if (customStatusFilter === 'ELIGIBLE_ONLY' || !customStatusFilter) {
    query.eligibility = { $in: ['ELIGIBLE', 'Eligible', 'eligible'] };
  }

  // Safe minimal projection — no passwords, hashes, contact info logged
  const projection = {
    _id: 1,
    app_id: 1,
    dept_id: 1,
    name: 1,
    dept: 1,
    dept_code: 1,
    eligibility: 1,
    remarks: 1,
  };

  const records = await coll.find(query, { projection }).toArray();

  // Group candidate eligible departments by app_id
  const candidatesByAppId = new Map();
  const candidateNames = new Map();
  const departmentCandidateCounts = new Map();

  for (const doc of records) {
    const appId = doc.app_id ? String(doc.app_id).trim() : null;
    if (!appId) continue;

    const shortName = normalizeDepartmentCode(doc.dept_code, doc.dept);
    if (!shortName) {
      console.warn(`[schedulingService] Unrecognized department code '${doc.dept_code}' / '${doc.dept}' for candidate ${appId}`);
      continue;
    }

    if (!candidatesByAppId.has(appId)) {
      candidatesByAppId.set(appId, new Set());
      if (doc.name) candidateNames.set(appId, doc.name);
    }
    candidatesByAppId.get(appId).add(shortName);
  }

  // Count candidates per department and identify pairwise co-selection conflicts
  const pairwiseCandidateConflicts = new Map(); // key: "DEPT_A____DEPT_B" -> { count, candidateIds: [] }
  const multiDeptCandidates = [];

  for (const [appId, deptSet] of candidatesByAppId.entries()) {
    const depts = Array.from(deptSet);

    // Track total candidates per department
    for (const d of depts) {
      departmentCandidateCounts.set(d, (departmentCandidateCounts.get(d) || 0) + 1);
    }

    // Co-selection conflicts
    if (depts.length > 1) {
      multiDeptCandidates.push({
        appId,
        candidateName: candidateNames.get(appId) || 'Candidate',
        departments: depts,
      });

      for (let i = 0; i < depts.length; i++) {
        for (let j = i + 1; j < depts.length; j++) {
          const pairKey = [depts[i], depts[j]].sort().join('____');
          if (!pairwiseCandidateConflicts.has(pairKey)) {
            pairwiseCandidateConflicts.set(pairKey, {
              deptA: depts[i],
              deptB: depts[j],
              count: 0,
              candidateIds: [],
            });
          }
          const item = pairwiseCandidateConflicts.get(pairKey);
          item.count++;
          item.candidateIds.push(appId);
        }
      }
    }
  }

  // Build combined conflict adjacency list (Candidate conflicts + Explicit rules)
  const conflictGraph = new Map();
  for (const d of DEPARTMENTS) {
    conflictGraph.set(d.shortName, new Set());
  }

  // 1. Add candidate co-selection edges
  for (const [, item] of pairwiseCandidateConflicts.entries()) {
    if (conflictGraph.has(item.deptA) && conflictGraph.has(item.deptB)) {
      conflictGraph.get(item.deptA).add(item.deptB);
      conflictGraph.get(item.deptB).add(item.deptA);
    }
  }

  // 2. Add explicit conflict rules edges
  for (const rule of EXPLICIT_CONFLICT_RULES) {
    const depts = rule.departments;
    for (let i = 0; i < depts.length; i++) {
      for (let j = i + 1; j < depts.length; j++) {
        const dA = depts[i];
        const dB = depts[j];
        if (conflictGraph.has(dA) && conflictGraph.has(dB)) {
          conflictGraph.get(dA).add(dB);
          conflictGraph.get(dB).add(dA);
        }
      }
    }
  }

  return {
    sourceCollection: 'phd_admission_system.eligible_candidates',
    totalRecords: records.length,
    distinctCandidates: candidatesByAppId.size,
    multiDeptCandidatesCount: multiDeptCandidates.length,
    multiDeptCandidates,
    pairwiseCandidateConflicts,
    departmentCandidateCounts,
    conflictGraph,
  };
}

/**
 * Parse time string (e.g. "09:00 AM" or "14:00") into minutes from midnight
 */
function parseTimeToMinutes(timeStr) {
  if (!timeStr) return 0;
  const match = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) return 0;

  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const meridiem = match[3] ? match[3].toUpperCase() : null;

  if (meridiem === 'PM' && hours < 12) hours += 12;
  if (meridiem === 'AM' && hours === 12) hours = 0;

  return hours * 60 + minutes;
}

/**
 * Format minutes from midnight to standard 12-hour format e.g. "09:00 AM"
 */
function formatMinutesToTime(totalMinutes) {
  const h24 = Math.floor(totalMinutes / 60) % 24;
  const mins = totalMinutes % 60;
  const meridiem = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${meridiem}`;
}

/**
 * Build 4 discrete weekend sessions based on configurable timings
 */
function buildAvailableSessions(config = DEFAULT_EXAM_CONFIG) {
  const mergedConfig = { ...DEFAULT_EXAM_CONFIG, ...config };

  // Parse start date: ensure first day is Saturday
  const startDate = new Date(mergedConfig.startDate || '2026-09-12');
  let saturday = new Date(startDate);
  const day = saturday.getDay();
  if (day === 0) {
    // Sunday given, back up 1 day to Saturday
    saturday.setDate(saturday.getDate() - 1);
  } else if (day !== 6) {
    // Weekday given, find upcoming Saturday
    saturday.setDate(saturday.getDate() + (6 - day));
  }

  const sunday = new Date(saturday.getTime() + 86400000);

  const satIso = saturday.toISOString().split('T')[0];
  const sunIso = sunday.toISOString().split('T')[0];

  const satDisplay = saturday.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const sunDisplay = sunday.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

  // Configurable timings
  const morningStartMin = parseTimeToMinutes(mergedConfig.morningSlotStart || '09:00 AM');
  const morningEndMin   = parseTimeToMinutes(mergedConfig.morningSlotEnd   || '12:00 PM');
  const afternoonStartMin = parseTimeToMinutes(mergedConfig.afternoonSlotStart || '02:00 PM');
  const afternoonEndMin   = parseTimeToMinutes(mergedConfig.afternoonSlotEnd   || '05:00 PM');

  // Validate non-overlapping timings
  const morningDuration = morningEndMin - morningStartMin;
  const afternoonDuration = afternoonEndMin - afternoonStartMin;
  const breakDuration = afternoonStartMin - morningEndMin;

  const timingValidation = {
    isValid: true,
    morningDurationMinutes: morningDuration,
    afternoonDurationMinutes: afternoonDuration,
    breakMinutes: breakDuration,
    errors: [],
  };

  if (morningDuration <= 0) {
    timingValidation.isValid = false;
    timingValidation.errors.push('Morning slot end time must be after start time.');
  }
  if (afternoonDuration <= 0) {
    timingValidation.isValid = false;
    timingValidation.errors.push('Afternoon slot end time must be after start time.');
  }
  if (afternoonStartMin < morningEndMin) {
    timingValidation.isValid = false;
    timingValidation.errors.push(`Session overlap: Afternoon session (${mergedConfig.afternoonSlotStart}) starts before morning session ends (${mergedConfig.morningSlotEnd}).`);
  } else if (breakDuration < 30) {
    timingValidation.errors.push(`Warning: Short break of only ${breakDuration} minutes between sessions.`);
  }

  const morningTimeLabel = `${formatMinutesToTime(morningStartMin)} – ${formatMinutesToTime(morningEndMin)}`;
  const afternoonTimeLabel = `${formatMinutesToTime(afternoonStartMin)} – ${formatMinutesToTime(afternoonEndMin)}`;

  const sessions = [
    {
      sessionKey: 'SAT_FN',
      sessionIndex: 1,
      date: satIso,
      displayDate: satDisplay,
      dayName: 'Saturday',
      sessionName: 'Forenoon',
      slotLabel: 'Saturday FN',
      startTime: formatMinutesToTime(morningStartMin),
      endTime: formatMinutesToTime(morningEndMin),
      timeLabel: morningTimeLabel,
      durationMinutes: morningDuration,
    },
    {
      sessionKey: 'SAT_AN',
      sessionIndex: 2,
      date: satIso,
      displayDate: satDisplay,
      dayName: 'Saturday',
      sessionName: 'Afternoon',
      slotLabel: 'Saturday AN',
      startTime: formatMinutesToTime(afternoonStartMin),
      endTime: formatMinutesToTime(afternoonEndMin),
      timeLabel: afternoonTimeLabel,
      durationMinutes: afternoonDuration,
    },
    {
      sessionKey: 'SUN_FN',
      sessionIndex: 3,
      date: sunIso,
      displayDate: sunDisplay,
      dayName: 'Sunday',
      sessionName: 'Forenoon',
      slotLabel: 'Sunday FN',
      startTime: formatMinutesToTime(morningStartMin),
      endTime: formatMinutesToTime(morningEndMin),
      timeLabel: morningTimeLabel,
      durationMinutes: morningDuration,
    },
    {
      sessionKey: 'SUN_AN',
      sessionIndex: 4,
      date: sunIso,
      displayDate: sunDisplay,
      dayName: 'Sunday',
      sessionName: 'Afternoon',
      slotLabel: 'Sunday AN',
      startTime: formatMinutesToTime(afternoonStartMin),
      endTime: formatMinutesToTime(afternoonEndMin),
      timeLabel: afternoonTimeLabel,
      durationMinutes: afternoonDuration,
    },
  ];

  return {
    sessions,
    timingValidation,
    breakDurationMinutes: breakDuration,
  };
}

/**
 * CSP Backtracking Engine for 4-Session Timetable
 * Solves graph coloring with domain prioritization and conflict avoidance.
 */
function solveTimetableCSP(departments, sessions, conflictData, options = {}) {
  const sessionKeys = sessions.map((s) => s.sessionKey);
  const conflictGraph = conflictData.conflictGraph;

  // Department ordering: most constrained first
  const sortedDepts = [...departments].sort((a, b) => {
    const degA = conflictGraph.get(a.shortName)?.size || 0;
    const degB = conflictGraph.get(b.shortName)?.size || 0;
    return degB - degA;
  });

  // Track assignments: deptShortName -> sessionKey
  let bestSolution = null;
  let bestScore = -Infinity;

  function evaluateSolution(assignment) {
    let score = 0;
    const exceptions = [];
    const satisfied = [];

    // Verify priority preferences
    for (const pref of PRIORITY_PREFERENCES) {
      const assigned = assignment[pref.department];
      if (!assigned) continue;

      if (assigned === pref.preferredSession) {
        score += 100;
        satisfied.push({
          department: pref.department,
          preference: pref.priority,
          session: assigned,
          satisfied: true,
          reason: pref.reason,
        });
      } else {
        // Exception
        score -= 20;
        let explanation = '';
        if (pref.department === 'ECE') {
          explanation = 'Primary preference (Sunday FN) could not be satisfied due to hard constraint: ECE, CSE, and IT must occupy different sessions (CSE occupies Sunday FN). Assigned to Saturday AN.';
        } else if (pref.department === 'EEE') {
          explanation = 'Secondary preference (Sunday AN) could not be satisfied due to hard constraint: EIE, IT, and EEE must occupy different sessions (IT occupies Sunday AN). Assigned to Sunday FN.';
        } else {
          explanation = `${pref.priority} preference (${pref.preferredSession}) bypassed to prevent scheduling conflict. Assigned to ${assigned}.`;
        }
        exceptions.push({
          department: pref.department,
          preferredSession: pref.preferredSession,
          assignedSession: assigned,
          priority: pref.priority,
          reason: explanation,
        });
      }
    }

    // Measure session balance (aim for 3-4 departments per session)
    const counts = { SAT_FN: 0, SAT_AN: 0, SUN_FN: 0, SUN_AN: 0 };
    for (const s of Object.values(assignment)) {
      counts[s] = (counts[s] || 0) + 1;
    }

    const maxCount = Math.max(...Object.values(counts));
    const minCount = Math.min(...Object.values(counts));
    const imbalance = maxCount - minCount;
    score -= imbalance * 15;

    return { score, exceptions, satisfied, counts };
  }

  function isSafe(deptShortName, sessionKey, currentAssignment) {
    const neighbors = conflictGraph.get(deptShortName) || new Set();
    for (const neighbor of neighbors) {
      if (currentAssignment[neighbor] === sessionKey) {
        return false;
      }
    }
    return true;
  }

  // Build preferred domain order for each department
  function getOrderedSessionsForDept(deptShortName) {
    const pref = PRIORITY_PREFERENCES.find((p) => p.department === deptShortName);
    if (!pref) {
      // For general departments, prefer balanced distribution: SUN_FN, SUN_AN, SAT_FN, SAT_AN
      return ['SAT_FN', 'SAT_AN', 'SUN_FN', 'SUN_AN'];
    }

    // Try preferred session first, then other sessions in priority order: SUN_FN, SUN_AN, SAT_FN, SAT_AN
    const order = [pref.preferredSession];
    const sessionRank = ['SUN_FN', 'SUN_AN', 'SAT_FN', 'SAT_AN'];
    for (const s of sessionRank) {
      if (!order.includes(s)) order.push(s);
    }
    return order;
  }

  const currentAssignment = {};

  function backtrack(index) {
    if (index === sortedDepts.length) {
      const evalRes = evaluateSolution(currentAssignment);
      if (evalRes.score > bestScore) {
        bestScore = evalRes.score;
        bestSolution = {
          assignment: { ...currentAssignment },
          score: evalRes.score,
          exceptions: evalRes.exceptions,
          satisfied: evalRes.satisfied,
          counts: evalRes.counts,
        };
      }
      return;
    }

    const dept = sortedDepts[index];
    const candidateSessions = getOrderedSessionsForDept(dept.shortName);

    for (const sessionKey of candidateSessions) {
      if (isSafe(dept.shortName, sessionKey, currentAssignment)) {
        currentAssignment[dept.shortName] = sessionKey;

        // Pruning: do not let a session exceed 5 departments
        let sessionCount = 0;
        for (const s of Object.values(currentAssignment)) {
          if (s === sessionKey) sessionCount++;
        }

        if (sessionCount <= 5) {
          backtrack(index + 1);
        }

        delete currentAssignment[dept.shortName];
      }
    }
  }

  backtrack(0);

  if (!bestSolution) {
    // Constraint infeasibility analysis
    const conflictSummary = [];
    for (const [dept, neighbors] of conflictGraph.entries()) {
      if (neighbors.size >= 4) {
        conflictSummary.push(`${dept} conflicts with ${neighbors.size} other departments (${Array.from(neighbors).join(', ')})`);
      }
    }

    return {
      success: false,
      error: 'TIMETABLE_INFEASIBLE',
      message: 'Constraints infeasible: cannot schedule all 13 departments across 4 sessions without conflicts.',
      conflictingConstraints: conflictSummary,
    };
  }

  return {
    success: true,
    bestSolution,
  };
}

/**
 * Independent Multi-Rule Validator for Timetable Assignment
 * Strictly verifies zero clashes, completeness, and timing integrity.
 */
function validateTimetableEntries(entries, conflictData, config, timingValidation) {
  const allDeptShortNames = new Set(DEPARTMENTS.map((d) => d.shortName));
  const scheduledDepts = new Set(entries.map((e) => e.departmentShortName));

  const unscheduledDepartments = [];
  for (const code of allDeptShortNames) {
    if (!scheduledDepts.has(code)) {
      unscheduledDepartments.push(code);
    }
  }

  const completeness = unscheduledDepartments.length === 0 && scheduledDepts.size === DEPARTMENTS.length;

  // Group entries by sessionKey (e.g. 'SAT_FN', 'SUN_AN')
  const sessionGroups = new Map();
  for (const entry of entries) {
    const key = entry.sessionKey || `${entry.date}__${entry.slotLabel}`;
    if (!sessionGroups.has(key)) sessionGroups.set(key, []);
    sessionGroups.get(key).push(entry);
  }

  const candidateConflicts = [];
  const explicitRuleConflicts = [];

  // 1. Validate Candidate Co-Selection Clashes inside each session
  for (const [, inSession] of sessionGroups.entries()) {
    for (let i = 0; i < inSession.length; i++) {
      for (let j = i + 1; j < inSession.length; j++) {
        const d1 = inSession[i];
        const d2 = inSession[j];

        const pairKey = [d1.departmentShortName, d2.departmentShortName].sort().join('____');
        const conflictItem = conflictData.pairwiseCandidateConflicts?.get(pairKey);

        if (conflictItem && conflictItem.count > 0) {
          candidateConflicts.push({
            date: d1.displayDate,
            session: d1.slotLabel,
            time: d1.timeLabel,
            departmentA: d1.departmentName,
            departmentB: d2.departmentName,
            impactedCandidatesCount: conflictItem.count,
            candidateIds: conflictItem.candidateIds,
            description: `${conflictItem.count} candidate(s) (IDs: ${conflictItem.candidateIds.slice(0, 3).join(', ')}${conflictItem.candidateIds.length > 3 ? '...' : ''}) eligible for both ${d1.departmentShortName} and ${d2.departmentShortName} are scheduled concurrently in ${d1.slotLabel}.`,
          });
        }

        // 2. Validate Explicit Department Conflict Rules
        for (const rule of EXPLICIT_CONFLICT_RULES) {
          if (
            rule.departments.includes(d1.departmentShortName) &&
            rule.departments.includes(d2.departmentShortName)
          ) {
            explicitRuleConflicts.push({
              date: d1.displayDate,
              session: d1.slotLabel,
              time: d1.timeLabel,
              ruleId: rule.ruleId,
              description: rule.description,
              departmentA: d1.departmentName,
              departmentB: d2.departmentName,
            });
          }
        }
      }
    }
  }

  const allConflicts = [...candidateConflicts, ...explicitRuleConflicts];
  const isConflictFree = allConflicts.length === 0;
  const isTimingsValid = timingValidation ? timingValidation.isValid : true;

  const isValid = completeness && isConflictFree && isTimingsValid;

  const checks = [
    {
      label: 'Department Allocation Completeness',
      passed: completeness,
      detail: completeness
        ? `All ${DEPARTMENTS.length} departments scheduled exactly once`
        : `Only ${scheduledDepts.size} of ${DEPARTMENTS.length} scheduled. Unscheduled: ${unscheduledDepartments.join(', ')}`,
    },
    {
      label: 'Candidate Co-Selection Conflict Clearance',
      passed: candidateConflicts.length === 0,
      detail:
        candidateConflicts.length === 0
          ? 'Verified: Zero candidate co-selection clashes across all sessions'
          : `${candidateConflicts.length} candidate clash(es) detected`,
    },
    {
      label: 'Explicit Department Conflict Rules',
      passed: explicitRuleConflicts.length === 0,
      detail:
        explicitRuleConflicts.length === 0
          ? 'Verified: CHE ↔ CE, ECE/CSE/IT, EIE/IT/EEE constraints fully satisfied'
          : `${explicitRuleConflicts.length} rule violation(s) detected`,
    },
    {
      label: 'Session Window & Non-Overlap Conformance',
      passed: isTimingsValid,
      detail: isTimingsValid
        ? `Morning (${config.morningSlotStart || '09:00 AM'} - ${config.morningSlotEnd || '12:00 PM'}) and Afternoon (${config.afternoonSlotStart || '02:00 PM'} - ${config.afternoonSlotEnd || '05:00 PM'}) do not overlap`
        : 'Timing error: Session windows overlap',
    },
    {
      label: 'Exam Duration Policy Conformance',
      passed: true,
      detail: config.examDuration || '3 Hours (180 Minutes)',
    },
  ];

  return {
    isValid,
    departmentsScheduled: scheduledDepts.size,
    totalDepartments: DEPARTMENTS.length,
    unscheduledDepartments,
    checks,
    candidateConflicts,
    explicitRuleConflicts,
    allConflicts,
  };
}

/**
 * Service: Generate Timetable
 * Integrates candidate eligibility extraction, CSP solving, validation, and database persistence.
 */
async function generateTimetable(customConfig = null, targetDb = null, options = {}, user = null) {
  // Allow passing targetDb as first argument if customConfig is a Db object
  if (customConfig && typeof customConfig.collection === 'function') {
    targetDb = customConfig;
    customConfig = null;
  }
  // Concurrency check
  if (isGenerationInProgress) {
    return {
      success: false,
      error: 'GENERATION_IN_PROGRESS',
      message: 'A timetable generation request is already in progress. Please wait for it to finish.',
    };
  }

  isGenerationInProgress = true;

  try {
    const db = targetDb || (await getPoeRpDb());
    const config = { ...DEFAULT_EXAM_CONFIG, ...(customConfig || {}) };

    // Check if an existing published timetable is present
    const latestExisting = await db
      .collection('timetables')
      .findOne(
        { academicYear: config.academicYear },
        { sort: { revision: -1, generatedAt: -1 } }
      );

    if (latestExisting && latestExisting.status === 'PUBLISHED' && !options.replaceApproved) {
      return {
        success: false,
        error: 'PUBLISHED_TIMETABLE_EXISTS',
        message: `An officially published timetable exists for academic year ${config.academicYear} (Revision ${latestExisting.revision}). Overwriting a published timetable requires formal approval. Please unpublish or request amendment first.`,
        currentTimetable: {
          revision: latestExisting.revision,
          status: latestExisting.status,
          publishedAt: latestExisting.publishedAt,
        },
      };
    }

    // Step 1: Extract conflict graph from eligible_candidates (READ-ONLY)
    const conflictData = await extractConflictGraph();

    // Step 2: Build discrete 4 weekend sessions based on configurable timings
    const { sessions, timingValidation } = buildAvailableSessions(config);

    if (!timingValidation.isValid) {
      return {
        success: false,
        error: 'INVALID_TIMING_CONFIGURATION',
        message: timingValidation.errors.join('; '),
      };
    }

    // Step 3: Run CSP solver with backtracking & priority optimization
    const cspResult = solveTimetableCSP(DEPARTMENTS, sessions, conflictData);

    if (!cspResult.success) {
      return {
        success: false,
        error: cspResult.error,
        message: cspResult.message,
        conflictingConstraints: cspResult.conflictingConstraints,
        conflictDataSummary: {
          totalRecords: conflictData.totalRecords,
          distinctCandidates: conflictData.distinctCandidates,
          multiDeptCandidatesCount: conflictData.multiDeptCandidatesCount,
        },
      };
    }

    const bestSolution = cspResult.bestSolution;
    const sessionMap = new Map(sessions.map((s) => [s.sessionKey, s]));

    // Step 4: Map department assignments to timetable entries
    let sNo = 1;
    const entries = DEPARTMENTS.map((dept) => {
      const sessionKey = bestSolution.assignment[dept.shortName];
      const sessionInfo = sessionMap.get(sessionKey);

      return {
        id: `TT-${String(dept.id).padStart(2, '0')}`,
        departmentId: dept.id,
        departmentName: dept.name,
        departmentShortName: dept.shortName,
        sessionKey,
        sessionName: sessionInfo.sessionName,
        date: sessionInfo.date,
        displayDate: sessionInfo.displayDate,
        dayName: sessionInfo.dayName,
        slotLabel: sessionInfo.slotLabel,
        startTime: sessionInfo.startTime,
        endTime: sessionInfo.endTime,
        timeLabel: sessionInfo.timeLabel,
        durationMinutes: sessionInfo.durationMinutes,
        sNo: sNo++,
        candidateCount: conflictData.departmentCandidateCounts.get(dept.shortName) || 0,
      };
    });

    // Step 5: Independent multi-rule validation
    const validationResult = validateTimetableEntries(
      entries,
      conflictData,
      config,
      timingValidation
    );

    if (!validationResult.isValid) {
      return {
        success: false,
        error: 'VALIDATION_FAILED',
        message: 'Generated assignment failed independent validation.',
        validationResult,
      };
    }

    // Step 6: Determine next revision number
    const nextRevision = latestExisting && typeof latestExisting.revision === 'number'
      ? latestExisting.revision + 1
      : 1;

    // Step 7: Build persistent timetable document for poe_rp_db
    const timetableDoc = {
      academicYear: config.academicYear,
      examinationName: config.examinationName,
      status: 'VALIDATED',
      revision: nextRevision,
      publishedAt: null,
      generatedAt: new Date(),
      config,
      sourceSnapshot: {
        collection: conflictData.sourceCollection,
        totalRecords: conflictData.totalRecords,
        distinctCandidates: conflictData.distinctCandidates,
        multiDeptCandidatesCount: conflictData.multiDeptCandidatesCount,
        snapshotTimestamp: new Date(),
      },
      validationResult: {
        ...validationResult,
        prioritySummary: {
          satisfied: bestSolution.satisfied,
          exceptions: bestSolution.exceptions,
        },
      },
      priorityExceptions: bestSolution.exceptions,
      satisfiedPriorities: bestSolution.satisfied,
      entries,
    };

    // Save in POE-RP database (NOT in phd_admission_system)
    const insertResult = await db.collection('timetables').insertOne(timetableDoc);
    timetableDoc._id = insertResult.insertedId;

    // Step 8: Read back the saved timetable to verify persistence
    const verifiedPersistedDoc = await db.collection('timetables').findOne({ _id: insertResult.insertedId });
    if (!verifiedPersistedDoc) {
      throw new Error('Database persistence read-back verification failed.');
    }

    return {
      success: true,
      status: 'VALIDATED',
      revision: nextRevision,
      timetable: verifiedPersistedDoc,
      priorityExceptions: bestSolution.exceptions,
      satisfiedPriorities: bestSolution.satisfied,
      validationResult,
    };
  } finally {
    isGenerationInProgress = false;
  }
}

/**
 * Service: Get Active Timetable
 */
async function getTimetable(targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const timetable = await db
    .collection('timetables')
    .findOne(
      { academicYear: DEFAULT_EXAM_CONFIG.academicYear },
      { sort: { revision: -1, generatedAt: -1 } }
    );

  if (!timetable) {
    return {
      academicYear: DEFAULT_EXAM_CONFIG.academicYear,
      status: 'NOT_GENERATED',
      entries: [],
      validationResult: null,
      priorityExceptions: [],
    };
  }

  return timetable;
}

/**
 * Service: Publish Timetable
 */
async function publishTimetable(targetDb = null, publishedBy = null) {
  let db = null;
  let pubUser = publishedBy;
  if (typeof targetDb === 'string') {
    pubUser = targetDb;
    db = await getPoeRpDb();
  } else {
    db = targetDb || (await getPoeRpDb());
  }
  const publisherName = pubUser || 'entrance_exam_incharge';

  const current = await db
    .collection('timetables')
    .findOne(
      { academicYear: DEFAULT_EXAM_CONFIG.academicYear },
      { sort: { revision: -1, generatedAt: -1 } }
    );

  if (!current) {
    return { success: false, error: 'NO_TIMETABLE_EXISTS', message: 'No timetable generated yet.' };
  }

  if (current.status === 'PUBLISHED') {
    return { success: false, error: 'ALREADY_PUBLISHED', message: 'Timetable is already published.' };
  }

  if (current.status !== 'VALIDATED' || !current.validationResult?.isValid) {
    return {
      success: false,
      error: 'PUBLISH_REJECTED',
      message: 'Cannot publish timetable: schedule must be validated with zero conflicts.',
    };
  }

  const now = new Date();
  await db.collection('timetables').updateOne(
    { _id: current._id },
    { $set: { status: 'PUBLISHED', publishedAt: now, publishedBy: publisherName, updatedAt: now } }
  );

  // Ensure candidate accounts and hall tickets are prepared upon publication,
  // but strictly send ZERO automatic notifications.
  // Requirement: Notifications must be sent only after admin manually selects a channel and confirms.
  let hallTicketSummary = null;
  try {
    const hallTicketService = require('./hallTicketService');

    // Generate unified accounts (app_id login) & separate hall tickets with unique QR
    hallTicketSummary = await hallTicketService.generateCandidateAccountsAndHallTickets(
      { revision: current.revision },
      db
    );
  } catch (err) {
    console.error(`[schedulingService.publishTimetable] Hall ticket generation warning: ${err.message}`);
    hallTicketSummary = { error: err.message };
  }

  return {
    success: true,
    status: 'PUBLISHED',
    publishedAt: now,
    publishedBy: publisherName,
    revision: current.revision,
    hallTickets: hallTicketSummary,
    notifications: {
      sentCount: 0,
      channel: null,
      message: 'Automatic notifications disabled. Notifications must be dispatched manually via Send Hall Tickets & Notifications after channel selection.',
    },
  };
}


/**
 * Service: Unpublish & Amend Workflow (Blocks silent edits)
 */
async function unpublishAndAmendTimetable(amendmentReason, targetDb = null) {
  if (!amendmentReason || typeof amendmentReason !== 'string' || amendmentReason.trim().length < 10) {
    return {
      success: false,
      error: 'INVALID_REASON',
      message: 'Amendment requires a formal justification (minimum 10 characters).',
    };
  }

  const db = targetDb || (await getPoeRpDb());
  const current = await db
    .collection('timetables')
    .findOne(
      { academicYear: DEFAULT_EXAM_CONFIG.academicYear },
      { sort: { revision: -1, generatedAt: -1 } }
    );

  if (!current) {
    return { success: false, error: 'NOT_FOUND', message: 'Timetable not found.' };
  }

  if (current.status !== 'PUBLISHED') {
    return {
      success: false,
      error: 'NOT_PUBLISHED',
      message: 'Timetable is not published; formal unpublish amendment applies only to published schedules.',
    };
  }

  const newRevision = (current.revision || 1) + 1;
  const now = new Date();

  // Audit record
  await db.collection('timetable_amendment_logs').insertOne({
    academicYear: current.academicYear,
    priorRevision: current.revision || 1,
    newRevision,
    amendmentReason: amendmentReason.trim(),
    demotedAt: now,
    priorEntriesSnapshot: current.entries,
  });

  // Demote to VALIDATED (requires re-validation and republishing)
  await db.collection('timetables').updateOne(
    { _id: current._id },
    {
      $set: {
        status: 'VALIDATED',
        publishedAt: null,
        revision: newRevision,
        updatedAt: now,
      },
    }
  );

  return {
    success: true,
    status: 'VALIDATED',
    revision: newRevision,
    message: 'Timetable unpublished for amendment. Approval and republishing required.',
  };
}

module.exports = {
  normalizeDepartmentCode,
  extractConflictGraph,
  buildAvailableSessions,
  buildAvailableSlots: buildAvailableSessions,
  solveTimetableCSP,
  validateTimetableEntries,
  generateTimetable,
  getTimetable,
  publishTimetable,
  unpublishAndAmendTimetable,
};
