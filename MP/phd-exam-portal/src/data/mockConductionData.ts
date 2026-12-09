import type { TimetableEntry } from '../types';
import { DEPARTMENTS } from './departments';
import { INITIAL_QUESTION_BANK, type QuestionItem } from './questionBankData';

export type { QuestionItem };

export interface DepartmentQuestionPaper {
  departmentId: number;
  departmentName: string;
  departmentShortName: string;
  totalQuestions: number;
  maxMarks: number;
  status: 'Ready' | 'Draft';
  lastUpdated: string;
}

export interface ExamConductionSession {
  id: string;
  departmentId: number;
  examination: string;
  departmentName: string;
  departmentShortName: string;
  date: string;
  displayDate: string;
  slot: string;
  time: string;
  duration: string;
  scheduledCandidates: number;
  questionPaperStatus: 'Ready' | 'Not Prepared';
  sessionStatus: 'Scheduled' | 'Ready' | 'Open for Examination' | 'In Progress' | 'Completed';
  openedAt?: string;
}

export const SESSIONS_STORAGE_KEY = 'PHD_EXAM_SESSIONS_V6';
export const QP_STORAGE_KEY = 'PHD_QUESTION_PAPERS_V6';
export const QUESTIONS_STORAGE_PREFIX = 'PHD_DEPT_QUESTIONS_V6_';

/**
 * Migration & Cleanup of Obsolete Storage
 */
export function clearObsoleteConductionStorage() {
  const legacyKeys = [
    'PHD_EXAM_SESSIONS_V1',
    'PHD_EXAM_SESSIONS_V2',
    'PHD_EXAM_SESSIONS_V3',
    'PHD_EXAM_SESSIONS_V4',
    'PHD_EXAM_SESSIONS_V5',
    'PHD_QUESTION_PAPERS_V4',
    'PHD_QUESTION_PAPERS_V5',
  ];
  legacyKeys.forEach((key) => localStorage.removeItem(key));
}

clearObsoleteConductionStorage();

/**
 * Get questions for a specific department
 */
export function getDepartmentQuestions(deptId: number): QuestionItem[] {
  const key = `${QUESTIONS_STORAGE_PREFIX}${deptId}`;
  const saved = localStorage.getItem(key);
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length >= 0) {
        return parsed;
      }
    } catch (e) {
      console.error(e);
    }
  }

  // Fallback to initial question bank
  const initial = INITIAL_QUESTION_BANK[deptId] || [];
  localStorage.setItem(key, JSON.stringify(initial));
  return initial;
}

/**
 * Save questions for a specific department and automatically adjust paper metadata
 */
export function saveDepartmentQuestions(deptId: number, questions: QuestionItem[]) {
  // Ensure strict sequential question numbering Q1, Q2, ..., QN
  const renumbered = questions.map((q, idx) => ({
    ...q,
    questionNumber: idx + 1,
  }));

  const key = `${QUESTIONS_STORAGE_PREFIX}${deptId}`;
  localStorage.setItem(key, JSON.stringify(renumbered));

  // Recalculate paper metadata (total questions, max marks)
  const papers = getDepartmentQuestionPapers();
  const totalQuestions = renumbered.length;
  const maxMarks = renumbered.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
  const now = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

  const updatedPapers = papers.map((p) => {
    if (p.departmentId === deptId) {
      return {
        ...p,
        totalQuestions,
        maxMarks,
        lastUpdated: now,
      };
    }
    return p;
  });

  saveDepartmentQuestionPapers(updatedPapers);
}

/**
 * Question Paper Registry Data
 */
export function getDepartmentQuestionPapers(): DepartmentQuestionPaper[] {
  const saved = localStorage.getItem(QP_STORAGE_KEY);
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    } catch (e) {
      console.error(e);
    }
  }

  const validDepts = DEPARTMENTS.filter((d) => !d.isPlaceholder);
  const defaultPapers: DepartmentQuestionPaper[] = validDepts.map((d) => {
    const questions = getDepartmentQuestions(d.id);
    const totalQuestions = questions.length;
    const maxMarks = questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);

    return {
      departmentId: d.id,
      departmentName: d.name,
      departmentShortName: d.shortName,
      totalQuestions,
      maxMarks,
      status: 'Ready',
      lastUpdated: '10 September 2026',
    };
  });

  localStorage.setItem(QP_STORAGE_KEY, JSON.stringify(defaultPapers));
  return defaultPapers;
}

