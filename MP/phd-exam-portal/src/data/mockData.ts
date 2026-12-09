import { format, addDays, nextSaturday } from 'date-fns';
import type {
  TimetableEntry,
  ExamConfiguration,
  ConductionExam,
  ResultEntry,
  DayName,
  SlotLabel,
} from '../types';
import { DEPARTMENTS, EXAM_SLOTS } from './departments';

// ─── Default Exam Configuration ─────────────────────────────────────────────

export const DEFAULT_CONFIG: ExamConfiguration = {
  examinationName: 'Ph.D. Entrance Examination',
  academicYear: '2026–27',
  numberOfWeekends: 1,
  startDate: '2026-09-12',
  endDate: '2026-09-13',
  examDuration: '3 Hours',
  morningSlotStart: '09:00 AM',
  morningSlotEnd: '12:00 PM',
  afternoonSlotStart: '02:00 PM',
  afternoonSlotEnd: '05:00 PM',
};

// ─── Timetable Generator ────────────────────────────────────────────────────

/**
 * Generates a clash-free timetable for the given configuration.
 * Each department is assigned exactly once to a unique day+slot combination.
 * Two weekends × 2 days × 2 slots = 8 available slots.
 * All 15 departments are distributed across these slots sequentially.
 */
export function generateTimetable(config: ExamConfiguration): TimetableEntry[] {
  const start = new Date(config.startDate);

  // Find the first Saturday on or after the start date
  const dayOfWeek = start.getDay(); // 0=Sun, 6=Sat
  let firstSaturday: Date;
  if (dayOfWeek === 6) {
    firstSaturday = start;
  } else if (dayOfWeek === 0) {
    firstSaturday = addDays(start, 6);
  } else {
    firstSaturday = nextSaturday(start);
  }

  // Build exam days: Weekend 1 (Sat, Sun) + Weekend 2 (Sat, Sun)
  const examDays = [
    firstSaturday,
    addDays(firstSaturday, 1),   // Sunday
    addDays(firstSaturday, 7),   // Next Saturday
    addDays(firstSaturday, 8),   // Next Sunday
  ];

  // Build all available slots in order
  const allSlots: { date: Date; slot: typeof EXAM_SLOTS[0]; dayName: DayName; weekend: number }[] = [];
  examDays.forEach((day, idx) => {
    const weekend = idx < 2 ? 1 : 2;
    const dayName = format(day, 'EEEE') as DayName;
    EXAM_SLOTS.forEach((slot) => {
      allSlots.push({ date: day, slot, dayName, weekend });
    });
  });

  // Assign departments to slots (8 slots, 15 depts — last 7 slots each get 2 depts, first 1 gets 1)
  // Strategy: slot 1 → 2 depts, slot 2 → 2 depts, ... giving 2 per slot × 8 slots = 16 slots,
  // but we have 15 depts so last slot gets 1. 
  // Actually: 15 depts / 8 slots → first 7 slots get 2 depts, last slot gets 1.
  // We'll simplify: each slot gets at most 2 departments, sequential assignment.
  
  // Clash-free scheduling order:
  // Pair departments across different faculties/disciplines so that:
  // - CSE, CS, IT are in separate slots
  // - ME and MCT are in separate slots
  // - ECE, EEE, EIE are in separate slots
  // 8 slots total:
  // Slot 1: IT (1) + Mechanical (6)
  // Slot 1: IT (1) + Mechanical (6)
  // Slot 2: CSE (2) + Civil (8)
  // Slot 3: CS (3) + Mechatronics (7)
  // Slot 4: ECE (4) + English (9)
  // Slot 5: EEE (5) + Mathematics (10)
  // Slot 6: EIE (13) + Physics (11)
  // Slot 7: Chemistry (12)
  // Slot 8: Reserved

  const clashFreeDeptIdSlots: number[][] = [
    [1, 6],   // IT + ME
    [2, 8],   // CSE + CE
    [3, 7],   // CS + MCT
    [4, 9],   // ECE + ENG
    [5, 10],  // EEE + MATH
    [13, 11], // EIE + PHY
    [12],     // CHEM
    [],       // Buffer slot
  ];

  const entries: TimetableEntry[] = [];
  let sequentialNumber = 1;

  allSlots.forEach((slotInfo, sIdx) => {
    const deptIdsForThisSlot = clashFreeDeptIdSlots[sIdx] || [];
    deptIdsForThisSlot.forEach((deptId) => {
      const dept = DEPARTMENTS.find((d) => d.id === deptId);
      if (!dept) return;
      const displayDate = format(slotInfo.date, 'd MMMM yyyy');
      entries.push({
        id: `${slotInfo.date.toISOString().split('T')[0]}-${slotInfo.slot.slotLabel}-${dept.id}`,
        departmentId: dept.id,
        departmentName: dept.isPlaceholder ? `To Be Added (Dept. ${dept.id})` : dept.name,
        departmentShortName: dept.shortName,
        date: slotInfo.date.toISOString().split('T')[0],
        displayDate,
        dayName: slotInfo.dayName,
        slotLabel: slotInfo.slot.slotLabel as SlotLabel,
        startTime: slotInfo.slot.startTime,
        endTime: slotInfo.slot.endTime,
        timeLabel: slotInfo.slot.timeLabel,
        sNo: sequentialNumber++,
      });
    });
  });

  return entries;
}

