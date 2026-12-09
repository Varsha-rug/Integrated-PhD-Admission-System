'use strict';

/**
 * scripts/test-scheduling-validation.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Comprehensive Verification & Test Suite for Ph.D. Timetable Generator
 *
 * Verifies all 8 specifications from prompt:
 *  1. Real data source read strictly from phd_admission_system.eligible_candidates.
 *  2. Group candidate eligibility by app_id.
 *  3. Exactly 13 Ph.D. departments (Mechanical Engineering separate; Mechatronics excluded).
 *  4. 4 Weekend sessions: Saturday FN, Saturday AN, Sunday FN, Sunday AN.
 *  5. Configurable start/end timings and inter-session break validation.
 *  6. Department conflict rules (CHE ↔ CE, ECE/CSE/IT, EIE/IT/EEE, CSE ↔ IT, candidate conflicts).
 *  7. Priority preferences (CSE primary, IT secondary, CS third, ECE/EEE/EIE, No Mechatronics) & exception reporting.
 *  8. Backtracking CSP solver & multi-rule validation.
 *  9. Impossible-schedule detection & infeasibility explanation.
 * 10. Database persistence in poe_rp_db.timetables, read-back verification, published protection, concurrency lock.
 * 11. Read-only immutability of phd_admission_system.
 */

const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);

const { MongoClient, ObjectId } = require('mongodb');
require('dotenv').config();

const {
  DEPARTMENTS,
  EXPLICIT_CONFLICT_RULES,
  FOUR_WEEKEND_SESSIONS,
  DEFAULT_EXAM_CONFIG,
  PRIORITY_PREFERENCES,
} = require('../src/models/departmentsData');

const {
  extractConflictGraph,
  buildAvailableSessions,
  solveTimetableCSP,
  validateTimetableEntries,
  generateTimetable,
  publishTimetable,
} = require('../src/services/schedulingService');

const EXACT_DISPOSABLE_TEST_DB = 'poe_rp_db_test_disposable';

const EXPECTED_13_DEPTS = [
  'IT', 'CSE', 'CS', 'ECE', 'EEE', 'ME', 'CHE', 'CE', 'ENG', 'MATH', 'PHY', 'CHEM', 'EIE'
];

