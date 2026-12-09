/**
 * Comprehensive Test Script to Validate Scholar2 End-to-End Flow
 * Tests: Scholar2 CSE → supervisor_cse_2 assignment
 */

const db = require("./config/db");
const scholarController = require("./controllers/scholarController");
const supervisorController = require("./controllers/supervisorController");
const scholarProfileController = require("./controllers/scholarProfileController");

console.log("\n========== FLOW TEST: Scholar2 CSE to Supervisor_CSE_2 ==========\n");

// Test 1: Verify assignGuideUsername logic
console.log("TEST 1: assignGuideUsername Logic");
console.log("--------------------------------");
const testCases = [
    { username: 'scholar2', dept: 'CSE', expected: 'supervisor_cse_2' },
    { username: 'scholar1', dept: 'IT', expected: 'supervisor_it_1' },
    { username: 'scholar3', dept: 'ECE', expected: 'supervisor_ece_3' },
];

testCases.forEach(test => {
    const result = scholarProfileController.assignGuideUsername(test.username, test.dept, null);
    const pass = result === test.expected;
    console.log(`  ${pass ? '✓' : '✗'} ${test.username} + ${test.dept} → ${result} (expected: ${test.expected})`);
});

// Test 2: Check database seed data
console.log("\n\nTEST 2: Database Seed Data");
console.log("---------------------------");

setTimeout(() => {
    // Check users table for scholar2
    db.get("SELECT * FROM users WHERE username = 'scholar2'", (err, row) => {
        if (err) {
            console.error("  ✗ Error querying users table:", err.message);
        } else if (row) {
            const deptMatch = row.department === 'CSE';
            console.log(`  ${deptMatch ? '✓' : '✗'} users.scholar2 department = ${row.department} (expected: CSE)`);
            console.log(`    → role: ${row.role}, full_name: ${row.full_name}`);
        } else {
            console.log("  ✗ scholar2 not found in users table");
        }
    });

    // Check scholars table for scholar2
    db.get("SELECT * FROM scholars WHERE username = 'scholar2'", (err, row) => {
        if (err) {
            console.error("  ✗ Error querying scholars table:", err.message);
        } else if (row) {
            const deptMatch = row.department === 'CSE';
            const guideMatch = row.guide_username === 'supervisor_cse_2';
            console.log(`  ${deptMatch ? '✓' : '✗'} scholars.scholar2 department = ${row.department} (expected: CSE)`);
            console.log(`  ${guideMatch ? '✓' : '✗'} scholars.scholar2 guide_username = ${row.guide_username} (expected: supervisor_cse_2)`);
        } else {
            console.log("  ✗ scholar2 not found in scholars table (seed data not yet loaded)");
        }
    });

    // Check supervisors exist
    setTimeout(() => {
        db.get("SELECT * FROM users WHERE username = 'supervisor_cse_2'", (err, row) => {
            if (err) {
                console.error("  ✗ Error querying supervisor_cse_2:", err.message);
            } else if (row) {
                console.log(`  ✓ supervisor_cse_2 exists in users table (dept: ${row.department})`);
            } else {
                console.log("  ✗ supervisor_cse_2 not found (seed data not yet loaded)");
            }
        });
    }, 200);
}, 500);

// Test 3: Simulate upload flow
console.log("\n\nTEST 3: Simulate Upload Flow");
console.log("-----------------------------");
console.log("  (Skipped - requires file upload; manual testing recommended)");
console.log("  To test manually:");
console.log("    1. Login as scholar2 / ptu123");
console.log("    2. Go to upload_initial_docs.html");
console.log("    3. Select dept = 'CSE'");
console.log("    4. Upload required documents");
console.log("    5. Verify guides_username = 'supervisor_cse_2' in DB");

// Test 4: Verify supervisor fetch logic
console.log("\n\nTEST 4: Supervisor Scholar Fetch Logic");
console.log("--------------------------------------");
setTimeout(() => {
    db.all("SELECT username, department, guide_username FROM scholars WHERE overall_status IS NOT NULL", (err, rows) => {
        if (err) {
            console.error("  ✗ Error querying scholars:", err.message);
        } else {
            console.log(`  Found ${rows ? rows.length : 0} scholars in database`);
            if (rows && rows.length > 0) {
                rows.slice(0, 3).forEach(scholar => {
                    const expected = scholarProfileController.assignGuideUsername(
                        scholar.username, 
                        scholar.department, 
                        scholar.guide_username
                    );
                    const match = expected === scholar.guide_username;
                    console.log(`    ${match ? '✓' : '✗'} ${scholar.username}: dept=${scholar.department}, guide=${scholar.guide_username} (expected: ${expected})`);
                });
            }
        }
    });
}, 1000);

console.log("\n========== Test Summary ==========");
console.log("Tests 1-2 complete immediately");
console.log("Tests 3-4 require database initialization");
console.log("Run server first: npm start");
console.log("==================================\n");
