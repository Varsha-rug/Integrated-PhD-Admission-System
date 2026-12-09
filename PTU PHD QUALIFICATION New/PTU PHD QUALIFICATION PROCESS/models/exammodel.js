const db = require("../backend/config/db");

/* ================================
   EXAM CONFIRMATION TABLE
================================ */

exports.createExamTable = () => {
    db.run(`
        CREATE TABLE IF NOT EXISTS exam_confirmation (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            scholar_username TEXT,
            exam_title TEXT,
            subject TEXT,
            supervisor_status TEXT DEFAULT 'PENDING',
            committee_status TEXT DEFAULT 'PENDING',
            admin_status TEXT DEFAULT 'PENDING',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `, (err) => {
        if (err) console.log("Exam table error:", err);
        else console.log("Exam confirmation table ready");
    });
};

/* ================================
   INSERT EXAM
================================ */

exports.insertExam = (data, callback) => {
    const { scholar_username, exam_title, subject } = data;

    db.run(
        `INSERT INTO exam_confirmation 
         (scholar_username, exam_title, subject) 
         VALUES (?, ?, ?)`,
        [scholar_username, exam_title, subject],
        callback
    );
};

/* ================================
   FETCH REQUESTS
================================ */

exports.getSupervisorRequests = (callback) => {
    db.all(
        `SELECT * FROM exam_confirmation 
         WHERE supervisor_status='PENDING'`,
        [],
        callback
    );
};

exports.getCommitteeRequests = (callback) => {
    db.all(
        `SELECT * FROM exam_confirmation 
         WHERE supervisor_status='APPROVED' 
         AND committee_status='PENDING'`,
        [],
        callback
    );
};

exports.getAdminRequests = (callback) => {
    db.all(
        `SELECT * FROM exam_confirmation 
         WHERE supervisor_status='APPROVED' 
         AND committee_status='APPROVED' 
         AND admin_status='PENDING'`,
        [],
        callback
    );
};

/* ================================
   UPDATE STATUS
================================ */

exports.updateSupervisorStatus = (id, status, callback) => {
    db.run(
        `UPDATE exam_confirmation 
         SET supervisor_status=? 
         WHERE id=?`,
        [status, id],
        callback
    );
};

exports.updateCommitteeStatus = (id, status, callback) => {
    db.run(
        `UPDATE exam_confirmation 
         SET committee_status=? 
         WHERE id=?`,
        [status, id],
        callback
    );
};

exports.updateAdminStatus = (id, status, callback) => {
    db.run(
        `UPDATE exam_confirmation 
         SET admin_status=? 
         WHERE id=?`,
        [status, id],
        callback
    );
};

/* ================================
   DOCUMENT SUBMISSIONS TABLE
================================ */

