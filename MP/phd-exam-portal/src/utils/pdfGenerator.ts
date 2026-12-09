import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { ResultProcessingRecord, TimetableEntry } from '../types';

/**
 * 1. Generates an official, publication-ready Examination Timetable PDF.
 * Uses current timetable state data, multi-page support, repeated table headers, and page numbers.
 */
export function generateTimetablePDF(
  timetable: TimetableEntry[],
  examinationName: string = 'Ph.D. Entrance Examination',
  academicYear: string = '2026–27',
  examDuration: string = '3 Hours'
): boolean {
  try {
    if (!timetable || timetable.length === 0) {
      return false;
    }

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const totalPagesExp = '{total_pages_count_string}';

    // Sort timetable entries chronologically by date and slot
    const sortedEntries = [...timetable].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.slotLabel.localeCompare(b.slotLabel);
    });

    const tableColumn = [
      'S.No',
      'Department / Programme',
      'Date',
      'Day',
      'Slot',
      'Time',
      'Duration',
    ];

    const tableRows = sortedEntries.map((entry, index) => [
      String(index + 1).padStart(2, '0'),
      `${entry.departmentName} (${entry.departmentShortName})`,
      entry.displayDate,
      entry.dayName,
      entry.slotLabel,
      entry.timeLabel,
      examDuration,
    ]);

    autoTable(doc, {
      head: [tableColumn],
      body: tableRows,
      startY: 54,
      theme: 'grid',
      headStyles: {
        fillColor: [15, 23, 42], // Navy blue #0F172A
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8.5,
        halign: 'center',
      },
      bodyStyles: {
        fontSize: 8.5,
        textColor: [30, 41, 59],
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 14 },
        1: { fontStyle: 'bold', cellWidth: 54 },
        2: { halign: 'center', cellWidth: 30 },
        3: { halign: 'center', cellWidth: 20 },
        4: { halign: 'center', cellWidth: 18 },
        5: { halign: 'center', fontStyle: 'bold', cellWidth: 28 },
        6: { halign: 'center', cellWidth: 18 },
      },
      didDrawPage: (_data) => {
        // Header Banner (repeats on each page)
        doc.setFillColor(15, 23, 42); // Navy
        doc.rect(0, 0, 210, 16, 'F');

        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.text('UNIVERSITY PH.D. EXAMINATION BOARD', 105, 10.5, { align: 'center' });

        // Title & Header Information
        doc.setTextColor(15, 23, 42);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(13);
        doc.text('EXAMINATION TIMETABLE', 105, 25, { align: 'center' });

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(30, 41, 59);
        doc.text(examinationName || 'Ph.D. Entrance Examination', 105, 31, { align: 'center' });

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(71, 85, 105);
        doc.text(`Academic Year ${academicYear || '2026–27'}`, 105, 36, { align: 'center' });

        // Divider Line
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.5);
        doc.line(14, 40, 196, 40);

        // Metadata Bar
        doc.setFontSize(8.5);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(15, 23, 42);
        doc.text(`Total Departments Scheduled: ${sortedEntries.length}`, 14, 46);
        doc.text(`Exam Duration: ${examDuration}`, 105, 46, { align: 'center' });
        doc.text(`Status: OFFICIAL SCHEDULE`, 196, 46, { align: 'right' });

        // Footer
        const str = `Page ${doc.getNumberOfPages()} of ${totalPagesExp}`;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.line(14, 282, 196, 282);
        doc.text(
          'Computer-generated official examination timetable. University Ph.D. Entrance Examination Board.',
          14,
          287
        );
        doc.text(str, 196, 287, { align: 'right' });
      },
      margin: { top: 52, bottom: 20, left: 14, right: 14 },
    });

    if (typeof doc.putTotalPages === 'function') {
      doc.putTotalPages(totalPagesExp);
    }

    doc.save(`Phd_Entrance_Exam_Timetable_${(academicYear || '2026–27').replace(/–|-/g, '_')}.pdf`);
    return true;
  } catch (err) {
    console.error('Timetable PDF generation error:', err);
    return false;
  }
}

/**
 * 2. Generates an official Department-Wise Consolidated Result PDF for Institutional Administration.
 * Grouped department-wise with optional department filtering.
 * Multi-page support, repeated headers, page numbering, and institutional branding.
 */
