'use strict';

/**
 * models/departmentsData.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Institutional Departments, 4-Session Weekend Timetable Specification & Conflict Constraints
 *
 * Real 13 Ph.D. Departments from phd_admission_system.eligible_candidates:
 *  1. IT - Information Technology
 *  2. CSE - Computer Science and Engineering
 *  3. CS - Computer Science (Arts & Science)
 *  4. ECE - Electronics and Communication Engineering
 *  5. EEE - Electrical and Electronics Engineering
 *  6. ME - Mechanical Engineering (Separate department; Mechatronics is NOT a Ph.D. department)
 *  7. CHE - Chemical Engineering
 *  8. CE - Civil Engineering
 *  9. ENG - English (Arts & Science)
 * 10. MATH - Mathematics (Arts & Science; alias MAT)
 * 11. PHY - Physics (Arts & Science)
 * 12. CHEM - Chemistry (Arts & Science; alias Chemistry / CHY)
 * 13. EIE - Electronics and Instrumentation Engineering
 */

const DEPARTMENTS = [
  { id: 1,  name: 'Information Technology',                     shortName: 'IT',   aliases: ['IT'] },
  { id: 2,  name: 'Computer Science and Engineering',            shortName: 'CSE',  aliases: ['CSE'] },
  { id: 3,  name: 'Computer Science',                            shortName: 'CS',   aliases: ['CS'] },
  { id: 4,  name: 'Electronics and Communication Engineering',   shortName: 'ECE',  aliases: ['ECE'] },
  { id: 5,  name: 'Electrical and Electronics Engineering',     shortName: 'EEE',  aliases: ['EEE'] },
  { id: 6,  name: 'Mechanical Engineering',                     shortName: 'ME',   aliases: ['ME'] },
  { id: 7,  name: 'Chemical Engineering',                       shortName: 'CHE',  aliases: ['CHE'] },
  { id: 8,  name: 'Civil Engineering',                          shortName: 'CE',   aliases: ['CE', 'CIV'] },
  { id: 9,  name: 'English',                                    shortName: 'ENG',  aliases: ['ENG'] },
  { id: 10, name: 'Mathematics',                                shortName: 'MATH', aliases: ['MATH', 'MAT'] },
  { id: 11, name: 'Physics',                                    shortName: 'PHY',  aliases: ['PHY'] },
  { id: 12, name: 'Chemistry',                                  shortName: 'CHEM', aliases: ['CHEM', 'CHEMISTRY', 'CHY'] },
  { id: 13, name: 'Electronics and Instrumentation Engineering', shortName: 'EIE',  aliases: ['EIE', 'EI'] },
];

/**
 * Arts and Science departments include CS, Physics, Chemistry, Mathematics, and English.
 */
const ARTS_AND_SCIENCE_DEPTS = ['CS', 'PHY', 'CHEM', 'MATH', 'ENG'];

/**
 * Explicit Department Conflict Rules:
 * - Chemical Engineering ↔ Civil Engineering: different sessions.
 * - ECE, CSE, and IT: all three must occupy different sessions.
 * - EIE, IT, and EEE: all three must occupy different sessions.
 * - CSE ↔ IT: different sessions.
 * - CS is an Arts and Science department; it has no predefined conflict relationship with CSE or IT.
 * - Mechanical Engineering is a separate department.
 * - Arts and Science departments include CS, Physics, Chemistry, Mathematics, and English.
 */
const EXPLICIT_CONFLICT_RULES = [
  {
    ruleId: 'CHE_CE',
    departments: ['CHE', 'CE'],
    description: 'Chemical Engineering ↔ Civil Engineering: different sessions.',
  },
  {
    ruleId: 'ECE_CSE_IT',
    departments: ['ECE', 'CSE', 'IT'],
    description: 'ECE, CSE, and IT: all three must occupy different sessions.',
  },
  {
    ruleId: 'EIE_IT_EEE',
    departments: ['EIE', 'IT', 'EEE'],
    description: 'EIE, IT, and EEE: all three must occupy different sessions.',
  },
  {
    ruleId: 'CSE_IT',
    departments: ['CSE', 'IT'],
    description: 'CSE ↔ IT: different sessions.',
  },
];

