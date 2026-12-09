const sqlite3 = require("sqlite3").verbose();
const path = require("path");

const db = new sqlite3.Database(path.join(__dirname, "database.db"), (err) => {
    if (err) console.log("DB Error", err);
    else console.log("database.db created successfully");
});

// Function to initialize database with proper synchronization
function initializeDatabase() {
    return new Promise((resolve, reject) => {
        db.run(`CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE,
            password TEXT,
            role TEXT,
            department TEXT,
            full_name TEXT
        )`, function(err) {
            if (err) { reject(err); return; }

            db.run(`CREATE TABLE IF NOT EXISTS scholars (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE,
                full_name TEXT,
                registration_number TEXT,
                department_application_id TEXT,
                department TEXT,
                programme TEXT,
                broad_area TEXT,
                research_title TEXT,
                guide_username TEXT,
                document_status TEXT DEFAULT 'None',
                qec_remark TEXT,
                interview_status TEXT DEFAULT 'None',
                interview_marks_m1 REAL DEFAULT 0,
                interview_marks_m2 REAL DEFAULT 0,
                interview_marks_m3 REAL DEFAULT 0,
                interview_marks_m4 REAL DEFAULT 0,
                average_marks REAL DEFAULT 0,
                dc_status TEXT DEFAULT 'None',
                coursework_status TEXT DEFAULT 'None',
                overall_status TEXT DEFAULT 'Initial',
                course_1 TEXT,
                course_2 TEXT,
                course_3 TEXT,
                course_4 TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`, function(err) {
                if (err) { reject(err); return; }

                db.run(`CREATE TABLE IF NOT EXISTS scholar_documents (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    scholar_username TEXT,
                    guide_username TEXT,
                    document_name TEXT,
                    document_path TEXT,
                    document_type TEXT,
                    file_size TEXT,
                    uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY(scholar_username) REFERENCES scholars(username)
                )`, function(err) {
                    if (err) { reject(err); return; }

                    db.run(`CREATE TABLE IF NOT EXISTS scholar_coursework_registrations (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        scholar_username TEXT UNIQUE,
                        department TEXT,
                        broad_area TEXT,
                        coursework_1_subject_id TEXT,
                        coursework_1_subject TEXT,
                        coursework_1_faculty TEXT,
                        coursework_1_credits REAL,
                        coursework_2_subject_id TEXT,
                        coursework_2_subject TEXT,
                        coursework_2_faculty TEXT,
                        coursework_2_credits REAL,
                        coursework_3_subject_id TEXT,
                        coursework_3_subject TEXT,
                        coursework_3_faculty TEXT,
                        coursework_3_credits REAL,
                        coursework_4_subject_id TEXT,
                        coursework_4_subject TEXT,
                        coursework_4_faculty TEXT,
                        coursework_4_credits REAL,
                        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                    )`, function(err) {
                        if (err) { reject(err); return; }

                        db.run(`CREATE TABLE IF NOT EXISTS exam_confirmation (
                            id INTEGER PRIMARY KEY AUTOINCREMENT,
                            scholar_username TEXT,
                            exam_title TEXT,
                            subject TEXT,
                            supervisor_status TEXT DEFAULT 'PENDING',
                            committee_status TEXT DEFAULT 'PENDING',
                            admin_status TEXT DEFAULT 'PENDING'
                        )`, function(err) {
                            if (err) { reject(err); return; }

                            db.run(`CREATE TABLE IF NOT EXISTS document_submissions (
                                id INTEGER PRIMARY KEY AUTOINCREMENT,
                                scholar_username TEXT UNIQUE,
                                scholar_name TEXT,
                                registration_no TEXT,
                                programme TEXT,
                                exam_date TEXT,
                                department TEXT,
                                coursework_1_dept TEXT,
                                coursework_1_subject TEXT,
                                coursework_1_marks INTEGER,
                                coursework_1_grade TEXT,
                                coursework_2_dept TEXT,
                                coursework_2_subject TEXT,
                                coursework_2_marks INTEGER,
                                coursework_2_grade TEXT,
                                coursework_3_dept TEXT,
                                coursework_3_subject TEXT,
                                coursework_3_marks INTEGER,
                                coursework_3_grade TEXT,
                                coursework_4_dept TEXT,
                                coursework_4_subject TEXT,
                                coursework_4_marks INTEGER,
                                coursework_4_grade TEXT,
                                document_path TEXT,
                                validation_status TEXT DEFAULT 'Validation pending',
                                eligibility_status TEXT DEFAULT 'Not eligible',
                                qec_validated_by TEXT,
                                qec_notes TEXT,
                                submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                                validated_at DATETIME
                            )`, function(err) {
                                if (err) { reject(err); return; }

                                // Temporarily comment out ALTER TABLE statements
                                /*
                                db.run(`ALTER TABLE scholar_coursework_registrations ADD COLUMN broad_area TEXT`, (err) => {
                                    if (err && !err.message.includes('duplicate column name'))
                                        console.log('Add broad_area error:', err);
                                });
                                db.run(`ALTER TABLE scholar_coursework_registrations ADD COLUMN coursework_1_faculty TEXT`, (err) => {
                                    if (err && !err.message.includes('duplicate column name'))
                                        console.log('Add coursework_1_faculty error:', err);
                                });
                                db.run(`ALTER TABLE scholar_coursework_registrations ADD COLUMN coursework_2_faculty TEXT`, (err) => {
                                    if (err && !err.message.includes('duplicate column name'))
                                        console.log('Add coursework_2_faculty error:', err);
                                });
                                db.run(`ALTER TABLE scholar_coursework_registrations ADD COLUMN coursework_3_faculty TEXT`, (err) => {
                                    if (err && !err.message.includes('duplicate column name'))
                                        console.log('Add coursework_3_faculty error:', err);
                                });
                                db.run(`ALTER TABLE scholar_coursework_registrations ADD COLUMN coursework_4_faculty TEXT`, (err) => {
                                    if (err && !err.message.includes('duplicate column name'))
                                        console.log('Add coursework_4_faculty error:', err);
                                });
                                db.run(`ALTER TABLE scholars ADD COLUMN interview_marks_m3 REAL DEFAULT 0`, (err) => {
                                    if (err && !err.message.includes('duplicate column name'))
                                        console.log('Add interview_marks_m3 error:', err);
                                });
                                db.run(`ALTER TABLE scholars ADD COLUMN interview_marks_m4 REAL DEFAULT 0`, (err) => {
                                    if (err && !err.message.includes('duplicate column name'))
                                        console.log('Add interview_marks_m4 error:', err);
                                });
                                */


                                // Data initialization will be handled by server.js
                                resolve();
                            });
                        });
                    });
                });
            });
        });
    });
}

module.exports = db;
module.exports.initializeDatabase = initializeDatabase;
