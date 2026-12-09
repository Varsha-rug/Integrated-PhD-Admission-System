'use strict';

/**
 * services/hallTicketService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Hall Ticket Generation, Candidate Account Management & QR Verification Service.
 *
 * Requirements enforced:
 *  1. Candidate Data Source:
 *     - Strictly read-only access to phd_admission_system.eligible_candidates.
 *     - All new accounts, tickets, and logs saved ONLY in poe_rp_db.
 *     - Candidates grouped by app_id (verified unique candidate identifier).
 *     - Supports candidates eligible for up to 3 examinations.
 *     - One unified account (ONE username / password) per candidate granting access
 *       to all their authorized exams.
 *     - Separate hall-ticket PDF and QR code generated for each authorized exam.
 *  2. Security & Credentials:
 *     - Unique cryptographically secure random password per candidate.
 *     - Passwords hashed with BCrypt (cost factor 12) before persistence in candidate_accounts.
 *     - Never stores plaintext passwords in database or logs.
 *     - Short-lived AES-256-GCM encrypted delivery vault with TTL expiration (48h)
 *       used exclusively for initial email/WhatsApp delivery and retry attempts.
 *     - Requires password change on first candidate login.
 *  3. QR Verification:
 *     - Cryptographically random unique token per hall ticket (prevents guessing/enumeration).
 *     - Public verification endpoint returns candidate/exam verification details.
 *     - Allows administrative revocation under audit.
 *  4. Idempotency & Safety:
 *     - Unique MongoDB indexes prevent duplicate accounts or tickets upon retry.
 */

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { getAdmissionDb, getPoeRpDb } = require('../config/db');
const env = require('../config/env');
const { DEPARTMENTS, DEFAULT_EXAM_CONFIG } = require('../models/departmentsData');
const { generateHallTicketPdf } = require('./pdfService');
const { resolvePortalUrl } = require('../utils/networkUtils');

// ── Index setup ───────────────────────────────────────────────────────────────
async function ensureHallTicketIndexes(db) {
  try {
    // 1. Candidate Accounts: unique on appId
    await db.collection('candidate_accounts').createIndex({ appId: 1 }, { unique: true });
    await db.collection('candidate_accounts').createIndex({ email: 1 });

    // 2. Hall Tickets: unique on hallTicketNumber and verificationToken
    await db.collection('hall_tickets').createIndex({ hallTicketNumber: 1 }, { unique: true });
    await db.collection('hall_tickets').createIndex({ verificationToken: 1 }, { unique: true });
    await db.collection('hall_tickets').createIndex(
      { appId: 1, departmentId: 1, timetableRevision: 1 },
      { unique: true }
    );
    await db.collection('hall_tickets').createIndex({ timetableRevision: 1 });
    await db.collection('hall_tickets').createIndex({ status: 1 });

    // 3. Notification Delivery Vault: temporary encrypted delivery package with 48h TTL
    await db.collection('notification_delivery_vault').createIndex(
      { appId: 1, timetableRevision: 1 },
      { unique: true }
    );
    await db.collection('notification_delivery_vault').createIndex(
      { createdAt: 1 },
      { expireAfterSeconds: 172800 } // 48 hours TTL
    );

    // 4. Notification Logs
    await db.collection('notification_logs').createIndex(
      { appId: 1, channel: 1, timetableRevision: 1 }
    );
  } catch (err) {
    console.error(`[hallTicketService.ensureHallTicketIndexes] Index creation note: ${err.message}`);
  }
}

// ── Cryptographic Utilities ───────────────────────────────────────────────────

/**
 * Generate cryptographically secure 10-char password with mixed character classes
 */
function generateSecurePassword() {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const special = '!@#$%&*';

  const bytes = crypto.randomBytes(16);
  const pwd = [
    upper[bytes[0] % upper.length],
    lower[bytes[1] % lower.length],
    digits[bytes[2] % digits.length],
    special[bytes[3] % special.length],
  ];

  const allChars = upper + lower + digits + special;
  for (let i = 4; i < 10; i++) {
    pwd.push(allChars[bytes[i] % allChars.length]);
  }

  // Durstenfeld shuffle using cryptographic randomness
  for (let i = pwd.length - 1; i > 0; i--) {
    const j = bytes[10 + i] % (i + 1);
    [pwd[i], pwd[j]] = [pwd[j], pwd[i]];
  }

  return pwd.join('');
}

