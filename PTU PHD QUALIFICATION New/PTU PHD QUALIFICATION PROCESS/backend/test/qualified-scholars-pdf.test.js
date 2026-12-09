const assert = require('node:assert/strict');
const { test } = require('node:test');
const { PDFDocument } = require('pdf-lib');
const { createQualifiedScholarsPdf } = require('../services/qualified-scholars-pdf');

test('eligible-scholars PDF is readable and paginates long department lists', async () => {
  const scholars = Array.from({ length: 40 }, (_, index) => ({
    scholar_name: `Scholar ${index + 1}`,
    registration_number: `REG-${String(index + 1).padStart(4, '0')}`
  }));
  const pdfBytes = await createQualifiedScholarsPdf('IT', scholars);
  const document = await PDFDocument.load(pdfBytes);

  assert.ok(pdfBytes.length > 1000);
  assert.ok(document.getPageCount() >= 2);
});
