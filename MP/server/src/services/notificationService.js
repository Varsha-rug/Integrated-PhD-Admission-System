'use strict';

/**
 * services/notificationService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Institutional Email Notification Service for POE-RP.
 *
 * Responsibilities:
 *  1. Timetable Publication Notifications:
 *     - Fetches eligible applications (published_eligibility_result === 'ELIGIBLE')
 *       for departments scheduled in the published timetable.
 *     - Gathers applicant contact info (email) from phd_admission_system (READ-ONLY).
 *     - Formats clear, institutional emails with:
 *         * Date, time slot, duration (3 hours)
 *         * Candidate department & application ID
 *         * Examination portal login URL
 *         * Instruction to log in using registered email address & existing password
 *  2. Idempotency & Tracking:
 *     - Records delivery logs in poe_rp_db.notification_logs.
 *     - Prevents duplicate email dispatch for the same application ID and timetable revision.
 *  3. Mock / Test Mode Support:
 *     - In test environments or when EMAIL_MOCK === true, simulates transport without sending real emails.
 *     - Records all sent mock payloads in memory for test verification.
 *  4. Retry Mechanism:
 *     - Allows retrying failed notifications without resending already-sent ones.
 */

const nodemailer = require('nodemailer');
const bcrypt = require('bcryptjs');
const env = require('../config/env');
const { getAdmissionDb, getPoeRpDb } = require('../config/db');
const { DEPARTMENTS } = require('../models/departmentsData');

// In-memory log of dispatched emails when in mock/test mode
const mockSentEmails = [];
// In-memory log of dispatched WhatsApp messages when in mock/test mode
const mockSentWhatsApp = [];

// Concurrency lock to prevent duplicate dispatch requests from double-clicking
let isDispatchInProgress = false;

/**
 * Safely masks email for logging and diagnostic output
 * Never leaks full credentials, passwords, or personal details.
 * e.g. "candidate.john@domain.com" -> "c***n@domain.com"
 */
function maskEmail(email) {
  if (!email || typeof email !== 'string') return '***@***';
  const trimmed = email.trim();
  const atIdx = trimmed.indexOf('@');
  if (atIdx <= 0) return '***@***';
  const user = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx + 1);
  if (user.length <= 2) {
    return `${user[0]}***@${domain}`;
  }
  return `${user[0]}***${user.slice(-1)}@${domain}`;
}

/**
 * Safely masks phone number for logging
 */
function maskPhone(phone) {
  if (!phone || typeof phone !== 'string') return '***';
  const clean = phone.replace(/\D/g, '');
  if (clean.length < 4) return '***';
  return `${clean.slice(0, 2)}****${clean.slice(-2)}`;
}

/**
 * RFC 5322 compliant recipient email validation
 */
function isValidEmail(email) {
  if (!email || typeof email !== 'string') return false;
  const trimmed = email.trim();
  if (trimmed.length < 5 || trimmed.length > 254) return false;
  const re = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
  return re.test(trimmed);
}

/**
 * Check if SMTP credentials are configured and valid
 */
function isSmtpConfigured() {
  if (process.env.EMAIL_MOCK === 'true') return true;
  const rawPass = process.env.SMTP_PASS !== undefined
    ? process.env.SMTP_PASS
    : (process.env.SMTP_PASSWORD !== undefined ? process.env.SMTP_PASSWORD : (env.SMTP_PASS || env.SMTP_PASSWORD));
  const pass = String(rawPass || '').trim().replace(/\s+/g, '');
  const user = process.env.SMTP_USER || env.SMTP_USER || 'ptuphdexamination@gmail.com';
  const host = process.env.SMTP_HOST || env.SMTP_HOST || 'smtp.gmail.com';
  const port = parseInt(process.env.SMTP_PORT || env.SMTP_PORT || '587', 10);
  return Boolean(host && port && user && pass && pass !== '' && !pass.includes('your_'));
}

let cachedTransporter = null;

/**
 * Get nodemailer transporter instance with connection pooling and socket reuse
 */
