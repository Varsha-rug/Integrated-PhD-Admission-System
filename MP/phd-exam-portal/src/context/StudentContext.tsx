import React, { createContext, useContext, useState, useEffect } from 'react';
import type { StudentQuestion } from '../data/studentQuestions';
import { saveStudentSubmissionToEvaluation } from '../data/mockEvaluationData';
import { studentExamApi } from '../services/api';

export interface StudentSession {
  candidateId: string;
  department: string;
  departmentCode?: string;
  examination: string;
  academicYear: string;
  loginTime: string;
}

export interface StudentExamProgress {
  isExamStarted: boolean;
  attemptId?: string | null;
  startedAt: string | null;
  expiresAt?: string | null;
  timeRemaining: number; // in seconds (default 10800 = 3 hours)
  questions: StudentQuestion[];
  answers: Record<number, string>; // questionId -> 'A' | 'B' | 'C' | 'D'
  currentQuestionIndex: number;
  isSubmitted: boolean;
  submittedAt: string | null;
}

interface StudentContextType {
  studentSession: StudentSession | null;
  examProgress: StudentExamProgress;
  loginStudent: (username: string, pass: string, department?: string, departmentCode?: string) => boolean;
  logoutStudent: () => void;
  startExam: (sessionId?: string) => Promise<void>;
  saveAnswer: (questionId: number, selectedOption: string) => Promise<void>;
  setCurrentQuestionIndex: (idx: number) => void;
  nextQuestion: () => void;
  prevQuestion: () => void;
  submitExam: () => Promise<void>;
}

const StudentContext = createContext<StudentContextType | undefined>(undefined);

const SESSION_STORAGE_KEY = 'PHD_STUDENT_SESSION_V1';
const PROGRESS_STORAGE_KEY = 'PHD_STUDENT_PROGRESS_V1';

const INITIAL_EXAM_DURATION_SECONDS = 3 * 60 * 60; // 3 Hours = 10,800 Seconds

