const fs = require('fs');
const path = require('path');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const BLACK = rgb(0, 0, 0);
const DEPARTMENT_NAMES = Object.freeze({
  ENG: 'ENGINEERING',
  IT: 'INFORMATION TECHNOLOGY',
  CSE: 'COMPUTER SCIENCE AND ENGINEERING',
  ECE: 'ELECTRONICS AND COMMUNICATION ENGINEERING',
  EEE: 'ELECTRICAL AND ELECTRONICS ENGINEERING',
  EIE: 'ELECTRONICS AND INSTRUMENTATION ENGINEERING',
  CE: 'CIVIL ENGINEERING',
  CIVIL: 'CIVIL ENGINEERING',
  CHE: 'CHEMICAL ENGINEERING',
  CHEMICAL: 'CHEMICAL ENGINEERING',
  ME: 'MECHANICAL ENGINEERING',
  MECHANICAL: 'MECHANICAL ENGINEERING',
  MCT: 'MECHATRONICS',
  MECHATRONICS: 'MECHATRONICS'
});

function wrapText(text, font, size, maxWidth) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  words.forEach(word => {
    const candidate = line ? `${line} ${word}` : word;
    if (line && font.widthOfTextAtSize(candidate, size) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  });
  if (line) lines.push(line);
  return lines;
}

function drawText(page, text, x, top, font, size, options = {}) {
  const maxWidth = options.maxWidth || PAGE_WIDTH - x - 36;
  const textWidth = font.widthOfTextAtSize(String(text || ''), size);
  const alignedX = options.align === 'center'
    ? x + Math.max(0, (maxWidth - textWidth) / 2)
    : x;
  page.drawText(String(text || ''), {
    x: alignedX,
    y: PAGE_HEIGHT - top - size,
    font,
    size,
    color: options.color || BLACK,
    maxWidth
  });
}

function drawRule(page, x1, top, x2, thickness = 0.6) {
  page.drawLine({
    start: { x: x1, y: PAGE_HEIGHT - top },
    end: { x: x2, y: PAGE_HEIGHT - top },
    thickness,
    color: BLACK
  });
}

function drawTableCell(page, x, top, width, height, text, font, size, align = 'left') {
  page.drawRectangle({
    x,
    y: PAGE_HEIGHT - top - height,
    width,
    height,
    borderWidth: 0.6,
    borderColor: BLACK
  });
  const lines = wrapText(text, font, size, width - 14);
  const lineHeight = size * 1.25;
  const firstLineTop = top + Math.max(4, (height - lines.length * lineHeight) / 2);
  lines.forEach((line, index) => {
    const textWidth = font.widthOfTextAtSize(line, size);
    const textX = align === 'center'
      ? x + (width - textWidth) / 2
      : x + 7;
    drawText(page, line, textX, firstLineTop + index * lineHeight, font, size, {
      maxWidth: width - 14
    });
  });
}

