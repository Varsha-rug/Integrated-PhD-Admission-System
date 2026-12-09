'use strict';

/**
 * server/scripts/test-candidates-written-and-pdf.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Verification script for:
 * 1. Candidates Who Attended the Online Examination (both cleared and not-cleared).
 * 2. Downloadable PDF generation and binary download.
 * 3. Exact MongoDB collection name `candidates_wirtten`.
 * 4. Duplicate prevention and data consistency.
 */

const { getPoeRpDb } = require('../src/config/db');
const candidatesWrittenService = require('../src/services/candidatesWrittenService');

async function runTests() {
  console.log('================================================================');
  console.log('VERIFICATION: CANDIDATES_WIRTTEN COLLECTION & ATTENDANCE PDF');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`[PASS] ${message}`);
      passed++;
    } else {
      console.error(`[FAIL] ${message}`);
      failed++;
    }
  }

  const db = await getPoeRpDb();

  // 1. Verify exact collection name `candidates_wirtten`
  assert(candidatesWrittenService.COLLECTION_NAME === 'candidates_wirtten', 'Exact collection name is candidates_wirtten');

  // 2. Sync attended candidates into candidates_wirtten
  const syncResult = await candidatesWrittenService.syncCandidatesWritten(db);
  assert(Array.isArray(syncResult) && syncResult.length > 0, `Attended candidates synchronized (${syncResult.length} examinees)`);

  // 3. Verify collection exists in MongoDB
  const col = db.collection('candidates_wirtten');
  const countInDb = await col.countDocuments();
  assert(countInDb > 0, `candidates_wirtten collection exists with ${countInDb} documents`);

  // 4. Retrieve candidates from candidates_wirtten
  const retrieval = await candidatesWrittenService.getCandidatesWritten({ targetDb: db });
  assert(retrieval.success === true, 'getCandidatesWritten returns success');
  assert(retrieval.total > 0, `Total attended candidates: ${retrieval.total}`);
  assert(retrieval.clearedCount > 0, `Contains cleared candidates: ${retrieval.clearedCount}`);
  assert(retrieval.notClearedCount > 0, `Contains not-cleared candidates: ${retrieval.notClearedCount}`);

  // 5. Verify no absent candidates are included
  const hasAbsent = retrieval.candidates.some(
    (c) => String(c.resultStatus || '').toUpperCase() === 'ABSENT' || String(c.attendance || '').toUpperCase() === 'ABSENT'
  );
  assert(hasAbsent === false, 'Absent candidates are strictly excluded from candidates_wirtten');

  // 6. Verify existing fields are properly populated
  const sample = retrieval.candidates[0];
  assert(Boolean(sample.app_id), `Candidate app_id is present (${sample.app_id})`);
  assert(Boolean(sample.name), `Candidate name is present (${sample.name})`);
  assert(Boolean(sample.dept_code), `Candidate dept_code is present (${sample.dept_code})`);
  assert(sample.dept_id && !isNaN(Number(sample.dept_id)) === false, `Authoritative alphanumeric dept_id is present (${sample.dept_id})`);
  assert(sample.attendance === 'Present', `Attendance status is Present (${sample.attendance})`);
  assert(typeof sample.examinationScore150 === 'number', `Original 150 score is present (${sample.examinationScore150})`);
  assert(typeof sample.convertedScore30 === 'number', `Converted 30 score is present (${sample.convertedScore30})`);
  assert(typeof sample.isCleared === 'boolean', `isCleared flag is boolean (${sample.isCleared})`);

  // 7. Verify duplicate prevention (Idempotency)
  await candidatesWrittenService.syncCandidatesWritten(db);
  const countAfterSecondSync = await col.countDocuments();
  assert(countAfterSecondSync === countInDb, `Zero duplicate records created on repeated sync (${countAfterSecondSync} === ${countInDb})`);

  // 8. Verify PDF generation
  const pdfBuffer = await candidatesWrittenService.generateCandidatesWrittenPdfBuffer(retrieval.candidates, {
    academicYear: '2026–27',
    department: 'ALL',
  });
  assert(Buffer.isBuffer(pdfBuffer) && pdfBuffer.length > 1000, `PDF generated successfully (Binary size: ${pdfBuffer.length} bytes)`);

  // Verify PDF header starts with %PDF-
  const isPdfHeader = pdfBuffer.slice(0, 5).toString() === '%PDF-';
  assert(isPdfHeader === true, 'PDF binary contains valid %PDF- magic bytes header');

  console.log('\n================================================================');
  console.log(`TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('================================================================\n');

  process.exit(failed === 0 ? 0 : 1);
}

runTests().catch((err) => {
  console.error('Test error:', err);
  process.exit(1);
});
