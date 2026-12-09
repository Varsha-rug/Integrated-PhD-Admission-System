import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Building2,
  CheckCircle,
  AlertCircle,
  RefreshCw,
  Clock,
  Send,
  CheckCircle2,
  ShieldCheck,
  Search,
  Download,
  Award,
  Calendar,
  BookOpen,
  Users,
  FileCheck,
  History,
} from 'lucide-react';
import PageHeader from '../ui/PageHeader';
import Button from '../ui/Button';
import SummaryCard from '../ui/SummaryCard';
import { useAuth } from '../../context/AuthContext';
import { conductionApi, questionPaperApi } from '../../services/api';
import { ReminderBanner } from '../reminders/ReminderBanner';
import { generateCandidatesWrittenPDF } from '../../utils/pdfGenerator';
import { DEPARTMENTS } from '../../data/departments';

type FilterTab = 'ALL' | 'SUBMITTED' | 'CLEARED' | 'NOT_CLEARED' | 'PENDING';

export const HODDashboard: React.FC = () => {
  const { adminUser } = useAuth();

  // Resolved department code for HOD
  const deptCode = useMemo(() => {
    if (adminUser?.departmentCode) return adminUser.departmentCode.toUpperCase();
    if (adminUser?.assignedDepartments && adminUser.assignedDepartments.length > 0) {
      return adminUser.assignedDepartments[0].toUpperCase();
    }
    const u = String(adminUser?.username || '').toLowerCase();
    const match = u.match(/hod_([a-z]+)/);
    if (match) return match[1].toUpperCase();
    return 'IT';
  }, [adminUser]);

  const deptObj = DEPARTMENTS.find((d) => d.shortName.toUpperCase() === deptCode);
  const deptName = adminUser?.departmentName || deptObj?.name || `${deptCode} Department`;

  const [workflow, setWorkflow] = useState<any | null>(null);
  const [candidates, setCandidates] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [paperDetails, setPaperDetails] = useState<any | null>(null);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isActionLoading, setIsActionLoading] = useState<boolean>(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState<boolean>(false);
  const [successMessage, setSuccessMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');

  const [searchTerm, setSearchTerm] = useState<string>('');
  const [activeTab, setActiveTab] = useState<FilterTab>('ALL');

  // Load Department Data: Examination Details, Sessions Schedule, and Question Paper Status
  const loadData = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage('');
    try {
      const [wfRes, sessRes, paperRes] = await Promise.allSettled([
        conductionApi.getDepartmentExamDetails(deptCode),
        conductionApi.getAllSessions(),
        questionPaperApi.getSafePaperView(deptCode),
      ]);

      if (wfRes.status === 'fulfilled' && wfRes.value?.success) {
        setWorkflow(wfRes.value.workflow || null);
        setCandidates(Array.isArray(wfRes.value.candidates) ? wfRes.value.candidates : []);
      } else if (wfRes.status === 'fulfilled' && !wfRes.value?.success) {
        setErrorMessage(wfRes.value?.error || 'Failed to load department examination details.');
      }

      if (sessRes.status === 'fulfilled' && sessRes.value?.success && Array.isArray(sessRes.value.data)) {
        const filtered = sessRes.value.data.filter(
          (s: any) => (s.departmentShortName || s.departmentCode || '').toUpperCase() === deptCode
        );
        setSessions(filtered);
      }

      if (paperRes.status === 'fulfilled' && paperRes.value?.success) {
        setPaperDetails(paperRes.value.data || null);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error communicating with server.');
    } finally {
      setIsLoading(false);
    }
  }, [deptCode]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Forward to Department In-Charge handler (Anytime Forward Supported)
  const handleForwardToIncharge = async () => {
    setIsActionLoading(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const res = await conductionApi.forwardExamToDeptIncharge(deptCode);
      if (res && res.success) {
        setSuccessMessage(
          `Examination details for ${deptCode} successfully forwarded to the Department Examination In-charge.`
        );
        await loadData();
      } else {
        setErrorMessage(res?.error || 'Failed to forward examination details.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Forward request failed.');
    } finally {
      setIsActionLoading(false);
    }
  };

  // PDF Download Handler (Includes all attended candidates with scores and clearance)
  const handleDownloadPDF = () => {
    try {
      setIsDownloadingPdf(true);
      if (!candidates || candidates.length === 0) {
        setErrorMessage('No candidate records available to generate PDF.');
        return;
      }

      const pdfData = candidates.map((c) => {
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

      const ok = generateCandidatesWrittenPDF(pdfData, '2026–27', deptCode);
      if (ok) {
        setSuccessMessage(`Department Examination Candidate PDF downloaded successfully for ${deptCode}.`);
      } else {
        setErrorMessage('Failed to trigger PDF generation.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error generating PDF.');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const isForwardedToIncharge = workflow?.status === 'FORWARDED_TO_DEPT_INCHARGE';

  // Metrics calculations
  const totalRegistered = candidates.length;
  const submittedCandidates = useMemo(
    () => candidates.filter((c) => c.status === 'SUBMITTED'),
    [candidates]
  );
  const submittedCount = submittedCandidates.length;

  const clearedCandidates = useMemo(() => {
    return candidates.filter((c) => {
      if (c.status !== 'SUBMITTED') return false;
      const raw = c.totalScore !== null && c.totalScore !== undefined ? Number(c.totalScore) : 0;
      const score30 = c.convertedScore30 !== null && c.convertedScore30 !== undefined ? Number(c.convertedScore30) : (raw / 150) * 30;
      return raw > 60 || score30 >= 12 || c.isCleared === true;
    });
  }, [candidates]);

  const notClearedCandidates = useMemo(() => {
    return candidates.filter((c) => {
      if (c.status !== 'SUBMITTED') return false;
      const raw = c.totalScore !== null && c.totalScore !== undefined ? Number(c.totalScore) : 0;
      const score30 = c.convertedScore30 !== null && c.convertedScore30 !== undefined ? Number(c.convertedScore30) : (raw / 150) * 30;
      return !(raw > 60 || score30 >= 12 || c.isCleared === true);
    });
  }, [candidates]);

  const pendingCount = totalRegistered - submittedCount;

  // Filtered candidate list based on active tab & search
  const filteredCandidates = useMemo(() => {
    let list = candidates;

    if (activeTab === 'SUBMITTED') {
      list = list.filter((c) => c.status === 'SUBMITTED');
    } else if (activeTab === 'CLEARED') {
      list = clearedCandidates;
    } else if (activeTab === 'NOT_CLEARED') {
      list = notClearedCandidates;
    } else if (activeTab === 'PENDING') {
      list = list.filter((c) => c.status !== 'SUBMITTED');
    }

    if (!searchTerm.trim()) return list;
    const q = searchTerm.toLowerCase().trim();
    return list.filter(
      (c) =>
        String(c.app_id || c.candidateAppId || '').toLowerCase().includes(q) ||
        String(c.dept_id || '').toLowerCase().includes(q) ||
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.email || '').toLowerCase().includes(q)
    );
  }, [candidates, activeTab, searchTerm, clearedCandidates, notClearedCandidates]);

  // Active Session Information
  const activeSession = sessions.length > 0 ? sessions[0] : null;

  return (
    <div className="p-6 lg:p-8 max-w-screen-xl mx-auto space-y-6">
      {/* 1. Page Header with Always-Enabled Forward Action & PDF Export */}
      <PageHeader
        title="Head of Department (HOD) Portal"
        subtitle={`Department of ${deptName} (${deptCode}) • Review examination submissions, candidate scores, and forward details to Department In-Charge.`}
        breadcrumb="HOD → Examination Conduction & Forwarding"
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleDownloadPDF}
              disabled={isLoading || isDownloadingPdf || candidates.length === 0}
              className="gap-1.5 cursor-pointer shadow-xs border-gray-300 hover:bg-gray-100"
            >
              <Download size={14} className={isDownloadingPdf ? 'animate-pulse text-indigo-600' : 'text-gray-600'} />
              <span>{isDownloadingPdf ? 'Generating PDF...' : 'Download Candidates PDF'}</span>
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={loadData}
              disabled={isLoading || isActionLoading}
              className="gap-1.5 cursor-pointer shadow-xs border-gray-300 hover:bg-gray-100"
            >
              <RefreshCw size={14} className={isLoading ? 'animate-spin text-indigo-600' : 'text-gray-600'} />
              <span>Refresh</span>
            </Button>

            {/* Always Available Forward to Department In-Charge Button */}
            <Button
              variant="primary"
              size="sm"
              onClick={handleForwardToIncharge}
              disabled={isLoading || isActionLoading}
              className={`gap-1.5 cursor-pointer shadow-sm text-white font-medium transition-all ${
                isForwardedToIncharge
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-indigo-700 hover:bg-indigo-800'
              }`}
            >
              {isActionLoading ? (
                <>
                  <RefreshCw size={14} className="animate-spin" />
                  <span>Forwarding...</span>
                </>
              ) : isForwardedToIncharge ? (
                <>
                  <CheckCircle2 size={14} />
                  <span>Forwarded (Click to Re-forward)</span>
                </>
              ) : (
                <>
                  <Send size={14} />
                  <span>Forward to Department In-charge</span>
                </>
              )}
            </Button>
          </div>
        }
      />

      {/* Notifications */}
      {successMessage && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2.5">
            <CheckCircle size={18} className="text-emerald-600 shrink-0" />
            <span className="font-medium">{successMessage}</span>
          </div>
          <button
            onClick={() => setSuccessMessage('')}
            className="text-emerald-600 hover:text-emerald-800 font-bold ml-4 cursor-pointer text-base"
          >
            ×
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2.5">
            <AlertCircle size={18} className="text-rose-600 shrink-0" />
            <span className="font-medium">{errorMessage}</span>
          </div>
          <button
            onClick={() => setErrorMessage('')}
            className="text-rose-600 hover:text-rose-800 font-bold ml-4 cursor-pointer text-base"
          >
            ×
          </button>
        </div>
      )}

      {/* Official Role Notice */}
      <ReminderBanner roleName="Head of Department" />

      {/* 2. Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard
          title="Assigned Department"
          value={deptCode}
          subtitle={deptName}
          icon={Building2}
          iconColor="text-navy-700"
          iconBg="bg-navy-50"
        />

        <SummaryCard
          title="Candidate Examinees"
          value={totalRegistered}
          subtitle={`Total enrolled for ${deptCode}`}
          icon={Users}
          iconColor="text-blue-700"
          iconBg="bg-blue-50"
        />

        <SummaryCard
          title="Online Submissions"
          value={`${submittedCount} / ${totalRegistered}`}
          subtitle={totalRegistered > 0 ? `${Math.round((submittedCount / totalRegistered) * 100)}% attendance rate` : 'No candidates registered'}
          icon={FileCheck}
          iconColor="text-indigo-700"
          iconBg="bg-indigo-50"
        />

        <SummaryCard
          title="Forwarding Status"
          value={isForwardedToIncharge ? 'Forwarded' : 'Action Required'}
          subtitle={
            isForwardedToIncharge
              ? 'Received by Department In-charge'
              : 'Awaiting HOD Forwarding'
          }
          icon={isForwardedToIncharge ? CheckCircle2 : Clock}
          iconColor={isForwardedToIncharge ? 'text-emerald-700' : 'text-amber-700'}
          iconBg={isForwardedToIncharge ? 'bg-emerald-50' : 'bg-amber-50'}
        />
      </div>

      {/* 3. Official Forwarding Workflow Sequence & Interactive Control Box */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-xs space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-100 pb-4">
          <div>
            <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
              <ShieldCheck size={18} className="text-indigo-600" />
              Examination Governance &amp; Multi-Tier Forwarding Chain
            </h3>
            <p className="text-xs text-gray-500 mt-1">
              Sequence: Research Director &rarr; Associate Dean &rarr; HOD ({deptCode}) &rarr; Department Examination In-charge
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
                isForwardedToIncharge
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              {isForwardedToIncharge ? (
                <>
                  <CheckCircle2 size={13} className="text-emerald-600" />
                  Forwarded to In-charge
                </>
              ) : (
                <>
                  <Clock size={13} className="text-amber-600" />
                  Pending HOD Forwarding
                </>
              )}
            </span>

            <Button
              variant="primary"
              size="sm"
              onClick={handleForwardToIncharge}
              disabled={isLoading || isActionLoading}
              className={`gap-1.5 cursor-pointer text-xs font-semibold ${
                isForwardedToIncharge
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-indigo-700 hover:bg-indigo-800 text-white shadow-xs'
              }`}
            >
              {isActionLoading ? (
                <>
                  <RefreshCw size={13} className="animate-spin" />
                  <span>Forwarding...</span>
                </>
              ) : (
                <>
                  <Send size={13} />
                  <span>{isForwardedToIncharge ? 'Re-forward to In-charge' : 'Forward to Department In-charge'}</span>
                </>
              )}
            </Button>
          </div>
        </div>

        {/* 4-Tier Interactive Workflow Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          {/* Step 1 */}
          <div className="p-4 rounded-xl border bg-slate-50 border-slate-200 space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Tier 1 &bull; Conduction</span>
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            </div>
            <p className="font-bold text-slate-900 text-sm">Online Exam Attempts</p>
            <p className="text-slate-600 text-[11px] leading-relaxed">
              Examinees submit responses online. Transmitted to Research Director.
            </p>
            <div className="pt-2 text-[11px] font-mono text-emerald-700 flex items-center gap-1">
              <CheckCircle size={12} />
              <span>{submittedCount} Submissions Logged</span>
            </div>
          </div>

          {/* Step 2 */}
          <div className="p-4 rounded-xl border bg-blue-50/60 border-blue-200 space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600">Tier 2 &bull; Director</span>
              <span className="w-2 h-2 rounded-full bg-blue-500"></span>
            </div>
            <p className="font-bold text-blue-950 text-sm">Director &rarr; Dean</p>
            <p className="text-blue-700 text-[11px] leading-relaxed">
              Research Director reviews and releases department details to Dean.
            </p>
            <div className="pt-2 text-[11px] font-mono text-blue-800">
              {workflow?.forwardedToDeanAt
                ? `Forwarded: ${new Date(workflow.forwardedToDeanAt).toLocaleDateString()}`
                : 'Verified & Released'}
            </div>
          </div>

          {/* Step 3 */}
          <div className="p-4 rounded-xl border bg-indigo-50/60 border-indigo-200 space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">Tier 3 &bull; Dean</span>
              <span className="w-2 h-2 rounded-full bg-indigo-500"></span>
            </div>
            <p className="font-bold text-indigo-950 text-sm">Dean &rarr; HOD</p>
            <p className="text-indigo-700 text-[11px] leading-relaxed">
              Associate Dean verifies branch details and forwards to HOD ({deptCode}).
            </p>
            <div className="pt-2 text-[11px] font-mono text-indigo-800">
              {workflow?.forwardedToHodAt
                ? `Received: ${new Date(workflow.forwardedToHodAt).toLocaleDateString()}`
                : 'Received by HOD'}
            </div>
          </div>

          {/* Step 4 */}
          <div
            className={`p-4 rounded-xl border space-y-1 ${
              isForwardedToIncharge ? 'bg-emerald-50/60 border-emerald-200' : 'bg-amber-50/70 border-amber-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span
                className={`text-[10px] font-bold uppercase tracking-wider ${
                  isForwardedToIncharge ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                Tier 4 &bull; HOD Action
              </span>
              <span className={`w-2 h-2 rounded-full ${isForwardedToIncharge ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
            </div>
            <p className={`font-bold text-sm ${isForwardedToIncharge ? 'text-emerald-950' : 'text-amber-950'}`}>
              HOD &rarr; Exam In-charge
            </p>
            <p className={`text-[11px] leading-relaxed ${isForwardedToIncharge ? 'text-emerald-700' : 'text-amber-800'}`}>
              {isForwardedToIncharge
                ? 'Department In-charge has received official candidate responses.'
                : 'Click Forward button to transmit examination details to In-charge.'}
            </p>
            <div className={`pt-2 text-[11px] font-mono ${isForwardedToIncharge ? 'text-emerald-800' : 'text-amber-900 font-semibold'}`}>
              {isForwardedToIncharge && workflow?.forwardedToInchargeAt
                ? `Sent: ${new Date(workflow.forwardedToInchargeAt).toLocaleString('en-IN')}`
                : 'Pending HOD transmission'}
            </div>
          </div>
        </div>
      </div>

      {/* 4. Department Examination Session & Question Paper Schedule Card */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-xs">
        <div className="flex items-center justify-between border-b border-gray-100 pb-3 mb-4">
          <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
            <Calendar size={16} className="text-navy-700" />
            Department Examination Session &amp; Question Paper Details
          </h3>
          <span className="text-xs font-mono font-medium text-gray-500">
            Dept Code: <strong className="text-navy-900">{deptCode}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-3.5 rounded-lg bg-gray-50 border border-gray-200 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Session Status</span>
            <p className="font-semibold text-gray-900 text-sm">
              {activeSession ? `${activeSession.slotLabel || 'Slot'} (${activeSession.status || 'COMPLETED'})` : 'Online Conduction Completed'}
            </p>
            <p className="text-gray-500 text-[11px]">
              {activeSession?.sessionDate ? `Date: ${new Date(activeSession.sessionDate).toLocaleDateString()}` : 'Scheduled Conduction Slot'}
            </p>
          </div>

          <div className="p-3.5 rounded-lg bg-gray-50 border border-gray-200 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Question Paper Status</span>
            <p className="font-semibold text-gray-900 text-sm">
              {paperDetails ? `Version ${paperDetails.version || 1} Verified` : 'Transferred & Distributed'}
            </p>
            <p className="text-gray-500 text-[11px] flex items-center gap-1">
              <BookOpen size={12} className="text-indigo-600" />
              <span>{paperDetails?.paperCode || `QP-${deptCode}-2026`}</span>
            </p>
          </div>

          <div className="p-3.5 rounded-lg bg-gray-50 border border-gray-200 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Candidate Performance Summary</span>
            <div className="flex items-center gap-3 pt-0.5">
              <span className="text-emerald-700 font-semibold flex items-center gap-1">
                <CheckCircle size={13} /> {clearedCandidates.length} Cleared
              </span>
              <span className="text-rose-700 font-semibold flex items-center gap-1">
                <AlertCircle size={13} /> {notClearedCandidates.length} Not Cleared
              </span>
            </div>
            <p className="text-[10px] text-gray-400">Cut-off: &gt; 60/150 marks (&ge; 12/30)</p>
          </div>
        </div>
      </div>

      {/* 5. Comprehensive Candidate Performance & Examination Attendance Registry (Scrollable Table) */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
        {/* Table Header Controls */}
        <div className="p-5 border-b border-gray-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
              <Award size={16} className="text-indigo-600" />
              Candidate Examination List Being Forwarded to Department In-Charge ({deptCode})
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              {isForwardedToIncharge && workflow?.forwardedToInchargeAt
                ? `✓ Officially forwarded to Department In-charge on ${new Date(workflow.forwardedToInchargeAt).toLocaleString('en-IN')}`
                : 'Review candidate responses below. Clicking "Forward to Department In-charge" transmits this exact list to the In-charge.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Search Input */}
            <div className="relative w-full sm:w-64">
              <Search size={14} className="absolute left-3 top-2.5 text-gray-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by ID, name, email..."
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-gray-300 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
              />
            </div>

            {/* Quick Export PDF */}
            <Button
              variant="secondary"
              size="sm"
              onClick={handleDownloadPDF}
              disabled={isLoading || isDownloadingPdf || candidates.length === 0}
              className="gap-1.5 text-xs cursor-pointer shadow-xs"
            >
              <Download size={13} />
              PDF Export
            </Button>
          </div>
        </div>

        {/* Tab Filters */}
        <div className="flex items-center gap-1 px-5 pt-3 border-b border-gray-200 bg-gray-50/70 overflow-x-auto text-xs">
          <button
            onClick={() => setActiveTab('ALL')}
            className={`px-3 py-2 font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'ALL'
                ? 'border-indigo-600 text-indigo-700 bg-white rounded-t-md'
                : 'border-transparent text-gray-500 hover:text-gray-900'
            }`}
          >
            All Registered ({totalRegistered})
          </button>
          <button
            onClick={() => setActiveTab('SUBMITTED')}
            className={`px-3 py-2 font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'SUBMITTED'
                ? 'border-indigo-600 text-indigo-700 bg-white rounded-t-md'
                : 'border-transparent text-gray-500 hover:text-gray-900'
            }`}
          >
            Attended / Submitted ({submittedCount})
          </button>
          <button
            onClick={() => setActiveTab('CLEARED')}
            className={`px-3 py-2 font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'CLEARED'
                ? 'border-emerald-600 text-emerald-700 bg-white rounded-t-md'
                : 'border-transparent text-gray-500 hover:text-gray-900'
            }`}
          >
            Cleared &gt;60 ({clearedCandidates.length})
          </button>
          <button
            onClick={() => setActiveTab('NOT_CLEARED')}
            className={`px-3 py-2 font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'NOT_CLEARED'
                ? 'border-rose-600 text-rose-700 bg-white rounded-t-md'
                : 'border-transparent text-gray-500 hover:text-gray-900'
            }`}
          >
            Not Cleared &le;60 ({notClearedCandidates.length})
          </button>
          <button
            onClick={() => setActiveTab('PENDING')}
            className={`px-3 py-2 font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'PENDING'
                ? 'border-amber-600 text-amber-700 bg-white rounded-t-md'
                : 'border-transparent text-gray-500 hover:text-gray-900'
            }`}
          >
            Absent / Pending ({pendingCount})
          </button>
        </div>

        {/* Scrollable Table View with Sticky Header */}
        <div className="overflow-x-auto overflow-y-auto max-h-[500px]">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-gray-100/95 backdrop-blur-xs border-b border-gray-200 text-gray-600 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-4">Application ID</th>
                <th className="py-3 px-4">Dept Registration ID</th>
                <th className="py-3 px-4">Candidate Name</th>
                <th className="py-3 px-4 text-center">Exam Attendance</th>
                <th className="py-3 px-4 text-center">Submission Time</th>
                <th className="py-3 px-4 text-center">Raw Score (/150)</th>
                <th className="py-3 px-4 text-center">Converted (/30)</th>
                <th className="py-3 px-4 text-center">Clearance Result</th>
                <th className="py-3 px-4 text-center">Evaluation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {filteredCandidates.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-gray-400">
                    No examination candidates match the current filter criteria for department {deptCode}.
                  </td>
                </tr>
              ) : (
                filteredCandidates.map((c, idx) => {
                  const rawScore = c.totalScore !== null && c.totalScore !== undefined ? Number(c.totalScore) : null;
                  const converted30 =
                    c.convertedScore30 !== null && c.convertedScore30 !== undefined
                      ? Number(c.convertedScore30)
                      : rawScore !== null
                      ? Number(((rawScore / 150) * 30).toFixed(2))
                      : null;
                  const isCleared = c.isCleared !== undefined ? c.isCleared : rawScore !== null ? rawScore > 60 || (converted30 !== null && converted30 >= 12) : null;

                  return (
                    <tr key={idx} className="hover:bg-gray-50/90 transition-colors">
                      <td className="py-3 px-4 text-gray-400 font-mono">{idx + 1}</td>
                      <td className="py-3 px-4 font-mono font-bold text-navy-950">
                        {c.app_id || c.candidateAppId}
                      </td>
                      <td className="py-3 px-4 font-mono text-indigo-700 font-semibold">
                        {c.dept_id || `26${deptCode}1001`}
                      </td>
                      <td className="py-3 px-4 font-medium text-gray-900">
                        {c.name}
                        {c.email && <span className="block text-[10px] text-gray-400 font-normal">{c.email}</span>}
                      </td>
                      <td className="py-3 px-4 text-center">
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
                      <td className="py-3 px-4 text-center font-mono text-gray-500 text-[11px]">
                        {c.submittedAt
                          ? new Date(c.submittedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                          : '—'}
                      </td>
                      <td className="py-3 px-4 text-center font-mono font-bold text-navy-950">
                        {rawScore !== null ? `${rawScore} / 150` : '—'}
                      </td>
                      <td className="py-3 px-4 text-center font-mono font-bold text-indigo-700">
                        {converted30 !== null ? `${converted30} / 30` : '—'}
                      </td>
                      <td className="py-3 px-4 text-center">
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
                      <td className="py-3 px-4 text-center">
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

        {/* Table Footer with Summary */}
        <div className="p-4 border-t border-gray-200 bg-gray-50 flex flex-col sm:flex-row sm:items-center justify-between text-xs text-gray-600 gap-2">
          <span>
            Showing <strong>{filteredCandidates.length}</strong> of <strong>{candidates.length}</strong> candidates for department <strong>{deptCode}</strong>
          </span>
          <div className="flex items-center gap-4 text-[11px]">
            <span className="text-emerald-700 font-semibold">Cleared: {clearedCandidates.length}</span>
            <span className="text-rose-700 font-semibold">Not Cleared: {notClearedCandidates.length}</span>
            <span className="text-gray-500">Total Attended: {submittedCount}</span>
          </div>
        </div>
      </div>

      {/* 6. Department Audit Trail & Forwarding History */}
      {workflow?.history && Array.isArray(workflow.history) && workflow.history.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-xs">
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700 flex items-center gap-2 mb-3">
            <History size={14} className="text-indigo-600" />
            Department Forwarding Audit History &amp; Timestamp Log
          </h3>
          <div className="space-y-2 text-xs">
            {workflow.history.map((h: any, i: number) => (
              <div key={i} className="flex items-start justify-between p-2.5 rounded-lg bg-gray-50 border border-gray-100">
                <div className="space-y-0.5">
                  <span className="font-semibold text-gray-900">{h.action || h.stage}</span>
                  <p className="text-[11px] text-gray-500">{h.note || `Stage updated to ${h.stage}`}</p>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-mono text-[10px] text-gray-500">
                    {h.timestamp ? new Date(h.timestamp).toLocaleString('en-IN') : '—'}
                  </span>
                  <p className="text-[10px] text-indigo-700 font-medium">Actor: {h.actor || 'System'}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
