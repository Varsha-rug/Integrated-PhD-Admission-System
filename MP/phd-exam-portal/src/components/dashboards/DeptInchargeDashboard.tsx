import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  Play,
  Square,
  Users,
  CheckCircle,
  AlertCircle,
  RefreshCw,
  Clock,
  BookOpen,
  ArrowRight,
  Printer,
  CheckCircle2,
  XCircle,
  Save,
  FileSpreadsheet,
  Download,
  Search,
  ShieldCheck,
} from 'lucide-react';
import PageHeader from '../ui/PageHeader';
import Button from '../ui/Button';
import SummaryCard from '../ui/SummaryCard';
import { useAuth } from '../../context/AuthContext';
import { conductionApi, questionPaperApi, admissionApi } from '../../services/api';
import { ReminderBanner } from '../reminders/ReminderBanner';
import { generateCandidatesWrittenPDF } from '../../utils/pdfGenerator';
import ptuLogo from '../../assets/ptu-logo.png';

export const DeptInchargeDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { adminUser } = useAuth();
  const [sessions, setSessions] = useState<any[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [candidates, setCandidates] = useState<any[]>([]);
  const [paperDetails, setPaperDetails] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isActionLoading, setIsActionLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Attendance Management State
  const [attendanceMap, setAttendanceMap] = useState<Record<string, string>>({});
  const [savingCandidateId, setSavingCandidateId] = useState<string | null>(null);
  const [isSavingAll, setIsSavingAll] = useState(false);
  const [attendanceSearch, setAttendanceSearch] = useState('');
  const [attendanceFilter, setAttendanceFilter] = useState<'ALL' | 'PRESENT' | 'ABSENT' | 'UNMARKED'>('ALL');

  // Examination Details Received from HOD State
  const [workflowDetails, setWorkflowDetails] = useState<any | null>(null);
  const [forwardedCandidates, setForwardedCandidates] = useState<any[]>([]);
  const [forwardedSearch, setForwardedSearch] = useState('');
  const [forwardedFilter, setForwardedFilter] = useState<'ALL' | 'SUBMITTED' | 'CLEARED' | 'NOT_CLEARED'>('ALL');
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  const deptCode = (adminUser?.departmentCode || 'CE').toUpperCase();
  const deptName = adminUser?.departmentName || `${deptCode} Department`;

  // 1. Load Sessions, Question Paper & Candidates (Preserves data without flickering)
  const loadData = useCallback(async () => {
    setErrorMessage('');
    try {
      const [sessionsRes, paperRes, candRes, wfRes] = await Promise.allSettled([
        conductionApi.getAllSessions(),
        questionPaperApi.getSafePaperView(deptCode),
        admissionApi.getEligibleCandidates(deptCode),
        conductionApi.getDepartmentExamDetails(deptCode),
      ]);

      if (wfRes.status === 'fulfilled' && wfRes.value?.success) {
        setWorkflowDetails(wfRes.value.workflow || null);
        setForwardedCandidates(Array.isArray(wfRes.value.candidates) ? wfRes.value.candidates : []);
      }

      let deptSessions: any[] = [];
      if (sessionsRes.status === 'fulfilled' && sessionsRes.value?.success && Array.isArray(sessionsRes.value.data)) {
        deptSessions = sessionsRes.value.data.filter(
          (s: any) => (s.departmentShortName || s.departmentCode || '').toUpperCase() === deptCode
        );
        setSessions(deptSessions);

        // Select the active or first session by default
        if (deptSessions.length > 0) {
          setSelectedSessionId((prev) => {
            if (prev && deptSessions.some((s) => s.sessionId === prev)) return prev;
            const active = deptSessions.find((s) => s.status === 'ACTIVE' || s.status === 'IN_PROGRESS');
            return active ? active.sessionId : deptSessions[0].sessionId;
          });
        }
      }

      if (paperRes.status === 'fulfilled' && paperRes.value?.success) {
        setPaperDetails(paperRes.value.data);
      }

      if (candRes.status === 'fulfilled' && candRes.value?.success && Array.isArray(candRes.value.data)) {
        setCandidates(candRes.value.data);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to load department conduction data.');
    } finally {
      setIsLoading(false);
    }
  }, [deptCode]);

  useEffect(() => {
    loadData();
  }, [loadData, deptCode]);

  // Active Session Object
  const currentSession = useMemo(() => {
    if (!selectedSessionId && sessions.length > 0) return sessions[0];
    return sessions.find((s) => s.sessionId === selectedSessionId) || sessions[0] || null;
  }, [selectedSessionId, sessions]);

  // 2. Fetch Attendance for Current Session from Backend (reads directly from department table)
  const loadAttendance = useCallback(async (sessId: string) => {
    if (!sessId) return;
    try {
      const res = await conductionApi.getSessionAttendance(sessId);
      if (res.success && Array.isArray(res.data)) {
        const map: Record<string, string> = {};
        for (const item of res.data) {
          const key = String(item.candidateAppId || '').toUpperCase().trim();
          if (key) {
            const val = item.remark !== undefined ? item.remark : (item.status || '');
            map[key] = val;
          }
        }
        setAttendanceMap(map);
      }
    } catch (err) {
      console.warn('Attendance load warning:', err);
    }
  }, []);

  useEffect(() => {
    if (currentSession?.sessionId) {
      loadAttendance(currentSession.sessionId);
    }
  }, [currentSession?.sessionId, loadAttendance]);

  // 3. Open Exam Session
  const handleOpenExam = async (sessionId: string) => {
    setIsActionLoading(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const res = await conductionApi.openSession(sessionId, true, 'Department In-charge authorized open');
      if (res.success) {
        setSuccessMessage(`Examination for ${deptName} is now ACTIVE and open for candidate submissions.`);
        await loadData();
      } else {
        setErrorMessage(res.error || 'Failed to open examination.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Open examination request failed.');
    } finally {
      setIsActionLoading(false);
    }
  };

  // 4. Close Exam Session
  const handleCloseExam = async (sessionId: string) => {
    if (!window.confirm(`Are you sure you want to CLOSE the examination for ${deptName}? Candidates will no longer be able to submit answers.`)) {
      return;
    }
    setIsActionLoading(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const res = await conductionApi.closeSession(sessionId);
      if (res.success) {
        setSuccessMessage(`Examination for ${deptName} has been officially CONCLUDED and closed.`);
        await loadData();
      } else {
        setErrorMessage(res.error || 'Failed to close examination.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Close examination request failed.');
    } finally {
      setIsActionLoading(false);
    }
  };

  // 5. Update Single Attendance Remark (Persisted to Database)
  const handleAttendanceChange = async (appId: string, rawValue: string) => {
    const candidateAppId = String(appId).toUpperCase().trim();
    const val = rawValue.trim();

    // Validation: accept only 'Present', 'Absent', or '' (empty/unverified)
    if (val !== '' && val !== 'Present' && val !== 'Absent') {
      setErrorMessage(`Invalid remark "${val}". Accepted values are only "Present", "Absent", or empty.`);
      return;
    }

    if (!currentSession?.sessionId) {
      setErrorMessage('No active examination session selected.');
      return;
    }

    // Optimistic UI update
    setAttendanceMap((prev) => ({
      ...prev,
      [candidateAppId]: val,
    }));

    setSavingCandidateId(candidateAppId);
    setErrorMessage('');

    try {
      const res = await conductionApi.saveSessionAttendance(currentSession.sessionId, {
        candidateAppId,
        status: val,
      });

      if (res.success) {
        setSuccessMessage(
          val ? `Candidate ${candidateAppId} marked as ${val}.` : `Attendance cleared for ${candidateAppId}.`
        );
      } else {
        setErrorMessage(res.error || 'Failed to persist attendance.');
        // Revert on error
        await loadAttendance(currentSession.sessionId);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to save attendance.');
      await loadAttendance(currentSession.sessionId);
    } finally {
      setSavingCandidateId(null);
    }
  };

  // 6. Save All Attendance Remarks in Batch
  const handleSaveAllAttendance = async () => {
    if (!currentSession?.sessionId) {
      setErrorMessage('Please select an examination session first.');
      return;
    }

    setIsSavingAll(true);
    setErrorMessage('');
    setSuccessMessage('');

    try {
      const recordsToSave = candidates.map((c) => {
        const appId = String(c.app_id || c.candidateAppId).toUpperCase().trim();
        const status = attendanceMap[appId] || '';
        return {
          candidateAppId: appId,
          status,
        };
      });

      const res = await conductionApi.saveSessionAttendance(currentSession.sessionId, {
        records: recordsToSave,
      });

      if (res.success) {
        setSuccessMessage(`All remarks successfully verified and saved to database.`);
        await loadAttendance(currentSession.sessionId);
      } else {
        setErrorMessage(res.error || 'Failed to save remarks.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error occurred while saving attendance.');
    } finally {
      setIsSavingAll(false);
    }
  };

  // 7. Print Attendance Sheet Handler
  const handlePrintAttendanceSheet = () => {
    window.print();
  };

  // Attendance Metrics Computation
  const attendanceStats = useMemo(() => {
    let present = 0;
    let absent = 0;
    let unmarked = 0;

    for (const c of candidates) {
      const appId = String(c.app_id || c.candidateAppId).toUpperCase().trim();
      const status = attendanceMap[appId] || '';
      if (status === 'Present') present++;
      else if (status === 'Absent') absent++;
      else unmarked++;
    }

    return {
      total: candidates.length,
      present,
      absent,
      unmarked,
    };
  }, [candidates, attendanceMap]);

  // Filtered Candidate List for Attendance Display
  const filteredAttendanceCandidates = useMemo(() => {
    return candidates.filter((c) => {
      const appId = String(c.app_id || c.candidateAppId || '').toUpperCase().trim();
      const name = String(c.name || '').toLowerCase();
      const deptId = String(c.dept_id || '').toLowerCase();
      const status = attendanceMap[appId] || '';

      // Status Filter
      if (attendanceFilter === 'PRESENT' && status !== 'Present') return false;
      if (attendanceFilter === 'ABSENT' && status !== 'Absent') return false;
      if (attendanceFilter === 'UNMARKED' && status !== '') return false;

      // Search Query
      if (attendanceSearch.trim()) {
        const q = attendanceSearch.toLowerCase().trim();
        return appId.toLowerCase().includes(q) || name.includes(q) || deptId.includes(q);
      }
      return true;
    });
  }, [candidates, attendanceMap, attendanceFilter, attendanceSearch]);

  // Forwarded examination metrics from HOD
  const isReceivedFromHod = workflowDetails?.status === 'FORWARDED_TO_DEPT_INCHARGE';

  const forwardedSubmitted = useMemo(
    () => forwardedCandidates.filter((c) => c.status === 'SUBMITTED'),
    [forwardedCandidates]
  );

  const forwardedCleared = useMemo(() => {
    return forwardedCandidates.filter((c) => {
      if (c.status !== 'SUBMITTED') return false;
      const raw = c.totalScore !== null && c.totalScore !== undefined ? Number(c.totalScore) : 0;
      const score30 = c.convertedScore30 !== null && c.convertedScore30 !== undefined ? Number(c.convertedScore30) : (raw / 150) * 30;
      return raw > 60 || score30 >= 12 || c.isCleared === true;
    });
  }, [forwardedCandidates]);

  const forwardedNotCleared = useMemo(() => {
    return forwardedCandidates.filter((c) => {
      if (c.status !== 'SUBMITTED') return false;
      const raw = c.totalScore !== null && c.totalScore !== undefined ? Number(c.totalScore) : 0;
      const score30 = c.convertedScore30 !== null && c.convertedScore30 !== undefined ? Number(c.convertedScore30) : (raw / 150) * 30;
      return !(raw > 60 || score30 >= 12 || c.isCleared === true);
    });
  }, [forwardedCandidates]);

  const filteredForwardedCandidates = useMemo(() => {
    let list = forwardedCandidates;
    if (forwardedFilter === 'SUBMITTED') {
      list = forwardedSubmitted;
    } else if (forwardedFilter === 'CLEARED') {
      list = forwardedCleared;
    } else if (forwardedFilter === 'NOT_CLEARED') {
      list = forwardedNotCleared;
    }
    if (!forwardedSearch.trim()) return list;
    const q = forwardedSearch.toLowerCase().trim();
    return list.filter(
      (c) =>
        String(c.app_id || c.candidateAppId || '').toLowerCase().includes(q) ||
        String(c.dept_id || '').toLowerCase().includes(q) ||
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.email || '').toLowerCase().includes(q)
    );
  }, [forwardedCandidates, forwardedFilter, forwardedSearch, forwardedSubmitted, forwardedCleared, forwardedNotCleared]);

  const handleDownloadForwardedPDF = () => {
    try {
      setIsDownloadingPdf(true);
      if (!forwardedCandidates || forwardedCandidates.length === 0) {
        setErrorMessage('No forwarded candidate records available to generate PDF.');
        return;
      }
      const pdfData = forwardedCandidates.map((c) => {
        const rawScore = c.totalScore !== null && c.totalScore !== undefined ? Number(c.totalScore) : 0;
        const score30 = c.convertedScore30 !== null && c.convertedScore30 !== undefined
          ? Number(c.convertedScore30)
          : Number(((rawScore / 150) * 30).toFixed(2));
        const isCleared = c.isCleared !== undefined ? c.isCleared : rawScore > 60 || score30 >= 12;

        return {
          applicationNumber: c.app_id || c.candidateAppId,
          candidateName: c.name || 'Candidate',
          departmentCode: deptCode,
          departmentName: deptName,
          status: c.status || 'SUBMITTED',
          totalScore: rawScore,
          convertedScore30: score30,
          isCleared: isCleared,
          attendanceStatus: c.status === 'SUBMITTED' ? 'PRESENT' : 'ABSENT',
        };
      });
      generateCandidatesWrittenPDF(pdfData, '2026–27', deptCode);
      setSuccessMessage(`Department Examination Candidate PDF downloaded successfully for ${deptCode}.`);
    } catch (err: any) {
      setErrorMessage(err.message || 'Error generating PDF.');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  // Session State for Summary Card
  const activeCount = sessions.filter((s) => s.status === 'ACTIVE' || s.status === 'IN_PROGRESS').length;
  const concludedCount = sessions.filter((s) => s.status === 'CONCLUDED' || s.status === 'CLOSED').length;
  const sessionStatusText =
    activeCount > 0
      ? 'Active / In-Progress'
      : concludedCount === sessions.length && sessions.length > 0
      ? 'Concluded'
      : 'Scheduled';

  return (
    <>
      {/* ────────────────────────────────────────────────────────────────────────
          SCREEN VIEW (Hidden during print)
      ──────────────────────────────────────────────────────────────────────── */}
      <div className="p-6 lg:p-8 max-w-screen-xl mx-auto space-y-6 no-print">
        <PageHeader
          title={`${deptName} Examination Portal`}
          subtitle="Open and close examination sessions, collect physical signatures, and record verified student attendance."
          breadcrumb="Department In-Charge → Portal"
          actions={
            <div className="flex items-center gap-2">
              <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-navy-100 text-navy-800 border border-navy-200">
                <Building2 size={13} className="text-navy-700" />
                Dept: {deptCode}
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={loadData}
                disabled={isLoading || isActionLoading}
                className="gap-1.5"
              >
                <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
                Refresh
              </Button>
            </div>
          }
        />

        {/* Notifications */}
        {successMessage && (
          <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center justify-between shadow-2xs">
            <div className="flex items-center gap-2.5">
              <CheckCircle size={18} className="text-emerald-600 shrink-0" />
              <span>{successMessage}</span>
            </div>
            <button onClick={() => setSuccessMessage('')} className="text-emerald-600 font-bold ml-4">
              ✕
            </button>
          </div>
        )}

        {errorMessage && (
          <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-center justify-between shadow-2xs">
            <div className="flex items-center gap-2.5">
              <AlertCircle size={18} className="text-rose-600 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button onClick={() => setErrorMessage('')} className="text-rose-600 font-bold ml-4">
              ✕
            </button>
          </div>
        )}

        {/* Reminder Notification Banner */}
        <ReminderBanner roleName={`${deptCode} Examination In-charge`} />

        {/* Operational Authority & Examination Forwarding Notice */}
        <div className="p-3.5 rounded-lg bg-navy-50 border border-navy-200 text-navy-900 text-xs leading-relaxed flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-2">
            <Building2 size={16} className="text-navy-700 shrink-0" />
            <span>
              Authorized Department: <strong>{deptName} ({deptCode})</strong> &bull; Examination In-Charge Session &amp; Attendance Authority
            </span>
          </div>
          <div className="flex items-center gap-2">
            {workflowDetails?.status === 'FORWARDED_TO_DEPT_INCHARGE' ? (
              <span className="text-xs font-semibold text-emerald-800 bg-emerald-100 border border-emerald-300 px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                <CheckCircle2 size={12} />
                Details Received from HOD
              </span>
            ) : (
              <span className="text-xs font-semibold text-amber-800 bg-amber-100 border border-amber-300 px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                <Clock size={12} />
                Awaiting HOD Forwarding
              </span>
            )}
          </div>
        </div>

        {/* Top Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <SummaryCard
            title="Examination Status"
            value={sessionStatusText}
            subtitle={`${sessions.length} department session(s)`}
            icon={Clock}
            iconColor={activeCount > 0 ? 'text-emerald-700' : 'text-navy-700'}
            iconBg={activeCount > 0 ? 'bg-emerald-50' : 'bg-navy-50'}
          />
          <SummaryCard
            title="Candidates Registered"
            value={candidates.length}
            subtitle={`Verified candidates for ${deptCode}`}
            icon={Users}
            iconColor="text-blue-700"
            iconBg="bg-blue-50"
          />
          <SummaryCard
            title="Question Paper Status"
            value={paperDetails?.statusMessage || 'Forwarded'}
            subtitle={`Paper Version: v${paperDetails?.version || 1}`}
            icon={BookOpen}
            iconColor="text-indigo-700"
            iconBg="bg-indigo-50"
          />
        </div>

        {/* Examination Session Control Card */}
        <div className="bg-white rounded-lg border border-gray-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between bg-gray-50/50">
            <div>
              <h2 className="text-sm font-bold text-gray-900">Examination Session Control</h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Open and close the examination session for {deptName}.
              </p>
            </div>
            <span className="text-xs font-mono bg-navy-50 text-navy-800 px-2.5 py-1 rounded border border-navy-200">
              Paper: v{paperDetails?.version || 1}
            </span>
          </div>

          <div className="p-5">
            {sessions.length === 0 ? (
              <p className="text-center text-gray-400 py-6 text-xs">
                No examination sessions scheduled for {deptName}.
              </p>
            ) : (
              <div className="space-y-4">
                {sessions.map((sess) => {
                  const isActive = sess.status === 'ACTIVE' || sess.status === 'IN_PROGRESS';
                  const isConcluded = sess.status === 'CONCLUDED' || sess.status === 'CLOSED';
                  const isScheduled = !isActive && !isConcluded;
                  const isPaperForwarded = [
                    'FORWARDED_TO_DEPARTMENTS',
                    'READY_TO_OPEN',
                    'IN_PROGRESS',
                    'CLOSED',
                  ].includes(sess.paperWorkflowState || paperDetails?.workflowState || '');

                  return (
                    <div
                      key={sess.sessionId}
                      className="p-5 rounded-lg border border-gray-200 bg-gray-50/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-bold text-navy-950">
                            {sess.slotLabel || sess.date} ({sess.startTime} – {sess.endTime})
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              isActive
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200 animate-pulse'
                                : isConcluded
                                ? 'bg-gray-200 text-gray-800'
                                : 'bg-blue-100 text-blue-800 border border-blue-200'
                            }`}
                          >
                            {isActive ? 'IN PROGRESS (ACTIVE)' : isConcluded ? 'CONCLUDED (CLOSED)' : 'SCHEDULED'}
                          </span>
                        </div>
                        <p className="text-xs text-gray-600 mt-1">
                          Session ID: <code className="font-mono text-gray-800">{sess.sessionId}</code> | Date:{' '}
                          <strong>{sess.date}</strong> | Registered Candidates: <strong>{candidates.length}</strong>
                        </p>
                      </div>

                      <div className="flex items-center gap-2.5">
                        {isScheduled && (
                          isPaperForwarded ? (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => handleOpenExam(sess.sessionId)}
                              disabled={isActionLoading}
                              className="bg-emerald-700 hover:bg-emerald-800 text-white gap-1.5"
                            >
                              <Play size={14} />
                              Open Examination
                            </Button>
                          ) : (
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold px-2.5 py-1 rounded bg-amber-50 text-amber-800 border border-amber-200">
                                Awaiting Question Paper
                              </span>
                              <Button
                                variant="primary"
                                size="sm"
                                disabled={true}
                                className="bg-gray-400 text-white cursor-not-allowed opacity-60 gap-1.5"
                                title="Cannot open examination until question paper is forwarded by Associate Dean"
                              >
                                <Play size={14} />
                                Open Examination
                              </Button>
                            </div>
                          )
                        )}

                        {isActive && (
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => handleCloseExam(sess.sessionId)}
                            disabled={isActionLoading}
                            className="bg-rose-700 hover:bg-rose-800 text-white gap-1.5"
                          >
                            <Square size={14} />
                            Close Examination
                          </Button>
                        )}

                        {isConcluded && (
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-gray-500 bg-gray-100 px-3 py-1.5 rounded border border-gray-300">
                              Concluded
                            </span>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => handleOpenExam(sess.sessionId)}
                              disabled={isActionLoading}
                              className="text-amber-800 border-amber-300 hover:bg-amber-50 gap-1.5"
                            >
                              <Play size={14} />
                              Reopen Examination
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* ────────────────────────────────────────────────────────────────────────
            EXAMINATION DETAILS & CANDIDATE RESPONSES RECEIVED FROM HOD
        ──────────────────────────────────────────────────────────────────────── */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
          {/* Header Bar */}
          <div className="p-5 border-b border-gray-200 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gray-50/50">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck size={18} className="text-indigo-600" />
                <h3 className="text-sm font-bold text-gray-900">
                  Examination Details &amp; Candidate Responses Received from HOD
                </h3>
                <span
                  className={`text-xs font-semibold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${
                    isReceivedFromHod
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  {isReceivedFromHod ? (
                    <>
                      <CheckCircle2 size={12} className="text-emerald-600" />
                      Details Received from HOD
                    </>
                  ) : (
                    <>
                      <Clock size={12} className="text-amber-600" />
                      Awaiting HOD Forwarding
                    </>
                  )}
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-1">
                {isReceivedFromHod
                  ? `Forwarded by ${workflowDetails?.forwardedToInchargeBy || 'HOD'} on ${
                      workflowDetails?.forwardedToInchargeAt
                        ? new Date(workflowDetails.forwardedToInchargeAt).toLocaleString('en-IN')
                        : 'Official Record'
                    } • Authoritative candidate submissions and marks`
                  : `Waiting for Head of Department (${deptCode} HOD) to forward candidate examination details to the Department In-charge.`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={handleDownloadForwardedPDF}
                disabled={isLoading || isDownloadingPdf || forwardedCandidates.length === 0}
                className="gap-1.5 text-xs cursor-pointer shadow-xs border-gray-300 hover:bg-gray-100"
              >
                <Download size={13} className={isDownloadingPdf ? 'animate-pulse text-indigo-600' : 'text-gray-600'} />
                <span>{isDownloadingPdf ? 'Generating PDF...' : 'Download Received PDF'}</span>
              </Button>
            </div>
          </div>

          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-gray-100 bg-white border-b border-gray-100 text-xs">
            <div className="p-3 px-5 flex items-center justify-between">
              <span className="text-gray-600 font-medium">Total Registered</span>
              <span className="font-bold text-navy-950 font-mono">{forwardedCandidates.length}</span>
            </div>
            <div className="p-3 px-5 flex items-center justify-between">
              <span className="text-gray-600 font-medium">Exam Submissions</span>
              <span className="font-bold text-indigo-700 font-mono">{forwardedSubmitted.length}</span>
            </div>
            <div className="p-3 px-5 flex items-center justify-between">
              <span className="text-gray-600 font-medium">Cleared (&gt; 60 Marks)</span>
              <span className="font-bold text-emerald-700 font-mono">{forwardedCleared.length}</span>
            </div>
            <div className="p-3 px-5 flex items-center justify-between">
              <span className="text-gray-600 font-medium">Not Cleared</span>
              <span className="font-bold text-rose-700 font-mono">{forwardedNotCleared.length}</span>
            </div>
          </div>

          {/* Search & Filter Controls */}
          <div className="p-3 px-5 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gray-50/40 text-xs">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <button
                onClick={() => setForwardedFilter('ALL')}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                  forwardedFilter === 'ALL'
                    ? 'bg-navy-900 text-white'
                    : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-100'
                }`}
              >
                All ({forwardedCandidates.length})
              </button>
              <button
                onClick={() => setForwardedFilter('SUBMITTED')}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                  forwardedFilter === 'SUBMITTED'
                    ? 'bg-indigo-700 text-white'
                    : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-100'
                }`}
              >
                Submissions ({forwardedSubmitted.length})
              </button>
              <button
                onClick={() => setForwardedFilter('CLEARED')}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                  forwardedFilter === 'CLEARED'
                    ? 'bg-emerald-700 text-white'
                    : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-100'
                }`}
              >
                Cleared ({forwardedCleared.length})
              </button>
              <button
                onClick={() => setForwardedFilter('NOT_CLEARED')}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                  forwardedFilter === 'NOT_CLEARED'
                    ? 'bg-rose-700 text-white'
                    : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-100'
                }`}
              >
                Not Cleared ({forwardedNotCleared.length})
              </button>
            </div>

            <div className="relative w-full sm:w-64">
              <Search size={13} className="absolute left-2.5 top-2 text-gray-400" />
              <input
                type="text"
                value={forwardedSearch}
                onChange={(e) => setForwardedSearch(e.target.value)}
                placeholder="Search candidate ID, name, roll..."
                className="w-full pl-8 pr-3 py-1 text-xs bg-white border border-gray-300 rounded focus:ring-1 focus:ring-indigo-600 focus:outline-hidden"
              />
            </div>
          </div>

          {/* Table of Forwarded Candidate Details */}
          <div className="overflow-x-auto overflow-y-auto max-h-[460px]">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 bg-gray-100 border-b border-gray-200 text-gray-600 font-semibold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-2.5 px-4 w-12">#</th>
                  <th className="py-2.5 px-4">Application ID</th>
                  <th className="py-2.5 px-4">Register / Dept ID</th>
                  <th className="py-2.5 px-4">Candidate Name</th>
                  <th className="py-2.5 px-4 text-center">Submission Status</th>
                  <th className="py-2.5 px-4 text-center">Submitted At</th>
                  <th className="py-2.5 px-4 text-center">Score (/150)</th>
                  <th className="py-2.5 px-4 text-center">Converted (/30)</th>
                  <th className="py-2.5 px-4 text-center">Clearance</th>
                  <th className="py-2.5 px-4 text-center">Evaluation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {forwardedCandidates.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-8 text-center text-gray-400">
                      No candidate examination records available yet for {deptName}.
                    </td>
                  </tr>
                ) : filteredForwardedCandidates.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-8 text-center text-gray-400">
                      No candidates match the filter criteria.
                    </td>
                  </tr>
                ) : (
                  filteredForwardedCandidates.map((c, idx) => {
                    const rawScore = c.totalScore !== null && c.totalScore !== undefined ? Number(c.totalScore) : null;
                    const converted30 =
                      c.convertedScore30 !== null && c.convertedScore30 !== undefined
                        ? Number(c.convertedScore30)
                        : rawScore !== null
                        ? Number(((rawScore / 150) * 30).toFixed(2))
                        : null;
                    const isCleared =
                      c.isCleared !== undefined
                        ? c.isCleared
                        : rawScore !== null
                        ? rawScore > 60 || (converted30 !== null && converted30 >= 12)
                        : null;

                    return (
                      <tr key={idx} className="hover:bg-gray-50/80 transition-colors">
                        <td className="py-2.5 px-4 font-mono text-gray-400">{idx + 1}</td>
                        <td className="py-2.5 px-4 font-mono font-bold text-navy-950">
                          {c.app_id || c.candidateAppId}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-indigo-700 font-semibold">
                          {c.dept_id || `26${deptCode}1001`}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-gray-900">
                          {c.name}
                          {c.email && <span className="block text-[10px] text-gray-400 font-normal">{c.email}</span>}
                        </td>
                        <td className="py-2.5 px-4 text-center">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              c.status === 'SUBMITTED'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}
                          >
                            {c.status === 'SUBMITTED' ? 'ATTENDED' : c.status || 'PENDING'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-center font-mono text-gray-500 text-[11px]">
                          {c.submittedAt
                            ? new Date(c.submittedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                            : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-center font-mono font-bold text-navy-950">
                          {rawScore !== null ? `${rawScore} / 150` : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-center font-mono font-bold text-indigo-700">
                          {converted30 !== null ? `${converted30} / 30` : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-center">
                          {isCleared === true ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-300">
                              CLEARED
                            </span>
                          ) : isCleared === false ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-800 border border-rose-300">
                              NOT CLEARED
                            </span>
                          ) : (
                            <span className="text-gray-400 text-[10px]">PENDING</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-center">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium ${
                              c.evaluationStatus === 'VERIFIED'
                                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                : 'bg-gray-50 text-gray-600 border border-gray-200'
                            }`}
                          >
                            {c.evaluationStatus || 'EVALUATED'}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* ────────────────────────────────────────────────────────────────────────
            STUDENT ATTENDANCE MANAGEMENT SECTION (DEPARTMENT IN-CHARGE ONLY)
        ──────────────────────────────────────────────────────────────────────── */}
        <div className="bg-white rounded-lg border border-gray-200 shadow-xs overflow-hidden space-y-0">
          {/* Header Bar */}
          <div className="px-5 py-4 border-b border-gray-200 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gray-50/50">
            <div>
              <div className="flex items-center gap-2">
                <Users size={18} className="text-navy-800" />
                <h3 className="text-base font-bold text-gray-900">Student Attendance Management</h3>
                <span className="text-xs font-mono font-bold bg-navy-100 text-navy-800 px-2 py-0.5 rounded border border-navy-200">
                  {deptCode}
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-1">
                Print physical signature sheets for exam day and record verified candidate attendance.
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              {sessions.length > 1 && (
                <select
                  value={selectedSessionId}
                  onChange={(e) => setSelectedSessionId(e.target.value)}
                  className="text-xs font-semibold bg-white border border-gray-300 rounded px-2.5 py-1.5 text-gray-800 focus:ring-1 focus:ring-navy-600 focus:outline-hidden"
                >
                  {sessions.map((s) => (
                    <option key={s.sessionId} value={s.sessionId}>
                      {s.slotLabel || s.date} ({s.startTime} - {s.endTime})
                    </option>
                  ))}
                </select>
              )}

              <Button
                variant="secondary"
                size="sm"
                onClick={handlePrintAttendanceSheet}
                className="gap-1.5 border-navy-300 text-navy-800 hover:bg-navy-50 cursor-pointer"
                title="Print official attendance sheet with blank signature column"
              >
                <Printer size={14} />
                <span>Print Attendance Sheet</span>
              </Button>

              <Button
                variant="primary"
                size="sm"
                onClick={handleSaveAllAttendance}
                disabled={isSavingAll || candidates.length === 0}
                className="gap-1.5 bg-navy-900 hover:bg-navy-950 text-white cursor-pointer"
              >
                <Save size={14} className={isSavingAll ? 'animate-spin' : ''} />
                <span>Save All Remarks</span>
              </Button>
            </div>
          </div>

          {/* Attendance Summary Stat Pills */}
          <div className="px-5 py-3 border-b border-gray-100 bg-white grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-2.5 rounded bg-slate-50 border border-slate-200 flex items-center justify-between">
              <span className="text-gray-600 font-semibold">Total Registered:</span>
              <span className="font-bold font-mono text-navy-950 text-sm">{attendanceStats.total}</span>
            </div>
            <div className="p-2.5 rounded bg-emerald-50 border border-emerald-200 flex items-center justify-between">
              <span className="text-emerald-800 font-semibold flex items-center gap-1">
                <CheckCircle2 size={13} /> Present:
              </span>
              <span className="font-bold font-mono text-emerald-900 text-sm">{attendanceStats.present}</span>
            </div>
            <div className="p-2.5 rounded bg-rose-50 border border-rose-200 flex items-center justify-between">
              <span className="text-rose-800 font-semibold flex items-center gap-1">
                <XCircle size={13} /> Absent:
              </span>
              <span className="font-bold font-mono text-rose-900 text-sm">{attendanceStats.absent}</span>
            </div>
            <div className="p-2.5 rounded bg-amber-50 border border-amber-200 flex items-center justify-between">
              <span className="text-amber-800 font-semibold flex items-center gap-1">
                <Clock size={13} /> Pending Verification:
              </span>
              <span className="font-bold font-mono text-amber-900 text-sm">{attendanceStats.unmarked}</span>
            </div>
          </div>

          {/* Filter & Search Bar */}
          <div className="px-5 py-3 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gray-50/30">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-gray-500">Filter Status:</span>
              {(['ALL', 'PRESENT', 'ABSENT', 'UNMARKED'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setAttendanceFilter(f)}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                    attendanceFilter === f
                      ? 'bg-navy-900 text-white'
                      : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-100'
                  }`}
                >
                  {f === 'ALL'
                    ? `All (${attendanceStats.total})`
                    : f === 'PRESENT'
                    ? `Present (${attendanceStats.present})`
                    : f === 'ABSENT'
                    ? `Absent (${attendanceStats.absent})`
                    : `Unverified (${attendanceStats.unmarked})`}
                </button>
              ))}
            </div>

            <div className="w-full sm:w-64">
              <input
                type="text"
                value={attendanceSearch}
                onChange={(e) => setAttendanceSearch(e.target.value)}
                placeholder="Search candidate ID, name, roll..."
                className="w-full text-xs px-3 py-1.5 bg-white border border-gray-300 rounded focus:ring-1 focus:ring-navy-600 focus:outline-hidden"
              />
            </div>
          </div>

          {/* Student List Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-navy-900 text-white font-semibold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4 w-12 text-center">S.No</th>
                  <th className="py-3 px-4">Application ID</th>
                  <th className="py-3 px-4">Register / Dept ID</th>
                  <th className="py-3 px-4">Candidate Name</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4 text-center w-56">Remark</th>
                  <th className="py-3 px-4 text-center w-32">Status Flag</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-gray-800">
                {candidates.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-gray-400">
                      No registered candidates found for {deptName}.
                    </td>
                  </tr>
                ) : filteredAttendanceCandidates.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-gray-400">
                      No candidates match the selected attendance filter.
                    </td>
                  </tr>
                ) : (
                  filteredAttendanceCandidates.map((cand, idx) => {
                    const appId = String(cand.app_id || cand.candidateAppId).toUpperCase().trim();
                    const currentStatus = attendanceMap[appId] || '';
                    const isSavingThis = savingCandidateId === appId;

                    return (
                      <tr key={appId} className="hover:bg-gray-50/80 transition-colors">
                        <td className="py-3 px-4 text-center font-mono text-gray-500 font-semibold">{idx + 1}</td>
                        <td className="py-3 px-4 font-mono font-bold text-navy-950">{appId}</td>
                        <td className="py-3 px-4 font-mono text-gray-700">{cand.dept_id || cand.rollNo || '—'}</td>
                        <td className="py-3 px-4">
                          <span className="font-semibold text-gray-900">{cand.name}</span>
                          {cand.mobile_no && (
                            <span className="block text-[11px] font-mono text-gray-500 mt-0.5">{cand.mobile_no}</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-medium text-gray-800">{deptName}</span>{' '}
                          <span className="font-mono text-[10px] font-bold bg-gray-100 text-gray-700 px-1.5 py-0.5 rounded border border-gray-200">
                            {deptCode}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          {/* Editable Remark Column: empty by default until verified */}
                          <div className="inline-flex items-center gap-1.5">
                            <select
                              value={currentStatus}
                              onChange={(e) => handleAttendanceChange(appId, e.target.value)}
                              disabled={isSavingThis || isSavingAll}
                              className={`text-xs font-bold rounded px-2.5 py-1 border transition-colors focus:ring-1 focus:ring-navy-600 focus:outline-hidden cursor-pointer ${
                                currentStatus === 'Present'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                  : currentStatus === 'Absent'
                                  ? 'bg-rose-50 text-rose-800 border-rose-300'
                                  : 'bg-white text-gray-500 border-gray-300'
                              }`}
                            >
                              <option value="">— Unmarked —</option>
                              <option value="Present">Present</option>
                              <option value="Absent">Absent</option>
                            </select>

                            {isSavingThis && <RefreshCw size={12} className="animate-spin text-navy-700" />}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center">
                          {currentStatus === 'Present' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                              <CheckCircle2 size={12} />
                              Present
                            </span>
                          ) : currentStatus === 'Absent' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                              <XCircle size={12} />
                              Absent
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-gray-100 text-gray-500 border border-gray-200">
                              Unverified
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Footer Guidance */}
          <div className="px-5 py-3 border-t border-gray-200 bg-gray-50/70 flex items-center justify-between text-xs text-gray-500">
            <span>
              Remarks are kept empty until physical attendance signatures are verified against the attendance sheet.
            </span>
            <span className="font-mono text-[11px] text-navy-800 font-semibold">
              POE-RP Database Synchronized
            </span>
          </div>
        </div>

        {/* Quick Navigational Link */}
        <div className="p-4 rounded-lg bg-white border border-gray-200 shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-navy-50 border border-navy-100 flex items-center justify-center text-navy-800 shrink-0">
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <h3 className="text-xs font-bold text-gray-900">Department Registered Candidates Registry</h3>
              <p className="text-xs text-gray-500 mt-0.5">
                View complete applicant background, hall ticket numbers, and admission verification status.
              </p>
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate('/admin/candidates')}
            className="gap-1.5 text-navy-800 border-navy-200 hover:bg-navy-50 shrink-0 cursor-pointer"
          >
            <span>View Full Candidate Roster</span>
            <ArrowRight size={14} />
          </Button>
        </div>
      </div>

      {/* ────────────────────────────────────────────────────────────────────────
          PRINT-ONLY ATTENDANCE SHEET (Rendered only during window.print())
      ──────────────────────────────────────────────────────────────────────── */}
      <div className="print-only p-8 text-black bg-white space-y-6">
        {/* University Official Header */}
        <div className="border-b-2 border-black pb-4 text-center space-y-1">
          <div className="flex items-center justify-center gap-4 mb-2">
            <img src={ptuLogo} alt="PTU Seal" className="w-14 h-16 object-contain" />
            <div>
              <h1 className="text-lg font-bold uppercase tracking-wider">
                Puducherry Technological University
              </h1>
              <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-800">
                Ph.D. Entrance Examination (Academic Year 2026–27)
              </h2>
              <p className="text-xs font-medium text-gray-700">
                Official Examination Attendance &amp; Signature Sheet
              </p>
            </div>
          </div>
        </div>

        {/* Session Metadata Grid */}
        <div className="grid grid-cols-2 gap-2 text-xs border border-black p-3 bg-gray-50/50">
          <div>
            <span className="font-bold">Academic Department:</span> {deptName} ({deptCode})
          </div>
          <div>
            <span className="font-bold">Session Slot:</span> {currentSession?.slotLabel || 'Weekend Session'}
          </div>
          <div>
            <span className="font-bold">Date of Examination:</span> {currentSession?.date || 'Scheduled Date'}
          </div>
          <div>
            <span className="font-bold">Examination Timings:</span> {currentSession?.startTime} – {currentSession?.endTime} (3 Hours)
          </div>
          <div>
            <span className="font-bold">Total Candidates:</span> {candidates.length}
          </div>
          <div>
            <span className="font-bold">Session ID:</span> {currentSession?.sessionId || 'SES_EXAM'}
          </div>
        </div>

        {/* Attendance Signature Table */}
        <table className="w-full text-left text-xs border-collapse border border-black">
          <thead>
            <tr className="bg-gray-100 border-b border-black text-black font-bold uppercase text-[10px]">
              <th className="border border-black p-2 text-center w-10">S.No</th>
              <th className="border border-black p-2 w-32">Application ID</th>
              <th className="border border-black p-2 w-28">Register / Dept ID</th>
              <th className="border border-black p-2">Candidate Name</th>
              <th className="border border-black p-2 w-44 text-center">
                Candidate Signature<br />
                <span className="text-[9px] font-normal lowercase">(physical sign on exam day)</span>
              </th>
              <th className="border border-black p-2 w-36 text-center">
                Remark<br />
                <span className="text-[9px] font-normal lowercase">(Present / Absent)</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {candidates.map((cand, idx) => {
              const appId = String(cand.app_id || cand.candidateAppId).toUpperCase().trim();
              const recordedStatus = attendanceMap[appId] || '';

              return (
                <tr key={appId} className="border-b border-black" style={{ height: '36px' }}>
                  <td className="border border-black p-2 text-center font-mono font-bold">{idx + 1}</td>
                  <td className="border border-black p-2 font-mono font-bold">{appId}</td>
                  <td className="border border-black p-2 font-mono">{cand.dept_id || cand.rollNo || '—'}</td>
                  <td className="border border-black p-2 font-semibold">{cand.name}</td>
                  <td className="border border-black p-2 text-center">
                    {/* Blank space for physical signature */}
                  </td>
                  <td className="border border-black p-2 text-center font-mono font-bold">
                    {recordedStatus || ''}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {/* Signature Verification Footer Block */}
        <div className="pt-10 grid grid-cols-2 gap-8 text-xs break-inside-avoid">
          <div className="space-y-6">
            <p className="border-t border-black pt-2 font-bold">
              Signature of Hall Invigilator(s) with Date
            </p>
            <p className="text-[10px] text-gray-600">
              Name: ____________________________________
            </p>
          </div>

          <div className="space-y-6 text-right">
            <p className="border-t border-black pt-2 font-bold">
              Signature &amp; Seal of Department Examination In-Charge
            </p>
            <p className="text-[10px] text-gray-600">
              Department: {deptName} ({deptCode})
            </p>
          </div>
        </div>
      </div>
    </>
  );
};
