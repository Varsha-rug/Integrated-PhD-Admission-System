const db = require("../config/db");

// Get supervisor-approved requests
exports.getRequests = (req, res) => {
  const sql = `
    SELECT * FROM exams 
    WHERE supervisor_status='APPROVED' AND committee_status='PENDING'
  `;

  db.all(sql, [], (err, rows) => {
    if (err) return res.status(500).json({ error: "Fetch failed" });
    res.json(rows);
  });
};

// Update committee status
exports.updateStatus = (req, res) => {
  const { exam_id, action } = req.body; // APPROVED / REJECTED

  const sql = `
    UPDATE exams 
    SET committee_status=?, status=?
    WHERE id=?
  `;

  const status = action === "APPROVED" ? "COMMITTEE_APPROVED" : "REJECTED";

  db.run(sql, [action, status, exam_id], function (err) {
    if (err) return res.status(500).json({ error: "Update failed" });
    res.json({ message: "Committee decision updated" });
  });
};
