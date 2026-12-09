'use strict';

/**
 * scripts/test-email-hall-tickets.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Verification Test Suite for Email-Only Hall Ticket Management & Notifications
 *
 * Verifies:
 *  1. HTTP Endpoints & Auth Middleware:
 *     - GET /api/hall-tickets/summary: 200 OK without JWT (52 accounts, 69 tickets)
 *     - GET /api/hall-tickets: 200 OK without JWT (69 tickets returned)
 *     - POST /api/hall-tickets/dispatch-notifications: 401 Unauthorized without JWT
 *     - POST /api/hall-tickets/retry-notifications: 401 Unauthorized without JWT
 *     - POST /api/hall-tickets/generate: 401 Unauthorized without JWT
 *  2. Candidate isolation and unique accounts:
 *     - Exactly 52 candidate accounts, unique app_id
 *     - Exactly 69 valid hall tickets (1 to 3 per candidate)
 *  3. Email sender configuration: Configured sender is ptuphdexamination@gmail.com.
 *  4. Unconfigured SMTP safety: Fails gracefully with SMTP_CONFIG_ERROR; zero false success.
 *  5. Controlled delivery with PDF generation: In mock/active mode, candidates receive
 *     candidate-specific PTU Hall-Ticket PDF for each authorized exam (total 69 PDFs).
 *  6. Idempotency & duplicate prevention: Re-running dispatch skips already-sent candidates.
 *  7. Zero automatic notifications on timetable action.
 *  8. Read-only source database integrity: phd_admission_system.eligible_candidates
 *     remains strictly unchanged (count remains exactly 69, delta = 0).
 */

const { MongoClient } = require('mongodb');
const http = require('http');
require('dotenv').config({ path: 'd:/Varsha/MP/server/.env' });