function getTransporter(forceRefresh = false) {
  if (cachedTransporter && !forceRefresh) {
    return cachedTransporter;
  }

  if (process.env.EMAIL_MOCK === 'true') {
    cachedTransporter = {
      isMock: true,
      sendMail: async (mailOptions) => {
        const sentRecord = {
          ...mailOptions,
          messageId: `mock-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
          timestamp: new Date(),
        };
        mockSentEmails.push(sentRecord);
        return { messageId: sentRecord.messageId, response: '250 Mock email accepted' };
      },
      verify: (cb) => cb(null, true),
    };
    return cachedTransporter;
  }

  const host = process.env.SMTP_HOST || env.SMTP_HOST || 'smtp.gmail.com';
  const port = parseInt(process.env.SMTP_PORT || env.SMTP_PORT || '465', 10);
  const secure = process.env.SMTP_SECURE !== undefined
    ? process.env.SMTP_SECURE === 'true'
    : (port === 465);
  const user = process.env.SMTP_USER || env.SMTP_USER || 'ptuphdexamination@gmail.com';
  const rawPass = process.env.SMTP_PASS !== undefined
    ? process.env.SMTP_PASS
    : (process.env.SMTP_PASSWORD !== undefined ? process.env.SMTP_PASSWORD : (env.SMTP_PASS || env.SMTP_PASSWORD));
  const pass = String(rawPass || '').trim().replace(/\s+/g, '');

  if (!pass || pass === '' || pass.includes('your_')) {
    cachedTransporter = {
      isUnconfigured: true,
      sendMail: async () => {
        const err = new Error(
          'SMTP_CONFIG_ERROR: SMTP credentials (SMTP_PASS) are not configured in server/.env. Please configure your 16-character Gmail App Password or SMTP credentials.'
        );
        err.code = 'EAUTH';
        throw err;
      },
      verify: (cb) => cb(new Error('SMTP_CONFIG_ERROR: SMTP credentials are not configured in server/.env.')),
    };
    return cachedTransporter;
  }

  cachedTransporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: {
      user,
      pass,
    },
    pool: true,
    maxConnections: parseInt(process.env.SMTP_MAX_CONNECTIONS || '5', 10),
    maxMessages: parseInt(process.env.SMTP_MAX_MESSAGES || '100', 10),
    tls: {
      rejectUnauthorized: false,
    },
  });

  return cachedTransporter;
}

/**
 * Execute worker function over items with controlled asynchronous concurrency
 */
async function runWithConcurrency(items, limit, workerFn) {
  const executing = new Set();
  const results = [];
  for (const item of items) {
    const p = Promise.resolve().then(() => workerFn(item)).finally(() => executing.delete(p));
    executing.add(p);
    results.push(p);
    if (executing.size >= limit) {
      await Promise.race(executing);
    }
  }
  return Promise.allSettled(results);
}

/**
 * Get dispatch job status by jobId
 */
async function getDispatchJobStatus(jobId, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  return db.collection('dispatch_jobs').findOne({ jobId });
}

/**
 * Get most recent dispatch job status
 */
async function getLatestDispatchJob(targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  return db.collection('dispatch_jobs').findOne({}, { sort: { startedAt: -1 } });
}

/**
 * Retrieve existing plaintext temporary password from delivery vault,
 * or generate, hash, and provision a new synchronized credential.
 *
 * Ensures the candidate's password in candidate_accounts.password_hash
 * and the plaintext password sent via email are ALWAYS 100% matched.
 */
async function getOrProvisionCandidatePassword(db, appId, account = null, effectiveRevision = 1) {
  const {
    encryptDeliverySecret,
    decryptDeliverySecret,
    generateSecurePassword,
  } = require('./hallTicketService');

  let plaintextPassword = null;
  const now = new Date();
  const rev = effectiveRevision ? parseInt(effectiveRevision, 10) : 1;

  // 1. Try finding existing secret in notification_delivery_vault
  const vaultDoc = await db.collection('notification_delivery_vault').findOne({
    appId,
    timetableRevision: rev,
  });

  if (vaultDoc?.encryptedSecret) {
    try {
      plaintextPassword = decryptDeliverySecret(vaultDoc.encryptedSecret);
    } catch (e) {
      console.warn(`[getOrProvisionCandidatePassword] Decryption failed for ${appId}: ${e.message}`);
    }
  }

  // Fallback to any vault secret for this candidate regardless of revision
  if (!plaintextPassword) {
    const fallbackVault = await db.collection('notification_delivery_vault').findOne(
      { appId },
      { sort: { updatedAt: -1, createdAt: -1 } }
    );
    if (fallbackVault?.encryptedSecret) {
      try {
        plaintextPassword = decryptDeliverySecret(fallbackVault.encryptedSecret);
      } catch (e) {
        // ignore
      }
    }
  }

  // 2. If no plaintext password found in vault or decryption failed, generate a fresh secure password
  if (!plaintextPassword) {
    plaintextPassword = generateSecurePassword();
  }

  // 3. Ensure candidate_accounts and notification_delivery_vault are in exact sync with plaintextPassword
  const candAccount = await db.collection('candidate_accounts').findOne({ appId });
  let needPasswordUpdate = !candAccount || !candAccount.password_hash;

  if (candAccount && candAccount.password_hash) {
    const isMatch = await bcrypt.compare(plaintextPassword, candAccount.password_hash);
    if (!isMatch) {
      needPasswordUpdate = true;
    }
  }

  if (needPasswordUpdate) {
    const newPasswordHash = await bcrypt.hash(plaintextPassword, 12);
    await db.collection('candidate_accounts').updateOne(
      { appId },
      {
        $set: {
          password_hash: newPasswordHash,
          updatedAt: now,
          ...(account?.name && { name: account.name }),
          ...(account?.email && { email: account.email }),
          ...(account?.phone && { phone: account.phone }),
        },
        $setOnInsert: {
          appId,
          role: 'student',
          status: 'ACTIVE',
          mustChangePassword: true,
          createdAt: now,
        },
      },
      { upsert: true }
    );
  }

  // Also guarantee the vault has this encrypted secret stored
  const encSecret = encryptDeliverySecret(plaintextPassword);
  await db.collection('notification_delivery_vault').updateOne(
    { appId, timetableRevision: rev },
    {
      $set: {
        appId,
        timetableRevision: rev,
        name: account?.name || candAccount?.name || '',
        email: account?.email || candAccount?.email || '',
        phone: account?.phone || candAccount?.phone || '',
        encryptedSecret: encSecret,
        deliveryStatus: 'PENDING',
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true }
  );

  return plaintextPassword;
}

/**
 * Format timetable notification email body (HTML & Plain Text)
 */
function formatTimetableEmail({ applicantName, email, applicationId, departmentName, examDate, slotLabel, timeRange, portalUrl, password }) {
  const subject = `Puducherry Technological University — Ph.D. Entrance Examination Schedule & Credentials (${departmentName})`;
  const displayPass = password || 'Provided in your credentials email';
  
  const text = `Dear Candidate (${applicantName || 'Candidate'}),

Your application (${applicationId}) for the Ph.D. Entrance Examination (Academic Year 2026–27) in the Department of ${departmentName} has been scheduled.

EXAMINATION DETAILS:
- Department: ${departmentName}
- Date: ${examDate}
- Slot: ${slotLabel} (${timeRange})
- Duration: 3 Hours (180 Minutes)
- Examination Portal: ${portalUrl}

OFFICIAL LOGIN CREDENTIALS:
- Candidate Application ID / Username: ${applicationId}
- Registered Email: ${email}
- Password: ${displayPass}

LOGIN INSTRUCTIONS:
- Open the Examination Portal at: ${portalUrl}
- Select the 'Student / Candidate' role.
- Log in using your Username (${applicationId}) and your Password (${displayPass}).
- Please log in 15 minutes prior to the scheduled start time.

Best regards,
Office of the Dean (Academic Courses)
Puducherry Technological University (PTU)
Puducherry – 605 014
`;

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #1e293b; background-color: #f8fafc; margin: 0; padding: 20px; }
    .container { max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; }
    .header { background-color: #0f172a; color: #ffffff; padding: 24px; text-align: center; }
    .header h1 { margin: 0; font-size: 18px; text-transform: uppercase; letter-spacing: 1px; }
    .header p { margin: 4px 0 0; font-size: 13px; color: #94a3b8; }
    .content { padding: 24px; }
    .details-table { width: 100%; border-collapse: collapse; margin: 20px 0; background: #f8fafc; border-radius: 6px; border: 1px solid #e2e8f0; }
    .details-table td { padding: 12px 16px; border-bottom: 1px solid #e2e8f0; font-size: 14px; }
    .details-table td.label { font-weight: bold; width: 35%; color: #475569; }
    .creds-box { background: #f0fdf4; border: 1.5px solid #22c55e; border-radius: 8px; padding: 16px; margin: 20px 0; }
    .instructions { background-color: #eff6ff; border-left: 4px solid #2563eb; padding: 16px; margin: 20px 0; border-radius: 4px; }
    .instructions h3 { margin-top: 0; color: #1e40af; font-size: 15px; }
    .button-container { text-align: center; margin: 25px 0; }
    .button { background-color: #0f172a; color: #ffffff !important; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block; }
    .footer { padding: 20px; text-align: center; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; background: #f8fafc; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>Puducherry Technological University</h1>
      <p>Ph.D. Online Examination Portal — Academic Year 2026–27</p>
    </div>
    <div class="content">
      <p>Dear Candidate,</p>
      <p>Your application has been verified as <strong>ELIGIBLE</strong> for the upcoming Ph.D. Entrance Examination.</p>
      
      <table class="details-table">
        <tr>
          <td class="label">Application ID:</td>
          <td><strong>${applicationId}</strong></td>
        </tr>
        <tr>
          <td class="label">Department:</td>
          <td>${departmentName}</td>
        </tr>
        <tr>
          <td class="label">Examination Date:</td>
          <td><strong>${examDate}</strong></td>
        </tr>
        <tr>
          <td class="label">Session Slot:</td>
          <td>${slotLabel} (${timeRange})</td>
        </tr>
        <tr>
          <td class="label">Duration:</td>
          <td>3 Hours (180 Minutes)</td>
        </tr>
      </table>

      <div class="creds-box">
        <div style="font-weight: 700; color: #166534; font-size: 14px; margin-bottom: 12px; text-transform: uppercase; letter-spacing: 0.5px;">
          Official Examination Login Credentials
        </div>
        <table style="width: 100%; border-collapse: collapse;">
          <tr>
            <td style="padding: 6px 0; color: #475569; font-size: 13px; font-weight: 600; width: 40%;">Username (App ID):</td>
            <td style="padding: 6px 0; font-family: monospace; font-size: 15px; font-weight: 700; color: #0f172a;">${applicationId}</td>
          </tr>
          ${password ? `
          <tr>
            <td style="padding: 6px 0; color: #475569; font-size: 13px; font-weight: 600;">Password:</td>
            <td style="padding: 6px 0; font-family: monospace; font-size: 15px; font-weight: 700; color: #15803d; background: #dcfce7; padding: 4px 8px; border-radius: 4px; display: inline-block;">${password}</td>
          </tr>` : ''}
        </table>
        <div style="font-size: 12px; color: #166534; margin-top: 10px; font-weight: 600;">
          Important: Use both your Application ID (${applicationId}) and Password above to log in to the Examination Portal.
        </div>
      </div>

      <div class="instructions">
        <h3>Login & Access Instructions</h3>
        <ul>
          <li>Open the Examination Portal: <a href="${portalUrl}">${portalUrl}</a></li>
          <li>Select the <strong>Student / Candidate</strong> tab.</li>
          <li>Log in using your <strong>Username (Application ID)</strong>: <code>${applicationId}</code></li>
          <li>Enter your <strong>Password</strong>: <code>${displayPass}</code></li>
          <li>Ensure you join 15 minutes before slot commencement.</li>
        </ul>
      </div>

      <div class="button-container">
        <a href="${portalUrl}" class="button">Go to Examination Portal</a>
      </div>
    </div>
    <div class="footer">
      <p>Office of the Dean (Academic Courses)<br>Puducherry Technological University, Puducherry – 605 014</p>
      <p>This is an automated system notification. Please do not reply directly to this email.</p>
    </div>
  </div>
</body>
</html>`;

  return { subject, text, html };
}

/**
 * Dispatch examination schedule notifications to all eligible candidates
 * for scheduled departments in the timetable.
 *
 * @param {object} timetableDoc - The published timetable document
 * @param {object} [targetDb] - Optional custom DB instance (for testing)
 * @returns {Promise<{ success: boolean, totalEligible: number, sentCount: number, skippedCount: number, failedCount: number }>}
 */
async function sendTimetablePublicationNotifications(timetableDoc, targetDb = null) {
  if (!timetableDoc || !Array.isArray(timetableDoc.entries) || timetableDoc.entries.length === 0) {
    return { success: false, error: 'INVALID_TIMETABLE', message: 'No timetable entries found to dispatch.' };
  }

  const admissionDb = await getAdmissionDb();
  const db = targetDb || (await getPoeRpDb());

  // Ensure notification_logs collection index for idempotency
  await db.collection('notification_logs').createIndex(
    { applicationId: 1, notificationType: 1, timetableRevision: 1 },
    { unique: true }
  );

  const entries = timetableDoc.entries;
  const revision = timetableDoc.revision || 1;
  const portalUrl = env.FRONTEND_BASE_URL || 'http://localhost:5173';

  // Build department lookup map: departmentId/name -> entry
  const scheduledDeptMap = new Map();
  for (const entry of entries) {
    if (entry.departmentId) scheduledDeptMap.set(Number(entry.departmentId), entry);
    if (entry.departmentShortName) scheduledDeptMap.set(entry.departmentShortName.toUpperCase(), entry);
    if (entry.departmentName) scheduledDeptMap.set(entry.departmentName.toUpperCase(), entry);
  }

  // Query eligible candidates strictly from eligible_candidates (or applicants fallback)
  let eligibleCandidates = await admissionDb.collection('eligible_candidates').find(
    { eligibility: { $in: ['ELIGIBLE', 'Eligible', 'eligible'] } },
    { projection: { app_id: 1, dept_id: 1, name: 1, mail_id: 1, dept_code: 1, dept: 1, eligibility: 1 } }
  ).toArray();

  const transporter = getTransporter();
  let totalEligible = 0;
  let sentCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  if (eligibleCandidates.length > 0) {
    for (const cand of eligibleCandidates) {
      const email = cand.mail_id;
      if (!email) continue;
      totalEligible++;

      const rawDeptCode = (cand.dept_code || '').trim().toUpperCase();
      const deptObj = DEPARTMENTS.find(
        (d) => d.shortName.toUpperCase() === rawDeptCode ||
               (d.aliases && d.aliases.some((a) => a.toUpperCase() === rawDeptCode)) ||
               d.name.toUpperCase() === (cand.dept || '').toUpperCase()
      );

      const scheduledEntry = deptObj
        ? scheduledDeptMap.get(deptObj.id) || scheduledDeptMap.get(deptObj.shortName.toUpperCase())
        : null;

      if (!scheduledEntry) continue;

      const appId = cand.dept_id || cand.app_id;

      // Check if already sent (Idempotency)
      const existingLog = await db.collection('notification_logs').findOne({
        applicationId: appId,
        notificationType: 'TIMETABLE_PUBLISHED',
        timetableRevision: revision,
        status: 'SENT',
      });

      if (existingLog) {
        skippedCount++;
        continue;
      }

      const candPassword = await getOrProvisionCandidatePassword(db, appId, cand, revision);

      const emailPayload = formatTimetableEmail({
        applicantName: cand.name || 'Candidate',
        email,
        applicationId: appId,
        departmentName: scheduledEntry.departmentName,
        examDate: scheduledEntry.displayDate,
        slotLabel: scheduledEntry.slotLabel,
        timeRange: scheduledEntry.timeLabel,
        portalUrl,
        password: candPassword,
      });

      try {
        await transporter.sendMail({
          from: env.EMAIL_FROM,
          to: email,
          subject: emailPayload.subject,
          text: emailPayload.text,
          html: emailPayload.html,
        });

        await db.collection('notification_logs').insertOne({
          applicationId: appId,
          applicantEmail: email,
          applicantName: cand.name || 'Candidate',
          departmentName: scheduledEntry.departmentName,
          departmentShortName: scheduledEntry.departmentShortName,
          notificationType: 'TIMETABLE_PUBLISHED',
          timetableRevision: revision,
          examDate: scheduledEntry.date,
          slotLabel: scheduledEntry.slotLabel,
          status: 'SENT',
          sentAt: new Date(),
        });

        sentCount++;
      } catch (err) {
        failedCount++;
        await db.collection('notification_logs').insertOne({
          applicationId: appId,
          applicantEmail: email,
          notificationType: 'TIMETABLE_PUBLISHED',
          timetableRevision: revision,
          status: 'FAILED',
          errorMessage: err.message,
          attemptedAt: new Date(),
        });
      }
    }

    return {
      success: true,
      totalEligible,
      sentCount,
      skippedCount,
      failedCount,
    };
  }

  // Fallback to applicants collection if eligible_candidates is empty
  const applicants = await admissionDb.collection('applicants').find(
    { 'applications.published_eligibility_result': 'ELIGIBLE' },
    {
      projection: {
        applicant_id: 1,
        email: 1,
        name: 1,
        applications: 1,
      },
    }
  ).toArray();

  for (const applicant of applicants) {
    const email = applicant.email;
    if (!email) continue;

    for (const app of applicant.applications || []) {
      if (app.published_eligibility_result !== 'ELIGIBLE') {
        continue;
      }

      totalEligible++;
      const rawDeptCode = (app.department_code || '').trim().toUpperCase();
      const deptObj = DEPARTMENTS.find(
        (d) => d.shortName.toUpperCase() === rawDeptCode || d.name.toUpperCase() === (app.department || '').toUpperCase()
      );

      // Check if scheduled in timetable
      const scheduledEntry = deptObj
        ? scheduledDeptMap.get(deptObj.id) || scheduledDeptMap.get(deptObj.shortName.toUpperCase())
        : null;

      if (!scheduledEntry) {
        // Department not scheduled in this timetable run
        continue;
      }

      const appId = app.application_id || app.permanent_application_id || `${applicant.applicant_id}-${rawDeptCode}`;

      // Check if already sent (Idempotency)
      const existingLog = await db.collection('notification_logs').findOne({
        applicationId: appId,
        notificationType: 'TIMETABLE_PUBLISHED',
        timetableRevision: revision,
        status: 'SENT',
      });

      if (existingLog) {
        skippedCount++;
        continue;
      }

      const candPassword = await getOrProvisionCandidatePassword(db, appId, applicant, revision);

      // Prepare mail
      const emailContent = formatTimetableEmail({
        applicantName: applicant.name || 'Candidate',
        email,
        applicationId: appId,
        departmentName: scheduledEntry.departmentName,
        examDate: scheduledEntry.date,
        slotLabel: scheduledEntry.slotLabel,
        timeRange: scheduledEntry.timeLabel || `${scheduledEntry.startTime} – ${scheduledEntry.endTime}`,
        portalUrl,
        password: candPassword,
      });

      const mailOptions = {
        from: env.EMAIL_FROM,
        to: email,
        subject: emailContent.subject,
        text: emailContent.text,
        html: emailContent.html,
      };

      try {
        const info = await transporter.sendMail(mailOptions);
        await db.collection('notification_logs').updateOne(
          { applicationId: appId, notificationType: 'TIMETABLE_PUBLISHED', timetableRevision: revision },
          {
            $set: {
              applicationId: appId,
              applicantId: applicant.applicant_id,
              email,
              departmentId: scheduledEntry.departmentId,
              departmentCode: rawDeptCode,
              notificationType: 'TIMETABLE_PUBLISHED',
              timetableRevision: revision,
              status: 'SENT',
              messageId: info.messageId,
              sentAt: new Date(),
              error: null,
            },
          },
          { upsert: true }
        );
        sentCount++;
      } catch (sendErr) {
        failedCount++;
        await db.collection('notification_logs').updateOne(
          { applicationId: appId, notificationType: 'TIMETABLE_PUBLISHED', timetableRevision: revision },
          {
            $set: {
              applicationId: appId,
              applicantId: applicant.applicant_id,
              email,
              departmentId: scheduledEntry.departmentId,
              departmentCode: rawDeptCode,
              notificationType: 'TIMETABLE_PUBLISHED',
              timetableRevision: revision,
              status: 'FAILED',
              error: sendErr.message,
              lastAttemptedAt: new Date(),
            },
          },
          { upsert: true }
        );
      }
    }
  }

  return {
    success: true,
    totalEligible,
    sentCount,
    skippedCount,
    failedCount,
  };
}

/**
 * Retry failed notifications for a timetable revision
 */
async function retryFailedNotifications(timetableRevision = 1, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  const timetable = await db
    .collection('timetables')
    .findOne({ academicYear: '2026–27' }, { sort: { revision: -1, generatedAt: -1 } });
  if (!timetable) {
    return { success: false, error: 'NO_TIMETABLE', message: 'No timetable found.' };
  }

  const failedLogs = await db.collection('notification_logs').find({
    timetableRevision,
    status: 'FAILED',
  }).toArray();

  if (failedLogs.length === 0) {
    return { success: true, retriedCount: 0, message: 'No failed notifications to retry.' };
  }

  // Delete failed records so sendTimetablePublicationNotifications can re-attempt them
  await db.collection('notification_logs').deleteMany({
    timetableRevision,
    status: 'FAILED',
  });

  const dispatchResult = await sendTimetablePublicationNotifications(timetable, db);
  return {
    success: true,
    failedCountOriginally: failedLogs.length,
    ...dispatchResult,
  };
}

/**
 * Format candidate examination access email body (HTML & Plain Text)
 * Contains the unique candidate Application ID / Username, temporary credential (or established notice),
 * scheduled examination timings, live portal links (https://poe-rp-new.onrender.com),
 * and attaches the candidate's official hall-ticket PDF(s).
 */
function formatCredentialsEmail({
  name,
  candidateName,
  appId,
  tempPassword = null,
  mustChangePassword = true,
  accessToken = null,
  portalUrl,
  tickets = [],
  examCount = 1,
}) {
  const resolvedName = name || candidateName || 'Applicant';
  const subject = `Puducherry Technological University — Ph.D. Entrance Examination Access & Hall Ticket`;
  const loginUrl = `${portalUrl}/login`;
  const accessUrl = accessToken
    ? `${portalUrl}/candidate/access?token=${accessToken}&appId=${encodeURIComponent(appId)}`
    : loginUrl;

  const totalExams = tickets && tickets.length > 0 ? tickets.length : examCount;

  // Build Schedule Text & HTML
  let scheduleText = '';
  let scheduleHtml = '';
  if (Array.isArray(tickets) && tickets.length > 0) {
    scheduleText = '\nSCHEDULED EXAMINATION(S):\n' + tickets.map((t, i) =>
      `  [Exam ${i + 1}] Department: ${t.departmentName || t.departmentCode} (${t.departmentCode})\n` +
      `  Hall Ticket No: ${t.hallTicketNumber}\n` +
      `  Date: ${t.examDate}\n` +
      `  Session / Time: ${t.startTime} – ${t.endTime} (${t.slotLabel || t.session || '3 Hours'})\n` +
      `  Duration: 3 Hours (180 Minutes)`
    ).join('\n\n') + '\n';

    scheduleHtml = `
      <div style="margin: 18px 0; border: 1px solid #cbd5e1; border-radius: 6px; overflow: hidden;">
        <div style="background: #f1f5f9; padding: 10px 14px; font-weight: 700; font-size: 13px; color: #0f172a; border-bottom: 1px solid #cbd5e1;">
          Authorized Examination Session(s) (${tickets.length})
        </div>
        <table style="width: 100%; border-collapse: collapse; font-size: 12px; text-align: left;">
          <thead>
            <tr style="background: #f8fafc; color: #475569; border-bottom: 1px solid #e2e8f0;">
              <th style="padding: 8px 12px;">Discipline</th>
              <th style="padding: 8px 12px;">Hall Ticket No</th>
              <th style="padding: 8px 12px;">Date</th>
              <th style="padding: 8px 12px;">Time Slot</th>
            </tr>
          </thead>
          <tbody>
            ${tickets.map((t) => `
              <tr style="border-bottom: 1px solid #f1f5f9;">
                <td style="padding: 8px 12px; font-weight: 600; color: #002b66;">${t.departmentCode} - ${t.departmentName || ''}</td>
                <td style="padding: 8px 12px; font-family: monospace; font-weight: 700; color: #0f172a;">${t.hallTicketNumber}</td>
                <td style="padding: 8px 12px; color: #334155;">${t.examDate}</td>
                <td style="padding: 8px 12px; color: #334155;">${t.startTime} – ${t.endTime}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  // Credentials section
  const displayPassword = tempPassword || 'Available via portal session link';
  const credsText = `EXAMINATION LOGIN CREDENTIALS:
- Candidate Application ID / Username: ${appId}
- Password: ${tempPassword ? tempPassword : '[Use secure access link or issued password]'}
- Direct Examination Session Link: ${accessUrl}
- Portal Login URL: ${loginUrl}

LOGIN INSTRUCTIONS:
- Open the examination portal: ${loginUrl}
- Select the 'Student / Candidate' role.
- Enter your Username (Application ID): ${appId}
- Enter your Password: ${displayPassword}
- Log in to access your Candidate Examination Portal directly.`;

  const credsHtml = `
    <div class="access-box">
      <div style="font-weight: 700; color: #166534; font-size: 14px; margin-bottom: 12px; text-transform: uppercase; letter-spacing: 0.5px;">
        Official Examination Login Credentials
      </div>
      <div class="access-row">
        <span class="access-label">Username (App ID):</span>
        <span class="access-val">${appId}</span>
      </div>
      ${tempPassword ? `
      <div class="access-row" style="margin-top: 8px;">
        <span class="access-label">Password:</span>
        <span class="access-val" style="color: #15803d; background: #ffffff; border-color: #86efac;">${tempPassword}</span>
      </div>` : ''}
      <div style="font-size: 11px; color: #166534; margin-top: 10px; font-weight: 600; background: #f0fdf4; padding: 6px 10px; border-radius: 4px; border: 1px solid #bbf7d0;">
        Important: Enter your Application ID (${appId}) and Password above at the portal login screen to enter your examination.
      </div>
    </div>
  `;

  const text = `PUDUCHERRY TECHNOLOGICAL UNIVERSITY
EXAMINATION WING — Ph.D. ENTRANCE EXAMINATION 2026–27

Dear Candidate (${resolvedName}),

Your Ph.D. Entrance Examination account has been authorized.
${credsText}
${scheduleText}
INSTRUCTIONS:
1. Open the portal at ${loginUrl} or click your direct access link: ${accessUrl}
2. Sign in using your Application ID (${appId}) as your username.
3. Log in at least 15 minutes before your scheduled examination session.
4. Your official Hall Ticket(s) are attached to this email as PDF documents (${totalExams} examination${totalExams > 1 ? 's' : ''}).
5. Keep your Hall Ticket ready for QR verification at the examination center.

Office of the Controller of Examinations
Puducherry Technological University, Puducherry – 605 014`;

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; line-height: 1.6; color: #1e293b; background-color: #f1f5f9; margin: 0; padding: 24px; }
    .card { max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); }
    .header { background: #002b66; color: #ffffff; padding: 24px; text-align: center; }
    .header h1 { margin: 0; font-size: 18px; font-weight: 700; letter-spacing: 0.5px; }
    .header p { margin: 6px 0 0; font-size: 12px; color: #cbd5e1; }
    .body { padding: 28px; }
    .access-box { background: #f0fdf4; border: 1.5px solid #bbf7d0; border-radius: 6px; padding: 18px; margin: 20px 0; text-align: center; }
    .access-row { font-size: 14px; margin: 6px 0; }
    .access-label { color: #166534; font-weight: 600; margin-right: 6px; }
    .access-val { font-family: 'Courier New', monospace; font-weight: 700; color: #002b66; font-size: 15px; background: #ffffff; padding: 3px 10px; border-radius: 4px; border: 1px solid #86efac; }
    .instructions { background: #f8fafc; border-left: 4px solid #002b66; padding: 14px 18px; font-size: 13px; color: #334155; margin: 20px 0; }
    .btn-wrap { text-align: center; margin: 24px 0 12px; }
    .btn { display: inline-block; background: #002b66; color: #ffffff !important; padding: 12px 28px; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 14px; }
    .security-note { font-size: 12px; color: #64748b; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px; margin-top: 16px; }
    .footer { padding: 16px 24px; background: #f8fafc; border-top: 1px solid #e2e8f0; text-align: center; font-size: 11px; color: #64748b; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <h1>PUDUCHERRY TECHNOLOGICAL UNIVERSITY</h1>
      <p>Examination Wing — Ph.D. Entrance Examination 2026–27</p>
    </div>
    <div class="body">
      <p style="margin-top: 0; font-size: 15px;">Dear Candidate (${resolvedName}),</p>
      <p style="font-size: 14px; color: #334155;">Your Ph.D. Entrance Examination account has been authorized. Below are your examination access and schedule details:</p>
      
      ${credsHtml}
      ${scheduleHtml}

      <div class="instructions">
        <strong>Examination Instructions:</strong>
        <ol style="margin: 6px 0 0; padding-left: 20px; line-height: 1.5;">
          <li>Click the button below to directly open your candidate examination session.</li>
          <li>You may also visit <a href="${loginUrl}" style="color: #002b66; font-weight: 600;">${loginUrl}</a> and sign in with your Application ID (<code>${appId}</code>).</li>
          <li>Log in 15 minutes before your scheduled examination session.</li>
          <li>Your official Hall Ticket(s) are attached to this email as PDF document(s).</li>
        </ol>
      </div>

      <div class="btn-wrap">
        <a href="${accessUrl}" class="btn">Open Examination Portal</a>
      </div>

      <div class="security-note">
        <strong>Security & Credential Policy:</strong> In accordance with university examination security regulations, your permanent password is not transmitted over plain email. Use your temporary credentials or secure direct button above.
      </div>
    </div>
    <div class="footer">
      Office of the Controller of Examinations<br>
      Puducherry Technological University, Puducherry – 605 014<br>
      <span style="color: #94a3b8;">This is an automated confidential notification. Do not forward.</span>
    </div>
  </div>
</body>
</html>`;

  return { subject, text, html };
}

/**
 * Send candidate WhatsApp message using official WhatsApp API or mock mode
 */
async function sendWhatsAppNotification({ phone, name, appId, accessToken, portalUrl, tickets }) {
  const isWhatsAppConfigured = Boolean(process.env.WHATSAPP_API_URL && process.env.WHATSAPP_API_KEY) || env.NODE_ENV === 'test' || process.env.WHATSAPP_MOCK === 'true';

  if (!isWhatsAppConfigured) {
    return {
      success: false,
      errorReason: 'WHATSAPP_PROVIDER_NOT_CONFIGURED: Missing WHATSAPP_API_URL / WHATSAPP_API_KEY in server environment',
    };
  }

  // If in mock/test mode
  if (process.env.WHATSAPP_MOCK === 'true' || env.NODE_ENV === 'test' || !process.env.WHATSAPP_API_URL) {
    const waRecord = {
      phone,
      name,
      appId,
      messageId: `mock-wa-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      timestamp: new Date(),
    };
    mockSentWhatsApp.push(waRecord);
    return {
      success: true,
      messageId: waRecord.messageId,
    };
  }

  // Real WhatsApp Cloud API
  try {
    const cleanPhone = phone.replace(/\D/g, '');
    const normalizedPhone = cleanPhone.startsWith('91') && cleanPhone.length === 12
      ? cleanPhone
      : cleanPhone.length === 10
      ? `91${cleanPhone}`
      : cleanPhone;

    const accessLink = accessToken
      ? `${portalUrl}/candidate/access?token=${accessToken}&appId=${encodeURIComponent(appId)}`
      : `${portalUrl}/login?candidateId=${encodeURIComponent(appId)}`;

    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: normalizedPhone,
      type: 'template',
      template: {
        name: process.env.WHATSAPP_TEMPLATE_NAME || 'phd_exam_hallticket_notification',
        language: { code: 'en' },
        components: [
          {
            type: 'body',
            parameters: [
              { type: 'text', text: name },
              { type: 'text', text: appId },
              { type: 'text', text: accessLink },
              { type: 'text', text: accessLink },
            ],
          },
        ],
      },
    };

    const res = await fetch(process.env.WHATSAPP_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.WHATSAPP_API_KEY}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (!res.ok) {
      const errMsg = data?.error?.message || `WhatsApp API error HTTP ${res.status}`;
      return { success: false, errorReason: errMsg };
    }

    const providerMsgId = data?.messages?.[0]?.id || `wa-${Date.now()}`;
    return { success: true, messageId: providerMsgId };
  } catch (err) {
    return { success: false, errorReason: err.message };
  }
}

/**
 * Dispatch Candidate Credentials and attached Hall Ticket PDFs via the Admin-Selected Channel
 *
 * Requirements:
 *  - Sends ONLY via the selected channel: EMAIL or WHATSAPP. Never automatically sends both.
 *  - Groups records by app_id so each candidate receives all and only their authorized exam tickets.
 *  - Attaches all relevant Hall-Ticket PDFs for the candidate's authorized exams (Email) or secure link (WhatsApp).
 *  - Prevents duplicate sends by checking idempotency (SENT status) and UI/service locks.
 *  - Accurately tracks totalEligible, successfullySent, failed, and pending delivery.
 *  - Safe fallback for unconfigured WhatsApp or SMTP without fabricating delivery.
 *
 * @param {object} params
 * @param {number} [params.revision=1]
 * @param {'EMAIL'|'WHATSAPP'} [params.channel='EMAIL']
 * @param {object} [params.targetDb]
 * @param {boolean} [params.retryOnly=false]
 * @returns {Promise<object>} Summary & detailed report of dispatch operations
 */
async function dispatchCandidateCredentialsAndHallTickets({
  revision = null,
  channel = 'EMAIL',
  targetDb = null,
  retryOnly = false,
  forceResend = false,
  customTransporter = null,
  portalUrl: providedPortalUrl = null,
} = {}) {
  const targetChannel = (channel || 'EMAIL').toUpperCase();
  if (!['EMAIL', 'WHATSAPP'].includes(targetChannel)) {
    throw new Error(`Invalid notification channel: ${channel}. Allowed channels are EMAIL and WHATSAPP.`);
  }

  // Concurrency lock to prevent duplicate sends from double-clicking
  if (isDispatchInProgress) {
    throw new Error('A notification dispatch operation is already in progress. Please wait for it to complete.');
  }

  isDispatchInProgress = true;

  try {
    const db = targetDb || (await getPoeRpDb());
    const { resolvePortalUrl } = require('../utils/networkUtils');
    const { generateCandidateAccessToken } = require('./authService');
    const portalUrl = resolvePortalUrl(
      providedPortalUrl || env.PUBLIC_FRONTEND_URL || env.FRONTEND_BASE_URL || 'http://localhost:5173',
      { forExternal: true }
    );
    const {
      getHallTicketPdfBuffer,
      generateCandidateAccountsAndHallTickets,
      encryptDeliverySecret,
      decryptDeliverySecret,
      generateSecurePassword,
    } = require('./hallTicketService');

    let effectiveRevision = revision ? parseInt(revision, 10) : null;
    if (!effectiveRevision) {
      const activeTimetable = await db
        .collection('timetables')
        .findOne({ status: { $in: ['PUBLISHED', 'VALIDATED'] } }, { sort: { revision: -1, generatedAt: -1 } });
      effectiveRevision = activeTimetable?.revision || 1;
    }

    // Ensure index on notification_logs exists
    await db.collection('notification_logs').createIndex(
      { applicationId: 1, notificationType: 1, timetableRevision: 1 },
      { unique: true }
    );

    // Always sync candidate accounts and hall tickets so newly registered candidates are included
    try {
      await generateCandidateAccountsAndHallTickets({ revision: effectiveRevision }, db);
    } catch (genErr) {
      console.warn(`[notificationService] Candidate sync note: ${genErr.message}`);
    }

    // Fetch all candidate accounts
    let accounts = await db.collection('candidate_accounts').find({}).toArray();

    // Strictly filter out test candidates
    accounts = accounts.filter((a) => {
      const id = String(a.appId || a.username || '').toUpperCase();
      const mail = String(a.email || '').toUpperCase();
      const name = String(a.name || '').toUpperCase();
      return (
        !id.startsWith('TEST') &&
        !id.startsWith('DEMO') &&
        !id.startsWith('PHDTEST') &&
        !mail.includes('EXAMPLE.COM') &&
        !name.includes('TEST') &&
        !name.includes('DEMO')
      );
    });

    // If retrying, remove failed logs for this channel and revision so they can be re-attempted
    if (retryOnly) {
      await db.collection('notification_logs').deleteMany({
        timetableRevision: effectiveRevision,
        channel: targetChannel,
        status: 'FAILED',
      });
    }

    const jobId = `DISPATCH-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    const startTime = new Date();

    // Recipient validation and deduplication within this batch
    const seenEmailsInBatch = new Set();
    const validatedAccounts = [];
    const preSkippedResults = [];

    for (const acc of accounts) {
      const email = String(acc.email || '').trim().toLowerCase();
      if (!isValidEmail(email)) {
        preSkippedResults.push({
          appId: acc.appId,
          name: acc.name,
          recipient: acc.email || 'N/A',
          channel: targetChannel,
          status: 'SKIPPED',
          reason: 'INVALID_OR_MISSING_EMAIL',
          errorReason: 'Invalid or missing candidate email address',
          updatedAt: startTime,
        });
        continue;
      }
      if (seenEmailsInBatch.has(email)) {
        preSkippedResults.push({
          appId: acc.appId,
          name: acc.name,
          recipient: email,
          channel: targetChannel,
          status: 'SKIPPED',
          reason: 'DUPLICATE_RECIPIENT_IN_BATCH',
          errorReason: 'Duplicate recipient email detected within same batch',
          updatedAt: startTime,
        });
        continue;
      }
      seenEmailsInBatch.add(email);
      validatedAccounts.push(acc);
    }

    let emailSentCount = 0;
    let emailFailedCount = 0;
    let emailSkippedCount = preSkippedResults.length;

    let whatsappSentCount = 0;
    let whatsappFailedCount = 0;
    let whatsappSkippedCount = 0;

    const candidateResults = [...preSkippedResults];
    const transporter = customTransporter || getTransporter();
    const isWhatsAppConfigured = Boolean(process.env.WHATSAPP_API_URL && process.env.WHATSAPP_API_KEY) || env.NODE_ENV === 'test' || process.env.WHATSAPP_MOCK === 'true';

    // Persist initial dispatch job tracking in poe_rp_db.dispatch_jobs
    try {
      await db.collection('dispatch_jobs').insertOne({
        jobId,
        channel: targetChannel,
        timetableRevision: effectiveRevision,
        status: 'PROCESSING',
        totalRecipients: accounts.length,
        validRecipients: validatedAccounts.length,
        queuedCount: validatedAccounts.length,
        sendingCount: 0,
        acceptedCount: 0,
        failedCount: 0,
        skippedCount: preSkippedResults.length,
        pendingCount: validatedAccounts.length,
        startedAt: startTime,
        updatedAt: startTime,
        completedAt: null,
        recipients: preSkippedResults.map((s) => ({
          appId: s.appId,
          name: s.name,
          recipient: maskEmail(s.recipient),
          status: 'SKIPPED',
          reason: s.reason,
          updatedAt: startTime,
        })),
      });
    } catch (jobErr) {
      console.warn(`[notificationService] dispatch_jobs init note: ${jobErr.message}`);
    }

    const updateJobRecipient = async (appId, status, details = {}) => {
      try {
        await db.collection('dispatch_jobs').updateOne(
          { jobId },
          {
            $set: {
              updatedAt: new Date(),
              acceptedCount: emailSentCount,
              failedCount: emailFailedCount,
              skippedCount: emailSkippedCount,
              pendingCount: Math.max(0, validatedAccounts.length - (emailSentCount + emailFailedCount + (emailSkippedCount - preSkippedResults.length))),
            },
            $push: {
              recipients: {
                appId,
                status,
                ...details,
                updatedAt: new Date(),
              },
            },
          }
        );
      } catch (e) {
        // non-blocking tracking
      }
    };

    const processCandidate = async (account) => {
      const appId = account.appId;
      const email = account.email;
      const phone = account.phone;
      const now = new Date();

      // Retrieve candidate's hall tickets for this revision
      const tickets = await db.collection('hall_tickets').find({
        appId,
        timetableRevision: effectiveRevision,
      }).toArray();

      // Generate a secure candidate-specific session token for link access (no password exposure)
      const accessToken = generateCandidateAccessToken(appId);

      // ── CHANNEL: EMAIL ────────────────────────────────────────────────────────
      if (targetChannel === 'EMAIL') {
        const existingEmailLog = await db.collection('notification_logs').findOne({
          applicationId: appId,
          notificationType: 'HALL_TICKET_EMAIL',
          timetableRevision: effectiveRevision,
          status: 'SENT',
        });

        if (existingEmailLog && !forceResend && !retryOnly) {
          emailSkippedCount++;
          const skippedData = {
            appId,
            name: account.name,
            recipient: maskEmail(email),
            channel: 'EMAIL',
            status: 'SKIPPED',
            message: 'Already successfully sent previously.',
            messageId: existingEmailLog.messageId,
          };
          candidateResults.push(skippedData);
          await updateJobRecipient(appId, 'SKIPPED', { reason: 'ALREADY_SENT', messageId: existingEmailLog.messageId });
          return;
        }

        if (!isValidEmail(email)) {
          await db.collection('notification_logs').updateOne(
            { applicationId: appId, notificationType: 'HALL_TICKET_EMAIL', timetableRevision: effectiveRevision },
            {
              $set: {
                appId,
                applicationId: appId,
                channel: 'EMAIL',
                notificationType: 'HALL_TICKET_EMAIL',
                recipient: email || 'N/A',
                status: 'FAILED',
                errorReason: 'INVALID_OR_MISSING_EMAIL',
                timetableRevision: effectiveRevision,
                timestamp: now,
                updatedAt: now,
              },
            },
            { upsert: true }
          );
          emailFailedCount++;
          const failedData = {
            appId,
            name: account.name,
            recipient: email || 'N/A',
            channel: 'EMAIL',
            status: 'FAILED',
            error: 'INVALID_OR_MISSING_EMAIL',
          };
          candidateResults.push(failedData);
          await updateJobRecipient(appId, 'FAILED', { error: 'INVALID_OR_MISSING_EMAIL' });
          return;
        }

        // Generate PDF buffers for attachments
        const pdfAttachments = [];
        if (!transporter.isUnconfigured) {
          for (const ticket of tickets) {
            try {
              const buf = await getHallTicketPdfBuffer(ticket.hallTicketNumber, db);
              pdfAttachments.push({
                filename: `PTU_HallTicket_${ticket.departmentCode}_${ticket.appId}.pdf`,
                content: buf,
                contentType: 'application/pdf',
              });
            } catch (pdfErr) {
              console.error(`[notificationService] Could not generate PDF for ${ticket.hallTicketNumber}: ${pdfErr.message}`);
            }
          }
        }

        try {
          // Retrieve or provision temporary credential synchronized with candidate_accounts
          const tempPassword = await getOrProvisionCandidatePassword(db, appId, account, effectiveRevision);

          const emailPayload = formatCredentialsEmail({
            name: account.name,
            appId,
            tempPassword,
            mustChangePassword: account.mustChangePassword,
            accessToken,
            portalUrl,
            tickets,
            examCount: tickets.length,
          });

          const mailOptions = {
            from: env.SMTP_FROM || env.EMAIL_FROM || 'Puducherry Technological University <ptuphdexamination@gmail.com>',
            to: email,
            subject: emailPayload.subject,
            text: emailPayload.text,
            html: emailPayload.html,
            attachments: pdfAttachments,
          };

          const sendResult = await transporter.sendMail(mailOptions);
          const messageId = sendResult?.messageId || `msg-${Date.now()}`;
          const providerResp = sendResult?.response || '250 Message accepted';
          const accepted = (sendResult?.accepted || [email]).map(maskEmail);
          const rejected = (sendResult?.rejected || []).map(maskEmail);

          console.log(`[Email Dispatch] MessageID=${messageId} Timestamp=${now.toISOString()} Recipient=${maskEmail(email)} Status=SMTP_ACCEPTED ProviderResp="${providerResp}"`);

          await db.collection('notification_logs').updateOne(
            { applicationId: appId, notificationType: 'HALL_TICKET_EMAIL', timetableRevision: effectiveRevision },
            {
              $set: {
                appId,
                applicationId: appId,
                channel: 'EMAIL',
                notificationType: 'HALL_TICKET_EMAIL',
                recipient: email,
                maskedRecipient: maskEmail(email),
                status: 'SENT',
                deliveryStatus: 'SMTP_ACCEPTED',
                providerResponse: providerResp,
                acceptedRecipients: accepted,
                rejectedRecipients: rejected,
                messageId,
                timetableRevision: effectiveRevision,
                attachmentsCount: pdfAttachments.length,
                timestamp: now,
                updatedAt: now,
              },
            },
            { upsert: true }
          );
          emailSentCount++;
          const sentCandidateData = {
            appId,
            name: account.name,
            recipient: maskEmail(email),
            channel: 'EMAIL',
            status: 'SENT',
            deliveryStatus: 'SMTP_ACCEPTED',
            providerResponse: providerResp,
            messageId,
            attachmentsCount: pdfAttachments.length,
          };
          candidateResults.push(sentCandidateData);
          await updateJobRecipient(appId, 'SMTP_ACCEPTED', {
            messageId,
            providerResponse: providerResp,
            recipient: maskEmail(email),
          });
        } catch (sendErr) {
          console.error(`[Email Dispatch Failed] Timestamp=${now.toISOString()} Recipient=${maskEmail(email)} AppID=${appId} Status=FAILED Reason="${sendErr.message}"`);
          await db.collection('notification_logs').updateOne(
            { applicationId: appId, notificationType: 'HALL_TICKET_EMAIL', timetableRevision: effectiveRevision },
            {
              $set: {
                appId,
                applicationId: appId,
                channel: 'EMAIL',
                notificationType: 'HALL_TICKET_EMAIL',
                recipient: email,
                maskedRecipient: maskEmail(email),
                status: 'FAILED',
                deliveryStatus: 'FAILED',
                errorReason: sendErr.message,
                timetableRevision: effectiveRevision,
                timestamp: now,
                updatedAt: now,
              },
            },
            { upsert: true }
          );
          emailFailedCount++;
          const failCandidateData = {
            appId,
            name: account.name,
            recipient: maskEmail(email),
            channel: 'EMAIL',
            status: 'FAILED',
            deliveryStatus: 'FAILED',
            error: sendErr.message,
          };
          candidateResults.push(failCandidateData);
          await updateJobRecipient(appId, 'FAILED', {
            error: sendErr.message,
            recipient: maskEmail(email),
          });
        }
      }

      // ── CHANNEL: WHATSAPP ─────────────────────────────────────────────────────
      if (targetChannel === 'WHATSAPP') {
        const existingWhatsappLog = await db.collection('notification_logs').findOne({
          applicationId: appId,
          notificationType: 'HALL_TICKET_WHATSAPP',
          timetableRevision: effectiveRevision,
          status: 'SENT',
        });

        if (existingWhatsappLog) {
          whatsappSkippedCount++;
          candidateResults.push({
            appId,
            name: account.name,
            recipient: phone,
            channel: 'WHATSAPP',
            status: 'SKIPPED',
            message: 'Already successfully sent previously.',
            messageId: existingWhatsappLog.messageId,
          });
          return;
        }

        if (!phone || phone.replace(/\D/g, '').length < 10) {
          await db.collection('notification_logs').updateOne(
            { applicationId: appId, notificationType: 'HALL_TICKET_WHATSAPP', timetableRevision: effectiveRevision },
            {
              $set: {
                appId,
                applicationId: appId,
                channel: 'WHATSAPP',
                notificationType: 'HALL_TICKET_WHATSAPP',
                recipient: phone || 'N/A',
                status: 'FAILED',
                errorReason: 'INVALID_OR_MISSING_PHONE_NUMBER',
                timetableRevision: effectiveRevision,
                timestamp: now,
                updatedAt: now,
              },
            },
            { upsert: true }
          );
          whatsappFailedCount++;
          candidateResults.push({
            appId,
            name: account.name,
            recipient: phone || 'N/A',
            channel: 'WHATSAPP',
            status: 'FAILED',
            error: 'INVALID_OR_MISSING_PHONE_NUMBER',
          });
          return;
        }

        // Send WhatsApp notification
        const waRes = await sendWhatsAppNotification({
          phone,
          name: account.name,
          appId,
          accessToken,
          portalUrl,
          tickets,
        });

        if (waRes.success) {
          await db.collection('notification_logs').updateOne(
            { applicationId: appId, notificationType: 'HALL_TICKET_WHATSAPP', timetableRevision: effectiveRevision },
            {
              $set: {
                appId,
                applicationId: appId,
                channel: 'WHATSAPP',
                notificationType: 'HALL_TICKET_WHATSAPP',
                recipient: phone,
                status: 'SENT',
                messageId: waRes.messageId,
                timetableRevision: effectiveRevision,
                timestamp: now,
                updatedAt: now,
              },
            },
            { upsert: true }
          );
          whatsappSentCount++;
          candidateResults.push({
            appId,
            name: account.name,
            recipient: phone,
            channel: 'WHATSAPP',
            status: 'SENT',
            messageId: waRes.messageId,
          });
        } else {
          // Document failure / unconfigured state; never fake success
          await db.collection('notification_logs').updateOne(
            { applicationId: appId, notificationType: 'HALL_TICKET_WHATSAPP', timetableRevision: effectiveRevision },
            {
              $set: {
                appId,
                applicationId: appId,
                channel: 'WHATSAPP',
                notificationType: 'HALL_TICKET_WHATSAPP',
                recipient: phone,
                status: 'FAILED',
                errorReason: waRes.errorReason,
                timetableRevision: effectiveRevision,
                timestamp: now,
                updatedAt: now,
              },
            },
            { upsert: true }
          );
          whatsappFailedCount++;
          candidateResults.push({
            appId,
            name: account.name,
            recipient: phone,
            channel: 'WHATSAPP',
            status: 'FAILED',
            error: waRes.errorReason,
          });
        }
      }

      // Determine candidate delivery outcome accurately
      const candidateResult = candidateResults[candidateResults.length - 1];
      const deliveryStatus = candidateResult?.status === 'SENT' ? 'SENT' : (candidateResult?.status === 'FAILED' ? 'FAILED' : 'PENDING');

      // Update delivery vault status with accurate timestamp; never fabricate DELIVERED without explicit confirmation
      const vaultUpdate = {
        appId,
        timetableRevision: effectiveRevision,
        name: account.name,
        email: account.email,
        phone: account.phone,
        deliveryStatus,
        updatedAt: now,
      };
      if (deliveryStatus === 'SENT') {
        vaultUpdate.sentAt = now;
      } else if (deliveryStatus === 'FAILED') {
        vaultUpdate.failedAt = now;
        vaultUpdate.lastError = candidateResult?.error || 'Dispatch failed';
      }

      await db.collection('notification_delivery_vault').updateOne(
        { appId, timetableRevision: effectiveRevision },
        {
          $set: vaultUpdate,
        },
        { upsert: true }
      );

      // Update hall_tickets status if sent
      if (deliveryStatus === 'SENT' && targetChannel === 'EMAIL') {
        await db.collection('hall_tickets').updateMany(
          { appId, timetableRevision: effectiveRevision },
          {
            $set: {
              emailStatus: 'SENT',
              emailSentAt: now.toISOString(),
            },
          }
        );
      }
    };

    // Dispatch candidates with controlled asynchronous concurrency for optimal speed and connection pooling
    const concurrency = Math.min(
      Math.max(1, parseInt(process.env.SMTP_CONCURRENCY || '5', 10)),
      10
    );
    await runWithConcurrency(validatedAccounts, concurrency, (acc) => processCandidate(acc));

    const isEmail = targetChannel === 'EMAIL';
    const isSmtpReady = customTransporter ? true : isSmtpConfigured();
    const sentCount = isEmail ? emailSentCount : whatsappSentCount;
    const failedCount = isEmail ? emailFailedCount : whatsappFailedCount;
    const skippedCount = isEmail ? emailSkippedCount : whatsappSkippedCount;
    const pendingCount = Math.max(0, accounts.length - sentCount - skippedCount - failedCount);
    const providerConfigured = isEmail ? isSmtpReady : isWhatsAppConfigured;
    const isMock = Boolean(
      (isEmail && (process.env.EMAIL_MOCK === 'true' || (customTransporter && customTransporter.isMock))) ||
      (!isEmail && process.env.WHATSAPP_MOCK === 'true')
    );

    const finalJobStatus = (failedCount === 0 && (sentCount > 0 || skippedCount > 0))
      ? 'COMPLETED'
      : (sentCount > 0 ? 'PARTIAL_SUCCESS' : 'FAILED');

    // Finalize dispatch job document in MongoDB
    try {
      await db.collection('dispatch_jobs').updateOne(
        { jobId },
        {
          $set: {
            status: finalJobStatus,
            completedAt: new Date(),
            queuedCount: 0,
            sendingCount: 0,
            pendingCount: 0,
            acceptedCount: sentCount,
            failedCount,
            skippedCount,
            updatedAt: new Date(),
          },
        }
      );
    } catch (finalJobErr) {
      console.warn(`[notificationService] dispatch_jobs finalize note: ${finalJobErr.message}`);
    }

    return {
      success: failedCount === 0 && (sentCount > 0 || skippedCount > 0),
      jobId,
      channel: targetChannel,
      timetableRevision: effectiveRevision,
      totalEligible: accounts.length,
      sentCount,
      failedCount,
      skippedCount,
      pendingCount,
      providerConfigured,
      isMock,
      errorCode: isEmail && !isSmtpReady ? 'SMTP_CONFIG_ERROR' : null,
      errorReason:
        isEmail && !isSmtpReady
          ? 'SMTP_CONFIG_ERROR: Gmail App Password is not configured in server/.env (SMTP_PASS). Please configure your 16-character Gmail App Password for ptuphdexamination@gmail.com.'
          : !isEmail && !isWhatsAppConfigured
          ? 'WHATSAPP_PROVIDER_NOT_CONFIGURED: Missing WHATSAPP_API_URL / WHATSAPP_API_KEY in server environment'
          : failedCount > 0
          ? candidateResults.find((r) => r.status === 'FAILED')?.error || 'Some notifications failed to dispatch.'
          : null,
      report: {
        totalEligible: accounts.length,
        successfullySent: sentCount,
        failed: failedCount,
        pending: pendingCount + skippedCount,
      },
      email: {
        sent: emailSentCount,
        failed: emailFailedCount,
        skipped: emailSkippedCount,
      },
      whatsapp: {
        sent: whatsappSentCount,
        failed: whatsappFailedCount,
        skipped: whatsappSkippedCount,
      },
      details: candidateResults,
    };
  } finally {
    isDispatchInProgress = false;
  }
}

/**
 * Retry failed candidate notifications without creating duplicate accounts or changing passwords
 */
async function retryFailedCandidateNotifications({ timetableRevision = 1, channel = 'EMAIL', targetDb = null, portalUrl = null } = {}) {
  const db = targetDb || (await getPoeRpDb());
  const targetChannel = (channel || 'EMAIL').toUpperCase();

  const failedLogs = await db.collection('notification_logs').find({
    timetableRevision: parseInt(timetableRevision, 10),
    channel: targetChannel,
    status: 'FAILED',
  }).toArray();

  if (failedLogs.length === 0) {
    const totalAccounts = await db.collection('candidate_accounts').countDocuments();
    const sentCount = await db.collection('notification_logs').countDocuments({
      channel: targetChannel,
      status: 'SENT',
      timetableRevision: parseInt(timetableRevision, 10),
    });
    return {
      success: true,
      channel: targetChannel,
      timetableRevision: parseInt(timetableRevision, 10),
      totalEligible: totalAccounts,
      sentCount: 0,
      failedCount: 0,
      skippedCount: sentCount,
      pendingCount: 0,
      providerConfigured: isSmtpConfigured(),
      isMock: Boolean(process.env.EMAIL_MOCK === 'true'),
      errorCode: null,
      errorReason: null,
      retriedCount: 0,
      message: `No failed ${targetChannel} notifications to retry.`,
      report: {
        totalEligible: totalAccounts,
        successfullySent: 0,
        failed: 0,
        pending: 0,
      },
    };
  }

  const result = await dispatchCandidateCredentialsAndHallTickets({
    revision: parseInt(timetableRevision, 10),
    channel: targetChannel,
    targetDb: db,
    retryOnly: true,
    portalUrl,
  });

  return {
    ...result,
    originallyFailed: failedLogs.length,
  };
}

/**
 * Retrieve notification delivery audit logs
 */
async function getNotificationLogs(filter = {}, targetDb = null) {
  const db = targetDb || (await getPoeRpDb());
  return db.collection('notification_logs').find(filter).sort({ timestamp: -1, sentAt: -1 }).toArray();
}

/**
 * Helper to clear mock sent emails (used in test suites)
 */
function clearMockSentEmails() {
  mockSentEmails.length = 0;
}

function getMockSentEmails() {
  return [...mockSentEmails];
}

/**
 * Helper to clear mock sent WhatsApp messages (used in test suites)
 */
function clearMockSentWhatsApp() {
  mockSentWhatsApp.length = 0;
}

function getMockSentWhatsApp() {
  return [...mockSentWhatsApp];
}

/**
 * Test SMTP connection and authentication with configured credentials
 */
async function testSmtpConnection(customTransporter = null) {
  const transporter = customTransporter || getTransporter();
  if (transporter.isMock) {
    return {
      success: true,
      isMock: true,
      host: 'mock-transport',
      message: 'SMTP mock mode is active (EMAIL_MOCK=true).',
    };
  }
  if (transporter.isUnconfigured) {
    return {
      success: false,
      configured: false,
      connected: false,
      error: 'SMTP_UNCONFIGURED',
      message: 'SMTP credentials are not configured in server/.env.',
    };
  }

  try {
    await new Promise((resolve, reject) => {
      transporter.verify((err, success) => {
        if (err) reject(err);
        else resolve(success);
      });
    });
    return {
      success: true,
      configured: true,
      connected: true,
      host: env.SMTP_HOST || 'smtp.gmail.com',
      port: env.SMTP_PORT || 587,
      user: env.SMTP_USER,
      message: 'SMTP server connection and authentication verified successfully.',
    };
  } catch (err) {
    return {
      success: false,
      configured: true,
      connected: false,
      error: 'SMTP_VERIFY_FAILED',
      message: err.message,
    };
  }
}

/**
 * Authorized Test Recipient Testing
 * Safely tests real provider delivery to an authorized test email address (e.g. admin test inbox)
 * without emailing actual candidates.
 */
async function testSendHallTicketEmail({
  testEmail,
  appId = null,
  revision = null,
  customTransporter = null,
  portalUrl: providedPortalUrl = null,
  targetDb = null,
} = {}) {
  const effectiveTestEmail = (testEmail && typeof testEmail === 'string' && testEmail.trim()) ||
    process.env.TEST_EMAIL_ADDRESS ||
    env.TEST_EMAIL_ADDRESS ||
    '';

  if (!effectiveTestEmail || !effectiveTestEmail.includes('@') || !effectiveTestEmail.includes('.')) {
    return {
      success: false,
      error: 'INVALID_TEST_EMAIL',
      message: 'Please provide a valid authorized test recipient email address or configure TEST_EMAIL_ADDRESS in server configuration.',
    };
  }

  const db = targetDb || (await getPoeRpDb());
  const { resolvePortalUrl } = require('../utils/networkUtils');
  const portalUrl = resolvePortalUrl(
    providedPortalUrl || env.PUBLIC_FRONTEND_URL || env.FRONTEND_BASE_URL || 'http://localhost:5173',
    { forExternal: true }
  );
  const { getHallTicketPdfBuffer } = require('./hallTicketService');

  // Find a hall ticket to use as sample
  const ticketQuery = {};
  if (appId) ticketQuery.appId = appId;
  if (revision) ticketQuery.timetableRevision = parseInt(revision, 10);

  let ticket = await db.collection('hall_tickets').findOne(ticketQuery);
  if (!ticket) {
    ticket = await db.collection('hall_tickets').findOne({});
  }

  if (!ticket) {
    return {
      success: false,
      error: 'NO_TICKETS_AVAILABLE',
      message: 'No hall ticket found to generate sample PDF. Please generate hall tickets first.',
    };
  }

  const transporter = customTransporter || getTransporter();

  // Generate real PDF attachment
  let pdfAttachments = [];
  try {
    const pdfBuf = await getHallTicketPdfBuffer(ticket.hallTicketNumber, db);
    pdfAttachments.push({
      filename: `PTU_Test_HallTicket_${ticket.departmentCode}_${ticket.appId}.pdf`,
      content: pdfBuf,
      contentType: 'application/pdf',
    });
  } catch (pdfErr) {
    console.error(`[testSendHallTicketEmail] PDF error: ${pdfErr.message}`);
  }

  const tempPassword = await getOrProvisionCandidatePassword(
    db,
    ticket.appId,
    { name: ticket.candidateName, email: effectiveTestEmail },
    ticket.timetableRevision || 1
  );

  const emailPayload = formatCredentialsEmail({
    name: `Authorized Test Recipient (${ticket.candidateName})`,
    appId: ticket.appId,
    tempPassword,
    accessToken: 'test-session-token-verification-only',
    portalUrl,
    examCount: 1,
  });

  const mailOptions = {
    from: env.SMTP_FROM || env.EMAIL_FROM || 'Puducherry Technological University <ptuphdexamination@gmail.com>',
    to: effectiveTestEmail.trim(),
    subject: `[TEST DELIVERY] ${emailPayload.subject}`,
    text: `*** THIS IS AN AUTHORIZED TEST DELIVERY TO: ${effectiveTestEmail} ***\n\n` + emailPayload.text,
    html: `<div style="background:#fef3c7;border:2px dashed #d97706;padding:12px;margin-bottom:16px;border-radius:6px;font-family:sans-serif;font-size:13px;color:#92400e;"><strong>AUTHORIZATION TEST DELIVERY:</strong> This is an authorized test email sent to verified test recipient <code>${effectiveTestEmail}</code> to validate real SMTP provider connectivity and official PDF attachments. Real candidates are NOT contacted.</div>` + emailPayload.html,
    attachments: pdfAttachments,
  };

  const now = new Date();
  const maskedTo = maskEmail(effectiveTestEmail);

  try {
    const sendResult = await transporter.sendMail(mailOptions);
    const messageId = sendResult?.messageId || `test-${Date.now()}`;
    const providerResp = sendResult?.response || '250 Message accepted for delivery';
    const accepted = (sendResult?.accepted || [effectiveTestEmail]).map(maskEmail);
    const rejected = (sendResult?.rejected || []).map(maskEmail);

    console.log(`[Email Test Dispatch] MessageID=${messageId} Timestamp=${now.toISOString()} Recipient=${maskedTo} Status=SMTP_ACCEPTED ProviderResp="${providerResp}"`);

    // Record in notification_logs (include a unique synthetic appId/revision to comply with the unique index on applicationId_1_notificationType_1_timetableRevision_1)
    const testLogAppId = `TEST_${Date.now()}`;
    await db.collection('notification_logs').insertOne({
      applicationId: testLogAppId,
      notificationType: 'TEST_EMAIL',
      timetableRevision: 0,
      channel: 'EMAIL',
      recipient: effectiveTestEmail.trim(),
      maskedRecipient: maskedTo,
      testRecipient: true,
      sampleAppId: ticket.appId,
      sampleHallTicket: ticket.hallTicketNumber,
      status: 'SENT',
      deliveryStatus: 'SMTP_ACCEPTED',
      messageId,
      providerResponse: providerResp,
      acceptedRecipients: accepted,
      rejectedRecipients: rejected,
      attachmentsCount: pdfAttachments.length,
      timestamp: now,
    });

    return {
      success: true,
      status: 'SENT',
      deliveryStatus: 'SMTP_ACCEPTED',
      testEmail: effectiveTestEmail.trim(),
      maskedTestEmail: maskedTo,
      messageId,
      providerResponse: providerResp,
      sampleHallTicket: ticket.hallTicketNumber,
      attachmentsCount: pdfAttachments.length,
      message: `Test email successfully accepted by mail relay (${providerResp}) for delivery to ${effectiveTestEmail.trim()}.`,
      guidance: 'The SMTP provider has accepted the message for relay. Because emails with automated credential tokens and PDF attachments may be classified by mailbox filtering systems, please check Spam, Junk, and Promotions folders.',
    };
  } catch (err) {
    console.error(`[Email Test Dispatch Failed] Timestamp=${now.toISOString()} Recipient=${maskedTo} Status=FAILED Reason="${err.message}"`);

    try {
      const testLogAppId = `TEST_${Date.now()}`;
      await db.collection('notification_logs').insertOne({
        applicationId: testLogAppId,
        notificationType: 'TEST_EMAIL',
        timetableRevision: 0,
        channel: 'EMAIL',
        recipient: effectiveTestEmail.trim(),
        maskedRecipient: maskedTo,
        testRecipient: true,
        sampleAppId: ticket?.appId || 'SAMPLE',
        status: 'FAILED',
        deliveryStatus: 'FAILED',
        errorReason: err.message,
        timestamp: now,
      });
    } catch {
      // logging failure should not override main error return
    }

    return {
      success: false,
      status: 'FAILED',
      deliveryStatus: 'FAILED',
      testEmail: effectiveTestEmail.trim(),
      maskedTestEmail: maskedTo,
      errorReason: err.message,
      message: `Test email delivery failed: ${err.message}`,
      guidance: 'Verify that the SMTP credentials in server configuration are correct and the outgoing port (587 TLS) is not blocked by your hosting firewall or ISP.',
    };
  }
}

/**
 * Safe Single-Candidate / Update Resend
 * Allows authorized administrators to resend legitimate updates to a candidate
 * without regenerating hall tickets or resetting passwords.
 */
async function resendCandidateNotification({
  appId,
  channel = 'EMAIL',
  reason = 'Administrative update resend',
  revision = null,
  customTransporter = null,
  portalUrl: providedPortalUrl = null,
  targetDb = null,
} = {}) {
  if (!appId) {
    return { success: false, error: 'APP_ID_REQUIRED', message: 'Application ID is required.' };
  }

  const db = targetDb || (await getPoeRpDb());
  const account = await db.collection('candidate_accounts').findOne({ appId });
  if (!account) {
    return { success: false, error: 'ACCOUNT_NOT_FOUND', message: `No candidate account found for ${appId}.` };
  }

  const { resolvePortalUrl } = require('../utils/networkUtils');
  const { generateCandidateAccessToken } = require('./authService');
  const portalUrl = resolvePortalUrl(
    providedPortalUrl || env.PUBLIC_FRONTEND_URL || env.FRONTEND_BASE_URL || 'http://localhost:5173',
    { forExternal: true }
  );
  const { getHallTicketPdfBuffer, decryptDeliverySecret } = require('./hallTicketService');

  let effectiveRevision = revision ? parseInt(revision, 10) : account.timetableRevision || 1;
  const tickets = await db.collection('hall_tickets').find({ appId }).toArray();

  if (tickets.length === 0) {
    return { success: false, error: 'NO_TICKETS_FOUND', message: `No hall tickets found for ${appId}.` };
  }

  const email = account.email;
  if (!email || !email.includes('@')) {
    return { success: false, error: 'INVALID_EMAIL', message: `Candidate ${appId} has no valid email address.` };
  }

  const transporter = customTransporter || getTransporter();
  const pdfAttachments = [];
  for (const ticket of tickets) {
    try {
      const buf = await getHallTicketPdfBuffer(ticket.hallTicketNumber, db);
      pdfAttachments.push({
        filename: `PTU_HallTicket_${ticket.departmentCode}_${ticket.appId}.pdf`,
        content: buf,
        contentType: 'application/pdf',
      });
    } catch (pdfErr) {
      console.error(`[resendCandidateNotification] PDF error for ${ticket.hallTicketNumber}: ${pdfErr.message}`);
    }
  }

  // Retrieve temporary password synchronized with candidate_accounts
  const tempPassword = await getOrProvisionCandidatePassword(db, appId, account, effectiveRevision);

  const accessToken = generateCandidateAccessToken(appId);
  const emailPayload = formatCredentialsEmail({
    name: account.name,
    appId,
    tempPassword,
    mustChangePassword: account.mustChangePassword,
    accessToken,
    portalUrl,
    tickets,
    examCount: tickets.length,
  });

  const mailOptions = {
    from: env.SMTP_FROM || env.EMAIL_FROM || 'Puducherry Technological University <ptuphdexamination@gmail.com>',
    to: email,
    subject: emailPayload.subject,
    text: emailPayload.text,
    html: emailPayload.html,
    attachments: pdfAttachments,
  };

  const now = new Date();
  const maskedTo = maskEmail(email);

  try {
    const sendResult = await transporter.sendMail(mailOptions);
    const messageId = sendResult?.messageId || `msg-resend-${Date.now()}`;
    const providerResp = sendResult?.response || '250 Message accepted for delivery';

    console.log(`[Email Resend] MessageID=${messageId} Timestamp=${now.toISOString()} Recipient=${maskedTo} AppID=${appId} Status=SMTP_ACCEPTED ProviderResp="${providerResp}"`);

    await db.collection('notification_logs').updateOne(
      { applicationId: appId, notificationType: 'HALL_TICKET_EMAIL', timetableRevision: effectiveRevision },
      {
        $set: {
          appId,
          applicationId: appId,
          channel: 'EMAIL',
          notificationType: 'HALL_TICKET_EMAIL',
          recipient: email,
          maskedRecipient: maskedTo,
          status: 'SENT',
          deliveryStatus: 'SMTP_ACCEPTED',
          providerResponse: providerResp,
          acceptedRecipients: (sendResult?.accepted || [email]).map(maskEmail),
          rejectedRecipients: (sendResult?.rejected || []).map(maskEmail),
          messageId,
          timetableRevision: effectiveRevision,
          attachmentsCount: pdfAttachments.length,
          resendReason: reason || 'Administrative resend',
          timestamp: now,
          updatedAt: now,
        },
        $inc: { resendAttempts: 1 },
      },
      { upsert: true }
    );

    await db.collection('notification_delivery_vault').updateOne(
      { appId, timetableRevision: effectiveRevision },
      {
        $set: {
          deliveryStatus: 'SENT',
          sentAt: now,
          resendReason: reason || 'Administrative resend',
          updatedAt: now,
        },
      },
      { upsert: true }
    );

    return {
      success: true,
      status: 'SENT',
      deliveryStatus: 'SMTP_ACCEPTED',
      appId,
      recipient: email,
      maskedRecipient: maskedTo,
      messageId,
      providerResponse: providerResp,
      attachmentsCount: pdfAttachments.length,
      message: `Notification successfully accepted by mail relay for ${email}.`,
    };
  } catch (sendErr) {
    console.error(`[Email Resend Failed] Timestamp=${now.toISOString()} Recipient=${maskedTo} AppID=${appId} Status=FAILED Reason="${sendErr.message}"`);
    return {
      success: false,
      status: 'FAILED',
      deliveryStatus: 'FAILED',
      appId,
      recipient: email,
      maskedRecipient: maskedTo,
      error: sendErr.message,
      message: `Notification resend failed: ${sendErr.message}`,
    };
  }
}

/**
 * Resend Examination Emails to All Eligible Candidates
 *
 * Requirements:
 *  - Dispatches to all eligible candidate accounts.
 *  - Uses deployed portal origin (https://poe-rp-new.onrender.com).
 *  - Preserves existing accounts and established permanent passwords (never resets established passwords).
 *  - Reuses approved temporary credentials from delivery vault if mustChangePassword is true.
 *  - Prevents in-batch duplicates with Set tracking.
 *  - Attaches candidate hall ticket PDFs and includes schedule details.
 *  - Rate-limited to prevent SMTP server floods.
 *  - Provides detailed execution summary (totalEligible, sentCount, failedCount, skippedCount, details).
 */
async function resendAllCandidateNotifications({
  revision = null,
  channel = 'EMAIL',
  portalUrl: providedPortalUrl = null,
  customTransporter = null,
  targetDb = null,
} = {}) {
  const targetChannel = (channel || 'EMAIL').toUpperCase();
  if (targetChannel !== 'EMAIL') {
    throw new Error('Resend All currently supports EMAIL notifications.');
  }

  if (isDispatchInProgress) {
    throw new Error('A notification dispatch operation is already in progress. Please wait for it to complete.');
  }

  isDispatchInProgress = true;

  try {
    const db = targetDb || (await getPoeRpDb());
    const { resolvePortalUrl } = require('../utils/networkUtils');
    const { generateCandidateAccessToken } = require('./authService');
    const {
      getHallTicketPdfBuffer,
      generateCandidateAccountsAndHallTickets,
      encryptDeliverySecret,
      decryptDeliverySecret,
      generateSecurePassword,
    } = require('./hallTicketService');

    const portalUrl = resolvePortalUrl(
      providedPortalUrl || env.PUBLIC_FRONTEND_URL || env.FRONTEND_BASE_URL || 'https://poe-rp-new.onrender.com',
      { forExternal: true }
    );

    let effectiveRevision = revision ? parseInt(revision, 10) : null;
    if (!effectiveRevision) {
      const activeTimetable = await db
        .collection('timetables')
        .findOne({ status: { $in: ['PUBLISHED', 'VALIDATED'] } }, { sort: { revision: -1, generatedAt: -1 } });
      effectiveRevision = activeTimetable?.revision || 1;
    }

    let accounts = await db.collection('candidate_accounts').find({}).toArray();
    if (accounts.length === 0) {
      await generateCandidateAccountsAndHallTickets({ revision: effectiveRevision }, db);
      accounts = await db.collection('candidate_accounts').find({}).toArray();
    }

    if (accounts.length === 0) {
      return {
        success: false,
        error: 'NO_CANDIDATE_ACCOUNTS',
        message: 'No candidate accounts found to resend notifications to.',
        totalEligible: 0,
        sentCount: 0,
        failedCount: 0,
        skippedCount: 0,
        pendingCount: 0,
      };
    }

    const transporter = customTransporter || getTransporter();
    let sentCount = 0;
    let failedCount = 0;
    let skippedCount = 0;
    const candidateResults = [];
    const seenAppIds = new Set();
    const now = new Date();

    for (const account of accounts) {
      const appId = account.appId;
      if (seenAppIds.has(appId)) {
        skippedCount++;
        continue;
      }
      seenAppIds.add(appId);

      const email = account.email;
      if (!email || !email.includes('@')) {
        failedCount++;
        candidateResults.push({
          appId,
          name: account.name,
          recipient: email || 'N/A',
          channel: 'EMAIL',
          status: 'FAILED',
          error: 'INVALID_OR_MISSING_EMAIL',
        });
        continue;
      }

      const tickets = await db.collection('hall_tickets').find({
        appId,
        timetableRevision: effectiveRevision,
      }).toArray();

      if (tickets.length === 0) {
        skippedCount++;
        candidateResults.push({
          appId,
          name: account.name,
          recipient: maskEmail(email),
          channel: 'EMAIL',
          status: 'SKIPPED',
          message: 'No hall tickets found for this revision.',
        });
        continue;
      }

      // Retrieve or provision temporary credential synchronized with candidate_accounts
      const tempPassword = await getOrProvisionCandidatePassword(db, appId, account, effectiveRevision);

      // PDF attachments
      const pdfAttachments = [];
      if (!transporter.isUnconfigured) {
        for (const ticket of tickets) {
          try {
            const buf = await getHallTicketPdfBuffer(ticket.hallTicketNumber, db);
            pdfAttachments.push({
              filename: `PTU_HallTicket_${ticket.departmentCode}_${ticket.appId}.pdf`,
              content: buf,
              contentType: 'application/pdf',
            });
          } catch (pdfErr) {
            console.error(`[resendAll] PDF error for ${ticket.hallTicketNumber}: ${pdfErr.message}`);
          }
        }
      }

      const accessToken = generateCandidateAccessToken(appId);
      const emailPayload = formatCredentialsEmail({
        name: account.name,
        appId,
        tempPassword,
        mustChangePassword: account.mustChangePassword,
        accessToken,
        portalUrl,
        tickets,
        examCount: tickets.length,
      });

      const mailOptions = {
        from: env.SMTP_FROM || env.EMAIL_FROM || 'Puducherry Technological University <ptuphdexamination@gmail.com>',
        to: email,
        subject: emailPayload.subject,
        text: emailPayload.text,
        html: emailPayload.html,
        attachments: pdfAttachments,
      };

      try {
        const sendResult = await transporter.sendMail(mailOptions);
        const messageId = sendResult?.messageId || `msg-resend-all-${Date.now()}`;
        const providerResp = sendResult?.response || '250 Message accepted for delivery';

        await db.collection('notification_logs').updateOne(
          { applicationId: appId, notificationType: 'HALL_TICKET_EMAIL', timetableRevision: effectiveRevision },
          {
            $set: {
              appId,
              applicationId: appId,
              channel: 'EMAIL',
              notificationType: 'HALL_TICKET_EMAIL',
              recipient: email,
              maskedRecipient: maskEmail(email),
              status: 'SENT',
              deliveryStatus: 'SMTP_ACCEPTED',
              providerResponse: providerResp,
              messageId,
              timetableRevision: effectiveRevision,
              attachmentsCount: pdfAttachments.length,
              timestamp: now,
              updatedAt: now,
              isResendAll: true,
            },
            $inc: { resendCount: 1 },
          },
          { upsert: true }
        );

        sentCount++;
        candidateResults.push({
          appId,
          name: account.name,
          recipient: maskEmail(email),
          channel: 'EMAIL',
          status: 'SENT',
          deliveryStatus: 'SMTP_ACCEPTED',
          providerResponse: providerResp,
          messageId,
          attachmentsCount: pdfAttachments.length,
        });
      } catch (sendErr) {
        failedCount++;
        candidateResults.push({
          appId,
          name: account.name,
          recipient: maskEmail(email),
          channel: 'EMAIL',
          status: 'FAILED',
          deliveryStatus: 'FAILED',
          error: sendErr.message,
        });
      }

      // Controlled pause between emails (40ms)
      await new Promise((r) => setTimeout(r, 40));
    }

    return {
      success: failedCount === 0 && sentCount > 0,
      channel: 'EMAIL',
      timetableRevision: effectiveRevision,
      totalEligible: accounts.length,
      sentCount,
      failedCount,
      skippedCount,
      pendingCount: 0,
      providerConfigured: isSmtpConfigured(),
      isMock: Boolean(process.env.EMAIL_MOCK === 'true' || transporter.isMock),
      report: {
        totalEligible: accounts.length,
        successfullySent: sentCount,
        failed: failedCount,
        pending: 0,
      },
      details: candidateResults,
    };
  } finally {
    isDispatchInProgress = false;
  }
}

module.exports = {
  sendTimetablePublicationNotifications,
  retryFailedNotifications,
  dispatchCandidateCredentialsAndHallTickets,
  retryFailedCandidateNotifications,
  getNotificationLogs,
  clearMockSentEmails,
  getMockSentEmails,
  clearMockSentWhatsApp,
  getMockSentWhatsApp,
  formatTimetableEmail,
  formatCredentialsEmail,
  getOrProvisionCandidatePassword,
  isSmtpConfigured,
  testSmtpConnection,
  testSendHallTicketEmail,
  resendCandidateNotification,
  resendAllCandidateNotifications,
  getDispatchJobStatus,
  getLatestDispatchJob,
};

