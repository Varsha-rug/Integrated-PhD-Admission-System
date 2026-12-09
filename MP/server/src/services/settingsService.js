'use strict';

/**
 * services/settingsService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Authoritative persistence service for POE-RP portal configuration and settings.
 *
 * Persisted in poe_rp_db.portal_settings collection.
 * Does NOT touch phd_admission_system (which remains strictly read-only).
 */

const { getPoeRpDb } = require('../config/db');

const SETTINGS_DOC_ID = 'active_portal_settings';

const DEFAULT_SETTINGS = {
  _id: SETTINGS_DOC_ID,
  examSettings: {
    defaultDuration: '3 Hours',
    morningStart: '09:00',
    morningEnd: '12:00',
    afternoonStart: '14:00',
    afternoonEnd: '17:00',
    rdReleaseOffsetMinutes: 20,
    deanForwardOffsetMinutes: 5,
    sixtyPercentPolicy: 'STRICT_GREATER',
  },
  systemSettings: {
    academicYear: '2026–27',
    institutionName: 'Puducherry Technological University',
    portalTitle: 'Ph.D. Online Exam Conduction and Result Publishing',
  },
  updatedAt: new Date().toISOString(),
  updatedBy: 'system',
};

/**
 * Validate time format HH:MM (24-hour)
 */
function isValidTimeFormat(val) {
  if (typeof val !== 'string') return false;
  return /^([01]\d|2[0-3]):([0-5]\d)$/.test(val.trim());
}

/**
 * Convert HH:MM to total minutes from midnight for order comparison
 */
function timeToMinutes(val) {
  const [h, m] = val.trim().split(':').map(Number);
  return h * 60 + m;
}

/**
 * getSettings()
 * Retrieves the persisted portal settings from poe_rp_db.
 * If no document exists yet, seeds and returns DEFAULT_SETTINGS.
 */
async function getSettings(targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const col = db.collection('portal_settings');

  let settings = await col.findOne({ _id: SETTINGS_DOC_ID });

  if (!settings) {
    const docToInsert = { ...DEFAULT_SETTINGS, createdAt: new Date().toISOString() };
    await col.insertOne(docToInsert);
    settings = docToInsert;
  }

  return {
    examSettings: settings.examSettings || DEFAULT_SETTINGS.examSettings,
    systemSettings: settings.systemSettings || DEFAULT_SETTINGS.systemSettings,
    updatedAt: settings.updatedAt || new Date().toISOString(),
    updatedBy: settings.updatedBy || 'system',
  };
}

/**
 * updateExamSettings(input, username)
 * Validates and updates examination scheduling parameters in poe_rp_db.
 */
