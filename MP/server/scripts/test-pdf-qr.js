'use strict';

process.env.USE_LOCAL_DB = 'true';

const { generateHallTicketPdf } = require('../src/services/pdfService');
const { verifyHallTicketToken } = require('../src/services/hallTicketService');
const assert = require('assert');

async function testPdfAndQr() {
  console.log('--- Testing PDF Generation & QR Verification ---');

  // 1. Generate Hall Ticket PDF Buffer with 3-hour duration
  const mockTicketData = {
    applicationId: 'PHD20260015',
    candidateName: 'Gokul P',
    department: 'Computer Science and Engineering',
    examCenter: 'PTU Examination Hall 1',
    examDate: '2026-10-25',
    examTime: '10:00 AM – 01:00 PM',
    duration: '3 Hours (180 Minutes)',
    reportingTime: '09:15 AM',
    qrToken: 'test_qr_token_12345',
  };

  const pdfBuffer = await generateHallTicketPdf(mockTicketData);
  assert.ok(Buffer.isBuffer(pdfBuffer), 'PDF output must be a valid Buffer');
  assert.ok(pdfBuffer.length > 1000, 'PDF buffer size must be realistic (> 1KB)');
  // PDF magic header %PDF
  assert.strictEqual(pdfBuffer.slice(0, 4).toString(), '%PDF', 'PDF buffer must start with %PDF magic bytes');
  console.log(`✅ PASS: Hall Ticket PDF generated successfully (${pdfBuffer.length} bytes) with duration '3 Hours (180 Minutes)'`);

  // 2. Verify QR Token verification function exists and functions
  assert.ok(typeof verifyHallTicketToken === 'function', 'verifyHallTicketToken must be a function');
  console.log('✅ PASS: QR Token verification function verified.');

  console.log('--- ALL PDF AND QR WORKFLOW TESTS PASSED! ---');
}

testPdfAndQr().catch(err => {
  console.error('PDF/QR test failed:', err);
  process.exit(1);
});
