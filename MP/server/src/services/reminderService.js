'use strict';

/**
 * services/reminderService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Backend Reminder System for POE-RP Examination Workflow
 *
 * Computes reminder status for each stakeholder based on the saved session
 * schedule. Does NOT automatically perform any distribution action.
 * All distribution actions remain strictly manual.
 *
 * Reminder timings (relative to session start time, Asia/Kolkata):
 *  - Entrance In-charge: Transfer papers by night before (10 PM prior day)
 *  - Research Director: Release to Associate Deans at T - 15 minutes
 *  - Associate Dean: Forward to departments at T - 5 minutes
 *  - Dept In-charge: Open examination at T + 0 minutes
 *
 * Reminder statuses:
 *  - PENDING: Action is scheduled but not yet due
 *  - DUE: Action is due now (within reminder window)
 *  - OVERDUE: Past the scheduled time and action not yet completed
 *  - COMPLETED: Action has already been performed
 */

const { getPoeRpDb } = require('../config/db');
const { parseSessionTime, getCurrentTime, WORKFLOW_STATES } = require('./distributionService');

// How early to show a reminder before it becomes due (in minutes)
const REMINDER_LEAD_TIME_MINUTES = 30;

/**
 * Compute a human-readable status from timestamps and current time
 */
function computeReminderStatus(dueAtMs, completedAt, nowMs) {
  if (completedAt) return 'COMPLETED';
  if (nowMs >= dueAtMs) return 'OVERDUE';
  if (nowMs >= dueAtMs - REMINDER_LEAD_TIME_MINUTES * 60 * 1000) return 'DUE';
  return 'PENDING';
}

/**
 * Format a Date to a human-readable IST string
 */
function formatIST(dateOrMs) {
  if (!dateOrMs) return null;
  const d = new Date(dateOrMs);
  return d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour12: true });
}

/**
 * Get reminders for a specific session + role + optional department.
 *
 * @param {string} sessionId
 * @param {string} role - One of: entrance_exam_incharge, research_director, associate_dean, dept_exam_incharge
 * @param {string|null} userDeptCode - For dept_exam_incharge and associate_dean scoped reminders
 * @param {object|null} targetDb
 * @returns {{ reminders: Array, sessionFound: boolean }}
 */
