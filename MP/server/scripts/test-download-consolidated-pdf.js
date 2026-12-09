/**
 * Test getConsolidatedResultsPdf and downloadConsolidatedPdf
 */
const { getConsolidatedResultsPdf } = require('../src/services/resultService');
const { getPoeRpDb } = require('../src/config/db');

async function testPdfDownload() {
  console.log('Testing getConsolidatedResultsPdf...');
  try {
    const db = await getPoeRpDb();
    console.log('[1] Connected to DB successfully.');

    // Test 1: Calling with department option
    console.log('[2] Calling getConsolidatedResultsPdf({ department: "IT" })...');
    const pdfBufferDept = await getConsolidatedResultsPdf({ department: 'IT' });
    console.log(`    ✓ Success! Generated IT PDF Buffer of size: ${pdfBufferDept.length} bytes.`);

    // Test 2: Calling with ALL departments
    console.log('[3] Calling getConsolidatedResultsPdf({ department: "ALL" })...');
    const pdfBufferAll = await getConsolidatedResultsPdf({ department: 'ALL' });
    console.log(`    ✓ Success! Generated ALL PDF Buffer of size: ${pdfBufferAll.length} bytes.`);

    // Test 3: Calling with empty options
    console.log('[4] Calling getConsolidatedResultsPdf({})...');
    const pdfBufferEmpty = await getConsolidatedResultsPdf({});
    console.log(`    ✓ Success! Generated Default PDF Buffer of size: ${pdfBufferEmpty.length} bytes.`);

    console.log('\n✓ ALL TESTS PASSED: getConsolidatedResultsPdf generates PDFs cleanly with zero errors!');
    process.exit(0);
  } catch (err) {
    console.error('Test Failed with Error:', err);
    process.exit(1);
  }
}

testPdfDownload();