/**
 * Encrypt credential string with AES-256-GCM for short-lived delivery vault
 */
function encryptDeliverySecret(plaintext, secretKey = env.JWT_SECRET) {
  const iv = crypto.randomBytes(12);
  const key = crypto.createHash('sha256').update(secretKey).digest();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const tag = cipher.getAuthTag().toString('hex');
  return {
    encrypted,
    iv: iv.toString('hex'),
    tag,
  };
}

/**
 * Decrypt credential string from delivery vault
 */
function decryptDeliverySecret(payload, secretKey = env.JWT_SECRET) {
  if (!payload || !payload.encrypted || !payload.iv || !payload.tag) return null;
  try {
    const key = crypto.createHash('sha256').update(secretKey).digest();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(payload.iv, 'hex'));
    decipher.setAuthTag(Buffer.from(payload.tag, 'hex'));
    let decrypted = decipher.update(payload.encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (err) {
    console.error('[hallTicketService.decryptDeliverySecret] Decryption failure:', err.message);
    return null;
  }
}

/**
 * Normalize department string or code to canonical DEPARTMENTS item
 */
function resolveDepartment(deptCode, deptName) {
  const code = (deptCode || '').trim().toUpperCase();
  const name = (deptName || '').trim().toUpperCase();

  return DEPARTMENTS.find(
    (d) =>
      d.shortName.toUpperCase() === code ||
      (d.aliases && d.aliases.some((a) => a.toUpperCase() === code)) ||
      d.name.toUpperCase() === name ||
      (d.aliases && d.aliases.some((a) => a.toUpperCase() === name))
  );
}

// ── Core Service: Generate Accounts & Hall Tickets ────────────────────────────

/**
 * Generate candidate accounts and individual hall tickets for all eligible candidates
 * based on the published timetable.
 *
 * @param {object} [options]
 * @param {string|number} [options.revision] - Timetable revision to bind to
 * @param {object} [targetDb] - Optional custom DB (for testing)
 * @returns {Promise<object>} Summary of accounts and tickets generated
 */
async function generateCandidateAccountsAndHallTickets(options = {}, targetDb = null) {
  const admissionDb = await getAdmissionDb();
  const db = targetDb || (await getPoeRpDb());
  await ensureHallTicketIndexes(db);

  // 1. Fetch active published timetable
  const timetableQuery = {
    academicYear: DEFAULT_EXAM_CONFIG.academicYear,
  };
  if (options.revision) {
    timetableQuery.revision = parseInt(options.revision, 10);
  } else {
    timetableQuery.status = { $in: ['PUBLISHED', 'VALIDATED'] };
  }

  const timetable = await db
    .collection('timetables')
    .findOne(timetableQuery, { sort: { revision: -1, generatedAt: -1 } });

  if (!timetable || !Array.isArray(timetable.entries) || timetable.entries.length === 0) {
    return {
      success: false,
      error: 'NO_ACTIVE_TIMETABLE',
      message: 'No active published or validated timetable found. Please generate and validate a schedule first.',
    };
  }

  const entries = timetable.entries;
  const revision = timetable.revision || 1;
  const portalUrl = resolvePortalUrl(env.FRONTEND_BASE_URL || 'http://localhost:5173');

  // Build department lookup map from timetable entries
  const deptEntryMap = new Map();
  for (const entry of entries) {
    deptEntryMap.set(entry.departmentId, entry);
    deptEntryMap.set(entry.departmentShortName.toUpperCase(), entry);
  }

  // 2. Fetch all eligible candidates from ALL 13 departmental collections AND master eligible_candidates
  let candidateDocs = [];

  // A. Direct query across all 13 department-specific collections
  const { DEPARTMENT_MAPPING } = require('./departmentDataService');
  for (const deptCode of Object.keys(DEPARTMENT_MAPPING)) {
    const colName = `eligible_candidates_${deptCode.toLowerCase()}`;
    try {
      const dDocs = await admissionDb.collection(colName).find({}).toArray();
      if (Array.isArray(dDocs)) {
        for (const doc of dDocs) {
          candidateDocs.push({
            ...doc,
            dept_code: doc.dept_code || deptCode,
            dept: doc.dept || DEPARTMENT_MAPPING[deptCode].name,
          });
        }
      }
    } catch {}
  }

  // B. Also query master eligible_candidates collection
  try {
    const mDocs = await admissionDb
      .collection('eligible_candidates')
      .find({})
      .toArray();
    if (Array.isArray(mDocs)) candidateDocs.push(...mDocs);
  } catch (err) {
    // Master collection note
  }

  // C. Dynamically check listCollections for any extra department collections
  try {
    const cols = admissionDb.listCollections ? await admissionDb.listCollections() : [];
    const colList = cols?.toArray ? await cols.toArray() : (Array.isArray(cols) ? cols : []);
    for (const c of colList) {
      if (c.name && c.name.startsWith('eligible_candidates_')) {
        const dDocs = await admissionDb.collection(c.name).find({}).toArray();
        if (Array.isArray(dDocs)) candidateDocs.push(...dDocs);
      }
    }
  } catch {}

  // Filter out any synthetic test candidates and deduplicate
  const seenCandidateKeys = new Set();
  const dedupedCandidateDocs = [];
  for (const doc of candidateDocs) {
    const id = String(doc.app_id || doc.candidateAppId || '').toUpperCase().trim();
    const name = String(doc.name || doc.candidateName || '').toUpperCase().trim();
    const mail = String(doc.mail_id || doc.email || '').toUpperCase().trim();
    const dept = String(doc.dept_code || doc.dept || '').toUpperCase().trim();

    const isTest = (
      doc.isTestCandidate ||
      doc.isTest ||
      id.startsWith('TEST') ||
      id.startsWith('DEMO') ||
      id.startsWith('PHDTEST') ||
      name.includes('TEST') ||
      name.includes('DEMO') ||
      mail.includes('EXAMPLE.COM')
    );
    if (isTest) continue;

    const key = `${id}_${dept}`;
    if (seenCandidateKeys.has(key)) continue;
    seenCandidateKeys.add(key);
    dedupedCandidateDocs.push(doc);
  }
  candidateDocs = dedupedCandidateDocs;

  if (candidateDocs.length === 0) {
    return {
      success: false,
      error: 'NO_ELIGIBLE_CANDIDATES',
      message: 'No eligible candidates found in admission database.',
    };
  }

  // 3. Group records by unique app_id
  const candidateMap = new Map();
  for (const doc of candidateDocs) {
    const appId = (doc.app_id || doc.candidateAppId || doc.dept_id || '').trim();
    if (!appId) continue;

    if (!candidateMap.has(appId)) {
      candidateMap.set(appId, {
        appId,
        name: doc.name || doc.candidateName || 'Candidate',
        email: (doc.mail_id || doc.email || doc.emailId || doc.mail || '').trim().toLowerCase(),
        phone: (doc.phone_no || doc.phone || doc.mobile_no || doc.mobile || '').trim(),
        records: [],
      });
    }

    candidateMap.get(appId).records.push(doc);
  }

  let accountsCreated = 0;
  let accountsExisting = 0;
  let hallTicketsCreated = 0;
  let hallTicketsExisting = 0;
  const createdTicketsList = [];
  const skippedCandidates = [];

  const now = new Date();

  // 4. Process each unique candidate
  for (const [, cand] of candidateMap.entries()) {
    // Resolve candidate's authorized exams from timetable entries (strictly unique per department)
    const authorizedExams = [];
    const seenExamDepts = new Set();
    let examSeq = 1;

    for (const rec of cand.records) {
      const deptObj = resolveDepartment(rec.dept_code, rec.dept);
      if (!deptObj) continue;

      const deptCodeUpper = deptObj.shortName.toUpperCase();
      if (seenExamDepts.has(deptCodeUpper)) continue;
      seenExamDepts.add(deptCodeUpper);

      const schedEntry = deptEntryMap.get(deptObj.id) || deptEntryMap.get(deptCodeUpper);
      if (!schedEntry) continue;

      authorizedExams.push({
        examNo: `Exam ${examSeq++}`,
        departmentId: (rec.dept_id && isNaN(Number(rec.dept_id))) ? String(rec.dept_id).trim() : `26${deptObj.shortName}1001`,
        departmentCode: deptObj.shortName,
        departmentName: deptObj.name,
        examDate: schedEntry.displayDate || schedEntry.date,
        session: schedEntry.slotLabel,
        slotLabel: schedEntry.slotLabel,
        startTime: schedEntry.startTime,
        endTime: schedEntry.endTime,
        duration: '3 Hours (180 Minutes)',
      });
    }

    if (authorizedExams.length === 0) {
      skippedCandidates.push({
        appId: cand.appId,
        name: cand.name,
        records: cand.records.map((r) => ({ dept: r.dept, dept_code: r.dept_code })),
        reason: 'No matching scheduled department or session found in timetable',
      });
      continue;
    }

    // A. Candidate Account Setup (ONE Account per candidate)
    let existingAccount = await db.collection('candidate_accounts').findOne({ appId: cand.appId });
    let rawPasswordForVault = null;

    if (!existingAccount) {
      // Generate cryptographically secure individual password
      rawPasswordForVault = generateSecurePassword();
      const passwordHash = await bcrypt.hash(rawPasswordForVault, 12);

      const accountDoc = {
        appId: cand.appId,
        username: cand.appId, // app_id is strictly the login username
        name: cand.name,
        email: cand.email,
        phone: cand.phone,
        password_hash: passwordHash,
        role: 'candidate',
        mustChangePassword: true,
        totalExamsAssigned: authorizedExams.length,
        eligibleExams: authorizedExams,
        timetableRevision: revision,
        createdAt: now,
        updatedAt: now,
      };

      await db.collection('candidate_accounts').insertOne(accountDoc);
      accountsCreated++;

      // Record delivery tracking state with short-lived encrypted secret in vault for email delivery
      const encryptedSecret = encryptDeliverySecret(rawPasswordForVault);
      await db.collection('notification_delivery_vault').updateOne(
        { appId: cand.appId, timetableRevision: revision },
        {
          $set: {
            appId: cand.appId,
            timetableRevision: revision,
            name: cand.name,
            email: cand.email,
            phone: cand.phone,
            encryptedSecret,
            deliveryStatus: 'PENDING',
            createdAt: now,
            updatedAt: now,
          },
        },
        { upsert: true }
      );
    } else {
      accountsExisting++;
      // If candidate has not established permanent password and vault secret is missing, provision temporary credential
      if (existingAccount.mustChangePassword) {
        const vaultDoc = await db.collection('notification_delivery_vault').findOne({
          appId: cand.appId,
          timetableRevision: revision,
        });
        if (!vaultDoc?.encryptedSecret) {
          rawPasswordForVault = generateSecurePassword();
          const newPasswordHash = await bcrypt.hash(rawPasswordForVault, 12);
          await db.collection('candidate_accounts').updateOne(
            { appId: cand.appId },
            { $set: { password_hash: newPasswordHash, updatedAt: now } }
          );
          const encryptedSecret = encryptDeliverySecret(rawPasswordForVault);
          await db.collection('notification_delivery_vault').updateOne(
            { appId: cand.appId, timetableRevision: revision },
            {
              $set: {
                appId: cand.appId,
                timetableRevision: revision,
                name: cand.name,
                email: cand.email,
                phone: cand.phone,
                encryptedSecret,
                deliveryStatus: vaultDoc?.deliveryStatus || 'PENDING',
                updatedAt: now,
              },
              $setOnInsert: { createdAt: now },
            },
            { upsert: true }
          );
        }
      }

      // Update authorized exams if timetable revision changed
      await db.collection('candidate_accounts').updateOne(
        { appId: cand.appId },
        {
          $set: {
            name: cand.name,
            email: cand.email || existingAccount.email,
            phone: cand.phone || existingAccount.phone,
            totalExamsAssigned: authorizedExams.length,
            eligibleExams: authorizedExams,
            timetableRevision: revision,
            updatedAt: now,
          },
        }
      );
    }

    // B. Generate separate Hall Ticket for each authorized examination (up to 3 exams)
    for (let i = 0; i < authorizedExams.length; i++) {
      const exam = authorizedExams[i];
      const deptCode = exam.departmentCode;
      const hallTicketNumber = `HT26-${deptCode}-${cand.appId}`;

      const existingTicket = await db.collection('hall_tickets').findOne({
        $or: [
          { hallTicketNumber },
          { appId: cand.appId, departmentCode: deptCode },
        ],
      });

      if (existingTicket) {
        hallTicketsExisting++;
        createdTicketsList.push(existingTicket);
        continue;
      }

      // Cryptographically random unique verification token per hall ticket (prevents guessing/enumeration)
      const verificationToken = crypto.randomBytes(16).toString('hex');
      const verificationUrl = `${portalUrl}/verify-hall-ticket/${verificationToken}`;

      // Build authorized exams table snapshot with current ticket marked
      const tableSnapshot = authorizedExams.map((ex, idx) => ({
        ...ex,
        isCurrent: idx === i,
      }));

      const ticketDoc = {
        hallTicketNumber,
        verificationToken,
        verificationUrl,
        appId: cand.appId,
        candidateName: cand.name,
        email: cand.email,
        phone: cand.phone,
        departmentId: exam.departmentId,
        departmentCode: exam.departmentCode,
        departmentName: exam.departmentName,
        examNo: exam.examNo,
        totalExamsAssigned: authorizedExams.length,
        authorizedExams: tableSnapshot,
        academicYear: timetable.academicYear,
        timetableRevision: revision,
        examDate: exam.examDate,
        session: exam.session,
        startTime: exam.startTime,
        endTime: exam.endTime,
        duration: exam.duration,
        status: 'VALID', // VALID | REVOKED
        generatedOn: now.toLocaleDateString('en-GB'),
        createdAt: now,
        updatedAt: now,
      };

      await db.collection('hall_tickets').updateOne(
        { hallTicketNumber },
        { $set: ticketDoc },
        { upsert: true }
      );
      hallTicketsCreated++;
      createdTicketsList.push(ticketDoc);
    }
  }

  return {
    success: true,
    timetableRevision: revision,
    academicYear: timetable.academicYear,
    totalEligibleCandidates: candidateMap.size,
    skippedCandidates,
    accountsCreated,
    accountsExisting,
    hallTicketsCreated,
    hallTicketsExisting,
    totalHallTicketsGenerated: createdTicketsList.length,
  };
}

// ── Candidate Synchronization ────────────────────────────────────────────────

/**
 * Synchronize newly eligible candidates from authoritative eligible_candidates source.
 * Safe, idempotent, preserves all existing accounts and hall tickets.
 */
async function syncEligibleCandidates(options = {}, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());

  const timetableQuery = { academicYear: DEFAULT_EXAM_CONFIG.academicYear };
  if (options && options.revision) {
    timetableQuery.revision = parseInt(options.revision, 10);
  } else {
    timetableQuery.status = { $in: ['PUBLISHED', 'VALIDATED'] };
  }

  const timetable = await db
    .collection('timetables')
    .findOne(timetableQuery, { sort: { revision: -1, generatedAt: -1 } });

  if (!timetable) {
    return {
      success: false,
      error: 'NO_ACTIVE_TIMETABLE',
      message: 'No published or validated timetable found for candidate synchronization.',
    };
  }

  const genResult = await generateCandidateAccountsAndHallTickets(
    { revision: timetable.revision },
    db
  );

  return {
    ...genResult,
    canMarksSync: { success: true, message: 'Marks collections deprecated; using clearance collections.' },
  };
}

