const express = require("express");
const router = express.Router();
const scholarController = require("../controllers/scholarController");
const committeeMarksController = require("../controllers/committeeMarksController");

router.get("/dashboard", (req, res) => {
    res.json({ message: "Committee dashboard working" });
});

// Step 3: Selection Interview
router.post("/submit-interview-marks", scholarController.submitInterviewMarks);

// Step 8/9: Load supervisor suggested courseworks for committee review
router.get("/suggested-courseworks", scholarController.getSuggestedCourseworks);

// Step 8/9: Committee decision on suggested courseworks
router.post("/coursework-decision", scholarController.courseworkDecision);

// Step 8 & 9: DC Meeting & Coursework Finalization (manual override if needed)
router.post("/finalize-coursework", scholarController.finalizeCoursework);

// New Committee Marks Routes
router.get("/scholars/:committee_role", (req, res, next) => {
  console.log('[CommitteeRoutes] GET /scholars/:committee_role called with role:', req.params.committee_role);
  committeeMarksController.getScholarsList(req, res);
});
router.post("/submit-marks", committeeMarksController.submitMarks);
router.get("/consolidated-marks", committeeMarksController.getConsolidatedMarks);
router.get("/scholar-marks/:scholar_username", committeeMarksController.getScholarConsolidatedMarks);
router.get("/statistics", committeeMarksController.getMarksStatistics);

module.exports = router;