async function createQualifiedScholarsPdf(department, scholars) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.TimesRoman);
  const bold = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const logoPath = path.join(__dirname, '..', '..', 'frontend', 'images', 'PTU_logo.jpeg');
  const logo = await pdf.embedJpg(await fs.promises.readFile(logoPath));
  const sortedScholars = [...scholars].sort((first, second) =>
    String(first.registration_number || '').localeCompare(String(second.registration_number || '')) ||
    String(first.scholar_name || '').localeCompare(String(second.scholar_name || ''))
  );
  const margin = 42;
  const tableWidth = PAGE_WIDTH - margin * 2;
  const columns = [128, 165, tableWidth - 293];
  const today = new Date();
  const date = `${String(today.getDate()).padStart(2, '0')}.${String(today.getMonth() + 1).padStart(2, '0')}.${today.getFullYear()}`;
  const academicYear = today.getMonth() >= 5
    ? `${today.getFullYear()}-${String(today.getFullYear() + 1).slice(-2)}`
    : `${today.getFullYear() - 1}-${String(today.getFullYear()).slice(-2)}`;
  const examinationYear = today.getMonth() >= 5 ? today.getFullYear() : today.getFullYear() - 1;
  const departmentName = DEPARTMENT_NAMES[String(department || '').trim().toUpperCase()] ||
    String(department || '').toUpperCase();
  let page;
  let tableTop;

  const drawHeader = (continuation = false) => {
    page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    page.drawImage(logo, {
      x: margin,
      y: PAGE_HEIGHT - 100,
      width: 58,
      height: 58
    });
    drawText(page, 'PUDUCHERRY TECHNOLOGICAL UNIVERSITY', margin + 62, 34, bold, 13, {
      align: 'center',
      maxWidth: tableWidth - 62
    });
    drawText(page, 'DIRECTORATE ACADEMIC RESEARCH', margin + 62, 55, bold, 12, {
      align: 'center',
      maxWidth: tableWidth - 62
    });
    drawText(page, 'PUDUCHERRY 605014', margin + 62, 75, bold, 12, {
      align: 'center',
      maxWidth: tableWidth - 62
    });
    drawRule(page, margin, 112, PAGE_WIDTH - margin, 1);
    drawText(page, `Ref. No.: PTU/QE/Confirm/${academicYear}/2`, margin, 128, font, 11);
    drawText(page, `Dt. ${date}`, PAGE_WIDTH - margin - 128, 128, font, 11, { maxWidth: 128 });
    drawText(
      page,
      continuation
        ? 'CONFIRMATION ORDER OF PH.D REGISTRATION (CONTINUED)'
        : 'CONFIRMATION ORDER OF PH.D REGISTRATION',
      margin,
      158,
      bold,
      14,
      { align: 'center', maxWidth: tableWidth }
    );
    if (!continuation) {
      drawText(
        page,
        `Based on the marks received by the Qualifying Examination Committee (QEC) from the respective departments, the following Research Scholars have successfully completed the Qualifying Examination conducted in July/August ${examinationYear}, and their Ph.D registrations are hereby confirmed.`,
        margin,
        185,
        font,
        12,
        { maxWidth: tableWidth }
      );
      drawText(page, departmentName, margin + 10, 246, bold, 13, {
        maxWidth: tableWidth
      });
      tableTop = 278;
    } else {
      drawText(page, departmentName, margin + 10, 192, bold, 13, {
        maxWidth: tableWidth
      });
      tableTop = 224;
    }

    const headers = ['Si.No', 'Registration number', 'Name of the scholar'];
    let x = margin;
    headers.forEach((header, index) => {
      drawTableCell(page, x, tableTop, columns[index], 36, header, bold, 11, 'center');
      x += columns[index];
    });
    return tableTop + 36;
  };

  let y = drawHeader();
  for (let index = 0; index < sortedScholars.length; index += 1) {
    const scholar = sortedScholars[index];
    const values = [
      String(index + 1),
      scholar.registration_number || '',
      scholar.scholar_name || ''
    ];
    const rowHeight = Math.max(
      35,
      ...values.map((value, columnIndex) =>
        wrapText(value, font, 12, columns[columnIndex] - 14).length * 16 + 12
      )
    );
    if (y + rowHeight > PAGE_HEIGHT - 55) y = drawHeader(true);
    let x = margin;
    values.forEach((value, columnIndex) => {
      drawTableCell(
        page,
        x,
        y,
        columns[columnIndex],
        rowHeight,
        value,
        columnIndex === 0 ? bold : font,
        12,
        columnIndex === 0 ? 'center' : 'left'
      );
      x += columns[columnIndex];
    });
    y += rowHeight;
  }
  if (!sortedScholars.length) {
    const message = 'No qualified scholars are recorded for this department.';
    drawTableCell(page, margin, y, tableWidth, 35, message, font, 11, 'center');
  }

  return Buffer.from(await pdf.save());
}

module.exports = { createQualifiedScholarsPdf };