/**
 * 4 Discrete Sessions across one Saturday and Sunday:
 * 1. Saturday FN
 * 2. Saturday AN
 * 3. Sunday FN
 * 4. Sunday AN
 */
const FOUR_WEEKEND_SESSIONS = [
  {
    sessionKey: 'SAT_FN',
    sessionIndex: 1,
    dayName: 'Saturday',
    sessionType: 'FN',
    slotLabel: 'Saturday FN',
    defaultStartTime: '09:00',
    defaultEndTime: '12:00',
    defaultTimeLabel: '09:00 AM – 12:00 PM',
  },
  {
    sessionKey: 'SAT_AN',
    sessionIndex: 2,
    dayName: 'Saturday',
    sessionType: 'AN',
    slotLabel: 'Saturday AN',
    defaultStartTime: '14:00',
    defaultEndTime: '17:00',
    defaultTimeLabel: '02:00 PM – 05:00 PM',
  },
  {
    sessionKey: 'SUN_FN',
    sessionIndex: 3,
    dayName: 'Sunday',
    sessionType: 'FN',
    slotLabel: 'Sunday FN',
    defaultStartTime: '09:00',
    defaultEndTime: '12:00',
    defaultTimeLabel: '09:00 AM – 12:00 PM',
  },
  {
    sessionKey: 'SUN_AN',
    sessionIndex: 4,
    dayName: 'Sunday',
    sessionType: 'AN',
    slotLabel: 'Sunday AN',
    defaultStartTime: '14:00',
    defaultEndTime: '17:00',
    defaultTimeLabel: '02:00 PM – 05:00 PM',
  },
];

const DEFAULT_EXAM_CONFIG = {
  examinationName: 'Ph.D. Entrance Examination',
  academicYear: '2026–27',
  numberOfWeekends: 1,
  startDate: '2026-09-12', // Saturday
  endDate: '2026-09-13',   // Sunday
  examDuration: '3 Hours',
  morningSlotStart: '09:00 AM',
  morningSlotEnd: '12:00 PM',
  afternoonSlotStart: '02:00 PM',
  afternoonSlotEnd: '05:00 PM',
};

/**
 * Priority Preferences Specification:
 * - Primary: Sunday FN
 * - Secondary: Sunday AN
 * - Third: Saturday FN, when required by candidates eligible for all three departments in a linked group.
 * - CSE primary, IT secondary, CS third only where applicable.
 * - ECE primary, EEE secondary, EIE third.
 * - No Mechatronics exam.
 */
const PRIORITY_PREFERENCES = [
  { department: 'CSE', preferredSession: 'SUN_FN', priority: 'Primary',   reason: 'CSE primary' },
  { department: 'IT',  preferredSession: 'SUN_AN', priority: 'Secondary', reason: 'IT secondary' },
  { department: 'CS',  preferredSession: 'SAT_FN', priority: 'Third',     reason: 'CS third where applicable (linked group candidate separation)' },
  { department: 'ECE', preferredSession: 'SUN_FN', priority: 'Primary',   reason: 'ECE primary' },
  { department: 'EEE', preferredSession: 'SUN_AN', priority: 'Secondary', reason: 'EEE secondary' },
  { department: 'EIE', preferredSession: 'SAT_FN', priority: 'Third',     reason: 'EIE third' },
];

module.exports = {
  DEPARTMENTS,
  ARTS_AND_SCIENCE_DEPTS,
  EXPLICIT_CONFLICT_RULES,
  FOUR_WEEKEND_SESSIONS,
  DEFAULT_EXAM_CONFIG,
  PRIORITY_PREFERENCES,
};
