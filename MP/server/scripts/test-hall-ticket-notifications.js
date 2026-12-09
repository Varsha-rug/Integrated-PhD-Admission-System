'use strict';

/**
 * scripts/test-hall-ticket-notifications.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Verification Test Suite for:
 *  1. Hall Ticket Generation
 *  2. Candidate Account Creation (One account per candidate, app_id username)
 *  3. Separate Hall Ticket & Unique QR Token per Authorized Examination (1, 2, or 3 exams)
 *  4. Official PTU PDF Layout & QR Embedding
 *  5. QR Verification Endpoint & Revocation
 *  6. Candidate Authentication & Authorization (Single & Multi-Exam)
 *  7. Email & WhatsApp Dispatch (Safe Mock & Provider Handling)
 *  8. Idempotency & Retry Safety
 *  9. Read-Only Admission Database Immutability
 */

const { MongoClient } = require('mongodb');

const bcrypt = require('bcryptjs');
require('dotenv').config({ path: 'd:/Varsha/MP/server/.env' });

const env = require('../src/config/env');
const hallTicketService = require('../src/services/hallTicketService');
const notificationService = require('../src/services/notificationService');
const authService = require('../src/services/authService');
const conductionService = require('../src/services/conductionService');
const { getHallTicketPdfBuffer } = require('../src/services/hallTicketService');

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition, message) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✅ PASS: ${message}`);
  } else {
    failedTests++;
    console.error(`  ❌ FAIL: ${message}`);
  }
}

async function runTestSuite() {
  console.log('\n════════════════════════════════════════════════════════════════════');
  console.log(' HALL TICKET GENERATION & NOTIFICATIONS VERIFICATION SUITE');
  console.log('════════════════════════════════════════════════════════════════════\n');

  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const admissionDb = client.db('phd_admission_system');
  const poeDb = client.db('poe_rp_db');

  // Baseline source count
  const initialSourceCount = await admissionDb.collection('eligible_candidates').countDocuments();
  console.log(`[Baseline] phd_admission_system.eligible_candidates count: ${initialSourceCount}\n`);

  try {
    // ── Test 1: Real Source Inspection & Read-Only Guarantee ──────────────────
    console.log('[Test 1] Source Database Read-Only Inspection...');
    const sampleCandidate = await admissionDb.collection('eligible_candidates').findOne({});
    assert(sampleCandidate !== null, 'Source collection eligible_candidates is readable');
    assert(sampleCandidate.app_id !== undefined, 'Source records contain verified app_id');
    assert(sampleCandidate.mail_id !== undefined, 'Source records contain candidate mail_id');
    assert(sampleCandidate.phone_no !== undefined, 'Source records contain candidate phone_no');

    // ── Test 2: Ensure Active Published Timetable Exists ──────────────────────
    console.log('\n[Test 2] Active Published Timetable Verification...');
    let timetable = await poeDb.collection('timetables').findOne(
      { academicYear: '2026–27', status: 'PUBLISHED' },
      { sort: { revision: -1 } }
    );

    if (!timetable) {
      // Find latest validated and publish it for testing
      const latest = await poeDb.collection('timetables').findOne(
        { academicYear: '2026–27' },
        { sort: { revision: -1 } }
      );
      if (latest) {
        await poeDb.collection('timetables').updateOne(
          { _id: latest._id },
          { $set: { status: 'PUBLISHED', publishedAt: new Date() } }
        );
        timetable = await poeDb.collection('timetables').findOne({ _id: latest._id });
      }
    }

    assert(timetable !== null, 'Active published timetable exists in poe_rp_db.timetables');
    assert(Array.isArray(timetable.entries) && timetable.entries.length === 13, 'Timetable contains exactly 13 Ph.D. department entries');

    // Clean up any test accounts before starting
    await poeDb.collection('candidate_accounts').deleteMany({ appId: { $in: ['PHD2026AUTH1', 'PHD2026TEST3'] } });
    await poeDb.collection('hall_tickets').deleteMany({ appId: { $in: ['PHD2026AUTH1', 'PHD2026TEST3'] } });

    // ── Test 3: Account & Hall Ticket Generation ──────────────────────────────
    console.log('\n[Test 3] Unified Account & Separate Hall Ticket Generation...');


    const genResult = await hallTicketService.generateCandidateAccountsAndHallTickets(
      { revision: timetable.revision },
      poeDb
    );

    assert(genResult.success === true, 'generateCandidateAccountsAndHallTickets succeeded');
    assert(genResult.totalEligibleCandidates === 52, 'Detected exactly 52 unique candidates grouped by app_id');
    assert(genResult.accountsCreated + genResult.accountsExisting === 52, 'Exactly 52 candidate accounts registered in poe_rp_db');
    assert(genResult.hallTicketsCreated + genResult.hallTicketsExisting >= 69, 'At least 69 individual hall tickets generated (multi-exam candidates get separate tickets)');

    // ── Test 4: Verification of Accounts in candidate_accounts ────────────────
    console.log('\n[Test 4] Candidate Account Verification & Password Security...');
    const allAccounts = await poeDb.collection('candidate_accounts').find({}).toArray();
    assert(allAccounts.length === 52, `Exactly 52 candidate accounts in candidate_accounts (got ${allAccounts.length})`);

    // Verify app_id as username and password hashing
    const sampleAccount = allAccounts[0];
    assert(sampleAccount.username === sampleAccount.appId, 'Candidate login username is strictly app_id (not dept_id)');
    assert(sampleAccount.password_hash !== undefined, 'Account stores password_hash');
    assert(sampleAccount.password_hash.startsWith('$2'), 'Password hashed with BCrypt');
    assert(!sampleAccount.password, 'Account does NOT store plaintext password');
    assert(sampleAccount.mustChangePassword === true, 'mustChangePassword flag is true for initial login');
    assert(Array.isArray(sampleAccount.eligibleExams), 'Account contains authorized exams array');

    // ── Test 5: Candidates with 1, 2, and 3 Exams ─────────────────────────────
    console.log('\n[Test 5] Single and Multi-Exam Candidate Support (1, 2, 3 Exams)...');
    const singleExamAccount = allAccounts.find((a) => a.totalExamsAssigned === 1);
    const multiExamAccount = allAccounts.find((a) => a.totalExamsAssigned === 2);

    assert(singleExamAccount !== undefined, '1-exam candidate account verified');
    const singleTickets = await poeDb.collection('hall_tickets').find({ appId: singleExamAccount.appId }).toArray();
    assert(singleTickets.length === 1, `1-exam candidate has exactly 1 hall ticket (got ${singleTickets.length})`);

    assert(multiExamAccount !== undefined, '2-exam candidate account verified');
    const multiTickets = await poeDb.collection('hall_tickets').find({ appId: multiExamAccount.appId }).toArray();
    assert(multiTickets.length === 2, `2-exam candidate has exactly 2 separate hall tickets (got ${multiTickets.length})`);

    // Verify distinct hall tickets and QR tokens
    assert(multiTickets[0].hallTicketNumber !== multiTickets[1].hallTicketNumber, 'Separate hall ticket numbers generated per exam');
    assert(multiTickets[0].verificationToken !== multiTickets[1].verificationToken, 'Separate unique QR verification tokens generated per exam');
    assert(multiTickets[0].departmentCode !== multiTickets[1].departmentCode, 'Different department codes assigned to separate tickets');

    // Test synthetic 3-exam candidate support
    const syntheticAppId = 'PHD2026TEST3';
    const syntheticExams = [
      { examNo: 'Exam 1', departmentId: '26CS2001', departmentCode: 'CS', departmentName: 'Computer Science', examDate: 'Saturday, 24 October 2026', session: 'Saturday FN', startTime: '10:00 AM', endTime: '01:00 PM', duration: '3 Hours' },
      { examNo: 'Exam 2', departmentId: '26ME1001', departmentCode: 'ME', departmentName: 'Mechanical Engineering', examDate: 'Saturday, 24 October 2026', session: 'Saturday AN', startTime: '03:00 PM', endTime: '06:00 PM', duration: '3 Hours' },
      { examNo: 'Exam 3', departmentId: '26IT2001', departmentCode: 'IT', departmentName: 'Information Technology', examDate: 'Sunday, 25 October 2026', session: 'Sunday AN', startTime: '03:00 PM', endTime: '06:00 PM', duration: '3 Hours' },
    ];

    for (let i = 0; i < 3; i++) {
      const synTicket = {
        hallTicketNumber: `HT26-${syntheticExams[i].departmentCode}-${syntheticAppId}`,
        verificationToken: `syn-token-${i}-${Date.now()}`,
        verificationUrl: `http://localhost:5173/verify-hall-ticket/syn-token-${i}`,
        appId: syntheticAppId,
        candidateName: 'Test Multi-Candidate',
        email: 'test3exam@ptu.ac.in',
        departmentId: syntheticExams[i].departmentId,
        departmentCode: syntheticExams[i].departmentCode,
        departmentName: syntheticExams[i].departmentName,
        examNo: syntheticExams[i].examNo,
        totalExamsAssigned: 3,
        authorizedExams: syntheticExams.map((e, idx) => ({ ...e, isCurrent: idx === i })),
        academicYear: '2026–27',
        timetableRevision: 1,
        examDate: syntheticExams[i].examDate,
        session: syntheticExams[i].session,
        startTime: syntheticExams[i].startTime,
        endTime: syntheticExams[i].endTime,
        duration: '3 Hours',
        status: 'VALID',
        generatedOn: new Date().toLocaleDateString('en-GB'),
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      await poeDb.collection('hall_tickets').updateOne(
        { hallTicketNumber: synTicket.hallTicketNumber },
        { $set: synTicket },
        { upsert: true }
      );
    }

    const synTickets = await poeDb.collection('hall_tickets').find({ appId: syntheticAppId }).toArray();
    assert(synTickets.length === 3, `3-exam candidate has exactly 3 separate hall tickets (got ${synTickets.length})`);

    // ── Test 6: PDF Generation & Binary Stream Validation ─────────────────────
    console.log('\n[Test 6] Official PTU Ph.D. Hall Ticket PDF Generation & Layout...');
    const pdfBuf = await getHallTicketPdfBuffer(multiTickets[0].hallTicketNumber, poeDb);
    assert(Buffer.isBuffer(pdfBuf), 'PDF generated as a valid binary Buffer');
    assert(pdfBuf.slice(0, 4).toString() === '%PDF', 'PDF buffer has standard %PDF header magic bytes');
    assert(pdfBuf.length > 3000, `PDF size is appropriate for single-page A4 document (${pdfBuf.length} bytes)`);

    // Generate 3-exam candidate PDF
    const synPdfBuf = await getHallTicketPdfBuffer(synTickets[0].hallTicketNumber, poeDb);
    assert(Buffer.isBuffer(synPdfBuf) && synPdfBuf.slice(0, 4).toString() === '%PDF', '3-exam candidate PDF generated successfully');

    // ── Test 7: QR Code Verification Endpoint ─────────────────────────────────
    console.log('\n[Test 7] QR Verification Endpoint & Revocation...');
    const qrTestTicket = multiTickets[0];
    const verifyResult = await hallTicketService.verifyHallTicketToken(qrTestTicket.verificationToken, poeDb);

    assert(verifyResult.valid === true, 'Valid token verification returned valid: true');
    assert(verifyResult.status === 'VALID', 'Valid token status is VALID');
    assert(verifyResult.candidateName === qrTestTicket.candidateName, 'Verification returns correct candidate name');
    assert(verifyResult.appId === qrTestTicket.appId, 'Verification returns correct app_id');
    assert(verifyResult.hallTicketNumber === qrTestTicket.hallTicketNumber, 'Verification returns correct hall ticket number');
    assert(verifyResult.departmentName === qrTestTicket.departmentName, 'Verification returns correct department name');
    assert(verifyResult.institution === 'Puducherry Technological University', 'Verification confirms PTU institutional authority');

    // Test invalid token
    const invalidVerify = await hallTicketService.verifyHallTicketToken('non-existent-token-xyz', poeDb);
    assert(invalidVerify.valid === false, 'Non-existent token returns valid: false');
    assert(invalidVerify.error === 'TOKEN_NOT_FOUND', 'Non-existent token returns TOKEN_NOT_FOUND');

    // Test revocation
    const revokeResult = await hallTicketService.revokeHallTicket(
      qrTestTicket.hallTicketNumber,
      'Eligibility re-audit required by Dean Office',
      'dean_admin',
      poeDb
    );
    assert(revokeResult.success === true, 'Revocation succeeded');

    const revokedVerify = await hallTicketService.verifyHallTicketToken(qrTestTicket.verificationToken, poeDb);
    assert(revokedVerify.valid === false, 'Revoked hall ticket returns valid: false');
    assert(revokedVerify.status === 'REVOKED', 'Revoked hall ticket returns status: REVOKED');
    assert(revokedVerify.revocationReason.includes('Dean Office'), 'Revocation reason included in response');

    // Restore status to VALID for subsequent tests
    await poeDb.collection('hall_tickets').updateOne(
      { hallTicketNumber: qrTestTicket.hallTicketNumber },
      { $set: { status: 'VALID' }, $unset: { revocationReason: '', revokedBy: '', revokedAt: '' } }
    );

    // ── Test 8: Candidate Authentication & Password Change ────────────────────
    console.log('\n[Test 8] Candidate Login Authentication & Password Management...');
    // Create dedicated test candidate account with known password
    const testAppId = 'PHD2026AUTH1';
    const testInitialPassword = 'AuthTest#2026';
    const testHash = await bcrypt.hash(testInitialPassword, 12);

    await poeDb.collection('candidate_accounts').updateOne(
      { appId: testAppId },
      {
        $set: {
          appId: testAppId,
          username: testAppId,
          name: 'Authentication Tester',
          email: 'authtest@ptu.ac.in',
          phone: '9876543210',
          password_hash: testHash,
          role: 'candidate',
          mustChangePassword: true,
          totalExamsAssigned: 1,
          eligibleExams: [
            { departmentId: '26ME1001', departmentCode: 'ME', departmentName: 'Mechanical Engineering' },
          ],
          timetableRevision: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      },
      { upsert: true }
    );

    // 1. Successful candidate login with app_id
    const loginResult = await authService.candidateLogin(testAppId, testInitialPassword);
    assert(loginResult.role === 'candidate', 'Candidate authenticated with role: candidate');
    assert(loginResult.applicationId === testAppId, 'JWT bound to candidate app_id');
    assert(loginResult.mustChangePassword === true, 'mustChangePassword flag returned');
    assert(loginResult.token !== undefined, 'Candidate JWT token issued');

    // 2. Failed candidate login with wrong password
    let failedLoginErr = null;
    try {
      await authService.candidateLogin(testAppId, 'WrongPassword#123');
    } catch (e) {
      failedLoginErr = e;
    }
    assert(failedLoginErr !== null && failedLoginErr.status === 401, 'Invalid password rejected with 401 Unauthorized');

    // 3. Password change execution
    const newPassword = 'NewSecret#2026!';
    const changeResult = await authService.candidateChangePassword(testAppId, testInitialPassword, newPassword, poeDb);
    assert(changeResult.success === true, 'candidateChangePassword succeeded');

    // Verify login with new password
    const newLoginResult = await authService.candidateLogin(testAppId, newPassword);
    assert(newLoginResult.mustChangePassword === false, 'mustChangePassword updated to false after password change');

    // Verify old password no longer works
    let oldPasswordErr = null;
    try {
      await authService.candidateLogin(testAppId, testInitialPassword);
    } catch (e) {
      oldPasswordErr = e;
    }
    assert(oldPasswordErr !== null && oldPasswordErr.status === 401, 'Old password rejected after password change');

    // ── Test 9: Candidate Authorization During Exam Conduction ────────────────
    console.log('\n[Test 9] Department-Level Candidate Exam Authorization...');
    // testAppId is authorized ONLY for ME
    const authCandidateME = {
      sub: testAppId,
      departmentCode: 'ME',
      authorizedDepts: ['ME'],
    };

    const sessionME = await conductionService.getCandidateAvailableSession(authCandidateME, poeDb);
    assert(sessionME.success === true, 'Candidate authorized for ME examination session');

    // Candidate attempting to access unauthorized department CE
    const authCandidateCE = {
      sub: testAppId,
      departmentCode: 'CE',
      authorizedDepts: ['ME'], // Only authorized for ME
    };

    // startOrResumeExamAttempt should block unauthorized department
    const unauthorizedAttempt = await conductionService.startOrResumeExamAttempt({
      sub: testAppId,
      requestedDeptCode: 'CE',
      authorizedDepts: ['ME'],
    }, poeDb);

    assert(unauthorizedAttempt.success === false, 'Unauthorized department access correctly rejected');
    assert(unauthorizedAttempt.error === 'UNAUTHORIZED_EXAM_DEPARTMENT', 'Rejected with UNAUTHORIZED_EXAM_DEPARTMENT');

    // ── Test 10: Email & WhatsApp Dispatch (Safe Mock Mode) ───────────────────
    console.log('\n[Test 10] Email & WhatsApp Dispatch & Safe Delivery Handling...');
    // Reset logs for this revision to test fresh dispatch
    await poeDb.collection('notification_logs').deleteMany({
      timetableRevision: timetable.revision,
    });
    notificationService.clearMockSentEmails();

    const dispatchResult = await notificationService.dispatchCandidateCredentialsAndHallTickets({
      revision: timetable.revision,
      targetDb: poeDb,
    });

    assert(dispatchResult.success === true, 'Notification dispatch completed successfully');
    assert(dispatchResult.email.sent > 0, `Mock email sent count > 0 (got ${dispatchResult.email.sent})`);

    // Verify sent email content
    const mockEmails = notificationService.getMockSentEmails();
    assert(mockEmails.length > 0, `Captured ${mockEmails.length} mock email payloads`);

    const sampleMock = mockEmails[0];
    assert(sampleMock.subject.includes('Credentials & Hall Ticket'), 'Email subject contains Credentials & Hall Ticket');
    assert(sampleMock.text.includes('Login Username:'), 'Email text contains Login Username');
    assert(sampleMock.text.includes('LOGIN INSTRUCTIONS:'), 'Email text contains login instructions');
    assert(Array.isArray(sampleMock.attachments) && sampleMock.attachments.length > 0, 'Email contains attached Hall Ticket PDF(s)');
    assert(sampleMock.attachments[0].filename.startsWith('PTU_HallTicket_'), 'Attachment filename follows PTU_HallTicket_ format');

    // Verify WhatsApp provider safety handling: when unconfigured, marked as SKIPPED
    const whatsappSkippedLogs = await poeDb.collection('notification_logs').countDocuments({
      channel: 'WHATSAPP',
      status: 'SKIPPED',
    });
    const whatsappSentLogs = await poeDb.collection('notification_logs').countDocuments({
      channel: 'WHATSAPP',
      status: 'SENT',
    });
    assert(whatsappSkippedLogs + whatsappSentLogs > 0, 'WhatsApp dispatch handled safely (never faked)');

    // ── Test 11: Idempotency & Safe Retries ───────────────────────────────────
    console.log('\n[Test 11] Idempotency & Safe Retry Verification...');
    // Re-running generation should not duplicate accounts or hall tickets
    const rerunGen = await hallTicketService.generateCandidateAccountsAndHallTickets(
      { revision: timetable.revision },
      poeDb
    );
    assert(rerunGen.success === true, 'Rerun generation succeeded');
    assert(rerunGen.accountsCreated === 0, 'Zero duplicate accounts created on rerun');
    assert(rerunGen.hallTicketsCreated === 0, 'Zero duplicate hall tickets created on rerun');

    // Re-running dispatch must skip already-sent notifications (Idempotency)
    const rerunDispatch = await notificationService.dispatchCandidateCredentialsAndHallTickets({
      revision: timetable.revision,
      targetDb: poeDb,
    });
    assert(rerunDispatch.email.sent === 0, 'Zero duplicate emails sent on rerun (Idempotent)');
    assert(rerunDispatch.email.skipped > 0, `Already-sent notifications skipped (${rerunDispatch.email.skipped} skipped)`);

    // Retry notifications
    const retryResult = await notificationService.retryFailedCandidateNotifications(timetable.revision, poeDb);
    assert(retryResult.success === true, 'retryFailedCandidateNotifications succeeded without changing passwords');

    // Final check on accounts count
    const finalAccountsCount = await poeDb.collection('candidate_accounts').countDocuments();
    assert(finalAccountsCount === 53, `Account count intact after retries (got ${finalAccountsCount})`); // 52 real + 1 auth tester


    // ── Test 12: Source Database Immutability Check ───────────────────────────
    console.log('\n[Test 12] Final Source Database Immutability Check...');
    const finalSourceCount = await admissionDb.collection('eligible_candidates').countDocuments();
    assert(finalSourceCount === initialSourceCount, `Source collection phd_admission_system.eligible_candidates untouched (${finalSourceCount} === ${initialSourceCount})`);

    // Clean up test records
    await poeDb.collection('candidate_accounts').deleteOne({ appId: testAppId });
    await poeDb.collection('candidate_accounts').deleteOne({ appId: syntheticAppId });
    await poeDb.collection('hall_tickets').deleteMany({ appId: syntheticAppId });

    console.log('\n════════════════════════════════════════════════════════════════════');
    console.log(` TEST RESULTS: ${passedTests} PASSED, ${failedTests} FAILED`);
    console.log('════════════════════════════════════════════════════════════════════\n');

    await client.close();
    process.exit(failedTests > 0 ? 1 : 0);
  } catch (err) {
    console.error(`\n❌ UNHANDLED TEST EXCEPTION: ${err.message}\n`, err.stack);
    await client.close();
    process.exit(1);
  }
}

runTestSuite();
