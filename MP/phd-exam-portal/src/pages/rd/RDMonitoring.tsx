import React, { useState, useEffect } from 'react';
import {
  Clock,
  CheckCircle,
  Users,
  RefreshCw,
  Search,
  Activity,
  Send,
  CheckCircle2,
  Layers,
} from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader';
import SummaryCard from '../../components/ui/SummaryCard';
import Button from '../../components/ui/Button';
import { conductionApi } from '../../services/api';

export const RDMonitoring: React.FC = () => {
  const [sessions, setSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [workflowList, setWorkflowList] = useState<any[]>([]);
  const [forwardingDept, setForwardingDept] = useState<string | null>(null);
  const [isForwardingAll, setIsForwardingAll] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string>('');

  const loadSessions = async () => {
    setLoading(true);
    try {
      const [sessRes, wfRes] = await Promise.allSettled([
        conductionApi.getAllSessions(),
        conductionApi.getExaminationWorkflow(),
      ]);
      if (sessRes.status === 'fulfilled' && sessRes.value?.success && Array.isArray(sessRes.value.data)) {
        setSessions(sessRes.value.data);
      }
      if (wfRes.status === 'fulfilled' && wfRes.value?.success && Array.isArray(wfRes.value.data)) {
        setWorkflowList(wfRes.value.data);
      }
    } catch (err) {
      console.warn('Monitoring sessions load note:', err);
    } finally {
      setLoading(false);
    }
  };

  // Step 1: Research Director forwards completed examination details to Dean
  const handleForwardToDean = async (deptCode: string) => {
    setForwardingDept(deptCode);
    setStatusMsg('');
    try {
      const res = await conductionApi.forwardExamToDean(deptCode);
      if (res && res.success) {
        setStatusMsg(`✓ Examination details for ${deptCode} successfully forwarded to the Dean.`);
        await loadSessions();
      } else {
        setStatusMsg(res?.error || `Failed to forward examination details for ${deptCode}.`);
      }
    } catch (err: any) {
      setStatusMsg(err.message || 'Forwarding request failed.');
    } finally {
      setForwardingDept(null);
    }
  };

  const handleForwardAllToDean = async () => {
    const readyCodes = workflowList
      .filter((w) => w.submittedCount > 0 || w.status === 'COMPLETED')
      .map((w) => w.departmentCode);
    if (readyCodes.length === 0) {
      setStatusMsg('No completed examination details available to forward.');
      return;
    }
    setIsForwardingAll(true);
    setStatusMsg('');
    try {
      const res = await conductionApi.forwardExamToDean(readyCodes);
      if (res && res.success) {
        setStatusMsg(`✓ Examination details for ${readyCodes.length} department(s) forwarded to the Dean.`);
        await loadSessions();
      } else {
        setStatusMsg(res?.error || 'Failed to forward examination details.');
      }
    } catch (err: any) {
      setStatusMsg(err.message || 'Forwarding request failed.');
    } finally {
      setIsForwardingAll(false);
    }
  };

  useEffect(() => {
    loadSessions();
    const interval = setInterval(loadSessions, 12000);
    return () => clearInterval(interval);
  }, []);

  const inProgressCount = sessions.filter((s) => s.status === 'IN_PROGRESS').length;
  const readyCount = sessions.filter((s) => s.status === 'READY_TO_OPEN').length;
  const closedCount = sessions.filter((s) => s.status === 'CLOSED').length;
  const totalCandidates = sessions.reduce((acc, s) => acc + (s.candidateCount || 0), 0);

  const filteredSessions = sessions.filter((s) => {
    if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const matchName = (s.departmentName || '').toLowerCase().includes(q);
      const matchCode = (s.departmentShortName || '').toLowerCase().includes(q);
      const matchSlot = (s.slotLabel || '').toLowerCase().includes(q);
      if (!matchName && !matchCode && !matchSlot) return false;
    }
    return true;
  });

  return (
    <div className="p-6 lg:p-8 max-w-screen-xl space-y-6">
      <PageHeader
        title="Live Examination Conduction Monitoring & Workflow"
        breadcrumb="Research Director → Monitoring"
        showBack={true}
        backTo="/rd/overview"
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              icon={Send}
              onClick={handleForwardAllToDean}
              disabled={isForwardingAll || loading}
              className="bg-indigo-700 hover:bg-indigo-800 text-white cursor-pointer"
            >
              {isForwardingAll ? 'Forwarding...' : 'Forward All Completed to Dean'}
            </Button>
            <Button variant="secondary" size="sm" icon={RefreshCw} onClick={loadSessions} disabled={loading}>
              Refresh
            </Button>
          </div>
        }
      />

      {/* Notifications */}
      {statusMsg && (
        <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between font-medium">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
            <span>{statusMsg}</span>
          </div>
          <button onClick={() => setStatusMsg('')} className="ml-2 font-bold text-emerald-700">✕</button>
        </div>
      )}

      {/* STEP 1 FORWARDING CARD: RESEARCH DIRECTOR FORWARDS COMPLETED EXAM DETAILS TO DEAN */}
      <div className="card p-5 bg-white border border-gray-200 rounded-xl shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
              <Layers size={16} className="text-indigo-700" />
              Examination Forwarding Workflow: Research Director → Dean
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Sequence: Research Director receives completed exam details → forwards to Dean → Dean forwards to HOD → HOD forwards to Department In-charge.
            </p>
          </div>
          <Button
            variant="primary"
            size="sm"
            icon={Send}
            onClick={handleForwardAllToDean}
            disabled={isForwardingAll || loading}
            className="bg-indigo-700 hover:bg-indigo-800 text-white text-xs shrink-0 cursor-pointer"
          >
            Forward All to Dean
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {workflowList.map((w) => {
            const isForwarded =
              w.status === 'FORWARDED_TO_DEAN' ||
              w.status === 'FORWARDED_TO_HOD' ||
              w.status === 'FORWARDED_TO_DEPT_INCHARGE';
            const isThisForwarding = forwardingDept === w.departmentCode;

            return (
              <div
                key={w.departmentCode}
                className={`p-3 rounded-lg border text-xs flex flex-col justify-between gap-2.5 transition-colors ${
                  isForwarded
                    ? 'bg-emerald-50/60 border-emerald-200'
                    : 'bg-gray-50 border-gray-200'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold px-1.5 py-0.5 rounded bg-navy-900 text-white text-[11px]">
                      {w.departmentCode}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        isForwarded
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {isForwarded ? 'Forwarded to Dean' : 'Ready for Dean'}
                    </span>
                  </div>
                  <p className="font-medium text-gray-900 mt-1.5 truncate" title={w.departmentName}>
                    {w.departmentName}
                  </p>
                  <p className="text-gray-500 text-[11px] mt-0.5">
                    {w.submittedCount || 0} / {w.totalCandidates || 0} Submissions
                  </p>
                </div>

                <div className="pt-2 border-t border-gray-100 flex items-center justify-between">
                  <span className="text-[10px] text-gray-500">
                    {isForwarded && w.forwardedToDeanAt
                      ? new Date(w.forwardedToDeanAt).toLocaleDateString()
                      : 'Pending'}
                  </span>
                  <button
                    onClick={() => handleForwardToDean(w.departmentCode)}
                    disabled={isThisForwarding}
                    className={`text-[11px] font-bold px-2.5 py-1 rounded transition-colors cursor-pointer ${
                      isForwarded
                        ? 'bg-white hover:bg-gray-100 text-gray-700 border border-gray-200'
                        : 'bg-indigo-700 hover:bg-indigo-800 text-white'
                    }`}
                  >
                    {isThisForwarding ? 'Forwarding...' : isForwarded ? 'Send Again' : 'Forward to Dean'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* METRIC CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <SummaryCard
          title="In Progress Sessions"
          value={inProgressCount}
          subtitle="Actively answering examination"
          icon={Activity}
          iconColor={inProgressCount > 0 ? 'text-emerald-700' : 'text-slate-600'}
          iconBg={inProgressCount > 0 ? 'bg-emerald-50' : 'bg-slate-50'}
        />
        <SummaryCard
          title="Ready to Open"
          value={readyCount}
          subtitle="Papers forwarded to departments"
          icon={Clock}
          iconColor={readyCount > 0 ? 'text-amber-700' : 'text-slate-600'}
          iconBg={readyCount > 0 ? 'bg-amber-50' : 'bg-slate-50'}
        />
        <SummaryCard
          title="Concluded Sessions"
          value={closedCount}
          subtitle="Halls formally closed"
          icon={CheckCircle}
          iconColor="text-blue-700"
          iconBg="bg-blue-50"
        />
        <SummaryCard
          title="Total Registered Examinees"
          value={totalCandidates}
          subtitle="Across 13 departments"
          icon={Users}
          iconColor="text-navy-700"
          iconBg="bg-navy-50"
        />
      </div>

      {/* FILTER CONTROLS */}
      <div className="card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {['ALL', 'IN_PROGRESS', 'READY_TO_OPEN', 'SCHEDULED', 'CLOSED'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  statusFilter === st
                    ? 'bg-navy-950 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {st.replace(/_/g, ' ')}
              </button>
            ))}
          </div>

          <div className="relative w-64">
            <input
              type="text"
              placeholder="Search department..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-input pl-8 text-xs"
            />
            <Search size={14} className="absolute left-2.5 top-2.5 text-gray-400" />
          </div>
        </div>
      </div>

      {/* SESSIONS TABLE */}
      <div className="card overflow-hidden border border-gray-200">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">Department Conduction Records</h3>
          <span className="text-xs font-mono font-bold text-navy-800 bg-navy-50 px-2.5 py-1 rounded">
            Live Stream
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="table-header">
                <th className="px-3 py-3 text-left w-12">S.No</th>
                <th className="px-3 py-3 text-left">Department</th>
                <th className="px-3 py-3 text-center">Date & Time</th>
                <th className="px-3 py-3 text-center">Session Slot</th>
                <th className="px-3 py-3 text-center">Candidate Count</th>
                <th className="px-3 py-3 text-center">Conduction Status</th>
                <th className="px-3 py-3 text-center">Hall Opened At</th>
                <th className="px-3 py-3 text-center">Hall Closed At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-gray-500 text-xs">
                    Loading live session progress...
                  </td>
                </tr>
              ) : filteredSessions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-gray-500 text-xs">
                    No examination sessions match the selected filter.
                  </td>
                </tr>
              ) : (
                filteredSessions.map((s, idx) => {
                  const isLive = s.status === 'IN_PROGRESS';
                  const isClosed = s.status === 'CLOSED';

                  return (
                    <tr key={s.sessionId || idx} className="table-row-hover">
                      <td className="px-3 py-3 text-gray-400 font-mono text-xs">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="px-3 py-3 text-xs font-semibold text-gray-900">
                        {s.departmentName}
                        <span className="ml-2 font-mono text-gray-400 font-normal">({s.departmentShortName})</span>
                      </td>
                      <td className="px-3 py-3 text-xs font-mono text-center text-gray-800">
                        {s.date} • {s.startTime}
                      </td>
                      <td className="px-3 py-3 text-xs font-bold text-navy-900 text-center">
                        {s.slotLabel}
                      </td>
                      <td className="px-3 py-3 text-xs font-mono font-bold text-center text-navy-950">
                        {s.candidateCount || 0} Examinees
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          isLive
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 animate-pulse'
                            : isClosed
                            ? 'bg-blue-100 text-blue-800 border border-blue-300'
                            : 'bg-amber-100 text-amber-800 border border-amber-300'
                        }`}>
                          {s.status}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-xs font-mono text-center text-gray-600">
                        {s.openedAt ? new Date(s.openedAt).toLocaleTimeString('en-IN') : '—'}
                      </td>
                      <td className="px-3 py-3 text-xs font-mono text-center text-gray-600">
                        {s.closedAt ? new Date(s.closedAt).toLocaleTimeString('en-IN') : '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
export default RDMonitoring;
