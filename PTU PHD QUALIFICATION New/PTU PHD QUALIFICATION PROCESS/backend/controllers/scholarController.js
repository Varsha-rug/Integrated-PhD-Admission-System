const db = require("../config/db");
const path = require("path");
const fs = require("fs");
const examModel = require("../../models/exammodel");
const scholarProfileController = require("./scholarProfileController");
const { findFacultyIdentifiersByDepartment } = require("../data/faculty-identifiers");
const { normalizeEligibleCandidateDepartment } = require("../services/eligible-candidates");

function getRegisteredCourseworkByUsername(username, callback) {
  db.get(
    `SELECT * FROM scholar_coursework_registrations WHERE scholar_username = ?`,
    [username],
    callback
  );
}

function buildRegisteredSubjects(row) {
  if (!row) return [];
  return [
    { subjectId: row.coursework_1_subject_id, subjectName: row.coursework_1_subject },
    { subjectId: row.coursework_2_subject_id, subjectName: row.coursework_2_subject },
    { subjectId: row.coursework_3_subject_id, subjectName: row.coursework_3_subject },
    { subjectId: row.coursework_4_subject_id, subjectName: row.coursework_4_subject }
  ].filter(s => s.subjectId && s.subjectName);
}

function validateSubmissionAgainstRegistration(data, courseworkList, callback) {
  getRegisteredCourseworkByUsername(data.scholar_username, (err, registration) => {
    if (err) return callback(err);
    if (!registration) {
      return callback(null, {
        error: 'No registered courseworks found for this scholar. Complete the coursework registration first.'
      });
    }

    const registeredSubjects = buildRegisteredSubjects(registration);
    const invalidCoursework = courseworkList.find(cw => {
      const isDeptMismatch = cw.dept !== registration.department;
      const isSubjectMismatch = !registeredSubjects.some(reg => reg.subjectId === cw.subjectId && reg.subjectName === cw.subjectName);
      return isDeptMismatch || isSubjectMismatch;
    });

    if (invalidCoursework) {
      return callback(null, {
        error: `Coursework ${invalidCoursework.idx} subject ${invalidCoursework.subjectId || invalidCoursework.subjectName} is not registered for department ${registration.department}.`,
        coursework: invalidCoursework
      });
    }

    callback(null, null);
  });
}

exports.registerCourseworks = (req, res) => {
  const { scholar_username, department, broad_area, courseworks } = req.body;

  if (!scholar_username || !department || !broad_area || !Array.isArray(courseworks) || courseworks.length !== 4) {
    return res.status(400).json({ error: 'Scholar username, department, broad_area, and exactly 4 courseworks are required.' });
  }

  const seenIds = new Set();
  for (let i = 0; i < courseworks.length; i++) {
    const cw = courseworks[i];
    if (!cw.subjectId || !cw.subjectName || !cw.faculty) {
      return res.status(400).json({ error: `Coursework ${i + 1} must include subjectId, subjectName, and faculty.` });
    }
    if (seenIds.has(cw.subjectId)) {
      return res.status(400).json({ error: `Duplicate coursework subject selected: ${cw.subjectId}` });
    }
    seenIds.add(cw.subjectId);
  }

  const departmentFaculty = new Set(
    findFacultyIdentifiersByDepartment(department)
      .map(faculty => faculty.full_name.trim().toLowerCase())
  );
  const invalidFaculty = courseworks.find(cw =>
    !departmentFaculty.has(String(cw.faculty || '').trim().toLowerCase())
  );
  if (invalidFaculty) {
    return res.status(400).json({
      error: `Coursework faculty must be selected from the ${department} department faculty list.`
    });
  }

  const sql = `INSERT OR REPLACE INTO scholar_coursework_registrations
      (scholar_username, department, broad_area,
       coursework_1_subject_id, coursework_1_subject, coursework_1_faculty,
       coursework_1_credits,
       coursework_2_subject_id, coursework_2_subject, coursework_2_faculty,
       coursework_2_credits,
       coursework_3_subject_id, coursework_3_subject, coursework_3_faculty,
       coursework_3_credits,
       coursework_4_subject_id, coursework_4_subject, coursework_4_faculty,
       coursework_4_credits,
       updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`;

  db.get(
    `SELECT department FROM scholars WHERE username = ?`,
    [scholar_username],
    (profileError, profile) => {
      if (profileError) {
        return res.status(500).json({ error: 'Could not verify scholar department', details: profileError.message });
      }
      if (!profile) return res.status(404).json({ error: 'Scholar profile not found.' });
      if (normalizeEligibleCandidateDepartment(profile.department) !== normalizeEligibleCandidateDepartment(department)) {
        return res.status(403).json({ error: 'Course registration department must match the scholar profile.' });
      }

      getConfirmedRacForScholar(scholar_username, (racError, rac) => {
        if (racError) return res.status(500).json({ error: 'Could not verify supervisor-confirmed coursework', details: racError.message });
        if (!rac || !rac.confirmation_submitted_at || !rac.mom_file) {
          return res.status(409).json({ error: 'Course registration is available after supervisor confirmation and Research Director verification.' });
        }
        if (normalizeEligibleCandidateDepartment(rac.rac_department) !== normalizeEligibleCandidateDepartment(department) ||
            String(rac.broad_area || '').trim() !== String(broad_area || '').trim()) {
          return res.status(403).json({ error: 'Course registration department and research area must match the confirmed RAC assignment.' });
        }

        const assignedCourses = [1, 2, 3, 4].map(index => ({
          subjectId: rac[`course_code_${index}`],
          subjectName: rac[`course_subject_${index}`],
          credits: Number(rac[`course_credit_${index}`])
        }));
        const mismatch = courseworks.find((course, index) =>
          course.subjectId !== assignedCourses[index].subjectId ||
          course.subjectName !== assignedCourses[index].subjectName
        );
        if (mismatch) {
          return res.status(400).json({ error: 'Course codes and names must match the supervisor-confirmed RAC assignment.' });
        }
        const totalCredits = assignedCourses.reduce((total, course) => total + course.credits, 0);
        if (assignedCourses.some(course => ![3, 4, 5].includes(course.credits)) ||
            totalCredits < 15 || totalCredits > 17) {
          return res.status(409).json({ error: 'The confirmed RAC coursework must total between 15 and 17 credits. Please contact your supervisor.' });
        }

        const params = [
          scholar_username, department, broad_area,
          assignedCourses[0].subjectId, assignedCourses[0].subjectName, courseworks[0].faculty, assignedCourses[0].credits,
          assignedCourses[1].subjectId, assignedCourses[1].subjectName, courseworks[1].faculty, assignedCourses[1].credits,
          assignedCourses[2].subjectId, assignedCourses[2].subjectName, courseworks[2].faculty, assignedCourses[2].credits,
          assignedCourses[3].subjectId, assignedCourses[3].subjectName, courseworks[3].faculty, assignedCourses[3].credits
        ];
        db.run(sql, params, function (err) {
          if (err) {
            return res.status(500).json({ error: 'Failed to save coursework registration', details: err.message });
          }
          res.json({ message: 'Courseworks registered successfully', scholar_username, department, broad_area });
        });
      });
    }
  );
};