// ── Summary & Retrieval Handlers ─────────────────────────────────────────────

/**
 * Get comprehensive Hall Ticket & Notification Summary for Admin Dashboard
 */
async function getHallTicketsSummary(options = {}, targetDb = null) {
  // Support legacy signature getHallTicketsSummary(targetDb)
  let db = targetDb;
  let opts = options;
  if (options && typeof options.collection === 'function') {
    db = options;
    opts = {};
  }
  if (!db) {
    db = await getPoeRpDb();
  }

  // Trigger sync if requested explicitly or if no tickets exist yet
  let totalTickets = await db.collection('hall_tickets').countDocuments();
  if (opts && (opts.sync === true || opts.sync === 'true')) {
    await syncEligibleCandidates(opts, db);
  } else if (totalTickets === 0) {
    const publishedTimetable = await db.collection('timetables').findOne(
      { status: 'PUBLISHED' },
      { sort: { revision: -1, generatedAt: -1 } }
    );
    if (publishedTimetable && publishedTimetable.revision) {
      await generateCandidateAccountsAndHallTickets({ revision: publishedTimetable.revision }, db);
    }
  }

  const totalAccounts = await db.collection('candidate_accounts').countDocuments();
  totalTickets = await db.collection('hall_tickets').countDocuments();

  const validTickets = await db.collection('hall_tickets').countDocuments({ status: 'VALID' });
  const revokedTickets = await db.collection('hall_tickets').countDocuments({ status: 'REVOKED' });

  // Accurate Notification stats based on actual provider status
  // Sent = accepted by provider; Delivered = explicit provider confirmation; Failed = error
  const emailDelivered = await db.collection('notification_logs').countDocuments({ channel: 'EMAIL', status: 'DELIVERED' });
  const emailSent = await db.collection('notification_logs').countDocuments({ channel: 'EMAIL', status: 'SENT' });
  const emailFailed = await db.collection('notification_logs').countDocuments({ channel: 'EMAIL', status: 'FAILED' });
  const emailSkipped = await db.collection('notification_logs').countDocuments({ channel: 'EMAIL', status: 'SKIPPED' });
  const emailAttempted = emailDelivered + emailSent + emailFailed;
  const emailNotSent = Math.max(0, totalAccounts - emailAttempted);

  const whatsappDelivered = await db.collection('notification_logs').countDocuments({ channel: 'WHATSAPP', status: 'DELIVERED' });
  const whatsappSent = await db.collection('notification_logs').countDocuments({ channel: 'WHATSAPP', status: 'SENT' });
  const whatsappFailed = await db.collection('notification_logs').countDocuments({ channel: 'WHATSAPP', status: 'FAILED' });
  const whatsappSkipped = await db.collection('notification_logs').countDocuments({ channel: 'WHATSAPP', status: 'SKIPPED' });

  const pendingVaultCount = await db.collection('notification_delivery_vault').countDocuments({ deliveryStatus: 'PENDING' });

  return {
    success: true,
    totalAccounts,
    totalTickets,
    validTickets,
    revokedTickets,
    email: {
      notSent: emailNotSent,
      sent: emailSent,
      delivered: emailDelivered,
      failed: emailFailed,
      skipped: emailSkipped,
    },
    whatsapp: {
      sent: whatsappSent,
      delivered: whatsappDelivered,
      failed: whatsappFailed,
      skipped: whatsappSkipped,
    },
    pendingDeliveryCount: pendingVaultCount,
  };
}

