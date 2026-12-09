// ✅ 1. Import dependencies
const express = require("express");
const nodemailer = require("nodemailer");
const bodyParser = require("body-parser");
const cors = require("cors");
const os = require("os");
require("dotenv").config();

const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || "0.0.0.0";

// ✅ 2. Create express app
const app = express();

// ✅ 3. Middleware
app.use(cors({ origin: '*' }));
app.use(bodyParser.json());
app.use((req, res, next) => {
  console.log('[REQ]', req.method, req.path);
  next();
});

// Database - Initialize with enhanced schema including supervisors
const db = require("./config/db");
const dbInit = require("./db"); // Gets initializeDatabase function
const examModel = require("../models/exammodel");
const {
  syncEligibleCandidatesFromMongo
} = require("./scripts/sync-eligible-candidates");

// Routes will be mounted AFTER database initialization
const authRoutes = require('./routes/authRoutes');
const scholarRoutes = require('./routes/scholarRoutes');
const supervisorRoutes = require('./routes/supervisorRoutes');
const committeeRoutes = require('./routes/committeeRoutes');
const adminRoutes = require('./routes/adminRoutes');
const scholarController = require('./controllers/scholarController');
const supervisorController = require('./controllers/supervisorController');
const courseworkReviewController = require('./controllers/courseworkReviewController');

let multer;
try{
  multer = require('multer');
}catch(e){
  console.warn('multer not installed. File upload endpoints will be disabled. Run `npm install multer` in backend.');
  multer = null;
}
const path = require('path');

// ensure uploads folder exists
const fs = require('fs');
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/api/scholar', scholarRoutes.qualifiedScholarMutationGuard);

// Static files will be served AFTER API routes are mounted

let upload = null;
let signatureUpload = null;
let storage = null;
if(multer){
  storage = multer.diskStorage({
  destination: function (req, file, cb) { cb(null, uploadDir); },
  filename: function (req, file, cb) {
    const unique = Date.now() + '-' + Math.round(Math.random()*1e9);
    cb(null, unique + '-' + file.originalname.replace(/[^a-zA-Z0-9.\-]/g,'_'));
  }
  });
  upload = multer({ storage });
  signatureUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 2 * 1024 * 1024 }
  });
} else {
  // placeholder upload middleware
  upload = null;
}

