const express = require("express");
const router = express.Router();
const db = require("../config/db");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const scholarController = require("../controllers/scholarController");
const scholarProfileController = require("../controllers/scholarProfileController");
const supervisorController = require("../controllers/supervisorController");

// Configure multer for document uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, path.join(__dirname, '../uploads'));
    },
    filename: (req, file, cb) => {
        const timestamp = Date.now();
        const safeName = path.basename(file.originalname).replace(/[^a-zA-Z0-9.\-_]/g, '_');
        cb(null, `${timestamp}-${safeName}`);
    }
});

const upload = multer({ storage });

function cleanupRejectedUploads(req) {
    const files = [
        ...(req.file ? [req.file] : []),
        ...Object.values(req.files || {}).flat()
    ];
    files.forEach(file => {
        if (file && file.path) {
            fs.unlink(file.path, error => {
                if (error) console.error('Could not remove rejected qualified-scholar upload:', error);
            });
        }
    });
}

function checkQualifiedScholarMutation(req, res, next, usernames) {
    const uniqueUsernames = Array.from(new Set(usernames.filter(Boolean).map(String)));
    if (!uniqueUsernames.length) return next();

    const placeholders = uniqueUsernames.map(() => '?').join(', ');
    db.all(
        `SELECT DISTINCT scholars.username
         FROM scholars
         LEFT JOIN rac_coursework_submissions submission
           ON submission.scholar_username = scholars.username
          AND submission.status = 'QUALIFIED'
         WHERE scholars.username IN (${placeholders})
           AND (
             UPPER(TRIM(COALESCE(scholars.coursework_status, ''))) = 'QUALIFIED'
             OR submission.id IS NOT NULL
           )`,
        uniqueUsernames,
        (error, rows) => {
            if (error) return res.status(500).json({ error: 'Could not verify scholar qualification lock', details: error.message });
            if ((rows || []).length) {
                cleanupRejectedUploads(req);
                return res.status(423).json({
                    error: 'This scholar has been qualified by the HOD. The scholar account is read-only and no changes are allowed.'
                });
            }
            next();
        }
    );
}

function qualifiedScholarMutationGuard(req, res, next) {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
    const pathUsername = /\/(?:profile|start-validation|complete-validation|update-courseworks)\/([^/?]+)/.exec(
        req.originalUrl || req.path
    )?.[1];
    const usernames = [
        req.params.username,
        req.params.scholar_username,
        pathUsername,
        req.body && req.body.username,
        req.body && req.body.scholar_username,
        req.query && req.query.username
    ];
    if (req.body && Array.isArray(req.body.scores)) {
        req.body.scores.forEach(score => usernames.push(score && score.scholar_username));
    }

    if (req.path.endsWith('/edit-upload') && req.body && req.body.id) {
        return db.get(
            'SELECT scholar_username FROM scholar_grades WHERE id = ?',
            [req.body.id],
            (error, row) => {
                if (error) return res.status(500).json({ error: 'Could not verify scholar grade owner', details: error.message });
                if (!row) return next();
                checkQualifiedScholarMutation(req, res, next, [...usernames, row.scholar_username]);
            }
        );
    }
    const documentMatch = /\/document\/([^/?]+)/.exec(req.originalUrl || req.path);
    const documentId = req.params.document_id || (documentMatch && documentMatch[1]);
    if (documentId) {
        return db.get(
            'SELECT scholar_username FROM scholar_documents WHERE id = ?',
            [documentId],
            (error, row) => {
                if (error) return res.status(500).json({ error: 'Could not verify scholar document owner', details: error.message });
                if (!row) return next();
                checkQualifiedScholarMutation(req, res, next, [...usernames, row.scholar_username]);
            }
        );
    }
    checkQualifiedScholarMutation(req, res, next, usernames);
}

// Scholar dashboard
router.get("/dashboard", (req, res) => {
    res.json({ message: "Scholar dashboard working" });
});

