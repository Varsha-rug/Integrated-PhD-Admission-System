import React, { useState, useEffect } from 'react';
import {
  CheckCircle,
  RefreshCw,
  AlertTriangle,
  BookOpen,
  Send,
  FileText,
  Search,
} from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import SummaryCard from '../../components/ui/SummaryCard';
import { questionPaperApi, conductionApi } from '../../services/api';

export const RDQuestionPapers: React.FC = () => {
  const [sessions, setSessions] = useState<any[]>([]);
  const [papers, setPapers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Search and filter state
  const [filterMode, setFilterMode] = useState<'ALL' | 'PENDING' | 'RELEASED'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  // Special emergency release modal
  const [selectedSessionForOverride, setSelectedSessionForOverride] = useState<any>(null);
  const [overrideReason, setOverrideReason] = useState('');

  const loadData = async (isBackground: boolean = false) => {
    if (!isBackground) setLoading(true);
    try {
      const [sessionsRes, statusRes] = await Promise.all([
        conductionApi.getAllSessions(),
        questionPaperApi.getWorkflowStatus(),
      ]);

      if (sessionsRes.success && Array.isArray(sessionsRes.data)) {
        setSessions(sessionsRes.data);
      }
      if (statusRes.success && Array.isArray(statusRes.data)) {
        setPapers(statusRes.data);
      }
    } catch (err: any) {
      if (!isBackground) setErrorMsg(err.message || 'Failed to load question paper distribution status.');
    } finally {
      if (!isBackground) setLoading(false);
    }
  };

  useEffect(() => {
    loadData(false);
    const interval = setInterval(() => loadData(true), 15000);
    return () => clearInterval(interval);
  }, []);

  const handleRelease = async (sessionId: string, isOverride: boolean = false, reason?: string) => {
    setActionLoading(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await questionPaperApi.releaseToDeans(sessionId, isOverride, reason);
      if (res.success) {
        setSuccessMsg(`Question paper for session "${sessionId}" successfully released to Associate Dean.`);
        setSelectedSessionForOverride(null);
        setOverrideReason('');
        await loadData();
      } else {
        setErrorMsg(res.error || 'Failed to release question paper.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Release request failed.');
    } finally {
      setActionLoading(false);
    }
  };

  const transferredCount = papers.filter(
    (p) =>
      p.workflowState === 'TRANSFERRED_TO_RESEARCH_DIRECTOR' ||
      p.workflowState === 'RELEASED_TO_ASSOCIATE_DEANS' ||
      p.workflowState === 'FORWARDED_TO_DEPARTMENTS' ||
      p.workflowState === 'READY_TO_OPEN' ||
      p.workflowState === 'IN_PROGRESS' ||
      p.workflowState === 'CLOSED'
  ).length;

  const releasedCount = papers.filter((p) =>
    [
      'RELEASED_TO_ASSOCIATE_DEANS',
      'FORWARDED_TO_DEPARTMENTS',
      'READY_TO_OPEN',
      'IN_PROGRESS',
      'CLOSED',
    ].includes(p.workflowState)
  ).length;

  const pendingReleaseCount = papers.filter(
    (p) => p.workflowState === 'TRANSFERRED_TO_RESEARCH_DIRECTOR'
  ).length;

  const filteredPapers = papers.filter((p) => {
    const isTransferred = p.workflowState === 'TRANSFERRED_TO_RESEARCH_DIRECTOR';
    const isAlreadyReleased = [
      'RELEASED_TO_ASSOCIATE_DEANS',
      'FORWARDED_TO_DEPARTMENTS',
      'READY_TO_OPEN',
      'IN_PROGRESS',
      'CLOSED',
    ].includes(p.workflowState);

    if (filterMode === 'PENDING' && !isTransferred) return false;
    if (filterMode === 'RELEASED' && !isAlreadyReleased) return false;

    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      const code = (p.departmentCode || '').toLowerCase();
      const name = (p.departmentName || '').toLowerCase();
      const group = (p.branchGroup || '').toLowerCase();
      return code.includes(term) || name.includes(term) || group.includes(term);
    }
    return true;
  });

  return (
    <div className="p-6 lg:p-8 max-w-screen-xl space-y-6">
      <PageHeader
        title="Question Paper Distribution & Timed Release"
        subtitle="Supervise submission compliance, validate examination schedules, and release papers to Associate Deans."
        breadcrumb="Research Director → Question Papers"
        showBack={true}
        backTo="/rd/overview"
        actions={
          <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => loadData(false)} disabled={loading}>
            Refresh Status
          </Button>
        }
      />

      {/* NOTIFICATIONS */}
      {successMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg text-xs flex items-center justify-between font-medium">
          <span>✓ {successMsg}</span>
          <button onClick={() => setSuccessMsg('')} className="text-emerald-700 hover:text-emerald-900">✕</button>
        </div>
      )}
      {errorMsg && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-900 rounded-lg text-xs flex items-center justify-between font-medium">
          <span>⚠ {errorMsg}</span>
          <button onClick={() => setErrorMsg('')} className="text-rose-700 hover:text-rose-900">✕</button>
        </div>
      )}

      {/* SUMMARY KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <SummaryCard
          title="Total Departments"
          value="13"
          subtitle="Examination disciplines"
          icon={FileText}
          iconColor="text-navy-700"
          iconBg="bg-navy-50"
        />
        <SummaryCard
          title="Papers Received"
          value={`${transferredCount} / 13`}
          subtitle="Submitted by Exam In-Charge"
          icon={BookOpen}
          iconColor="text-blue-700"
          iconBg="bg-blue-50"
        />
        <SummaryCard
          title="Released to Deans"
          value={`${releasedCount} / 13`}
          subtitle="Available for hall distribution"
          icon={Send}
          iconColor="text-emerald-700"
          iconBg="bg-emerald-50"
        />
      </div>

      {/* SEARCH AND FILTERS */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setFilterMode('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              filterMode === 'ALL'
                ? 'bg-navy-900 text-white shadow-sm'
                : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            All Departments (13)
          </button>
          <button
            onClick={() => setFilterMode('PENDING')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              filterMode === 'PENDING'
                ? 'bg-amber-700 text-white shadow-sm'
                : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            Pending Release ({pendingReleaseCount})
          </button>
          <button
            onClick={() => setFilterMode('RELEASED')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              filterMode === 'RELEASED'
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            Released to Deans ({releasedCount})
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search department or code..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-gray-300 focus:outline-none focus:ring-1 focus:ring-navy-600 focus:border-navy-600 bg-white"
          />
        </div>
      </div>

      {/* PAPER STATUS AND RELEASE TABLE */}
      <div className="card overflow-hidden border border-gray-200">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">
            Department-Wise Question Paper Distribution Workflow
          </h3>
          <span className="text-xs font-mono font-bold text-navy-800 bg-navy-50 px-2.5 py-1 rounded">
            Stage 3: Director Release
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="table-header">
                <th className="px-3 py-3 text-left w-12">S.No</th>
                <th className="px-3 py-3 text-left">Department</th>
                <th className="px-3 py-3 text-center">Branch Group</th>
                <th className="px-3 py-3 text-center">Exam Date & Time</th>
                <th className="px-3 py-3 text-center">Transferred At</th>
                <th className="px-3 py-3 text-center">Night-Before Deadline</th>
                <th className="px-3 py-3 text-center">Workflow State</th>
                <th className="px-3 py-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-gray-500 text-xs">
                    Loading distribution status from authoritative records...
                  </td>
                </tr>
              ) : filteredPapers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-gray-500 text-xs">
                    No question paper distribution records found matching current criteria.
                  </td>
                </tr>
              ) : (
                filteredPapers.map((p, idx) => {
                  const matchingSession = sessions.find(
                    (s) => s.departmentShortName === p.departmentCode || s.departmentId === p.departmentId
                  );
                  const isTransferred = p.workflowState === 'TRANSFERRED_TO_RESEARCH_DIRECTOR';
                  const isAlreadyReleased = [
                    'RELEASED_TO_ASSOCIATE_DEANS',
                    'FORWARDED_TO_DEPARTMENTS',
                    'READY_TO_OPEN',
                    'IN_PROGRESS',
                    'CLOSED',
                  ].includes(p.workflowState);

                  return (
                    <tr key={p.departmentCode} className="table-row-hover">
                      <td className="px-3 py-3 text-gray-400 font-mono text-xs">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="px-3 py-3 text-xs font-semibold text-gray-900">
                        {p.departmentName}
                        <span className="ml-2 font-mono text-gray-400 font-normal">({p.departmentCode})</span>
                      </td>
                      <td className="px-3 py-3 text-xs text-center font-medium text-gray-700">
                        {p.branchGroup}
                      </td>
                      <td className="px-3 py-3 text-xs font-mono text-center text-gray-800">
                        {p.sessionDate ? `${p.sessionDate} ${p.sessionStartTime}` : '—'}
                      </td>
                      <td className="px-3 py-3 text-xs font-mono text-center text-gray-600">
                        {p.transferredToDirectorAt
                          ? new Date(p.transferredToDirectorAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
                          : 'Pending'}
                      </td>
                      <td className="px-3 py-3 text-center">
                        {p.isLate ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                            ⚠ Late Submission
                          </span>
                        ) : p.submittedOnTime ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                            ✓ On Time
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                            Verified
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          isAlreadyReleased
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : isTransferred
                            ? 'bg-blue-100 text-blue-800 border border-blue-300'
                            : 'bg-slate-100 text-slate-700'
                        }`}>
                          {p.workflowState}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center">
                        {isAlreadyReleased ? (
                          <div className="flex items-center justify-center gap-2">
                            <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                              <CheckCircle size={14} /> Released
                            </span>
                            <button
                              onClick={() => handleRelease(matchingSession?.sessionId || p.departmentCode, true, 'Research Director re-release')}
                              disabled={actionLoading}
                              className="px-2 py-0.5 text-[11px] font-semibold rounded bg-navy-50 text-navy-800 border border-navy-200 hover:bg-navy-100 cursor-pointer disabled:opacity-50"
                              title="Send Again (Re-release paper to Associate Deans)"
                            >
                              Send Again
                            </button>
                          </div>
                        ) : isTransferred ? (
                          <div className="flex items-center justify-center gap-1.5">
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => handleRelease(matchingSession?.sessionId || p.departmentCode, true)}
                              disabled={actionLoading}
                            >
                              Release to Dean
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">Awaiting In-Charge</span>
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

      {/* OVERRIDE RELEASE MODAL */}
      {selectedSessionForOverride && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl border border-gray-200 space-y-4">
            <div className="flex items-center gap-3 text-amber-700">
              <AlertTriangle size={24} />
              <h3 className="text-base font-bold text-navy-950">Authorized Early Release Override</h3>
            </div>
            <p className="text-xs text-gray-600 leading-relaxed">
              Paper release is scheduled for <strong>20 minutes before examination start</strong>. To release earlier, university protocol mandates an auditable executive reason.
            </p>
            <div>
              <label className="form-label text-xs">Administrative Justification *</label>
              <textarea
                rows={3}
                className="form-input text-xs"
                placeholder="e.g. Authorized early pre-verification per Vice-Chancellor approval..."
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
              />
            </div>
            <div className="flex items-center justify-end gap-3 pt-2">
              <Button variant="secondary" size="sm" onClick={() => setSelectedSessionForOverride(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={overrideReason.trim().length < 5 || actionLoading}
                onClick={() => handleRelease(selectedSessionForOverride.sessionId || selectedSessionForOverride.departmentCode, true, overrideReason.trim())}
              >
                Confirm Early Release
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default RDQuestionPapers;