async function getReminderStatus(sessionId, role, userDeptCode = null, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const now = getCurrentTime();
  const nowMs = now.getTime();

  const session = await db.collection('exam_sessions').findOne({ sessionId });
  if (!session) {
    return { sessionFound: false, reminders: [] };
  }

  let sessionStart;
  try {
    sessionStart = parseSessionTime(session.date || session.sessionDate, session.startTime);
  } catch (err) {
    return { sessionFound: true, error: `Could not parse session time: ${err.message}`, reminders: [] };
  }

  const sessionStartMs = sessionStart.getTime();

  // Night-before deadline: 10 PM on the day before the session
  const nightBeforeDate = new Date(sessionStart);
  nightBeforeDate.setDate(nightBeforeDate.getDate() - 1);
  nightBeforeDate.setHours(22, 0, 0, 0);
  const nightBeforeMs = nightBeforeDate.getTime();

  const release15mMs = sessionStartMs - 15 * 60 * 1000;
  const forward5mMs = sessionStartMs - 5 * 60 * 1000;

  const reminders = [];

  // ─── Entrance Exam In-charge ────────────────────────────────────────────────
  if (role === 'entrance_exam_incharge') {
    const isTransferred =
      session.paperWorkflowState === WORKFLOW_STATES.TRANSFERRED_TO_RESEARCH_DIRECTOR ||
      session.paperWorkflowState === WORKFLOW_STATES.RELEASED_TO_ASSOCIATE_DEANS ||
      session.paperWorkflowState === WORKFLOW_STATES.FORWARDED_TO_DEPARTMENTS ||
      session.paperWorkflowState === WORKFLOW_STATES.READY_TO_OPEN ||
      session.paperWorkflowState === WORKFLOW_STATES.IN_PROGRESS ||
      session.paperWorkflowState === WORKFLOW_STATES.CLOSED;

    reminders.push({
      action: 'TRANSFER_TO_RESEARCH_DIRECTOR',
      actionLabel: 'Transfer Question Papers to Research Director',
      dueAt: new Date(nightBeforeMs).toISOString(),
      dueAtFormatted: formatIST(nightBeforeMs),
      status: computeReminderStatus(nightBeforeMs, isTransferred ? session.transferredToDirectorAt : null, nowMs),
      completed: isTransferred,
      message: isTransferred
        ? 'Question papers have been transferred to the Research Director.'
        : 'Finalize and transfer question papers to the Research Director by 10:00 PM tonight.',
      sessionId,
      sessionDate: session.date || session.sessionDate,
      sessionStartTime: session.startTime,
    });
  }

  // ─── Research Director ──────────────────────────────────────────────────────
  if (role === 'research_director') {
    const isReleased =
      session.paperWorkflowState === WORKFLOW_STATES.RELEASED_TO_ASSOCIATE_DEANS ||
      session.paperWorkflowState === WORKFLOW_STATES.FORWARDED_TO_DEPARTMENTS ||
      session.paperWorkflowState === WORKFLOW_STATES.READY_TO_OPEN ||
      session.paperWorkflowState === WORKFLOW_STATES.IN_PROGRESS ||
      session.paperWorkflowState === WORKFLOW_STATES.CLOSED;

    const isReceived =
      session.paperWorkflowState === WORKFLOW_STATES.TRANSFERRED_TO_RESEARCH_DIRECTOR ||
      isReleased;

    reminders.push({
      action: 'RELEASE_TO_ASSOCIATE_DEANS',
      actionLabel: 'Release Papers to Associate Deans',
      dueAt: new Date(release15mMs).toISOString(),
      dueAtFormatted: formatIST(release15mMs),
      status: computeReminderStatus(release15mMs, isReleased ? session.releasedToDeansAt : null, nowMs),
      completed: isReleased,
      papersReceived: isReceived,
      message: isReleased
        ? 'Papers have been released to Associate Deans.'
        : isReceived
        ? `Papers received from Entrance In-charge. Release to Associate Deans at ${formatIST(release15mMs)}.`
        : 'Awaiting paper transfer from Entrance Exam In-charge.',
      sessionId,
      sessionDate: session.date || session.sessionDate,
      sessionStartTime: session.startTime,
      releaseTime: formatIST(release15mMs),
    });
  }

  // ─── Associate Dean ─────────────────────────────────────────────────────────
  if (role === 'associate_dean') {
    const isForwarded =
      session.paperWorkflowState === WORKFLOW_STATES.FORWARDED_TO_DEPARTMENTS ||
      session.paperWorkflowState === WORKFLOW_STATES.READY_TO_OPEN ||
      session.paperWorkflowState === WORKFLOW_STATES.IN_PROGRESS ||
      session.paperWorkflowState === WORKFLOW_STATES.CLOSED;

    const isReleased =
      session.paperWorkflowState === WORKFLOW_STATES.RELEASED_TO_ASSOCIATE_DEANS ||
      isForwarded;

    reminders.push({
      action: 'FORWARD_TO_DEPARTMENTS',
      actionLabel: 'Forward Papers to Department Examination In-charges',
      dueAt: new Date(forward5mMs).toISOString(),
      dueAtFormatted: formatIST(forward5mMs),
      status: computeReminderStatus(forward5mMs, isForwarded ? session.forwardedToDeptAt : null, nowMs),
      completed: isForwarded,
      papersReceived: isReleased,
      message: isForwarded
        ? 'Papers have been forwarded to all department in-charges.'
        : isReleased
        ? `Papers received from Research Director. Forward to departments by ${formatIST(forward5mMs)}.`
        : `Awaiting paper release from Research Director (due ${formatIST(release15mMs)}).`,
      sessionId,
      sessionDate: session.date || session.sessionDate,
      sessionStartTime: session.startTime,
      forwardTime: formatIST(forward5mMs),
    });
  }

  // ─── Department Examination In-charge ───────────────────────────────────────
  if (role === 'dept_exam_incharge') {
    const isClosed = session.paperWorkflowState === WORKFLOW_STATES.CLOSED || session.status === 'CONCLUDED';
    const isOpen =
      session.paperWorkflowState === WORKFLOW_STATES.IN_PROGRESS ||
      session.status === 'ACTIVE';
    const isForwarded =
      session.paperWorkflowState === WORKFLOW_STATES.FORWARDED_TO_DEPARTMENTS ||
      session.paperWorkflowState === WORKFLOW_STATES.READY_TO_OPEN ||
      isOpen ||
      isClosed;

    reminders.push({
      action: 'OPEN_EXAMINATION',
      actionLabel: 'Open Examination for Candidates',
      dueAt: new Date(sessionStartMs).toISOString(),
      dueAtFormatted: formatIST(sessionStartMs),
      status: isOpen || isClosed
        ? 'COMPLETED'
        : computeReminderStatus(sessionStartMs, null, nowMs),
      completed: isOpen || isClosed,
      papersForwarded: isForwarded,
      message: isClosed
        ? 'Examination has been closed.'
        : isOpen
        ? 'Examination is currently IN PROGRESS.'
        : isForwarded
        ? `Question paper received. Open the examination at ${formatIST(sessionStartMs)}.`
        : `Awaiting paper from Associate Dean (due ${formatIST(forward5mMs)}).`,
      sessionId,
      sessionDate: session.date || session.sessionDate,
      sessionStartTime: session.startTime,
      openTime: formatIST(sessionStartMs),
    });

    if (isOpen) {
      reminders.push({
        action: 'CLOSE_EXAMINATION',
        actionLabel: 'Close Examination',
        dueAt: session.endTime
          ? new Date(parseSessionTime(session.date || session.sessionDate, session.endTime)).toISOString()
          : null,
        dueAtFormatted: session.endTime ? formatIST(parseSessionTime(session.date || session.sessionDate, session.endTime)) : null,
        status: isClosed ? 'COMPLETED' : 'DUE',
        completed: isClosed,
        message: isClosed
          ? 'Examination has been closed.'
          : 'Examination is in progress. Close it after the scheduled examination duration.',
        sessionId,
        sessionDate: session.date || session.sessionDate,
        sessionStartTime: session.startTime,
      });
    }
  }

  return {
    sessionFound: true,
    sessionId,
    sessionDate: session.date || session.sessionDate,
    sessionStartTime: session.startTime,
    sessionStartFormatted: formatIST(sessionStartMs),
    paperWorkflowState: session.paperWorkflowState || WORKFLOW_STATES.DRAFT,
    sessionStatus: session.status,
    reminders,
    computedAt: now.toISOString(),
  };
}

/**
 * Get all pending/due reminders for a role across all sessions
 */
async function getAllRemindersForRole(role, userDeptCode = null, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const sessions = await db.collection('exam_sessions').find({}).sort({ date: 1, startTime: 1 }).toArray();

  const results = [];
  for (const session of sessions) {
    const result = await getReminderStatus(session.sessionId, role, userDeptCode, db);
    if (result.sessionFound) {
      results.push(result);
    }
  }
  return results;
}

module.exports = {
  getReminderStatus,
  getAllRemindersForRole,
};