// Submit exam (if needed)
router.post("/submit-exam", (req, res) => {
    const { scholar_username, title, domain } = req.body;
    const sql = `INSERT INTO exams (scholar_username, title, domain, status, supervisor_status, committee_status, admin_status) VALUES (?, ?, ?, 'SUBMITTED', 'PENDING', 'PENDING', 'PENDING')`;
    db.run(sql, [scholar_username, title, domain], function (err) {
        if (err) return res.status(500).json({ error: "Submission failed" });
        res.json({ message: "Exam submitted successfully", exam_id: this.lastID });
    });
});

// Get status
router.get("/status/:username", (req, res) => {
    const { username } = req.params;
    const sql = `SELECT * FROM exams WHERE scholar_username=?`;
    db.all(sql, [username], (err, rows) => {
        if (err) return res.status(500).json({ error: "Fetch failed" });
        res.json(rows);
    });
});

// Get grades
router.get("/grades/:username", (req, res) => {
    const username = req.params.username;
    const sql = `SELECT * FROM scholar_grades WHERE scholar_username=? ORDER BY created_at DESC LIMIT 1`;
    db.get(sql, [username], (err, row) => {
        if (err) return res.status(500).json({ message: 'DB error', error: err.message });
        if (!row) return res.status(404).json({ message: 'No grades found' });
        res.json(row);
    });
});

// Get uploads for department
router.get("/uploads", (req, res) => {
    const { dept } = req.query;
    if (!dept) return res.status(400).json({ error: "Department parameter required" });
    db.all(`SELECT id, scholar_username, scholar_name, regNo, programme, cgpa,
            subject1_dept, subject1_name, subject1_marks, subject1_grade,
            subject2_dept, subject2_name, subject2_marks, subject2_grade,
            subject3_dept, subject3_name, subject3_marks, subject3_grade,
            subject4_dept, subject4_name, subject4_marks, subject4_grade
     FROM scholar_grades WHERE main_dept = ?`, [dept], (err, rows) => {
        if (err) return res.status(500).json({ error: "Database error: " + err.message });
        const uploads = rows.map(row => ({
            id: row.id,
            scholarName: row.scholar_name,
            regNo: row.regNo,
            programme: row.programme,
            cgpa: row.cgpa,
            courseworks: [
                { idx: 1, dept: row.subject1_dept, sname: row.subject1_name, marks: row.subject1_marks, grade: row.subject1_grade },
                { idx: 2, dept: row.subject2_dept, sname: row.subject2_name, marks: row.subject2_marks, grade: row.subject2_grade },
                { idx: 3, dept: row.subject3_dept, sname: row.subject3_name, marks: row.subject3_marks, grade: row.subject3_grade },
                { idx: 4, dept: row.subject4_dept, sname: row.subject4_name, marks: row.subject4_marks, grade: row.subject4_grade }
            ]
        }));
        res.json({ uploads });
    });
});

// Edit upload
router.post("/edit-upload", (req, res) => {
    const { id, courseworks } = req.body;
    if (!id || !courseworks || !Array.isArray(courseworks)) return res.status(400).json({ error: "Invalid request format" });
    if (courseworks.length !== 4) return res.status(400).json({ error: "Exactly 4 courseworks required" });
    const updateFields = [];
    const params = [];
    courseworks.forEach((cw, i) => {
        const idx = i + 1;
        updateFields.push(`subject${idx}_marks = ?, subject${idx}_grade = ?`);
        params.push(cw.marks, cw.grade);
    });
    params.push(id);
    const updateQuery = `UPDATE scholar_grades SET ${updateFields.join(", ")} WHERE id = ?`;
    db.run(updateQuery, params, (err) => {
        if (err) return res.status(500).json({ error: "Failed to update grades: " + err.message });
        res.json({ message: "Grades updated successfully" });
    });
});

/* ================================
   SCHOLAR PROFILE ENDPOINTS
================================ */

// Get scholar profile
router.get("/profile/:username", scholarProfileController.getScholarProfile);

// Create/Update scholar profile
router.post("/profile", scholarProfileController.createScholarProfile);

