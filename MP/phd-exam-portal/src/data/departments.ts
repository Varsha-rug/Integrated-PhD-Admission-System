import type { Department } from '../types';

export const DEPARTMENTS: Department[] = [
  { id: 1,  name: 'Information Technology',                     shortName: 'IT'   },
  { id: 2,  name: 'Computer Science and Engineering',            shortName: 'CSE'  },
  { id: 3,  name: 'Computer Science',                            shortName: 'CS'   },
  { id: 4,  name: 'Electronics and Communication Engineering',   shortName: 'ECE'  },
  { id: 5,  name: 'Electrical and Electronics Engineering',     shortName: 'EEE'  },
  { id: 6,  name: 'Mechanical Engineering',                     shortName: 'ME'   },
  { id: 7,  name: 'Chemical Engineering',                       shortName: 'CHE'  },
  { id: 8,  name: 'Civil Engineering',                          shortName: 'CE'   },
  { id: 9,  name: 'English',                                    shortName: 'ENG'  },
  { id: 10, name: 'Mathematics',                                shortName: 'MATH' },
  { id: 11, name: 'Physics',                                    shortName: 'PHY'  },
  { id: 12, name: 'Chemistry',                                  shortName: 'CHEM' },
  { id: 13, name: 'Electronics and Instrumentation Engineering', shortName: 'EIE'  },
];

export const EXAM_SESSIONS = [
  {
    sessionKey: 'SAT_FN',
    sessionIndex: 1,
    dayName: 'Saturday' as const,
    sessionType: 'FN',
    slotLabel: 'Saturday FN',
    startTime: '09:00',
    endTime: '12:00',
    timeLabel: '09:00 AM – 12:00 PM',
  },
  {
    sessionKey: 'SAT_AN',
    sessionIndex: 2,
    dayName: 'Saturday' as const,
    sessionType: 'AN',
    slotLabel: 'Saturday AN',
    startTime: '14:00',
    endTime: '17:00',
    timeLabel: '02:00 PM – 05:00 PM',
  },
  {
    sessionKey: 'SUN_FN',
    sessionIndex: 3,
    dayName: 'Sunday' as const,
    sessionType: 'FN',
    slotLabel: 'Sunday FN',
    startTime: '09:00',
    endTime: '12:00',
    timeLabel: '09:00 AM – 12:00 PM',
  },
  {
    sessionKey: 'SUN_AN',
    sessionIndex: 4,
    dayName: 'Sunday' as const,
    sessionType: 'AN',
    slotLabel: 'Sunday AN',
    startTime: '14:00',
    endTime: '17:00',
    timeLabel: '02:00 PM – 05:00 PM',
  },
];

export const EXAM_SLOTS = [
  {
    slotLabel: 'Slot 1' as const,
    startTime: '09:00',
    endTime: '12:00',
    timeLabel: '09:00 AM – 12:00 PM',
  },
  {
    slotLabel: 'Slot 2' as const,
    startTime: '14:00',
    endTime: '17:00',
    timeLabel: '02:00 PM – 05:00 PM',
  },
];

export const ACADEMIC_YEAR = '2026–27';
export const EXAM_DURATION = '3 Hours';
export const INSTITUTION_NAME = 'Ph.D. Portal';