export function saveDepartmentQuestionPapers(papers: DepartmentQuestionPaper[]) {
  localStorage.setItem(QP_STORAGE_KEY, JSON.stringify(papers));
}

/**
 * Validate Question Paper Readiness before marking READY
 */
export function validateQuestionPaper(deptId: number): { isValid: boolean; errors: string[] } {
  const questions = getDepartmentQuestions(deptId);
  const errors: string[] = [];

  if (questions.length !== 100) {
    errors.push(`Question count must be exactly 100 (currently ${questions.length}).`);
  }

  const totalMarks = questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
  if (totalMarks !== 150) {
    errors.push(`Total marks must equal 150 (currently ${totalMarks}).`);
  }

  questions.forEach((q, idx) => {
    if (!q.questionText || !q.questionText.trim()) {
      errors.push(`Question Q${idx + 1} text is empty.`);
    }
    if (!q.optionA || !q.optionB || !q.optionC || !q.optionD) {
      errors.push(`Question Q${idx + 1} must have all 4 options specified.`);
    }
    if (!['A', 'B', 'C', 'D'].includes(q.correctAnswer)) {
      errors.push(`Question Q${idx + 1} must have a valid correct answer (A, B, C, or D).`);
    }
    if (!q.marks || q.marks <= 0) {
      errors.push(`Question Q${idx + 1} marks must be greater than 0.`);
    }
  });

  return {
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Exam Conduction Sessions derived from Timetable State
 */
export function getConductionSessions(timetable: TimetableEntry[]): ExamConductionSession[] {
  const saved = localStorage.getItem(SESSIONS_STORAGE_KEY);
  let savedSessionsMap: Record<number, ExamConductionSession> = {};

  if (saved) {
    try {
      const parsed: ExamConductionSession[] = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        parsed.forEach((s) => {
          savedSessionsMap[s.departmentId] = s;
        });
      }
    } catch (e) {
      console.error(e);
    }
  }

  if (!timetable || timetable.length === 0) {
    return [];
  }

  const qpList = getDepartmentQuestionPapers();

  const sessions: ExamConductionSession[] = timetable.map((entry) => {
    const existing = savedSessionsMap[entry.departmentId];
    const qp = qpList.find((q) => q.departmentId === entry.departmentId);
    const qpStatus: 'Ready' | 'Not Prepared' = qp?.status === 'Ready' ? 'Ready' : 'Not Prepared';

    if (existing) {
      return {
        ...existing,
        date: entry.date,
        displayDate: entry.displayDate,
        time: entry.timeLabel,
        questionPaperStatus: qpStatus,
      };
    }

    return {
      id: `COND-${String(entry.departmentId).padStart(3, '0')}`,
      departmentId: entry.departmentId,
      examination: 'Ph.D. Entrance Examination',
      departmentName: entry.departmentName,
      departmentShortName: entry.departmentShortName,
      date: entry.date,
      displayDate: entry.displayDate,
      slot: entry.slotLabel,
      time: entry.timeLabel,
      duration: '3 Hours',
      scheduledCandidates: 30,
      questionPaperStatus: qpStatus,
      sessionStatus: 'Scheduled',
    };
  });

  localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(sessions));
  return sessions;
}

export function saveConductionSessions(sessions: ExamConductionSession[]) {
  localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(sessions));
}

export function openExamSessionForDept(deptId: number, timetable: TimetableEntry[]): ExamConductionSession[] {
  const sessions = getConductionSessions(timetable);
  const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const updated = sessions.map((s) => {
    if (s.departmentId === deptId) {
      return {
        ...s,
        sessionStatus: 'Open for Examination' as const,
        openedAt: `Today, ${nowStr}`,
      };
    }
    return s;
  });

  saveConductionSessions(updated);
  return updated;
}

export function openAllExamSessions(timetable: TimetableEntry[]): ExamConductionSession[] {
  const sessions = getConductionSessions(timetable);
  const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const updated = sessions.map((s) => ({
    ...s,
    sessionStatus: 'Open for Examination' as const,
    openedAt: `Today, ${nowStr}`,
  }));

  saveConductionSessions(updated);
  return updated;
}
