const db = require("../config/db");
const path = require("path");
const fs = require("fs");

/* ================================
   HELPER
================================ */

function normalizeDepartment(department) {
    if (!department || typeof department !== 'string') return '';
    return department.trim().toLowerCase().replace(/\s+/g, '_');
}

function extractScholarNumber(username) {
    if (!username || typeof username !== 'string') return '1';
    const match = username.match(/scholar(\d+)/i);
    return match ? match[1] : '1';
}

function assignGuideUsername(username, department, guide_username) {
    const normalizedDept = normalizeDepartment(department);
    if (!normalizedDept) return guide_username || '';

    const scholarNum = extractScholarNumber(username);
    const defaultGuide = `supervisor_${normalizedDept}_${scholarNum}`;
    if (guide_username && typeof guide_username === 'string') {
        const normalizedGuide = guide_username.trim().toLowerCase();
        if (normalizedGuide.startsWith(`supervisor_${normalizedDept}_`)) {
            return normalizedGuide;
        }
    }
    return defaultGuide;
}

exports.assignGuideUsername = assignGuideUsername;

/* ================================
   GET SCHOLAR PROFILE
================================ */

exports.getScholarProfile = (req, res) => {
    const { username } = req.params;
    
    db.get(
        `SELECT * FROM scholars WHERE username = ?`,
        [username],
        (err, row) => {
            if (err) {
                return res.status(500).json({ error: "Database error", details: err.message });
            }
            if (!row) {
                return res.status(404).json({ error: "Scholar profile not found" });
            }
            
            // Fetch registered courseworks if available
            db.get(
                `SELECT * FROM scholar_coursework_registrations WHERE scholar_username = ?`,
                [username],
                (regErr, registration) => {
                    if (!regErr && registration) {
                        // Add coursework data to the profile response
                        row.course_1 = registration.coursework_1_subject_id;
                        row.course_1_name = registration.coursework_1_subject;
                        row.course_2 = registration.coursework_2_subject_id;
                        row.course_2_name = registration.coursework_2_subject;
                        row.course_3 = registration.coursework_3_subject_id;
                        row.course_3_name = registration.coursework_3_subject;
                        row.course_4 = registration.coursework_4_subject_id;
                        row.course_4_name = registration.coursework_4_subject;
                        row.registered_broad_area = registration.broad_area;
                    }
                    db.get(
                        `SELECT rac.id, rac.registration_number, rac.supervisor_username,
                                rac.supervisor_name, rac.supervisor_department AS department,
                                rac.broad_area, rac.selected_parent_rac, rac.selected_other_rac,
                                rac.programme, rac.course_semester_3, rac.course_semester_4,
                                rac.mom_file, rac.course_code_1, rac.course_subject_1,
                                rac.course_code_2, rac.course_subject_2,
                                rac.course_code_3, rac.course_subject_3,
                                rac.course_code_4, rac.course_subject_4,
                                rac.course_credit_1, rac.course_credit_2,
                                rac.course_credit_3, rac.course_credit_4,
                                rac.confirmation_submitted_at
                         FROM rac_submissions rac
                         JOIN rac_signature_workflows workflow
                           ON workflow.submission_id = rac.id
                          AND workflow.status = 'COMPLETED'
                          AND workflow.director_verified_at IS NOT NULL
                         WHERE rac.status = 'COMPLETED'
                           AND rac.selected_parent_rac IS NOT NULL
                           AND rac.selected_other_rac IS NOT NULL
                           AND LOWER(TRIM(rac.scholar_name)) = LOWER(TRIM(?))
                           AND (rac.registration_number = ? OR rac.registration_number IS NULL)
                         ORDER BY CASE
                                    WHEN rac.confirmation_submitted_at IS NOT NULL AND rac.mom_file IS NOT NULL THEN 0
                                    ELSE 1
                                  END,
                                  rac.director_verified_at DESC, rac.id DESC
                         LIMIT 1`,
                        [row.full_name, row.registration_number],
                        (racErr, racConfirmation) => {
                            if (racErr) {
                                return res.status(500).json({ error: "Could not load confirmed RAC details", details: racErr.message });
                            }
                            row.rac_confirmation = racConfirmation || null;
                            if (racConfirmation?.programme) row.programme = racConfirmation.programme;
                            res.json(row);
                        }
                    );
                }
            );
        }
    );
};

/* ================================
   UPDATE SCHOLAR PROFILE
================================ */

exports.updateScholarProfile = (req, res) => {
    const { username, full_name, registration_number, department, programme, broad_area, research_title, guide_username } = req.body;
    
    if (!username) {
        return res.status(400).json({ error: "Username required" });
    }

    const assignedGuide = assignGuideUsername(username, department, guide_username);
    
    db.run(
        `UPDATE scholars SET 
         full_name = ?, 
         registration_number = ?, 
         department = ?, 
         programme = ?, 
         broad_area = ?, 
         research_title = ?, 
         guide_username = ? 
         WHERE username = ?`,
        [full_name, registration_number, department, programme, broad_area, research_title, assignedGuide, username],
        function(err) {
            if (err) {
                return res.status(500).json({ error: "Update failed", details: err.message });
            }
            res.json({ message: "Scholar profile updated successfully", guide_username: assignedGuide });
        }
    );
};