exports.getDepartmentFacultyForScholar = (req, res) => {
  const { username } = req.params;
  db.get(
    `SELECT department FROM scholars WHERE username = ?`,
    [username],
    (error, scholar) => {
      if (error) return res.status(500).json({ error: 'Could not load scholar department', details: error.message });
      if (!scholar) return res.status(404).json({ error: 'Scholar profile not found.' });
      const names = Array.from(new Set(
        findFacultyIdentifiersByDepartment(scholar.department)
          .map(faculty => faculty.full_name)
      )).sort((first, second) => first.localeCompare(second));
      res.json({ department: scholar.department, faculty: names });
    }
  );
};

exports.getRegisteredCourseworks = (req, res) => {
  const { username } = req.params;

  if (!username) {
    return res.status(400).json({ error: 'Username required' });
  }

  getRegisteredCourseworkByUsername(username, (err, registration) => {
    if (err) {
      return res.status(500).json({ error: 'Failed to fetch registered courseworks', details: err.message });
    }
    if (!registration) {
      return res.status(404).json({ error: 'No registered courseworks found for this scholar' });
    }
    res.json(registration);
  });
};

// Submit Exam Application
exports.submitExam = (req, res) => {
  const { scholar_username, title, domain } = req.body;

  const sql = `
    INSERT INTO exams 
    (scholar_username, title, domain, status, supervisor_status, committee_status, admin_status)
    VALUES (?, ?, ?, 'SUBMITTED', 'PENDING', 'PENDING', 'PENDING')
  `;

  db.run(sql, [scholar_username, title, domain], function (err) {
    if (err) return res.status(500).json({ error: "Submission failed" });

    res.json({
      message: "Exam submitted successfully",
      exam_id: this.lastID
    });
  });
};

// Scholar Status Tracking
exports.getStatus = (req, res) => {
  const { username } = req.params;

  const sql = `SELECT * FROM exams WHERE scholar_username=?`;

  db.all(sql, [username], (err, rows) => {
    if (err) return res.status(500).json({ error: "Fetch failed" });
    res.json(rows);
  });
};

/* ================================
   DOCUMENT SUBMISSION ENDPOINTS
================================ */

// Submit Documents and Coursework grades
exports.submitDocuments = (req, res) => {
  const submissionData = req.body || {};
  const data = {
    scholar_username: submissionData.scholar_username || submissionData.username,
    scholar_name: submissionData.scholar_name || submissionData.name,
    registration_no: submissionData.registration_no || submissionData.regNo,
    programme: submissionData.programme || submissionData.program,
    exam_date: submissionData.exam_date || submissionData.dateExam,
    fees_status: submissionData.fees_status || submissionData.feesStatus,
    department: submissionData.department || submissionData.dept,
    coursework_1_dept: submissionData.coursework_1_dept,
    coursework_1_subject_id: submissionData.coursework_1_subject_id,
    coursework_1_subject: submissionData.coursework_1_subject,
    coursework_1_marks: submissionData.coursework_1_marks,
    coursework_1_grade: submissionData.coursework_1_grade,
    coursework_1_year: submissionData.coursework_1_year,
    coursework_2_dept: submissionData.coursework_2_dept,
    coursework_2_subject_id: submissionData.coursework_2_subject_id,
    coursework_2_subject: submissionData.coursework_2_subject,
    coursework_2_marks: submissionData.coursework_2_marks,
    coursework_2_grade: submissionData.coursework_2_grade,
    coursework_2_year: submissionData.coursework_2_year,
    coursework_3_dept: submissionData.coursework_3_dept,
    coursework_3_subject_id: submissionData.coursework_3_subject_id,
    coursework_3_subject: submissionData.coursework_3_subject,
    coursework_3_marks: submissionData.coursework_3_marks,
    coursework_3_grade: submissionData.coursework_3_grade,
    coursework_3_year: submissionData.coursework_3_year,
    coursework_4_dept: submissionData.coursework_4_dept,
    coursework_4_subject_id: submissionData.coursework_4_subject_id,
    coursework_4_subject: submissionData.coursework_4_subject,
    coursework_4_marks: submissionData.coursework_4_marks,
    coursework_4_grade: submissionData.coursework_4_grade,
    coursework_4_year: submissionData.coursework_4_year,
    document_path: submissionData.document_path || submissionData.documentPath
  };

  const requiredFields = [
    'scholar_username', 'scholar_name', 'registration_no', 'programme', 'exam_date', 'fees_status', 'department',
    'coursework_1_dept', 'coursework_1_subject_id', 'coursework_1_subject', 'coursework_1_marks', 'coursework_1_grade', 'coursework_1_year',
    'coursework_2_dept', 'coursework_2_subject_id', 'coursework_2_subject', 'coursework_2_marks', 'coursework_2_grade', 'coursework_2_year',
    'coursework_3_dept', 'coursework_3_subject_id', 'coursework_3_subject', 'coursework_3_marks', 'coursework_3_grade', 'coursework_3_year',
    'coursework_4_dept', 'coursework_4_subject_id', 'coursework_4_subject', 'coursework_4_marks', 'coursework_4_grade', 'coursework_4_year',
    'document_path'
  ];

  const missing = requiredFields.filter(field => data[field] === undefined || data[field] === null || data[field] === '');
  if (missing.length > 0) {
    return res.status(400).json({
      error: 'Missing required submission fields',
      missing_fields: missing
    });
  }

  const courseworkList = [
    { idx: 1, dept: data.coursework_1_dept, subjectId: data.coursework_1_subject_id, subjectName: data.coursework_1_subject },
    { idx: 2, dept: data.coursework_2_dept, subjectId: data.coursework_2_subject_id, subjectName: data.coursework_2_subject },
    { idx: 3, dept: data.coursework_3_dept, subjectId: data.coursework_3_subject_id, subjectName: data.coursework_3_subject },
    { idx: 4, dept: data.coursework_4_dept, subjectId: data.coursework_4_subject_id, subjectName: data.coursework_4_subject }
  ];

  validateSubmissionAgainstRegistration(data, courseworkList, (err, validationError) => {
    if (err) {
      console.error('Validation lookup error:', err);
      return res.status(500).json({ error: 'Failed to validate registered courseworks', details: err.message });
    }

    if (validationError) {
      return res.status(400).json(validationError);
    }

    const rank = { S:1, A:2, B:3, C:4, D:5, E:6, F:7 };
    const grades = [
      data.coursework_1_grade,
      data.coursework_2_grade,
      data.coursework_3_grade,
      data.coursework_4_grade
    ];
    const hasNotEligible = grades.some(g => (rank[String(g).toUpperCase()] || 99) > 4);
    data.eligibility_status = data.fees_status === 'paid' && !hasNotEligible ? 'Eligible' : 'Not eligible';

    console.log('submitDocuments payload:', data);
    examModel.submitDocuments(data, (err) => {
      if (err) {
        console.error('submitDocuments error:', err);
        return res.status(500).json({ error: 'Document submission failed', details: err.message });
      }

      res.json({
        message: 'Documents submitted successfully for validation',
        submitted_at: new Date().toISOString(),
        eligibility_status: data.eligibility_status
      });
    });
  });
};

