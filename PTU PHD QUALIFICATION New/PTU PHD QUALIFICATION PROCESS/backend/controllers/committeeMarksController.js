const db = require("../config/db");
const {
  dedupeEligibleCandidates,
  mapCachedEligibleCandidate,
  normalizeEligibleCandidateDepartment
} = require("../services/eligible-candidates");
const {
  getInternalExpertQualification
} = require("../services/internal-expert-qualification");

const COMMITTEE_ROLES = new Set([
  "internal_expert_1",
  "internal_expert_2",
  "external_expert_1",
  "external_expert_2",
  "hod_chairman"
]);
const INTERNAL_EXPERT_ROLES = ["internal_expert_1", "internal_expert_2"];

function getCachedFeciCandidates(callback) {
  db.all(
    `SELECT source_collection, source_id, department, document_json
     FROM eligible_candidates_cache
     WHERE LOWER(source_collection) GLOB 'consolidated_*'
       AND LOWER(source_collection) <> 'consolidated_collection'
     ORDER BY source_collection, source_id`,
    [],
    (error, rows) => {
      if (error) return callback(error);
      try {
        const candidates = (rows || []).map(mapCachedEligibleCandidate);
        callback(null, dedupeEligibleCandidates(candidates));
      } catch (mappingError) {
        callback(mappingError);
      }
    }
  );
}

function getRegisteredFeciScholars(candidates, callback) {
  if (!candidates.length) return callback(null, []);
  const registrations = Array.from(new Set(
    candidates.map(candidate => candidate.registration_number.toUpperCase())
  ));
  const placeholders = registrations.map(() => "?").join(", ");

  db.all(
    `SELECT scholars.username, scholars.full_name, scholars.registration_number,
            scholars.department, scholars.document_status, scholars.overall_status,
            registration.updated_at AS registration_updated_at
     FROM scholars
     JOIN scholar_coursework_registrations registration
       ON registration.scholar_username = scholars.username
     WHERE UPPER(TRIM(scholars.registration_number)) IN (${placeholders})
     ORDER BY registration.updated_at DESC, scholars.username`,
    registrations,
    (error, rows) => {
      if (error) return callback(error);
      const candidatesByIdentity = new Map(candidates.map(candidate => [
        `${normalizeEligibleCandidateDepartment(candidate.department)}|${candidate.registration_number.toUpperCase()}`,
        candidate
      ]));
      const scholarsByIdentity = new Map();
      (rows || []).forEach(scholar => {
        const identity = `${normalizeEligibleCandidateDepartment(scholar.department)}|${String(scholar.registration_number || "").trim().toUpperCase()}`;
        const candidate = candidatesByIdentity.get(identity);
        if (candidate && !scholarsByIdentity.has(identity)) {
          scholarsByIdentity.set(identity, {
            ...scholar,
            department: candidate.department,
            feci_name: candidate.full_name,
            registration_number: candidate.registration_number
          });
        }
      });
      callback(null, Array.from(scholarsByIdentity.values()));
    }
  );
}

function getFeciScholarByUsername(username, callback) {
  db.get(
    `SELECT scholars.username, scholars.full_name, scholars.registration_number,
            scholars.department, scholars.document_status
     FROM scholars
     JOIN scholar_coursework_registrations registration
       ON registration.scholar_username = scholars.username
     WHERE scholars.username = ?`,
    [username],
    (scholarError, scholar) => {
      if (scholarError) return callback(scholarError);
      if (!scholar) return callback(null, null);
      getCachedFeciCandidates((candidateError, candidates) => {
        if (candidateError) return callback(candidateError);
        const identity = `${normalizeEligibleCandidateDepartment(scholar.department)}|${String(scholar.registration_number || "").trim().toUpperCase()}`;
        const candidate = candidates.find(item =>
          `${normalizeEligibleCandidateDepartment(item.department)}|${item.registration_number.toUpperCase()}` === identity
        );
        callback(null, candidate ? {
          ...scholar,
          department: candidate.department,
          feci_name: candidate.full_name,
          registration_number: candidate.registration_number
        } : null);
      });
    }
  );
}

