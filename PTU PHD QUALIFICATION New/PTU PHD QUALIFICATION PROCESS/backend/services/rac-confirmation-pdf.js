const fs = require('fs');
const path = require('path');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');

const POINTS_PER_MM = 72 / 25.4;
const mm = value => value * POINTS_PER_MM;
const BLACK = rgb(0, 0, 0);

function wrapText(text, font, fontSize, maxWidth) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && font.widthOfTextAtSize(candidate, fontSize) > mm(maxWidth)) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawText(page, text, x, y, font, fontSize, options = {}) {
  const width = page.getWidth();
  const maxWidth = options.maxWidth ? mm(options.maxWidth) : width - mm(x);
  const textWidth = font.widthOfTextAtSize(String(text || ''), fontSize);
  const alignedX = options.align === 'center'
    ? mm(x) + Math.max(0, (maxWidth - textWidth) / 2)
    : mm(x);
  page.drawText(String(text || ''), {
    x: alignedX,
    y: page.getHeight() - mm(y),
    font,
    size: fontSize,
    color: options.color || BLACK,
    maxWidth
  });
}

function drawLine(page, x1, y1, x2, y2, thickness = 0.6) {
  page.drawLine({
    start: { x: mm(x1), y: page.getHeight() - mm(y1) },
    end: { x: mm(x2), y: page.getHeight() - mm(y2) },
    thickness,
    color: BLACK
  });
}

function drawRect(page, x, y, width, height) {
  const pageHeight = page.getHeight();
  page.drawRectangle({
    x: mm(x),
    y: pageHeight - mm(y + height),
    width: mm(width),
    height: mm(height),
    borderWidth: 0.6,
    borderColor: BLACK
  });
}

function drawParagraph(page, text, x, width, y, font, fontSize, lineHeight, options = {}) {
  const lines = wrapText(text, font, fontSize, width);
  lines.forEach(line => {
    drawText(page, line, x, y, font, fontSize, { maxWidth: width });
    if (options.underline) {
      const lineWidth = font.widthOfTextAtSize(line, fontSize) / POINTS_PER_MM;
      drawLine(page, x, y + 0.7, x + lineWidth, y + 0.7, 0.5);
    }
    y += lineHeight;
  });
  return y + (options.after || 0);
}

function valueOrNotRecorded(value) {
  return String(value || '').trim() || 'Not recorded';
}

