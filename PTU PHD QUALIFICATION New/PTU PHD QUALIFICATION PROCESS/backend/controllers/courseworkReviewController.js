const db = require('../config/db');
const {
  getCourseworkReviewStage,
  getCourseworkReviewTransition
} = require('../services/coursework-review-workflow');
const { createQualifiedScholarsPdf } = require('../services/qualified-scholars-pdf');
const {
  isValidCourseworkCreditTotal
} = require('../services/coursework-credit-policy');
const {
  getQualificationDashboardAccess
} = require('../services/qualification-dashboard-access');

function getReviewer(username, callback) {
  db.get(
    `SELECT username, role, department FROM users WHERE username = ?`,
    [username],
    callback
  );
}

function notifyDepartmentOfQualification(submissionId, callback) {
  db.get(
    `SELECT submission.department, submission.scholar_username,
            scholars.full_name AS scholar_name, scholars.registration_number
     FROM rac_coursework_submissions submission
     JOIN scholars ON scholars.username = submission.scholar_username
     WHERE submission.id = ? AND submission.status = 'QUALIFIED'`,
    [submissionId],
    (submissionError, submission) => {
      if (submissionError) return callback(submissionError);
      if (!submission) return callback(new Error('Qualified coursework submission was not found.'));

      db.all(
        `SELECT username FROM users
         WHERE department IS NOT NULL AND UPPER(TRIM(department)) = UPPER(TRIM(?))`,
        [submission.department],
        (usersError, users) => {
          if (usersError) return callback(usersError);

          const recipients = new Set((users || []).map(user => user.username));
          recipients.add(submission.scholar_username);
          const scholarName = submission.scholar_name || submission.scholar_username;
          const registration = submission.registration_number
            ? ` (${submission.registration_number})`
            : '';
          const message = `${scholarName}${registration} has qualified in coursework after HOD approval.`;
          const insertNotification = username => new Promise((resolve, reject) => {
            db.run(
              `INSERT OR IGNORE INTO coursework_notifications
                 (recipient_username, notification_type, reference_id, department, title, message)
               VALUES (?, 'COURSEWORK_QUALIFIED', ?, ?, 'Coursework qualification approved', ?)`,
              [username, submissionId, submission.department, message],
              error => error ? reject(error) : resolve()
            );
          });

          Promise.all(Array.from(recipients, insertNotification))
            .then(() => callback(null, recipients.size))
            .catch(callback);
        }
      );
    }
  );
}

exports.getNotifications = (req, res) => {
  const username = req.params.username;
  db.get(
    `SELECT username FROM users WHERE username = ?
     UNION
     SELECT username FROM scholars WHERE username = ?`,
    [username, username],
    (accountError, account) => {
      if (accountError) return res.status(500).json({ error: 'Could not verify notification recipient', details: accountError.message });
      if (!account) return res.status(404).json({ error: 'Notification recipient was not found.' });

      db.all(
        `SELECT id, notification_type, reference_id, department, title, message,
                created_at, read_at
         FROM coursework_notifications
         WHERE recipient_username = ?
         ORDER BY created_at DESC, id DESC`,
        [username],
        (notificationError, notifications) => {
          if (notificationError) return res.status(500).json({ error: 'Could not load notifications', details: notificationError.message });
          res.json({ notifications });
        }
      );
    }
  );
};

function loadSubmissions({ department, supervisorUsername, scholarUsername, statuses }, callback) {
  const statusParameters = statuses.map(() => '?').join(', ');
  const filters = [`submission.status IN (${statusParameters})`];
  const parameters = [...statuses];
  if (department) {
    filters.push('UPPER(TRIM(submission.department)) = UPPER(TRIM(?))');
    parameters.push(department);
  }
  if (supervisorUsername) {
    filters.push('submission.supervisor_username = ?');
    parameters.push(supervisorUsername);
  }
  if (scholarUsername) {
    filters.push('submission.scholar_username = ?');
    parameters.push(scholarUsername);
  }

  db.all(
    `SELECT submission.*, scholars.full_name AS scholar_name, scholars.registration_number,
            items.course_index, items.department AS course_department, items.course_code,
            items.course_name, items.credits, items.marks, items.grade,
            items.exam_year, items.mark_file
     FROM rac_coursework_submissions submission
     JOIN scholars ON scholars.username = submission.scholar_username
     LEFT JOIN rac_coursework_items items ON items.submission_id = submission.id
     WHERE ${filters.join(' AND ')}
     ORDER BY submission.submitted_at DESC, items.course_index`,
    parameters,
    (error, rows) => {
      if (error) return callback(error);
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
            fees_status: row.fees_status,
            fee_receipt_file: row.fee_receipt_file,
            publication_1_file: row.publication_1_file,
            publication_2_file: row.publication_2_file,
            status: row.status,
            supervisor_notes: row.supervisor_notes,
            scrutinizer_notes: row.scrutinizer_notes,
            hod_notes: row.hod_notes,
            revision_notes: row.revision_notes,
            submitted_at: row.submitted_at,
            reviewed_at: row.reviewed_at,
            reviewed_by: row.reviewed_by,
            scrutinizer_reviewed_at: row.scrutinizer_reviewed_at,
            scrutinizer_reviewed_by: row.scrutinizer_reviewed_by,
            hod_reviewed_at: row.hod_reviewed_at,
            hod_reviewed_by: row.hod_reviewed_by,
            courses: []
          });
        }
        if (row.course_index) {
          submissions.get(row.id).courses.push({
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
        }
      });
      callback(null, Array.from(submissions.values()));
    }
  );
}

