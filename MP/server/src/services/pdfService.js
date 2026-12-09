'use strict';

/**
 * services/pdfService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Real PDF generation for:
 *  1. Consolidated Examination Result Report (Administrative)
 *  2. Individual Candidate Scorecard (Candidate-facing, post-publication only)
 *
 * Implements real binary stream generation using PDFKit, with strict formatting,
 * safe text escaping, table layout, and headers/footers.
 */

const PDFDocument = require('pdfkit');

/**
 * Stream helper: collect PDF document chunks into a single Buffer
 */
function pdfDocToBuffer(doc) {
  return new Promise((resolve, reject) => {
    const buffers = [];
    doc.on('data', (chunk) => buffers.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(buffers)));
    doc.on('error', (err) => reject(err));
  });
}

/**
 * Generate Consolidated Results PDF for all processed departments
 */
async function generateConsolidatedResultPdf(reportData) {
  const doc = new PDFDocument({ margin: 30, size: 'A4', layout: 'portrait' });
  const bufferPromise = pdfDocToBuffer(doc);

  // Institution Header
  doc
    .fontSize(15)
    .font('Helvetica-Bold')
    .fillColor('#003366')
    .text('PUDUCHERRY TECHNOLOGICAL UNIVERSITY', { align: 'center' })
    .moveDown(0.2);

  doc
    .fontSize(11)
    .font('Helvetica')
    .fillColor('#333333')
    .text('Puducherry – 605 014, India', { align: 'center' })
    .moveDown(0.1);

  doc
    .fontSize(12)
    .font('Helvetica-Bold')
    .fillColor('#000000')
    .text('CONSOLIDATED FINAL EXAMINATION RESULTS — Ph.D. ADMISSIONS 2026–27', { align: 'center' })
    .moveDown(0.2);

  doc
    .fontSize(8.5)
    .font('Helvetica')
    .fillColor('#555555')
    .text(`Published On: ${new Date(reportData.publishedAt || Date.now()).toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })}   |   Total Candidates Processed: ${reportData.totalProcessed || 0}`, { align: 'center' })
    .moveDown(0.8);

  // Table headers (Total table width = 535, margin = 30)
  // S.No: 28 | Candidate ID: 75 | Candidate Name: 120 | Dept: 60 | Original (150): 65 | Converted (30): 65 | Rank: 50 | Status: 72
  const renderTableHeader = (headerY) => {
    doc
      .rect(30, headerY, 535, 22)
      .fill('#003366')
      .stroke();

    doc
      .fillColor('#ffffff')
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .text('S.No', 32, headerY + 6, { width: 28, align: 'center' })
      .text('Candidate ID', 62, headerY + 6, { width: 73, align: 'center' })
      .text('Candidate Name', 138, headerY + 6, { width: 118 })
      .text('Department', 258, headerY + 6, { width: 58, align: 'center' })
      .text('Original\n(150 Marks)', 318, headerY + 3, { width: 63, align: 'center' })
      .text('Converted\n(30 Marks)', 383, headerY + 3, { width: 63, align: 'center' })
      .text('Dept. Rank', 448, headerY + 6, { width: 48, align: 'center' })
      .text('Outcome', 498, headerY + 6, { width: 65, align: 'center' });
  };

  let tableTop = doc.y;
  renderTableHeader(tableTop);
  let y = tableTop + 24;

  // Strictly include ONLY cleared candidates (score > 60), no not-cleared, no absent candidates
  const allResults = (reportData.results || []).filter((r) => {
    const isAbsent = r.resultStatus === 'ABSENT' || r.submissionStatus === 'Absent';
    if (isAbsent) return false;
    const score = typeof r.examinationScore150 === 'number'
      ? r.examinationScore150
      : (typeof r.totalScore === 'number' ? r.totalScore : 0);
    return r.isCleared === true || score > 60;
  });

  // If department filter specified, strictly match that department code only
  const results = (reportData.departmentFilter && reportData.departmentFilter !== 'ALL')
    ? allResults.filter((r) => (r.departmentShortName || '').toUpperCase().trim() === String(reportData.departmentFilter).toUpperCase().trim())
    : allResults;

  // Group candidates department-wise
  const deptGroups = new Map();
  for (const item of results) {
    const dName = item.departmentName || item.departmentShortName || 'General';
    if (!deptGroups.has(dName)) {
      deptGroups.set(dName, []);
    }
    deptGroups.get(dName).push(item);
  }

  let sNo = 1;

  for (const [deptName, deptCandidates] of deptGroups.entries()) {
    // Check space for department header
    if (y > 720) {
      doc.addPage();
      y = 40;
      renderTableHeader(y);
      y += 24;
    }

    // Department group header bar
    doc.rect(30, y, 535, 16).fill('#f1f5f9').stroke('#cbd5e1');
    doc
      .fillColor('#0f172a')
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text(`DEPARTMENT: ${deptName.toUpperCase()} (${deptCandidates.length} CANDIDATES)`, 36, y + 4.5);
    y += 18;

    // Sort candidates descending by marks
    deptCandidates.sort((a, b) => {
      const aScore = typeof a.examinationScore150 === 'number'
        ? a.examinationScore150
        : (typeof a.totalScore === 'number' ? a.totalScore : (typeof a.convertedScore30 === 'number' ? a.convertedScore30 * 5 : 0));
      const bScore = typeof b.examinationScore150 === 'number'
        ? b.examinationScore150
        : (typeof b.totalScore === 'number' ? b.totalScore : (typeof b.convertedScore30 === 'number' ? b.convertedScore30 * 5 : 0));
      if (bScore !== aScore) return bScore - aScore;
      const aRank = typeof a.departmentRank === 'number' ? a.departmentRank : 999999;
      const bRank = typeof b.departmentRank === 'number' ? b.departmentRank : 999999;
      if (aRank !== bRank) return aRank - bRank;
      return String(a.candidateAppId || '').localeCompare(String(b.candidateAppId || ''));
    });

    for (const item of deptCandidates) {
      // Page break handling
      if (y > 750) {
        doc.addPage();
        y = 40;
        renderTableHeader(y);
        y += 24;
      }

      const isEven = (sNo % 2 === 0);
      if (isEven) {
        doc.rect(30, y - 2, 535, 17).fill('#f8fafc').stroke('#f1f5f9');
      }

      const isAbsent = item.resultStatus === 'ABSENT' || item.submissionStatus === 'Absent';
      const hasAttended = item.hasAttended !== false && !isAbsent;
      const examScore150 = typeof item.examinationScore150 === 'number'
        ? item.examinationScore150
        : (typeof item.totalScore === 'number' ? item.totalScore : 0);

      const convertedScore = typeof item.convertedScore30 === 'number'
        ? item.convertedScore30
        : Number(((examScore150 / 150) * 30).toFixed(2));

      const isCleared = hasAttended && (item.isCleared !== undefined ? item.isCleared : examScore150 > 60);
      const statusText = isAbsent ? 'Absent' : (hasAttended ? (isCleared ? 'Cleared' : 'Not Cleared') : 'Not Attended');
      const candidateName = item.candidateName || item.name || `Candidate ${item.candidateAppId || sNo}`;
      const rankText = hasAttended && item.departmentRank ? `${item.departmentRank}` : '—';

      doc
        .fillColor('#1e293b')
        .font('Helvetica')
        .fontSize(8)
        .text(String(sNo++), 32, y + 2, { width: 28, align: 'center' })
        .font('Helvetica-Bold')
        .text(item.candidateAppId || 'N/A', 62, y + 2, { width: 73, align: 'center' })
        .font('Helvetica')
        .text(candidateName, 138, y + 2, { width: 118, lineBreak: false })
        .text(item.departmentShortName || 'DEPT', 258, y + 2, { width: 58, align: 'center' })
        .font('Helvetica')
        .fillColor(hasAttended ? '#0f172a' : '#94a3b8')
        .text(hasAttended ? `${examScore150}` : '—', 318, y + 2, { width: 63, align: 'center' })
        .font('Helvetica-Bold')
        .fillColor(hasAttended ? '#003366' : '#94a3b8')
        .text(hasAttended ? convertedScore.toFixed(2) : '—', 383, y + 2, { width: 63, align: 'center' })
        .font('Helvetica-Bold')
        .fillColor('#0f172a')
        .text(rankText, 448, y + 2, { width: 48, align: 'center' })
        .font('Helvetica-Bold')
        .fillColor(isAbsent ? '#64748b' : (isCleared ? '#047857' : (hasAttended ? '#b91c1c' : '#64748b')))
        .text(statusText, 498, y + 2, { width: 65, align: 'center' });

      y += 17;
    }
    y += 6;
  }

  // Footer
  doc
    .fontSize(8)
    .font('Helvetica-Oblique')
    .fillColor('#64748b')
    .text('Official Result Publication Document — Ph.D. Online Exam Conduction and Result Publishing System (POE-RP)', 30, 800, { align: 'center', width: 535 });

  doc.end();
  return bufferPromise;
}