export function generateConsolidatedResultPDF(
  records: ResultProcessingRecord[],
  academicYear: string = '2026–27',
  selectedDept: string = 'ALL'
): boolean {
  try {
    if (!records || records.length === 0) {
      return false;
    }

    // Filter authentic records (excluding test records)
    const cleanRecords = records.filter((r) => {
      const id = String(r.candidateAppId || '').toUpperCase();
      return !id.startsWith('TEST') && !id.startsWith('PHDTEST') && !id.startsWith('DEMO');
    });

    // Strictly include ONLY candidates who cleared (score > 60), no not-cleared, no absent
    let eligibleRecords = cleanRecords.filter((r) => {
      const examScore = r.examinationScore150 ?? r.marksObtained ?? 0;
      const isAbsent = r.submissionStatus === 'Absent' || r.processingStatus === 'Absent';
      if (isAbsent) return false;
      return r.isCleared === true || examScore > 60;
    });

    // Apply department filter strictly matching exact department code (e.g. ME strictly matches ME, never EIE)
    if (selectedDept && selectedDept !== 'ALL') {
      const dUpper = selectedDept.toUpperCase().trim();
      eligibleRecords = eligibleRecords.filter(
        (r) => (r.departmentShortName || '').toUpperCase().trim() === dUpper
      );
    }

    if (eligibleRecords.length === 0) {
      return false;
    }

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const totalPagesExp = '{total_pages_count_string}';

    const publicationDate = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });

    // Group candidates by Department Name
    const departmentGroups: { [deptName: string]: ResultProcessingRecord[] } = {};
    eligibleRecords.forEach((r) => {
      const dName = r.departmentName || r.departmentShortName || 'General';
      if (!departmentGroups[dName]) {
        departmentGroups[dName] = [];
      }
      departmentGroups[dName].push(r);
    });

    const deptNames = Object.keys(departmentGroups);

    // Table columns definition (Standard 8 columns)
    const tableColumn = [
      'S.No',
      'Candidate ID',
      'Candidate Name',
      'Department',
      'Original (150)',
      'Converted (30)',
      'Dept. Rank',
      'Outcome',
    ];

    let currentY = 54;

    // Build tables for each department
    deptNames.forEach((deptName) => {
      const deptCandidates = departmentGroups[deptName];

      // Sort candidates descending by marks
      deptCandidates.sort((a, b) => {
        const aScore = a.examinationScore150 ?? a.marksObtained ?? (typeof a.convertedScore30 === 'number' ? a.convertedScore30 * 5 : 0);
        const bScore = b.examinationScore150 ?? b.marksObtained ?? (typeof b.convertedScore30 === 'number' ? b.convertedScore30 * 5 : 0);
        if (bScore !== aScore) return bScore - aScore;
        const aRank = typeof a.departmentRank === 'number' ? a.departmentRank : 999999;
        const bRank = typeof b.departmentRank === 'number' ? b.departmentRank : 999999;
        if (aRank !== bRank) return aRank - bRank;
        return String(a.candidateAppId || '').localeCompare(String(b.candidateAppId || ''));
      });

      const tableRows = deptCandidates.map((r, index) => {
        const examScore = r.examinationScore150 ?? r.marksObtained ?? 0;
        const isAbsent = r.submissionStatus === 'Absent' || r.processingStatus === 'Absent';
        const hasAttended = r.hasAttended !== false && !isAbsent;
        const convScore = isAbsent
          ? '0.00'
          : (typeof r.convertedScore30 === 'number'
            ? r.convertedScore30.toFixed(2)
            : Number(((examScore / 150) * 30).toFixed(2)).toFixed(2));
        const isCleared = hasAttended && (r.isCleared !== undefined ? r.isCleared : examScore > 60);
        const statusStr = isAbsent ? 'Absent' : (hasAttended ? (isCleared ? 'Cleared' : 'Not Cleared') : 'Not Attended');
        const candidateName = r.candidateName || 'Candidate';
        const rankStr = hasAttended && r.departmentRank ? `${r.departmentRank}` : '—';

        return [
          String(index + 1).padStart(2, '0'),
          r.candidateAppId,
          candidateName,
          r.departmentShortName || deptName,
          hasAttended ? `${examScore} / 150` : '—',
          hasAttended ? `${convScore} / 30` : '—',
          rankStr,
          statusStr,
        ];
      });

      // Check if we need a new page for department heading
      if (currentY > 230) {
        doc.addPage();
        currentY = 54;
      }

      // Department Header Section Box
      doc.setFillColor(241, 245, 249); // slate-100
      doc.rect(14, currentY, 182, 8, 'F');
      doc.setDrawColor(203, 213, 225);
      doc.rect(14, currentY, 182, 8, 'S');

      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text(`DEPARTMENT: ${deptName.toUpperCase()} (${deptCandidates.length} CANDIDATES)`, 18, currentY + 5.5);

      currentY += 10;

      autoTable(doc, {
        head: [tableColumn],
        body: tableRows,
        startY: currentY,
        theme: 'grid',
        headStyles: {
          fillColor: [15, 23, 42], // Navy blue #0F172A
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 8,
          halign: 'center',
        },
        bodyStyles: {
          fontSize: 8,
          textColor: [30, 41, 59],
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252],
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: 12 },
          1: { fontStyle: 'bold', cellWidth: 30, halign: 'center' },
          2: { cellWidth: 44 },
          3: { halign: 'center', cellWidth: 20 },
          4: { halign: 'center', cellWidth: 24 },
          5: { halign: 'center', fontStyle: 'bold', cellWidth: 24 },
          6: { halign: 'center', fontStyle: 'bold', cellWidth: 16 },
          7: { halign: 'center', fontStyle: 'bold', cellWidth: 20 },
        },
        didDrawPage: (_data) => {
          // Header Banner (repeats on each page)
          doc.setFillColor(15, 23, 42); // Navy
          doc.rect(0, 0, 210, 16, 'F');

          doc.setTextColor(255, 255, 255);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(10);
          doc.text('UNIVERSITY PH.D. EXAMINATION BOARD', 105, 10.5, { align: 'center' });

          // Title & Subtitle
          doc.setTextColor(15, 23, 42);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(13);
          doc.text('FINAL CONSOLIDATED EXAMINATION RESULTS', 105, 25, {
            align: 'center',
          });

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(10);
          doc.setTextColor(30, 41, 59);
          doc.text('Ph.D. Entrance Examination', 105, 31, { align: 'center' });

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(9);
          doc.setTextColor(71, 85, 105);
          doc.text(
            `Academic Year: ${academicYear}   |   Date: ${publicationDate}`,
            105,
            36,
            { align: 'center' }
          );

          // Divider Line
          doc.setDrawColor(203, 213, 225);
          doc.setLineWidth(0.5);
          doc.line(14, 40, 196, 40);

          // Metadata Bar
          doc.setFontSize(8.5);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(15, 23, 42);
          doc.text(`Total Finalized Candidates: ${eligibleRecords.length}`, 14, 46);
          doc.text(
            selectedDept === 'ALL' ? 'Scope: ALL DEPARTMENTS' : `Filter: ${selectedDept}`,
            196,
            46,
            { align: 'right' }
          );

          // Footer
          const str = `Page ${doc.getNumberOfPages()} of ${totalPagesExp}`;
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(100, 116, 139);
          doc.line(14, 282, 196, 282);
          doc.text('Computer-generated consolidated examination result. Official Ph.D. Portal Record.', 14, 287);
          doc.text(str, 196, 287, { align: 'right' });
        },
        margin: { top: 52, bottom: 20, left: 14, right: 14 },
      });

      // Update currentY for next department table
      // @ts-ignore - lastAutoTable exists on doc
      const lastTable = doc.lastAutoTable;
      if (lastTable) {
        currentY = lastTable.finalY + 8;
      } else {
        currentY += 30;
      }
    });

    // Save flag that Consolidated PDF was successfully generated
    try {
      localStorage.setItem('PHD_CONSOLIDATED_PDF_GENERATED', 'true');
    } catch (e) {
      console.error('LocalStorage write error:', e);
    }

    // Replace total page placeholder
    if (typeof doc.putTotalPages === 'function') {
      doc.putTotalPages(totalPagesExp);
    }

    // File naming
    const filterSuffix = selectedDept === 'ALL' ? 'All_Departments' : selectedDept.replace(/\s+/g, '_');
    doc.save(`Consolidated_Phd_Result_${filterSuffix}_${academicYear.replace(/–|-/g, '_')}.pdf`);
    return true;
  } catch (err) {
    console.error('Consolidated Result PDF generation error:', err);
    return false;
  }
}