export const StudentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [studentSession, setStudentSession] = useState<StudentSession | null>(() => {
    const saved = localStorage.getItem(SESSION_STORAGE_KEY);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error(e);
      }
    }
    return null;
  });

  const [examProgress, setExamProgress] = useState<StudentExamProgress>(() => {
    const saved = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.questions && parsed.questions.length > 0) {
          if (parsed.isExamStarted && !parsed.isSubmitted) {
            let recalculated = parsed.timeRemaining;
            if (parsed.expiresAt) {
              recalculated = Math.max(0, Math.floor((new Date(parsed.expiresAt).getTime() - Date.now()) / 1000));
            } else if (parsed.startedAt) {
              const startMs = new Date(parsed.startedAt).getTime();
              if (!isNaN(startMs)) {
                recalculated = Math.max(0, Math.floor((startMs + INITIAL_EXAM_DURATION_SECONDS * 1000 - Date.now()) / 1000));
              }
            }
            if (recalculated <= 0) {
              parsed.isSubmitted = true;
              parsed.submittedAt = parsed.submittedAt || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
              parsed.timeRemaining = 0;
            } else {
              parsed.timeRemaining = recalculated;
            }
          }
          return parsed;
        }
      } catch (e) {
        console.error(e);
      }
    }
    return {
      isExamStarted: false,
      attemptId: null,
      startedAt: null,
      expiresAt: null,
      timeRemaining: INITIAL_EXAM_DURATION_SECONDS,
      questions: [],
      answers: {},
      currentQuestionIndex: 0,
      isSubmitted: false,
      submittedAt: null,
    };
  });

  // Save session to localStorage
  useEffect(() => {
    if (studentSession) {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(studentSession));
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  }, [studentSession]);

  // Save progress to localStorage
  useEffect(() => {
    if (studentSession) {
      localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(examProgress));
    }
  }, [examProgress, studentSession]);

  // Timer interval countdown
  useEffect(() => {
    if (!examProgress.isExamStarted || examProgress.isSubmitted) return;

    const interval = setInterval(() => {
      setExamProgress((prev) => {
        if (prev.timeRemaining <= 1) {
          clearInterval(interval);
          // Auto-submit when time reaches 0
          return {
            ...prev,
            timeRemaining: 0,
            isSubmitted: true,
            submittedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          };
        }
        return {
          ...prev,
          timeRemaining: prev.timeRemaining - 1,
        };
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [examProgress.isExamStarted, examProgress.isSubmitted]);

  const loginStudent = (username: string, _pass?: string, department?: string, departmentCode?: string): boolean => {
    const candidateId = username.trim().toUpperCase();
    const candidateDept = department || 'Authorized Department';
    const session: StudentSession = {
      candidateId,
      department: candidateDept,
      departmentCode: departmentCode || undefined,
      examination: 'Ph.D. Entrance Examination',
      academicYear: '2026–27',
      loginTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setStudentSession(session);
    return true;
  };

  const logoutStudent = () => {
    setStudentSession(null);
    setExamProgress({
      isExamStarted: false,
      attemptId: null,
      startedAt: null,
      expiresAt: null,
      timeRemaining: INITIAL_EXAM_DURATION_SECONDS,
      questions: [],
      answers: {},
      currentQuestionIndex: 0,
      isSubmitted: false,
      submittedAt: null,
    });
    localStorage.removeItem(SESSION_STORAGE_KEY);
    localStorage.removeItem(PROGRESS_STORAGE_KEY);
  };

  const startExam = async (sessionId?: string) => {
    if (examProgress.isExamStarted) return;

    // Call real backend student exam start or resume endpoint
    try {
      const res = await studentExamApi.startOrResumeExam(sessionId);
      if (res.success && Array.isArray(res.questions) && res.questions.length > 0) {
        // Sync candidate department from backend response
        if (res.departmentName) {
          setStudentSession((prev) =>
            prev
              ? {
                  ...prev,
                  department: res.departmentName,
                  departmentCode: res.departmentShortName || prev.departmentCode,
                }
              : {
                  candidateId: res.candidateAppId || 'CANDIDATE',
                  department: res.departmentName,
                  departmentCode: res.departmentShortName || undefined,
                  examination: 'Ph.D. Entrance Examination',
                  academicYear: '2026–27',
                  loginTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                }
          );
        }

        const studentQuestions: StudentQuestion[] = res.questions.map((q: any) => ({
          id: q.id,
          originalQuestionId: q.originalQuestionId || q.id,
          questionNumber: q.questionNumber,
          question: q.questionText,
          options: [
            { label: 'A', text: (q.optionA || '').replace(/^[A-D]\.\s*/, '') },
            { label: 'B', text: (q.optionB || '').replace(/^[A-D]\.\s*/, '') },
            { label: 'C', text: (q.optionC || '').replace(/^[A-D]\.\s*/, '') },
            { label: 'D', text: (q.optionD || '').replace(/^[A-D]\.\s*/, '') },
          ],
          correctAnswer: 'A', // placeholder for UI type only
          marks: q.marks !== undefined ? Number(q.marks) : (q.section === 'SECTION_B' ? 2 : 1),
          section: q.section,
          sectionName: q.sectionName,
        }));

        setExamProgress({
          isExamStarted: true,
          attemptId: res.attemptId,
          startedAt: res.startedAt ? new Date(res.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          expiresAt: res.expiresAt || null,
          timeRemaining: res.timeRemainingSeconds ?? INITIAL_EXAM_DURATION_SECONDS,
          questions: studentQuestions,
          answers: res.answers || {},
          currentQuestionIndex: 0,
          isSubmitted: res.status === 'SUBMITTED',
          submittedAt: res.submittedAt || null,
        });
        return;
      } else if (!res.success) {
        throw new Error(res.message || res.error || 'The examination session is not open.');
      }
    } catch (e: any) {
      throw e;
    }
  };

  const saveAnswer = async (questionId: number, selectedOption: string) => {
    // Optimistic UI state update
    setExamProgress((prev) => ({
      ...prev,
      answers: {
        ...prev.answers,
        [questionId]: selectedOption,
      },
    }));

    // Call backend API if attemptId exists
    if (examProgress.attemptId && examProgress.attemptId !== 'LOCAL-ATTEMPT') {
      try {
        const res = await studentExamApi.saveAnswer(examProgress.attemptId, questionId, selectedOption);
        if (
          res &&
          !res.success &&
          (res.error === 'SESSION_CLOSED' || res.error === 'ATTEMPT_CLOSED' || res.error === 'TIME_EXPIRED')
        ) {
          setExamProgress((prev) => ({
            ...prev,
            isSubmitted: true,
            submittedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          }));
        }
      } catch (e) {
        console.warn('Backend answer save failed:', e);
      }
    }
  };

  const setCurrentQuestionIndex = (idx: number) => {
    if (idx >= 0 && idx < examProgress.questions.length) {
      setExamProgress((prev) => ({
        ...prev,
        currentQuestionIndex: idx,
      }));
    }
  };

  const nextQuestion = () => {
    if (examProgress.currentQuestionIndex < examProgress.questions.length - 1) {
      setCurrentQuestionIndex(examProgress.currentQuestionIndex + 1);
    }
  };

  const prevQuestion = () => {
    if (examProgress.currentQuestionIndex > 0) {
      setCurrentQuestionIndex(examProgress.currentQuestionIndex - 1);
    }
  };

  const submitExam = async () => {
    const timeNow = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

    // Call backend API with attemptId and all answered questions
    const attemptIdToSubmit =
      examProgress.attemptId && examProgress.attemptId !== 'LOCAL-ATTEMPT'
        ? examProgress.attemptId
        : 'current';

    try {
      await studentExamApi.submitExam(attemptIdToSubmit, examProgress.answers);
    } catch (e) {
      console.warn('Backend submit notice:', e);
    }

    setExamProgress((prev) => {
      const finalProgress = {
        ...prev,
        isSubmitted: true,
        submittedAt: timeNow,
      };

      if (studentSession) {
        saveStudentSubmissionToEvaluation(
          studentSession.candidateId,
          studentSession.department,
          studentSession.departmentCode || 'DEPT',
          studentSession.examination,
          studentSession.academicYear,
          prev.questions,
          prev.answers
        );
      }

      return finalProgress;
    });
  };


  return (
    <StudentContext.Provider
      value={{
        studentSession,
        examProgress,
        loginStudent,
        logoutStudent,
        startExam,
        saveAnswer,
        setCurrentQuestionIndex,
        nextQuestion,
        prevQuestion,
        submitExam,
      }}
    >
      {children}
    </StudentContext.Provider>
  );
};

export const useStudent = () => {
  const context = useContext(StudentContext);
  if (!context) {
    throw new Error('useStudent must be used within a StudentProvider');
  }
  return context;
};
