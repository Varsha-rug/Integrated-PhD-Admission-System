const db = require("../config/db");
const scholarProfileController = require("./scholarProfileController");
const {
  facultySpecializations,
  getQualifiedRacFaculty,
  normalizeDepartment
} = require("../services/rac-faculty");
const {
  findFacultyByEmail,
  findFacultyIdentifiersByDepartment,
  findFacultyNamesByEmail,
  normalizeFacultyName
} = require("../data/faculty-identifiers");
const {
  findEligibleCandidateByIdentity,
  getEligibleCandidatesByDepartment
} = require("../services/eligible-candidates");
const { getRacAssignmentRole } = require("../services/rac-assignments");
const { getRacCourseworkTopics } = require("../services/rac-coursework-catalog");
const {
  getFacultyEmailsForName,
  getFacultyDepartmentsForName,
  getMissingRacSignatureMembers,
  getRacSignatureStage
} = require("../services/rac-signature-workflow");
const { PDFDocument } = require('pdf-lib');
const { createRacConfirmationPdf } = require('../services/rac-confirmation-pdf');
const { addDirectorVerificationMark } = require('../services/rac-director-verification');
const fs = require('fs');
const path = require('path');

// Get submitted requests
exports.getRequests = (req, res) => {
  const sql = `
    SELECT * FROM exams 
    WHERE supervisor_status='PENDING'
  `;

  db.all(sql, [], (err, rows) => {
    if (err) return res.status(500).json({ error: "Fetch failed" });
    res.json(rows);
  });
};

// Update supervisor status
exports.updateStatus = (req, res) => {
  const { exam_id, action } = req.body; // action = APPROVED / REJECTED

  const sql = `
    UPDATE exams 
    SET supervisor_status=?, status=?
    WHERE id=?
  `;

  const status = action === "APPROVED" ? "SUPERVISOR_APPROVED" : "REJECTED";

  db.run(sql, [action, status, exam_id], function (err) {
    if (err) return res.status(500).json({ error: "Update failed" });
    res.json({ message: "Supervisor decision updated" });
  });
};
/* ================================
   GET SUPERVISOR'S OWN SCHOLARS (Only those assigned as guide)
================================ */

exports.getSupervisorScholars = (req, res) => {
  const { supervisor_username } = req.params;
  
  db.all(
    `SELECT * FROM scholars ORDER BY full_name ASC`,
    [],
    (err, rows) => {
      if (err) return res.status(500).json({ error: "Fetch failed", details: err.message });

      const scholars = (rows || []).map((scholar) => {
        const expectedGuide = scholarProfileController.assignGuideUsername(
          scholar.username,
          scholar.department,
          scholar.guide_username
        );

        if (scholar.guide_username !== expectedGuide) {
          db.run(
            `UPDATE scholars SET guide_username = ? WHERE username = ?`,
            [expectedGuide, scholar.username],
            (updateErr) => {
              if (updateErr) {
                console.error('Failed to update stale guide_username for', scholar.username, updateErr.message);
              }
            }
          );
        }

        return Object.assign({}, scholar, { guide_username: expectedGuide });
      }).filter((scholar) => scholar.guide_username === supervisor_username);

      res.json(scholars);
    }
  );
};

/* ================================
   GET SUPERVISOR'S DEPARTMENT SCHOLARS
================================ */

exports.getDepartmentScholars = (req, res) => {
  const { supervisor_username, department } = req.params;
  
  // First verify supervisor belongs to this department
  db.get(
    `SELECT department FROM users WHERE username = ? AND role = 'supervisor'`,
    [supervisor_username],
    (err, supervisor) => {
      if (err || !supervisor) {
        return res.status(403).json({ error: "Supervisor not found or unauthorized" });
      }
      
      if (supervisor.department !== department) {
        return res.status(403).json({ error: "Not authorized for this department" });
      }
      
      // Get all scholars in this department
      db.all(
        `SELECT * FROM scholars WHERE department = ? ORDER BY full_name ASC`,
        [department],
        (err, rows) => {
          if (err) return res.status(500).json({ error: "Fetch failed" });
          res.json(rows || []);
        }
      );
    }
  );
};

/* ================================
   GET GUIDE'S SCHOLAR DOCUMENTS AND PROFILE
================================ */