// Ensure grades table exists (now includes mark filenames and 4 subjects)
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS scholar_grades (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    scholar_username TEXT,
    scholar_name TEXT,
    regNo TEXT,
    programme TEXT,
    exam_date TEXT,
    main_dept TEXT,
    subject1_dept TEXT, subject1_id TEXT, subject1_name TEXT, subject1_marks REAL, subject1_grade TEXT, subject1_markfile TEXT,
    subject2_dept TEXT, subject2_id TEXT, subject2_name TEXT, subject2_marks REAL, subject2_grade TEXT, subject2_markfile TEXT,
    subject3_dept TEXT, subject3_id TEXT, subject3_name TEXT, subject3_marks REAL, subject3_grade TEXT, subject3_markfile TEXT,
    subject4_dept TEXT, subject4_id TEXT, subject4_name TEXT, subject4_marks REAL, subject4_grade TEXT, subject4_markfile TEXT,
    cgpa REAL,
    eligible INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT (datetime('now'))
  )`, (err) => {
    if (err) {
      console.error("Error creating scholar_grades table:", err);
    } else {
      console.log("✅ Scholar grades table ensured");
    }
  });

  // Create committee_marks table for committee member evaluations
  db.run(`CREATE TABLE IF NOT EXISTS committee_marks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    scholar_username TEXT NOT NULL,
    scholar_name TEXT,
    registration_no TEXT,
    department TEXT,
    committee_member_username TEXT NOT NULL,
    committee_member_role TEXT NOT NULL,
    committee_member_name TEXT,
    marks REAL DEFAULT 0,
    comments TEXT,
    submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(scholar_username, committee_member_role)
  )`, (err) => {
    if (err) {
      console.error("Error creating committee_marks table:", err);
    } else {
      console.log("✅ Committee marks table ensured");
    }
  });

  db.run(`CREATE TABLE IF NOT EXISTS rac_submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    supervisor_username TEXT NOT NULL,
    supervisor_name TEXT NOT NULL,
    supervisor_department TEXT NOT NULL,
    scholar_name TEXT NOT NULL,
    registration_number TEXT,
    gmail_id TEXT NOT NULL,
    broad_area TEXT NOT NULL,
    supervisor_designation TEXT NOT NULL,
    co_supervisor_name TEXT NOT NULL,
    co_supervisor_institute TEXT NOT NULL,
    co_supervisor_designation TEXT NOT NULL,
    parent_rac1 TEXT NOT NULL,
    parent_rac2 TEXT NOT NULL,
    parent_rac3 TEXT NOT NULL,
    other_rac1 TEXT NOT NULL,
    other_rac2 TEXT NOT NULL,
    other_rac3 TEXT NOT NULL,
    selected_parent_rac TEXT,
    selected_other_rac TEXT,
    selected_by TEXT,
    selected_at DATETIME,
    director_verified_by TEXT,
    director_verified_at DATETIME,
    mom_file TEXT,
    course_code TEXT,
    course_subject TEXT,
    course_code_1 TEXT,
    course_subject_1 TEXT,
    course_code_2 TEXT,
    course_subject_2 TEXT,
    course_code_3 TEXT,
    course_subject_3 TEXT,
    course_code_4 TEXT,
    course_subject_4 TEXT,
    course_credit_1 REAL,
    course_credit_2 REAL,
    course_credit_3 REAL,
    course_credit_4 REAL,
    programme TEXT,
    course_semester_3 TEXT,
    course_semester_4 TEXT,
    confirmation_submitted_at DATETIME,
    recipient_username TEXT NOT NULL,
    status TEXT DEFAULT 'PENDING',
    submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`, (err) => {
    if (err) console.error('Error creating rac_submissions table:', err);
    else console.log('RAC submissions table ensured');
  });

  db.run(`CREATE TABLE IF NOT EXISTS rac_signature_workflows (
    submission_id INTEGER PRIMARY KEY,
    supervisor_username TEXT NOT NULL,
    internal_emails TEXT NOT NULL,
    external_emails TEXT NOT NULL,
    supervisor_emails TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING_INTERNAL',
    internal_signature_file TEXT,
    internal_signed_at DATETIME,
    external_signature_file TEXT,
    external_signed_at DATETIME,
    supervisor_signature_file TEXT,
    supervisor_signed_at DATETIME,
    director_verified_by TEXT,
    director_verified_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(submission_id) REFERENCES rac_submissions(id)
  )`, (err) => {
    if (err) console.error('Error creating rac_signature_workflows table:', err);
    else console.log('RAC signature workflows table ensured');
  });
  db.run(`ALTER TABLE rac_submissions ADD COLUMN scholar_name TEXT`, (err) => {
    if (err && !err.message.includes('duplicate column name')) {
      console.error('Error adding scholar_name to rac_submissions:', err);
    }
  });
  ['registration_number', 'selected_parent_rac', 'selected_other_rac', 'selected_by', 'selected_at', 'director_verified_by', 'director_verified_at', 'mom_file', 'course_code', 'course_subject', 'course_code_1', 'course_subject_1', 'course_code_2', 'course_subject_2', 'course_code_3', 'course_subject_3', 'course_code_4', 'course_subject_4', 'course_credit_1', 'course_credit_2', 'course_credit_3', 'course_credit_4', 'programme', 'course_semester_3', 'course_semester_4', 'confirmation_submitted_at'].forEach(column => {
    const type = column.startsWith('course_credit_') ? 'REAL' : 'TEXT';
    db.run(`ALTER TABLE rac_submissions ADD COLUMN ${column} ${type}`, (err) => {
      if (err && !err.message.includes('duplicate column name')) {
        console.error(`Error adding ${column} to rac_submissions:`, err);
      }
    });
  });

  // Create document_submissions table for qualifying exam validation
  examModel.createDocumentSubmissionsTable();
});

// ✅ 4. Test API route (for browser check)
app.get("/api/test", (req, res) => {
  res.json({ message: "Backend connected successfully 🚀" });
});

// ✅ Supervisor direct routes
app.get('/api/supervisor/test', (req, res) => {
  res.json({ message: 'Supervisor test route working' });
});
app.get('/api/supervisor/available-courses', (req, res) => supervisorController.getAvailableCourses(req, res));
app.get('/api/supervisor/verify/:supervisor_username', (req, res) => supervisorController.verifySupervisorDepartment(req, res));
app.get('/api/supervisor/:supervisor_username/scholars', (req, res) => supervisorController.getSupervisorScholars(req, res));
app.get('/api/supervisor/:supervisor_username/department/:department/scholars', (req, res) => supervisorController.getDepartmentScholars(req, res));
app.get('/api/supervisor/:supervisor_username/scholar/:scholar_username', (req, res) => supervisorController.getScholarDetail(req, res));
app.get('/api/supervisor/:supervisor_username/view-scholar-card/:scholar_username', (req, res) => supervisorController.viewScholarCard(req, res));
app.get('/api/supervisor/:supervisor_username/guide-students', (req, res) => supervisorController.getGuideStudentsWithDocuments(req, res));
app.post('/api/supervisor/suggest-courses', (req, res) => supervisorController.suggestCourses(req, res));
app.get('/api/supervisor/rac/options/:supervisor_username', (req, res) => supervisorController.getRacOptions(req, res));
app.post('/api/supervisor/rac', (req, res) => supervisorController.createRacSubmission(req, res));
app.get('/api/supervisor/rac/inbox/:associate_dean_username', (req, res) => supervisorController.getAssociateDeanRacSubmissions(req, res));
app.get('/api/rac/director/inbox/:director_username', (req, res) => supervisorController.getDirectorRacSubmissions(req, res));
app.post('/api/rac/director/review', (req, res) => supervisorController.directorReviewRacSubmission(req, res));
app.get('/api/rac/director/coursework-confirmations/:director_username', (req, res) => supervisorController.getDirectorCourseworkConfirmations(req, res));
app.get('/api/rac/director/coursework-confirmations/:director_username/:submission_id/pdf', (req, res) => supervisorController.getDirectorCourseworkConfirmationPdf(req, res));
app.post('/api/rac/director/coursework-confirmations/:director_username/:submission_id/verify', (req, res) => supervisorController.verifyDirectorCourseworkConfirmation(req, res));
app.get('/api/supervisor/rac/confirmations/:supervisor_username', (req, res) => supervisorController.getRacConfirmations(req, res));
app.get('/api/supervisor/rac/assignments/:supervisor_username', (req, res) => supervisorController.getRacAssignments(req, res));
app.post('/api/supervisor/rac/confirm', upload.single('mom_file'), (req, res) => supervisorController.submitRacConfirmation(req, res));
app.get('/api/supervisor/rac/signature/faculty/:supervisor_username', (req, res) => supervisorController.getRacSignatureFaculty(req, res));
app.get('/api/supervisor/rac/signature/tasks/:supervisor_username', (req, res) => supervisorController.getRacSignatureTasks(req, res));
app.get('/api/supervisor/rac/signature/pdf/:supervisor_username/:submission_id', (req, res) => supervisorController.getRacSignaturePdf(req, res));
app.post('/api/supervisor/rac/signature/:supervisor_username/:submission_id', signatureUpload.single('signature'), (req, res) => supervisorController.submitRacSignature(req, res));
app.get('/api/supervisor/coursework/:supervisor_username', (req, res) => {
  req.params.reviewer_username = req.params.supervisor_username;
  courseworkReviewController.getPendingReviews(req, res);
});
app.put('/api/supervisor/coursework/:submission_id/review', courseworkReviewController.reviewSubmission);
app.get('/api/coursework-review/:reviewer_username', courseworkReviewController.getPendingReviews);
app.put('/api/coursework-review/:submission_id', courseworkReviewController.reviewSubmission);
app.get('/api/coursework-review/qualified/:reviewer_username', courseworkReviewController.getQualifiedScholars);
app.get('/api/coursework-review/qualified/:reviewer_username/pdf', courseworkReviewController.getQualifiedScholarsPdf);
app.get('/api/coursework-review/qualification-dashboard/:username', courseworkReviewController.getQualificationDashboard);
app.get('/api/coursework-notifications/:username', courseworkReviewController.getNotifications);

// ✅ Scrutinizer API
app.get('/api/scrutinizer/scholars/:dept', (req, res) => {
  const dept = req.params.dept;
  const sql = `SELECT * FROM scholar_grades WHERE main_dept = ? ORDER BY created_at DESC`;
  db.all(sql, [dept], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

console.log(`Starting backend with HOST=${HOST}, PORT=${PORT}`);
console.log('Registering direct scholar coursework endpoints');
app.post('/api/scholar/register-courseworks', scholarController.registerCourseworks);
app.get('/api/scholar/registered-courseworks/:username', scholarController.getRegisteredCourseworks);

// ✅ 6. Email transporter config
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.SMTP_USER, // your Gmail ID
    pass: process.env.SMTP_PASS, // your App Password
  },
});

// ✅ 7. Temporary OTP store
let otpStore = {}; // { email: { otp, expiresAt } }

// ✅ 8. Forgot Password route (Send OTP)
app.post("/api/forgot-password", async (req, res) => {
  try {
    const { username, email } = req.body;
    if (!username || !email)
      return res.status(400).json({ message: "All fields required" });

    const otp = Math.floor(100000 + Math.random() * 900000);
    otpStore[email] = { otp, expiresAt: Date.now() + 10 * 60 * 1000 }; // valid for 10 min

    const mailOptions = {
      from: process.env.SMTP_USER,
      to: email,
      subject: "PTU PhD Portal - Password Reset OTP",
      html: `
        <h3>PTU PhD Portal Password Reset</h3>
        <p>Dear ${username},</p>
        <p>Your OTP for resetting your password is: <strong>${otp}</strong></p>
        <p>This OTP is valid for 10 minutes.</p>
      `,
    };

    await transporter.sendMail(mailOptions);
    console.log("✅ OTP sent to:", email, "=>", otp);
    res.status(200).json({ message: "OTP sent successfully to your email" });
  } catch (error) {
    console.error("❌ Error:", error);
    res.status(500).json({ message: "Error sending OTP", error: error.message });
  }
});

// ✅ Upload documents / grades
console.log('Registering upload-docs endpoint');
app.post('/api/scholar/upload-docs', (req, res) => {
  res.status(410).json({
    error: 'This coursework upload endpoint is retired. Submit RAC-confirmed results through /api/scholar/coursework/submit.'
  });
});

if(upload){
  console.log('Registering retired upload-with-files endpoint');
  app.post('/api/scholar/upload-with-files', (req, res) => {
    res.status(410).json({
      error: 'This coursework upload endpoint is retired. Submit RAC-confirmed results through /api/scholar/coursework/submit.'
    });
  });
}

// ✅ Get latest grades for scholar
app.get('/api/scholar/grades/:username', (req, res) => {
  const username = req.params.username;
  console.log('Fetching grades for username:', username);
  const sql = `SELECT * FROM scholar_grades WHERE scholar_username=? ORDER BY created_at DESC LIMIT 1`;
  console.log('Executing SQL:', sql, 'with param:', username);
  db.get(sql, [username], (err,row)=>{
    console.log('db.get callback, err:', err, 'row:', row);
    if(err) return res.status(500).json({ message:'DB error', error: err.message });
    if(!row) return res.status(404).json({ message: 'No grades found' });
    res.json(row);
  });
});

// ✅ 9. Verify OTP route
app.post("/api/verify-otp", (req, res) => {
  const { email, otp } = req.body;

  if (!otpStore[email])
    return res.status(400).json({ message: "No OTP found for this email" });

  const record = otpStore[email];
  if (Date.now() > record.expiresAt)
    return res.status(400).json({ message: "OTP expired" });

  if (parseInt(otp) !== record.otp)
    return res.status(400).json({ message: "Invalid OTP" });

  delete otpStore[email];
  res.status(200).json({ message: "OTP verified successfully" });
});

// ✅ 10. Reset Password route (optional)
app.post("/api/reset-password", (req, res) => {
  const { email, newPassword } = req.body;
  if (!email || !newPassword)
    return res.status(400).json({ message: "Missing fields" });

  console.log(`🔒 Password reset for: ${email} → ${newPassword}`);
  res.status(200).json({ message: "Password reset successful" });
});

// ✅ 11. Scholar Upload Endpoints
// GET endpoint to fetch department uploads
app.get("/api/scholar/uploads", (req, res) => {
  const { dept } = req.query;
  if (!dept) {
    return res.status(400).json({ error: "Department parameter required" });
  }

  db.all(
    `SELECT id, scholar_username, scholar_name, regNo, programme,
            cgpa,
            subject1_dept, subject1_name, subject1_marks, subject1_grade,
            subject2_dept, subject2_name, subject2_marks, subject2_grade,
            subject3_dept, subject3_name, subject3_marks, subject3_grade,
            subject4_dept, subject4_name, subject4_marks, subject4_grade
     FROM scholar_grades 
     WHERE main_dept = ?`,
    [dept],
    (err, rows) => {
      if (err) {
        console.error("Database error:", err);
        return res.status(500).json({ error: "Database error: " + err.message });
      }

      const uploads = rows.map((row) => ({
        id: row.id,
        scholarName: row.scholar_name,
        regNo: row.regNo,
        programme: row.programme,
        cgpa: row.cgpa,
        courseworks: [
          {
            idx: 1,
            dept: row.subject1_dept,
            sname: row.subject1_name,
            marks: row.subject1_marks,
            grade: row.subject1_grade,
          },
          {
            idx: 2,
            dept: row.subject2_dept,
            sname: row.subject2_name,
            marks: row.subject2_marks,
            grade: row.subject2_grade,
          },
          {
            idx: 3,
            dept: row.subject3_dept,
            sname: row.subject3_name,
            marks: row.subject3_marks,
            grade: row.subject3_grade,
          },
          {
            idx: 4,
            dept: row.subject4_dept,
            sname: row.subject4_name,
            marks: row.subject4_marks,
            grade: row.subject4_grade,
          },
        ],
      }));

      res.json({ uploads });
    }
  );
});

// POST endpoint to update coursework grades
app.post("/api/scholar/edit-upload", (req, res) => {
  const { id, courseworks } = req.body;

  if (!id || !courseworks || !Array.isArray(courseworks)) {
    return res.status(400).json({ error: "Invalid request format" });
  }

  if (courseworks.length !== 4) {
    return res.status(400).json({ error: "Exactly 4 courseworks required" });
  }

  const updateFields = [];
  const params = [];

  courseworks.forEach((cw, i) => {
    const idx = i + 1;
    updateFields.push(
      `subject${idx}_marks = ?, subject${idx}_grade = ?`
    );
    params.push(cw.marks, cw.grade);
  });

  params.push(id);

  const updateQuery = `UPDATE scholar_grades SET ${updateFields.join(
    ", "
  )} WHERE id = ?`;

  db.run(updateQuery, params, (err) => {
    if (err) {
      console.error("Update error:", err);
      return res.status(500).json({ error: "Failed to update grades: " + err.message });
    }

    res.json({ message: "Grades updated successfully" });
  });
});

// ✅ 12. Initialize database then start server
function runDatabase(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve(this);
    });
  });
}

async function ensureDepartmentApplicationIdColumn() {
  try {
    await runDatabase(
      "ALTER TABLE scholars ADD COLUMN department_application_id TEXT"
    );
  } catch (error) {
    if (!/duplicate column name/i.test(error.message)) throw error;
  }
}

async function ensureCourseworkRegistrationCreditColumns() {
  for (const index of [1, 2, 3, 4]) {
    try {
      await runDatabase(
        `ALTER TABLE scholar_coursework_registrations ADD COLUMN coursework_${index}_credits REAL`
      );
    } catch (error) {
      if (!/duplicate column name/i.test(error.message)) throw error;
    }
  }
}

async function startServer() {
  try {
    await dbInit.initializeDatabase();
    await ensureDepartmentApplicationIdColumn();
    await ensureCourseworkRegistrationCreditColumns();
    await runDatabase(`CREATE TABLE IF NOT EXISTS rac_signature_workflows (
      submission_id INTEGER PRIMARY KEY,
      supervisor_username TEXT NOT NULL,
      internal_emails TEXT NOT NULL,
      external_emails TEXT NOT NULL,
      supervisor_emails TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING_INTERNAL',
      internal_signature_file TEXT,
      internal_signed_at DATETIME,
      external_signature_file TEXT,
      external_signed_at DATETIME,
      supervisor_signature_file TEXT,
      supervisor_signed_at DATETIME,
      director_verified_by TEXT,
      director_verified_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(submission_id) REFERENCES rac_submissions(id)
    )`);
    for (const [column, type] of [
      ['director_verified_by', 'TEXT'],
      ['director_verified_at', 'DATETIME']
    ]) {
      try {
        await runDatabase(`ALTER TABLE rac_signature_workflows ADD COLUMN ${column} ${type}`);
      } catch (error) {
        if (!/duplicate column name/i.test(error.message)) throw error;
      }
    }
    await runDatabase(
      `UPDATE rac_signature_workflows
       SET status = 'PENDING_DIRECTOR', updated_at = CURRENT_TIMESTAMP
       WHERE status = 'COMPLETED'
         AND supervisor_signed_at IS NOT NULL
         AND director_verified_at IS NULL`
    );
    const signatureWorkflows = await new Promise((resolve, reject) => {
      supervisorController.initializeRacSignatureWorkflows((error, result) => {
        if (error) reject(error);
        else resolve(result);
      });
    });
    if (signatureWorkflows.created) {
      console.log(`Created ${signatureWorkflows.created} RAC signature workflow(s) for existing confirmations.`);
    }
    await runDatabase(`CREATE TABLE IF NOT EXISTS rac_coursework_submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rac_submission_id INTEGER NOT NULL UNIQUE,
      scholar_username TEXT NOT NULL,
      supervisor_username TEXT NOT NULL,
      department TEXT NOT NULL,
      exam_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING_SUPERVISOR_REVIEW',
      fees_status TEXT NOT NULL DEFAULT 'paid',
      fee_receipt_file TEXT,
      publication_1_file TEXT,
      publication_2_file TEXT,
      supervisor_notes TEXT,
      revision_notes TEXT,
      submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      reviewed_at DATETIME,
      reviewed_by TEXT,
      scrutinizer_notes TEXT,
      scrutinizer_reviewed_at DATETIME,
      scrutinizer_reviewed_by TEXT,
      hod_notes TEXT,
      hod_reviewed_at DATETIME,
      hod_reviewed_by TEXT
    )`);
    for (const [column, type] of [
      ['fees_status', "TEXT NOT NULL DEFAULT 'paid'"],
      ['fee_receipt_file', 'TEXT'],
      ['publication_1_file', 'TEXT'],
      ['publication_2_file', 'TEXT'],
      ['revision_notes', 'TEXT'],
      ['scrutinizer_notes', 'TEXT'],
      ['scrutinizer_reviewed_at', 'DATETIME'],
      ['scrutinizer_reviewed_by', 'TEXT'],
      ['hod_notes', 'TEXT'],
      ['hod_reviewed_at', 'DATETIME'],
      ['hod_reviewed_by', 'TEXT']
    ]) {
      try {
        await runDatabase(`ALTER TABLE rac_coursework_submissions ADD COLUMN ${column} ${type}`);
      } catch (error) {
        if (!/duplicate column name/i.test(error.message)) throw error;
      }
    }
    await runDatabase(
      `UPDATE rac_coursework_submissions
       SET status = 'PENDING_DEPARTMENT_SCRUTINY'
       WHERE status = 'APPROVED'`
    );
    await runDatabase(`CREATE TABLE IF NOT EXISTS rac_coursework_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      submission_id INTEGER NOT NULL,
      course_index INTEGER NOT NULL,
      department TEXT NOT NULL,
      course_code TEXT NOT NULL,
      course_name TEXT NOT NULL,
      credits REAL NOT NULL,
      marks REAL NOT NULL,
      grade TEXT NOT NULL,
      exam_year INTEGER NOT NULL,
      mark_file TEXT NOT NULL,
      UNIQUE(submission_id, course_index),
      FOREIGN KEY(submission_id) REFERENCES rac_coursework_submissions(id) ON DELETE CASCADE
    )`);
    await runDatabase(`CREATE TABLE IF NOT EXISTS coursework_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipient_username TEXT NOT NULL,
      notification_type TEXT NOT NULL,
      reference_id INTEGER NOT NULL,
      department TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      read_at DATETIME,
      UNIQUE(recipient_username, notification_type, reference_id)
    )`);
    
    // Insert default users if not already present
    const defaultUsers = [
      { username: 'supervisor_it_1', password: 'ptu123', role: 'supervisor', department: 'IT', full_name: 'IT Supervisor 1' },
      { username: 'supervisor_cse_1', password: 'ptu123', role: 'supervisor', department: 'CSE', full_name: 'CSE Supervisor 1' },
      { username: 'supervisor_it', password: 'ptu123', role: 'supervisor', department: 'IT', full_name: 'IT Supervisor' },
      { username: 'supervisor_cse', password: 'ptu123', role: 'supervisor', department: 'CSE', full_name: 'CSE Supervisor' },
      { username: 'internal_expert_1', password: 'ptu123', role: 'committee', department: null, full_name: 'Internal Expert 1' },
      { username: 'internal_expert_2', password: 'ptu123', role: 'committee', department: null, full_name: 'Internal Expert 2' },
      { username: 'external_expert_1', password: 'ptu123', role: 'committee', department: null, full_name: 'External Expert 1' },
      { username: 'external_expert_2', password: 'ptu123', role: 'committee', department: null, full_name: 'External Expert 2' },
      { username: 'hod_chairman', password: 'ptu123', role: 'committee', department: null, full_name: 'HOD/Chairman' },
      { username: 'qec_it', password: 'ptu123', role: 'qec_scrutinizer', department: 'IT', full_name: 'QEC Scrutinizer IT' },
      { username: 'qec_cse', password: 'ptu123', role: 'qec_scrutinizer', department: 'CSE', full_name: 'QEC Scrutinizer CSE' },
      { username: 'supervisor_ece', password: 'ptu123', role: 'supervisor', department: 'ECE', full_name: 'ECE Supervisor' },
      { username: 'supervisor_eee', password: 'ptu123', role: 'supervisor', department: 'EEE', full_name: 'EEE Supervisor' },
      { username: 'supervisor_eie', password: 'ptu123', role: 'supervisor', department: 'EIE', full_name: 'EIE Supervisor' },
      { username: 'supervisor_mechatronics', password: 'ptu123', role: 'supervisor', department: 'MECHATRONICS', full_name: 'Mechatronics Supervisor' },
      { username: 'supervisor_mechanical', password: 'ptu123', role: 'supervisor', department: 'MECHANICAL', full_name: 'Mechanical Supervisor' },
      { username: 'supervisor_civil', password: 'ptu123', role: 'supervisor', department: 'CIVIL', full_name: 'Civil Supervisor' },
      { username: 'supervisor_chemical', password: 'ptu123', role: 'supervisor', department: 'CHEMICAL', full_name: 'Chemical Supervisor' },
      { username: 'qec_ece', password: 'ptu123', role: 'qec_scrutinizer', department: 'ECE', full_name: 'QEC Scrutinizer ECE' },
      { username: 'associate_dean_it', password: 'ptu123', role: 'associate_dean', department: 'IT', full_name: 'Associate Dean IT' },
      { username: 'associate_dean_cse', password: 'ptu123', role: 'associate_dean', department: 'CSE', full_name: 'Associate Dean CSE' },
      { username: 'qec_eee', password: 'ptu123', role: 'qec_scrutinizer', department: 'EEE', full_name: 'QEC Scrutinizer EEE' },
      { username: 'qec_eie', password: 'ptu123', role: 'qec_scrutinizer', department: 'EIE', full_name: 'QEC Scrutinizer EIE' },
      { username: 'qec_mechatronics', password: 'ptu123', role: 'qec_scrutinizer', department: 'MECHATRONICS', full_name: 'QEC Scrutinizer Mechatronics' },
      { username: 'qec_mechanical', password: 'ptu123', role: 'qec_scrutinizer', department: 'MECHANICAL', full_name: 'QEC Scrutinizer Mechanical' },
      { username: 'qec_civil', password: 'ptu123', role: 'qec_scrutinizer', department: 'CIVIL', full_name: 'QEC Scrutinizer Civil' },
      { username: 'qec_chemical', password: 'ptu123', role: 'qec_scrutinizer', department: 'CHEMICAL', full_name: 'QEC Scrutinizer Chemical' },
      { username: 'scrutinizer_it', password: 'ptu123', role: 'department_scrutinizer', department: 'IT', full_name: 'Department Scrutinizer IT' },
      { username: 'scrutinizer_cse', password: 'ptu123', role: 'department_scrutinizer', department: 'CSE', full_name: 'Department Scrutinizer CSE' },
      { username: 'scrutinizer_ece', password: 'ptu123', role: 'department_scrutinizer', department: 'ECE', full_name: 'Department Scrutinizer ECE' },
      { username: 'scrutinizer_eee', password: 'ptu123', role: 'department_scrutinizer', department: 'EEE', full_name: 'Department Scrutinizer EEE' },
      { username: 'scrutinizer_eie', password: 'ptu123', role: 'department_scrutinizer', department: 'EIE', full_name: 'Department Scrutinizer EIE' },
      { username: 'scrutinizer_mechatronics', password: 'ptu123', role: 'department_scrutinizer', department: 'MECHATRONICS', full_name: 'Department Scrutinizer Mechatronics' },
      { username: 'scrutinizer_mechanical', password: 'ptu123', role: 'department_scrutinizer', department: 'MECHANICAL', full_name: 'Department Scrutinizer Mechanical' },
      { username: 'scrutinizer_civil', password: 'ptu123', role: 'department_scrutinizer', department: 'CIVIL', full_name: 'Department Scrutinizer Civil' },
      { username: 'scrutinizer_chemical', password: 'ptu123', role: 'department_scrutinizer', department: 'CHEMICAL', full_name: 'Department Scrutinizer Chemical' },
      { username: 'hod_it', password: 'ptu123', role: 'department_hod', department: 'IT', full_name: 'HOD IT' },
      { username: 'hod_cse', password: 'ptu123', role: 'department_hod', department: 'CSE', full_name: 'HOD CSE' },
      { username: 'hod_ece', password: 'ptu123', role: 'department_hod', department: 'ECE', full_name: 'HOD ECE' },
      { username: 'hod_eee', password: 'ptu123', role: 'department_hod', department: 'EEE', full_name: 'HOD EEE' },
      { username: 'hod_eie', password: 'ptu123', role: 'department_hod', department: 'EIE', full_name: 'HOD EIE' },
      { username: 'hod_mechatronics', password: 'ptu123', role: 'department_hod', department: 'MECHATRONICS', full_name: 'HOD Mechatronics' },
      { username: 'hod_mechanical', password: 'ptu123', role: 'department_hod', department: 'MECHANICAL', full_name: 'HOD Mechanical' },
      { username: 'hod_civil', password: 'ptu123', role: 'department_hod', department: 'CIVIL', full_name: 'HOD Civil' },
      { username: 'hod_chemical', password: 'ptu123', role: 'department_hod', department: 'CHEMICAL', full_name: 'HOD Chemical' },
      { username: 'associate_dean_ece', password: 'ptu123', role: 'associate_dean', department: 'ECE', full_name: 'Associate Dean ECE' },
      { username: 'associate_dean_eee', password: 'ptu123', role: 'associate_dean', department: 'EEE', full_name: 'Associate Dean EEE' },
      { username: 'associate_dean_eie', password: 'ptu123', role: 'associate_dean', department: 'EIE', full_name: 'Associate Dean EIE' },
      { username: 'associate_dean_mechatronics', password: 'ptu123', role: 'associate_dean', department: 'MECHATRONICS', full_name: 'Associate Dean Mechatronics' },
      { username: 'associate_dean_mechanical', password: 'ptu123', role: 'associate_dean', department: 'MECHANICAL', full_name: 'Associate Dean Mechanical' },
      { username: 'associate_dean_civil', password: 'ptu123', role: 'associate_dean', department: 'CIVIL', full_name: 'Associate Dean Civil' },
      { username: 'associate_dean_chemical', password: 'ptu123', role: 'associate_dean', department: 'CHEMICAL', full_name: 'Associate Dean Chemical' },
      { username: 'faculty_it_1', password: 'ptu123', role: 'faculty', department: 'IT', full_name: 'IT Faculty 1' },
      { username: 'faculty_it_2', password: 'ptu123', role: 'faculty', department: 'IT', full_name: 'IT Faculty 2' },
      { username: 'faculty_cse_1', password: 'ptu123', role: 'faculty', department: 'CSE', full_name: 'CSE Faculty 1' },
      { username: 'faculty_cse_2', password: 'ptu123', role: 'faculty', department: 'CSE', full_name: 'CSE Faculty 2' },
      { username: 'faculty_ece_1', password: 'ptu123', role: 'faculty', department: 'ECE', full_name: 'ECE Faculty 1' },
      { username: 'faculty_ece_2', password: 'ptu123', role: 'faculty', department: 'ECE', full_name: 'ECE Faculty 2' },
      { username: 'faculty_eee_1', password: 'ptu123', role: 'faculty', department: 'EEE', full_name: 'EEE Faculty 1' },
      { username: 'faculty_eee_2', password: 'ptu123', role: 'faculty', department: 'EEE', full_name: 'EEE Faculty 2' },
      { username: 'faculty_eie_1', password: 'ptu123', role: 'faculty', department: 'EIE', full_name: 'EIE Faculty 1' },
      { username: 'faculty_eie_2', password: 'ptu123', role: 'faculty', department: 'EIE', full_name: 'EIE Faculty 2' },
      { username: 'faculty_mechatronics_1', password: 'ptu123', role: 'faculty', department: 'MECHATRONICS', full_name: 'Mechatronics Faculty 1' },
      { username: 'faculty_mechatronics_2', password: 'ptu123', role: 'faculty', department: 'MECHATRONICS', full_name: 'Mechatronics Faculty 2' },
      { username: 'faculty_mechanical_1', password: 'ptu123', role: 'faculty', department: 'MECHANICAL', full_name: 'Mechanical Faculty 1' },
      { username: 'faculty_mechanical_2', password: 'ptu123', role: 'faculty', department: 'MECHANICAL', full_name: 'Mechanical Faculty 2' },
      { username: 'faculty_civil_1', password: 'ptu123', role: 'faculty', department: 'CIVIL', full_name: 'Civil Faculty 1' },
      { username: 'faculty_civil_2', password: 'ptu123', role: 'faculty', department: 'CIVIL', full_name: 'Civil Faculty 2' },
      { username: 'faculty_chemical_1', password: 'ptu123', role: 'faculty', department: 'CHEMICAL', full_name: 'Chemical Faculty 1' },
      { username: 'faculty_chemical_2', password: 'ptu123', role: 'faculty', department: 'CHEMICAL', full_name: 'Chemical Faculty 2' },
      { username: 'admin1', password: 'ptu123', role: 'admin', department: null, full_name: 'Administrator' },
      { username: 'research_director', password: 'ptu123', role: 'research_director', department: null, full_name: 'Research Director' }
    ];

    await Promise.all(defaultUsers.map(user =>
      runDatabase(
        'INSERT OR IGNORE INTO users (username, password, role, department, full_name) VALUES (?, ?, ?, ?, ?)',
        [user.username, user.password, user.role, user.department, user.full_name]
      )
    ));
    const candidateSourceSync = await syncEligibleCandidatesFromMongo({
     localDatabase: db
    });
    console.log(
     `Fetched ${candidateSourceSync.candidates} candidates from ${candidateSourceSync.collections} feci department collections.`
    );
    const { syncEligibleCandidateAccounts } = require("./services/eligible-candidate-accounts");
    const candidateSync = await syncEligibleCandidateAccounts(db, "ptu123");

    console.log(
      `Tables initialized; synchronized ${candidateSync.profiles} eligible-candidate profiles across ${candidateSync.accounts} scholar accounts.`
    );
    
    // Mount routes AFTER database is initialized
    app.use('/api/auth', authRoutes);
    console.log('Mounting supervisor routes...');
    console.log('Supervisor routes type:', typeof supervisorRoutes);
    app.use('/api/supervisor', supervisorRoutes);
    app.use('/api/scholar', scholarRoutes);

    app.use('/api/committee', committeeRoutes);
    app.use('/api/admin', adminRoutes);

    // serve frontend static files from the frontend folder (AFTER API routes)
    const frontendPath = path.join(__dirname, '..', 'frontend');
    app.use(express.static(frontendPath));
    app.get('/', (req, res) => {
      res.sendFile(path.join(frontendPath, 'index.html'));
    });
    app.get('/sso', (req, res) => {
      res.sendFile(path.join(frontendPath, 'sso.html'));
    });
    
    app.listen(PORT, HOST, () => {
      console.log(`✅ Server running at http://localhost:${PORT}`);
      const lanAddresses = [];
      for (const network of Object.values(os.networkInterfaces())) {
        for (const address of network || []) {
          if (
            !address.internal &&
            (address.family === 'IPv4' || address.family === 4) &&
            !address.address.startsWith('169.254.')
          ) {
            lanAddresses.push(address.address);
          }
        }
      }

      for (const address of new Set(lanAddresses)) {
        console.log(`LAN access: http://${address}:${PORT}`);
      }
      if (lanAddresses.length === 0) {
        console.log('No LAN IPv4 address found; connect both devices to the same network.');
      }
    });
  } catch (err) {
    console.error("Failed to initialize database:", err);
    process.exit(1);
  }
}

startServer();