exports.getPendingReviews = (req, res) => {
  const username = req.params.reviewer_username;
  getReviewer(username, (accountError, reviewer) => {
    if (accountError) return res.status(500).json({ error: 'Could not load reviewer account', details: accountError.message });
    const stage = reviewer && getCourseworkReviewStage(reviewer.role);
    if (!stage || !reviewer.department) {
      return res.status(403).json({ error: 'This account cannot review department coursework.' });
    }

    const statuses = reviewer.role === 'supervisor'
      ? [stage.pendingStatus, 'REVISION_REQUESTED']
      : [stage.pendingStatus];
    loadSubmissions({
      department: reviewer.department,
      supervisorUsername: reviewer.role === 'supervisor' ? reviewer.username : null,
      statuses
    }, (listError, submissions) => {
      if (listError) return res.status(500).json({ error: 'Could not load coursework review queue', details: listError.message });
      res.json({ reviewer: { username: reviewer.username, role: reviewer.role, department: reviewer.department }, submissions });
    });
  });
};

exports.getQualifiedScholars = (req, res) => {
  getReviewer(req.params.reviewer_username, (accountError, reviewer) => {
    if (accountError) return res.status(500).json({ error: 'Could not load reviewer account', details: accountError.message });
    if (!reviewer ||
        (!getCourseworkReviewStage(reviewer.role) && reviewer.role !== 'qec_scrutinizer') ||
        !reviewer.department) {
      return res.status(403).json({ error: 'This account cannot view department-qualified scholars.' });
    }
    loadSubmissions({
      department: reviewer.department,
      statuses: ['QUALIFIED']
    }, (listError, submissions) => {
      if (listError) return res.status(500).json({ error: 'Could not load qualified scholars', details: listError.message });
      res.json({ department: reviewer.department, scholars: submissions });
    });
  });
};

exports.getQualificationDashboard = (req, res) => {
  getReviewer(req.params.username, (accountError, reviewer) => {
    if (accountError) return res.status(500).json({ error: 'Could not load dashboard account', details: accountError.message });
    if (!reviewer) return res.status(404).json({ error: 'Dashboard account was not found.' });

    const access = getQualificationDashboardAccess(reviewer);
    if (!access) {
      return res.status(403).json({ error: 'This account cannot view coursework qualification records.' });
    }

    loadSubmissions({
      ...access,
      statuses: ['QUALIFIED']
    }, (listError, scholars) => {
      if (listError) return res.status(500).json({ error: 'Could not load coursework qualification records', details: listError.message });
      res.json({
        department: access.department || null,
        scholars
      });
    });
  });
};

exports.getQualifiedScholarsPdf = (req, res) => {
  getReviewer(req.params.reviewer_username, (accountError, reviewer) => {
    if (accountError) return res.status(500).json({ error: 'Could not load reviewer account', details: accountError.message });
    if (!reviewer ||
        (!getCourseworkReviewStage(reviewer.role) && reviewer.role !== 'qec_scrutinizer') ||
        !reviewer.department) {
      return res.status(403).json({ error: 'This account cannot download department-qualified scholars.' });
    }

    loadSubmissions({
      department: reviewer.department,
      statuses: ['QUALIFIED']
    }, (listError, submissions) => {
      if (listError) return res.status(500).json({ error: 'Could not load qualified scholars', details: listError.message });
      createQualifiedScholarsPdf(reviewer.department, submissions)
        .then(pdf => {
          const safeDepartment = String(reviewer.department).replace(/[^a-z0-9_-]/gi, '_');
          res.setHeader('Content-Type', 'application/pdf');
          res.setHeader(
            'Content-Disposition',
            `attachment; filename="${safeDepartment}_eligible_scholars.pdf"`
          );
          res.send(pdf);
        })
        .catch(error => res.status(500).json({
          error: 'Could not generate the department eligible-scholars PDF.',
          details: error.message
        }));
    });
  });
};