async function updateExamSettings(input, username = 'admin') {
  if (!input || typeof input !== 'object') {
    throw { statusCode: 400, message: 'Invalid payload: examination settings must be an object.' };
  }

  const { defaultDuration, morningStart, morningEnd, afternoonStart, afternoonEnd } = input;

  // 1. Validate duration
  if (!defaultDuration || typeof defaultDuration !== 'string' || defaultDuration.trim().length === 0) {
    throw { statusCode: 400, message: 'Default exam duration is required (e.g. "3 Hours").' };
  }

  // 2. Validate time strings format
  if (!isValidTimeFormat(morningStart)) {
    throw { statusCode: 400, message: 'Morning start time must be in HH:MM format (e.g. "09:00").' };
  }
  if (!isValidTimeFormat(morningEnd)) {
    throw { statusCode: 400, message: 'Morning end time must be in HH:MM format (e.g. "12:00").' };
  }
  if (!isValidTimeFormat(afternoonStart)) {
    throw { statusCode: 400, message: 'Afternoon start time must be in HH:MM format (e.g. "14:00").' };
  }
  if (!isValidTimeFormat(afternoonEnd)) {
    throw { statusCode: 400, message: 'Afternoon end time must be in HH:MM format (e.g. "17:00").' };
  }

  // 3. Validate chronological order
  const mStartMin = timeToMinutes(morningStart);
  const mEndMin = timeToMinutes(morningEnd);
  const aStartMin = timeToMinutes(afternoonStart);
  const aEndMin = timeToMinutes(afternoonEnd);

  if (mStartMin >= mEndMin) {
    throw { statusCode: 400, message: 'Morning slot start time must be earlier than morning end time.' };
  }
  if (mEndMin > aStartMin) {
    throw { statusCode: 400, message: 'Morning slot must end before or when the afternoon slot begins.' };
  }
  if (aStartMin >= aEndMin) {
    throw { statusCode: 400, message: 'Afternoon slot start time must be earlier than afternoon end time.' };
  }

  const sanitizedExamSettings = {
    defaultDuration: defaultDuration.trim(),
    morningStart: morningStart.trim(),
    morningEnd: morningEnd.trim(),
    afternoonStart: afternoonStart.trim(),
    afternoonEnd: afternoonEnd.trim(),
    rdReleaseOffsetMinutes: input.rdReleaseOffsetMinutes !== undefined && !isNaN(Number(input.rdReleaseOffsetMinutes))
      ? Number(input.rdReleaseOffsetMinutes)
      : 20,
    deanForwardOffsetMinutes: input.deanForwardOffsetMinutes !== undefined && !isNaN(Number(input.deanForwardOffsetMinutes))
      ? Number(input.deanForwardOffsetMinutes)
      : 5,
    sixtyPercentPolicy: input.sixtyPercentPolicy === 'GREATER_EQUAL' ? 'GREATER_EQUAL' : 'STRICT_GREATER',
  };

  const db = await getPoeRpDb();
  const col = db.collection('portal_settings');

  const now = new Date().toISOString();
  await col.updateOne(
    { _id: SETTINGS_DOC_ID },
    {
      $set: {
        examSettings: sanitizedExamSettings,
        updatedAt: now,
        updatedBy: username,
      },
      $setOnInsert: {
        systemSettings: DEFAULT_SETTINGS.systemSettings,
        createdAt: now,
      },
    },
    { upsert: true }
  );

  return getSettings();
}

/**
 * updateSystemSettings(input, username)
 * Validates and updates general system preferences in poe_rp_db.
 */
async function updateSystemSettings(input, username = 'admin') {
  if (!input || typeof input !== 'object') {
    throw { statusCode: 400, message: 'Invalid payload: system settings must be an object.' };
  }

  const { academicYear, institutionName, portalTitle } = input;

  if (!academicYear || typeof academicYear !== 'string' || academicYear.trim().length === 0) {
    throw { statusCode: 400, message: 'Academic year is required (e.g. "2026–27").' };
  }

  if (!institutionName || typeof institutionName !== 'string' || institutionName.trim().length < 2) {
    throw { statusCode: 400, message: 'Institution name must be at least 2 characters.' };
  }

  if (!portalTitle || typeof portalTitle !== 'string' || portalTitle.trim().length < 2) {
    throw { statusCode: 400, message: 'Portal title must be at least 2 characters.' };
  }

  const sanitizedSystemSettings = {
    academicYear: academicYear.trim(),
    institutionName: institutionName.trim(),
    portalTitle: portalTitle.trim(),
  };

  const db = await getPoeRpDb();
  const col = db.collection('portal_settings');

  const now = new Date().toISOString();
  await col.updateOne(
    { _id: SETTINGS_DOC_ID },
    {
      $set: {
        systemSettings: sanitizedSystemSettings,
        updatedAt: now,
        updatedBy: username,
      },
      $setOnInsert: {
        examSettings: DEFAULT_SETTINGS.examSettings,
        createdAt: now,
      },
    },
    { upsert: true }
  );

  return getSettings();
}

module.exports = {
  getSettings,
  updateExamSettings,
  updateSystemSettings,
  DEFAULT_SETTINGS,
};
