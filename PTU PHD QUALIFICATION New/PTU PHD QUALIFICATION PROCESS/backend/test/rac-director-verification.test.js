const assert = require('node:assert/strict');
const { test } = require('node:test');
const { PDFDocument } = require('pdf-lib');
const { addDirectorVerificationMark } = require('../services/rac-director-verification');

test('Research Director verification mark produces a valid signed confirmation PDF', async () => {
  const original = await PDFDocument.create();
  original.addPage([595, 842]);
  const marked = await addDirectorVerificationMark(
    await original.save(),
    { full_name: 'Research Director', username: 'research_director' },
    new Date('2026-11-14T06:00:00.000Z')
  );
  const verified = await PDFDocument.load(marked);

  assert.equal(verified.getPageCount(), 1);
  assert.ok(marked.length > 0);
});

test('invalid RAC PDF is rejected instead of producing a success-shaped result', async () => {
  await assert.rejects(
    addDirectorVerificationMark(Buffer.from('not a PDF'), {
      full_name: 'Research Director',
      username: 'research_director'
    }),
    /Failed to parse PDF/
  );
});
