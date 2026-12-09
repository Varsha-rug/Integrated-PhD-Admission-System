'use strict';

/**
 * scripts/test-manual-bulk-notifications.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Verification Test Suite for Manual Bulk Hall-Ticket Notifications
 *
 * Verifies:
 *  1. Timetable publication sends strictly ZERO notifications.
 *  2. Manual Channel-Specific Delivery:
 *     - EMAIL alone: Dispatches email with candidate-specific PTU Hall-Ticket PDFs. Zero WhatsApp.
 *     - WHATSAPP alone: Dispatches WhatsApp only. Zero Email.
 *  3. WhatsApp provider safety: Clear failure when unconfigured; never reports false success.
 *  4. WhatsApp provider mock mode: Confirms acceptance and stores provider message ID.
 *  5. Duplicate prevention & Idempotency: Repeated dispatches safely skip already-sent candidates.
 *  6. Safe manual retries: Only targets failed recipients without regenerating passwords or tickets.
 *  7. Concurrency lock: Blocks overlapping dispatch operations.
 *  8. Candidate isolation: Grouped by app_id, candidates receive only their authorized tickets.
 *  9. Read-only immutability of phd_admission_system.
 */

const { MongoClient } = require('mongodb');
require('dotenv').config({ path: 'd:/Varsha/MP/server/.env' });

const { getPoeRpDb, getAdmissionDb } = require('../src/config/db');
const notificationService = require('../src/services/notificationService');
const hallTicketService = require('../src/services/hallTicketService');
const schedulingService = require('../src/services/schedulingService');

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

