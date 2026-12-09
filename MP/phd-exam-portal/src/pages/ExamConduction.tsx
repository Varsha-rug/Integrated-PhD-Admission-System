import React, { useState, useEffect, useMemo, useCallback } from 'react';
import PageHeader from '../components/ui/PageHeader';
import SummaryCard from '../components/ui/SummaryCard';
import StatusBadge from '../components/ui/StatusBadge';
import Button from '../components/ui/Button';
import { ToastContainer } from '../components/ui/Toast';
import { useToast } from '../hooks/useToast';
import { useExam } from '../context/ExamContext';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { conductionApi } from '../services/api';
import {
  CalendarDays,
  PlayCircle,
  Clock,
  Lock,
  CalendarX,
  Search,
  Users,
  CheckCircle2,
  X,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';

export interface ConductionSessionItem {
  sessionId: string;
  departmentId: number;
  departmentName: string;
  departmentShortName: string;
  date: string;
  displayDate: string;
  dayName: string;
  slotLabel: string;
  startTime: string;
  endTime: string;
  timeLabel: string;
  candidateCount: number;
  paperStatus: 'Ready' | 'Draft' | 'Missing';
  totalQuestions: number;
  status: 'SCHEDULED' | 'ACTIVE' | 'CONCLUDED';
  openedAt?: string | null;
  closedAt?: string | null;
  openedBy?: string | null;
  closedBy?: string | null;
}

const ExamConduction: React.FC = () => {
  const navigate = useNavigate();
  const { userRole, adminUser } = useAuth();
  const { toasts, showToast, removeToast } = useToast();
  const { scheduleStatus } = useExam();

  // Access Control: Exam Conduction dashboard is strictly restricted to department_incharge
  const isAuthorized = userRole === 'dept_exam_incharge';
  const assignedDept = (adminUser?.departmentCode || '').toUpperCase();

  const isTimetablePublished = scheduleStatus === 'PUBLISHED';

  // Live backend sessions
  const [sessions, setSessions] = useState<ConductionSessionItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'SCHEDULED' | 'ACTIVE' | 'CONCLUDED'>('ALL');
  const [dateFilter, setDateFilter] = useState<string>('ALL');

  // Confirmation Modal state
  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    type: 'OPEN' | 'CLOSE' | 'OPEN_SLOT';
    targetSession?: ConductionSessionItem;
    targetSlot?: { date: string; slotLabel: string; sessions: ConductionSessionItem[] };
  }>({
    isOpen: false,
    type: 'OPEN',
  });

  const [isProcessing, setIsProcessing] = useState(false);

  // Fetch sessions from backend
  const fetchLiveSessions = useCallback(async () => {
    try {
      const res = await conductionApi.getAllSessions();
      if (res.success && Array.isArray(res.data)) {
        setSessions(res.data);
      }
    } catch (err: any) {
      console.warn('Conduction sessions fetch warning:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLiveSessions();
    // Auto-refresh interval every 6 seconds to keep backend status in sync
    const interval = setInterval(fetchLiveSessions, 6000);
    return () => clearInterval(interval);
  }, [fetchLiveSessions]);

  // Scoped sessions: Department Examination In-charge sees exclusively their assigned department
  const scopedSessions = useMemo(() => {
    if (userRole === 'dept_exam_incharge' && assignedDept) {
      return sessions.filter((s) => (s.departmentShortName || '').toUpperCase() === assignedDept);
    }
    return sessions;
  }, [sessions, userRole, assignedDept]);

  // Compute status counts
  const totalSessions = scopedSessions.length;
  const scheduledCount = scopedSessions.filter((s) => s.status === 'SCHEDULED').length;
  const inProgressCount = scopedSessions.filter((s) => s.status === 'ACTIVE').length;
  const closedCount = scopedSessions.filter((s) => s.status === 'CONCLUDED').length;
  const totalCandidates = useMemo(
    () => scopedSessions.reduce((sum, s) => sum + (s.candidateCount || 0), 0),
    [scopedSessions]
  );

  // Filtered sessions
  const filteredSessions = useMemo(() => {
    return scopedSessions.filter((s) => {
      // Search
      const matchesSearch =
        searchQuery.trim() === '' ||
        s.departmentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.departmentShortName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.slotLabel.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.date.toLowerCase().includes(searchQuery.toLowerCase());

      // Status filter
      const matchesStatus = statusFilter === 'ALL' || s.status === statusFilter;

      // Date filter
      const matchesDate = dateFilter === 'ALL' || s.date === dateFilter;

      return matchesSearch && matchesStatus && matchesDate;
    });
  }, [sessions, searchQuery, statusFilter, dateFilter]);

  // Group filtered sessions by Date -> Session (FN/AN)
  const groupedSchedule = useMemo(() => {
    const groups: Record<
      string,
      {
        date: string;
        displayDate: string;
        dayName: string;
        slots: Record<
          string,
          {
            slotLabel: string;
            timeLabel: string;
            sessions: ConductionSessionItem[];
          }
        >;
      }
    > = {};

    for (const session of filteredSessions) {
      const dateKey = session.date || 'TBD';
      if (!groups[dateKey]) {
        groups[dateKey] = {
          date: session.date,
          displayDate: session.displayDate || session.date,
          dayName: session.dayName || '',
          slots: {},
        };
      }

      const slotKey = session.slotLabel || 'Standard';
      if (!groups[dateKey].slots[slotKey]) {
        groups[dateKey].slots[slotKey] = {
          slotLabel: session.slotLabel,
          timeLabel: session.timeLabel,
          sessions: [],
        };
      }

      groups[dateKey].slots[slotKey].sessions.push(session);
    }

    return Object.values(groups).sort((a, b) => a.date.localeCompare(b.date));
  }, [filteredSessions]);

  // Unique dates for filter
  const uniqueDates = useMemo(() => {
    const dates = Array.from(new Set(sessions.map((s) => s.date))).filter(Boolean);
    return dates.sort();
  }, [sessions]);

  // Action handlers
  const handleOpenClick = (session: ConductionSessionItem) => {
    if (!isTimetablePublished) {
      showToast('Timetable must be PUBLISHED before opening examination sessions.', 'warning');
      return;
    }
    if (session.paperStatus !== 'Ready' || session.totalQuestions !== 100) {
      showToast(
        `Question paper for ${session.departmentShortName} is not Ready with 100 questions.`,
        'warning'
      );
      return;
    }
    setModalState({
      isOpen: true,
      type: 'OPEN',
      targetSession: session,
    });
  };

  const handleCloseClick = (session: ConductionSessionItem) => {
    setModalState({
      isOpen: true,
      type: 'CLOSE',
      targetSession: session,
    });
  };

  const handleOpenSlotClick = (date: string, slotLabel: string, slotSessions: ConductionSessionItem[]) => {
    const sched = slotSessions.filter((s) => s.status === 'SCHEDULED');
    if (sched.length === 0) return;
    setModalState({
      isOpen: true,
      type: 'OPEN_SLOT',
      targetSlot: { date, slotLabel, sessions: sched },
    });
  };

  const handleConfirmAction = async () => {
    setIsProcessing(true);
    try {
      if (modalState.type === 'OPEN' && modalState.targetSession) {
        const res = await conductionApi.openSession(modalState.targetSession.sessionId);
        if (res.success) {
          showToast(`Examination opened for ${modalState.targetSession.departmentShortName}.`, 'success');
          // Optimistic local update
          setSessions((prev) =>
            prev.map((s) =>
              s.sessionId === modalState.targetSession?.sessionId ? { ...s, status: 'ACTIVE' } : s
            )
          );
        } else {
          showToast(res.message || res.error || 'Failed to open session.', 'error');
        }
      } else if (modalState.type === 'CLOSE' && modalState.targetSession) {
        const res = await conductionApi.closeSession(modalState.targetSession.sessionId);
        if (res.success) {
          showToast(`Session closed for ${modalState.targetSession.departmentShortName}.`, 'success');
          // Optimistic local update
          setSessions((prev) =>
            prev.map((s) =>
              s.sessionId === modalState.targetSession?.sessionId ? { ...s, status: 'CONCLUDED' } : s
            )
          );
        } else {
          showToast(res.message || res.error || 'Failed to close session.', 'error');
        }
      } else if (modalState.type === 'OPEN_SLOT' && modalState.targetSlot) {
        let openedCount = 0;
        for (const s of modalState.targetSlot.sessions) {
          try {
            const res = await conductionApi.openSession(s.sessionId);
            if (res.success) openedCount++;
          } catch {
            // continue
          }
        }
        if (openedCount > 0) {
          showToast(`Opened ${openedCount} examination session(s).`, 'success');
        } else {
          showToast('No examination sessions could be opened.', 'warning');
        }
      }
      await fetchLiveSessions();
    } catch (err: any) {
      showToast(err.message || 'Operation failed.', 'error');
    } finally {
      setIsProcessing(false);
      setModalState({ isOpen: false, type: 'OPEN' });
    }
  };

  if (!isAuthorized) {
    return (
      <div className="p-8 max-w-lg mx-auto text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-600">
          <Lock size={24} />
        </div>
        <h2 className="text-base font-bold text-slate-900">Restricted Operational Authority</h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          The Examination Conduction Control module is strictly restricted to authorized{' '}
          <strong>Department Examination In-charges</strong> for executing departmental exam start and stop procedures.
          Research Directorate and Deans can view live conduction status directly on their respective dashboards.
        </p>
        <Button variant="secondary" size="sm" onClick={() => navigate('/admin/dashboard')}>
          Return to Dashboard
        </Button>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 max-w-screen-xl select-none space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageHeader
          title="Examination Conduction Control"
          subtitle="Session-wise examination control and candidate access management."
          breadcrumb="Exam Conduction"
          showBack={true}
          backTo="/admin/dashboard"
        />
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={RotateCcw}
            onClick={fetchLiveSessions}
            disabled={isLoading}
          >
            Refresh Status
          </Button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard
          title="Total Sessions"
          value={totalSessions}
          subtitle={`${totalCandidates} Scheduled Candidates`}
          icon={CalendarDays}
          iconColor="text-navy-700"
          iconBg="bg-navy-50"
        />
        <SummaryCard
          title="Scheduled"
          value={scheduledCount}
          subtitle="Awaiting activation"
          icon={Clock}
          iconColor="text-amber-700"
          iconBg="bg-amber-50"
        />
        <SummaryCard
          title="In Progress"
          value={inProgressCount}
          subtitle="Candidates actively attending"
          icon={PlayCircle}
          iconColor="text-emerald-700"
          iconBg="bg-emerald-50"
        />
        <SummaryCard
          title="Closed"
          value={closedCount}
          subtitle="Concluded examinations"
          icon={Lock}
          iconColor="text-slate-700"
          iconBg="bg-slate-100"
        />
      </div>

      {/* Controls & Filters Bar */}
      <div className="card p-4 flex flex-col md:flex-row items-center justify-between gap-3">
        {/* Search */}
        <div className="relative w-full md:w-80">
          <Search size={16} className="absolute left-3 top-2.5 text-gray-400" />
          <input
            type="text"
            placeholder="Search department or session..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded border border-gray-300 focus:outline-none focus:ring-1 focus:ring-navy-600"
          />
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          {/* Date Filter */}
          <div className="flex items-center gap-1.5 text-xs text-gray-600">
            <CalendarDays size={14} className="text-gray-400" />
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="text-xs py-1.5 px-2 rounded border border-gray-300 bg-white focus:outline-none focus:ring-1 focus:ring-navy-600"
            >
              <option value="ALL">All Scheduled Dates</option>
              {uniqueDates.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          {/* Status Filter Tabs */}
          <div className="inline-flex rounded-md border border-gray-200 p-0.5 bg-gray-50 text-xs">
            {(['ALL', 'SCHEDULED', 'ACTIVE', 'CONCLUDED'] as const).map((st) => {
              const label =
                st === 'ALL'
                  ? 'All'
                  : st === 'SCHEDULED'
                  ? 'Scheduled'
                  : st === 'ACTIVE'
                  ? 'In Progress'
                  : 'Closed';
              return (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer ${
                    statusFilter === st
                      ? 'bg-navy-900 text-white shadow-xs'
                      : 'text-gray-600 hover:text-navy-900'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Grouped Examinations View */}
      {sessions.length === 0 ? (
        <div className="card p-12 text-center space-y-3">
          <CalendarX size={36} className="mx-auto text-gray-400" />
          <h3 className="text-sm font-bold text-gray-900">No Scheduled Examination Sessions</h3>
          <p className="text-xs text-gray-500 max-w-sm mx-auto">
            Timetable has not yet been generated or published. Generate the timetable in Exam Scheduling to initialize sessions.
          </p>
          <Button variant="primary" size="sm" onClick={() => navigate('/scheduling')}>
            Go to Exam Scheduling →
          </Button>
        </div>
      ) : groupedSchedule.length === 0 ? (
        <div className="card p-8 text-center text-xs text-gray-500">
          No examination sessions match the selected search or filter criteria.
        </div>
      ) : (
        <div className="space-y-6">
          {groupedSchedule.map((dateGroup) => (
            <div key={dateGroup.date} className="card overflow-hidden">
              {/* Date Header */}
              <div className="bg-navy-900 text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 border-b border-navy-800">
                <div className="flex items-center gap-2.5">
                  <CalendarDays size={18} className="text-navy-300" />
                  <div>
                    <h3 className="text-sm font-bold tracking-wide uppercase">
                      {dateGroup.dayName ? `${dateGroup.dayName}, ` : ''}
                      {dateGroup.displayDate}
                    </h3>
                  </div>
                </div>
                <span className="text-xs font-mono font-semibold bg-navy-800 border border-navy-700 px-3 py-1 rounded text-navy-200">
                  {Object.values(dateGroup.slots).reduce((s, sl) => s + sl.sessions.length, 0)} Departments Scheduled
                </span>
              </div>

              {/* Sessions under this date */}
              <div className="divide-y divide-gray-200">
                {Object.values(dateGroup.slots).map((slotGroup) => {
                  const slotScheduledSessions = slotGroup.sessions.filter((s) => s.status === 'SCHEDULED');
                  const slotCandidates = slotGroup.sessions.reduce((acc, s) => acc + (s.candidateCount || 0), 0);
                  const isFN = slotGroup.slotLabel.toUpperCase().includes('FN');

                  return (
                    <div key={slotGroup.slotLabel} className="p-5 space-y-3">
                      {/* Session Header */}
                      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-lg">
                        <div className="flex items-center gap-3">
                          <span
                            className={`px-2.5 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider ${
                              isFN
                                ? 'bg-blue-100 text-blue-900 border border-blue-200'
                                : 'bg-amber-100 text-amber-900 border border-amber-200'
                            }`}
                          >
                            {isFN ? 'Forenoon (FN)' : 'Afternoon (AN)'}
                          </span>
                          <span className="text-xs font-bold text-gray-900 font-mono">
                            {slotGroup.timeLabel}
                          </span>
                          <span className="text-xs text-gray-500 flex items-center gap-1 font-medium">
                            <Users size={13} className="text-gray-400" />
                            {slotCandidates} Candidates
                          </span>
                        </div>

                        {/* Session-Level Bulk Action */}
                        {slotScheduledSessions.length > 1 && (
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={PlayCircle}
                            onClick={() =>
                              handleOpenSlotClick(dateGroup.date, slotGroup.slotLabel, slotGroup.sessions)
                            }
                          >
                            Open Examination ({slotScheduledSessions.length} Depts)
                          </Button>
                        )}
                      </div>

                      {/* Department Table */}
                      <div className="overflow-x-auto border border-gray-100 rounded-lg">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-gray-50 text-gray-600 font-semibold border-b border-gray-200 uppercase tracking-wider text-[11px]">
                            <tr>
                              <th className="px-4 py-2.5 w-12 text-center">S.No</th>
                              <th className="px-4 py-2.5">Department</th>
                              <th className="px-4 py-2.5 text-center">Candidates</th>
                              <th className="px-4 py-2.5 text-center">Question Paper</th>
                              <th className="px-4 py-2.5 text-center">Status</th>
                              <th className="px-4 py-2.5 text-center w-52">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100 bg-white">
                            {slotGroup.sessions.map((sess, idx) => {
                              const isReady = sess.paperStatus === 'Ready' && sess.totalQuestions === 100;
                              const isSched = sess.status === 'SCHEDULED';
                              const isActive = sess.status === 'ACTIVE';
                              const isConcl = sess.status === 'CONCLUDED';

                              return (
                                <tr key={sess.sessionId} className="hover:bg-slate-50/70 transition-colors">
                                  <td className="px-4 py-3 text-center font-mono text-gray-400">{idx + 1}</td>
                                  <td className="px-4 py-3">
                                    <div className="font-bold text-navy-950 text-xs">{sess.departmentName}</div>
                                    <div className="text-[11px] font-mono text-gray-500">
                                      Code: {sess.departmentShortName} | ID: D{sess.departmentId}
                                    </div>
                                  </td>
                                  <td className="px-4 py-3 text-center font-mono font-semibold text-gray-800">
                                    {sess.candidateCount || 0}
                                  </td>
                                  <td className="px-4 py-3 text-center">
                                    <StatusBadge status={isReady ? 'Ready' : 'Draft'} size="sm" />
                                  </td>
                                  <td className="px-4 py-3 text-center">
                                    {isSched && <StatusBadge status="Scheduled" size="sm" />}
                                    {isActive && <StatusBadge status="In Progress" size="sm" />}
                                    {isConcl && <StatusBadge status="Closed" size="sm" />}
                                  </td>
                                  <td className="px-4 py-3 text-center">
                                    {isSched && (
                                      <Button
                                        variant="primary"
                                        size="sm"
                                        icon={PlayCircle}
                                        disabled={!isReady || isProcessing}
                                        onClick={() => handleOpenClick(sess)}
                                      >
                                        Open Examination
                                      </Button>
                                    )}

                                    {isActive && (
                                      <div className="flex items-center justify-center gap-2">
                                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-300 px-2.5 py-1 rounded">
                                          <CheckCircle2 size={12} className="text-emerald-600" />
                                          In Progress
                                        </span>
                                        <Button
                                          variant="danger"
                                          size="sm"
                                          icon={Lock}
                                          disabled={isProcessing}
                                          onClick={() => handleCloseClick(sess)}
                                        >
                                          Close
                                        </Button>
                                      </div>
                                    )}

                                    {isConcl && (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-700 bg-slate-100 border border-slate-300 px-3 py-1 rounded">
                                        <Lock size={12} className="text-slate-500" />
                                        Closed
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Professional Confirmation Modal */}
      {modalState.isOpen && (
        <div className="fixed inset-0 z-50 bg-navy-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-gray-200 max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="bg-navy-900 text-white px-5 py-4 flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-2">
                {modalState.type === 'OPEN' || modalState.type === 'OPEN_SLOT' ? (
                  <>
                    <PlayCircle size={18} className="text-emerald-400" />
                    Open Examination
                  </>
                ) : (
                  <>
                    <AlertTriangle size={18} className="text-amber-400" />
                    Close Session
                  </>
                )}
              </h3>
              <button
                onClick={() => setModalState({ isOpen: false, type: 'OPEN' })}
                className="text-navy-300 hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4">
              {modalState.type === 'OPEN' && modalState.targetSession && (
                <>
                  <p className="text-sm font-bold text-gray-900">
                    Open examination session for {modalState.targetSession.departmentName}?
                  </p>
                  <div className="bg-slate-50 p-3.5 rounded border border-slate-200 text-xs font-mono space-y-1 text-slate-700">
                    <p>Department: <strong className="text-navy-950">{modalState.targetSession.departmentName} ({modalState.targetSession.departmentShortName})</strong></p>
                    <p>Date & Session: <strong className="text-navy-950">{modalState.targetSession.displayDate} — {modalState.targetSession.slotLabel}</strong></p>
                    <p>Eligible Candidates: <strong className="text-navy-950">{modalState.targetSession.candidateCount} candidates</strong></p>
                    <p>Status: <span className="text-emerald-700 font-bold">Open Examination</span></p>
                  </div>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    Once opened, eligible candidates assigned to this session will be permitted to start and attend the online exam.
                  </p>
                </>
              )}

              {modalState.type === 'CLOSE' && modalState.targetSession && (
                <>
                  <p className="text-sm font-bold text-gray-900">
                    Close examination session for {modalState.targetSession.departmentName}?
                  </p>
                  <div className="bg-slate-50 p-3.5 rounded border border-slate-200 text-xs font-mono space-y-1 text-slate-700">
                    <p>Department: <strong className="text-navy-950">{modalState.targetSession.departmentName}</strong></p>
                    <p>Session ID: <strong className="text-navy-950">{modalState.targetSession.sessionId}</strong></p>
                    <p>Status Transition: <span className="text-rose-700 font-bold">In Progress → Closed</span></p>
                  </div>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    Closing this session will conclude the examination. All in-progress attempts will be automatically finalized and submitted.
                  </p>
                </>
              )}

              {modalState.type === 'OPEN_SLOT' && modalState.targetSlot && (
                <>
                  <p className="text-sm font-bold text-gray-900">
                    Open all {modalState.targetSlot.sessions.length} scheduled department examinations for {modalState.targetSlot.slotLabel}?
                  </p>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    This will activate all scheduled departments in this session slot.
                  </p>
                </>
              )}
            </div>

            {/* Modal Actions */}
            <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => setModalState({ isOpen: false, type: 'OPEN' })}
                className="px-4 py-2 text-xs font-semibold text-gray-700 bg-white border border-gray-300 hover:bg-gray-100 rounded cursor-pointer"
              >
                Cancel
              </button>
              <Button
                variant={modalState.type === 'CLOSE' ? 'danger' : 'primary'}
                size="sm"
                disabled={isProcessing}
                onClick={handleConfirmAction}
              >
                {isProcessing
                  ? 'Processing...'
                  : modalState.type === 'CLOSE'
                  ? 'Close Session'
                  : 'Open Examination'}
              </Button>
            </div>
          </div>
        </div>
      )}

      <ToastContainer toasts={toasts} onClose={removeToast} />
    </div>
  );
};

export default ExamConduction;