// Get Submission and Validation Status
exports.getSubmissionStatus = (req, res) => {
  const { username } = req.params;

  examModel.getSubmissionStatus(username, (err, submission) => {
    if (err) {
      return res.status(500).json({ error: "Failed to fetch status", details: err.message });
    }

    if (!submission) {
      return res.status(404).json({ error: "No submission found for this scholar" });
    }

    res.json(submission);
  });
};

// Get all submissions pending validation for a QEC department
exports.getSubmissionsForQEC = (req, res) => {
  const { department } = req.params;

  examModel.getAllSubmissionsForQEC(department, (err, submissions) => {
    if (err) {
      return res.status(500).json({ error: "Failed to fetch submissions", details: err.message });
    }

    res.json({
      count: submissions ? submissions.length : 0,
      submissions: submissions || []
    });
  });
};

// Get all submissions already validated for a QEC department
exports.getValidatedSubmissionsForQEC = (req, res) => {
  const { department } = req.params;

  examModel.getValidatedSubmissionsForQEC(department, (err, submissions) => {
    if (err) {
      return res.status(500).json({ error: "Failed to fetch validated submissions", details: err.message });
    }

    res.json({
      count: submissions ? submissions.length : 0,
      submissions: submissions || []
    });
  });
};

// QEC starts validation (update status to 'Validation On Process')
exports.startValidation = (req, res) => {
  const { username } = req.params;

  examModel.updateValidationStatus(username, 'Validation On Process', (err) => {
    if (err) {
      if (err.message === 'Submission not found') {
        return res.status(404).json({ error: "No submission found for this scholar" });
      }
      return res.status(500).json({ error: "Failed to update status", details: err.message });
    }

    res.json({ message: "Validation started for " + username });
  });
};

// QEC completes validation and sets eligibility
exports.completeValidation = (req, res) => {
  const { username } = req.params;
  const { eligibility, qec_validated_by, qec_notes } = req.body;

  // eligibility should be 'Eligible' or 'Not eligible'
  if (!['Eligible', 'Not eligible'].includes(eligibility)) {
    return res.status(400).json({ error: "Invalid eligibility status. Use 'Eligible' or 'Not eligible'" });
  }

  examModel.updateEligibilityStatus(username, eligibility, qec_validated_by, qec_notes, (err) => {
    if (err) {
      if (err.message === 'Submission not found') {
        return res.status(404).json({ error: "No submission found for this scholar" });
      }
      return res.status(500).json({ error: "Failed to complete validation", details: err.message });
    }

    res.json({
      message: "Validation completed for " + username,
      eligibility_status: eligibility,
      validated_by: qec_validated_by
    });
  });
};
// QEC updates coursework marks and grades
exports.updateCourseworks = (req, res) => {
  const { username } = req.params;
  const { 
    coursework_1_marks, coursework_1_grade, coursework_1_year,
    coursework_2_marks, coursework_2_grade, coursework_2_year,
    coursework_3_marks, coursework_3_grade, coursework_3_year,
    coursework_4_marks, coursework_4_grade, coursework_4_year
  } = req.body;

  if (!username) {
    return res.status(400).json({ error: "Scholar username required" });
  }

  examModel.updateCourseworks(username, {
    coursework_1_marks, coursework_1_grade, coursework_1_year,
    coursework_2_marks, coursework_2_grade, coursework_2_year,
    coursework_3_marks, coursework_3_grade, coursework_3_year,
    coursework_4_marks, coursework_4_grade, coursework_4_year
  }, (err) => {
    if (err) {
      return res.status(500).json({ error: "Failed to update courseworks", details: err.message });
    }

    res.json({
      message: "Coursework marks and grades updated successfully",
      username: username
    });
  });
};

// QEC saves consolidated scores for validated scholars
exports.saveConsolidatedScores = (req, res) => {
  const scores = req.body.scores;
  if (!Array.isArray(scores) || scores.length === 0) {
    return res.status(400).json({ error: 'Scores array required' });
  }

  const promises = scores.map((row) => {
    return new Promise((resolve, reject) => {
      const { scholar_username, chairman_marks, internal_expert_1_marks, internal_expert_2_marks, supervisor_marks } = row;
      if (!scholar_username) {
        return reject(new Error('Scholar username missing'));
      }

      examModel.updateConsolidatedScores(scholar_username, {
        chairman_marks,
        internal_expert_1_marks,
        internal_expert_2_marks,
        supervisor_marks
      }, (err) => {
        if (err) return reject(new Error(`${scholar_username}: ${err.message}`));
        resolve({ scholar_username });
      });
    });
  });

  Promise.all(promises)
    .then(() => {
      res.json({ message: 'Consolidated scores saved successfully' });
    })
    .catch((err) => {
      res.status(500).json({ error: 'Failed to save consolidated scores', details: err.message });
    });
};

