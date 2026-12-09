const express = require("express");
const router = express.Router();
const supervisorController = require("../controllers/supervisorController");

console.log('[SupervisorRoutes] Module loaded');

router.get("/dashboard", (req, res) => {
    console.log('[SupervisorRoutes] /dashboard endpoint hit');
    res.json({ message: "Supervisor dashboard working" });
});

// Test route
router.get("/test", (req, res) => {
    console.log('[SupervisorRoutes] /test endpoint hit');
    res.json({ message: "Supervisor test route working" });
});

// Get available courses
router.get("/available-courses", supervisorController.getAvailableCourses);

// Get supervisor info and verify department
router.get("/verify/:supervisor_username", supervisorController.verifySupervisorDepartment);

// Get all scholars assigned to this supervisor (as guide)
router.get("/:supervisor_username/scholars", supervisorController.getSupervisorScholars);

// Get scholars by department (for viewing all department scholars)
router.get("/:supervisor_username/department/:department/scholars", supervisorController.getDepartmentScholars);

// Get scholar detail with documents (authorization check included)
router.get("/:supervisor_username/scholar/:scholar_username", supervisorController.getScholarDetail);

// View scholar card - full profile and documents
router.get("/:supervisor_username/view-scholar-card/:scholar_username", supervisorController.viewScholarCard);

// Get guide's students with document count
router.get("/:supervisor_username/guide-students", supervisorController.getGuideStudentsWithDocuments);

// Step 7: Suggest Coursework
router.post("/suggest-courses", supervisorController.suggestCourses);
router.get("/rac/options/:supervisor_username", supervisorController.getRacOptions);
router.post("/rac", supervisorController.createRacSubmission);
router.get("/rac/inbox/:associate_dean_username", supervisorController.getAssociateDeanRacSubmissions);
router.post("/rac/select-members", supervisorController.selectRacMembers);

console.log('[SupervisorRoutes] registered paths:', router.stack.filter(layer => layer.route).map(layer => ({ path: layer.route.path, methods: Object.keys(layer.route.methods) })));

module.exports = router;