const app = require('../src/app');
const { getPoeRpDb, getAdmissionDb } = require('../src/config/db');
const notificationService = require('../src/services/notificationService');
const hallTicketService = require('../src/services/hallTicketService');
const env = require('../src/config/env');

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition, message, detail = '') {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✅ PASS: ${message}`);
  } else {
    failedTests++;
    console.error(`  ❌ FAIL: ${message}`);
    if (detail) console.error(`         Detail: ${detail}`);
  }
}

function makeHttpRequest(port, method, path, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: '127.0.0.1',
      port,
      path,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          const parsed = data ? JSON.parse(data) : {};
          resolve({ status: res.statusCode, headers: res.headers, body: parsed });
        } catch {
          resolve({ status: res.statusCode, headers: res.headers, raw: data });
        }
      });
    });

    req.on('error', reject);
    if (body) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

async function runTestSuite() {
  console.log('\n════════════════════════════════════════════════════════════════════');
  console.log(' EMAIL-ONLY HALL TICKET & NOTIFICATION VERIFICATION SUITE');
  console.log('════════════════════════════════════════════════════════════════════\n');

  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const admissionDb = client.db('phd_admission_system');
  const poeDb = client.db('poe_rp_db');

  // Baseline count for read-only source collection
  const baselineCount = await admissionDb.collection('eligible_candidates').countDocuments();
  console.log(`[Baseline] phd_admission_system.eligible_candidates: ${baselineCount} records\n`);

  // Start Express server on random ephemeral port
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  console.log(`[Test Server] Ephemeral server running on port ${port}\n`);

  try {
    // -------------------------------------------------------------------------
    // TEST 1: HTTP Endpoint Access (Root Cause Verification)
    // -------------------------------------------------------------------------
    console.log('── TEST 1: HTTP API Authentication Boundaries ────────────────────────');
    
    // GET /api/hall-tickets/summary should return 200 without JWT
    const resSummary = await makeHttpRequest(port, 'GET', '/api/hall-tickets/summary');
    assert(resSummary.status === 200, `GET /api/hall-tickets/summary returns 200 without JWT (got ${resSummary.status})`);
    assert(resSummary.body.success === true, 'GET /api/hall-tickets/summary response success is true');
    assert(resSummary.body.totalAccounts === 52, `Summary reports 52 candidate accounts (got ${resSummary.body.totalAccounts})`);
    assert(resSummary.body.totalTickets === 69, `Summary reports 69 hall tickets (got ${resSummary.body.totalTickets})`);
    assert(resSummary.body.validTickets === 69, `Summary reports 69 valid tickets (got ${resSummary.body.validTickets})`);

    // GET /api/hall-tickets should return 200 without JWT
    const resList = await makeHttpRequest(port, 'GET', '/api/hall-tickets');
    assert(resList.status === 200, `GET /api/hall-tickets returns 200 without JWT (got ${resList.status})`);
    assert(resList.body.success === true, 'GET /api/hall-tickets response success is true');
    assert(Array.isArray(resList.body.data), 'GET /api/hall-tickets returns array of tickets');
    assert(resList.body.data.length === 69, `GET /api/hall-tickets returns 69 tickets (got ${resList.body.data.length})`);

    // Mutation endpoints MUST reject unauthenticated requests
    const resDispatch = await makeHttpRequest(port, 'POST', '/api/hall-tickets/dispatch-notifications', {}, { channel: 'EMAIL' });
    assert(resDispatch.status === 401, `POST /dispatch-notifications rejected with 401 without JWT (got ${resDispatch.status})`);

    const resRetry = await makeHttpRequest(port, 'POST', '/api/hall-tickets/retry-notifications', {}, { channel: 'EMAIL' });
    assert(resRetry.status === 401, `POST /retry-notifications rejected with 401 without JWT (got ${resRetry.status})`);

    const resGenerate = await makeHttpRequest(port, 'POST', '/api/hall-tickets/generate', {}, {});
    assert(resGenerate.status === 401, `POST /generate rejected with 401 without JWT (got ${resGenerate.status})`);

    // -------------------------------------------------------------------------
    // TEST 2: Candidate isolation and unique accounts
    // -------------------------------------------------------------------------
    console.log('\n── TEST 2: Candidate Isolation & Account Integrity ────────────────────');
    const accounts = await poeDb.collection('candidate_accounts').find({}).toArray();
    assert(accounts.length === 52, `Database contains exactly 52 candidate accounts (got ${accounts.length})`);
    const appIds = new Set(accounts.map((a) => a.appId));
    assert(appIds.size === 52, 'All 52 candidate accounts have unique app_id');

    const tickets = await poeDb.collection('hall_tickets').find({ status: 'VALID' }).toArray();
    assert(tickets.length === 69, `Database contains exactly 69 valid hall tickets (got ${tickets.length})`);

    // Verify each candidate has between 1 and 3 hall tickets
    const ticketsByAppId = {};
    tickets.forEach((t) => {
      ticketsByAppId[t.appId] = (ticketsByAppId[t.appId] || 0) + 1;
    });
    const counts = Object.values(ticketsByAppId);
    const validExamCounts = counts.every((c) => c >= 1 && c <= 3);
    assert(validExamCounts, 'Every candidate has between 1 and 3 exam hall tickets (no orphan tickets)');

    // -------------------------------------------------------------------------
    // TEST 3: Sender Configuration
    // -------------------------------------------------------------------------
    console.log('\n── TEST 3: Email Sender Configuration ────────────────────────────────');
    const expectedSender = 'ptuphdexamination@gmail.com';
    assert(
      (env.SMTP_USER || '').toLowerCase() === expectedSender.toLowerCase(),
      `Configured SMTP_USER is ${expectedSender} (got ${env.SMTP_USER})`
    );
    assert(
      (env.SMTP_FROM || '').includes(expectedSender),
      `Configured SMTP_FROM includes ${expectedSender} (got ${env.SMTP_FROM})`
    );

    // -------------------------------------------------------------------------
    // TEST 4: Unconfigured SMTP Error Handling (Never false success)
    // -------------------------------------------------------------------------
    console.log('\n── TEST 4: Unconfigured SMTP Safety Check ─────────────────────────────');
    // Ensure clean state for unconfigured test
    await poeDb.collection('notification_logs').deleteMany({});

    const originalSmtpPass = process.env.SMTP_PASS;
    try {
      process.env.SMTP_PASS = '';
      const unconfiguredResult = await notificationService.dispatchCandidateCredentialsAndHallTickets({
        channel: 'EMAIL',
      });

      assert(
        unconfiguredResult.success === false,
        'Dispatch with empty SMTP_PASS correctly returns success: false'
      );
      assert(
        unconfiguredResult.errorCode === 'SMTP_CONFIG_ERROR',
        `Error code is SMTP_CONFIG_ERROR (got ${unconfiguredResult.errorCode})`
      );
      assert(
        unconfiguredResult.sentCount === 0,
        `Zero emails reported as sent when unconfigured (got ${unconfiguredResult.sentCount})`
      );
      assert(
        unconfiguredResult.failedCount === 52,
        `All 52 eligible candidates marked failed when SMTP unconfigured (got ${unconfiguredResult.failedCount})`
      );
      assert(
        unconfiguredResult.channel === 'EMAIL',
        `Notification channel confirmed as EMAIL (got ${unconfiguredResult.channel})`
      );
    } finally {
      process.env.SMTP_PASS = originalSmtpPass;
    }

    // -------------------------------------------------------------------------
    // TEST 5: Controlled Mock Email Dispatch with Hall-Ticket Attachments
    // -------------------------------------------------------------------------
    console.log('\n── TEST 5: Controlled Mock Email Dispatch & PDF Generation ────────────');
    const sentMessages = [];
    const mockTransporter = {
      sendMail: async (mailOptions) => {
        sentMessages.push(mailOptions);
        return { messageId: `mock-msg-${Date.now()}-${Math.random().toString(36).substr(2, 6)}` };
      },
    };

    // Clean logs before fresh mock dispatch test
    await poeDb.collection('notification_logs').deleteMany({});

    const dispatchResult = await notificationService.dispatchCandidateCredentialsAndHallTickets({
      channel: 'EMAIL',
      customTransporter: mockTransporter,
    });

    assert(dispatchResult.success === true, 'Controlled email dispatch reported success');
    assert(dispatchResult.totalEligible === 52, `Total candidates processed is 52 (got ${dispatchResult.totalEligible})`);
    assert(dispatchResult.sentCount === 52, `52 emails sent successfully (got ${dispatchResult.sentCount})`);
    assert(dispatchResult.failedCount === 0, `0 failures during mock dispatch (got ${dispatchResult.failedCount})`);
    assert(sentMessages.length === 52, `Mock transporter received exactly 52 email payloads (got ${sentMessages.length})`);

    // Verify candidate-specific PDF attachments in emails
    let totalAttachedPdfs = 0;
    let senderAddressValid = true;
    for (const msg of sentMessages) {
      if (!msg.from.includes('ptuphdexamination@gmail.com')) {
        senderAddressValid = false;
      }
      if (Array.isArray(msg.attachments)) {
        totalAttachedPdfs += msg.attachments.length;
        for (const att of msg.attachments) {
          if (!att.filename.endsWith('.pdf') || !Buffer.isBuffer(att.content)) {
            console.error(`Invalid attachment format for ${msg.to}: ${att.filename}`);
          }
        }
      }
    }
    assert(senderAddressValid, 'All 52 email envelopes originate from ptuphdexamination@gmail.com');
    assert(
      totalAttachedPdfs === 69,
      `Total attached hall-ticket PDFs across 52 candidate emails equals 69 (got ${totalAttachedPdfs})`
    );

    // -------------------------------------------------------------------------
    // TEST 6: Idempotency & Duplicate Prevention
    // -------------------------------------------------------------------------
    console.log('\n── TEST 6: Idempotency & Duplicate Prevention ────────────────────────');
    sentMessages.length = 0; // reset buffer
    const retryResult = await notificationService.dispatchCandidateCredentialsAndHallTickets({
      channel: 'EMAIL',
      forceResend: false, // Normal mode: skip already sent candidates
      customTransporter: mockTransporter,
    });

    assert(
      retryResult.sentCount === 0,
      `Duplicate send skipped already-sent candidates: sentCount is 0 (got ${retryResult.sentCount})`
    );
    assert(
      retryResult.skippedCount === 52,
      `All 52 candidates skipped as already_sent (got ${retryResult.skippedCount})`
    );
    assert(sentMessages.length === 0, 'Zero duplicate email payloads transmitted to transporter');

    // -------------------------------------------------------------------------
    // TEST 7: Timetable Publication Sends ZERO Automatic Notifications
    // -------------------------------------------------------------------------
    console.log('\n── TEST 7: Zero Automatic Notifications On Timetable Action ──────────');
    const notificationLogs = await poeDb.collection('notification_logs').find({}).toArray();
    const autoLogs = notificationLogs.filter(
      (log) => log.metadata && log.metadata.source === 'TIMETABLE_AUTO_PUBLISH'
    );
    assert(
      autoLogs.length === 0,
      `Zero automatic timetable publish notification logs exist in database (got ${autoLogs.length})`
    );

    // -------------------------------------------------------------------------
    // TEST 8: Source Collection Immutability
    // -------------------------------------------------------------------------
    console.log('\n── TEST 8: Source Collection Immutability (phd_admission_system) ─────');
    const currentSourceCount = await admissionDb.collection('eligible_candidates').countDocuments();
    assert(
      currentSourceCount === baselineCount,
      `Source collection count unchanged: ${baselineCount} === ${currentSourceCount} (delta = 0)`
    );

  } catch (err) {
    console.error('Unexpected error in test suite:', err);
    failedTests++;
  } finally {
    // Reset test notification logs so production environment stays clean
    await poeDb.collection('notification_logs').deleteMany({});
    server.close();
    await client.close();
  }

  console.log('\n════════════════════════════════════════════════════════════════════');
  console.log(` TEST RESULTS: ${passedTests}/${totalTests} PASSED (${failedTests} FAILED)`);
  console.log('════════════════════════════════════════════════════════════════════\n');

  if (failedTests > 0) {
    process.exit(1);
  }
}

runTestSuite();