function getConfirmedRacForScholar(username, callback) {
    db.get(
        `SELECT rac.id AS id, scholars.username, scholars.full_name, scholars.registration_number,
                scholars.department, rac.supervisor_department AS rac_department, rac.supervisor_username,
                rac.selected_parent_rac, rac.selected_other_rac, rac.mom_file,
        COALESCE(rac.programme, scholars.programme) AS programme,
        rac.course_code_1, rac.course_subject_1,
                rac.course_code_2, rac.course_subject_2,
                rac.course_code_3, rac.course_subject_3,
                rac.course_code_4, rac.course_subject_4, rac.broad_area,
                rac.course_credit_1, rac.course_credit_2,
                rac.course_credit_3, rac.course_credit_4,
                rac.course_semester_3, rac.course_semester_4,
                rac.confirmation_submitted_at
         FROM scholars
         JOIN rac_submissions rac
           ON LOWER(TRIM(rac.scholar_name)) = LOWER(TRIM(scholars.full_name))
          AND (rac.registration_number = scholars.registration_number OR rac.registration_number IS NULL)
         JOIN rac_signature_workflows workflow
           ON workflow.submission_id = rac.id
          AND workflow.status = 'COMPLETED'
          AND workflow.director_verified_at IS NOT NULL
         WHERE scholars.username = ? AND rac.status = 'COMPLETED'
           AND rac.selected_parent_rac IS NOT NULL AND rac.selected_other_rac IS NOT NULL
         ORDER BY CASE
                    WHEN rac.confirmation_submitted_at IS NOT NULL AND rac.mom_file IS NOT NULL THEN 0
                    ELSE 1
                  END,
                  rac.director_verified_at DESC, rac.id DESC
         LIMIT 1`,
        [username],
        callback
    );
}

exports.getInitialDocumentDetails = (req, res) => {
    const { username } = req.params;
    if (!username) return res.status(400).json({ error: 'Scholar username is required' });
    getConfirmedRacForScholar(username, (err, details) => {
        if (err) return res.status(500).json({ error: 'Could not load confirmed RAC details', details: err.message });
        if (!details) {
            return res.status(404).json({ error: 'Document upload becomes available after your supervisor submits the RAC confirmation and the Research Director verifies the signed PDF.' });
        }
        const momFilename = details.mom_file ? path.basename(details.mom_file) : null;
        if (momFilename && !fs.existsSync(path.join(__dirname, '..', 'uploads', momFilename))) {
            return res.status(404).json({ error: 'The confirmed RAC meeting PDF could not be found. Please contact your supervisor.' });
        }
        res.json({ ...details, mom_file: momFilename });
    });
};

function gradeFromCourseworkMarks(marks) {
    if (marks >= 91) return 'S';
    if (marks >= 81) return 'A';
    if (marks >= 71) return 'B';
    if (marks >= 61) return 'C';
    if (marks >= 51) return 'D';
    if (marks >= 41) return 'E';
    return 'F';
}

exports.getRacCourseworkDetails = (req, res) => {
    const { username } = req.params;
    getConfirmedRacForScholar(username, (racErr, rac) => {
        if (racErr) return res.status(500).json({ error: 'Could not load RAC coursework details', details: racErr.message });
        if (!rac) return res.status(404).json({ error: 'No Director-approved RAC coursework assignment was found for this scholar.' });
        db.get(
            `SELECT id, status, fees_status, fee_receipt_file, publication_1_file,
                    publication_2_file, supervisor_notes, scrutinizer_notes, hod_notes,
                    revision_notes, submitted_at, reviewed_at, reviewed_by,
                    scrutinizer_reviewed_at, scrutinizer_reviewed_by,
                    hod_reviewed_at, hod_reviewed_by
             FROM rac_coursework_submissions
             WHERE scholar_username = ? AND rac_submission_id = ?`,
            [username, rac.id],
            (submissionErr, submission) => {
                if (submissionErr) return res.status(500).json({ error: 'Could not load coursework submission status', details: submissionErr.message });
                if (!submission) return res.json({ rac, coursework_submission: null });
                db.all(
                    `SELECT course_index AS \`index\`, department, course_code AS code, course_name AS name,
                            credits, marks, grade, exam_year AS year, mark_file AS file
                     FROM rac_coursework_items WHERE submission_id = ? ORDER BY course_index`,
                    [submission.id],
                    (itemsErr, items) => {
                        if (itemsErr) return res.status(500).json({ error: 'Could not load submitted coursework details', details: itemsErr.message });
                        res.json({ rac, coursework_submission: { ...submission, courses: items || [] } });
                    }
                );
            }
        );
    });
};