router.put("/profile/:username", scholarProfileController.updateScholarProfile);
router.get("/faculty/:username", scholarController.getDepartmentFacultyForScholar);

// Coursework registration
router.post("/register-courseworks", scholarController.registerCourseworks);
router.get("/registered-courseworks/:username", scholarController.getRegisteredCourseworks);

// Upload document
router.post("/upload-document", upload.single('document'), qualifiedScholarMutationGuard, scholarProfileController.uploadDocument);

// Get scholar's documents
router.get("/documents/:scholar_username", scholarProfileController.getScholarDocuments);

// Get documents for guide (Only documents assigned to this guide)
router.get("/guide/:guide_username/documents", scholarProfileController.getGuideDocuments);

// Get guide's scholars
router.get("/guide/:guide_username/scholars", scholarProfileController.getGuideScholars);

// Get department scholars
router.get("/department/:department/scholars", scholarProfileController.getDepartmentScholars);

// Get all scholars (Admin use)
router.get("/all/scholars", scholarProfileController.getAllScholars);

// Delete document
router.delete("/document/:document_id", scholarProfileController.deleteDocument);

// Get guide's scholar detail and documents
router.get("/guide/:guide_username/scholar/:scholar_username", scholarProfileController.getGuideScholarDetail);

// ================================

// Submit documents and coursework data
router.post("/submit-documents", scholarController.submitDocuments);

// Get submission and validation status for a scholar
router.get("/submission-status/:username", scholarController.getSubmissionStatus);

// Get all submissions pending validation for QEC staff
router.get("/submissions-for-qec/:department", scholarController.getSubmissionsForQEC);

// Get all validated submissions for QEC staff
router.get("/validated-submissions-for-qec/:department", scholarController.getValidatedSubmissionsForQEC);

// QEC starts validation on a submission
router.put("/start-validation/:username", scholarController.startValidation);

// QEC completes validation and sets eligibility
router.put("/complete-validation/:username", scholarController.completeValidation);

// QEC updates coursework marks and grades
router.put("/update-courseworks/:username", scholarController.updateCourseworks);

// QEC saves consolidated scores for validated scholars
router.put("/consolidated-scores", scholarController.saveConsolidatedScores);

// Scholar document details and upload use the supervisor-confirmed RAC record.
router.get("/initial-document-details/:username", scholarController.getInitialDocumentDetails);
router.post("/upload-initial-docs", scholarController.uploadInitialDocs);
router.get("/coursework/:username", scholarController.getRacCourseworkDetails);
router.post("/coursework/submit", upload.fields([
    { name: "mark1", maxCount: 1 },
    { name: "mark2", maxCount: 1 },
    { name: "mark3", maxCount: 1 },
    { name: "mark4", maxCount: 1 },
    { name: "feeReceipt", maxCount: 1 },
    { name: "publication1", maxCount: 1 },
    { name: "publication2", maxCount: 1 }
]), qualifiedScholarMutationGuard, scholarController.submitRacCoursework);

// PhD Flow Step 2: QEC Scrutiny
router.post("/verify-docs", scholarController.verifyDocs);

// PhD Flow Step 3: Selection Interview (Marks Entry)
router.post("/submit-interview-marks", scholarController.submitInterviewMarks);

// PhD Flow Step 5: DC Meeting Scheduling
router.post("/schedule-dc", scholarController.scheduleDC);

// PhD Flow Step 7: Supervisor Course Suggestion
router.post("/suggest-courses", supervisorController.suggestCourses);

// PhD Flow Step 8 & 9: Coursework Finalization
router.post("/finalize-coursework", scholarController.finalizeCoursework);

// PhD Flow Step 10: Final Approval
router.post("/final-approval", scholarController.finalApproval);

// PhD Flow Step 11: PhD Qualification Exam (Coursework Upload)
router.post("/upload-results", (req, res) => {
    res.status(410).json({
        error: 'This coursework upload endpoint is retired. Submit RAC-confirmed results through /api/scholar/coursework/submit.'
    });
});

router.qualifiedScholarMutationGuard = qualifiedScholarMutationGuard;
module.exports = router;