/**
 * 3. Generates an official Individual Candidate Result Certificate PDF for a published student.
 * Contains ONLY candidate ID, department, examination, academic year, max marks, marks obtained, percentage, result status, publication date.
 * Excludes internal notes, answer choices, and other candidates.
 */
export function generateCandidateResultPDF(record: ResultProcessingRecord): boolean {
  try {
    if (!record) return false;

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pubDate = record.publishedAt || '17 September 2026, 11:50 AM';

    // Outer Decorative Frame
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(1);
    doc.rect(10, 10, 190, 277);

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.rect(13, 13, 184, 271);

    // Header Banner
    doc.setFillColor(15, 23, 42);
    doc.rect(13, 13, 184, 25, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('OFFICIAL PH.D. EXAMINATION RESULT CERTIFICATE', 105, 26, { align: 'center' });

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text('ACADEMIC EXAMINATION & EVALUATION BOARD', 105, 33, { align: 'center' });

    // Certificate Title
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('Ph.D. Entrance Examination', 105, 48, { align: 'center' });

    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('INDIVIDUAL CANDIDATE EXAMINATION RESULT', 105, 55, { align: 'center' });

    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(`Academic Year: ${record.academicYear || '2026–27'}`, 105, 61, { align: 'center' });

    // Divider Line
    doc.setDrawColor(203, 213, 225);
    doc.line(25, 66, 185, 66);

    // Candidate Information Box
    doc.setFillColor(248, 250, 252);
    doc.rect(25, 72, 160, 52, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.rect(25, 72, 160, 52, 'S');

    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);

    doc.setFont('helvetica', 'bold');
    doc.text('Candidate / Application ID:', 30, 82);
    doc.setFont('helvetica', 'normal');
    doc.text(record.candidateAppId, 90, 82);

    doc.setFont('helvetica', 'bold');
    doc.text('Department / Programme:', 30, 90);
    doc.setFont('helvetica', 'normal');
    doc.text(record.departmentName, 90, 90);

    doc.setFont('helvetica', 'bold');
    doc.text('Examination Name:', 30, 98);
    doc.setFont('helvetica', 'normal');
    doc.text(record.examination, 90, 98);

    doc.setFont('helvetica', 'bold');
    doc.text('Official Result Status:', 30, 106);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(16, 185, 129); // Emerald
    doc.text('PUBLISHED', 90, 106);

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.text('Publication Date:', 30, 114);
    doc.setFont('helvetica', 'normal');
    doc.text(pubDate, 90, 114);

    // Score Table
    const examScore = typeof record.examinationScore150 === 'number'
      ? record.examinationScore150
      : (typeof record.marksObtained === 'number' ? record.marksObtained : 0);
    const convertedScore = typeof record.convertedScore30 === 'number'
      ? record.convertedScore30
      : Number(((examScore / 150) * 30).toFixed(2));
    const rankStr = record.departmentRank ? `${record.departmentRank}` : '—';
    const marksStr = record.marksObtained !== null ? `${examScore} / 150` : '—';
    const convStr = record.marksObtained !== null ? `${convertedScore.toFixed(2)} / 30` : '—';
    const pctStr = record.percentage !== null ? `${record.percentage.toFixed(2)}%` : '—';

    autoTable(doc, {
      head: [['Examination Score (Out of 150)', 'Converted Assessment Score (Out of 30)', 'Dept-Wise Rank', 'Percentage', 'Status']],
      body: [[marksStr, convStr, rankStr, pctStr, 'PUBLISHED']],
      startY: 132,
      margin: { left: 20, right: 20 },
      theme: 'grid',
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8.5,
        halign: 'center',
      },
      bodyStyles: {
        fontSize: 9.5,
        fontStyle: 'bold',
        textColor: [15, 23, 42],
        halign: 'center',
      },
    });

    // Stamp / Certification Notice Box
    doc.setFillColor(236, 253, 245); // Emerald-50
    doc.rect(20, 172, 170, 30, 'F');
    doc.setDrawColor(167, 243, 208); // Emerald-200
    doc.rect(20, 172, 170, 30, 'S');

    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(6, 95, 70);
    doc.text('✓ OFFICIALLY CERTIFIED & PUBLISHED RESULT', 105, 183, { align: 'center' });

    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(4, 120, 87);
    doc.text(
      'This official result certificate is generated directly from verified examination evaluation files.',
      105,
      192,
      { align: 'center' }
    );

    // Footer / Disclaimer
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('Computer-generated examination result certificate.', 105, 268, { align: 'center' });
    doc.text('Ph.D. Online Examination & Result Publishing Portal.', 105, 273, { align: 'center' });

    // Save PDF file
    doc.save(`Result_${record.candidateAppId}.pdf`);
    return true;
  } catch (err) {
    console.error('Candidate Result PDF generation error:', err);
    return false;
  }
}