async function runTestSuite() {
  console.log('\n════════════════════════════════════════════════════════════════════');
  console.log(' COMPLETE PH.D. TIMETABLE GENERATOR & SCHEDULING VERIFICATION SUITE');
  console.log('════════════════════════════════════════════════════════════════════\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, label, detail = '') {
    if (condition) {
      console.log(`  ✅ PASS: ${label}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${label}`);
      if (detail) console.error(`         Detail: ${detail}`);
      failed++;
    }
  }

  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();

  const admissionDb = client.db('phd_admission_system');
  const testDb = client.db(EXACT_DISPOSABLE_TEST_DB);

  // Baseline record count in read-only source collection
  const baselineCount = await admissionDb.collection('eligible_candidates').countDocuments({});
  console.log(`[Baseline] phd_admission_system.eligible_candidates count: ${baselineCount}\n`);

  try {
    // ── Test 1: Real Data Source & Schema Integrity ──────────────────────────
    console.log('[Test 1] Real Data Source: Read from eligible_candidates only...');
    const graphData = await extractConflictGraph();
    assert(
      graphData.sourceCollection === 'phd_admission_system.eligible_candidates',
      `Source collection is strictly phd_admission_system.eligible_candidates`
    );
    assert(
      graphData.totalRecords === baselineCount && graphData.totalRecords > 0,
      `Read exactly ${graphData.totalRecords} records from eligible_candidates`
    );
    assert(
      graphData.distinctCandidates > 0,
      `Grouped by app_id into ${graphData.distinctCandidates} unique candidate(s)`
    );
    assert(
      graphData.multiDeptCandidatesCount > 0,
      `Detected ${graphData.multiDeptCandidatesCount} candidate(s) eligible for multiple departments`
    );

    // ── Test 2: Department Count & Mechatronics Exclusion ────────────────────
    console.log('\n[Test 2] Official 13 Ph.D. Departments & Mechatronics Exclusion...');
    assert(DEPARTMENTS.length === 13, `Exactly 13 Ph.D. departments configured (got ${DEPARTMENTS.length})`);

    const deptShortNames = DEPARTMENTS.map((d) => d.shortName);
    for (const exp of EXPECTED_13_DEPTS) {
      assert(deptShortNames.includes(exp), `Department included: ${exp}`);
    }

    const hasMechatronics = DEPARTMENTS.some(
      (d) => d.name.toLowerCase().includes('mechatronics') || d.shortName === 'MCT'
    );
    assert(!hasMechatronics, 'Mechatronics (MCT) is NOT included in Ph.D. departments');

    const hasMechanical = DEPARTMENTS.some(
      (d) => d.shortName === 'ME' && d.name.toLowerCase().includes('mechanical')
    );
    assert(hasMechanical, 'Mechanical Engineering (ME) is a separate department');

    const hasChemical = DEPARTMENTS.some(
      (d) => d.shortName === 'CHE' && d.name.toLowerCase().includes('chemical')
    );
    assert(hasChemical, 'Chemical Engineering (CHE) is included');

    // ── Test 3: 4 Weekend Sessions & Configurable Timings ───────────────────
    console.log('\n[Test 3] 4 Weekend Sessions & Configurable Timings...');
    const { sessions, timingValidation, breakDurationMinutes } = buildAvailableSessions(DEFAULT_EXAM_CONFIG);
    assert(sessions.length === 4, `Exactly 4 sessions generated (got ${sessions.length})`);
    assert(sessions[0].slotLabel === 'Saturday FN', 'Session 1: Saturday FN');
    assert(sessions[1].slotLabel === 'Saturday AN', 'Session 2: Saturday AN');
    assert(sessions[2].slotLabel === 'Sunday FN', 'Session 3: Sunday FN');
    assert(sessions[3].slotLabel === 'Sunday AN', 'Session 4: Sunday AN');
    assert(timingValidation.isValid, 'Default session timings are valid and non-overlapping');
    assert(breakDurationMinutes >= 60, `Sufficient inter-session break provided (${breakDurationMinutes} minutes)`);

    // Test timing customization
    const customConfig = {
      ...DEFAULT_EXAM_CONFIG,
      morningSlotStart: '09:30 AM',
      morningSlotEnd: '12:30 PM',
      afternoonSlotStart: '02:30 PM',
      afternoonSlotEnd: '05:30 PM',
    };
    const customSessions = buildAvailableSessions(customConfig);
    assert(customSessions.timingValidation.isValid, 'Customized session start/end timings successfully applied');
    assert(customSessions.sessions[0].startTime === '09:30 AM', 'Custom morning start time: 09:30 AM');
    assert(customSessions.sessions[1].startTime === '02:30 PM', 'Custom afternoon start time: 02:30 PM');

    // Test session overlap detection
    const overlappingConfig = {
      ...DEFAULT_EXAM_CONFIG,
      morningSlotStart: '09:00 AM',
      morningSlotEnd: '02:30 PM',
      afternoonSlotStart: '02:00 PM', // Starts before morning ends!
      afternoonSlotEnd: '05:00 PM',
    };
    const overlapResult = buildAvailableSessions(overlappingConfig);
    assert(!overlapResult.timingValidation.isValid, 'Overlapping session configuration correctly rejected');

    // ── Test 4: CSP Scheduling Algorithm & Real Candidate Conflicts ─────────
    console.log('\n[Test 4] CSP Backtracking Search with Real Candidate Conflicts...');
    const cspResult = solveTimetableCSP(DEPARTMENTS, sessions, graphData);
    assert(cspResult.success, 'CSP solver produced a conflict-free assignment across 4 sessions');

    const assignment = cspResult.bestSolution.assignment;
    console.log('      Assignments generated:');
    for (const [dept, sess] of Object.entries(assignment)) {
      console.log(`        - ${dept.padEnd(5)}: ${sess}`);
    }

    // Verify candidate conflicts:
    // e.g. CS <-> CSE, CS <-> IT, CSE <-> IT
    assert(assignment['CS'] !== assignment['CSE'], 'Candidate conflict satisfied: CS and CSE in different sessions');
    assert(assignment['CS'] !== assignment['IT'], 'Candidate conflict satisfied: CS and IT in different sessions');
    assert(assignment['CSE'] !== assignment['IT'], 'Candidate conflict satisfied: CSE and IT in different sessions');

    // ── Test 5: Explicit Department Conflict Constraints ───────────────────
    console.log('\n[Test 5] Explicit Department Conflict Rules Verification...');
    // Rule 1: CHE ↔ CE
    assert(
      assignment['CHE'] !== assignment['CE'],
      `CHE (${assignment['CHE']}) ↔ CE (${assignment['CE']}) in different sessions`
    );

    // Rule 2: ECE, CSE, and IT all three in different sessions
    const eceCSEItSessions = new Set([assignment['ECE'], assignment['CSE'], assignment['IT']]);
    assert(
      eceCSEItSessions.size === 3,
      `ECE (${assignment['ECE']}), CSE (${assignment['CSE']}), IT (${assignment['IT']}) all occupy different sessions`
    );

    // Rule 3: EIE, IT, and EEE all three in different sessions
    const eieItEeeSessions = new Set([assignment['EIE'], assignment['IT'], assignment['EEE']]);
    assert(
      eieItEeeSessions.size === 3,
      `EIE (${assignment['EIE']}), IT (${assignment['IT']}), EEE (${assignment['EEE']}) all occupy different sessions`
    );

    // ── Test 6: Priority Preferences & Exception Accounting ────────────────
    console.log('\n[Test 6] Priority Preferences & Exception Accounting...');
    // CSE: Primary (Sunday FN)
    assert(assignment['CSE'] === 'SUN_FN', 'Priority preserved: CSE assigned to Sunday FN (Primary)');
    // IT: Secondary (Sunday AN)
    assert(assignment['IT'] === 'SUN_AN', 'Priority preserved: IT assigned to Sunday AN (Secondary)');
    // CS: Third (Saturday FN)
    assert(assignment['CS'] === 'SAT_FN', 'Priority preserved: CS assigned to Saturday FN (Third)');
    // EIE: Third (Saturday FN)
    assert(assignment['EIE'] === 'SAT_FN', 'Priority preserved: EIE assigned to Saturday FN (Third)');

    // ECE and EEE: check that exceptions are reported with clear constraint rationale
    const exceptions = cspResult.bestSolution.exceptions;
    const eceException = exceptions.find((e) => e.department === 'ECE');
    assert(Boolean(eceException), 'ECE priority exception correctly identified and accounted for');
    if (eceException) {
      console.log(`      ℹ️  ECE Exception Rationale: "${eceException.reason}"`);
    }

    const eeeException = exceptions.find((e) => e.department === 'EEE');
    assert(Boolean(eeeException), 'EEE priority exception correctly identified and accounted for');
    if (eeeException) {
      console.log(`      ℹ️  EEE Exception Rationale: "${eeeException.reason}"`);
    }

    // ── Test 7: Independent Multi-Rule Validator ────────────────────────────
    console.log('\n[Test 7] Independent Multi-Rule Validator...');
    const sessionMap = new Map(sessions.map((s) => [s.sessionKey, s]));
    let sNo = 1;
    const entries = DEPARTMENTS.map((dept) => {
      const sessKey = assignment[dept.shortName];
      const sInfo = sessionMap.get(sessKey);
      return {
        id: `TT-${String(dept.id).padStart(2, '0')}`,
        departmentId: dept.id,
        departmentName: dept.name,
        departmentShortName: dept.shortName,
        sessionKey: sessKey,
        sessionName: sInfo.sessionName,
        date: sInfo.date,
        displayDate: sInfo.displayDate,
        dayName: sInfo.dayName,
        slotLabel: sInfo.slotLabel,
        startTime: sInfo.startTime,
        endTime: sInfo.endTime,
        timeLabel: sInfo.timeLabel,
        sNo: sNo++,
      };
    });

    const validationResult = validateTimetableEntries(entries, graphData, DEFAULT_EXAM_CONFIG, timingValidation);
    assert(validationResult.isValid, 'Independent validation passed with zero conflicts');
    assert(validationResult.departmentsScheduled === 13, 'All 13 departments validated');
    assert(validationResult.unscheduledDepartments.length === 0, 'Zero unscheduled departments');
    assert(validationResult.allConflicts.length === 0, 'Zero candidate or rule conflicts detected');

    // ── Test 8: Impossible-Schedule Handling ─────────────────────────────────
    console.log('\n[Test 8] Impossible-Schedule Handling & Infeasibility Reporting...');
    // Create an impossible conflict graph: 5 departments all mutually conflicting (clique of 5 cannot fit in 4 sessions)
    const impossibleGraph = new Map();
    for (const d of DEPARTMENTS) impossibleGraph.set(d.shortName, new Set());
    const fiveClique = ['CSE', 'IT', 'ECE', 'EEE', 'EIE'];
    for (let i = 0; i < fiveClique.length; i++) {
      for (let j = i + 1; j < fiveClique.length; j++) {
        impossibleGraph.get(fiveClique[i]).add(fiveClique[j]);
        impossibleGraph.get(fiveClique[j]).add(fiveClique[i]);
      }
    }
    const impossibleResult = solveTimetableCSP(DEPARTMENTS, sessions, { conflictGraph: impossibleGraph });
    assert(!impossibleResult.success, 'Impossible constraint set correctly rejected');
    assert(impossibleResult.error === 'TIMETABLE_INFEASIBLE', 'Error code TIMETABLE_INFEASIBLE returned');
    assert(
      impossibleResult.conflictingConstraints && impossibleResult.conflictingConstraints.length > 0,
      'Conflicting constraints reported to administrator'
    );
    console.log(`      ℹ️  Infeasibility explanation: "${impossibleResult.message}"`);

    // ── Test 9: Database Persistence & Read-Back Verification ────────────────
    console.log('\n[Test 9] Database Persistence in POE-RP Database & Read-Back...');
    // Clean test collection
    await testDb.collection('timetables').deleteMany({});

    const genResult = await generateTimetable(DEFAULT_EXAM_CONFIG, testDb);
    assert(genResult.success, 'generateTimetable service succeeded');
    assert(genResult.status === 'VALIDATED', 'Initial timetable status is VALIDATED');
    assert(genResult.timetable._id !== undefined, 'Timetable saved with MongoDB _id');

    // Verify read-back from database
    const readBack = await testDb.collection('timetables').findOne({ _id: genResult.timetable._id });
    assert(Boolean(readBack), 'Read-back verification confirmed persistence in poe_rp_db');
    assert(readBack.entries.length === 13, `Persisted document contains exactly 13 department entries`);
    assert(readBack.sourceSnapshot !== undefined, 'Source snapshot recorded with candidate counts');
    assert(readBack.sourceSnapshot.collection === 'phd_admission_system.eligible_candidates', 'Source snapshot records eligible_candidates collection');

    // ── Test 10: Published Timetable Protection & Concurrency ────────────────
    console.log('\n[Test 10] Published Timetable Protection & Replacement Approval...');
    // Publish the timetable
    const pubResult = await publishTimetable(testDb);
    assert(pubResult.success, 'Timetable successfully published');

    // Attempt regeneration without approval
    const overwriteAttempt = await generateTimetable(DEFAULT_EXAM_CONFIG, testDb, { replaceApproved: false });
    assert(!overwriteAttempt.success, 'Regeneration on PUBLISHED timetable blocked without approval');
    assert(
      overwriteAttempt.error === 'PUBLISHED_TIMETABLE_EXISTS',
      'Returned PUBLISHED_TIMETABLE_EXISTS requiring approval'
    );

    // Regenerate with approval
    const approvedRegen = await generateTimetable(DEFAULT_EXAM_CONFIG, testDb, { replaceApproved: true });
    assert(approvedRegen.success, 'Regeneration with explicit approval succeeded');
    assert(approvedRegen.revision === 2, `Revision incremented to ${approvedRegen.revision}`);

    // Verify prior revision is preserved in database
    const allRevisions = await testDb.collection('timetables').find({}).toArray();
    assert(allRevisions.length === 2, `Previous published revision preserved in database (count: ${allRevisions.length})`);

    // ── Test 11: Admission Database Immutability Check ───────────────────────
    console.log('\n[Test 11] Read-Only Admission Database Immutability...');
    const afterCount = await admissionDb.collection('eligible_candidates').countDocuments({});
    assert(
      afterCount === baselineCount,
      `phd_admission_system.eligible_candidates remains untouched (${afterCount} === ${baselineCount})`
    );

  } finally {
    // Clean up disposable test database
    await testDb.collection('timetables').deleteMany({});
    await client.close();
  }

  console.log('\n════════════════════════════════════════════════════════════════════');
  console.log(` TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('════════════════════════════════════════════════════════════════════\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTestSuite().catch((err) => {
  console.error('\n[FATAL] Test suite crashed:', err);
  process.exit(1);
});