/**
 * Generate Individual Candidate Scorecard PDF
 */
async function generateCandidateScorecardPdf(candidateResult) {
  const doc = new PDFDocument({ margin: 50, size: 'A4' });
  const bufferPromise = pdfDocToBuffer(doc);

  // Border frame
  doc
    .rect(30, 30, 535, 780)
    .lineWidth(2)
    .stroke('#003366');

  // Institution Header
  doc
    .fontSize(16)
    .font('Helvetica-Bold')
    .fillColor('#003366')
    .text('PONDICHERRY TECHNOLOGICAL UNIVERSITY', { align: 'center' })
    .moveDown(0.2);

  doc
    .fontSize(11)
    .font('Helvetica')
    .fillColor('#333333')
    .text('Puducherry – 605 014, India', { align: 'center' })
    .moveDown(0.2);

  doc
    .fontSize(13)
    .font('Helvetica-Bold')
    .fillColor('#000000')
    .text('OFFICIAL SCORECARD — Ph.D. ENTRANCE EXAMINATION', { align: 'center' })
    .moveDown(0.2);

  doc
    .fontSize(10)
    .font('Helvetica')
    .text(`Academic Year: ${candidateResult.academicYear || '2026–27'}`, { align: 'center' })
    .moveDown(1);

  // Candidate Information Box
  const boxTop = doc.y;
  doc
    .rect(50, boxTop, 495, 100)
    .fill('#f9fafb')
    .stroke('#d1d5db');

  doc
    .fillColor('#000000')
    .font('Helvetica-Bold')
    .fontSize(10)
    .text('Candidate Details:', 65, boxTop + 12);

  doc
    .font('Helvetica')
    .fontSize(9)
    .text(`Application ID: `, 65, boxTop + 32, { continued: true })
    .font('Helvetica-Bold')
    .text(candidateResult.candidateAppId || 'N/A')
    .font('Helvetica')
    .text(`Department: `, 65, boxTop + 48, { continued: true })
    .font('Helvetica-Bold')
    .text(`${candidateResult.departmentName || 'N/A'} (${candidateResult.departmentShortName || ''})`)
    .font('Helvetica')
    .text(`Examination: `, 65, boxTop + 64, { continued: true })
    .font('Helvetica-Bold')
    .text('Ph.D. Entrance Examination');

  doc
    .font('Helvetica')
    .fontSize(9)
    .text(`Verification Status: `, 320, boxTop + 32, { continued: true })
    .font('Helvetica-Bold')
    .fillColor('#065f46')
    .text('VERIFIED')
    .fillColor('#000000')
    .font('Helvetica')
    .text(`Publication Date: `, 320, boxTop + 48, { continued: true })
    .font('Helvetica-Bold')
    .text(new Date(candidateResult.publishedAt || Date.now()).toLocaleDateString('en-GB'));

  // Performance Table
  doc.y = boxTop + 120;
  doc
    .font('Helvetica-Bold')
    .fontSize(11)
    .text('Examination Performance Summary:', 50, doc.y)
    .moveDown(0.5);

  const perfTop = doc.y;
  doc
    .rect(50, perfTop, 495, 25)
    .fill('#e5e7eb')
    .stroke('#9ca3af');

  doc
    .fillColor('#000000')
    .font('Helvetica-Bold')
    .fontSize(9)
    .text('Total Questions', 60, perfTop + 8, { width: 100 })
    .text('Correct', 170, perfTop + 8, { width: 80, align: 'center' })
    .text('Incorrect', 260, perfTop + 8, { width: 80, align: 'center' })
    .text('Unanswered', 350, perfTop + 8, { width: 80, align: 'center' })
    .text('Score (/150)', 440, perfTop + 8, { width: 95, align: 'right' });

  const perfRow = perfTop + 25;
  doc
    .rect(50, perfRow, 495, 30)
    .fill('#ffffff')
    .stroke('#9ca3af');

  const examScore = typeof candidateResult.examinationScore150 === 'number'
    ? candidateResult.examinationScore150
    : (typeof candidateResult.totalScore === 'number' ? candidateResult.totalScore : 0);

  const convertedScore = typeof candidateResult.convertedScore30 === 'number'
    ? candidateResult.convertedScore30
    : Number(((examScore / 150) * 30).toFixed(2));

  doc
    .fillColor('#000000')
    .font('Helvetica')
    .fontSize(10)
    .text('100 MCQs', 60, perfRow + 10, { width: 100 })
    .text(String(candidateResult.correctCount ?? '-'), 170, perfRow + 10, { width: 80, align: 'center' })
    .text(String(candidateResult.incorrectCount ?? '-'), 260, perfRow + 10, { width: 80, align: 'center' })
    .text(String(candidateResult.unansweredCount ?? '-'), 350, perfRow + 10, { width: 80, align: 'center' })
    .font('Helvetica-Bold')
    .fontSize(12)
    .fillColor('#1e40af')
    .text(`${examScore} / 150`, 440, perfRow + 9, { width: 95, align: 'right' });

  // Score Conversion & Official Assessment Box
  doc.y = perfRow + 45;
  const scoreBox = doc.y;
  doc
    .rect(50, scoreBox, 495, 75)
    .fill('#eff6ff')
    .stroke('#bfdbfe');

  doc
    .fillColor('#1e3a8a')
    .font('Helvetica-Bold')
    .fontSize(10)
    .text('Examination Score (Out of 150)', 65, scoreBox + 12)
    .font('Helvetica-Bold')
    .fontSize(16)
    .text(`${examScore} / 150`, 65, scoreBox + 26);

  doc
    .fillColor('#065f46')
    .font('Helvetica-Bold')
    .fontSize(10)
    .text('Converted Assessment Score (Out of 30)', 210, scoreBox + 12)
    .font('Helvetica-Bold')
    .fontSize(16)
    .text(`${convertedScore.toFixed(2)} / 30`, 210, scoreBox + 26);

  doc
    .fillColor('#1e293b')
    .font('Helvetica-Bold')
    .fontSize(10)
    .text('Department-Wise Rank', 410, scoreBox + 12)
    .font('Helvetica-Bold')
    .fontSize(16)
    .text(candidateResult.departmentRank ? `${candidateResult.departmentRank}` : '—', 410, scoreBox + 26);

  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor('#475569')
    .text('Conversion Formula: Converted Assessment Score = (Examination Score ÷ 150) × 30', 65, scoreBox + 56);

  // Percentage & Result Box
  doc.y = scoreBox + 88;
  const resultBox = doc.y;
  doc
    .rect(50, resultBox, 495, 45)
    .fill('#f8fafc')
    .stroke('#cbd5e1');

  doc
    .fillColor('#1e293b')
    .font('Helvetica-Bold')
    .fontSize(11)
    .text('Final Result Status:', 65, resultBox + 15)
    .font('Helvetica-Bold')
    .fontSize(13)
    .fillColor(candidateResult.resultStatus === 'QUALIFIED' ? '#065f46' : '#991b1b')
    .text(`${candidateResult.resultStatus || 'PROCESSED'}`, 185, resultBox + 15)
    .font('Helvetica-Bold')
    .fontSize(10)
    .fillColor('#1e293b')
    .text(`Percentage Score: ${(candidateResult.percentage || 0).toFixed(2)}%`, 360, resultBox + 16);

  // Authentication & Verification seal footer
  doc
    .fillColor('#6b7280')
    .fontSize(8)
    .font('Helvetica')
    .text('This is an authentic, computer-generated scorecard processed by the Ph.D. Online Exam Conduction & Result Publishing System.', 50, 750, { align: 'center', width: 495 })
    .text(`Verification Reference: ${candidateResult.verificationId || candidateResult.resultId || 'PTU-POE-RP-2026'}`, 50, 762, { align: 'center', width: 495 });

  doc.end();
  return bufferPromise;
}