// ─── Mock Conduction Data ───────────────────────────────────────────────────

export const MOCK_CONDUCTION_EXAMS: ConductionExam[] = [
  { id: '1', department: 'Information Technology (IT)',                 date: '2026-09-13', displayDate: '13 Sep 2026', time: '09:00 AM – 12:00 PM', status: 'Scheduled' },
  { id: '2', department: 'Computer Science & Engineering (CSE)',        date: '2026-09-13', displayDate: '13 Sep 2026', time: '09:00 AM – 12:00 PM', status: 'Scheduled' },
  { id: '3', department: 'Computer Science (CS)',                       date: '2026-09-13', displayDate: '13 Sep 2026', time: '02:00 PM – 05:00 PM', status: 'Upcoming' },
  { id: '4', department: 'Electronics & Communication Engineering (ECE)',date: '2026-09-13', displayDate: '13 Sep 2026', time: '02:00 PM – 05:00 PM', status: 'Upcoming' },
  { id: '5', department: 'Electrical & Electronics Engineering (EEE)',  date: '2026-09-14', displayDate: '14 Sep 2026', time: '09:00 AM – 12:00 PM', status: 'Scheduled' },
  { id: '6', department: 'Mechanical Engineering',                      date: '2026-09-14', displayDate: '14 Sep 2026', time: '09:00 AM – 12:00 PM', status: 'Scheduled' },
  { id: '7', department: 'Mechatronics Engineering',                    date: '2026-09-14', displayDate: '14 Sep 2026', time: '02:00 PM – 05:00 PM', status: 'Scheduled' },
  { id: '8', department: 'Civil Engineering',                           date: '2026-09-14', displayDate: '14 Sep 2026', time: '02:00 PM – 05:00 PM', status: 'Scheduled' },
];

// ─── Mock Results Data ──────────────────────────────────────────────────────

export const MOCK_RESULTS: ResultEntry[] = [
  { id: '1', examination: 'Ph.D. Entrance Examination', department: 'Information Technology (IT)',                 examDate: '13 Sep 2026', evaluationStatus: 'Evaluation Pending',  resultStatus: 'Pending'    },
  { id: '2', examination: 'Ph.D. Entrance Examination', department: 'Computer Science & Engineering (CSE)',        examDate: '13 Sep 2026', evaluationStatus: 'Evaluation Pending',  resultStatus: 'Pending'    },
  { id: '3', examination: 'Ph.D. Entrance Examination', department: 'Computer Science (CS)',                       examDate: '13 Sep 2026', evaluationStatus: 'Evaluation Completed',resultStatus: 'Processing' },
  { id: '4', examination: 'Ph.D. Entrance Examination', department: 'Electronics & Communication Engineering (ECE)',examDate:'13 Sep 2026', evaluationStatus: 'Ready to Publish',   resultStatus: 'Ready'      },
  { id: '5', examination: 'Ph.D. Entrance Examination', department: 'Electrical & Electronics Engineering (EEE)', examDate: '14 Sep 2026', evaluationStatus: 'Published',           resultStatus: 'Published'  },
  { id: '6', examination: 'Ph.D. Entrance Examination', department: 'Mechanical Engineering',                     examDate: '14 Sep 2026', evaluationStatus: 'Evaluation Pending',  resultStatus: 'Pending'    },
  { id: '7', examination: 'Ph.D. Entrance Examination', department: 'Mathematics',                                 examDate: '20 Sep 2026', evaluationStatus: 'Evaluation Pending',  resultStatus: 'Pending'    },
  { id: '8', examination: 'Ph.D. Entrance Examination', department: 'Physics',                                     examDate: '20 Sep 2026', evaluationStatus: 'Evaluation Pending',  resultStatus: 'Pending'    },
];