async function createRacConfirmationPdf(record, now = new Date()) {
  const pdf = await PDFDocument.create();
  const bold = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const regular = await pdf.embedFont(StandardFonts.TimesRoman);
  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;
  let page = pdf.addPage([mm(pageWidth), mm(pageHeight)]);
  const logoPath = path.join(__dirname, '..', '..', 'frontend', 'images', 'PTU_logo.jpeg');
  const logo = await pdf.embedJpg(await fs.promises.readFile(logoPath));
  page.drawImage(logo, {
    x: mm(margin),
    y: page.getHeight() - mm(10 + 28),
    width: mm(25),
    height: mm(28)
  });

  const department = valueOrNotRecorded(record.supervisor_department);
  const scholarName = valueOrNotRecorded(record.scholar_name);
  const registrationNumber = valueOrNotRecorded(record.registration_number);
  const supervisorName = valueOrNotRecorded(record.supervisor_name);
  const researchArea = valueOrNotRecorded(record.broad_area);
  const programme = valueOrNotRecorded(record.resolved_programme || record.programme)
    .replace(/^PhD/i, 'Ph.D');
  const meetingDate = `${String(now.getDate()).padStart(2, '0')}.${String(now.getMonth() + 1).padStart(2, '0')}.${now.getFullYear()}`;
  const meetingTime = now.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  });

  drawText(page, `DEPARTMENT OF ${department.toUpperCase()}`, 0, 17, bold, 11, {
    maxWidth: pageWidth,
    align: 'center'
  });
  drawText(page, 'PUDUCHERRY TECHNOLOGICAL UNIVERSITY, PUDUCHERRY - 605 014', 0, 24, bold, 10.5, {
    maxWidth: pageWidth,
    align: 'center'
  });

  let y = 39;
  y = drawParagraph(
    page,
    `Minutes of the First Research Advisory Committee meeting in respect of ${scholarName} (Reg. No. ${registrationNumber}), ${programme} Research scholar, Department of ${department} conducted at ${meetingTime} on ${meetingDate} in the Department of ${department}, Puducherry Technological University, Puducherry - 605 014.`,
    margin,
    contentWidth,
    y,
    bold,
    10,
    4.8,
    { underline: true, after: 7 }
  );
  y = drawParagraph(
    page,
    'The following members were present in the meeting:',
    margin + 10,
    contentWidth - 10,
    y,
    bold,
    10,
    4.8,
    { after: 2 }
  );

  const members = [
    [record.selected_parent_rac, 'Internal RAC Member'],
    [record.selected_other_rac, 'External RAC Member'],
    [record.supervisor_name, '']
  ].filter(([name]) => String(name || '').trim());
  members.forEach(([name, role], index) => {
    y = drawParagraph(
      page,
      `${index + 1}. ${String(name).trim()}${role ? ` (${role})` : ''}`,
      margin + 18,
      contentWidth - 18,
      y,
      bold,
      10,
      4.6
    );
  });
  y += 3;
  y = drawParagraph(
    page,
    `The scholar made a presentation on the research work completed till date. The major area of the research work is ${researchArea}. The candidate answered satisfactorily the queries and the clarifications posed by the Research Advisory Committee (RAC) members.`,
    margin + 10,
    contentWidth - 10,
    y,
    bold,
    10,
    4.8,
    { after: 1.5 }
  );
  y = drawParagraph(
    page,
    'The candidate also submitted a report on the Literature survey and research proposal of the research work. After examining the report and based on the presentation, the committee members declared that the research progress of the candidate is Satisfactory/not Satisfactory.',
    margin + 10,
    contentWidth - 10,
    y,
    bold,
    10,
    4.8,
    { after: 1.5 }
  );
  y = drawParagraph(
    page,
    'Since the progress is satisfactory, the RAC recommends the following courses for the course work. The committee further recommends the candidate to proceed with the research work pertaining to the Ph.D. programme.',
    margin + 10,
    contentWidth - 10,
    y,
    bold,
    10,
    4.8,
    { after: 2 }
  );

  const columns = [34, contentWidth - 64, 30];
  const columnX = [margin, margin + columns[0], margin + columns[0] + columns[1]];
  const tableHeaderHeight = 8.5;
  drawRect(page, margin, y, contentWidth, tableHeaderHeight);
  drawLine(page, columnX[1], y, columnX[1], y + tableHeaderHeight);
  drawLine(page, columnX[2], y, columnX[2], y + tableHeaderHeight);
  drawText(page, 'Course Code', columnX[0], y + 5.7, bold, 10, { maxWidth: columns[0], align: 'center' });
  drawText(page, 'Course Type', columnX[1], y + 5.7, bold, 10, { maxWidth: columns[1], align: 'center' });
  drawText(page, 'Credits', columnX[2], y + 5.7, bold, 10, { maxWidth: columns[2], align: 'center' });
  y += tableHeaderHeight;

  let totalCredits = 0;
  [1, 2, 3, 4].forEach(index => {
    if (index === 3) {
      const title = 'Two advanced level courses offered for PG courses in the broader area of research';
      const titleLines = wrapText(title, bold, 10, contentWidth - 8);
      const sectionHeight = Math.max(8.5, titleLines.length * 4.5 + 3);
      drawRect(page, margin, y, contentWidth, sectionHeight);
      titleLines.forEach((line, lineIndex) => {
        drawText(page, line, margin + 4, y + 5.2 + lineIndex * 4.5, bold, 10, {
          maxWidth: contentWidth - 8,
          align: 'center'
        });
      });
      y += sectionHeight;
    }

    const code = String(record[`course_code_${index}`] || '').trim();
    const subject = String(record[`course_subject_${index}`] || '').trim();
    const creditValue = Number(record[`course_credit_${index}`]);
    const hasCredits = Number.isFinite(creditValue) && creditValue > 0;
    if (!hasCredits || ![3, 4, 5].includes(creditValue)) {
      throw new Error(`Coursework ${index} must have 3, 4, or 5 credits.`);
    }
    if (hasCredits) totalCredits += creditValue;
    const subjectLines = wrapText(subject || 'Not recorded', bold, 10, columns[1] - 4);
    const rowHeight = Math.max(10, subjectLines.length * 4.5 + 4);
    drawRect(page, margin, y, contentWidth, rowHeight);
    drawLine(page, columnX[1], y, columnX[1], y + rowHeight);
    drawLine(page, columnX[2], y, columnX[2], y + rowHeight);
    drawText(page, code || 'Not recorded', columnX[0] + 1, y + rowHeight / 2 + 1, bold, 9.5, {
      maxWidth: columns[0] - 2,
      align: 'center'
    });
    subjectLines.forEach((line, lineIndex) => {
      drawText(page, line, columnX[1] + 3, y + 5 + lineIndex * 4.5, bold, 10, {
        maxWidth: columns[1] - 4
      });
    });
    drawText(
      page,
      hasCredits ? (Number.isInteger(creditValue) ? String(creditValue).padStart(2, '0') : String(creditValue)) : '',
      columnX[2] + 1,
      y + rowHeight / 2 + 1,
      bold,
      10,
      { maxWidth: columns[2] - 2, align: 'center' }
    );
    y += rowHeight;
  });

  if (totalCredits < 15 || totalCredits > 17) {
    throw new Error('The four coursework credits must total between 15 and 17.');
  }

  drawRect(page, margin, y, contentWidth, 9);
  drawLine(page, columnX[2], y, columnX[2], y + 9);
  drawText(page, 'Total', columnX[2] - 3, y + 6, bold, 10, { maxWidth: columns[1] });
  drawText(page, 'Total', columnX[1], y + 6, bold, 10, {
    maxWidth: columns[2],
    align: 'center'
  });
  drawText(page, String(totalCredits), columnX[2] + 1, y + 6, bold, 10, {
    maxWidth: columns[2] - 2,
    align: 'center'
  });

  const signatureY = pageHeight - 48;
  if (y + 32 > signatureY) page = pdf.addPage([mm(pageWidth), mm(pageHeight)]);
  const signatures = [
    [record.selected_parent_rac, 'Internal RAC Member'],
    [record.selected_other_rac, 'External RAC Member'],
    [record.supervisor_name, '']
  ];
  const signatureWidth = (contentWidth - 20) / signatures.length;
  signatures.forEach(([name, role], index) => {
    const x = margin + index * (signatureWidth + 10);
    const slotCenter = x + signatureWidth / 2;
    const nameLines = wrapText(String(name || '').toUpperCase(), bold, 9.5, signatureWidth - 2);
    nameLines.forEach((line, lineIndex) => {
      const lineWidth = bold.widthOfTextAtSize(line, 9.5) / POINTS_PER_MM;
      drawText(page, line, slotCenter - lineWidth / 2, signatureY + lineIndex * 4.5, bold, 9.5, {
        maxWidth: signatureWidth - 2
      });
    });
    if (role) {
      const roleLines = wrapText(role, regular, 9.5, signatureWidth - 2);
      roleLines.forEach((line, lineIndex) => {
        const lineWidth = regular.widthOfTextAtSize(line, 9.5) / POINTS_PER_MM;
        drawText(page, line, slotCenter - lineWidth / 2, signatureY + nameLines.length * 4.5 + 4 + lineIndex * 4.5, regular, 9.5, {
          maxWidth: signatureWidth - 2
        });
      });
    }
  });

  return Buffer.from(await pdf.save());
}

module.exports = { createRacConfirmationPdf };