exports.createDocumentSubmissionsTable = () => {
    db.run(`
        CREATE TABLE IF NOT EXISTS document_submissions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            scholar_username TEXT UNIQUE,
            scholar_name TEXT,
            registration_no TEXT,
            programme TEXT,
            exam_date TEXT,
            fees_status TEXT,
            department TEXT,
            coursework_1_dept TEXT,
            coursework_1_subject_id TEXT,
            coursework_1_subject TEXT,
            coursework_1_marks INTEGER,
            coursework_1_grade TEXT,
            coursework_1_year INTEGER,
            coursework_2_dept TEXT,
            coursework_2_subject_id TEXT,
            coursework_2_subject TEXT,
            coursework_2_marks INTEGER,
            coursework_2_grade TEXT,
            coursework_2_year INTEGER,
            coursework_3_dept TEXT,
            coursework_3_subject_id TEXT,
            coursework_3_subject TEXT,
            coursework_3_marks INTEGER,
            coursework_3_grade TEXT,
            coursework_3_year INTEGER,
            coursework_4_dept TEXT,
            coursework_4_subject_id TEXT,
            coursework_4_subject TEXT,
            coursework_4_marks INTEGER,
            coursework_4_grade TEXT,
            coursework_4_year INTEGER,
            document_path TEXT,
            validation_status TEXT DEFAULT 'Validation pending',
            eligibility_status TEXT DEFAULT 'Not eligible',
            qec_validated_by TEXT,
            qec_notes TEXT,
            submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            validated_at DATETIME,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `, (err) => {
        if (err) console.log("Document submissions table error:", err);
        else console.log("Document submissions table ready");
    });

    // Add new columns if they don't exist
    db.run(`ALTER TABLE document_submissions ADD COLUMN fees_status TEXT`, (err) => {
        if (err && !err.message.includes('duplicate column name')) console.log("Add fees_status error:", err);
    });
    db.run(`ALTER TABLE document_submissions ADD COLUMN coursework_1_subject_id TEXT`, (err) => {
        if (err && !err.message.includes('duplicate column name')) console.log("Add coursework_1_subject_id error:", err);
    });
    db.run(`ALTER TABLE document_submissions ADD COLUMN coursework_2_subject_id TEXT`, (err) => {
        if (err && !err.message.includes('duplicate column name')) console.log("Add coursework_2_subject_id error:", err);
    });
    db.run(`ALTER TABLE document_submissions ADD COLUMN coursework_3_subject_id TEXT`, (err) => {
        if (err && !err.message.includes('duplicate column name')) console.log("Add coursework_3_subject_id error:", err);
    });
    db.run(`ALTER TABLE document_submissions ADD COLUMN coursework_4_subject_id TEXT`, (err) => {
        if (err && !err.message.includes('duplicate column name')) console.log("Add coursework_4_subject_id error:", err);
    });
    db.run(`ALTER TABLE document_submissions ADD COLUMN coursework_1_year INTEGER`, (err) => {
        if (err && !err.message.includes('duplicate column name')) console.log("Add coursework_1_year error:", err);
    });
    db.run(`ALTER TABLE document_submissions ADD COLUMN coursework_2_year INTEGER`, (err) => {
        if (err && !err.message.includes('duplicate column name')) console.log("Add coursework_2_year error:", err);
    });
    db.run(`ALTER TABLE document_submissions ADD COLUMN coursework_3_year INTEGER`, (err) => {
        if (err && !err.message.includes('duplicate column name')) console.log("Add coursework_3_year error:", err);
    });
    db.run(`ALTER TABLE document_submissions ADD COLUMN coursework_4_year INTEGER`, (err) => {
        if (err && !err.message.includes('duplicate column name')) console.log("Add coursework_4_year error:", err);
    });
    db.run(`ALTER TABLE document_submissions ADD COLUMN chairman_marks INTEGER`, (err) => {
        if (err && !err.message.includes('duplicate column name')) console.log("Add chairman_marks error:", err);
    });
    db.run(`ALTER TABLE document_submissions ADD COLUMN internal_expert_1_marks INTEGER`, (err) => {
        if (err && !err.message.includes('duplicate column name')) console.log("Add internal_expert_1_marks error:", err);
    });
    db.run(`ALTER TABLE document_submissions ADD COLUMN internal_expert_2_marks INTEGER`, (err) => {
        if (err && !err.message.includes('duplicate column name')) console.log("Add internal_expert_2_marks error:", err);
    });
    db.run(`ALTER TABLE document_submissions ADD COLUMN supervisor_marks INTEGER`, (err) => {
        if (err && !err.message.includes('duplicate column name')) console.log("Add supervisor_marks error:", err);
    });
};

/* ================================
   DOCUMENT SUBMISSION FUNCTIONS
================================ */

