'use strict';

process.env.USE_LOCAL_DB = 'true';
const assert = require('assert');
const { getPoeRpDb, getAdmissionDb } = require('../src/config/db');
const hallTicketService = require('../src/services/hallTicketService');
const notificationService = require('../src/services/notificationService');

async function runTest() {
  console.log('Testing Hall Ticket Generation & Mail Dispatch for New Candidates...');

  const admissionDb = await getAdmissionDb();
  const poeDb = await getPoeRpDb();

  // 1. Add a newly registered candidate directly to in-memory documents
  const testAppId = 'PHD2026NEW99';
  const elCol = admissionDb.collection('eligible_candidates');
  elCol.documents = elCol.documents.filter((d) => d.app_id !== testAppId);
  elCol.documents.push({
    app_id: testAppId,
    name: 'New Registered Scholar',
    mail_id: 'new.scholar@gmail.com',
    phone_no: '9840998877',
    dept: 'Information Technology',
    dept_code: 'IT',
    eligibility: 'ELIGIBLE',
    remarks: 'New applicant qualified for entrance',
  });

  console.log('  [+] Registered new eligible candidate:', testAppId);

  // 2. Run sync / generation
  const syncResult = await hallTicketService.syncEligibleCandidates();
  assert(syncResult.success, 'Sync candidates succeeded');
  console.log('  [PASS] syncEligibleCandidates succeeded');

  // Verify that an account and hall ticket was created for the new candidate
  const account = await poeDb.collection('candidate_accounts').findOne({ appId: testAppId });
  assert(account !== null, 'Candidate account was generated for newly registered candidate');
  assert.strictEqual(account.email, 'new.scholar@gmail.com');
  console.log('  [PASS] Candidate account found with correct email:', account.email);

  const ticket = await poeDb.collection('hall_tickets').findOne({ appId: testAppId });
  assert(ticket !== null, 'Hall ticket was generated for new candidate');
  assert(ticket.hallTicketNumber.includes(testAppId), 'Hall ticket number matches');
  console.log('  [PASS] Hall ticket generated:', ticket.hallTicketNumber);

  // 3. Test Fast Real-Time Email Dispatch with Mock Transporter
  const mockTransporter = {
    isMock: true,
    sendMail: async (mailOptions) => {
      return {
        messageId: `mock-msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        response: '250 Message accepted',
        accepted: [mailOptions.to],
        rejected: [],
      };
    },
  };

  const dispatchResult = await notificationService.dispatchCandidateCredentialsAndHallTickets({
    channel: 'EMAIL',
    forceResend: true,
    customTransporter: mockTransporter,
  });

  assert(dispatchResult.success, 'Notification dispatch succeeded');
  assert(dispatchResult.sentCount > 0, 'Emails were dispatched to candidates');
  console.log(`  [PASS] Dispatched emails to ${dispatchResult.sentCount} candidates in real time (skipped: ${dispatchResult.skippedCount}, failed: ${dispatchResult.failedCount})`);

  // Verify that the new candidate's ticket reflects SENT
  const updatedTicket = await poeDb.collection('hall_tickets').findOne({ appId: testAppId });
  assert.strictEqual(updatedTicket.emailStatus, 'SENT', 'Ticket emailStatus updated to SENT');
  assert(updatedTicket.emailSentAt !== null, 'Ticket emailSentAt timestamp recorded');
  console.log('  [PASS] New candidate ticket email status updated to SENT at:', updatedTicket.emailSentAt);

  // Clean up
  elCol.documents = elCol.documents.filter((d) => d.app_id !== testAppId);
  await poeDb.collection('candidate_accounts').deleteOne({ appId: testAppId });
  await poeDb.collection('hall_tickets').deleteOne({ appId: testAppId });
  await poeDb.collection('notification_logs').deleteOne({ applicationId: testAppId });

  console.log('\nALL TESTS PASSED! Hall ticket generation and real-time mail dispatch verified successfully.');
}

runTest().catch((err) => {
  console.error('Test error:', err);
  process.exit(1);
});
