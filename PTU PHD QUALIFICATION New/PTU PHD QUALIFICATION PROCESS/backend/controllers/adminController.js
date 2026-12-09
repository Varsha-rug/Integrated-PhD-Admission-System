const db = require("../config/db");

// Get committee-approved requests
exports.getRequests = (req, res) => {
  const sql = `
    SELECT * FROM exams 
    WHERE committee_status='APPROVED' AND admin_status='PENDING'
  `;

  db.all(sql, [], (err, rows) => {
    if (err) return res.status(500).json({ error: "Fetch failed" });
    res.json(rows);
  });
};

// Final admin decision
exports.updateStatus = (req, res) => {
  const { exam_id, action } = req.body; // APPROVED / REJECTED

  const sql = `
    UPDATE exams 
    SET admin_status=?, status=?
    WHERE id=?
  `;

  const status = action === "APPROVED" ? "FINAL_APPROVED" : "REJECTED";

  db.run(sql, [action, status, exam_id], function (err) {
    if (err) return res.status(500).json({ error: "Update failed" });
    res.json({ message: "Final decision recorded" });
  });
};