exports.submitDocuments = (data, callback) => {
    const {
        scholar_username,
        scholar_name,
        registration_no,
        programme,
        exam_date,
        fees_status,
        department,
        coursework_1_dept,
        coursework_1_subject_id,
        coursework_1_subject,
        coursework_1_marks,
        coursework_1_grade,
        coursework_1_year,
        coursework_2_dept,
        coursework_2_subject_id,
        coursework_2_subject,
        coursework_2_marks,
        coursework_2_grade,
        coursework_2_year,
        coursework_3_dept,
        coursework_3_subject_id,
        coursework_3_subject,
        coursework_3_marks,
        coursework_3_grade,
        coursework_3_year,
        coursework_4_dept,
        coursework_4_subject_id,
        coursework_4_subject,
        coursework_4_marks,
        coursework_4_grade,
        coursework_4_year,
        document_path,
        eligibility_status
    } = data;

    db.run(
        `INSERT OR REPLACE INTO document_submissions 
         (scholar_username, scholar_name, registration_no, programme, exam_date, fees_status, department,
          coursework_1_dept, coursework_1_subject_id, coursework_1_subject, coursework_1_marks, coursework_1_grade, coursework_1_year,
          coursework_2_dept, coursework_2_subject_id, coursework_2_subject, coursework_2_marks, coursework_2_grade, coursework_2_year,
          coursework_3_dept, coursework_3_subject_id, coursework_3_subject, coursework_3_marks, coursework_3_grade, coursework_3_year,
          coursework_4_dept, coursework_4_subject_id, coursework_4_subject, coursework_4_marks, coursework_4_grade, coursework_4_year,
          document_path, eligibility_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            scholar_username,
            scholar_name,
            registration_no,
            programme,
            exam_date,
            fees_status,
            department,
            coursework_1_dept,
            coursework_1_subject_id,
            coursework_1_subject,
            coursework_1_marks,
            coursework_1_grade,
            coursework_1_year,
            coursework_2_dept,
            coursework_2_subject_id,
            coursework_2_subject,
            coursework_2_marks,
            coursework_2_grade,
            coursework_2_year,
            coursework_3_dept,
            coursework_3_subject_id,
            coursework_3_subject,
            coursework_3_marks,
            coursework_3_grade,
            coursework_3_year,
            coursework_4_dept,
            coursework_4_subject_id,
            coursework_4_subject,
            coursework_4_marks,
            coursework_4_grade,
            coursework_4_year,
            document_path,
            eligibility_status || 'Not eligible'
        ],
        callback
    );
};

exports.getSubmissionStatus = (scholar_username, callback) => {
    db.get(
        `SELECT * FROM document_submissions WHERE scholar_username=?`,
        [scholar_username],
        callback
    );
};

exports.updateValidationStatus = (scholar_username, status, callback) => {
    db.run(
        `UPDATE document_submissions 
         SET validation_status=? 
         WHERE scholar_username=?`,
        [status, scholar_username],
        function(err) {
            if (err) return callback(err);
            if (this.changes === 0) return callback(new Error('Submission not found'));
            callback(null);
        }
    );
};

exports.updateEligibilityStatus = (scholar_username, eligibility, qec_validated_by, qec_notes, callback) => {
    db.run(
        `UPDATE document_submissions 
         SET eligibility_status=?, qec_validated_by=?, qec_notes=?, validated_at=CURRENT_TIMESTAMP, validation_status='Validation Complete'
         WHERE scholar_username=?`,
        [eligibility, qec_validated_by, qec_notes, scholar_username],
        function(err) {
            if (err) return callback(err);
            if (this.changes === 0) return callback(new Error('Submission not found'));
            callback(null);
        }
    );
};

exports.getAllSubmissionsForQEC = (department, callback) => {
    db.all(
        `SELECT * FROM document_submissions WHERE department=? AND validation_status NOT IN ('Validation Complete', 'Validation On Process')`,
        [department],
        callback
    );
};

exports.getValidatedSubmissionsForQEC = (department, callback) => {
    db.all(
        `SELECT ds.*, COALESCE(u.full_name, s.guide_username) AS supervisor_name, COALESCE(qu.full_name, ds.qec_validated_by) AS validated_by_name
         FROM document_submissions ds
         LEFT JOIN scholars s ON ds.scholar_username = s.username
         LEFT JOIN users u ON s.guide_username = u.username
         LEFT JOIN users qu ON ds.qec_validated_by = qu.username
         WHERE ds.department = ? AND ds.validation_status = 'Validation Complete'`,
        [department],
        callback
    );
};

exports.getSubmissionsInProgress = (department, callback) => {
    db.all(
        `SELECT * FROM document_submissions WHERE department=? AND validation_status='Validation On Process'`,
        [department],
        callback
    );
};

exports.updateCourseworks = (scholar_username, data, callback) => {
    const {
        coursework_1_marks, coursework_1_grade, coursework_1_year,
        coursework_2_marks, coursework_2_grade, coursework_2_year,
        coursework_3_marks, coursework_3_grade, coursework_3_year,
        coursework_4_marks, coursework_4_grade, coursework_4_year
    } = data;

    db.run(
        `UPDATE document_submissions 
         SET coursework_1_marks=?, coursework_1_grade=?, coursework_1_year=?,
             coursework_2_marks=?, coursework_2_grade=?, coursework_2_year=?,
             coursework_3_marks=?, coursework_3_grade=?, coursework_3_year=?,
             coursework_4_marks=?, coursework_4_grade=?, coursework_4_year=?
         WHERE scholar_username=?`,
        [
            coursework_1_marks, coursework_1_grade, coursework_1_year,
            coursework_2_marks, coursework_2_grade, coursework_2_year,
            coursework_3_marks, coursework_3_grade, coursework_3_year,
            coursework_4_marks, coursework_4_grade, coursework_4_year,
            scholar_username
        ],
        callback
    );
};

exports.updateConsolidatedScores = (scholar_username, data, callback) => {
    const {
        chairman_marks,
        internal_expert_1_marks,
        internal_expert_2_marks,
        supervisor_marks
    } = data;

    db.run(
        `UPDATE document_submissions
         SET chairman_marks = ?,
             internal_expert_1_marks = ?,
             internal_expert_2_marks = ?,
             supervisor_marks = ?
         WHERE scholar_username = ?`,
        [
            chairman_marks,
            internal_expert_1_marks,
            internal_expert_2_marks,
            supervisor_marks,
            scholar_username
        ],
        function(err) {
            if (err) return callback(err);
            if (this.changes === 0) return callback(new Error('Submission not found'));
            callback(null);
        }
    );
};