const express = require("express");
const router = express.Router();
const scholarController = require("../controllers/scholarController");
const scholarProfileController = require("../controllers/scholarProfileController");

router.get("/dashboard", (req, res) => {
    res.json({ message: "Admin dashboard working" });
});

// Admin scholar listing for scheduling and approval
router.get("/all-scholars", scholarProfileController.getAllScholars);

// Step 5: DC Meeting Scheduling
router.post("/schedule-dc", scholarController.scheduleDC);

// Step 10: Final Approval
router.post("/final-approval", scholarController.finalApproval);

module.exports = router;

