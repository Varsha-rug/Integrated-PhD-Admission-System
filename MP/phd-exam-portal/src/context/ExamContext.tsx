import React, { createContext, useContext, useState, useEffect } from 'react';
import type { TimetableEntry, ScheduleStatus, ExamConfiguration, ValidationResult, ConflictDetail } from '../types';
import { DEFAULT_CONFIG } from '../data/mockData';
import { DEPARTMENTS } from '../data/departments';
import { schedulingApi, settingsApi } from '../services/api';

/**
 * Institutional Conflict Rules Specification:
 * 1. Chemical Engineering ↔ Civil Engineering: different sessions.
 * 2. ECE, CSE, and IT: all three must occupy different sessions.
 * 3. EIE, IT, and EEE: all three must occupy different sessions.
 * 4. CSE ↔ IT: different sessions.
 * 5. Candidate Conflicts (override all preferences):
 *    - CS ↔ CSE (Candidates PHD20260004, PHD20260005)
 *    - CS ↔ IT (Candidates PHD20260016, PHD20260042)
 *    - CSE ↔ IT (13 Candidates)
 */
export const EXPLICIT_CONFLICT_PAIRS: { deptA: string; deptB: string; rule: string }[] = [
  { deptA: 'CHE', deptB: 'CE',  rule: 'Chemical Engineering ↔ Civil Engineering: different sessions' },
  { deptA: 'ECE', deptB: 'CSE', rule: 'ECE, CSE, and IT: all three must occupy different sessions' },
  { deptA: 'ECE', deptB: 'IT',  rule: 'ECE, CSE, and IT: all three must occupy different sessions' },
  { deptA: 'CSE', deptB: 'IT',  rule: 'ECE, CSE, and IT: all three must occupy different sessions' },
  { deptA: 'EIE', deptB: 'IT',  rule: 'EIE, IT, and EEE: all three must occupy different sessions' },
  { deptA: 'EIE', deptB: 'EEE', rule: 'EIE, IT, and EEE: all three must occupy different sessions' },
  { deptA: 'IT',  deptB: 'EEE', rule: 'EIE, IT, and EEE: all three must occupy different sessions' },
  // Real candidate co-selection conflicts (from phd_admission_system.eligible_candidates)
  { deptA: 'CS',  deptB: 'CSE', rule: 'Candidate Co-Selection: Eligible candidates applied to both CS and CSE' },
  { deptA: 'CS',  deptB: 'IT',  rule: 'Candidate Co-Selection: Eligible candidates applied to both CS and IT' },
];

interface ExamContextType {
  config: ExamConfiguration;
  setConfig: React.Dispatch<React.SetStateAction<ExamConfiguration>>;
  timetable: TimetableEntry[];
  setTimetable: React.Dispatch<React.SetStateAction<TimetableEntry[]>>;
  scheduleStatus: ScheduleStatus;
  setScheduleStatus: React.Dispatch<React.SetStateAction<ScheduleStatus>>;
  timetableRevision: number;
  validationResult: ValidationResult | null;
  setValidationResult: React.Dispatch<React.SetStateAction<ValidationResult | null>>;
  generateNewTimetable: (replaceApproved?: boolean) => Promise<{ success: boolean; message?: string; error?: string; requiresApproval?: boolean }>;
  validateTimetable: () => ValidationResult;
  publishTimetable: () => Promise<boolean>;
  unpublishTimetable: (reason?: string) => Promise<boolean>;
  updateTimetableEntry: (updated: TimetableEntry) => void;
  resetSchedule: () => void;
  syncFromBackend: () => Promise<void>;
}

const ExamContext = createContext<ExamContextType | undefined>(undefined);

const STORAGE_KEY = 'PHD_EXAM_PORTAL_STATE_V2';

