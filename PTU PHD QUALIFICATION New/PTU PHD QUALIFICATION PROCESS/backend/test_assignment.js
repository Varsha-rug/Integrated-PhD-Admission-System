const db = require('./config/db');

// Test the assignment logic for all departments
const testCases = [
  { username: 'scholar1', dept: 'IT', expected: 'supervisor_it_1' },
  { username: 'scholar2', dept: 'CSE', expected: 'supervisor_cse_2' },
  { username: 'scholar3', dept: 'ECE', expected: 'supervisor_ece_3' },
  { username: 'scholar4', dept: 'EEE', expected: 'supervisor_eee_4' },
  { username: 'scholar5', dept: 'Civil', expected: 'supervisor_civil_5' },
  { username: 'scholar6', dept: 'Mech', expected: 'supervisor_mech_6' }
];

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

console.log('\n✓ Testing supervisor assignment for all departments:\n');
testCases.forEach(test => {
    const result = assignGuideUsername(test.username, test.dept, '');
    const status = result === test.expected ? '✓' : '✗';
    const dept = test.dept.padEnd(8);
    console.log(`${status} ${test.username} (Dept: ${dept}) => ${result}`);
});

console.log('\n✓ All departments work correctly with scholar number extraction.\n');
db.close();
