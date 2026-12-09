import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Clock,
  AlertCircle,
  CheckCircle,
  RefreshCw,
  History,
  Activity,
  Layers,
  FileCheck2,
  Undo2,
} from 'lucide-react';
import PageHeader from '../ui/PageHeader';
import Button from '../ui/Button';
import { questionPaperApi, conductionApi } from '../../services/api';
import { ReminderBanner } from '../reminders/ReminderBanner';

interface SessionItem {
  sessionId: string;
  departmentId: number;
  departmentName: string;
  departmentShortName: string;
  date: string;
  startTime: string;
  endTime: string;
  slotLabel: string;
  status: string;
  candidateCount?: number;
  openedAt?: string | null;
  closedAt?: string | null;
  openedBy?: string | null;
  closedBy?: string | null;
  paperStatus?: string;
  paperWorkflowState?: string;
}

export const ResearchDirectorDashboard: React.FC = () => {
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [papers, setPapers] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isActionLoading, setIsActionLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Special Release Authorization modal state
  const [selectedSessionForOverride, setSelectedSessionForOverride] = useState<SessionItem | null>(null);
  const [overrideReason, setOverrideReason] = useState('');

  const loadData = async (isBackground: boolean = false) => {
    if (!isBackground) setIsLoading(true);
    try {
      const [sessionsRes, statusRes, auditRes] = await Promise.all([
        conductionApi.getAllSessions(),
        questionPaperApi.getWorkflowStatus(),
        questionPaperApi.getDistributionAudit(),
      ]);

      if (sessionsRes.success && Array.isArray(sessionsRes.data)) {
        setSessions(sessionsRes.data);
      }
      if (statusRes.success && Array.isArray(statusRes.data)) {
        setPapers(statusRes.data);
      }
      if (auditRes.success && Array.isArray(auditRes.data)) {
        setAuditLogs(auditRes.data);
      }
    } catch (err: any) {
      if (!isBackground) setErrorMessage(err.message || 'Failed to load session release data.');
    } finally {
      if (!isBackground) setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData(false);
    // Auto refresh status every 15s to keep live exam conduction states synchronized
    const timer = setInterval(() => loadData(true), 15000);
    return () => clearInterval(timer);
  }, []);

  const handleRelease = async (sessionId: string, isOverride: boolean = false, reason?: string) => {
    setIsActionLoading(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const res = await questionPaperApi.releaseToDeans(sessionId, isOverride, reason);
      if (res.success) {
        setSuccessMessage(`Papers for session ${sessionId} successfully released to Associate Deans.`);
        setSelectedSessionForOverride(null);
        setOverrideReason('');
        await loadData();
      } else {
        setErrorMessage(res.error || 'Failed to release paper to Associate Deans.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Release request failed.');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleUnsendRelease = async (sessionId: string) => {
    setIsActionLoading(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const res = await questionPaperApi.unsendReleaseToDeans(sessionId, 'Director recalled release to Associate Deans');
      if (res.success) {
        setSuccessMessage(`Paper release for session ${sessionId} successfully recalled. Reverted to Transferred to Director.`);
        await loadData();
      } else {
        setErrorMessage(res.error || 'Failed to unsend paper release.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Unsend request failed.');
    } finally {
      setIsActionLoading(false);
    }
  };

  // Metrics
  const activeExamsCount = sessions.filter((s) => s.status === 'ACTIVE').length;
  const concludedExamsCount = sessions.filter((s) => s.status === 'CONCLUDED').length;
  const scheduledCount = sessions.filter((s) => s.status === 'SCHEDULED').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Research Directorate — Examination Monitoring & Paper Release"
        subtitle="Live institutional examination overview: timed question paper releases, departmental conduction status, and distribution audit."
        showBack={true}
        onBack={() => { window.location.href = 'http://127.0.0.1:8000/#admin'; }}
        actions={
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-navy-100 text-navy-800 border border-navy-200">
              <ShieldCheck size={14} className="text-navy-700" />
              Directorate Oversight
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => loadData(false)}
              disabled={isLoading || isActionLoading}
              className="gap-1.5"
            >
              <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} />
              Refresh Status
            </Button>
          </div>
        }
      />

      {/* Notifications */}
      {successMessage && (
        <div className="p-3.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle size={16} className="text-emerald-600 shrink-0" />
            <span>{successMessage}</span>
          </div>
          <button onClick={() => setSuccessMessage('')} className="text-emerald-600 font-bold ml-4 text-sm">
            ×
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="p-3.5 rounded bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle size={16} className="text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button onClick={() => setErrorMessage('')} className="text-rose-600 font-bold ml-4 text-sm">
            ×
          </button>
        </div>
      )}

      {/* Scheduled Action Reminders (Visible only when actions are pending) */}
      <ReminderBanner roleName="Research Director" />

      {/* Institutional Live Examination KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-lg bg-white border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider">Scheduled Sessions</span>
            <Clock size={16} className="text-slate-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">{scheduledCount}</p>
          <p className="text-[11px] text-slate-500 mt-1">13 Institutional Departments</p>
        </div>

        <div className="p-4 rounded-lg bg-white border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-emerald-700">
            <span className="text-xs font-semibold uppercase tracking-wider">Live Examinations</span>
            <Activity size={16} className="text-emerald-600 animate-pulse" />
          </div>
          <p className="text-2xl font-bold text-emerald-800 mt-2">{activeExamsCount}</p>
          <p className="text-[11px] text-emerald-600 mt-1 font-medium">Conducted by Dept In-charges</p>
        </div>

        <div className="p-4 rounded-lg bg-white border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider">Concluded Examinations</span>
            <FileCheck2 size={16} className="text-slate-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">{concludedExamsCount}</p>
          <p className="text-[11px] text-slate-500 mt-1">Ready for Assessment Sync</p>
        </div>

        <div className="p-4 rounded-lg bg-white border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider">Associate Dean Groups</span>
            <Layers size={16} className="text-slate-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">5</p>
          <p className="text-[11px] text-slate-500 mt-1">Computer, Circuit, Civil, Arts/Sci, Mech</p>
        </div>
      </div>

      {/* Live Examination Sessions & Timed Release Control */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Institutional Examination Sessions & Paper Distribution Status</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live status across question paper distribution and department exam conduction.
            </p>
          </div>
          <span className="text-xs bg-slate-100 text-slate-700 font-mono px-2.5 py-1 rounded border border-slate-200">
            Live Monitoring
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase">
              <tr>
                <th className="py-3 px-4">Session Slot</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4">Scheduled Start</th>
                <th className="py-3 px-4 text-center">Paper Status</th>
                <th className="py-3 px-4 text-center">Dean Release</th>
                <th className="py-3 px-4 text-center">Department Exam Conduction Status</th>
                <th className="py-3 px-4 text-right">Director Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-800">
              {sessions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-slate-400">
                    No active sessions scheduled yet.
                  </td>
                </tr>
              ) : (
                sessions.map((s) => {
                  const paper = papers.find(
                    (p) => (p.departmentCode || '').toUpperCase() === (s.departmentShortName || '').toUpperCase()
                  );

                  const isTransferred =
                    paper?.workflowState === 'TRANSFERRED_TO_RESEARCH_DIRECTOR' ||
                    paper?.workflowState === 'RELEASED_TO_ASSOCIATE_DEANS' ||
                    paper?.workflowState === 'FORWARDED_TO_DEPARTMENTS' ||
                    paper?.workflowState === 'IN_PROGRESS' ||
                    paper?.workflowState === 'CLOSED';

                  const isReleasedToDeans =
                    paper?.workflowState === 'RELEASED_TO_ASSOCIATE_DEANS' ||
                    paper?.workflowState === 'FORWARDED_TO_DEPARTMENTS' ||
                    paper?.workflowState === 'IN_PROGRESS' ||
                    paper?.workflowState === 'CLOSED';

                  const isExamActive = s.status === 'ACTIVE';
                  const isExamConcluded = s.status === 'CONCLUDED';

                  return (
                    <tr key={s.sessionId} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono font-medium text-slate-700">{s.slotLabel || s.date}</td>
                      <td className="py-3 px-4 font-bold text-navy-950">
                        {s.departmentName}
                        <span className="block text-[11px] font-mono text-slate-400 font-normal">
                          Dept Code: {s.departmentShortName}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600">{s.startTime} ({s.date})</td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-semibold ${
                            isTransferred
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {isTransferred ? 'Transferred' : 'Pending Transfer'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            isReleasedToDeans
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              : 'bg-slate-100 text-slate-700 border border-slate-200'
                          }`}
                        >
                          {isReleasedToDeans ? 'Released (15m)' : 'Awaiting Release'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        {isExamActive ? (
                          <div className="inline-flex flex-col items-center">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-300">
                              <span className="w-2 h-2 rounded-full bg-emerald-600 animate-ping" />
                              IN PROGRESS
                            </span>
                            <span className="text-[10px] text-slate-500 font-mono mt-0.5">
                              Opened by {s.openedBy || `${s.departmentShortName} In-charge`}
                            </span>
                          </div>
                        ) : isExamConcluded ? (
                          <div className="inline-flex flex-col items-center">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-800 border border-slate-200">
                              CONCLUDED
                            </span>
                            {s.closedAt && (
                              <span className="text-[10px] text-slate-400 font-mono mt-0.5">
                                Closed at {new Date(s.closedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-slate-50 text-slate-600 border border-slate-200">
                            Scheduled
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right space-x-1.5">
                        {!isReleasedToDeans ? (
                          <button
                            onClick={() => handleRelease(s.sessionId, true, 'Director release to Deans')}
                            disabled={isActionLoading || !isTransferred}
                            className="px-2.5 py-1 text-xs font-semibold rounded bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer disabled:opacity-50"
                            title="Release to Associate Deans"
                          >
                            Release to Deans
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 justify-end">
                            <span className="text-[11px] font-semibold text-emerald-700">Released</span>
                            <button
                              onClick={() => handleRelease(s.sessionId, true, 'Re-released to Associate Deans')}
                              disabled={isActionLoading}
                              className="px-2 py-0.5 text-[11px] font-semibold rounded bg-navy-50 text-navy-800 border border-navy-200 hover:bg-navy-100 cursor-pointer disabled:opacity-50"
                              title="Send Again (Re-release to Associate Deans)"
                            >
                              Send Again
                            </button>
                            <button
                              onClick={() => handleUnsendRelease(s.sessionId)}
                              disabled={isActionLoading}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer disabled:opacity-50 transition-colors"
                              title="Unsend / Recall paper release from Associate Deans"
                            >
                              <Undo2 size={11} />
                              Unsend
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Special Release Authorization Modal */}
      {selectedSessionForOverride && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-300 max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center gap-2.5 text-navy-900 border-b border-slate-100 pb-3">
              <ShieldCheck size={20} className="text-navy-700" />
              <h3 className="text-base font-bold text-slate-900">Special Release Authorization</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              You are authorizing paper release for{' '}
              <strong>{selectedSessionForOverride.departmentName}</strong> outside the standard 15-minute schedule.
              This authorization is recorded with your directorate identity and mandatory administrative reason.
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Administrative Justification:
              </label>
              <textarea
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                rows={3}
                placeholder="e.g. Authorized distribution for pre-exam technical infrastructure verification."
                className="w-full text-xs p-2.5 border border-slate-300 rounded focus:ring-1 focus:ring-navy-600 focus:outline-hidden"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSelectedSessionForOverride(null)}
                disabled={isActionLoading}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => handleRelease(selectedSessionForOverride.sessionId, true, overrideReason)}
                disabled={isActionLoading || !overrideReason.trim()}
                className="bg-navy-800 hover:bg-navy-900 text-white"
              >
                Confirm Authorization
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Distribution Audit History */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History size={16} className="text-slate-500" />
            <h3 className="text-sm font-bold text-slate-900">Distribution Audit History</h3>
          </div>
          <span className="text-xs text-slate-500 font-mono">{auditLogs.length} Events Logged</span>
        </div>
        <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 text-xs">
          {auditLogs.length === 0 ? (
            <p className="p-4 text-center text-slate-400">No session release audit logs found.</p>
          ) : (
            auditLogs.map((log, idx) => (
              <div key={idx} className="p-3 px-5 flex items-center justify-between hover:bg-slate-50">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-slate-400 text-[11px]">
                    {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </span>
                  <span className="font-semibold text-slate-900">{log.action?.replace(/_/g, ' ')}</span>
                  <span className="text-slate-500">Dept: <strong className="text-slate-700">{log.departmentCode}</strong></span>
                  {log.isEmergencyOverride && (
                    <span className="text-[10px] font-semibold text-navy-800 bg-navy-50 px-2 py-0.5 rounded border border-navy-200">
                      Special Authorization
                    </span>
                  )}
                </div>
                <div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {log.status}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