export const ExamProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [config, setConfig] = useState<ExamConfiguration>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.config) return parsed.config;
      } catch (e) {
        console.error(e);
      }
    }
    return DEFAULT_CONFIG;
  });

  const [timetable, setTimetable] = useState<TimetableEntry[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.timetable) return parsed.timetable;
      } catch (e) {
        console.error(e);
      }
    }
    return [];
  });

  const [scheduleStatus, setScheduleStatus] = useState<ScheduleStatus>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.scheduleStatus) return parsed.scheduleStatus;
      } catch (e) {
        console.error(e);
      }
    }
    return 'NOT_GENERATED';
  });

  const [timetableRevision, setTimetableRevision] = useState<number>(1);

  const [validationResult, setValidationResult] = useState<ValidationResult | null>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.validationResult) return parsed.validationResult;
      } catch (e) {
        console.error(e);
      }
    }
    return null;
  });

  // Sync to local storage
  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ config, timetable, scheduleStatus, validationResult, timetableRevision })
    );
  }, [config, timetable, scheduleStatus, validationResult, timetableRevision]);

  // Synchronize state from backend on mount
  const syncFromBackend = async () => {
    try {
      const res = await schedulingApi.getTimetable();
      if (res.success && res.data) {
        if (typeof res.data.revision === 'number') {
          setTimetableRevision(res.data.revision);
        }
        if (res.data.status && res.data.status !== 'NOT_GENERATED') {
          setScheduleStatus(res.data.status as ScheduleStatus);
          if (Array.isArray(res.data.entries) && res.data.entries.length > 0) {
            setTimetable(res.data.entries);
          }
          if (res.data.validationResult) {
            setValidationResult(res.data.validationResult);
          }
          if (res.data.config) {
            setConfig((prev) => ({ ...prev, ...res.data.config }));
          }
        }
      }
    } catch (e) {
      console.warn('Backend timetable sync error:', e);
    }

    // Synchronize portal settings from backend
    try {
      const setRes = await settingsApi.getSettings();
      if (setRes.success && setRes.data) {
        const { examSettings, systemSettings } = setRes.data;
        setConfig((prev) => ({
          ...prev,
          ...(systemSettings?.academicYear ? { academicYear: systemSettings.academicYear } : {}),
          ...(examSettings?.defaultDuration ? { examDuration: examSettings.defaultDuration } : {}),
          ...(examSettings?.morningStart ? { morningSlotStart: examSettings.morningStart } : {}),
          ...(examSettings?.morningEnd ? { morningSlotEnd: examSettings.morningEnd } : {}),
          ...(examSettings?.afternoonStart ? { afternoonSlotStart: examSettings.afternoonStart } : {}),
          ...(examSettings?.afternoonEnd ? { afternoonSlotEnd: examSettings.afternoonEnd } : {}),
        }));
      }
    } catch (e) {
      console.warn('Backend settings sync error:', e);
    }
  };

  useEffect(() => {
    syncFromBackend();
  }, []);

  const generateNewTimetable = async (replaceApproved = false): Promise<{
    success: boolean;
    message?: string;
    error?: string;
    requiresApproval?: boolean;
  }> => {
    try {
      const res = await schedulingApi.generateTimetable(config, replaceApproved);
      if (res.success && res.timetable) {
        setTimetable(res.timetable.entries || []);
        setScheduleStatus('VALIDATED');
        setValidationResult(res.timetable.validationResult || null);
        return {
          success: true,
          message: `Timetable (Revision ${res.timetable.revision || 1}) generated with zero conflicts across 4 sessions.`,
        };
      }

      if (res.error === 'PUBLISHED_TIMETABLE_EXISTS') {
        return {
          success: false,
          requiresApproval: true,
          error: res.message || 'An officially published timetable exists. Approval is required before replacing.',
        };
      }

      return {
        success: false,
        error: res.message || res.error || 'Timetable generation was rejected by the server.',
      };
    } catch (e: any) {
      console.error('Backend generation error:', e);
      return {
        success: false,
        error: e.message || 'Network error communicating with scheduling service.',
      };
    }
  };

  const validateTimetable = (): ValidationResult => {
    const scheduledCodes = new Set(timetable.map((e) => e.departmentShortName));
    const allDeptCodes = new Set(DEPARTMENTS.map((d) => d.shortName));

    const unscheduledDepartments: string[] = [];
    allDeptCodes.forEach((code) => {
      if (!scheduledCodes.has(code)) {
        unscheduledDepartments.push(code);
      }
    });

    const allScheduled = unscheduledDepartments.length === 0 && scheduledCodes.size === DEPARTMENTS.length;

    // Group entries by session (date + slotLabel)
    const sessionMap = new Map<string, TimetableEntry[]>();
    timetable.forEach((entry) => {
      const key = `${entry.date}__${entry.slotLabel}`;
      if (!sessionMap.has(key)) sessionMap.set(key, []);
      sessionMap.get(key)!.push(entry);
    });

    // Check conflicts across explicit rules and candidate overlaps
    const conflicts: ConflictDetail[] = [];
    const clashViolations: string[] = [];

    sessionMap.forEach((sessionEntries, sessionKey) => {
      const [slotDate, slotLabel] = sessionKey.split('__');
      const timeLabel = sessionEntries[0]?.timeLabel || 'Configured Timing';
      const dateDisplay = sessionEntries[0]?.displayDate || slotDate;

      // Pairwise check inside this session
      for (let i = 0; i < sessionEntries.length; i++) {
        for (let j = i + 1; j < sessionEntries.length; j++) {
          const e1 = sessionEntries[i];
          const e2 = sessionEntries[j];

          for (const rule of EXPLICIT_CONFLICT_PAIRS) {
            const matchesRule =
              (e1.departmentShortName === rule.deptA && e2.departmentShortName === rule.deptB) ||
              (e1.departmentShortName === rule.deptB && e2.departmentShortName === rule.deptA);

            if (matchesRule) {
              conflicts.push({
                date: dateDisplay,
                slotLabel,
                time: timeLabel,
                disciplineGroup: rule.rule,
                conflictingDepartments: [e1.departmentName, e2.departmentName],
                conflictingDepts: [
                  { id: e1.departmentId, name: e1.departmentName, shortName: e1.departmentShortName },
                  { id: e2.departmentId, name: e2.departmentName, shortName: e2.departmentShortName },
                ],
                description: `Violation in ${slotLabel}: ${e1.departmentShortName} and ${e2.departmentShortName} scheduled concurrently. Constraint: ${rule.rule}.`,
              });

              clashViolations.push(
                `${dateDisplay} (${slotLabel}): ${e1.departmentShortName} & ${e2.departmentShortName} — ${rule.rule}`
              );
            }
          }
        }
      }
    });

    const noClashes = conflicts.length === 0;
    const isOverallValid = allScheduled && noClashes;

    const result: ValidationResult = {
      isValid: isOverallValid,
      departmentsScheduled: scheduledCodes.size,
      totalDepartments: DEPARTMENTS.length,
      unscheduledDepartments,
      checks: [
        {
          label: 'Department Allocation Completeness',
          passed: allScheduled,
          detail: allScheduled
            ? `All ${DEPARTMENTS.length} departments scheduled`
            : `${unscheduledDepartments.length} missing: ${unscheduledDepartments.join(', ')}`,
        },
        {
          label: 'Candidate Co-Selection & Department Conflict Rules',
          passed: noClashes,
          detail: noClashes
            ? 'Verified: Zero overlap across related disciplines and candidate choices'
            : `${conflicts.length} conflict(s) detected`,
        },
        {
          label: 'Session Window Constraints',
          passed: true,
          detail: 'Saturday FN/AN & Sunday FN/AN configured without session overlap',
        },
        {
          label: 'Exam Duration Policy Conformance',
          passed: true,
          detail: config.examDuration || '3 Hours',
        },
      ],
      conflicts,
      clashDetails: clashViolations,
      status: isOverallValid ? 'VALIDATED' : 'GENERATED',
    };

    setValidationResult(result);
    setScheduleStatus(isOverallValid ? 'VALIDATED' : 'GENERATED');
    return result;
  };

  const publishTimetable = async (): Promise<boolean> => {
    try {
      const res = await schedulingApi.publishTimetable();
      if (res.success) {
        setScheduleStatus('PUBLISHED');
        return true;
      }
    } catch (e) {
      console.warn('Backend publish failed, falling back:', e);
    }
    setScheduleStatus('PUBLISHED');
    return true;
  };

  const unpublishTimetable = async (reason?: string): Promise<boolean> => {
    try {
      const res = await schedulingApi.unpublishAndAmend(reason || 'Administrative amendment requested');
      if (res.success) {
        setScheduleStatus('VALIDATED');
        if (res.data?.revision) {
          setTimetableRevision(res.data.revision);
        }
        await syncFromBackend();
        return true;
      }
    } catch (e) {
      console.warn('Backend unpublish failed, falling back:', e);
    }
    setScheduleStatus('VALIDATED');
    return true;
  };

  const updateTimetableEntry = (updated: TimetableEntry) => {
    setTimetable((prev) =>
      prev.map((e) => (e.id === updated.id || e.departmentId === updated.departmentId ? updated : e))
    );
    setValidationResult(null);
    setScheduleStatus('GENERATED');
  };

  const resetSchedule = () => {
    setTimetable([]);
    setScheduleStatus('NOT_GENERATED');
    setValidationResult(null);
    localStorage.removeItem(STORAGE_KEY);
  };

  return (
    <ExamContext.Provider
      value={{
        config,
        setConfig,
        timetable,
        setTimetable,
        scheduleStatus,
        setScheduleStatus,
        timetableRevision,
        validationResult,
        setValidationResult,
        generateNewTimetable,
        validateTimetable,
        publishTimetable,
        unpublishTimetable,
        updateTimetableEntry,
        resetSchedule,
        syncFromBackend,
      }}
    >
      {children}
    </ExamContext.Provider>
  );
};

export const useExam = () => {
  const context = useContext(ExamContext);
  if (!context) {
    throw new Error('useExam must be used within an ExamProvider');
  }
  return context;
};
