const { getPoeRpDb } = require('../src/config/db');
const { getHallTicketPdfBuffer, verifyHallTicketToken } = require('../src/services/hallTicketService');

async function testQrAndTicket() {
  console.log('========================================================================');
  console.log('TEST: HALL TICKET QR CODE VERIFICATION & PDF ATTACHMENT BUFFER');
  console.log('========================================================================');

  const db = await getPoeRpDb();
  console.log('[1] Connected to DB.');

  // Find a real candidate ticket
  const ticket = await db.collection('hall_tickets').findOne({ appId: 'PHD20260011' }); // Charan Raj or first ticket
  const targetTicket = ticket || (await db.collection('hall_tickets').findOne({}));

  if (!targetTicket) {
    console.error('No hall ticket found in DB.');
    process.exit(1);
  }

  console.log(`[2] Testing with candidate: ${targetTicket.candidateName} (${targetTicket.appId})`);
  console.log(`    Hall Ticket No: ${targetTicket.hallTicketNumber}`);
  console.log(`    Verification Token: ${targetTicket.verificationToken}`);
  console.log(`    Stored Verification URL: ${targetTicket.verificationUrl}`);

  // Test 1: Generate PDF buffer
  console.log('\n[3] Generating official Hall Ticket PDF Buffer with live QR code...');
  const pdfBuffer = await getHallTicketPdfBuffer(targetTicket.hallTicketNumber, db);
  console.log(`    ✓ Success! Generated PDF Buffer of size: ${pdfBuffer.length} bytes.`);

  // Test 2: Verify token resolution via verifyHallTicketToken
  console.log('\n[4] Testing token verification via verifyHallTicketToken:');
  const verifyResToken = await verifyHallTicketToken(targetTicket.verificationToken, db);
  console.log(`    - By token: valid=${verifyResToken.valid}, candidate=${verifyResToken.candidateName}, dept=${verifyResToken.departmentName}`);
  if (!verifyResToken.valid) throw new Error('Token verification failed');

  // Test 3: Verify token resolution by Hall Ticket Number
  const verifyResHt = await verifyHallTicketToken(targetTicket.hallTicketNumber, db);
  console.log(`    - By HallTicketNo: valid=${verifyResHt.valid}, candidate=${verifyResHt.candidateName}`);
  if (!verifyResHt.valid) throw new Error('Hall ticket number verification failed');

  // Test 4: Verify token resolution by AppId
  const verifyResApp = await verifyHallTicketToken(targetTicket.appId, db);
  console.log(`    - By AppId: valid=${verifyResApp.valid}, candidate=${verifyResApp.candidateName}`);
  if (!verifyResApp.valid) throw new Error('AppId verification failed');

  console.log('\n========================================================================');
  console.log('✓ ALL TESTS PASSED: QR VERIFICATION AND PDF BUFFERS WORK PERFECTLY!');
  console.log('========================================================================');
  process.exit(0);
}

testQrAndTicket().catch((err) => {
  console.error(err);
  process.exit(1);
});