/* ================================
   CREATE/INSERT OR UPDATE SCHOLAR PROFILE
================================ */

exports.createScholarProfile = (req, res) => {
    const { username, full_name, registration_number, department, programme, broad_area, research_title, guide_username } = req.body;
    
    if (!username) {
        return res.status(400).json({ error: "Username required" });
    }

    const assignedGuide = assignGuideUsername(username, department, guide_username);
    
    // First check if profile exists
    db.get(
        `SELECT id FROM scholars WHERE username = ?`,
        [username],
        (err, row) => {
            if (err) {
                return res.status(500).json({ error: "Database error", details: err.message });
            }
            
            if (row) {
                // Profile exists - update it
                db.run(
                    `UPDATE scholars SET 
                     full_name = ?, 
                     registration_number = ?, 
                     department = ?, 
                     programme = ?, 
                     broad_area = ?, 
                     research_title = ?, 
                     guide_username = ? 
                     WHERE username = ?`,
                    [full_name, registration_number, department, programme, broad_area, research_title, assignedGuide, username],
                    function(err) {
                        if (err) {
                            return res.status(500).json({ error: "Update failed", details: err.message });
                        }
                        res.json({ message: "Scholar profile updated successfully", guide_username: assignedGuide });
                    }
                );
            } else {
                // Profile doesn't exist - create it
                db.run(
                    `INSERT INTO scholars (username, full_name, registration_number, department, programme, broad_area, research_title, guide_username) 
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                    [username, full_name, registration_number, department, programme, broad_area, research_title, assignedGuide],
                    function(err) {
                        if (err) {
                            return res.status(500).json({ error: "Creation failed", details: err.message });
                        }
                        res.json({ message: "Scholar profile created successfully", scholar_id: this.lastID, guide_username: assignedGuide });
                    }
                );
            }
        }
    );
};

/* ================================
   UPLOAD DOCUMENT
================================ */

exports.uploadDocument = (req, res) => {
    const { scholar_username, guide_username, document_type } = req.body;
    
    if (!req.file) {
        return res.status(400).json({ error: "No file uploaded" });
    }
    
    if (!scholar_username || !guide_username) {
        return res.status(400).json({ error: "Scholar username and guide username required" });
    }
    
    const document_name = req.file.originalname;
    const document_path = req.file.path.replace(/\\/g, '/');
    const file_size = `${(req.file.size / 1024).toFixed(2)} KB`;
    
    db.run(
        `INSERT INTO scholar_documents (scholar_username, guide_username, document_name, document_path, document_type, file_size) 
         VALUES (?, ?, ?, ?, ?, ?)`,
        [scholar_username, guide_username, document_name, document_path, document_type || 'general', file_size],
        function(err) {
            if (err) {
                return res.status(500).json({ error: "Document upload failed", details: err.message });
            }
            res.json({ 
                message: "Document uploaded successfully",
                document_id: this.lastID,
                document_info: {
                    name: document_name,
                    path: document_path,
                    type: document_type,
                    size: file_size
                }
            });
        }
    );
};

/* ================================
   GET SCHOLAR DOCUMENTS (By Scholar Username)
================================ */

exports.getScholarDocuments = (req, res) => {
    const { scholar_username } = req.params;
    
    db.all(
        `SELECT * FROM scholar_documents WHERE scholar_username = ? ORDER BY uploaded_at DESC`,
        [scholar_username],
        (err, rows) => {
            if (err) {
                return res.status(500).json({ error: "Database error", details: err.message });
            }
            res.json(rows || []);
        }
    );
};

/* ================================
   GET DOCUMENTS FOR GUIDE (Only documents where guide is assigned)
================================ */

exports.getGuideDocuments = (req, res) => {
    const { guide_username } = req.params;
    
    db.all(
        `SELECT sd.*, s.full_name, s.registration_number, s.department, s.programme, s.broad_area, s.research_title
         FROM scholar_documents sd
         JOIN scholars s ON sd.scholar_username = s.username
         WHERE sd.guide_username = ?
         ORDER BY sd.uploaded_at DESC`,
        [guide_username],
        (err, rows) => {
            if (err) {
                return res.status(500).json({ error: "Database error", details: err.message });
            }
            res.json(rows || []);
        }
    );
};

/* ================================
   GET GUIDE'S SCHOLARS (Only scholars assigned to this guide)
================================ */

exports.getGuideScholars = (req, res) => {
    const { guide_username } = req.params;
    
    db.all(
        `SELECT * FROM scholars WHERE guide_username = ? ORDER BY full_name ASC`,
        [guide_username],
        (err, rows) => {
            if (err) {
                return res.status(500).json({ error: "Database error", details: err.message });
            }
            res.json(rows || []);
        }
    );
};

/* ================================
   GET SUPERVISOR'S DEPARTMENT SCHOLARS (Based on department, not just guide)
================================ */

exports.getDepartmentScholars = (req, res) => {
    const { department } = req.params;
    
    db.all(
        `SELECT * FROM scholars WHERE UPPER(department) = UPPER(?) ORDER BY full_name ASC`,
        [department],
        (err, rows) => {
            if (err) {
                return res.status(500).json({ error: "Database error", details: err.message });
            }
            res.json({ scholars: rows || [] });
        }
    );
};

exports.getAllScholars = (req, res) => {
    db.all(
        `SELECT
            COALESCE(scholars.username, 'rac_submission_' || rac.id) AS username,
            COALESCE(scholars.full_name, rac.scholar_name) AS full_name,
            scholars.registration_number,
            scholars.programme,
            scholars.research_title,
            scholars.average_marks,
            scholars.interview_status,
            scholars.dc_status,
            scholars.coursework_status,
            scholars.overall_status,
            rac.scholar_name AS rac_scholar_name,
            rac.supervisor_department AS department,
            rac.supervisor_department AS rac_department,
            rac.broad_area,
            rac.broad_area AS rac_broad_area,
            rac.supervisor_name AS rac_supervisor_name,
            rac.co_supervisor_name,
            rac.co_supervisor_institute,
            rac.co_supervisor_designation,
            rac.selected_parent_rac AS internal_rac_member,
            rac.selected_other_rac AS external_rac_member,
            rac.selected_by AS rac_selected_by,
            rac.selected_at AS rac_selected_at,
            rac.submitted_at AS rac_submitted_at,
            rac.confirmation_submitted_at,
            rac.status AS rac_status,
            rac.course_code_1 AS rac_course_code_1,
            rac.course_subject_1 AS rac_course_subject_1,
            rac.course_code_2 AS rac_course_code_2,
            rac.course_subject_2 AS rac_course_subject_2,
            rac.course_code_3 AS rac_course_code_3,
            rac.course_subject_3 AS rac_course_subject_3,
            rac.course_code_4 AS rac_course_code_4,
            rac.course_subject_4 AS rac_course_subject_4
         FROM rac_submissions rac
         LEFT JOIN scholars ON LOWER(TRIM(scholars.full_name)) = LOWER(TRIM(rac.scholar_name))
         WHERE rac.status = 'COMPLETED'
         ORDER BY rac.supervisor_department ASC, rac.scholar_name ASC, rac.selected_at DESC`,
        [],
        (err, rows) => {
            if (err) {
                return res.status(500).json({ error: "Database error", details: err.message });
            }
            res.json({ scholars: rows || [] });
        }
    );
};

/* ================================
   DELETE DOCUMENT
================================ */

exports.deleteDocument = (req, res) => {
    const { document_id } = req.params;
    
    // First, get the document to delete the file
    db.get(
        `SELECT document_path FROM scholar_documents WHERE id = ?`,
        [document_id],
        (err, row) => {
            if (err || !row) {
                return res.status(400).json({ error: "Document not found" });
            }
            
            // Delete files
            const filePath = path.join(__dirname, '../../', row.document_path);
            fs.unlink(filePath, (err) => {
                if (err) console.log("File deletion error:", err);
            });
            
            // Delete database record
            db.run(
                `DELETE FROM scholar_documents WHERE id = ?`,
                [document_id],
                function(err) {
                    if (err) {
                        return res.status(500).json({ error: "Delete failed" });
                    }
                    res.json({ message: "Document deleted successfully" });
                }
            );
        }
    );
};

/* ================================
   GET GUIDE'S SCHOLAR PROFILE AND DOCUMENTS
================================ */

exports.getGuideScholarDetail = (req, res) => {
    const { guide_username, scholar_username } = req.params;
    
    // Check if this scholar is assigned to this guide
    db.get(
        `SELECT * FROM scholars WHERE username = ? AND guide_username = ?`,
        [scholar_username, guide_username],
        (err, scholar) => {
            if (err) {
                return res.status(500).json({ error: "Database error" });
            }
            if (!scholar) {
                return res.status(403).json({ error: "Not authorized to view this scholar" });
            }
            
            // Get scholar's documents
            db.all(
                `SELECT * FROM scholar_documents WHERE scholar_username = ? AND guide_username = ?`,
                [scholar_username, guide_username],
                (err, documents) => {
                    if (err) {
                        return res.status(500).json({ error: "Database error" });
                    }
                    
                    res.json({
                        scholar: scholar,
                        documents: documents || []
                    });
                }
            );
        }
    );
};