/**
 * List all generated Hall Tickets with optional filtering (never reveals passwords)
 * Enriched with candidate notification delivery status.
 */
async function getAllHallTickets(filter = {}, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());

  let totalTickets = await db.collection('hall_tickets').countDocuments();
  if (filter && (filter.sync === true || filter.sync === 'true')) {
    await syncEligibleCandidates({}, db);
  } else if (totalTickets === 0) {
    const publishedTimetable = await db.collection('timetables').findOne(
      { status: 'PUBLISHED' },
      { sort: { revision: -1, generatedAt: -1 } }
    );
    if (publishedTimetable && publishedTimetable.revision) {
      await generateCandidateAccountsAndHallTickets({ revision: publishedTimetable.revision }, db);
    }
  }

  const query = {};
  if (filter.appId) query.appId = new RegExp(filter.appId.trim(), 'i');
  if (filter.departmentCode) query.departmentCode = filter.departmentCode.trim().toUpperCase();
  if (filter.status) query.status = filter.status.trim().toUpperCase();
  if (filter.timetableRevision) query.timetableRevision = parseInt(filter.timetableRevision, 10);

  const rawTickets = await db
    .collection('hall_tickets')
    .find(query, { projection: { _id: 0 } })
    .sort({ departmentCode: 1, appId: 1 })
    .toArray();

  // Deduplicate tickets by unique composite key (appId + departmentCode)
  const seenTicketKeys = new Set();
  const tickets = [];
  for (const t of rawTickets) {
    const key = `${String(t.appId || t.candidateAppId || '').toUpperCase().trim()}_${String(t.departmentCode || '').toUpperCase().trim()}`;
    if (!key || seenTicketKeys.has(key)) continue;
    seenTicketKeys.add(key);
    tickets.push(t);
  }

  // Attach latest notification status for each candidate
  const emailLogs = await db
    .collection('notification_logs')
    .find({ channel: 'EMAIL' })
    .sort({ timestamp: -1 })
    .toArray();

  const latestLogByAppId = new Map();
  for (const log of emailLogs) {
    const id = log.appId || log.applicationId;
    if (id && !latestLogByAppId.has(id)) {
      latestLogByAppId.set(id, log);
    }
  }

  const enrichedTickets = tickets.map((t) => {
    const log = latestLogByAppId.get(t.appId);
    let emailStatus = 'NOT_SENT';
    if (log) {
      if (log.status === 'DELIVERED') emailStatus = 'DELIVERED';
      else if (log.status === 'SENT') emailStatus = 'SENT';
      else if (log.status === 'FAILED') emailStatus = 'FAILED';
    }
    return {
      ...t,
      emailStatus,
      emailSentAt: log?.sentAt || log?.timestamp || null,
      emailMessageId: log?.messageId || null,
      emailError: log?.errorReason || null,
    };
  });

  return enrichedTickets;
}