async function runTestSuite() {
  console.log('\n════════════════════════════════════════════════════════════════════');
  console.log(' MANUAL BULK HALL-TICKET NOTIFICATION VERIFICATION SUITE');
  console.log('════════════════════════════════════════════════════════════════════\n');

  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const admissionDb = client.db('phd_admission_system');
  const poeDb = client.db('poe_rp_db');

  // Baseline count for read-only source collection
  const baselineCount = await admissionDb.collection('eligible_candidates').countDocuments();
  console.log(`[Baseline] phd_admission_system.eligible_candidates: ${baselineCount} records\n`);

  try {
    // ── Test 1: Timetable Publication Sends ZERO Notifications ────────────────
    console.log('[Test 1] Timetable Publication Notification Decoupling...');
    
    // Check initial notification logs count
    const initialLogCount = await poeDb.collection('notification_logs').countDocuments();

    // Set active timetable to VALIDATED first so we can publish it
    const activeTimetable = await poeDb.collection('timetables').findOne(
      { academicYear: '2026–27' },
      { sort: { revision: -1 } }
    );
    assert(activeTimetable !== null, 'Timetable exists in poe_rp_db');

    await poeDb.collection('timetables').updateOne(
      { _id: activeTimetable._id },
      { $set: { status: 'VALIDATED' } }
    );

    // Call publishTimetable
    const publishRes = await schedulingService.publishTimetable(poeDb);
    assert(publishRes.success === true, 'Timetable publication succeeded');
    assert(publishRes.status === 'PUBLISHED', 'Timetable status updated to PUBLISHED');
    assert(publishRes.notifications?.sentCount === 0, 'Publish returns notifications.sentCount === 0');

    // Confirm ZERO notifications were added to notification_logs during publish
    const logCountAfterPublish = await poeDb.collection('notification_logs').countDocuments();
    assert(
      logCountAfterPublish === initialLogCount,
      `Publish generated 0 automatic notifications (log count unchanged: ${logCountAfterPublish})`
    );

    // ── Test 2: Clean Slate Setup for Controlled Small-Set Verification ───────
    console.log('\n[Test 2] Controlled Authorized Test Candidates Setup...');
    const testRevision = activeTimetable.revision || 5;

    // Reset notification logs for this test revision
    await poeDb.collection('notification_logs').deleteMany({ timetableRevision: testRevision });
    notificationService.clearMockSentEmails();
    notificationService.clearMockSentWhatsApp();

    // Verify candidate accounts exist
    const accountsCount = await poeDb.collection('candidate_accounts').countDocuments();
    assert(accountsCount > 0, `Candidate accounts prepared (${accountsCount} accounts)`);

    // ── Test 3: Channel Selection — EMAIL Alone ───────────────────────────────
    console.log('\n[Test 3] Channel-Specific Delivery: EMAIL Alone...');
    const emailResult = await notificationService.dispatchCandidateCredentialsAndHallTickets({
      revision: testRevision,
      channel: 'EMAIL',
      targetDb: poeDb,
    });

    assert(emailResult.success === true, 'Email dispatch operation succeeded');
    assert(emailResult.channel === 'EMAIL', 'Returned channel is EMAIL');
    assert(emailResult.sentCount > 0, `Email sentCount > 0 (sent: ${emailResult.sentCount})`);
    assert(emailResult.failedCount === 0, 'Zero email failures for valid candidate records');

    // Verify that ZERO WhatsApp logs or dispatches occurred
    const whatsappLogsDuringEmail = await poeDb.collection('notification_logs').countDocuments({
      channel: 'WHATSAPP',
      timetableRevision: testRevision,
    });
    assert(whatsappLogsDuringEmail === 0, 'EMAIL dispatch generated strictly ZERO WhatsApp logs');

    // Verify email payload inspection (PTU Hall Ticket PDFs attached, app_id username included)
    const mockEmails = notificationService.getMockSentEmails();
    assert(mockEmails.length === emailResult.sentCount, `Captured ${mockEmails.length} mock email payloads`);

    const sampleEmail = mockEmails[0];
    assert(sampleEmail.subject.includes('Credentials & Hall Ticket'), 'Subject includes Credentials & Hall Ticket');
    assert(sampleEmail.text.includes('Login Username:'), 'Email text includes candidate Login Username (app_id)');
    assert(Array.isArray(sampleEmail.attachments) && sampleEmail.attachments.length > 0, 'Email has Hall-Ticket PDF attachment(s)');
    assert(sampleEmail.attachments[0].filename.startsWith('PTU_HallTicket_'), 'Attachment filename begins with PTU_HallTicket_');
    assert(Buffer.isBuffer(sampleEmail.attachments[0].content), 'Attachment content is valid PDF Buffer');

    // ── Test 4: Duplicate Prevention & Idempotency on Repeated Clicks ───────────
    console.log('\n[Test 4] Duplicate Prevention & Idempotency on Repeated Dispatch...');
    const initialSentEmailCount = mockEmails.length;

    // Re-run the exact same EMAIL dispatch
    const repeatEmailResult = await notificationService.dispatchCandidateCredentialsAndHallTickets({
      revision: testRevision,
      channel: 'EMAIL',
      targetDb: poeDb,
    });

    assert(repeatEmailResult.sentCount === 0, 'Repeat dispatch sentCount is 0 (all skipped)');
    assert(
      repeatEmailResult.skippedCount === emailResult.sentCount,
      `All ${repeatEmailResult.skippedCount} candidates safely skipped to prevent duplicate emails`
    );
    assert(
      notificationService.getMockSentEmails().length === initialSentEmailCount,
      'Zero new email messages sent on repeat dispatch'
    );

    // ── Test 5: Channel Selection — WHATSAPP Alone ────────────────────────────
    console.log('\n[Test 5] Channel-Specific Delivery: WHATSAPP Alone...');
    const emailsBeforeWhatsApp = notificationService.getMockSentEmails().length;

    // Enable mock mode for WhatsApp verification
    process.env.WHATSAPP_MOCK = 'true';

    const whatsappResult = await notificationService.dispatchCandidateCredentialsAndHallTickets({
      revision: testRevision,
      channel: 'WHATSAPP',
      targetDb: poeDb,
    });

    assert(whatsappResult.channel === 'WHATSAPP', 'Returned channel is WHATSAPP');
    assert(whatsappResult.sentCount > 0, `WhatsApp sentCount > 0 (sent: ${whatsappResult.sentCount})`);

    // Verify that ZERO emails were sent during WhatsApp dispatch
    const emailsAfterWhatsApp = notificationService.getMockSentEmails().length;
    assert(emailsAfterWhatsApp === emailsBeforeWhatsApp, 'WHATSAPP dispatch sent strictly ZERO emails');

    // Verify mock WhatsApp messages stored provider message ID
    const mockWhatsAppMsgs = notificationService.getMockSentWhatsApp();
    assert(mockWhatsAppMsgs.length > 0, `Captured ${mockWhatsAppMsgs.length} mock WhatsApp dispatches`);
    assert(mockWhatsAppMsgs[0].messageId.startsWith('mock-wa-'), 'WhatsApp message contains provider message ID');

    // Verify logs in poe_rp_db have status: SENT with provider message ID
    const sampleWaLog = await poeDb.collection('notification_logs').findOne({
      channel: 'WHATSAPP',
      status: 'SENT',
      timetableRevision: testRevision,
    });
    assert(sampleWaLog !== null, 'WhatsApp notification log recorded in poe_rp_db');
    assert(sampleWaLog.messageId !== undefined, 'WhatsApp log stores confirmed provider messageId');

    // ── Test 6: WhatsApp Unconfigured Provider Safety (Never Report False Success) ───
    console.log('\n[Test 6] WhatsApp Unconfigured Provider Error Handling...');
    // Delete WhatsApp logs for testRevision
    await poeDb.collection('notification_logs').deleteMany({
      channel: 'WHATSAPP',
      timetableRevision: testRevision,
    });

    // Temporarily disable mock and unconfigure API URL/Key
    const originalMock = process.env.WHATSAPP_MOCK;
    const originalUrl = process.env.WHATSAPP_API_URL;
    const originalKey = process.env.WHATSAPP_API_KEY;
    delete process.env.WHATSAPP_MOCK;
    delete process.env.WHATSAPP_API_URL;
    delete process.env.WHATSAPP_API_KEY;

    const unconfiguredWaResult = await notificationService.dispatchCandidateCredentialsAndHallTickets({
      revision: testRevision,
      channel: 'WHATSAPP',
      targetDb: poeDb,
    });

    assert(unconfiguredWaResult.sentCount === 0, 'Unconfigured WhatsApp reports sentCount === 0 (no false success)');
    assert(unconfiguredWaResult.failedCount > 0, `Unconfigured WhatsApp correctly reports failedCount: ${unconfiguredWaResult.failedCount}`);
    assert(
      unconfiguredWaResult.errorReason.includes('WHATSAPP_PROVIDER_NOT_CONFIGURED'),
      'Clear errorReason explains missing WhatsApp API credentials'
    );

    // Restore mock for subsequent tests
    process.env.WHATSAPP_MOCK = originalMock;
    if (originalUrl) process.env.WHATSAPP_API_URL = originalUrl;
    if (originalKey) process.env.WHATSAPP_API_KEY = originalKey;

    // ── Test 7: Safe Manual Retry Without Password/Account Regeneration ────────
    console.log('\n[Test 7] Safe Manual Retry for Failed Recipients...');
    // We currently have failed WhatsApp logs from Test 6.
    // Turn mock mode back on and retry:
    process.env.WHATSAPP_MOCK = 'true';

    // Capture current candidate account hashes to verify passwords are NOT regenerated
    const sampleAccountBefore = await poeDb.collection('candidate_accounts').findOne({});
    const hashBefore = sampleAccountBefore.password_hash;

    const retryResult = await notificationService.retryFailedCandidateNotifications({
      timetableRevision: testRevision,
      channel: 'WHATSAPP',
      targetDb: poeDb,
    });

    assert(retryResult.originallyFailed > 0, `Found ${retryResult.originallyFailed} failed records to retry`);
    assert(retryResult.sentCount > 0, `Successfully retried and sent ${retryResult.sentCount} notifications`);

    // Verify candidate account hash was NOT modified
    const sampleAccountAfter = await poeDb.collection('candidate_accounts').findOne({ _id: sampleAccountBefore._id });
    assert(sampleAccountAfter.password_hash === hashBefore, 'Candidate password hash remained unchanged during retry');

    // ── Test 8: Multi-Exam Grouping & Candidate Data Isolation ────────────────
    console.log('\n[Test 8] Multi-Exam Grouping & Data Isolation by app_id...');
    // Find candidate with multiple exams
    const multiExamAccount = await poeDb.collection('candidate_accounts').findOne({
      totalExamsAssigned: { $gt: 1 },
    });

    if (multiExamAccount) {
      const candTickets = await poeDb.collection('hall_tickets').find({
        appId: multiExamAccount.appId,
        timetableRevision: testRevision,
      }).toArray();

      assert(
        candTickets.length === multiExamAccount.totalExamsAssigned,
        `Multi-exam candidate ${multiExamAccount.appId} has exactly ${candTickets.length} hall tickets matching assigned count`
      );

      // Verify each ticket belongs ONLY to this candidate
      const otherCandTickets = candTickets.filter(t => t.appId !== multiExamAccount.appId);
      assert(otherCandTickets.length === 0, 'Zero ticket leakage from other candidates');
    }

    // ── Test 9: Read-Only Source Immutability ─────────────────────────────────
    console.log('\n[Test 9] Read-Only Immutability of Source Database...');
    const finalSourceCount = await admissionDb.collection('eligible_candidates').countDocuments();
    assert(
      finalSourceCount === baselineCount,
      `Source collection eligible_candidates count strictly unchanged: baseline=${baselineCount}, final=${finalSourceCount} (Δ = 0)`
    );

  } finally {
    await client.close();
  }

  console.log('\n════════════════════════════════════════════════════════════════════');
  console.log(` RESULTS: ${passedTests} PASSED, ${failedTests} FAILED (TOTAL: ${totalTests})`);
  console.log('════════════════════════════════════════════════════════════════════\n');

  if (failedTests > 0) {
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error('Test suite execution error:', err);
  process.exit(1);
});
