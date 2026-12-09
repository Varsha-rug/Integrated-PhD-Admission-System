import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Users,
  Search,
  Filter,
  CheckCircle,
  AlertCircle,
  Loader2,
  X,
  Mail,
  Send,
  Ticket,
  Download,
  RefreshCw,
  Clock,
  Sparkles,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { admissionApi, hallTicketApi } from '../../services/api';
import { DEPARTMENTS } from '../../data/departments';

export interface CandidateDisplayRow {
  sNo: number;
  candidateAppId: string;
  deptId?: string;
  candidateName: string;
  departmentName: string;
  departmentCode: string;
  email: string;
  phone: string;
  admissionEligibility: string;
  hallTicketNumber: string | null;
  emailStatus: 'SENT' | 'DELIVERED' | 'FAILED' | 'NOT_SENT';
  emailSentAt: string | null;
  examDate: string | null;
  session: string | null;
}

interface DepartmentCandidateEligibilityProps {
  title?: string;
  subtitle?: string;
  defaultDepartment?: string;
}

export const DepartmentCandidateEligibility: React.FC<DepartmentCandidateEligibilityProps> = ({
  title = 'Department-Wise Candidate Registry',
  subtitle = 'Master candidate directory, hall ticket generation, and email notification status.',
  defaultDepartment = 'ALL',
}) => {
  const [candidates, setCandidates] = useState<any[]>([]);
  const [ticketMap, setTicketMap] = useState<Map<string, any>>(new Map());
  const [selectedDept, setSelectedDept] = useState<string>(defaultDepartment);
  const [emailFilter, setEmailFilter] = useState<'ALL' | 'SENT' | 'NOT_SENT'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Action loading states
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isDispatchingAll, setIsDispatchingAll] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [sendingCandidateId, setSendingCandidateId] = useState<string | null>(null);
  const [downloadingTicketNo, setDownloadingTicketNo] = useState<string | null>(null);

  // Notification Banner
  const [notification, setNotification] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Test Email Modal
  const [showTestModal, setShowTestModal] = useState<boolean>(false);
  const [testEmailAddress, setTestEmailAddress] = useState<string>('ptuphdexamination@gmail.com');
  const [isSendingTest, setIsSendingTest] = useState<boolean>(false);

  // Real SMTP Dispatch Status State & Polling
  const [showDispatchStatusModal, setShowDispatchStatusModal] = useState<boolean>(false);
  const [dispatchJobData, setDispatchJobData] = useState<any>(null);
  const [isRetryingFailed, setIsRetryingFailed] = useState<boolean>(false);

  // Helper: Strictly filter out test/synthetic candidates
  const isTestCandidate = (c: any): boolean => {
    const id = String(c.app_id || c.candidateAppId || '').toUpperCase().trim();
    const name = String(c.name || c.candidateName || '').toUpperCase().trim();
    const mail = String(c.mail_id || c.email || '').toUpperCase().trim();
    return (
      c.isTestCandidate === true ||
      c.isTest === true ||
      id.startsWith('TEST') ||
      id.startsWith('DEMO') ||
      id.startsWith('PHDTEST') ||
      id.includes('_TEST') ||
      id.includes('SAMPLE') ||
      name.includes('TEST') ||
      name.includes('DEMO') ||
      mail.includes('EXAMPLE.COM') ||
      mail.includes('TEST@')
    );
  };

  const loadData = useCallback(async (syncFirst: boolean = false) => {
    if (syncFirst) setIsSyncing(true);
    else if (candidates.length === 0) setIsLoading(true);
    setErrorMessage(null);

    try {
      if (syncFirst) {
        try {
          await hallTicketApi.syncEligibleCandidates();
        } catch {
          // Ignore sync network glitch if offline
        }
      }

      const [candRes, ticketRes] = await Promise.allSettled([
        admissionApi.getEligibleCandidates(),
        hallTicketApi.getAllTickets(),
      ]);

      let candList: any[] = [];
      if (candRes.status === 'fulfilled' && candRes.value?.success && Array.isArray(candRes.value.data)) {
        candList = candRes.value.data.filter((c: any) => !isTestCandidate(c));
      }

      // Strictly deduplicate candidates by composite key: appId + dept_code (supports multi-department applicants)
      const seenCandKeys = new Set<string>();
      const uniqueCandList: any[] = [];
      for (const c of candList) {
        const id = String(c.app_id || c.candidateAppId || c.appId || '').toUpperCase().trim();
        const dept = String(c.dept_code || c.deptCode || c.department_code || c.departmentCode || '').toUpperCase().trim();
        const compKey = dept ? `${id}_${dept}` : id;
        if (!id || seenCandKeys.has(compKey)) continue;
        seenCandKeys.add(compKey);
        uniqueCandList.push(c);
      }

      const tMap = new Map<string, any>();
      if (ticketRes.status === 'fulfilled' && ticketRes.value?.success && Array.isArray(ticketRes.value.data)) {
        const list = ticketRes.value.data;
        for (const item of list) {
          const id = String(item.appId || item.candidateAppId || '').toUpperCase().trim();
          const dept = String(item.departmentCode || item.deptCode || '').toUpperCase().trim();
          if (!id || isTestCandidate(item)) continue;
          if (dept) {
            tMap.set(`${id}_${dept}`, item);
          }
          if (!tMap.has(id)) {
            tMap.set(id, item);
          }
        }
      }

      setCandidates(uniqueCandList);
      setTicketMap(tMap);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to load eligible candidate records.');
    } finally {
      setIsLoading(false);
      setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Compute merged candidate list with hall ticket and email status (guaranteeing 0 duplicates per department application)
  const candidateRows: CandidateDisplayRow[] = useMemo(() => {
    const seenRowKeys = new Set<string>();
    const rows: CandidateDisplayRow[] = [];

    for (const c of candidates) {
      const appId = String(c.app_id || c.candidateAppId || c.appId || '').trim();
      const rawDept = String(c.dept_code || c.deptCode || c.department_code || c.departmentCode || '').toUpperCase().trim();
      const compKey = rawDept ? `${appId.toUpperCase()}_${rawDept}` : appId.toUpperCase();
      if (!appId || seenRowKeys.has(compKey)) continue;
      seenRowKeys.add(compKey);

      const ticket = (rawDept && ticketMap.get(`${appId.toUpperCase()}_${rawDept}`)) || ticketMap.get(appId.toUpperCase());

      const deptCode = c.dept_code || ticket?.departmentCode || 'GEN';
      const deptName = c.dept || ticket?.departmentName || deptCode;
      const candidateName = c.name || ticket?.candidateName || `Candidate ${appId}`;
      const email = c.mail_id || ticket?.email || '—';
      const phone = c.phone_no || ticket?.phone || '—';

      const hallTicketNumber = ticket?.hallTicketNumber || null;
      let emailStatus: 'SENT' | 'DELIVERED' | 'FAILED' | 'NOT_SENT' = 'NOT_SENT';
      if (ticket?.emailStatus === 'DELIVERED' || ticket?.emailStatus === 'SENT' || ticket?.emailSentAt) {
        emailStatus = ticket.emailStatus === 'DELIVERED' ? 'DELIVERED' : 'SENT';
      } else if (ticket?.emailStatus === 'FAILED') {
        emailStatus = 'FAILED';
      }

      rows.push({
        sNo: rows.length + 1,
        candidateAppId: appId,
        deptId: c.dept_id,
        candidateName,
        departmentName: deptName,
        departmentCode: deptCode,
        email,
        phone,
        admissionEligibility: c.eligibility || 'ELIGIBLE',
        hallTicketNumber,
        emailStatus,
        emailSentAt: ticket?.emailSentAt || null,
        examDate: ticket?.examDate || null,
        session: ticket?.session || null,
      });
    }

    return rows;
  }, [candidates, ticketMap]);

  // Filter candidates by department, email status, and search query (token-based multi-field match)
  const filteredRows = useMemo(() => {
    const trimmedQuery = searchQuery.trim().toLowerCase();
    const queryTokens = trimmedQuery.split(/\s+/).filter(Boolean);

    return candidateRows.filter((row) => {
      // 1. Department filter
      if (selectedDept !== 'ALL') {
        const matchDeptCode = row.departmentCode.toUpperCase() === selectedDept.toUpperCase();
        const matchDeptName = row.departmentName.toLowerCase().includes(selectedDept.toLowerCase());
        if (!matchDeptCode && !matchDeptName) return false;
      }

      // 2. Email filter
      if (emailFilter === 'SENT') {
        if (row.emailStatus !== 'SENT' && row.emailStatus !== 'DELIVERED') return false;
      } else if (emailFilter === 'NOT_SENT') {
        if (row.emailStatus === 'SENT' || row.emailStatus === 'DELIVERED') return false;
      }

      // 3. Search query: all tokens must match at least one candidate field
      if (queryTokens.length > 0) {
        const id = (row.candidateAppId || '').toLowerCase();
        const name = (row.candidateName || '').toLowerCase();
        const email = (row.email || '').toLowerCase();
        const phone = (row.phone || '').toLowerCase();
        const deptCode = (row.departmentCode || '').toLowerCase();
        const deptName = (row.departmentName || '').toLowerCase();
        const ticket = (row.hallTicketNumber || '').toLowerCase();
        const eligibility = (row.admissionEligibility || '').toLowerCase();
        const emailStatus = (row.emailStatus || '').toLowerCase();

        const matchesAll = queryTokens.every((token) =>
          id.includes(token) ||
          name.includes(token) ||
          email.includes(token) ||
          phone.includes(token) ||
          deptCode.includes(token) ||
          deptName.includes(token) ||
          ticket.includes(token) ||
          eligibility.includes(token) ||
          emailStatus.includes(token)
        );

        if (!matchesAll) return false;
      }

      return true;
    });
  }, [candidateRows, selectedDept, emailFilter, searchQuery]);

  // Stats calculation
  const totalCount = candidateRows.length;
  const ticketsGeneratedCount = candidateRows.filter((r) => r.hallTicketNumber).length;
  const emailsSentCount = candidateRows.filter(
    (r) => r.emailStatus === 'SENT' || r.emailStatus === 'DELIVERED'
  ).length;
  const pendingEmailsCount = totalCount - emailsSentCount;
  const uniqueDeptsCount = useMemo(() => {
    const s = new Set<string>();
    candidateRows.forEach((r) => s.add(r.departmentCode));
    return s.size;
  }, [candidateRows]);

  // Handler: Generate Hall Tickets
  const handleGenerateTickets = async () => {
    setIsGenerating(true);
    setNotification(null);
    try {
      // Sync candidate registry first so any newly added candidates are captured
      try {
        await hallTicketApi.syncEligibleCandidates();
      } catch (syncErr) {
        console.warn('Pre-generation candidate sync note:', syncErr);
      }
      const res: any = await hallTicketApi.generateTickets(false);
      setNotification({
        type: 'success',
        text: res?.message || 'Hall tickets successfully generated for all eligible candidates.',
      });
      await loadData();
    } catch (err: any) {
      setNotification({
        type: 'error',
        text: err?.message || 'Failed to generate hall tickets.',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  // Handler: Dispatch All Hall Ticket Emails
  const handleDispatchAllEmails = async () => {
    if (
      !window.confirm(
        `Are you sure you want to dispatch examination hall ticket emails to all ${totalCount} candidate(s) via real Gmail SMTP (ptuphdexamination@gmail.com)?`
      )
    ) {
      return;
    }
    setIsDispatchingAll(true);
    setShowDispatchStatusModal(true);
    setNotification(null);

    // Initial check for latest job
    let pollInterval: any = null;
    const pollStatus = async () => {
      try {
        const statusRes: any = await hallTicketApi.getLatestDispatchStatus();
        if (statusRes && statusRes.success && statusRes.data) {
          setDispatchJobData(statusRes.data);
          if (statusRes.data.status !== 'PROCESSING') {
            if (pollInterval) clearInterval(pollInterval);
          }
        }
      } catch (err) {
        // non-blocking
      }
    };

    pollInterval = setInterval(pollStatus, 1500);

    try {
      // Ensure all candidates have generated tickets before dispatch
      try {
        await hallTicketApi.syncEligibleCandidates();
      } catch (syncErr) {
        console.warn('Pre-dispatch candidate sync note:', syncErr);
      }
      const res: any = await hallTicketApi.dispatchNotifications('EMAIL', undefined, false, undefined, true);
      await pollStatus();
      const count = res?.sentCount ?? res?.email?.sent ?? res?.data?.sentCount ?? totalCount;
      setNotification({
        type: 'success',
        text: `Hall ticket emails successfully dispatched in real time via Gmail SMTP (${count} accepted).`,
      });
      await loadData();
    } catch (err: any) {
      setNotification({
        type: 'error',
        text: err?.message || 'Failed to dispatch emails to candidates.',
      });
    } finally {
      if (pollInterval) clearInterval(pollInterval);
      await pollStatus();
      setIsDispatchingAll(false);
    }
  };

  // Handler: Retry Failed Candidate Emails
  const handleRetryFailedEmails = async () => {
    setIsRetryingFailed(true);
    try {
      const res: any = await hallTicketApi.retryNotifications('EMAIL');
      setNotification({
        type: 'success',
        text: `Retry completed: ${res?.email?.sent ?? res?.sentCount ?? 0} email(s) successfully re-sent.`,
      });
      const statusRes: any = await hallTicketApi.getLatestDispatchStatus();
      if (statusRes?.success && statusRes?.data) {
        setDispatchJobData(statusRes.data);
      }
      await loadData();
    } catch (err: any) {
      setNotification({
        type: 'error',
        text: err?.message || 'Failed to retry failed emails.',
      });
    } finally {
      setIsRetryingFailed(false);
    }
  };

  // Handler: Resend / Send Email to Single Candidate
  const handleSendSingleEmail = async (appId: string, email: string) => {
    setSendingCandidateId(appId);
    setNotification(null);
    try {
      await hallTicketApi.resendNotification(
        appId,
        'Manual administrative dispatch',
        'EMAIL'
      );
      setNotification({
        type: 'success',
        text: `Hall ticket notification email successfully dispatched to ${appId} (${email}).`,
      });
      await loadData();
    } catch (err: any) {
      setNotification({
        type: 'error',
        text: err?.message || `Failed to dispatch email to candidate ${appId}.`,
      });
    } finally {
      setSendingCandidateId(null);
    }
  };

  // Handler: Download Hall Ticket PDF
  const handleDownloadPdf = async (ticketNo: string, appId: string) => {
    setDownloadingTicketNo(ticketNo);
    try {
      const blob = await hallTicketApi.downloadPdf(ticketNo);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `HallTicket_${appId}_${ticketNo}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      setNotification({
        type: 'error',
        text: err?.message || 'Failed to download hall ticket PDF.',
      });
    } finally {
      setDownloadingTicketNo(null);
    }
  };

  // Handler: Send Test Email
  const handleSendTestEmail = async () => {
    if (!testEmailAddress || !testEmailAddress.includes('@')) {
      alert('Please enter a valid email address.');
      return;
    }
    setIsSendingTest(true);
    try {
      const res: any = await hallTicketApi.sendTestEmail(testEmailAddress);
      setNotification({
        type: 'success',
        text: `Test email successfully dispatched to ${testEmailAddress} (Message ID: ${res?.messageId || 'OK'}).`,
      });
      setShowTestModal(false);
    } catch (err: any) {
      setNotification({
        type: 'error',
        text: err?.message || 'Failed to send test email.',
      });
    } finally {
      setIsSendingTest(false);
    }
  };

  return (
    <div className="card bg-white border border-gray-200 shadow-xs overflow-hidden">
      {/* Alert / Notification Banner */}
      {notification && (
        <div
          className={`px-5 py-3 border-b flex items-center justify-between text-xs font-medium ${
            notification.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : notification.type === 'error'
              ? 'bg-rose-50 text-rose-800 border-rose-200'
              : 'bg-blue-50 text-blue-800 border-blue-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {notification.type === 'success' ? (
              <CheckCircle size={15} className="text-emerald-600 shrink-0" />
            ) : notification.type === 'error' ? (
              <AlertCircle size={15} className="text-rose-600 shrink-0" />
            ) : (
              <Sparkles size={15} className="text-blue-600 shrink-0" />
            )}
            <span>{notification.text}</span>
          </div>
          <button
            onClick={() => setNotification(null)}
            className="text-gray-400 hover:text-gray-600 ml-4"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Header with Title and Primary Actions */}
      <div className="px-5 py-4 border-b border-gray-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-navy-50 flex items-center justify-center text-navy-800 shrink-0">
            <Users size={20} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-navy-950 uppercase tracking-wide">
              {title}
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>
          </div>
        </div>

        {/* Global Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => loadData(true)}
            disabled={isSyncing || isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200 transition-colors cursor-pointer disabled:opacity-50"
            title="Refresh candidate records and synchronize latest applicants"
          >
            <RefreshCw size={13} className={isSyncing ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>

          <button
            onClick={handleGenerateTickets}
            disabled={isGenerating || isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-navy-800 text-white hover:bg-navy-900 transition-colors shadow-xs cursor-pointer disabled:opacity-50"
          >
            {isGenerating ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <Ticket size={13} />
            )}
            <span>Generate Hall Tickets</span>
          </button>

          <button
            onClick={handleDispatchAllEmails}
            disabled={isDispatchingAll || isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-emerald-700 text-white hover:bg-emerald-800 transition-colors shadow-xs cursor-pointer disabled:opacity-50"
            title="Dispatch examination hall tickets and login credentials via real SMTP"
          >
            {isDispatchingAll ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <Mail size={13} />
            )}
            <span>Dispatch Mails</span>
          </button>

          <button
            onClick={() => setShowTestModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-white text-navy-800 hover:bg-gray-50 border border-gray-300 transition-colors cursor-pointer"
          >
            <Send size={13} />
            <span>Send Test Email</span>
          </button>
        </div>
      </div>

      {/* KPI Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-slate-50/70 border-b border-gray-100">
        <div className="p-3 bg-white rounded border border-gray-200">
          <p className="text-[10px] uppercase font-bold text-gray-500">Registered Candidates</p>
          <p className="text-xl font-bold font-mono text-navy-950 mt-0.5">{totalCount}</p>
          <p className="text-[10px] text-gray-400">Verified eligible applicants</p>
        </div>
        <div className="p-3 bg-white rounded border border-gray-200">
          <p className="text-[10px] uppercase font-bold text-gray-500">Academic Disciplines</p>
          <p className="text-xl font-bold font-mono text-blue-900 mt-0.5">{uniqueDeptsCount}</p>
          <p className="text-[10px] text-gray-400">Departments represented</p>
        </div>
        <div className="p-3 bg-white rounded border border-gray-200">
          <p className="text-[10px] uppercase font-bold text-gray-500">Hall Tickets Generated</p>
          <p className="text-xl font-bold font-mono text-indigo-900 mt-0.5">
            {ticketsGeneratedCount} / {totalCount}
          </p>
          <p className="text-[10px] text-indigo-600">
            {ticketsGeneratedCount === totalCount ? 'All generated' : `${totalCount - ticketsGeneratedCount} pending`}
          </p>
        </div>
        <div className="p-3 bg-white rounded border border-gray-200">
          <p className="text-[10px] uppercase font-bold text-gray-500">Emails Dispatched</p>
          <p className="text-xl font-bold font-mono text-emerald-800 mt-0.5">
            {emailsSentCount} / {totalCount}
          </p>
          <p className="text-[10px] text-emerald-600">
            {pendingEmailsCount === 0 ? 'All delivered' : `${pendingEmailsCount} awaiting dispatch`}
          </p>
        </div>
      </div>

      {/* Filter and Search Controls */}
      <div className="p-4 bg-gray-50/50 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {/* Department Filter */}
          <div className="flex items-center gap-1.5 bg-white border border-gray-200 rounded px-2.5 py-1.5">
            <Filter size={14} className="text-gray-400" />
            <label htmlFor="dept-candidate-select" className="text-xs text-gray-500 font-medium">
              Department:
            </label>
            <select
              id="dept-candidate-select"
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="bg-transparent text-xs font-semibold text-navy-900 border-none focus:outline-hidden cursor-pointer"
            >
              <option value="ALL">All Departments ({candidateRows.length})</option>
              {DEPARTMENTS.map((d) => {
                const count = candidateRows.filter(
                  (r) => r.departmentCode.toUpperCase() === d.shortName.toUpperCase()
                ).length;
                return (
                  <option key={d.id} value={d.shortName}>
                    {d.name} ({d.shortName}) — {count}
                  </option>
                );
              })}
            </select>
          </div>

          {/* Email Status Filter */}
          <div className="flex items-center gap-1.5 bg-white border border-gray-200 rounded px-2.5 py-1.5">
            <Mail size={14} className="text-gray-400" />
            <label htmlFor="email-filter-select" className="text-xs text-gray-500 font-medium">
              Email Status:
            </label>
            <select
              id="email-filter-select"
              value={emailFilter}
              onChange={(e) => setEmailFilter(e.target.value as any)}
              className="bg-transparent text-xs font-semibold text-navy-900 border-none focus:outline-hidden cursor-pointer"
            >
              <option value="ALL">All Candidates</option>
              <option value="SENT">Emails Sent ({emailsSentCount})</option>
              <option value="NOT_SENT">Pending Email ({pendingEmailsCount})</option>
            </select>
          </div>

          {/* Search Box */}
          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-2.5 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search candidate ID, name, dept, email, phone..."
              className="pl-8 pr-7 py-1.5 text-xs bg-white border border-gray-200 rounded focus:outline-hidden focus:border-navy-600 w-56 sm:w-72"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-2 text-gray-400 hover:text-gray-600"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        <div className="text-xs font-mono font-semibold text-slate-600 bg-white px-3 py-1.5 rounded border border-gray-200">
          Showing {filteredRows.length} of {candidateRows.length} candidates
        </div>
      </div>

      {/* Candidates Table */}
      {isLoading ? (
        <div className="p-12 text-center text-gray-500 flex flex-col items-center justify-center gap-2">
          <Loader2 size={24} className="animate-spin text-navy-700" />
          <p className="text-xs font-medium">Loading candidate directory and email dispatch status...</p>
        </div>
      ) : errorMessage ? (
        <div className="p-8 text-center text-red-600 bg-red-50/50 space-y-2">
          <AlertCircle size={24} className="mx-auto text-red-500" />
          <p className="text-xs font-bold">Failed to load candidate records</p>
          <p className="text-xs text-gray-600">{errorMessage}</p>
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="p-10 text-center text-gray-500 space-y-1">
          <p className="text-sm font-semibold text-gray-700">No Candidates Found</p>
          <p className="text-xs text-gray-400">
            {searchQuery
              ? `No candidate records match "${searchQuery}".`
              : `No eligible candidates found for current filters.`}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="table-header">
                <th className="px-3 py-3 text-left w-12">S.No</th>
                <th className="px-3 py-3 text-left">Application ID</th>
                <th className="px-3 py-3 text-left">Candidate Name</th>
                <th className="px-3 py-3 text-left">Department</th>
                <th className="px-3 py-3 text-left">Email Address</th>
                <th className="px-3 py-3 text-center">Eligibility</th>
                <th className="px-3 py-3 text-center">Hall Ticket No.</th>
                <th className="px-3 py-3 text-center">Email Status</th>
                <th className="px-3 py-3 text-center w-36">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredRows.map((row, idx) => {
                const isEmailSent = row.emailStatus === 'SENT' || row.emailStatus === 'DELIVERED';
                const isRowSending = sendingCandidateId === row.candidateAppId;
                const isRowDownloading = downloadingTicketNo === row.hallTicketNumber;

                return (
                  <tr key={`${row.candidateAppId}_${row.departmentCode}` || idx} className="table-row-hover">
                    <td className="px-3 py-3 text-gray-400 font-mono text-[11px]">{idx + 1}</td>
                    <td className="px-3 py-3 font-mono font-bold text-navy-950">
                      {row.candidateAppId}
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-semibold text-gray-900">{row.candidateName}</div>
                      {row.phone && row.phone !== '—' && (
                        <div className="text-[10px] text-gray-400 font-mono">{row.phone}</div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-gray-700">
                      <span className="font-medium">{row.departmentName}</span>{' '}
                      <span className="px-1.5 py-0.5 font-mono text-[10px] font-bold bg-navy-50 text-navy-800 rounded border border-navy-100">
                        {row.departmentCode}
                      </span>
                    </td>
                    <td className="px-3 py-3 font-mono text-gray-600">
                      {row.email}
                    </td>
                    <td className="px-3 py-3 text-center">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                        <CheckCircle size={10} className="text-emerald-600" />
                        {row.admissionEligibility}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-center font-mono">
                      {row.hallTicketNumber ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-900 border border-blue-200">
                          <Ticket size={10} className="text-blue-700" />
                          {row.hallTicketNumber}
                        </span>
                      ) : (
                        <span className="text-gray-400 italic text-[11px]">Pending</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-center">
                      {isEmailSent ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                          <CheckCircle size={10} className="text-emerald-700" />
                          Sent
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                          <Clock size={10} className="text-amber-600" />
                          Not Sent
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        {/* Send / Resend Email Button */}
                        <button
                          onClick={() => handleSendSingleEmail(row.candidateAppId, row.email)}
                          disabled={isRowSending}
                          title={isEmailSent ? 'Resend hall ticket email' : 'Send hall ticket email'}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                            isEmailSent
                              ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                              : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs'
                          }`}
                        >
                          {isRowSending ? (
                            <Loader2 size={11} className="animate-spin" />
                          ) : (
                            <Mail size={11} />
                          )}
                          <span>{isEmailSent ? 'Resend' : 'Send'}</span>
                        </button>

                        {/* Download PDF button if ticket exists */}
                        {row.hallTicketNumber && (
                          <button
                            onClick={() =>
                              handleDownloadPdf(row.hallTicketNumber!, row.candidateAppId)
                            }
                            disabled={isRowDownloading}
                            title="Download Hall Ticket PDF"
                            className="p-1 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {isRowDownloading ? (
                              <Loader2 size={12} className="animate-spin" />
                            ) : (
                              <Download size={12} />
                            )}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="px-5 py-3 bg-gray-50 border-t border-gray-100 flex flex-wrap items-center justify-between text-xs text-gray-500 gap-2">
            <span>
              Showing {filteredRows.length} of {candidateRows.length} eligible candidates
              {selectedDept !== 'ALL' && ` in department ${selectedDept}`}.
            </span>
            <span className="font-mono text-[11px] text-gray-400">
              Puducherry Technological University &bull; Ph.D. Entrance Examination
            </span>
          </div>
        </div>
      )}

      {/* Modal: Send Test Email */}
      {showTestModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-gray-200 max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <Send size={16} className="text-navy-700" />
                <h4 className="text-sm font-bold text-navy-950">Send Test Hall Ticket Email</h4>
              </div>
              <button
                onClick={() => setShowTestModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X size={16} />
              </button>
            </div>

            <p className="text-xs text-gray-600">
              Send a test hall ticket email via the university mail relay to verify SMTP credentials and email delivery formatting.
            </p>

            <div className="space-y-1">
              <label htmlFor="test-recipient-input" className="text-xs font-semibold text-gray-700">Recipient Email Address:</label>
              <input
                id="test-recipient-input"
                type="email"
                value={testEmailAddress}
                onChange={(e) => setTestEmailAddress(e.target.value)}
                placeholder="e.g. ptuphdexamination@gmail.com"
                className="w-full px-3 py-2 text-xs border border-gray-300 rounded focus:border-navy-600 focus:outline-hidden"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t">
              <button
                onClick={() => setShowTestModal(false)}
                className="px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-100 rounded cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSendTestEmail}
                disabled={isSendingTest}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-navy-800 text-white hover:bg-navy-900 transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSendingTest ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Send size={13} />
                )}
                <span>Send Test</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REAL SMTP DISPATCH PROGRESS & STATUS MODAL */}
      {showDispatchStatusModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full border border-gray-200 overflow-hidden space-y-0 animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="bg-navy-950 text-white p-4 px-6 flex items-center justify-between border-b border-navy-800">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center shrink-0">
                  <Mail size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-bold tracking-wide">
                    Real SMTP Email Dispatch — Live Status
                  </h3>
                  <p className="text-[11px] text-slate-300 font-mono">
                    Sender: <strong>ptuphdexamination@gmail.com</strong> (Gmail SMTP Relay)
                  </p>
                </div>
              </div>
              <button
                onClick={() => !isDispatchingAll && setShowDispatchStatusModal(false)}
                disabled={isDispatchingAll}
                className="text-slate-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              {/* Status Header Badge & Progress */}
              <div>
                <div className="flex items-center justify-between mb-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-gray-700">Dispatch Status:</span>
                    {isDispatchingAll ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800 border border-blue-300">
                        <Loader2 size={12} className="animate-spin" />
                        In-Flight Sending...
                      </span>
                    ) : dispatchJobData?.status === 'COMPLETED' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                        <CheckCircle size={12} />
                        Completed Successfully
                      </span>
                    ) : dispatchJobData?.status === 'PARTIAL_SUCCESS' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
                        <AlertCircle size={12} />
                        Completed with Exceptions
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-800 border border-slate-300">
                        <Clock size={12} />
                        {dispatchJobData?.status || 'Ready'}
                      </span>
                    )}
                  </div>

                  <span className="text-gray-500 font-mono text-[11px]">
                    {dispatchJobData?.totalRecipients || totalCount} Recipient(s) Scope
                  </span>
                </div>

                {/* Progress Bar */}
                {(() => {
                  const total = dispatchJobData?.totalRecipients || totalCount || 1;
                  const accepted = dispatchJobData?.acceptedCount || 0;
                  const failed = dispatchJobData?.failedCount || 0;
                  const skipped = dispatchJobData?.skippedCount || 0;
                  const processed = accepted + failed + skipped;
                  const pct = Math.min(100, Math.round((processed / total) * 100));

                  return (
                    <div className="space-y-1">
                      <div className="w-full bg-gray-200 rounded-full h-2.5 overflow-hidden">
                        <div
                          className={`h-2.5 rounded-full transition-all duration-300 ${
                            isDispatchingAll ? 'bg-blue-600 animate-pulse' : failed > 0 ? 'bg-amber-600' : 'bg-emerald-600'
                          }`}
                          style={{ width: `${isDispatchingAll && pct === 0 ? 15 : pct}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[11px] text-gray-500 font-mono">
                        <span>{processed} of {total} processed</span>
                        <span>{pct}% complete</span>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Real-time 6 KPI Counters */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-center">
                  <p className="text-[10px] uppercase font-bold text-slate-500">Total</p>
                  <p className="text-base font-bold font-mono text-slate-900 mt-0.5">
                    {dispatchJobData?.totalRecipients || totalCount}
                  </p>
                </div>
                <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-lg text-center">
                  <p className="text-[10px] uppercase font-bold text-blue-600">Queued</p>
                  <p className="text-base font-bold font-mono text-blue-900 mt-0.5">
                    {dispatchJobData?.queuedCount ?? 0}
                  </p>
                </div>
                <div className="p-2.5 bg-indigo-50 border border-indigo-200 rounded-lg text-center">
                  <p className="text-[10px] uppercase font-bold text-indigo-600">Sending</p>
                  <p className="text-base font-bold font-mono text-indigo-900 mt-0.5">
                    {dispatchJobData?.sendingCount ?? (isDispatchingAll ? 1 : 0)}
                  </p>
                </div>
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-center">
                  <p className="text-[10px] uppercase font-bold text-emerald-700">Accepted</p>
                  <p className="text-base font-bold font-mono text-emerald-800 mt-0.5">
                    {dispatchJobData?.acceptedCount ?? 0}
                  </p>
                </div>
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-center">
                  <p className="text-[10px] uppercase font-bold text-rose-600">Failed</p>
                  <p className="text-base font-bold font-mono text-rose-800 mt-0.5">
                    {dispatchJobData?.failedCount ?? 0}
                  </p>
                </div>
                <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-center">
                  <p className="text-[10px] uppercase font-bold text-amber-700">Skipped</p>
                  <p className="text-base font-bold font-mono text-amber-800 mt-0.5">
                    {dispatchJobData?.skippedCount ?? 0}
                  </p>
                </div>
              </div>

              {/* Recipient Breakdown List */}
              {Array.isArray(dispatchJobData?.recipients) && dispatchJobData.recipients.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-bold text-gray-800">
                    Recipient Activity Log ({dispatchJobData.recipients.length}):
                  </h4>
                  <div className="border border-gray-200 rounded-lg max-h-48 overflow-y-auto divide-y divide-gray-100 text-xs">
                    {dispatchJobData.recipients.map((rec: any, i: number) => (
                      <div key={rec.appId || i} className="p-2.5 flex items-center justify-between hover:bg-gray-50">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-navy-950 text-xs">{rec.appId}</span>
                          <span className="text-gray-600 text-[11px] font-mono">{rec.recipient}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {rec.status === 'SMTP_ACCEPTED' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                              <CheckCircle size={10} />
                              SMTP Accepted
                            </span>
                          ) : rec.status === 'FAILED' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300" title={rec.error}>
                              <AlertCircle size={10} />
                              Failed
                            </span>
                          ) : rec.status === 'SKIPPED' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300" title={rec.reason}>
                              Skipped
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-300">
                              Sending...
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Informational Footer Strip */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-600 space-y-1">
                <p className="flex items-center gap-1.5 font-semibold text-slate-800">
                  <ShieldCheck size={13} className="text-emerald-600" />
                  SMTP Delivery Protocol:
                </p>
                <p>
                  • Real SMTP <code>250 OK</code> handshake confirmation recorded per recipient.<br />
                  • Each candidate receives individual personalized email with attached Hall Ticket PDF.<br />
                  • Passwords encrypted; session access link authenticated cryptographically.
                </p>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="p-4 px-6 bg-gray-50 border-t border-gray-200 flex items-center justify-between">
              <div>
                {(dispatchJobData?.failedCount > 0 || dispatchJobData?.status === 'PARTIAL_SUCCESS') && (
                  <button
                    onClick={handleRetryFailedEmails}
                    disabled={isRetryingFailed || isDispatchingAll}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded bg-rose-700 text-white hover:bg-rose-800 disabled:opacity-50 cursor-pointer shadow-xs"
                  >
                    {isRetryingFailed ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : (
                      <RotateCcw size={12} />
                    )}
                    <span>Retry Failed ({dispatchJobData?.failedCount ?? 0})</span>
                  </button>
                )}
              </div>

              <button
                onClick={() => setShowDispatchStatusModal(false)}
                disabled={isDispatchingAll}
                className="px-4 py-2 text-xs font-semibold rounded bg-navy-900 text-white hover:bg-navy-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {isDispatchingAll ? 'Dispatching...' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DepartmentCandidateEligibility;