exports.reviewSubmission = (req, res) => {
  const reviewerUsername = req.body.reviewer_username || req.body.supervisor_username;
  const { decision } = req.body;
  const notes = String(req.body.notes || '').trim();
  if (!reviewerUsername || !['APPROVED', 'REVISION_REQUESTED'].includes(decision)) {
    return res.status(400).json({ error: 'Reviewer username and a valid decision are required.' });
  }
  if (decision === 'REVISION_REQUESTED' && !notes) {
    return res.status(400).json({ error: 'Enter a reason when requesting a revision.' });
  }
  if (notes.length > 2000) {
    return res.status(400).json({ error: 'Review notes must not exceed 2000 characters.' });
  }

  getReviewer(reviewerUsername, (accountError, reviewer) => {
    if (accountError) return res.status(500).json({ error: 'Could not load reviewer account', details: accountError.message });
    const transition = reviewer && getCourseworkReviewTransition(reviewer.role, decision);
    if (!transition || !reviewer.department) {
      return res.status(403).json({ error: 'This account cannot review department coursework.' });
    }
    const stage = transition;
    const expectedStatus = reviewer.role === 'supervisor'
      ? `submission.status IN (?, ?)`
      : 'submission.status = ?';
    const statusParameters = reviewer.role === 'supervisor'
      ? [stage.pendingStatus, 'REVISION_REQUESTED']
      : [stage.pendingStatus];
    const scopeSql = reviewer.role === 'supervisor'
      ? 'submission.supervisor_username = ? AND UPPER(submission.department) = UPPER(?)'
      : 'UPPER(submission.department) = UPPER(?)';
    const scopeParameters = reviewer.role === 'supervisor'
      ? [reviewer.username, reviewer.department]
      : [reviewer.department];
    const nextStatus = stage.nextStatus;
    const stageAuditSql = stage.reviewedAtColumn
      ? `, ${stage.reviewedAtColumn} = CURRENT_TIMESTAMP, ${stage.reviewedByColumn} = ?`
      : '';
    const stageAuditParameters = stage.reviewedAtColumn ? [reviewer.username] : [];
    const courseworkStatus = decision === 'REVISION_REQUESTED'
      ? 'Revision Requested'
      : reviewer.role === 'department_hod'
        ? 'Qualified'
        : reviewer.role === 'department_scrutinizer'
          ? 'Awaiting HOD Verification'
          : 'Awaiting Department Scrutiny';

    const saveReview = () => {
      db.run(
        `UPDATE rac_coursework_submissions AS submission
         SET status = ?, revision_notes = ?, ${stage.notesColumn} = ?,
             reviewed_at = CURRENT_TIMESTAMP, reviewed_by = ?${stageAuditSql}
         WHERE submission.id = ? AND ${expectedStatus} AND ${scopeSql}`,
        [
          nextStatus,
          decision === 'REVISION_REQUESTED' ? notes : null,
          notes || null,
          reviewer.username,
          ...stageAuditParameters,
          req.params.submission_id,
          ...statusParameters,
          ...scopeParameters
        ],
        function (updateError) {
          if (updateError) return res.status(500).json({ error: 'Could not save coursework review', details: updateError.message });
          if (!this.changes) return res.status(404).json({ error: 'Pending coursework submission not found for this reviewer.' });
          db.run(
            `UPDATE scholars
             SET coursework_status = ?
             WHERE username = (
               SELECT scholar_username FROM rac_coursework_submissions WHERE id = ?
             )`,
            [courseworkStatus, req.params.submission_id],
            scholarError => {
              if (scholarError) return res.status(500).json({ error: 'Review saved, but scholar coursework status could not be updated', details: scholarError.message });
              const sendResponse = notificationsSent => res.json({
                message: decision === 'APPROVED' ? `Coursework advanced to ${nextStatus}.` : 'Revision requested; the scholar may resubmit.',
                status: nextStatus,
                notifications_sent: notificationsSent
              });
              if (nextStatus !== 'QUALIFIED') return sendResponse(0);

              notifyDepartmentOfQualification(req.params.submission_id, (notificationError, recipientsCount) => {
                if (notificationError) {
                  return res.status(500).json({
                    error: 'HOD approval was saved, but department qualification notifications could not be created.',
                    details: notificationError.message
                  });
                }
                sendResponse(recipientsCount);
              });
            }
          );
        }
      );
    };

    if (reviewer.role === 'department_hod' && decision === 'APPROVED') {
      db.get(
        `SELECT COUNT(*) AS course_count, COALESCE(SUM(credits), 0) AS total_credits
         FROM rac_coursework_items WHERE submission_id = ?`,
        [req.params.submission_id],
        (creditError, credits) => {
          if (creditError) return res.status(500).json({
            error: 'Could not verify the coursework credit total.',
            details: creditError.message
          });
          if (!credits || credits.course_count !== 4 ||
              !isValidCourseworkCreditTotal(credits.total_credits)) {
            return res.status(409).json({
              error: 'HOD approval requires exactly four coursework entries totaling 15 to 17 credits.'
            });
          }
          saveReview();
        }
      );
      return;
    }

    saveReview();
  });
};