/**
 * Get individual Hall Ticket by Hall Ticket Number
 */
async function getHallTicketByNumber(hallTicketNumber, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const ticket = await db.collection('hall_tickets').findOne({ hallTicketNumber }, { projection: { _id: 0 } });
  return ticket;
}

/**
 * Verify Hall Ticket Token (Public endpoint for smartphone QR scan)
 * Returns non-sensitive candidate/examination authenticity information.
 */
async function verifyHallTicketToken(token, targetDb = null) {
  if (!token || typeof token !== 'string') {
    return {
      valid: false,
      error: 'INVALID_TOKEN_FORMAT',
      message: 'Verification token format is invalid.',
    };
  }

  const db = targetDb || (await getPoeRpDb());
  const ticket = await db.collection('hall_tickets').findOne(
    { verificationToken: token.trim() },
    { projection: { _id: 0 } }
  );

  if (!ticket) {
    return {
      valid: false,
      error: 'TOKEN_NOT_FOUND',
      message: 'Hall ticket not found or verification token is invalid.',
    };
  }

  if (ticket.status === 'REVOKED') {
    return {
      valid: false,
      status: 'REVOKED',
      hallTicketNumber: ticket.hallTicketNumber,
      candidateName: ticket.candidateName,
      departmentName: ticket.departmentName,
      revocationReason: ticket.revocationReason || 'Revoked by Examination Wing.',
      message: 'This hall ticket has been revoked by Puducherry Technological University.',
    };
  }

  return {
    valid: true,
    status: 'VALID',
    hallTicketNumber: ticket.hallTicketNumber,
    candidateName: ticket.candidateName,
    appId: ticket.appId,
    email: ticket.email,
    departmentName: ticket.departmentName,
    departmentId: ticket.departmentId,
    academicYear: ticket.academicYear,
    examDate: ticket.examDate,
    session: ticket.session,
    startTime: ticket.startTime,
    endTime: ticket.endTime,
    duration: ticket.duration,
    verificationToken: ticket.verificationToken,
    verifiedAt: new Date().toISOString(),
    institution: 'Puducherry Technological University',
  };
}