function getMarksByScholar(usernames, callback) {
  if (!usernames.length) return callback(null, new Map());
  const placeholders = usernames.map(() => "?").join(", ");
  db.all(
    `SELECT scholar_username, committee_member_role, marks, comments
     FROM committee_marks
     WHERE scholar_username IN (${placeholders})`,
    usernames,
    (error, rows) => {
      if (error) return callback(error);
      const marksByScholar = new Map();
      (rows || []).forEach(row => {
        const marks = marksByScholar.get(row.scholar_username) || {};
        marks[row.committee_member_role] = { marks: row.marks, comments: row.comments };
        marksByScholar.set(row.scholar_username, marks);
      });
      callback(null, marksByScholar);
    }
  );
}

exports.getScholarsList = (req, res) => {
  const committeeRole = String(req.params.committee_role || "").toLowerCase();
  const username = String(req.query.username || "");
  if (!COMMITTEE_ROLES.has(committeeRole)) {
    return res.status(400).json({ error: "Unknown committee role." });
  }
  if (!username) return res.status(401).json({ error: "Sign in to load the evaluation list." });

  db.get(
    "SELECT role, department FROM users WHERE username = ?",
    [username],
    (accountError, account) => {
      if (accountError) return res.status(500).json({ error: accountError.message });
      if (!account || account.role !== "committee") {
        return res.status(403).json({ error: "A committee account is required." });
      }

      getCachedFeciCandidates((candidateError, candidates) => {
        if (candidateError) return res.status(500).json({ error: candidateError.message });
        const department = account.department
          ? normalizeEligibleCandidateDepartment(account.department)
          : null;
        const scopedCandidates = candidates.filter(candidate =>
          !department || normalizeEligibleCandidateDepartment(candidate.department) === department
        );
        getRegisteredFeciScholars(scopedCandidates, (scholarError, scholars) => {
          if (scholarError) return res.status(500).json({ error: scholarError.message });
          getMarksByScholar(scholars.map(scholar => scholar.username), (marksError, marksByScholar) => {
            if (marksError) return res.status(500).json({ error: marksError.message });
            res.json(scholars.map(scholar => {
              const marks = marksByScholar.get(scholar.username) || {};
              const roleMark = marks[committeeRole];
              return {
                username: scholar.username,
                full_name: scholar.full_name || scholar.feci_name,
                registration_number: scholar.registration_number,
                department: scholar.department,
                document_status: scholar.document_status,
                overall_status: scholar.overall_status,
                marks: roleMark ? roleMark.marks : null,
                comments: roleMark ? roleMark.comments : "",
                marks_by_role: marks
              };
            }));
          });
        });
      });
    }
  );
};

function notifyInternalExpertResult(scholar, outcome, callback) {
  db.all(
    `SELECT username, department FROM users
     WHERE department IS NOT NULL AND TRIM(department) <> ''`,
    [],
    (accountError, users) => {
      if (accountError) return callback(accountError);
      const recipients = new Set(
        (users || [])
          .filter(user =>
            normalizeEligibleCandidateDepartment(user.department) ===
            normalizeEligibleCandidateDepartment(scholar.department)
          )
          .map(user => user.username)
      );
      recipients.add(scholar.username);

      const message = outcome.qualified
        ? `${scholar.full_name || scholar.feci_name} (Registration: ${scholar.registration_number}) has completed the internal expert evaluation with an average of ${outcome.average}. Interview done. Status: Eligible for Interview. Doc Status: ${scholar.document_status || "Pending"}.`
        : `${scholar.full_name || scholar.feci_name} (Registration: ${scholar.registration_number}) has an internal expert average of ${outcome.average}. Please present again. Status: Present Again. Doc Status: ${scholar.document_status || "Pending"}.`;
      const referenceId = Date.now() * 1000 + Math.floor(Math.random() * 1000);
      const insert = username => new Promise((resolve, reject) => {
        db.run(
          `INSERT INTO coursework_notifications
             (recipient_username, notification_type, reference_id, department, title, message)
           VALUES (?, 'INTERNAL_EXPERT_RESULT', ?, ?, ?, ?)`,
          [
            username,
            referenceId,
            scholar.department,
            outcome.qualified ? "Interview evaluation completed" : "Please present again",
            message
          ],
          error => error ? reject(error) : resolve()
        );
      });

      Promise.all(Array.from(recipients, insert))
        .then(() => callback(null, recipients.size))
        .catch(callback);
    }
  );
}