exports.submitRacCoursework = (req, res) => {
    const { username, exam_date, fees_status } = req.body;
    const files = req.files || {};
    const uploaded = [1, 2, 3, 4].map(index => files[`mark${index}`]?.[0]);
    const optionalFiles = ['feeReceipt', 'publication1', 'publication2']
        .map(name => files[name]?.[0] || null);
    const removePendingUploads = () => {
        uploaded.filter(Boolean).forEach(file => fs.unlink(file.path, () => {}));
        optionalFiles.filter(Boolean).forEach(file => fs.unlink(file.path, () => {}));
    };
    if (!username || !exam_date) {
        removePendingUploads();
        return res.status(400).json({ error: 'Scholar username and examination date are required.' });
    }
    if (fees_status !== 'paid') {
        removePendingUploads();
        return res.status(400).json({ error: 'Select Paid for fees before submitting coursework results.' });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(exam_date) || Number(exam_date.slice(0, 4)) > new Date().getFullYear()) {
        removePendingUploads();
        return res.status(400).json({ error: 'Enter a valid examination date.' });
    }
    const allowedMimeTypes = ['application/pdf', 'image/jpeg', 'image/png'];
    if (uploaded.some(file => !file || !['application/pdf', 'image/jpeg', 'image/png'].includes(file.mimetype))) {
        removePendingUploads();
        return res.status(400).json({ error: 'Attach a PDF, JPG, or PNG file for each of the four courses.' });
    }
    if (optionalFiles.some(file => file && !allowedMimeTypes.includes(file.mimetype))) {
        removePendingUploads();
        return res.status(400).json({ error: 'Fee receipts and publications must be PDF, JPG, or PNG files.' });
    }
    const marks = [1, 2, 3, 4].map(index => Number(req.body[`coursework_${index}_marks`]));
    const years = [1, 2, 3, 4].map(index => Number(req.body[`coursework_${index}_year`]));
    if (marks.some(mark => !Number.isFinite(mark) || mark < 0 || mark > 100) ||
        years.some(year => !Number.isInteger(year) || year < 2000 || year > new Date().getFullYear())) {
        removePendingUploads();
        return res.status(400).json({ error: 'Enter marks from 0 to 100 and a valid examination year for all four courses.' });
    }

    const removeUploads = removePendingUploads;
    getConfirmedRacForScholar(username, (racErr, rac) => {
        if (racErr) {
            removeUploads();
            return res.status(500).json({ error: 'Could not load assigned RAC courses', details: racErr.message });
        }
        if (!rac || !rac.confirmation_submitted_at || !rac.mom_file) {
            removeUploads();
            return res.status(409).json({ error: 'Your supervisor must complete RAC course confirmation before coursework submission.' });
        }
        const courses = [1, 2, 3, 4].map(index => ({
            department: rac.rac_department,
            code: rac[`course_code_${index}`],
            name: rac[`course_subject_${index}`],
            credits: Number(rac[`course_credit_${index}`]),
            marks: marks[index - 1],
            grade: gradeFromCourseworkMarks(marks[index - 1]),
            year: years[index - 1],
            file: uploaded[index - 1]
        }));
        const totalCredits = courses.reduce((total, course) => total + course.credits, 0);
        if (courses.some(course => !course.code || !course.name || ![3, 4, 5].includes(course.credits)) ||
            totalCredits < 15 || totalCredits > 17) {
            removeUploads();
            return res.status(409).json({ error: 'The supervisor-confirmed coursework must have 3, 4, or 5 credits per course and total between 15 and 17 credits.' });
        }

        getRegisteredCourseworkByUsername(username, (registrationError, registration) => {
            if (registrationError) {
                removeUploads();
                return res.status(500).json({ error: 'Could not verify course registration', details: registrationError.message });
            }
            if (!registration || courses.some((course, index) =>
                registration[`coursework_${index + 1}_subject_id`] !== course.code ||
                registration[`coursework_${index + 1}_subject`] !== course.name ||
                Number(registration[`coursework_${index + 1}_credits`]) !== course.credits ||
                !registration[`coursework_${index + 1}_faculty`]
            )) {
                removeUploads();
                return res.status(409).json({ error: 'Complete course registration for all four RAC-assigned courses before submitting examination results.' });
            }

            db.get(
                `SELECT id, status FROM rac_coursework_submissions WHERE rac_submission_id = ?`,
                [rac.id],
                (existingErr, existing) => {
                if (existingErr) {
                    removeUploads();
                    return res.status(500).json({ error: 'Could not check existing coursework submission', details: existingErr.message });
                }
                if (existing && existing.status !== 'REVISION_REQUESTED') {
                    removeUploads();
                    return res.status(409).json({ error: 'This coursework submission is already in the review process or has been qualified.' });
                }

                const saveItems = submissionId => {
                    db.run(`DELETE FROM rac_coursework_items WHERE submission_id = ?`, [submissionId], deleteErr => {
                        if (deleteErr) return res.status(500).json({ error: 'Could not replace revised coursework files', details: deleteErr.message });
                        let saved = 0;
                        const saveNext = () => {
                            if (saved === courses.length) {
                                return res.status(201).json({ message: 'Four-course results submitted to your supervisor for verification.', status: 'PENDING_SUPERVISOR_REVIEW' });
                            }
                            const course = courses[saved];
                            db.run(
                                `INSERT INTO rac_coursework_items
                                 (submission_id, course_index, department, course_code, course_name, credits, marks, grade, exam_year, mark_file)
                                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                                [submissionId, saved + 1, course.department, course.code, course.name, course.credits, course.marks, course.grade, course.year, course.file.filename],
                                insertErr => {
                                    if (insertErr) return res.status(500).json({ error: 'Could not save coursework row', details: insertErr.message });
                                    saved += 1;
                                    saveNext();
                                }
                            );
                        };
                        saveNext();
                    });
                };

                if (existing) {
                    db.run(
                        `UPDATE rac_coursework_submissions
                         SET exam_date = ?, fees_status = ?, status = 'PENDING_SUPERVISOR_REVIEW',
                         fee_receipt_file = COALESCE(?, fee_receipt_file),
                         publication_1_file = COALESCE(?, publication_1_file),
                         publication_2_file = COALESCE(?, publication_2_file),
                         supervisor_notes = NULL, scrutinizer_notes = NULL, hod_notes = NULL,
                         revision_notes = NULL, submitted_at = CURRENT_TIMESTAMP,
                         reviewed_at = NULL, reviewed_by = NULL,
                         scrutinizer_reviewed_at = NULL, scrutinizer_reviewed_by = NULL,
                         hod_reviewed_at = NULL, hod_reviewed_by = NULL
                         WHERE id = ?`,
                        [exam_date, fees_status, optionalFiles[0]?.filename || null,
                        optionalFiles[1]?.filename || null, optionalFiles[2]?.filename || null, existing.id],
                        updateErr => {
                            if (updateErr) return res.status(500).json({ error: 'Could not resubmit coursework for review', details: updateErr.message });
                            saveItems(existing.id);
                        }
                    );
                    return;
                }
                db.run(
                    `INSERT INTO rac_coursework_submissions
                     (rac_submission_id, scholar_username, supervisor_username, department, exam_date,
                      fees_status, fee_receipt_file, publication_1_file, publication_2_file)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [rac.id, username, rac.supervisor_username, rac.rac_department, exam_date,
                        fees_status, optionalFiles[0]?.filename || null,
                        optionalFiles[1]?.filename || null, optionalFiles[2]?.filename || null],
                    function (insertErr) {
                        if (insertErr) return res.status(500).json({ error: 'Could not create coursework submission', details: insertErr.message });
                        saveItems(this.lastID);
                    }
                );
                }
            );
        });
    });
};

// Step 1: Submit the supervisor-confirmed RAC meeting PDF and coursework details for scrutiny.
exports.uploadInitialDocs = (req, res) => {
    const { username } = req.body;
    if (!username) return res.status(400).json({ error: 'Username is required' });

    getConfirmedRacForScholar(username, (racErr, details) => {
        if (racErr) return res.status(500).json({ error: 'Could not load confirmed RAC details', details: racErr.message });
        if (!details || !details.mom_file || !details.confirmation_submitted_at) {
            return res.status(409).json({ error: 'Document upload is available after your supervisor submits the RAC confirmation and the Research Director verifies the signed PDF.' });
        }

        const momFilename = path.basename(details.mom_file);
        const momFilePath = path.join(__dirname, '..', 'uploads', momFilename);
        if (!fs.existsSync(momFilePath)) {
            return res.status(409).json({ error: 'The confirmed RAC meeting PDF could not be found. Please contact your supervisor.' });
        }

        const courseworks = [1, 2, 3, 4].map(index => ({
            sid: details[`course_code_${index}`],
            sname: details[`course_subject_${index}`]
        }));
        if (courseworks.some(course => !course.sid || !course.sname)) {
            return res.status(409).json({ error: 'The supervisor RAC confirmation is missing one or more courses.' });
        }

        const guideUsername = scholarProfileController.assignGuideUsername(
            details.username,
            details.department,
            details.supervisor_username
        );
        const documentPath = `uploads/${momFilename}`;
        const documentName = path.basename(momFilename);

        db.run(
            `UPDATE scholars
             SET full_name = ?, registration_number = ?, department = ?, programme = ?,
                 guide_username = ?, document_status = 'Uploaded', qec_remark = NULL,
                 overall_status = 'Pending Scrutiny'
             WHERE username = ?`,
            [details.full_name, details.registration_number, details.department, details.programme, guideUsername, username],
            function (updateErr) {
                if (updateErr) return res.status(500).json({ error: 'Could not update scholar document status', details: updateErr.message });
                if (!this.changes) return res.status(404).json({ error: 'Scholar profile not found' });

                db.get(
                    `SELECT id FROM scholar_documents
                     WHERE scholar_username = ? AND document_type = 'RAC Meeting MOM' AND document_path = ?`,
                    [username, documentPath],
                    (documentErr, existingDocument) => {
                        if (documentErr) return res.status(500).json({ error: 'Could not check RAC meeting document', details: documentErr.message });

                        const saveCourseworks = () => {
                            const registrationSql = `INSERT OR REPLACE INTO scholar_coursework_registrations
                                (scholar_username, department, broad_area,
                                 coursework_1_subject_id, coursework_1_subject, coursework_1_faculty,
                                 coursework_1_credits,
                                 coursework_2_subject_id, coursework_2_subject, coursework_2_faculty,
                                 coursework_2_credits,
                                 coursework_3_subject_id, coursework_3_subject, coursework_3_faculty,
                                 coursework_3_credits,
                                 coursework_4_subject_id, coursework_4_subject, coursework_4_faculty,
                                 coursework_4_credits,
                                 updated_at)
                              VALUES (?, ?, ?, ?, ?, '', ?, ?, ?, '', ?, ?, ?, '', ?, ?, ?, '', ?, CURRENT_TIMESTAMP)`;
                            const params = [
                                username, details.rac_department, details.broad_area,
                                courseworks[0].sid, courseworks[0].sname, Number(details.course_credit_1),
                                courseworks[1].sid, courseworks[1].sname, Number(details.course_credit_2),
                                courseworks[2].sid, courseworks[2].sname, Number(details.course_credit_3),
                                courseworks[3].sid, courseworks[3].sname, Number(details.course_credit_4)
                            ];
                            db.run(registrationSql, params, registrationErr => {
                                if (registrationErr) return res.status(500).json({ error: 'Could not save confirmed coursework details', details: registrationErr.message });
                                res.json({
                                    message: 'Confirmed RAC meeting PDF and coursework details submitted successfully',
                                    document_status: 'Uploaded',
                                    overall_status: 'Pending Scrutiny'
                                });
                            });
                        };

                        const getRacCourseworkDetails = (req, res) => {
                            const { username } = req.params;
                            getConfirmedRacForScholar(username, (racErr, rac) => {
                                if (racErr) return res.status(500).json({ error: 'Could not load RAC coursework details', details: racErr.message });
                                if (!rac) return res.status(404).json({ error: 'No Director-approved RAC coursework assignment was found for this scholar.' });
                                db.get(
                                    `SELECT id, status, supervisor_notes, submitted_at, reviewed_at
                                     FROM rac_coursework_submissions
                                     WHERE scholar_username = ? AND rac_submission_id = ?`,
                                    [username, rac.id],
                                    (submissionErr, submission) => {
                                        if (submissionErr) return res.status(500).json({ error: 'Could not load coursework submission status', details: submissionErr.message });
                                        if (!submission) return res.json({ rac, coursework_submission: null });
                                        db.all(
                                            `SELECT course_index AS \`index\`, department, course_code AS code, course_name AS name,
                                                    credits, marks, grade, exam_year AS year, mark_file AS file
                                             FROM rac_coursework_items WHERE submission_id = ? ORDER BY course_index`,
                                            [submission.id],
                                            (itemsErr, items) => {
                                                if (itemsErr) return res.status(500).json({ error: 'Could not load submitted coursework details', details: itemsErr.message });
                                                res.json({ rac, coursework_submission: { ...submission, courses: items || [] } });
                                            }
                                        );
                                    }
                                );
                            });
                        };

                        const submitRacCoursework = (req, res) => {
                            const { username, exam_date } = req.body;
                            if (!username || !exam_date) return res.status(400).json({ error: 'Scholar username and examination date are required.' });
                            if (!/^\d{4}-\d{2}-\d{2}$/.test(exam_date) || Number(exam_date.slice(0, 4)) > new Date().getFullYear()) {
                                return res.status(400).json({ error: 'Enter a valid examination date.' });
                            }
                            const files = req.files || {};
                            const uploaded = [1, 2, 3, 4].map(index => files[`mark${index}`]?.[0]);
                            if (uploaded.some(file => !file || !['application/pdf', 'image/jpeg', 'image/png'].includes(file.mimetype))) {
                                uploaded.filter(Boolean).forEach(file => fs.unlink(file.path, () => {}));
                                return res.status(400).json({ error: 'Attach a PDF, JPG, or PNG file for each of the four courses.' });
                            }
                            const marks = [1, 2, 3, 4].map(index => Number(req.body[`coursework_${index}_marks`]));
                            const years = [1, 2, 3, 4].map(index => Number(req.body[`coursework_${index}_year`]));
                            if (marks.some(mark => !Number.isFinite(mark) || mark < 0 || mark > 100) ||
                                years.some(year => !Number.isInteger(year) || year < 2000 || year > new Date().getFullYear())) {
                                uploaded.forEach(file => fs.unlink(file.path, () => {}));
                                return res.status(400).json({ error: 'Enter marks from 0 to 100 and a valid examination year for all four courses.' });
                            }

                            getConfirmedRacForScholar(username, (racErr, rac) => {
                                if (racErr) {
                                    uploaded.forEach(file => fs.unlink(file.path, () => {}));
                                    return res.status(500).json({ error: 'Could not load assigned RAC courses', details: racErr.message });
                                }
                                if (!rac || !rac.confirmation_submitted_at || !rac.mom_file) {
                                    uploaded.forEach(file => fs.unlink(file.path, () => {}));
                                    return res.status(409).json({ error: 'Coursework submission is available after your supervisor submits the RAC confirmation and the Research Director verifies the signed PDF.' });
                                }
                                const courses = [1, 2, 3, 4].map(index => ({
                                    department: rac.rac_department,
                                    code: rac[`course_code_${index}`],
                                    name: rac[`course_subject_${index}`],
                                    credits: Number(rac[`course_credit_${index}`]),
                                    marks: marks[index - 1],
                                    grade: gradeFromCourseworkMarks(marks[index - 1]),
                                    year: years[index - 1],
                                    file: uploaded[index - 1]
                                }));
                                if (courses.some(course => !course.code || !course.name || !Number.isFinite(course.credits) || course.credits <= 0)) {
                                    uploaded.forEach(file => fs.unlink(file.path, () => {}));
                                    return res.status(409).json({ error: 'The supervisor must assign a positive credit value to each confirmed course before submission.' });
                                }

                                db.get(
                                    `SELECT id, status FROM rac_coursework_submissions WHERE rac_submission_id = ?`,
                                    [rac.id],
                                    (existingErr, existing) => {
                                        if (existingErr) {
                                            uploaded.forEach(file => fs.unlink(file.path, () => {}));
                                            return res.status(500).json({ error: 'Could not check existing coursework submission', details: existingErr.message });
                                        }
                                        if (existing && existing.status !== 'REVISION_REQUESTED') {
                                            uploaded.forEach(file => fs.unlink(file.path, () => {}));
                                            return res.status(409).json({ error: 'This coursework submission is already awaiting supervisor review or has been approved.' });
                                        }

                                        const saveItems = submissionId => {
                                            db.run(`DELETE FROM rac_coursework_items WHERE submission_id = ?`, [submissionId], deleteErr => {
                                                if (deleteErr) return res.status(500).json({ error: 'Could not replace revised coursework files', details: deleteErr.message });
                                                let saved = 0;
                                                const saveNext = () => {
                                                    if (saved === courses.length) {
                                                        return res.status(201).json({ message: 'Four-course results submitted to your supervisor for verification.', status: 'PENDING_SUPERVISOR_REVIEW' });
                                                    }
                                                    const index = saved;
                                                    const course = courses[index];
                                                    db.run(
                                                        `INSERT INTO rac_coursework_items
                                                         (submission_id, course_index, department, course_code, course_name, credits, marks, grade, exam_year, mark_file)
                                                         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                                                        [submissionId, index + 1, course.department, course.code, course.name, course.credits, course.marks, course.grade, course.year, course.file.filename],
                                                        insertErr => {
                                                            if (insertErr) return res.status(500).json({ error: 'Could not save coursework row', details: insertErr.message });
                                                            saved += 1;
                                                            saveNext();
                                                        }
                                                    );
                                                };
                                                saveNext();
                                            });
                                        };

                                        if (existing) {
                                            db.run(
                                                `UPDATE rac_coursework_submissions
                                                 SET exam_date = ?, status = 'PENDING_SUPERVISOR_REVIEW', supervisor_notes = NULL,
                                                     submitted_at = CURRENT_TIMESTAMP, reviewed_at = NULL, reviewed_by = NULL
                                                 WHERE id = ?`,
                                                [exam_date, existing.id],
                                                updateErr => {
                                                    if (updateErr) return res.status(500).json({ error: 'Could not resubmit coursework for review', details: updateErr.message });
                                                    saveItems(existing.id);
                                                }
                                            );
                                            return;
                                        }
                                        db.run(
                                            `INSERT INTO rac_coursework_submissions
                                             (rac_submission_id, scholar_username, supervisor_username, department, exam_date)
                                             VALUES (?, ?, ?, ?, ?)`,
                                            [rac.id, username, rac.supervisor_username, rac.rac_department, exam_date],
                                            function (insertErr) {
                                                if (insertErr) return res.status(500).json({ error: 'Could not create coursework submission', details: insertErr.message });
                                                saveItems(this.lastID);
                                            }
                                        );
                                    }
                                );
                            });
                        };

                        function gradeFromCourseworkMarks(marks) {
                            if (marks >= 91) return 'S';
                            if (marks >= 81) return 'A';
                            if (marks >= 71) return 'B';
                            if (marks >= 61) return 'C';
                            if (marks >= 51) return 'D';
                            if (marks >= 41) return 'E';
                            return 'F';
                        }

                        if (existingDocument) return saveCourseworks();
                        fs.stat(momFilePath, (statErr, stats) => {
                            if (statErr) return res.status(500).json({ error: 'Could not read RAC meeting PDF details', details: statErr.message });
                            db.run(
                                `INSERT INTO scholar_documents
                                 (scholar_username, guide_username, document_name, document_path, document_type, file_size)
                                 VALUES (?, ?, ?, ?, 'RAC Meeting MOM', ?)`,
                                [username, guideUsername, documentName, documentPath, `${(stats.size / 1024).toFixed(2)} KB`],
                                insertErr => {
                                    if (insertErr) return res.status(500).json({ error: 'Could not attach RAC meeting PDF to scholar documents', details: insertErr.message });
                                    saveCourseworks();
                                }
                            );
                        });
                    }
                );
            }
        );
    });
};

// Step 2: QEC Scrutiny
exports.verifyDocs = (req, res) => {
    const { username, status, remark } = req.body;
    if (!username || !status) return res.status(400).json({ error: "Username and status required" });

    const sql = `UPDATE scholars SET 
        document_status = ?,
        qec_remark = ?,
        overall_status = ?
        WHERE username = ?`;

    const overallStatus = status === 'Verified' ? 'Eligible for Interview' : 'Rejected - Re-upload needed';

    db.run(sql, [status, remark, overallStatus, username], function(err) {
        if (err) return res.status(500).json({ error: "Failed to update scrutiny status" });
        res.json({ message: "Scrutiny status updated", document_status: status });
    });
};

// Step 3: Selection Interview (Marks Entry)
exports.submitInterviewMarks = (req, res) => {
    const { username, m1, m2, m3, m4 } = req.body;
    if (!username) return res.status(400).json({ error: "Username required" });

    const scores = [m1, m2, m3, m4].map((value) => parseFloat(value));
    if (scores.some((score) => Number.isNaN(score))) return res.status(400).json({ error: "All committee member marks must be valid numbers" });
    if (scores.some((score) => score < 0 || score > 100)) return res.status(400).json({ error: "Marks must be between 0 and 100" });

    const avg = (scores.reduce((sum, score) => sum + score, 0)) / scores.length;
    const isQualifiedForDC = avg >= 75;
    const overallStatus = isQualifiedForDC ? 'Selection Done' : 'Rejected for DC Meeting';
    const sql = `UPDATE scholars SET 
        interview_marks_m1 = ?,
        interview_marks_m2 = ?,
        interview_marks_m3 = ?,
        interview_marks_m4 = ?,
        average_marks = ?,
        interview_status = 'Completed',
        overall_status = ?
        WHERE username = ? AND document_status = 'Verified'`;

    db.run(sql, [...scores, avg, overallStatus, username], function(err) {
        if (err) return res.status(500).json({ error: "Failed to submit marks" });
        if (this.changes === 0) return res.status(404).json({ error: "Scholar not found or documents not verified" });

        const message = isQualifiedForDC ? "Interview marks submitted" : "Interview marks submitted - scholar rejected for DC meeting";
        res.json({ message, average_marks: avg, overall_status: overallStatus });
    });
};

// Step 5: DC Meeting Scheduling
exports.scheduleDC = (req, res) => {
    const { username, date, time, venue } = req.body;
    if (!username) return res.status(400).json({ error: "Username required" });
    if (!date) return res.status(400).json({ error: "Date is required" });
    if (!time) return res.status(400).json({ error: "Time is required" });
    if (!venue) return res.status(400).json({ error: "Venue is required" });

    const selectedDate = new Date(date);
    const today = new Date();
    today.setHours(0,0,0,0);
    selectedDate.setHours(0,0,0,0);

    if (selectedDate < today) {
        return res.status(400).json({ error: "DC meeting date cannot be in the past" });
    }

    const sql = `UPDATE scholars SET 
        dc_status = 'Scheduled',
        dc_date = ?,
        dc_time = ?,
        dc_venue = ?,
        overall_status = 'DC Scheduled'
        WHERE username = ?`;

    db.run(sql, [date, time, venue, username], function(err) {
        if (err) return res.status(500).json({ error: "Failed to schedule DC" });
        res.json({ message: "DC Meeting Scheduled", dc_status: "Scheduled" });
    });
};

// Step 8 & 9: Coursework Finalization
exports.finalizeCoursework = (req, res) => {
    const { username, course1, course2, course3, course4 } = req.body;
    if (!username || !course1 || !course2 || !course3 || !course4) 
        return res.status(400).json({ error: "Username and 4 courses required" });

    const sql = `UPDATE scholars SET 
        course_1 = ?, course_2 = ?, course_3 = ?, course_4 = ?,
        coursework_status = 'Approved',
        overall_status = 'Approved'
        WHERE username = ?`;

    db.run(sql, [course1, course2, course3, course4, username], function(err) {
        if (err) return res.status(500).json({ error: "Failed to finalize coursework" });
        res.json({ message: "Coursework finalized and approved", coursework_status: "Approved" });
    });
};

exports.getSuggestedCourseworks = (req, res) => {
    db.all(
        `SELECT * FROM scholars WHERE coursework_status = 'Suggested' ORDER BY full_name ASC`,
        [],
        (err, rows) => {
            if (err) {
                return res.status(500).json({ error: "Database error", details: err.message });
            }
            res.json({ scholars: rows || [] });
        }
    );
};

exports.courseworkDecision = (req, res) => {
    const { username, action, course1, course2, course3, course4 } = req.body;
    if (!username || !action) return res.status(400).json({ error: "Username and action required" });

    let sql, params;
    if (action === 'APPROVE') {
        sql = `UPDATE scholars SET coursework_status = 'Approved', overall_status = 'Approved' WHERE username = ?`;
        params = [username];
    } else if (action === 'REQUEST_CHANGES') {
        if (!course1 || !course2 || !course3 || !course4) {
            return res.status(400).json({ error: "All 4 revised courses are required when requesting changes" });
        }
        sql = `UPDATE scholars SET course_1 = ?, course_2 = ?, course_3 = ?, course_4 = ?, coursework_status = 'Revision Requested', overall_status = 'Revision Requested' WHERE username = ?`;
        params = [course1, course2, course3, course4, username];
    } else {
        return res.status(400).json({ error: "Invalid action" });
    }

    db.run(sql, params, function(err) {
        if (err) return res.status(500).json({ error: "Failed to record committee decision" });
        const message = action === 'APPROVE' ? "Coursework approved by committee" : "Committee requested revision and sent revised courses to admin";
        res.json({ message });
    });
};

// Step 10: Final Approval
exports.finalApproval = (req, res) => {
    const { username } = req.body;
    if (!username) return res.status(400).json({ error: "Username required" });

    const sql = `UPDATE scholars SET 
        dc_status = 'Completed',
        coursework_status = 'Assigned',
        overall_status = 'Coursework Assigned'
        WHERE username = ?`;

    db.run(sql, [username], function(err) {
        if (err) return res.status(500).json({ error: "Failed to give final approval" });
        res.json({ message: "Final approval granted", coursework_status: "Assigned", dc_status: "Completed" });
    });
};

// Step 11: PhD Qualification Exam (Coursework Upload)
exports.uploadResults = (req, res) => {
    const { username, exam_date, results } = req.body;
    if (!username || !results) return res.status(400).json({ error: "Username and results required" });

    const sql = `UPDATE scholars SET 
        overall_status = 'PhD Qualification Complete',
        exam_date = ?,
        coursework_status = 'Qualified'
        WHERE username = ?`;

    db.run(sql, [exam_date, username], function(err) {
        if (err) return res.status(500).json({ error: "Failed to upload results" });
        res.json({ message: "Ph.D. Qualification Exam results uploaded successfully!", overall_status: "PhD Qualification Complete" });
    });
};
