import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  CheckCircle,
  Send,
  AlertCircle,
  RefreshCw,
  History,
  Lock,
  Undo2,
  Users,
} from 'lucide-react';
import Button from '../ui/Button';
import { questionPaperApi } from '../../services/api';
import { useExam } from '../../context/ExamContext';
import { ReminderBanner } from '../reminders/ReminderBanner';

interface PaperWorkflowItem {
  departmentId: number;
  departmentCode: string;
  departmentName: string;
  branchGroup: string;
  workflowState: string;
  paperStatus: string;
  paperVersion: number;
  totalQuestions: number;
  sessionId?: string;
  sessionDate?: string;
  sessionStartTime?: string;
  transferredToDirectorAt?: string;
}

export const EntranceInchargeDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { scheduleStatus, timetable } = useExam();
  const [papers, setPapers] = useState<PaperWorkflowItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isActionLoading, setIsActionLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const isTimetablePublished = scheduleStatus === 'PUBLISHED';

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [statusRes, auditRes] = await Promise.all([
        questionPaperApi.getWorkflowStatus(),
        questionPaperApi.getDistributionAudit(),
      ]);

      if (statusRes.success && Array.isArray(statusRes.data)) {
        setPapers(statusRes.data);
      }
      if (auditRes.success && Array.isArray(auditRes.data)) {
        setAuditLogs(auditRes.data);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to load workflow data.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleFinalize = async (deptId: number, deptName: string) => {
    setIsActionLoading(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const res = await questionPaperApi.finalizePaper(deptId);
      if (res.success) {
        setSuccessMessage(`Question paper for ${deptName} has been successfully finalized.`);
        await loadData();
      } else {
        setErrorMessage(res.error || 'Failed to finalize question paper.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Finalization request failed.');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleTransferToDirector = async (deptCode: string = 'ALL') => {
    setIsActionLoading(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const res = await questionPaperApi.transferToDirector(deptCode);
      if (res.success) {
        setSuccessMessage(
          deptCode === 'ALL'
            ? 'All finalized question papers have been securely transferred to the Research Director.'
            : `Question paper for ${deptCode} transferred to Research Director.`
        );
        await loadData();
      } else {
        setErrorMessage(res.error || 'Failed to transfer papers.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Transfer request failed.');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleUnsendTransfer = async (deptCode: string) => {
    setIsActionLoading(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const res = await questionPaperApi.unsendTransferToDirector(deptCode, 'Entrance In-Charge recalled transfer');
      if (res.success) {
        setSuccessMessage(`Paper transfer for ${deptCode} successfully recalled. Reverted to Finalized.`);
        await loadData();
      } else {
        setErrorMessage(res.error || 'Failed to unsend paper transfer.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Unsend request failed.');
    } finally {
      setIsActionLoading(false);
    }
  };

  const finalizedCount = papers.filter(
    (p) =>
      p.workflowState === 'FINALIZED' ||
      p.workflowState === 'TRANSFERRED_TO_RESEARCH_DIRECTOR' ||
      p.workflowState === 'RELEASED_TO_ASSOCIATE_DEANS' ||
      p.workflowState === 'FORWARDED_TO_DEPARTMENTS' ||
      p.workflowState === 'IN_PROGRESS' ||
      p.workflowState === 'CLOSED'
  ).length;

  const transferredCount = papers.filter(
    (p) =>
      p.workflowState === 'TRANSFERRED_TO_RESEARCH_DIRECTOR' ||
      p.workflowState === 'RELEASED_TO_ASSOCIATE_DEANS' ||
      p.workflowState === 'FORWARDED_TO_DEPARTMENTS' ||
      p.workflowState === 'IN_PROGRESS' ||
      p.workflowState === 'CLOSED'
  ).length;

  const formatWorkflowState = (state: string) => {
    switch (state) {
      case 'TRANSFERRED_TO_RESEARCH_DIRECTOR':
        return { label: 'Transferred to Director', cls: 'bg-emerald-50 text-emerald-800 border border-emerald-200' };
      case 'RELEASED_TO_ASSOCIATE_DEANS':
        return { label: 'Released to Deans', cls: 'bg-blue-50 text-blue-800 border border-blue-200' };
      case 'FORWARDED_TO_DEPARTMENTS':
        return { label: 'Forwarded to Depts', cls: 'bg-indigo-50 text-indigo-800 border border-indigo-200' };
      case 'IN_PROGRESS':
        return { label: 'Live Exam', cls: 'bg-emerald-100 text-emerald-900 border border-emerald-300 font-semibold' };
      case 'CLOSED':
        return { label: 'Exam Completed', cls: 'bg-slate-100 text-slate-700 border border-slate-200' };
      case 'FINALIZED':
        return { label: 'Finalized', cls: 'bg-blue-50 text-blue-700 border border-blue-200' };
      default:
        return { label: 'Draft', cls: 'bg-amber-50 text-amber-700 border border-amber-200' };
    }
  };

  return (
    <div className="space-y-6">
      {/* Structured Dashboard Executive Header */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold text-gray-900 tracking-tight">
              Entrance Exam In-charge Portal
            </h1>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Finalize departmental question papers and coordinate paper releases to the Research Directorate.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            onClick={loadData}
            disabled={isLoading || isActionLoading}
            className="gap-1.5 cursor-pointer"
          >
            <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => handleTransferToDirector('ALL')}
            disabled={isLoading || isActionLoading || finalizedCount === 0}
            className="gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer"
          >
            <Send size={14} />
            Transfer All Finalized Papers
          </Button>
        </div>
      </div>

      {/* Notifications */}
      {successMessage && (
        <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <CheckCircle size={18} className="text-emerald-600 shrink-0" />
            <span>{successMessage}</span>
          </div>
          <button onClick={() => setSuccessMessage('')} className="text-emerald-600 font-bold ml-4 cursor-pointer">
            ×
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <AlertCircle size={18} className="text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button onClick={() => setErrorMessage('')} className="text-rose-600 font-bold ml-4 cursor-pointer">
            ×
          </button>
        </div>
      )}

      {/* Reminder Notification Banner */}
      <ReminderBanner roleName="Entrance Exam In-charge" />

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-lg bg-white border border-gray-200 shadow-xs">
          <p className="text-xs font-medium text-gray-500 uppercase">Total Department Papers</p>
          <p className="text-2xl font-bold text-navy-950 mt-1">{papers.length || 13}</p>
          <p className="text-xs text-gray-400 mt-1">13 Institutional Disciplines</p>
        </div>

        <div className="p-4 rounded-lg bg-white border border-gray-200 shadow-xs">
          <p className="text-xs font-medium text-gray-500 uppercase">Finalized Papers</p>
          <p className="text-2xl font-bold text-navy-950 mt-1">{finalizedCount}</p>
        </div>

        <div className="p-4 rounded-lg bg-white border border-gray-200 shadow-xs">
          <p className="text-xs font-medium text-gray-500 uppercase">Transferred to Director</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">{transferredCount}</p>
        </div>

        {/* Timetable Status Card (Replaces Examination Conduction Gate) */}
        <div className="p-4 rounded-lg bg-white border border-gray-200 shadow-xs flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-gray-500 uppercase">Timetable Status</p>
            <div className="mt-2 flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                  isTimetablePublished
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    : 'bg-amber-100 text-amber-800 border border-amber-200'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    isTimetablePublished ? 'bg-emerald-600 animate-pulse' : 'bg-amber-600'
                  }`}
                />
                {isTimetablePublished ? 'Published' : 'Not Published'}
              </span>
            </div>
          </div>
          <p className="text-[11px] text-gray-500 mt-2">
            {isTimetablePublished
              ? `${timetable.length || 13} Departments Scheduled`
              : 'Timetable pending release'}
          </p>
        </div>
      </div>

      {/* Papers Table */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-200 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-bold text-gray-900">Question Paper Preparation & Transfer Status</h2>
            <span className="text-xs bg-navy-50 text-navy-700 px-2.5 py-0.5 rounded font-medium border border-navy-100">
              {papers.length || 13} Departments
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Quick Navigation / Module Dropdown */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-gray-500 hidden sm:inline">Module:</span>
              <select
                value="/admin/dashboard"
                onChange={(e) => navigate(e.target.value)}
                className="text-xs font-semibold bg-gray-50 hover:bg-gray-100 border border-gray-300 rounded-md px-3 py-1.5 text-navy-950 focus:outline-hidden focus:ring-1 focus:ring-navy-600 cursor-pointer shadow-2xs"
                title="Navigate between entrance examination modules"
              >
                <option value="/admin/dashboard">Question Paper Preparation & Transfer Status</option>
                <option value="/admin/candidates">Viewing Eligible Candidates</option>
                <option value="/admin/evaluation">Exam Evaluation</option>
                <option value="/admin/results">Result Processing</option>
                <option value="/admin/scheduling">Exam Scheduling</option>
              </select>
            </div>

            <Link
              to="/admin/candidates"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-navy-900 hover:bg-navy-800 text-white transition-colors cursor-pointer shadow-2xs"
            >
              <Users size={13} />
              Viewing Eligible Candidates →
            </Link>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 border-b border-gray-200 text-gray-600 font-semibold uppercase">
              <tr>
                <th className="py-3 px-4">Dept Code</th>
                <th className="py-3 px-4">Department Name</th>
                <th className="py-3 px-4">Branch Group</th>
                <th className="py-3 px-4 text-center">Questions</th>
                <th className="py-3 px-4 text-center">Workflow State</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-gray-800">
              {papers.map((p) => {
                const isTransferred =
                  p.workflowState === 'TRANSFERRED_TO_RESEARCH_DIRECTOR' ||
                  p.workflowState === 'RELEASED_TO_ASSOCIATE_DEANS' ||
                  p.workflowState === 'FORWARDED_TO_DEPARTMENTS' ||
                  p.workflowState === 'IN_PROGRESS' ||
                  p.workflowState === 'CLOSED';

                const isFinalized = p.workflowState === 'FINALIZED' || isTransferred;
                const stateFormatted = formatWorkflowState(p.workflowState);

                return (
                  <tr key={p.departmentCode} className="hover:bg-gray-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-navy-900">{p.departmentCode}</td>
                    <td className="py-3 px-4 font-medium">{p.departmentName}</td>
                    <td className="py-3 px-4 text-gray-500 capitalize">{p.branchGroup?.replace('_', ' ')}</td>
                    <td className="py-3 px-4 text-center font-mono">{p.totalQuestions || 100} / 100</td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${stateFormatted.cls}`}
                      >
                        {isTransferred && <Lock size={11} />}
                        {stateFormatted.label}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-2">
                      {!isFinalized && (
                        <button
                          onClick={() => handleFinalize(p.departmentId, p.departmentName)}
                          disabled={isActionLoading}
                          className="px-2.5 py-1 text-xs font-semibold rounded bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 cursor-pointer"
                        >
                          Finalize
                        </button>
                      )}
                      {isTransferred ? (
                        <div className="inline-flex items-center gap-1.5">
                          <span className="text-[11px] text-emerald-700 font-medium">Transferred</span>
                          <button
                            onClick={() => handleTransferToDirector(p.departmentCode)}
                            disabled={isActionLoading}
                            className="px-2 py-0.5 text-[11px] font-semibold rounded bg-navy-50 text-navy-800 hover:bg-navy-100 border border-navy-200 cursor-pointer disabled:opacity-50"
                            title="Send Again (Re-transfer to Research Director)"
                          >
                            Send Again
                          </button>
                          <button
                            onClick={() => handleUnsendTransfer(p.departmentCode)}
                            disabled={isActionLoading}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 cursor-pointer disabled:opacity-50 transition-colors"
                            title="Unsend / Recall paper transfer"
                          >
                            <Undo2 size={11} />
                            Unsend
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => handleTransferToDirector(p.departmentCode)}
                          disabled={isActionLoading}
                          className="px-2.5 py-1 text-xs font-semibold rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 cursor-pointer"
                        >
                          Transfer
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Distribution Audit Log Section */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History size={16} className="text-gray-500" />
            <h3 className="text-sm font-bold text-gray-900">Transfer & Distribution Audit History</h3>
          </div>
          <span className="text-xs text-gray-500">{auditLogs.length} Events Logged</span>
        </div>
        <div className="max-h-60 overflow-y-auto divide-y divide-gray-100 text-xs">
          {auditLogs.length === 0 ? (
            <p className="p-4 text-center text-gray-400">No transfer audit events recorded yet.</p>
          ) : (
            auditLogs.map((log, idx) => (
              <div key={idx} className="p-3 px-5 flex items-center justify-between hover:bg-gray-50">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-gray-400 text-[11px]">
                    {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </span>
                  <span className="font-bold text-navy-950">{log.action?.replace(/_/g, ' ')}</span>
                  <span className="text-gray-500">Dept: <strong className="text-gray-700">{log.departmentCode}</strong></span>
                  <span className="text-gray-400">by {log.actor} ({log.role})</span>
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