exports.submitMarks = (req, res) => {
  const {
    scholar_username: scholarUsername,
    marks: rawMarks,
    comments = "",
    committee_member_username: committeeUsername,
    committee_member_role: committeeRole,
    committee_member_name: committeeName
  } = req.body;
  const role = String(committeeRole || "").toLowerCase();
  const marks = Number(rawMarks);

  if (!scholarUsername || !committeeUsername || !COMMITTEE_ROLES.has(role)) {
    return res.status(400).json({ error: "Scholar, committee account, and a valid committee role are required." });
  }
  if (rawMarks === "" || rawMarks == null || !Number.isFinite(marks) || marks < 0 || marks > 100) {
    return res.status(400).json({ error: "Marks must be a number between 0 and 100." });
  }

  db.get(
    "SELECT role FROM users WHERE username = ?",
    [committeeUsername],
    (accountError, account) => {
      if (accountError) return res.status(500).json({ error: accountError.message });
      if (!account || account.role !== "committee") {
        return res.status(403).json({ error: "A committee account is required to submit marks." });
      }

      getFeciScholarByUsername(scholarUsername, (scholarError, scholar) => {
        if (scholarError) return res.status(500).json({ error: scholarError.message });
        if (!scholar) {
          return res.status(404).json({ error: "Only FECI candidates with completed course registration can be evaluated." });
        }

        db.run(
          `INSERT INTO committee_marks
             (scholar_username, scholar_name, registration_no, department,
              committee_member_username, committee_member_role,
              committee_member_name, marks, comments)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(scholar_username, committee_member_role) DO UPDATE SET
             scholar_name = excluded.scholar_name,
             registration_no = excluded.registration_no,
             department = excluded.department,
             committee_member_username = excluded.committee_member_username,
             committee_member_name = excluded.committee_member_name,
             marks = excluded.marks,
             comments = excluded.comments,
             updated_at = CURRENT_TIMESTAMP`,
          [
            scholarUsername,
            scholar.full_name || scholar.feci_name,
            scholar.registration_number,
            scholar.department,
            committeeUsername,
            role,
            committeeName || committeeUsername,
            marks,
            String(comments || "")
          ],
          function (saveError) {
            if (saveError) return res.status(500).json({ error: saveError.message });
            if (!INTERNAL_EXPERT_ROLES.includes(role)) {
              return res.json({ message: "Marks saved successfully." });
            }

            db.all(
              `SELECT committee_member_role, marks
               FROM committee_marks
               WHERE scholar_username = ?
                 AND committee_member_role IN (?, ?)`,
              [scholarUsername, ...INTERNAL_EXPERT_ROLES],
              (marksError, internalMarks) => {
                if (marksError) return res.status(500).json({ error: marksError.message });
                if (internalMarks.length !== INTERNAL_EXPERT_ROLES.length) {
                  return res.json({
                    message: "Marks saved. The second internal expert's mark is still pending.",
                    average: null
                  });
                }

                const byRole = new Map(internalMarks.map(row => [
                  row.committee_member_role,
                  Number(row.marks)
                ]));
                const outcome = getInternalExpertQualification(
                  byRole.get("internal_expert_1"),
                  byRole.get("internal_expert_2")
                );
                db.run(
                  `UPDATE scholars
                   SET average_marks = ?, overall_status = ?, interview_status = ?
                   WHERE username = ?`,
                  [
                    outcome.average,
                    outcome.overallStatus,
                    outcome.interviewStatus,
                    scholarUsername
                  ],
                  updateError => {
                    if (updateError) return res.status(500).json({
                      error: "Marks were saved, but scholar qualification status could not be updated.",
                      details: updateError.message
                    });
                    notifyInternalExpertResult(scholar, outcome, (notificationError, recipients) => {
                      if (notificationError) return res.status(500).json({
                        error: "Marks and status were saved, but department notifications could not be created.",
                        details: notificationError.message
                      });
                      res.json({
                        message: outcome.qualified
                          ? "Marks saved. The scholar is eligible for interview."
                          : "Marks saved. The scholar must present again.",
                        average: outcome.average,
                        status: outcome.overallStatus,
                        interview_status: outcome.interviewStatus,
                        notifications_sent: recipients
                      });
                    });
                  }
                );
              }
            );
          }
        );
      });
    }
  );
};

