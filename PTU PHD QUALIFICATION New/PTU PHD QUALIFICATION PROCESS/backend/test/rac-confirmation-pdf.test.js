const assert = require('node:assert/strict');
const { test } = require('node:test');
const { PDFDocument } = require('pdf-lib');
const { createRacConfirmationPdf } = require('../services/rac-confirmation-pdf');

test('signature approval generates the current RAC confirmation PDF template', async () => {
  const pdfBytes = await createRacConfirmationPdf({
    supervisor_department: 'IT',
    scholar_name: 'Sample Scholar',
    registration_number: 'PHD20260001',
    supervisor_name: 'Dr. V. Geetha',
    selected_parent_rac: 'Dr. M. S. Anbarasi',
    selected_other_rac: 'Dr. P. Ramesh Babu',
    broad_area: 'Data Science',
    resolved_programme: 'PhD Part-time',
    course_code_1: 'IT-DAT-01',
    course_subject_1: 'Data Science: Fundamentals and Principles',
    course_credit_1: 4,
    course_code_2: 'IT-DAT-02',
    course_subject_2: 'Data Science: Advanced Concepts',
    course_credit_2: 4,
    course_code_3: 'IT-DAT-03',
    course_subject_3: 'Data Science: Modeling and Simulation',
    course_credit_3: 3,
    course_code_4: 'IT-DAT-04',
    course_subject_4: 'Data Science: Design and Applications',
    course_credit_4: 4
  }, new Date(2026, 10, 13, 18, 30));

  assert.equal(pdfBytes.subarray(0, 4).toString(), '%PDF');
  const pdf = await PDFDocument.load(pdfBytes);
  assert.equal(pdf.getPageCount(), 1);
});

test('RAC confirmation PDF rejects course credits below the 15-credit minimum', async () => {
  await assert.rejects(
    createRacConfirmationPdf({
      course_code_1: 'IT-DAT-01',
      course_subject_1: 'Data Science: Fundamentals and Principles',
      course_credit_1: 4,
      course_code_2: 'IT-DAT-02',
      course_subject_2: 'Data Science: Advanced Concepts',
      course_credit_2: 4,
      course_code_3: 'IT-DAT-03',
      course_subject_3: 'Data Science: Modeling and Simulation',
      course_credit_3: 3,
      course_code_4: 'IT-DAT-04',
      course_subject_4: 'Data Science: Design and Applications',
      course_credit_4: 3
    }),
    /must total between 15 and 17/
  );
});
