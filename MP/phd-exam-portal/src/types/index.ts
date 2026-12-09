// ─────────────────────────────────────────────
//  Shared TypeScript types for Ph.D. Portal
// ─────────────────────────────────────────────

export type SlotLabel = 'Slot 1' | 'Slot 2' | 'Saturday FN' | 'Saturday AN' | 'Sunday FN' | 'Sunday AN' | string;
export type DayName = 'Saturday' | 'Sunday' | 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday';

export type ScheduleStatus =
  | 'NOT_GENERATED'
  | 'GENERATED'
  | 'VALIDATING'
  | 'VALIDATED'
  | 'READY'
  | 'PUBLISHED';

export interface Department {
  id: number;
  name: string;
  shortName: string;
  isPlaceholder?: boolean;
}

export interface ExamSlot {
  slotLabel: SlotLabel;
  startTime: string;
  endTime: string;
  timeLabel: string;
}

export interface ExamDay {
  date: string;           // ISO date string
  displayDate: string;    // e.g. "13 September 2026"
  dayName: DayName;
  weekend: number;        // 1 or 2
  slots: ExamSlot[];
}

export interface TimetableEntry {
  id: string;
  departmentId: number;
  departmentName: string;
  departmentShortName: string;
  sessionKey?: string;
  sessionName?: string;
  date: string;           // ISO date string
  displayDate: string;
  dayName: DayName;
  slotLabel: SlotLabel;
  startTime: string;
  endTime: string;
  timeLabel: string;
  durationMinutes?: number;
  sNo: number;
  candidateCount?: number;
}

export interface ExamConfiguration {
  examinationName: string;
  academicYear: string;
  numberOfWeekends: number;
  startDate: string;      // ISO date string
  endDate: string;        // ISO date string
  examDuration: string;
  morningSlotStart: string;
  morningSlotEnd: string;
  afternoonSlotStart: string;
  afternoonSlotEnd: string;
}

export interface ConflictDepartmentItem {
  id: number;
  name: string;
  shortName: string;
}

export interface ConflictDetail {
  date: string;
  slotLabel: string;
  time: string;
  disciplineGroup?: string;
  conflictingDepartments?: string[];
  conflictingDepts?: ConflictDepartmentItem[];
  description: string;
  impactedCandidatesCount?: number;
  candidateIds?: string[];
}

export interface PriorityException {
  department: string;
  preferredSession: string;
  assignedSession: string;
  priority: string;
  reason: string;
}

export interface PrioritySatisfied {
  department: string;
  preference: string;
  session: string;
  satisfied: boolean;
  reason?: string;
}

export interface ValidationResult {
  isValid: boolean;
  departmentsScheduled: number;
  totalDepartments: number;
  unscheduledDepartments?: string[];
  priorityExceptions?: PriorityException[];
  satisfiedPriorities?: PrioritySatisfied[];
  prioritySummary?: {
    satisfied: PrioritySatisfied[];
    exceptions: PriorityException[];
  };
  checks: ValidationCheck[];
  conflicts?: ConflictDetail[];
  candidateConflicts?: any[];
  explicitRuleConflicts?: any[];
  clashDetails?: string[];
  status: ScheduleStatus;
}

export interface ValidationCheck {
  label: string;
  passed: boolean;
  detail?: string;
}

export interface ConductionExam {
  id: string;
  department: string;
  date: string;
  displayDate: string;
  time: string;
  status: 'Scheduled' | 'Upcoming' | 'In Progress' | 'Completed';
}

export interface ResultEntry {
  id: string;
  examination: string;
  department: string;
  examDate: string;
  evaluationStatus: 'Evaluation Pending' | 'Evaluation Completed' | 'Ready to Publish' | 'Published';
  resultStatus: 'Pending' | 'Processing' | 'Ready' | 'Published';
}

export interface DashboardStats {
  totalDepartments: number;
  examDays: number;
  availableSlots: number;
  scheduleStatus: ScheduleStatus;
}

// ─── Evaluation Management Types ──────────────────────────────────────────────

export type SubmissionStatus = 'Not Started' | 'In Progress' | 'Submitted' | 'Auto-Submitted' | 'Absent' | 'Not Attended';
export type EvaluationStatus = 'Pending' | 'In Progress' | 'Evaluated' | 'Verified' | 'Pending Evaluation' | 'Pending Verification' | 'Absent' | 'Not Attended';

export interface QuestionEvaluationItem {
  id: number;
  questionNumber: number;
  section?: string;
  sectionName?: string;
  questionText: string;
  candidateAnswer: string;
  correctAnswer: string;
  maxMarks: number;
  awardedMarks: number;
  status: 'Correct' | 'Incorrect' | 'Unanswered';
}

export interface CandidateEvaluationRecord {
  id: string;                  // e.g. 'APP-2026-001'
  candidateAppId: string;      // e.g. 'APP-2026-001'
  candidateName?: string;
  departmentId: number;
  departmentName: string;
  departmentShortName: string;
  examination: string;
  submissionStatus: SubmissionStatus;
  submittedAt: string;         // e.g. '12.09.2026 11:42 AM'
  examDuration: string;
  questions: QuestionEvaluationItem[];
  totalQuestions: number;
  attemptedQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  unansweredQuestions: number;
  maxMarks: number;
  marksObtained: number | null;
  percentage: number | null;
  evaluationStatus: EvaluationStatus;
  verificationStatus: 'Unverified' | 'Verified';
  evaluatorNotes?: string;
  isTestRecord?: boolean;
}

export interface EvaluationActivityLog {
  id: string;
  timestamp: string;
  candidateAppId: string;
  action: string;
  type: 'evaluation' | 'verification' | 'submission' | 'save';
}

// ─── Result Processing Management Types ──────────────────────────────────────

export type ResultProcessingStatus =
  | 'Awaiting Verification'
  | 'Pending Processing'
  | 'Pending Evaluation'
  | 'Processing'
  | 'Processed'
  | 'Ready for Publishing'
  | 'Published'
  | 'Absent'
  | 'Not Attended'
  | 'Unpublished';

export interface ResultProcessingRecord {
  id: string;
  candidateAppId: string;
  candidateName?: string;
  departmentId: number;
  departmentName: string;
  departmentShortName: string;
  examination: string;
  academicYear: string;
  hasAttended?: boolean;
  attendanceStatus?: string;
  evaluationStatus: EvaluationStatus;
  submissionStatus: SubmissionStatus;
  submittedAt: string;
  marksObtained: number | null;
  examinationScore150?: number | null;
  convertedScore30?: number | null;
  isCleared?: boolean;
  departmentRank?: number | null;
  maxMarks: number;
  percentage: number | null;
  processingStatus: ResultProcessingStatus;
  resultOutcome?: string;
  processedAt?: string;
  finalizedAt?: string;
  publishedAt?: string;
  verifiedAt?: string;
  verifiedBy?: string;
}

export interface ResultProcessingActivityLog {
  id: string;
  timestamp: string;
  candidateAppId: string;
  action: string;
  type: 'process' | 'finalize' | 'publish' | 'system';
}

export interface EligibleCandidate {
  _id: string;
  app_id: string;
  dept_id: string;
  name: string;
  dept: string;
  dept_code: string;
  eligibility: string;
  remarks?: string;
}