exports.getScholarDetail = (req, res) => {
  const { supervisor_username, scholar_username } = req.params;
  
  db.get(
    `SELECT * FROM scholars WHERE username = ?`,
    [scholar_username],
    (err, scholar) => {
      if (err) {
        return res.status(500).json({ error: "Database error" });
      }
      if (!scholar) {
        return res.status(404).json({ error: "Scholar not found" });
      }

      const expectedGuide = scholarProfileController.assignGuideUsername(
        scholar.username,
        scholar.department,
        scholar.guide_username
      );

      const oldGuide = scholar.guide_username || null;
      if (oldGuide !== expectedGuide) {
        db.run(
          `UPDATE scholars SET guide_username = ? WHERE username = ?`,
          [expectedGuide, scholar.username],
          (updateErr) => {
            if (updateErr) {
              console.error('Failed to update stale guide_username for', scholar.username, updateErr.message);
            }
          }
        );

        if (oldGuide) {
          db.run(
            `UPDATE scholar_documents SET guide_username = ? WHERE scholar_username = ? AND guide_username = ?`,
            [expectedGuide, scholar_username, oldGuide],
            (docUpdateErr) => {
              if (docUpdateErr) {
                console.error('Failed to update stale document guide_username for', scholar_username, docUpdateErr.message);
              }
            }
          );
        }
      }

      if (expectedGuide !== supervisor_username) {
        return res.status(403).json({ error: "Not authorized to view this scholar" });
      }
      
      db.all(
        `SELECT * FROM scholar_documents WHERE scholar_username = ? AND guide_username = ? ORDER BY uploaded_at DESC`,
        [scholar_username, expectedGuide],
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

/* ================================
   GET SUPERVISOR'S GUIDE SCHOLARS AND THEIR DOCUMENTS
================================ */

exports.getGuideStudentsWithDocuments = (req, res) => {
  const { supervisor_username } = req.params;
  
  // Get all scholars assigned to this supervisor
  db.all(
    `SELECT s.*, 
            COUNT(sd.id) as document_count
     FROM scholars s
     LEFT JOIN scholar_documents sd ON s.username = sd.scholar_username AND sd.guide_username = ?
     WHERE s.guide_username = ?
     GROUP BY s.username
     ORDER BY s.full_name ASC`,
    [supervisor_username, supervisor_username],
    (err, rows) => {
      if (err) {
        return res.status(500).json({ error: "Fetch failed", details: err.message });
      }
      res.json(rows || []);
    }
  );
};

/* ================================
   VIEW SCHOLAR CARD (Full Profile + Documents for Guide Only)
================================ */

exports.viewScholarCard = (req, res) => {
  const { supervisor_username, scholar_username } = req.params;
  
  db.get(
    `SELECT s.* FROM scholars s WHERE s.username = ?`,
    [scholar_username],
    (err, scholar) => {
      if (err) {
        return res.status(500).json({ error: "Database error" });
      }
      if (!scholar) {
        return res.status(404).json({ error: "Scholar not found" });
      }

      const expectedGuide = scholarProfileController.assignGuideUsername(
        scholar.username,
        scholar.department,
        scholar.guide_username
      );

      const oldGuide = scholar.guide_username || null;
      if (oldGuide !== expectedGuide) {
        db.run(
          `UPDATE scholars SET guide_username = ? WHERE username = ?`,
          [expectedGuide, scholar.username],
          (updateErr) => {
            if (updateErr) {
              console.error('Failed to update stale guide_username for', scholar.username, updateErr.message);
            }
          }
        );

        if (oldGuide) {
          db.run(
            `UPDATE scholar_documents SET guide_username = ? WHERE scholar_username = ? AND guide_username = ?`,
            [expectedGuide, scholar_username, oldGuide],
            (docUpdateErr) => {
              if (docUpdateErr) {
                console.error('Failed to update stale document guide_username for', scholar_username, docUpdateErr.message);
              }
            }
          );
        }
      }

      if (expectedGuide !== supervisor_username) {
        return res.status(403).json({ error: "Unauthorized - You can only view your assigned scholars" });
      }
      
      db.all(
        `SELECT * FROM scholar_documents WHERE scholar_username = ? AND guide_username = ? ORDER BY uploaded_at DESC`,
        [scholar_username, expectedGuide],
        (err, documents) => {
          if (err) {
            return res.status(500).json({ error: "Database error" });
          }
          
          res.json({
            success: true,
            scholar: {
              username: scholar.username,
              full_name: scholar.full_name,
              registration_number: scholar.registration_number,
              department: scholar.department,
              programme: scholar.programme,
              broad_area: scholar.broad_area,
              research_title: scholar.research_title,
              guide_username: expectedGuide
            },
            documents: documents || [],
            message: `Full profile and documents for ${scholar.full_name}`
          });
        }
      );
    }
  );
};

/* ================================
   VERIFY SUPERVISOR DEPARTMENT
================================ */

exports.verifySupervisorDepartment = (req, res) => {
  const { supervisor_username } = req.params;
  
  db.get(
    `SELECT username, full_name, department FROM users WHERE username = ? AND role = 'supervisor'`,
    [supervisor_username],
    (err, supervisor) => {
      if (err || !supervisor) {
        return res.status(404).json({ error: "Supervisor not found" });
      }
      res.json(supervisor);
    }
  );
};

/* ================================
   STEP 7: SUGGEST COURSEWORK
================================ */

exports.suggestCourses = (req, res) => {
  const { username, courses } = req.body; // courses is an array of 4 strings
  if (!username || !Array.isArray(courses)) {
    return res.status(400).json({ error: "Username and courses array required" });
  }

  const sql = `UPDATE scholars SET 
    coursework_status = 'Suggested',
    course_1 = ?, course_2 = ?, course_3 = ?, course_4 = ?
    WHERE username = ?`;

  db.run(sql, [courses[0], courses[1], courses[2], courses[3], username], function(err) {
    if (err) return res.status(500).json({ error: "Failed to suggest courses" });
    res.json({ message: "Coursework suggested successfully", coursework_status: "Suggested" });
  });
};

/* ================================
   GET AVAILABLE COURSES
================================ */

exports.getAvailableCourses = (req, res) => {
  console.log('getAvailableCourses endpoint called');
  const fs = require('fs');
  const path = require('path');

  try {
    const subjectsPath = path.join(__dirname, '../subjects.json');
    console.log('Reading subjects from:', subjectsPath);
    const subjectsData = fs.readFileSync(subjectsPath, 'utf8');
    const subjects = JSON.parse(subjectsData);
    console.log('Subjects loaded:', subjects.length);

    // Return actual objects with sid and sname for frontend
    res.json(subjects);
  } catch (error) {
    console.error('Error reading subjects.json:', error);
    res.status(500).json({ error: "Failed to load available courses" });
  }
};

const departmentResearchAreas = {
  IT: ['Artificial Intelligence', 'Machine Learning', 'Data Science', 'Cyber Security', 'Internet of Things'],
  CSE: ['Artificial Intelligence', 'Computer Networks', 'Database Systems', 'Software Engineering', 'Cloud Computing'],
  ECE: ['Digital Signal Processing', 'VLSI Design', 'Embedded Systems', 'Communication Systems'],
  EEE: ['Power Systems', 'Power Electronics', 'Electrical Machines', 'Smart Grid Technology'],
  EIE: ['Industrial Instrumentation', 'Control Systems', 'Embedded Systems', 'Process Automation'],
  MECHATRONICS: ['Robotics', 'Automation', 'Embedded Systems', 'Intelligent Manufacturing'],
  MECHANICAL: ['Thermal Engineering', 'Manufacturing', 'Design Engineering', 'Industrial Engineering'],
  CIVIL: ['Structural Engineering', 'Geotechnical Engineering', 'Transportation Engineering', 'Environmental Engineering'],
  CHEMICAL: ['Process Engineering', 'Reaction Engineering', 'Petrochemical Technology', 'Environmental Process Engineering']
};

const facultyDirectory = {
  CSE: [
    'Dr. E. Ilavarasan', 'Dr. K. Vivekanandan', 'Dr. N. Sreenath', 'Dr. R. Manoharan',
    'Dr. F. Sagayaraj Francis', 'Dr. G. Zayaraz', 'Dr. Ka. Selvaradjou', 'Dr. (Mrs.) R. Kalpana',
    'Dr. N. Sivakumar', 'Dr. K. Sathiyamurthy', 'Dr. (Mrs.) V. Akila', 'Dr. (Mrs.) Salini P',
    'Dr. M. Thenmozhi', 'Dr. J. Kumaran @ Kumar', 'Dr. M. Thirumaran'
  ],
  IT: [
    'Dr. V. Geetha', 'Dr. S. Kanmani', 'Dr. M. Ezhilarasan', 'Dr. S. Saraswathi',
    'Dr. Santhi Baskaran', 'Dr. P. Maragathavalli', 'Dr. P. Boobalan', 'Dr. G. Santhi',
    'Dr. V. Govindasamy'
  ],
  ECE: [
    'Dr. V. Saminadan', 'Dr. G. Nagarajan', 'Dr. M. Tamilarasi', 'Dr. Gnanou Florence Sudha',
    'Dr. D. Saraswady', 'Dr. S. Batmavady', 'Dr. G. Sivaradje', 'Dr. E. Srinivasan',
    'Dr. K. Kumar', 'Dr. Malaya Kumar Nath', 'Dr. K. Jayanthi', 'Dr. M. Thachayani'
  ],
  EEE: [
    'Dr. K. Elanseralathan', 'Dr. R. Gnanadass', 'Dr. C. Christopher Asir Rajan',
    'Dr. M. Sudhakaran', 'Dr. K. Ramakrishnan'
  ],
  EIE: [
    'Dr. S. Rajendiran', 'Dr. P. Ramesh Babu', 'Dr. Thirusakthi Murugan', 'Dr. R. Sundaramurthy',
    'Dr. S. Mourougapragash', 'Mrs. M. Amirthavalli', 'Dr. D. Sindhanaiselvi', 'Dr. B. Hema Kumar'
  ],
  CIVIL: [
    'Dr. G. Ramakrishna', 'Dr. G. Gerald Moses', 'Dr. R. Saravanane', 'Dr. V. Murugaiyan',
    'Dr. S. Govindaradjane', 'Dr. G. Vijayakumar', 'Dr. S. Palanivel', 'Dr. S. Eswari',
    'Dr. K. Pandurangan', 'Mr. V. Prabakaran'
  ],
  CHEMICAL: [
    'Dr. G. Chandrasekhar', 'Dr. G. Srinivasan', 'Dr. R. Sridar', 'Dr. K. Priya',
    'Dr. T. Pallavhee', 'Ms. S. Usha'
  ],
  MECHANICAL: ['Dr. Pugazhvadivu M.', 'Dr. G. S. Gunasegarane'],
  MECHATRONICS: ['Dr. R. Elansezhian', 'Dr. G. S. Gunasegarane']
};

const supervisorFacultyOptions = Object.entries(facultyDirectory).flatMap(
  ([department, names]) => names.map((full_name, index) => ({
    username: `supervisor_${department.toLowerCase()}_${index + 1}`,
    full_name,
    department
  }))
);

for (const member of facultySpecializations) {
  if (!supervisorFacultyOptions.some(
    option => option.department === member.department && option.full_name === member.full_name
  )) {
    supervisorFacultyOptions.push({
      username: `supervisor_${member.department.toLowerCase()}_${supervisorFacultyOptions.length + 1}`,
      full_name: member.full_name,
      department: member.department
    });
  }
}

const facultyOptions = facultySpecializations
  .filter(member => getFacultyEmailsForName(member.full_name, member.department).length)
  .map((member, index) => ({
  username: `rac_${member.department.toLowerCase()}_${index + 1}`,
  full_name: member.full_name,
  department: member.department,
  specialization: member.specialization
  }));

function getFacultyForDepartment(department) {
  return supervisorFacultyOptions.filter(
    member =>
      normalizeDepartment(member.department) === normalizeDepartment(department) &&
      getFacultyEmailsForName(member.full_name, member.department).length > 0
  );
}

function getResearchAreasWithMappableRacFaculty(department) {
  return (departmentResearchAreas[normalizeDepartment(department)] || [])
    .filter(area => {
      const qualified = getQualifiedRacFaculty(department, area);
      return qualified.parentFaculty.length >= 3 && qualified.otherFaculty.length >= 3;
    });
}

function getCoursesForResearchArea(department, broadArea) {
  const normalizedDepartment = normalizeDepartment(department);
  const departmentCode = ({
    CIVIL: 'CE',
    CHEMICAL: 'CHE',
    MECHANICAL: 'ME',
    MECHATRONICS: 'MCT'
  })[normalizedDepartment] ||
    String(department || 'GEN').replace(/[^A-Z]/gi, '').slice(0, 3).toUpperCase() || 'GEN';
  const courseTopics = getRacCourseworkTopics();
  const researchAreas = departmentResearchAreas[normalizedDepartment] || [];
  const areaIndex = Math.max(0, researchAreas.findIndex(
    area => String(area).toLowerCase() === String(broadArea || '').toLowerCase()
  ));
  return courseTopics.map(({ topic, credits }, index) => ({
    dept: department,
    sid: `${departmentCode}${String(255 + areaIndex * courseTopics.length + index).padStart(3, '0')}`,
    sname: `${broadArea}: ${topic}`,
    credits,
    grade: 'A'
  }));
}

function getSupervisor(username, callback) {
  db.get(
    `SELECT username, full_name, department FROM users WHERE username = ? AND role = 'supervisor'`,
    [username],
    callback
  );
}

function getRacSignatureRecord(submissionId, callback) {
  db.get(
    `SELECT submission.*,
            COALESCE(submission.programme, (
              SELECT NULLIF(TRIM(scholar.programme), '')
              FROM scholars scholar
              WHERE scholar.registration_number = submission.registration_number
                AND UPPER(TRIM(scholar.department)) = UPPER(TRIM(submission.supervisor_department))
              LIMIT 1
            )) AS resolved_programme,
            workflow.internal_emails, workflow.external_emails,
            workflow.supervisor_emails, workflow.status AS signature_status,
            workflow.supervisor_username AS workflow_supervisor_username
     FROM rac_submissions submission
     JOIN rac_signature_workflows workflow ON workflow.submission_id = submission.id
     WHERE submission.id = ? AND submission.confirmation_submitted_at IS NOT NULL`,
    [submissionId],
    callback
  );
}

exports.getRacOptions = (req, res) => {
  getSupervisor(req.params.supervisor_username, (err, supervisor) => {
    if (err) return res.status(500).json({ error: 'Database error', details: err.message });
    if (!supervisor) return res.status(403).json({ error: 'Supervisor not found or unauthorized' });

    getEligibleCandidatesByDepartment(
      db,
      supervisor.department,
      (candidateErr, eligibleCandidates) => {
        if (candidateErr) {
          return res.status(500).json({
            error: 'Could not load eligible candidates',
            details: candidateErr.message
          });
        }

        const parentFaculty = getFacultyForDepartment(supervisor.department);
        const researchAreas = getResearchAreasWithMappableRacFaculty(supervisor.department);
        const broadArea = String(req.query.broad_area || "").trim();
        if (broadArea && !researchAreas?.some(
          area => area.toLowerCase() === broadArea.toLowerCase()
        )) {
          return res.status(400).json({
            error: "Choose a research area available for the supervisor's department"
          });
        }
        const qualifiedFaculty = broadArea
          ? getQualifiedRacFaculty(supervisor.department, broadArea)
          : { parentFaculty: [], otherFaculty: [] };
        res.json({
          supervisor,
          eligibleCandidates: eligibleCandidates || [],
          researchAreas: researchAreas || [],
          parentFaculty,
          universityFaculty: facultyOptions,
          facultyIdentifiers: findFacultyIdentifiersByDepartment(supervisor.department),
          qualifiedParentFaculty: qualifiedFaculty.parentFaculty,
          qualifiedOtherFaculty: qualifiedFaculty.otherFaculty
        });
      }
    );
  });
};

exports.createRacSubmission = (req, res) => {
  const {
    supervisor_username, supervisor_name, scholar_name, registration_number, gmail_id, broad_area, supervisor_designation,
    co_supervisor_name, co_supervisor_institute, co_supervisor_designation,
    parent_rac1, parent_rac2, parent_rac3, other_rac1, other_rac2, other_rac3
  } = req.body;

  getSupervisor(supervisor_username, (err, supervisor) => {
    if (err) return res.status(500).json({ error: 'Database error', details: err.message });
    if (!supervisor) return res.status(403).json({ error: 'Supervisor not found or unauthorized' });
    const listedPtuEmails = findFacultyIdentifiersByDepartment(supervisor.department)
      .map(faculty => faculty.email.trim().toLowerCase());
    if (!listedPtuEmails.includes(String(gmail_id || '').trim().toLowerCase())) {
      return res.status(400).json({
        error: `Select a listed PTU faculty email ID for the ${supervisor.department} department`
      });
    }

    const parentMembers = [parent_rac1, parent_rac2, parent_rac3].filter(Boolean);
    const otherMembers = [other_rac1, other_rac2, other_rac3].filter(Boolean);
    const knownFacultyNames = new Set(supervisorFacultyOptions.map(member => member.full_name));
    if (!supervisor_name || !scholar_name || !registration_number || !gmail_id || !broad_area || !supervisor_designation ||
        !co_supervisor_name || !co_supervisor_institute || !co_supervisor_designation ||
        parentMembers.length !== 3 || otherMembers.length !== 3) {
      return res.status(400).json({ error: 'All RAC fields are required' });
    }
    if (new Set(parentMembers).size !== 3 || new Set(otherMembers).size !== 3) {
      return res.status(400).json({ error: 'RAC members must be unique within each section' });
    }
    if (new Set([...parentMembers, ...otherMembers]).size !== 6) {
      return res.status(400).json({ error: 'Select six different RAC members' });
    }
    const availableResearchAreas = getResearchAreasWithMappableRacFaculty(supervisor.department);
    if (!availableResearchAreas.some(
      area => area.toLowerCase() === String(broad_area).trim().toLowerCase()
    )) {
      return res.status(400).json({
        error: "Choose a research area with at least three eligible faculty in each RAC group; every nominee must have a configured PTU email ID."
      });
    }
    const qualifiedFaculty = getQualifiedRacFaculty(supervisor.department, broad_area);
    const qualifiedParentNames = new Set(
      qualifiedFaculty.parentFaculty.map(member => member.full_name)
    );
    const qualifiedOtherNames = new Set(
      qualifiedFaculty.otherFaculty.map(member => member.full_name)
    );
    const supervisorFacultyNames = new Set(
      getFacultyForDepartment(supervisor.department).map(member => member.full_name)
    );
    if (parentMembers.some(name => !qualifiedParentNames.has(name)) ||
        otherMembers.some(name => !qualifiedOtherNames.has(name)) ||
        parentMembers.length !== 3 || otherMembers.length !== 3 ||
        !knownFacultyNames.has(supervisor_name) ||
        !supervisorFacultyNames.has(supervisor_name)) {
      return res.status(400).json({
        error: 'Choose three distinct parent-department faculty and three distinct faculty from other departments whose listed specializations match or are explicitly related to the selected research area'
      });
    }

    getEligibleCandidatesByDepartment(
      db,
      supervisor.department,
      (candidateErr, candidates) => {
        if (candidateErr) {
          return res.status(500).json({
            error: 'Could not verify eligible candidate',
            details: candidateErr.message
          });
        }
        const candidate = findEligibleCandidateByIdentity(
          candidates,
          scholar_name,
          registration_number
        );
        if (!candidate) {
          return res.status(400).json({
            error: 'Scholar details must match a candidate in your department source collection'
          });
        }
        if (candidate.is_hod_qualified) {
          return res.status(409).json({
            error: 'This scholar has already been qualified and cannot be registered again'
          });
        }

        const recipient = 'research_director';
        const sql = `INSERT INTO rac_submissions
            (supervisor_username, supervisor_name, supervisor_department, scholar_name, registration_number, gmail_id, broad_area,
             supervisor_designation, co_supervisor_name, co_supervisor_institute, co_supervisor_designation,
             parent_rac1, parent_rac2, parent_rac3, other_rac1, other_rac2, other_rac3, recipient_username, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_DIRECTOR')`;
        db.run(sql, [
          supervisor_username, supervisor_name, supervisor.department, scholar_name.trim(), registration_number.trim(), gmail_id, broad_area,
          supervisor_designation, co_supervisor_name, co_supervisor_institute, co_supervisor_designation,
          parentMembers[0], parentMembers[1], parentMembers[2], otherMembers[0], otherMembers[1], otherMembers[2], recipient
        ], function (insertErr) {
          if (insertErr) return res.status(500).json({ error: 'Could not save RAC submission', details: insertErr.message });
          res.status(201).json({ message: 'RAC submitted to Research Director', id: this.lastID, recipient_username: recipient });
        });
      }
    );
  });
};

function getResearchDirector(username, callback) {
  db.get(
    `SELECT username, full_name FROM users WHERE username = ? AND role = 'research_director'`,
    [username],
    callback
  );
}

exports.getDirectorRacSubmissions = (req, res) => {
  getResearchDirector(req.params.director_username, (err, director) => {
    if (err) return res.status(500).json({ error: 'Database error', details: err.message });
    if (!director) return res.status(403).json({ error: 'Research Director not found or unauthorized' });
    db.all(
      `SELECT rac_submissions.*, dean.username AS associate_dean_username
       FROM rac_submissions
       LEFT JOIN users dean
         ON dean.username = rac_submissions.recipient_username
        AND dean.role = 'associate_dean'
       WHERE (rac_submissions.recipient_username = ? AND rac_submissions.status IN ('PENDING_DIRECTOR', 'PENDING_DIRECTOR_FINAL'))
          OR rac_submissions.status = 'PENDING_ASSOCIATE_DEAN'
       ORDER BY submitted_at DESC`,
      [director.username],
      (listErr, rows) => {
        if (listErr) return res.status(500).json({ error: 'Could not load RAC submissions', details: listErr.message });
        res.json(rows || []);
      }
    );
  });
};

exports.directorReviewRacSubmission = (req, res) => {
  const { director_username, submission_id, decision } = req.body;
  if (!director_username || !submission_id || !['APPROVE_TO_DEAN', 'VERIFY_AND_SEND'].includes(decision)) {
    return res.status(400).json({ error: 'A valid Director action is required' });
  }

  getResearchDirector(director_username, (directorErr, director) => {
    if (directorErr) return res.status(500).json({ error: 'Database error', details: directorErr.message });
    if (!director) return res.status(403).json({ error: 'Research Director not found or unauthorized' });
    db.get(
      `SELECT * FROM rac_submissions WHERE id = ? AND recipient_username = ?`,
      [submission_id, director.username],
      (submissionErr, submission) => {
        if (submissionErr) return res.status(500).json({ error: 'Database error', details: submissionErr.message });
        if (!submission) return res.status(404).json({ error: 'RAC submission not found for this Research Director' });

        if (decision === 'APPROVE_TO_DEAN') {
          if (submission.status !== 'PENDING_DIRECTOR') {
            return res.status(409).json({ error: 'This submission is not awaiting initial Director approval' });
          }
          const deanUsername = `associate_dean_${String(submission.supervisor_department).toLowerCase()}`;
          db.get(
            `SELECT username FROM users WHERE username = ? AND role = 'associate_dean' AND UPPER(department) = UPPER(?)`,
            [deanUsername, submission.supervisor_department],
            (deanErr, dean) => {
              if (deanErr) return res.status(500).json({ error: 'Could not locate the department Associate Dean', details: deanErr.message });
              if (!dean) return res.status(409).json({ error: `No Associate Dean is configured for ${submission.supervisor_department}` });
              db.run(
                `UPDATE rac_submissions
                 SET recipient_username = ?, status = 'PENDING_ASSOCIATE_DEAN', director_verified_by = ?, director_verified_at = CURRENT_TIMESTAMP
                 WHERE id = ? AND status = 'PENDING_DIRECTOR'`,
                [dean.username, director.username, submission_id],
                function (updateErr) {
                  if (updateErr) return res.status(500).json({ error: 'Could not forward RAC to Associate Dean', details: updateErr.message });
                  if (!this.changes) return res.status(409).json({ error: 'RAC submission was already updated' });
                  res.json({ message: 'RAC verified and sent to the department Associate Dean', id: submission_id, recipient_username: dean.username });
                }
              );
            }
          );
          return;
        }

        if (submission.status !== 'PENDING_DIRECTOR_FINAL' ||
            !submission.selected_parent_rac || !submission.selected_other_rac) {
          return res.status(409).json({ error: 'This submission is not awaiting final Director verification' });
        }
        const parentChoices = [submission.parent_rac1, submission.parent_rac2, submission.parent_rac3];
        const otherChoices = [submission.other_rac1, submission.other_rac2, submission.other_rac3];
        if (!parentChoices.includes(submission.selected_parent_rac) ||
            !otherChoices.includes(submission.selected_other_rac) ||
            submission.selected_parent_rac === submission.selected_other_rac) {
          return res.status(409).json({ error: 'Selected RAC members do not match the submitted lists' });
        }
        db.run(
          `UPDATE rac_submissions
           SET status = 'COMPLETED', director_verified_by = ?, director_verified_at = CURRENT_TIMESTAMP
           WHERE id = ? AND recipient_username = ? AND status = 'PENDING_DIRECTOR_FINAL'`,
          [director.username, submission_id, director.username],
          function (updateErr) {
            if (updateErr) return res.status(500).json({ error: 'Could not verify selected RAC members', details: updateErr.message });
            if (!this.changes) return res.status(409).json({ error: 'RAC submission was already updated' });
            res.json({ message: 'RAC members verified and sent to the supervisor', id: submission_id, supervisor_username: submission.supervisor_username });
          }
        );
      }
    );
  });
};

exports.getAssociateDeanRacSubmissions = (req, res) => {
  db.get(
    `SELECT username, department FROM users WHERE username = ? AND role = 'associate_dean'`,
    [req.params.associate_dean_username],
    (err, dean) => {
      if (err) return res.status(500).json({ error: 'Database error', details: err.message });
      if (!dean) return res.status(403).json({ error: 'Associate Dean not found or unauthorized' });
      db.all(
        `SELECT * FROM rac_submissions
         WHERE recipient_username = ? AND UPPER(supervisor_department) = UPPER(?)
           AND status IN ('PENDING_ASSOCIATE_DEAN', 'PENDING')
         ORDER BY submitted_at DESC`,
        [dean.username, dean.department],
        (listErr, rows) => {
          if (listErr) return res.status(500).json({ error: 'Could not load RAC submissions', details: listErr.message });
          res.json(rows || []);
        }
      );
    }
  );
};

exports.selectRacMembers = (req, res) => {
  const { associate_dean_username, submission_id, selected_parent_rac, selected_other_rac } = req.body;
  if (!associate_dean_username || !submission_id || !selected_parent_rac || !selected_other_rac) {
    return res.status(400).json({ error: 'Select one parent RAC member and one other RAC member' });
  }

  db.get(
    `SELECT username, department FROM users WHERE username = ? AND role = 'associate_dean'`,
    [associate_dean_username],
    (deanErr, dean) => {
      if (deanErr) return res.status(500).json({ error: 'Database error', details: deanErr.message });
      if (!dean) return res.status(403).json({ error: 'Associate Dean not found or unauthorized' });
      db.get(
        `SELECT * FROM rac_submissions WHERE id = ? AND recipient_username = ?`,
        [submission_id, dean.username],
        (err, submission) => {
          if (err) return res.status(500).json({ error: 'Database error', details: err.message });
          if (!submission) return res.status(404).json({ error: 'RAC submission not found for this Associate Dean' });
          if (!['PENDING_ASSOCIATE_DEAN', 'PENDING'].includes(submission.status) ||
              String(submission.supervisor_department).toUpperCase() !== String(dean.department).toUpperCase()) {
            return res.status(409).json({ error: 'This RAC submission is not awaiting this department Associate Dean' });
          }

          const parentChoices = [submission.parent_rac1, submission.parent_rac2, submission.parent_rac3];
          const otherChoices = [submission.other_rac1, submission.other_rac2, submission.other_rac3];
          if (!parentChoices.includes(selected_parent_rac) || !otherChoices.includes(selected_other_rac)) {
            return res.status(400).json({ error: 'Selected members must come from the submitted RAC lists' });
          }
          if (selected_parent_rac === selected_other_rac) {
            return res.status(400).json({ error: 'Select two different RAC members' });
          }

          db.run(
            `UPDATE rac_submissions
             SET selected_parent_rac = ?, selected_other_rac = ?, selected_by = ?, selected_at = CURRENT_TIMESTAMP,
                 status = CASE WHEN status = 'PENDING' THEN 'COMPLETED' ELSE 'PENDING_DIRECTOR_FINAL' END,
                 recipient_username = CASE WHEN status = 'PENDING' THEN recipient_username ELSE 'research_director' END
             WHERE id = ? AND recipient_username = ? AND status IN ('PENDING_ASSOCIATE_DEAN', 'PENDING')`,
            [selected_parent_rac, selected_other_rac, associate_dean_username, submission_id, associate_dean_username],
            function (updateErr) {
              if (updateErr) return res.status(500).json({ error: 'Could not complete RAC selection', details: updateErr.message });
              if (!this.changes) return res.status(409).json({ error: 'RAC submission was already updated' });
              const status = submission.status === 'PENDING' ? 'COMPLETED' : 'PENDING_DIRECTOR_FINAL';
              res.json({ message: status === 'COMPLETED' ? 'Legacy RAC selection completed' : 'Selected members sent to Research Director for verification', id: submission_id, status });
            }
          );
        }
      );
    }
  );
};

exports.getRacConfirmations = (req, res) => {
  getSupervisor(req.params.supervisor_username, (err, supervisor) => {
    if (err) return res.status(500).json({ error: 'Database error', details: err.message });
    if (!supervisor) return res.status(403).json({ error: 'Supervisor not found or unauthorized' });

    db.all(
      `SELECT * FROM rac_submissions WHERE supervisor_username = ? AND status = 'COMPLETED' ORDER BY selected_at DESC`,
      [supervisor.username],
      (listErr, rows) => {
        if (listErr) return res.status(500).json({ error: 'Could not load RAC confirmations', details: listErr.message });
        res.json((rows || []).map(row => ({
          ...row,
          courses: getCoursesForResearchArea(row.supervisor_department, row.broad_area)
        })));
      }
    );
  });
};

exports.getRacAssignments = (req, res) => {
  getSupervisor(req.params.supervisor_username, (err, supervisor) => {
    if (err) return res.status(500).json({ error: 'Database error', details: err.message });
    if (!supervisor) return res.status(403).json({ error: 'Supervisor not found or unauthorized' });

    const facultyEmail = String(req.query.faculty_email || '').trim().toLowerCase();
    let assignedFacultyNames = null;
    if (facultyEmail) {
      const facultyMatches = findFacultyByEmail(facultyEmail);
      if (!facultyMatches.length) {
        return res.status(400).json({ error: 'Enter a listed PTU faculty email ID' });
      }
      if (!facultyMatches.some(
        faculty => normalizeDepartment(faculty.department) === normalizeDepartment(supervisor.department)
      )) {
        return res.status(403).json({
          error: `This email ID is not listed for the ${supervisor.department} department`
        });
      }
      assignedFacultyNames = new Set(
        findFacultyNamesByEmail(facultyEmail).map(normalizeFacultyName)
      );
    }

    const assignmentsQuery = assignedFacultyNames
      ? `SELECT id, scholar_name, supervisor_department, selected_parent_rac,
                selected_other_rac, broad_area, confirmation_submitted_at
         FROM rac_submissions
         WHERE status = 'COMPLETED'
         ORDER BY selected_at DESC`
      : `SELECT id, scholar_name, supervisor_department, selected_parent_rac,
                selected_other_rac, broad_area, confirmation_submitted_at
         FROM rac_submissions
         WHERE supervisor_username = ? AND status = 'COMPLETED'
         ORDER BY selected_at DESC`;
    const queryParams = assignedFacultyNames ? [] : [supervisor.username];

    db.all(
      assignmentsQuery,
      queryParams,
      (listErr, rows) => {
        if (listErr) return res.status(500).json({ error: 'Could not load RAC assignments', details: listErr.message });
        const assignments = (rows || [])
          .map(row => ({
            ...row,
            rac_type: assignedFacultyNames
              ? getRacAssignmentRole(row, assignedFacultyNames)
              : null
          }))
          .filter(row => !assignedFacultyNames || row.rac_type)
          .map(row => ({
            id: row.id,
            scholar_name: row.scholar_name,
            supervisor_department: row.supervisor_department,
            rac_type: row.rac_type,
            broad_area: row.broad_area,
            confirmation_submitted_at: row.confirmation_submitted_at,
            faculty_email: facultyEmail || null,
            courses: getCoursesForResearchArea(
              row.supervisor_department,
              row.broad_area
            )
          }));
        res.json(assignments);
      }
    );
  });
};

exports.submitRacConfirmation = (req, res) => {
  const {
    supervisor_username, submission_id,
    course_code_1, course_subject_1, course_code_2, course_subject_2,
    course_code_3, course_subject_3, course_code_4, course_subject_4,
    course_credit_1, course_credit_2, course_credit_3, course_credit_4,
    programme, course_semester_3, course_semester_4
  } = req.body;
  const courses = [
    { code: course_code_1, subject: course_subject_1, credits: Number(course_credit_1) },
    { code: course_code_2, subject: course_subject_2, credits: Number(course_credit_2) },
    { code: course_code_3, subject: course_subject_3, credits: Number(course_credit_3) },
    { code: course_code_4, subject: course_subject_4, credits: Number(course_credit_4) }
  ];
  if (!supervisor_username || !submission_id ||
      !['PhD Part-time', 'PhD Full-time'].includes(programme) ||
      courses.some(course => !course.code || !course.subject)) {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(400).json({ error: 'Select a programme and four courses.' });
  }
  const totalCredits = courses.reduce((total, course) => total + course.credits, 0);
  if (totalCredits < 15 || totalCredits > 17 ||
      courses.some(course => ![3, 4, 5].includes(course.credits))) {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(400).json({ error: 'Each selected course must have 3, 4, or 5 credits, and the total must be between 15 and 17.' });
  }
  if (!['Odd', 'Even'].includes(course_semester_3) ||
      !['Odd', 'Even'].includes(course_semester_4)) {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(400).json({ error: 'Select Odd or Even semester for coursework 3 and 4.' });
  }
  if (new Set(courses.map(course => course.code)).size !== 4) {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(400).json({ error: 'The four courses must be different' });
  }
  if (!req.file || req.file.mimetype !== 'application/pdf') {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(400).json({ error: 'MOM must be uploaded as a PDF file' });
  }

  getSupervisor(supervisor_username, (err, supervisor) => {
    if (err) return res.status(500).json({ error: 'Database error', details: err.message });
    if (!supervisor) return res.status(403).json({ error: 'Supervisor not found or unauthorized' });
    db.get(
      `SELECT * FROM rac_submissions WHERE id = ? AND supervisor_username = ? AND status = 'COMPLETED'`,
      [submission_id, supervisor.username],
      (submissionErr, submission) => {
        if (submissionErr) return res.status(500).json({ error: 'Database error', details: submissionErr.message });
        if (!submission) return res.status(404).json({ error: 'Completed RAC submission not found for this supervisor' });
        if (submission.confirmation_submitted_at) return res.status(409).json({ error: 'Confirmation already submitted for this scholar' });

        const availableCourses = getCoursesForResearchArea(submission.supervisor_department, submission.broad_area);
        const validCourses = courses.every(selected => availableCourses.some(course =>
          course.sid === selected.code && course.sname === selected.subject
        ));
        const selectedCreditsMatchCourses = courses.every(selected =>
          availableCourses.some(course =>
            course.sid === selected.code &&
            course.sname === selected.subject &&
            course.credits === selected.credits
          )
        );
        const defaultCoursesMatch = courses.slice(0, 2).every((selected, index) =>
          selected.code === availableCourses[index]?.sid &&
          selected.subject === availableCourses[index]?.sname
        );
        if (!validCourses || !selectedCreditsMatchCourses || !defaultCoursesMatch) {
          fs.unlink(req.file.path, () => {});
          return res.status(400).json({ error: 'Coursework I and II must use the default courses, and each selected course must use its catalog credits.' });
        }

        const homeDepartment = normalizeDepartment(submission.supervisor_department);
        const internalEmails = getFacultyEmailsForName(submission.selected_parent_rac, homeDepartment);
        const externalDepartments = getFacultyDepartmentsForName(submission.selected_other_rac);
        if (externalDepartments.length !== 1) {
          fs.unlink(req.file.path, () => {});
          return res.status(400).json({
            error: externalDepartments.length
              ? 'The external RAC member maps to multiple departments; update the faculty directory before submitting.'
              : 'The external RAC member department is not configured in the faculty directory.'
          });
        }
        const externalEmails = getFacultyEmailsForName(submission.selected_other_rac, externalDepartments[0]);
        const supervisorEmails = getFacultyEmailsForName(submission.supervisor_name, homeDepartment);
        const missingMembers = getMissingRacSignatureMembers({
          selected_parent_rac: submission.selected_parent_rac,
          selected_other_rac: submission.selected_other_rac,
          supervisor_name: submission.supervisor_name,
          supervisor_department: submission.supervisor_department
        });
        if (missingMembers.length) {
          fs.unlink(req.file.path, () => {});
          return res.status(400).json({
            error: `No PTU email ID is configured for: ${missingMembers
              .map(member => `${member.name} (${member.role})`)
              .join('; ')}. Add the correct @ptuniv.edu.in address(es) to the faculty directory and retry.`
          });
        }

        db.run(
          `INSERT INTO rac_signature_workflows
            (submission_id, supervisor_username, internal_emails, external_emails, supervisor_emails)
           VALUES (?, ?, ?, ?, ?)`,
          [submission.id, supervisor.username, JSON.stringify(internalEmails),
            JSON.stringify(externalEmails), JSON.stringify(supervisorEmails)],
          workflowErr => {
            if (workflowErr) {
              fs.unlink(req.file.path, () => {});
              return res.status(500).json({ error: 'Could not start the RAC signature approval workflow', details: workflowErr.message });
            }

            db.run(
              `UPDATE rac_submissions
               SET mom_file = ?, course_code = ?, course_subject = ?,
                   course_code_1 = ?, course_subject_1 = ?, course_code_2 = ?, course_subject_2 = ?,
                   course_code_3 = ?, course_subject_3 = ?, course_code_4 = ?, course_subject_4 = ?,
                   course_credit_1 = ?, course_credit_2 = ?, course_credit_3 = ?, course_credit_4 = ?,
                   programme = ?, course_semester_3 = ?, course_semester_4 = ?,
                   confirmation_submitted_at = CURRENT_TIMESTAMP
               WHERE id = ? AND supervisor_username = ? AND status = 'COMPLETED'
                 AND confirmation_submitted_at IS NULL`,
              [req.file.filename, courses[0].code, courses[0].subject,
                courses[0].code, courses[0].subject, courses[1].code, courses[1].subject,
                courses[2].code, courses[2].subject, courses[3].code, courses[3].subject,
                courses[0].credits, courses[1].credits, courses[2].credits, courses[3].credits,
                programme, course_semester_3, course_semester_4,
                submission.id, supervisor.username],
              function (updateErr) {
                if (updateErr || !this.changes) {
                  db.run(`DELETE FROM rac_signature_workflows WHERE submission_id = ?`, [submission.id]);
                  fs.unlink(req.file.path, () => {});
                  if (updateErr) return res.status(500).json({ error: 'Could not save RAC confirmation', details: updateErr.message });
                  return res.status(409).json({ error: 'RAC confirmation was already submitted.' });
                }
                db.run(
                  `UPDATE scholars SET programme = ?
                   WHERE LOWER(TRIM(full_name)) = LOWER(TRIM(?))
                     AND UPPER(TRIM(registration_number)) = UPPER(TRIM(?))`,
                  [programme, submission.scholar_name, submission.registration_number],
                  scholarUpdateErr => {
                    if (scholarUpdateErr) {
                      db.run(`DELETE FROM rac_signature_workflows WHERE submission_id = ?`, [submission.id]);
                      db.run(
                        `UPDATE rac_submissions SET confirmation_submitted_at = NULL, mom_file = NULL
                         WHERE id = ? AND supervisor_username = ?`,
                        [submission.id, supervisor.username]
                      );
                      return res.status(500).json({
                        error: 'RAC confirmation could not be finalized because the scholar programme could not be updated.',
                        details: scholarUpdateErr.message
                      });
                    }
                    res.status(201).json({
                      message: 'RAC confirmation sent to the internal RAC member for digital signature approval.',
                      id: submission.id
                    });
                  }
                );
              }
            );
          }
        );
      }
    );
  });
};

exports.getDirectorCourseworkConfirmations = (req, res) => {
  getResearchDirector(req.params.director_username, (directorErr, director) => {
    if (directorErr) return res.status(500).json({ error: 'Could not verify Research Director', details: directorErr.message });
    if (!director) return res.status(403).json({ error: 'Research Director not found or unauthorized' });
    db.all(
      `SELECT submission.id, submission.scholar_name, submission.registration_number,
              submission.supervisor_department, submission.supervisor_name,
              workflow.status, workflow.supervisor_signed_at
       FROM rac_submissions submission
       JOIN rac_signature_workflows workflow ON workflow.submission_id = submission.id
       WHERE submission.confirmation_submitted_at IS NOT NULL
         AND workflow.status = 'PENDING_DIRECTOR'
         AND workflow.supervisor_signed_at IS NOT NULL
       ORDER BY workflow.supervisor_signed_at ASC`,
      [],
      (listErr, rows) => {
        if (listErr) return res.status(500).json({ error: 'Could not load confirmations awaiting Director verification', details: listErr.message });
        res.json(rows || []);
      }
    );
  });
};

exports.getDirectorCourseworkConfirmationPdf = (req, res) => {
  getResearchDirector(req.params.director_username, (directorErr, director) => {
    if (directorErr) return res.status(500).json({ error: 'Could not verify Research Director', details: directorErr.message });
    if (!director) return res.status(403).json({ error: 'Research Director not found or unauthorized' });
    getRacSignatureRecord(req.params.submission_id, (recordErr, record) => {
      if (recordErr) return res.status(500).json({ error: 'Could not load RAC confirmation', details: recordErr.message });
      if (!record || record.signature_status !== 'PENDING_DIRECTOR' || !record.mom_file) {
        return res.status(404).json({ error: 'This RAC confirmation is not awaiting Director verification.' });
      }
      const filename = path.basename(record.mom_file);
      if (filename !== record.mom_file) return res.status(404).json({ error: 'RAC confirmation PDF is unavailable.' });
      res.sendFile(path.join(__dirname, '..', 'uploads', filename), {
        headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline' }
      }, sendErr => {
        if (sendErr && !res.headersSent) res.status(404).json({ error: 'RAC confirmation PDF could not be found.' });
      });
    });
  });
};

exports.verifyDirectorCourseworkConfirmation = (req, res) => {
  const submissionId = String(req.params.submission_id || '').trim();
  if (!/^\d+$/.test(submissionId)) return res.status(400).json({ error: 'A valid RAC submission ID is required.' });
  if (req.body.verified !== true) {
    return res.status(400).json({ error: 'Confirm that you reviewed the signed RAC PDF before verifying it.' });
  }

  getResearchDirector(req.params.director_username, (directorErr, director) => {
    if (directorErr) return res.status(500).json({ error: 'Could not verify Research Director', details: directorErr.message });
    if (!director) return res.status(403).json({ error: 'Research Director not found or unauthorized' });
    getRacSignatureRecord(submissionId, async (recordErr, record) => {
      if (recordErr) return res.status(500).json({ error: 'Could not load RAC confirmation', details: recordErr.message });
      if (!record || record.signature_status !== 'PENDING_DIRECTOR' || !record.mom_file) {
        return res.status(409).json({ error: 'This RAC confirmation is not awaiting Director verification.' });
      }

      const filename = path.basename(record.mom_file);
      if (filename !== record.mom_file) return res.status(404).json({ error: 'RAC confirmation PDF is unavailable.' });
      const currentPdf = path.join(__dirname, '..', 'uploads', filename);
      const verifiedAt = new Date();
      const verifiedPdf = `rac-confirmation-${record.id}-director-${Date.now()}.pdf`;
      const verifiedPdfPath = path.join(__dirname, '..', 'uploads', verifiedPdf);

      try {
        const markedPdf = await addDirectorVerificationMark(
          await fs.promises.readFile(currentPdf),
          director,
          verifiedAt
        );
        await fs.promises.writeFile(verifiedPdfPath, markedPdf);
      } catch (pdfErr) {
        await fs.promises.unlink(verifiedPdfPath).catch(() => {});
        return res.status(500).json({ error: 'Could not add the Director verification mark to the RAC PDF.', details: pdfErr.message });
      }

      db.serialize(() => {
        db.run('BEGIN IMMEDIATE', beginErr => {
          if (beginErr) return failVerification(beginErr);
          db.run(
            `UPDATE rac_signature_workflows
             SET status = 'COMPLETED', director_verified_by = ?, director_verified_at = ?,
                 updated_at = CURRENT_TIMESTAMP
             WHERE submission_id = ? AND status = 'PENDING_DIRECTOR'`,
            [director.username, verifiedAt.toISOString(), record.id],
            function (workflowErr) {
              if (workflowErr || !this.changes) {
                return failVerification(workflowErr || new Error('This RAC confirmation was already verified.'));
              }
              db.run(
                `UPDATE rac_submissions SET mom_file = ?
                 WHERE id = ? AND confirmation_submitted_at IS NOT NULL`,
                [verifiedPdf, record.id],
                function (submissionErr) {
                  if (submissionErr || !this.changes) {
                    return failVerification(submissionErr || new Error('RAC confirmation was not found.'));
                  }
                  db.run('COMMIT', commitErr => {
                    if (commitErr) return failVerification(commitErr);
                    res.json({
                      message: 'Director verification tick added to the PDF and released to the scholar.',
                      status: 'COMPLETED'
                    });
                  });
                }
              );
            }
          );
        });
      });

      function failVerification(error) {
        db.run('ROLLBACK', rollbackErr => {
          fs.promises.unlink(verifiedPdfPath).catch(() => {});
          if (rollbackErr) console.error('Could not roll back Director verification:', rollbackErr.message);
          if (!res.headersSent) res.status(500).json({
            error: 'Could not complete Director verification.',
            details: error.message
          });
        });
      }
    });
  });
};

exports.getRacSignatureFaculty = (req, res) => {
  getSupervisor(req.params.supervisor_username, (err, supervisor) => {
    if (err) return res.status(500).json({ error: 'Could not verify supervisor', details: err.message });
    if (!supervisor) return res.status(403).json({ error: 'Supervisor not found or unauthorized' });
    const faculty = findFacultyIdentifiersByDepartment(supervisor.department)
      .map(member => ({ name: member.full_name, email: member.email.trim().toLowerCase() }));
    res.json(faculty);
  });
};

exports.initializeRacSignatureWorkflows = callback => {
  db.all(
    `SELECT submission.id, submission.supervisor_username, submission.supervisor_department,
            submission.selected_parent_rac, submission.selected_other_rac,
            submission.supervisor_name, workflow.submission_id AS existing_workflow
     FROM rac_submissions submission
     LEFT JOIN rac_signature_workflows workflow ON workflow.submission_id = submission.id
     WHERE submission.confirmation_submitted_at IS NOT NULL
       AND submission.mom_file IS NOT NULL`,
    [],
    (listErr, rows) => {
      if (listErr) return callback(listErr);
      let created = 0;
      const unresolved = [];
      const insertNext = index => {
        if (index >= rows.length) {
          if (unresolved.length) {
            console.warn(
              `${unresolved.length} RAC signature workflow(s) have unmapped signers: ${JSON.stringify(unresolved)}`
            );
          }
          return callback(null, { created, unresolved });
        }
        const submission = rows[index];
        const homeDepartment = normalizeDepartment(submission.supervisor_department);
        const internalEmails = getFacultyEmailsForName(submission.selected_parent_rac, homeDepartment);
        const externalDepartments = getFacultyDepartmentsForName(submission.selected_other_rac);
        const externalEmails = externalDepartments.length === 1
          ? getFacultyEmailsForName(submission.selected_other_rac, externalDepartments[0])
          : [];
        const supervisorEmails = getFacultyEmailsForName(submission.supervisor_name, homeDepartment);
        const assignmentEmails = [
          JSON.stringify(internalEmails),
          JSON.stringify(externalEmails),
          JSON.stringify(supervisorEmails)
        ];
        const missingMembers = getMissingRacSignatureMembers(submission);
        if (missingMembers.length) {
          unresolved.push({
            submission_id: submission.id,
            missing: missingMembers.map(member => `${member.role}: ${member.name}`)
          });
        }
        const onSaved = saveErr => {
          if (saveErr) return callback(saveErr);
          if (!submission.existing_workflow &&
              !unresolved.some(item => item.submission_id === submission.id)) created += 1;
          insertNext(index + 1);
        };
        if (submission.existing_workflow) {
          db.run(
            `UPDATE rac_signature_workflows
             SET internal_emails = ?, external_emails = ?, supervisor_emails = ?,
                 updated_at = CURRENT_TIMESTAMP
             WHERE submission_id = ?`,
            [...assignmentEmails, submission.id],
            onSaved
          );
        } else if (internalEmails.length && externalEmails.length && supervisorEmails.length) {
          db.run(
            `INSERT OR IGNORE INTO rac_signature_workflows
              (submission_id, supervisor_username, internal_emails, external_emails, supervisor_emails)
             VALUES (?, ?, ?, ?, ?)`,
            [submission.id, submission.supervisor_username, ...assignmentEmails],
            function (insertErr) {
              if (insertErr) return callback(insertErr);
              if (this.changes) created += 1;
            insertNext(index + 1);
            }
          );
        } else {
          insertNext(index + 1);
        }
      };
      insertNext(0);
    }
  );
};

exports.getRacSignatureTasks = (req, res) => {
  const facultyEmail = String(req.query.faculty_email || '').trim().toLowerCase();
  getSupervisor(req.params.supervisor_username, (err, supervisor) => {
    if (err) return res.status(500).json({ error: 'Could not verify supervisor', details: err.message });
    if (!supervisor) return res.status(403).json({ error: 'Supervisor not found or unauthorized' });
    if (!findFacultyIdentifiersByDepartment(supervisor.department)
      .some(member => member.email.trim().toLowerCase() === facultyEmail)) {
      return res.status(400).json({ error: 'Select a PTU email ID listed for your department.' });
    }

    db.all(
      `SELECT submission.id, submission.scholar_name, submission.registration_number,
              submission.supervisor_department, submission.selected_parent_rac,
              submission.selected_other_rac, submission.supervisor_name,
              submission.mom_file, workflow.internal_emails, workflow.external_emails,
              workflow.supervisor_emails, workflow.status AS signature_status,
              workflow.supervisor_username AS workflow_supervisor_username
       FROM rac_submissions submission
       JOIN rac_signature_workflows workflow ON workflow.submission_id = submission.id
       WHERE submission.confirmation_submitted_at IS NOT NULL
         AND workflow.status != 'COMPLETED'
       ORDER BY submission.confirmation_submitted_at DESC`,
      [],
      (listErr, rows) => {
        if (listErr) return res.status(500).json({ error: 'Could not load RAC signature approvals', details: listErr.message });
        try {
          const tasks = (rows || []).filter(row =>
            getRacSignatureStage(row, row, supervisor, facultyEmail)
          ).map(row => {
            const stage = getRacSignatureStage(row, row, supervisor, facultyEmail);
            return {
              id: row.id,
              scholar_name: row.scholar_name,
              registration_number: row.registration_number,
              department: row.supervisor_department,
              internal_rac_member: row.selected_parent_rac,
              external_rac_member: row.selected_other_rac,
              supervisor_name: row.supervisor_name,
              status: row.signature_status,
              role: stage.role
            };
          });
          res.json(tasks);
        } catch (workflowErr) {
          res.status(500).json({ error: 'RAC signature workflow data is invalid', details: workflowErr.message });
        }
      }
    );
  });
};

exports.getRacSignaturePdf = (req, res) => {
  const facultyEmail = String(req.query.faculty_email || '').trim().toLowerCase();
  getSupervisor(req.params.supervisor_username, (err, supervisor) => {
    if (err) return res.status(500).json({ error: 'Could not verify supervisor', details: err.message });
    if (!supervisor) return res.status(403).json({ error: 'Supervisor not found or unauthorized' });
    getRacSignatureRecord(req.params.submission_id, (recordErr, record) => {
      if (recordErr) return res.status(500).json({ error: 'Could not load RAC signature approval', details: recordErr.message });
      if (!record) return res.status(404).json({ error: 'RAC signature approval was not found.' });
      let stage;
      try {
        stage = getRacSignatureStage({
          internal_emails: record.internal_emails,
          external_emails: record.external_emails,
          supervisor_emails: record.supervisor_emails,
          signature_status: record.signature_status,
          workflow_supervisor_username: record.workflow_supervisor_username
        }, record, supervisor, facultyEmail);
      } catch (workflowErr) {
        return res.status(500).json({ error: 'RAC signature workflow data is invalid', details: workflowErr.message });
      }
      if (!stage) return res.status(403).json({ error: 'This RAC PDF is not assigned to the selected PTU email ID.' });
      if (stage.status === 'PENDING_INTERNAL') {
        return createRacConfirmationPdf(record)
          .then(pdf => {
            res.type('application/pdf');
            res.setHeader('Content-Disposition', 'inline');
            res.send(pdf);
          })
          .catch(pdfErr => res.status(500).json({
            error: 'Could not generate the current RAC confirmation form.',
            details: pdfErr.message
          }));
      }
      const filename = path.basename(String(record.mom_file || ''));
      if (!filename || filename !== record.mom_file) {
        return res.status(404).json({ error: 'RAC confirmation PDF is unavailable.' });
      }
      res.sendFile(path.join(__dirname, '..', 'uploads', filename), {
        headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline' }
      }, sendErr => {
        if (sendErr && !res.headersSent) res.status(404).json({ error: 'RAC confirmation PDF could not be found.' });
      });
    });
  });
};

exports.submitRacSignature = (req, res) => {
  const facultyEmail = String(req.body.faculty_email || '').trim().toLowerCase();
  const submissionId = String(req.params.submission_id || '').trim();
  if (!/^\d+$/.test(submissionId)) return res.status(400).json({ error: 'A valid RAC submission ID is required.' });
  if (!req.file || req.file.mimetype !== 'image/jpeg' ||
      !/\.jpe?g$/i.test(req.file.originalname || '') ||
      req.file.buffer.length < 3 ||
      req.file.buffer[0] !== 0xff || req.file.buffer[1] !== 0xd8 || req.file.buffer[2] !== 0xff) {
    return res.status(400).json({ error: 'Upload a valid JPG/JPEG signature image (maximum 2 MB).' });
  }

  getSupervisor(req.params.supervisor_username, async (err, supervisor) => {
    if (err) return res.status(500).json({ error: 'Could not verify supervisor', details: err.message });
    if (!supervisor) return res.status(403).json({ error: 'Supervisor not found or unauthorized' });
    getRacSignatureRecord(submissionId, async (recordErr, record) => {
      if (recordErr) return res.status(500).json({ error: 'Could not load RAC signature approval', details: recordErr.message });
      if (!record) return res.status(404).json({ error: 'RAC signature approval was not found.' });

      let stage;
      try {
        stage = getRacSignatureStage({
          internal_emails: record.internal_emails,
          external_emails: record.external_emails,
          supervisor_emails: record.supervisor_emails,
          signature_status: record.signature_status,
          workflow_supervisor_username: record.workflow_supervisor_username
        }, record, supervisor, facultyEmail);
      } catch (workflowErr) {
        return res.status(500).json({ error: 'RAC signature workflow data is invalid', details: workflowErr.message });
      }
      if (!stage) return res.status(403).json({ error: 'This RAC signature is not assigned to the selected PTU email ID.' });

      const currentPdf = path.join(__dirname, '..', 'uploads', path.basename(String(record.mom_file || '')));
      let newFilename;
      let newPdfPath;
      try {
        if (stage.status !== 'PENDING_INTERNAL' &&
            (!record.mom_file || path.basename(record.mom_file) !== record.mom_file)) {
          throw new Error('RAC confirmation PDF is unavailable.');
        }
        const pdfBytes = stage.status === 'PENDING_INTERNAL'
          ? await createRacConfirmationPdf(record)
          : await fs.promises.readFile(currentPdf);
        const pdfDocument = await PDFDocument.load(pdfBytes);
        const pages = pdfDocument.getPages();
        if (!pages.length) throw new Error('RAC confirmation PDF has no pages.');
        const signatureImage = await pdfDocument.embedJpg(req.file.buffer);
        const page = pages[pages.length - 1];
        const millimetresToPoints = 72 / 25.4;
        const margin = 18;
        const contentWidth = 210 - margin * 2;
        const signatureWidth = (contentWidth - 20) / 3;
        const signerIndex = stage.status === 'PENDING_INTERNAL' ? 0
          : stage.status === 'PENDING_EXTERNAL' ? 1 : 2;
        const slotXmm = margin + signerIndex * (signatureWidth + 10);
        const imageWidth = 40 * millimetresToPoints;
        const imageHeight = 12 * millimetresToPoints;
        const imageTopMm = 249 - 18;
        page.drawImage(signatureImage, {
          x: (slotXmm + (signatureWidth - 40) / 2) * millimetresToPoints,
          y: page.getHeight() - imageTopMm * millimetresToPoints - imageHeight,
          width: imageWidth,
          height: imageHeight
        });

        const nextStatus = stage.status === 'PENDING_INTERNAL' ? 'PENDING_EXTERNAL'
          : stage.status === 'PENDING_EXTERNAL' ? 'PENDING_SUPERVISOR' : 'PENDING_DIRECTOR';
        const signatureColumn = stage.status === 'PENDING_INTERNAL' ? 'internal'
          : stage.status === 'PENDING_EXTERNAL' ? 'external' : 'supervisor';
        newFilename = `rac-confirmation-${record.id}-${signatureColumn}-${Date.now()}.pdf`;
        newPdfPath = path.join(__dirname, '..', 'uploads', newFilename);
        await fs.promises.writeFile(newPdfPath, await pdfDocument.save());

        db.serialize(() => {
          db.run('BEGIN IMMEDIATE', beginErr => {
            if (beginErr) return failSignatureTransaction(beginErr);
            db.run(
              `UPDATE rac_signature_workflows
               SET status = ?, ${signatureColumn}_signature_file = ?,
                   ${signatureColumn}_signed_at = CURRENT_TIMESTAMP,
                   updated_at = CURRENT_TIMESTAMP
               WHERE submission_id = ? AND status = ?`,
              [nextStatus, `${facultyEmail}:${newFilename}`, record.id, stage.status],
              function (workflowUpdateErr) {
                if (workflowUpdateErr || !this.changes) {
                  return failSignatureTransaction(workflowUpdateErr || new Error('This approval was already signed.'));
                }
                db.run(
                  `UPDATE rac_submissions SET mom_file = ?
                   WHERE id = ? AND confirmation_submitted_at IS NOT NULL`,
                  [newFilename, record.id],
                  function (submissionUpdateErr) {
                    if (submissionUpdateErr || !this.changes) {
                      return failSignatureTransaction(submissionUpdateErr || new Error('RAC confirmation was not found.'));
                    }
                    db.run('COMMIT', commitErr => {
                      if (commitErr) return failSignatureTransaction(commitErr);
                      res.json({
                        message: nextStatus === 'PENDING_DIRECTOR'
                          ? 'Supervisor signature saved and forwarded to the Research Director for verification.'
                          : `Signature saved and forwarded to the ${nextStatus === 'PENDING_EXTERNAL' ? 'external RAC member' : 'supervisor'}.`,
                        status: nextStatus
                      });
                    });
                  }
                );
              }
            );
          });
        });
      } catch (signatureErr) {
        if (newPdfPath) fs.promises.unlink(newPdfPath).catch(() => {});
        return res.status(500).json({ error: 'Could not apply the JPG signature to the RAC confirmation PDF.', details: signatureErr.message });
      }

      function failSignatureTransaction(transactionErr) {
        db.run('ROLLBACK', rollbackErr => {
          if (newPdfPath) fs.promises.unlink(newPdfPath).catch(() => {});
          if (rollbackErr) {
            console.error('Could not roll back RAC signature approval transaction:', rollbackErr.message);
          }
          if (!res.headersSent) {
            const conflict = transactionErr.message === 'This approval was already signed.';
            res.status(conflict ? 409 : 500).json({
              error: conflict ? transactionErr.message : 'Could not save RAC signature approval.',
              details: conflict ? undefined : transactionErr.message
            });
          }
        });
      }
    });
  });
};

exports.getRacCourseworkForSupervisor = (req, res) => {
  getSupervisor(req.params.supervisor_username, (supervisorErr, supervisor) => {
    if (supervisorErr) return res.status(500).json({ error: 'Database error', details: supervisorErr.message });
    if (!supervisor) return res.status(403).json({ error: 'Supervisor not found or unauthorized' });
    db.all(
      `SELECT submission.*, scholars.full_name AS scholar_name, scholars.registration_number,
              items.course_index, items.department AS course_department, items.course_code,
              items.course_name, items.credits, items.marks, items.grade, items.exam_year, items.mark_file
       FROM rac_coursework_submissions submission
       JOIN scholars ON scholars.username = submission.scholar_username
       LEFT JOIN rac_coursework_items items ON items.submission_id = submission.id
       WHERE submission.supervisor_username = ? AND UPPER(submission.department) = UPPER(?)
       ORDER BY CASE submission.status WHEN 'PENDING_SUPERVISOR_REVIEW' THEN 0 ELSE 1 END, submission.submitted_at DESC, items.course_index`,
      [supervisor.username, supervisor.department],
      (listErr, rows) => {
        if (listErr) return res.status(500).json({ error: 'Could not load coursework awaiting verification', details: listErr.message });
        const submissions = new Map();
        (rows || []).forEach(row => {
          if (!submissions.has(row.id)) {
            submissions.set(row.id, {
              id: row.id,
              scholar_username: row.scholar_username,
              scholar_name: row.scholar_name,
              registration_number: row.registration_number,
              department: row.department,
              exam_date: row.exam_date,
              status: row.status,
              supervisor_notes: row.supervisor_notes,
              submitted_at: row.submitted_at,
              reviewed_at: row.reviewed_at,
              courses: []
            });
          }
          if (row.course_index) submissions.get(row.id).courses.push({
            index: row.course_index,
            department: row.course_department,
            code: row.course_code,
            name: row.course_name,
            credits: row.credits,
            marks: row.marks,
            grade: row.grade,
            year: row.exam_year,
            file: row.mark_file
          });
        });
        res.json(Array.from(submissions.values()));
      }
    );
  });
};

exports.reviewRacCoursework = (req, res) => {
  const supervisorUsername = req.body.supervisor_username;
  const { decision, notes } = req.body;
  if (!supervisorUsername || !['APPROVED', 'REVISION_REQUESTED'].includes(decision)) {
    return res.status(400).json({ error: 'Supervisor username and a valid review decision are required.' });
  }
  getSupervisor(supervisorUsername, (supervisorErr, supervisor) => {
    if (supervisorErr) return res.status(500).json({ error: 'Database error', details: supervisorErr.message });
    if (!supervisor) return res.status(403).json({ error: 'Supervisor not found or unauthorized' });
    db.run(
      `UPDATE rac_coursework_submissions
       SET status = ?, supervisor_notes = ?, reviewed_at = CURRENT_TIMESTAMP, reviewed_by = ?
       WHERE id = ? AND supervisor_username = ? AND UPPER(department) = UPPER(?) AND status = 'PENDING_SUPERVISOR_REVIEW'`,
      [decision, String(notes || '').trim() || null, supervisor.username, req.params.submission_id, supervisor.username, supervisor.department],
      function (updateErr) {
        if (updateErr) return res.status(500).json({ error: 'Could not save coursework review', details: updateErr.message });
        if (!this.changes) return res.status(404).json({ error: 'Pending coursework submission not found for this supervisor.' });
        db.run(
          `UPDATE scholars
           SET coursework_status = ?
           WHERE username = (SELECT scholar_username FROM rac_coursework_submissions WHERE id = ?)`,
          [decision === 'APPROVED' ? 'Supervisor Verified' : 'Revision Requested', req.params.submission_id],
          scholarErr => {
            if (scholarErr) return res.status(500).json({ error: 'Review saved, but scholar coursework status could not be updated', details: scholarErr.message });
            res.json({ message: decision === 'APPROVED' ? 'Coursework verified successfully.' : 'Revision requested; the scholar may resubmit.', status: decision });
          }
        );
      }
    );
  });
};