/**
 * Generates and downloads official PDF of candidates who attended the online examination.
 * Includes both Cleared and Not-Cleared examinees.
 */
export function generateCandidatesWrittenPDF(
  candidates: any[],
  academicYear: string = '2026–27',
  departmentFilter: string = 'ALL'
): boolean {
  try {
    if (!Array.isArray(candidates) || candidates.length === 0) return false;

    const doc = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
    });

    const total = candidates.length;
    const cleared = candidates.filter((c) => c.isCleared === true).length;
    const notCleared = total - cleared;

    // Outer decorative border
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.6);
    doc.rect(8, 8, 281, 194);

    // Header Title
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text('PUDUCHERRY TECHNOLOGICAL UNIVERSITY', 148, 17, { align: 'center' });

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text('Puducherry – 605 014 | Office of the Research Director', 148, 22, { align: 'center' });

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('Ph.D. ENTRANCE EXAMINATION – CANDIDATES WHO ATTENDED THE ONLINE EXAMINATION', 148, 28, { align: 'center' });

    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(`Academic Year: ${academicYear} | Department Scope: ${departmentFilter} | Status: Certified Attendance Registry`, 148, 33, { align: 'center' });

    // Summary Stats Banner
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(12, 36, 273, 9, 1.5, 1.5, 'FD');

    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(
      `Total Attended: ${total} Examinees   |   Cleared (> 60 Marks): ${cleared}   |   Not Cleared (<= 60 Marks): ${notCleared}   |   Both Cleared & Not-Cleared Included`,
      148,
      42,
      { align: 'center' }
    );

    // Table
    const tableBody = candidates.map((cand, idx) => {
      const appId = cand.app_id || cand.candidateAppId || '-';
      const deptId = cand.dept_id || '-';
      const name = cand.name || cand.candidateName || 'Candidate';
      const dept = `${cand.dept || cand.departmentName || cand.dept_code} (${cand.dept_code || cand.departmentCode || ''})`;
      const attendance = cand.attendance || 'Present';
      const score150 = typeof cand.examinationScore150 === 'number' ? cand.examinationScore150.toFixed(0) : '0';
      const score30 = typeof cand.convertedScore30 === 'number' ? cand.convertedScore30.toFixed(2) : (cand.exam_score ? Number(cand.exam_score).toFixed(2) : '0.00');
      const status = cand.isCleared ? 'CLEARED' : 'NOT CLEARED';

      return [
        String(idx + 1).padStart(2, '0'),
        appId,
        deptId,
        name,
        dept,
        attendance,
        score150,
        score30,
        status,
      ];
    });

    autoTable(doc, {
      startY: 48,
      margin: { left: 12, right: 12 },
      head: [['S.No', 'Application ID', 'Dept Reg ID', 'Candidate Name', 'Department', 'Attendance', 'Score / 150', 'Score / 30', 'Status']],
      body: tableBody,
      theme: 'grid',
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.5,
        halign: 'center',
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 12 },
        1: { halign: 'center', cellWidth: 26, fontStyle: 'bold' },
        2: { halign: 'center', cellWidth: 26 },
        3: { halign: 'left', cellWidth: 55 },
        4: { halign: 'left', cellWidth: 58 },
        5: { halign: 'center', cellWidth: 22 },
        6: { halign: 'center', cellWidth: 24, fontStyle: 'bold' },
        7: { halign: 'center', cellWidth: 24, fontStyle: 'bold' },
        8: { halign: 'center', cellWidth: 26, fontStyle: 'bold' },
      },
      styles: {
        fontSize: 7.5,
        cellPadding: 1.8,
        lineColor: [226, 232, 240],
        lineWidth: 0.1,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 8) {
          const val = String(data.cell.raw);
          if (val === 'CLEARED') {
            data.cell.styles.textColor = [4, 120, 87]; // Emerald
          } else {
            data.cell.styles.textColor = [185, 28, 28]; // Rose
          }
        }
      },
    });

    // Save PDF
    const filename = departmentFilter && departmentFilter !== 'ALL'
      ? `PTU_PhD_Entrance_Exam_${departmentFilter}_Attended_Candidates_2026.pdf`
      : 'PTU_PhD_Entrance_Exam_Attended_Candidates_2026.pdf';
    doc.save(filename);
    return true;
  } catch (err) {
    console.error('generateCandidatesWrittenPDF error:', err);
    return false;
  }
}