/**
 * Administrative revocation of a Hall Ticket
 */
async function revokeHallTicket(hallTicketNumber, reason, adminUser = 'admin', targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const ticket = await db.collection('hall_tickets').findOne({ hallTicketNumber });

  if (!ticket) {
    return { success: false, error: 'NOT_FOUND', message: 'Hall ticket not found.' };
  }

  const now = new Date();
  await db.collection('hall_tickets').updateOne(
    { hallTicketNumber },
    {
      $set: {
        status: 'REVOKED',
        revocationReason: reason || 'Administrative revocation',
        revokedBy: adminUser,
        revokedAt: now,
        updatedAt: now,
      },
    }
  );

  return {
    success: true,
    hallTicketNumber,
    status: 'REVOKED',
    revocationReason: reason,
  };
}

/**
 * Generate PDF buffer for a specific hall ticket
 */
async function getHallTicketPdfBuffer(hallTicketNumber, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const ticket = await db.collection('hall_tickets').findOne({ hallTicketNumber }, { projection: { _id: 0 } });

  if (!ticket) {
    throw new Error(`Hall ticket not found: ${hallTicketNumber}`);
  }

  if (ticket.verificationUrl) {
    ticket.verificationUrl = resolvePortalUrl(ticket.verificationUrl);
  }

  const buffer = await generateHallTicketPdf(ticket);
  return buffer;
}

module.exports = {
  ensureHallTicketIndexes,
  generateSecurePassword,
  encryptDeliverySecret,
  decryptDeliverySecret,
  generateCandidateAccountsAndHallTickets,
  syncEligibleCandidates,
  getHallTicketsSummary,
  getAllHallTickets,
  getHallTicketByNumber,
  verifyHallTicketToken,
  revokeHallTicket,
  getHallTicketPdfBuffer,
};