/**
 * Generate Ph.D. Entrance Examination Hall Ticket PDF
 * Adapts official PTU Hall Ticket layout:
 *  - Header with PTU Emblem on left, University & Exam Title centered, Photo box on right
 *  - No "EXAMINATION WING"
 *  - Simple, white, professional layout
 *  - Two-column candidate & examination info area (no "Generated on")
 *  - Bordered examination table (no highlighted row footnote)
 *  - Clear instructions to the candidate
 *  - Compact QR code without verbose text or token
 *  - Candidate and Invigilator signature blocks (no automated Controller footer)
 */
async function generateHallTicketPdf(ticketData) {
  const fs = require('fs');
  const path = require('path');
  const QRCode = require('qrcode');
  const { resolvePortalUrl } = require('../utils/networkUtils');
  const doc = new PDFDocument({ margin: 25, size: 'A4' });
  const bufferPromise = pdfDocToBuffer(doc);

  // Generate QR code buffer if not already supplied
  let qrBuffer = ticketData.qrBuffer;
  if (!qrBuffer) {
    const rawUrl = ticketData.verificationUrl || `http://localhost:5173/verify-hall-ticket/${ticketData.verificationToken || 'PTU-DEMO'}`;
    const qrUrl = resolvePortalUrl(rawUrl);
    qrBuffer = await QRCode.toBuffer(qrUrl, {
      width: 140,
      margin: 1,
      color: { dark: '#002b66', light: '#ffffff' },
    });
  }

  // 1. Single Clean Outer Border with Header Band (Simple White & Professional)
  doc.rect(25, 25, 545, 792).lineWidth(1.2).stroke('#002b66');
  doc.rect(25, 25, 545, 6).fill('#002b66');

  // 2. University Header (Section A - matches uploaded reference)
  // Left: PTU Official Emblem
  const logoPath = path.join(__dirname, '../assets/ptu_logo.png');
  if (fs.existsSync(logoPath)) {
    doc.image(logoPath, 38, 40, { width: 70, height: 92 });
  }

  // Center: University Title & Exam Info (No "EXAMINATION WING")
  doc
    .fontSize(14)
    .font('Helvetica-Bold')
    .fillColor('#002b66')
    .text('PUDUCHERRY TECHNOLOGICAL UNIVERSITY', 115, 50, { align: 'center', width: 330 });

  doc
    .fontSize(10.5)
    .font('Helvetica-Bold')
    .fillColor('#1e293b')
    .text(`Ph.D. ENTRANCE EXAMINATION — ${ticketData.academicYear || '2026–27'}`, 115, 72, { align: 'center', width: 330 });

  // Centered Simple HALL TICKET Title (clean text, no dark box)
  doc
    .fontSize(15)
    .font('Helvetica-Bold')
    .fillColor('#002b66')
    .text('HALL TICKET', 115, 100, { align: 'center', width: 330 });

  // Right: Passport Photo Box
  const photoX = 450;
  const photoY = 38;
  const photoW = 105;
  const photoH = 120;
  doc.rect(photoX, photoY, photoW, photoH).lineWidth(0.8).stroke('#002b66');
  doc
    .fontSize(8)
    .font('Helvetica')
    .fillColor('#475569')
    .text('Paste Recent Color Photo\nhere', photoX + 5, photoY + 50, { align: 'center', width: photoW - 10, lineGap: 3 });

  // Header bottom divider
  doc.moveTo(35, 168).lineTo(560, 168).lineWidth(0.8).stroke('#cbd5e1');

  // 3. Candidate & Examination Details (Sections B & C - Simple, clean white)
  const infoBoxY = 178;
  const infoBoxHeight = 135;
  doc.rect(35, infoBoxY, 525, infoBoxHeight).lineWidth(0.8).stroke('#cbd5e1');
  doc.moveTo(297, infoBoxY).lineTo(297, infoBoxY + infoBoxHeight).lineWidth(0.8).stroke('#cbd5e1');

  // Column headers
  doc.rect(35, infoBoxY, 262, 22).fillAndStroke('#f8fafc', '#cbd5e1');
  doc.rect(297, infoBoxY, 263, 22).fillAndStroke('#f8fafc', '#cbd5e1');
  doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#002b66').text('CANDIDATE DETAILS', 45, infoBoxY + 6);
  doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#002b66').text('EXAMINATION DETAILS', 307, infoBoxY + 6);

  // Left Column: Candidate Information
  let leftY = infoBoxY + 28;
  const leftFields = [
    ['Candidate Name', ticketData.candidateName || 'N/A'],
    ['Application ID', ticketData.appId || 'N/A'],
    ['Hall Ticket Number', ticketData.hallTicketNumber || 'N/A'],
    ['Department', `${ticketData.departmentCode ? ticketData.departmentCode + ' — ' : ''}${ticketData.departmentName || 'N/A'}`],
    ['Programme', ticketData.programme || 'Ph.D.'],
    ['Email', ticketData.email || 'N/A'],
  ];

  leftFields.forEach(([label, val]) => {
    doc.fontSize(7.5).font('Helvetica').fillColor('#64748b').text(label + ':', 45, leftY, { width: 95 });
    doc.fontSize(8).font('Helvetica-Bold').fillColor('#0f172a').text(String(val), 142, leftY, { width: 150 });
    leftY += 17;
  });

  // Right Column: Examination Information (no "Generated on")
  let rightY = infoBoxY + 28;
  const rightFields = [
    ['Examination Date', ticketData.examDate || 'N/A'],
    ['Session', ticketData.session || 'N/A'],
    ['Exam Start Time', ticketData.startTime || '10:00 AM'],
    ['Exam End Time', ticketData.endTime || '01:00 PM'],
    ['Duration', ticketData.duration || '3 Hours (180 Minutes)'],
    ['Total Assigned Exams', String(ticketData.totalExamsAssigned || (ticketData.authorizedExams?.length || 1))],
  ];

  rightFields.forEach(([label, val]) => {
    doc.fontSize(7.5).font('Helvetica').fillColor('#64748b').text(label + ':', 307, rightY, { width: 115 });
    doc.fontSize(8).font('Helvetica-Bold').fillColor('#0f172a').text(String(val), 425, rightY, { width: 130 });
    rightY += 17;
  });

  // 4. Authorized Candidate Examinations Table (Section D)
  const tblHeaderY = infoBoxY + infoBoxHeight + 14;
  doc.fontSize(9).font('Helvetica-Bold').fillColor('#002b66').text('AUTHORIZED CANDIDATE EXAMINATIONS', 35, tblHeaderY);

  const tblY = tblHeaderY + 16;
  doc.rect(35, tblY, 525, 20).fillAndStroke('#f8fafc', '#94a3b8');
  doc
    .fontSize(7.5)
    .font('Helvetica-Bold')
    .fillColor('#0f172a')
    .text('Exam No.', 42, tblY + 6, { width: 45 })
    .text('Dept Code', 92, tblY + 6, { width: 55 })
    .text('Department Name', 152, tblY + 6, { width: 140 })
    .text('Exam Date', 297, tblY + 6, { width: 85 })
    .text('Session', 385, tblY + 6, { width: 60 })
    .text('Start Time', 450, tblY + 6, { width: 50 })
    .text('End Time', 505, tblY + 6, { width: 50 });

  // Populate examination rows (supports up to 3 authorized examinations)
  const exams = Array.isArray(ticketData.authorizedExams) && ticketData.authorizedExams.length > 0
    ? ticketData.authorizedExams
    : [{
        examNo: 'Exam 1',
        departmentId: ticketData.departmentId,
        departmentCode: ticketData.departmentCode,
        departmentName: ticketData.departmentName,
        examDate: ticketData.examDate,
        session: ticketData.session,
        startTime: ticketData.startTime,
        endTime: ticketData.endTime,
      }];

  let rowY = tblY + 20;
  exams.forEach((ex, idx) => {
    doc.rect(35, rowY, 525, 22).fillAndStroke('#ffffff', '#cbd5e1');

    doc
      .fontSize(7.5)
      .font('Helvetica')
      .fillColor('#1e293b')
      .text(ex.examNo || `Exam ${idx + 1}`, 42, rowY + 6, { width: 45 })
      .text(ex.departmentCode || ex.departmentId || ticketData.departmentCode || '-', 92, rowY + 6, { width: 55 })
      .text(ex.departmentName || ticketData.departmentName || '-', 152, rowY + 6, { width: 140 })
      .text(ex.examDate || ticketData.examDate || '-', 297, rowY + 6, { width: 85 })
      .text(ex.session || ticketData.session || '-', 385, rowY + 6, { width: 60 })
      .text(ex.startTime || ticketData.startTime || '-', 450, rowY + 6, { width: 50 })
      .text(ex.endTime || ticketData.endTime || '-', 505, rowY + 6, { width: 50 });

    rowY += 22;
  });

  // 5. Candidate Instructions (Section E - clean white box)
  const instY = rowY + 14;
  const instHeight = 115;
  doc.rect(35, instY, 525, instHeight).lineWidth(0.8).stroke('#cbd5e1');
  doc.rect(35, instY, 525, 20).fillAndStroke('#f8fafc', '#cbd5e1');
  doc
    .fontSize(8.5)
    .font('Helvetica-Bold')
    .fillColor('#002b66')
    .text('INSTRUCTIONS TO THE CANDIDATE', 45, instY + 6);

  const instructions = [
    '1. This hall ticket is valid only for the candidate and examination session(s) specified above.',
    '2. Candidates must log in to the examination portal using their unique Application ID as Username and their individual password.',
    '3. Examination login access will open 15 minutes before the scheduled start time. Each exam has a strict duration of 3 Hours (180 Minutes).',
    '4. Candidates authorized for multiple Ph.D. examinations retain the same login credentials for all assigned sessions and must download each separate Hall Ticket.',
    '5. Ensure an active webcam, uninterrupted high-speed internet, and power backup. Any unauthorized navigation or screen-sharing will be logged as malpractice.',
  ];

  let iy = instY + 24;
  instructions.forEach((ins) => {
    doc.fontSize(7).font('Helvetica').fillColor('#334155').text(ins, 45, iy, { width: 505 });
    iy += 17;
  });

  // 6. Bottom Verification & Signatures (Section F - Simple & Professional)
  const botY = instY + instHeight + 16;

  // Left: Clean QR Code with concise label (no verbose instructions, no token text, no generated date)
  doc.image(qrBuffer, 45, botY, { width: 65, height: 65 });
  doc
    .fontSize(7)
    .font('Helvetica-Bold')
    .fillColor('#475569')
    .text('Official QR Verification', 45, botY + 68, { width: 65, align: 'center' });

  // Center: Candidate Signature Line
  doc.moveTo(215, botY + 45).lineTo(345, botY + 45).lineWidth(0.8).stroke('#64748b');
  doc
    .fontSize(8)
    .font('Helvetica-Bold')
    .fillColor('#1e293b')
    .text('Signature of the Candidate', 215, botY + 50, { align: 'center', width: 130 });
  doc
    .fontSize(7)
    .font('Helvetica')
    .fillColor('#64748b')
    .text('(To be signed in presence of Invigilator)', 215, botY + 62, { align: 'center', width: 130 });

  // Right: Invigilator Signature Line
  doc.moveTo(415, botY + 45).lineTo(545, botY + 45).lineWidth(0.8).stroke('#64748b');
  doc
    .fontSize(8)
    .font('Helvetica-Bold')
    .fillColor('#1e293b')
    .text('Signature of the Invigilator', 415, botY + 50, { align: 'center', width: 130 });
  doc
    .fontSize(7)
    .font('Helvetica')
    .fillColor('#64748b')
    .text('(With Date & Room Seal)', 415, botY + 62, { align: 'center', width: 130 });

  doc.end();
  return bufferPromise;
}

module.exports = {
  generateConsolidatedResultPdf,
  generateCandidateScorecardPdf,
  generateHallTicketPdf,
};