exports.getConsolidatedMarks = (req, res) => {
  const username = String(req.query.username || "");
  if (!username) return res.status(401).json({ error: "Sign in to load department marks." });

  db.get(
    "SELECT role, department FROM users WHERE username = ?",
    [username],
    (accountError, account) => {
      if (accountError) return res.status(500).json({ error: accountError.message });
      if (!account || account.role !== "qec_scrutinizer" || !account.department) {
        return res.status(403).json({ error: "A department QEC scrutinizer account is required." });
      }

      db.all(
        `SELECT scholar_username, scholar_name, registration_no, department,
                committee_member_role, marks, comments, updated_at
         FROM committee_marks
         WHERE committee_member_role IN (?, ?)
         ORDER BY scholar_name, committee_member_role`,
        INTERNAL_EXPERT_ROLES,
        (marksError, rows) => {
          if (marksError) return res.status(500).json({ error: marksError.message });
          const targetDepartment = normalizeEligibleCandidateDepartment(account.department);
          const consolidated = new Map();
          (rows || []).forEach(row => {
            if (normalizeEligibleCandidateDepartment(row.department) !== targetDepartment) return;
            if (!consolidated.has(row.scholar_username)) {
              consolidated.set(row.scholar_username, {
                scholar_username: row.scholar_username,
                scholar_name: row.scholar_name,
                registration_no: row.registration_no,
                department: row.department,
                marks_by_role: {}
              });
            }
            consolidated.get(row.scholar_username).marks_by_role[row.committee_member_role] = {
              marks: row.marks,
              comments: row.comments,
              updated_at: row.updated_at
            };
          });

          res.json(Array.from(consolidated.values()).map(scholar => {
            const first = scholar.marks_by_role.internal_expert_1;
            const second = scholar.marks_by_role.internal_expert_2;
            const outcome = first && second
              ? getInternalExpertQualification(first.marks, second.marks)
              : null;
            return {
              ...scholar,
              average_marks: outcome ? outcome.average : null,
              overall_status: outcome ? outcome.overallStatus : "Pending internal expert marks"
            };
          }));
        }
      );
    }
  );
};

exports.getScholarConsolidatedMarks = (req, res) => {
  const username = String(req.query.username || "");
  const { scholar_username: scholarUsername } = req.params;
  if (!username) return res.status(401).json({ error: "Sign in to load department marks." });

  db.get(
    "SELECT role, department FROM users WHERE username = ?",
    [username],
    (accountError, account) => {
      if (accountError) return res.status(500).json({ error: accountError.message });
      if (!account || account.role !== "qec_scrutinizer" || !account.department) {
        return res.status(403).json({ error: "A department QEC scrutinizer account is required." });
      }
      db.all(
        `SELECT committee_member_role, committee_member_name, marks, comments, updated_at
         FROM committee_marks
         WHERE scholar_username = ?
           AND committee_member_role IN (?, ?)
           AND UPPER(TRIM(department)) = UPPER(TRIM(?))
         ORDER BY committee_member_role`,
        [scholarUsername, ...INTERNAL_EXPERT_ROLES, account.department],
        (error, rows) => {
          if (error) return res.status(500).json({ error: error.message });
          res.json(rows);
        }
      );
    }
  );
};

exports.getMarksStatistics = (req, res) => {
  const sql = `
    SELECT
      scholar_username,
      scholar_name,
      registration_no,
      department,
      ROUND(AVG(marks), 2) as average_marks,
      MIN(marks) as min_marks,
      MAX(marks) as max_marks,
      COUNT(*) as total_evaluators
    FROM committee_marks
    WHERE marks IS NOT NULL AND committee_member_role IN (?, ?)
    GROUP BY scholar_username
    ORDER BY department, average_marks DESC
  `;

  db.all(sql, INTERNAL_EXPERT_ROLES, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
};
