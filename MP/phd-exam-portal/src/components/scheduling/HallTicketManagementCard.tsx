import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { hallTicketApi, getAuthToken, isAuthTokenExpired } from '../../services/api';
import {
  Ticket,
  Mail,
  Send,
  RefreshCw,
  Download,
  ExternalLink,
  ShieldAlert,
  Search,
  CheckCircle2,
  AlertCircle,
  Clock,
  Ban,
  AlertTriangle,
  X,
  User,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';

interface SummaryData {
  totalAccounts: number;
  totalTickets: number;
  validTickets: number;
  revokedTickets: number;
  email: {
    notSent?: number;
    sent: number;
    delivered?: number;
    failed: number;
    skipped: number;
  };
  whatsapp: {
    sent: number;
    delivered?: number;
    failed: number;
    skipped: number;
  };
  pendingDeliveryCount: number;
}

interface HallTicketItem {
  hallTicketNumber: string;
  verificationToken: string;
  verificationUrl?: string;
  appId: string;
  candidateName: string;
  email: string;
  phone?: string;
  departmentCode: string;
  departmentName: string;
  examNo: string;
  totalExamsAssigned: number;
  examDate: string;
  session: string;
  startTime: string;
  endTime: string;
  status: string;
  revocationReason?: string;
  emailStatus?: 'NOT_SENT' | 'SENT' | 'DELIVERED' | 'FAILED';
  emailSentAt?: string;
  emailError?: string;
}

interface DeliveryReport {
  success: boolean;
  channel: 'EMAIL' | 'WHATSAPP';
  timetableRevision: number;
  totalEligible: number;
  sentCount: number;
  failedCount: number;
  pendingCount: number;
  skippedCount: number;
  providerConfigured: boolean;
  isMock: boolean;
  errorCode: string | null;
  errorReason: string | null;
  report?: {
    totalEligible: number;
    successfullySent: number;
    failed: number;
    pending: number;
  };
  details?: Array<{
    appId: string;
    name: string;
    recipient: string;
    channel: string;
    status: 'SENT' | 'FAILED' | 'SKIPPED';
    message?: string;
    error?: string;
  }>;
}

interface Props {
  isTimetablePublished: boolean;
  timetableRevision?: number;
}

export const HallTicketManagementCard: React.FC<Props> = ({
  isTimetablePublished,
  timetableRevision = 1,
}) => {
  const navigate = useNavigate();
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [tickets, setTickets] = useState<HallTicketItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [downloadingTicket, setDownloadingTicket] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Manual Bulk Notification Modal States (Email Only Workflow)
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState<boolean>(false);
  const [isDispatching, setIsDispatching] = useState<boolean>(false);
  const [deliveryReport, setDeliveryReport] = useState<DeliveryReport | null>(null);
  const [isReportModalOpen, setIsReportModalOpen] = useState<boolean>(false);

  // Authorized Test Recipient Modal State
  const [isTestModalOpen, setIsTestModalOpen] = useState<boolean>(false);
  const [testEmailAddress, setTestEmailAddress] = useState<string>('ptuphdexamination@gmail.com');
  const [isSendingTest, setIsSendingTest] = useState<boolean>(false);
  const [testResult, setTestResult] = useState<any>(null);

  // Resend All Candidate Emails Modal State
  const [isResendAllModalOpen, setIsResendAllModalOpen] = useState<boolean>(false);
  const [isResendingAll, setIsResendingAll] = useState<boolean>(false);

  // Single Candidate Resend State
  const [resendingAppId, setResendingAppId] = useState<string | null>(null);

  const fetchSummaryAndTickets = async (performSync: boolean = false) => {
    setLoading(true);
    try {
      if (performSync) {
        try {
          const syncRes: any = await hallTicketApi.syncEligibleCandidates(timetableRevision);
          if (syncRes && syncRes.success) {
            const createdAcc = syncRes.accountsCreated || 0;
            const createdTickets = syncRes.hallTicketsCreated || 0;
            const skipped = syncRes.skippedCandidates || [];
            if (createdAcc > 0 || createdTickets > 0) {
              setMessage({
                type: 'success',
                text: `Synchronized ${createdAcc} new candidate account(s) and ${createdTickets} new hall ticket(s). Total eligible candidates: ${syncRes.totalEligibleCandidates || 55}.`,
              });
            } else if (skipped.length > 0) {
              setMessage({
                type: 'error',
                text: `Sync complete. ${skipped.length} candidate(s) could not be mapped to active schedule entries: ${skipped.map((s: any) => s.appId).join(', ')}.`,
              });
            } else {
              setMessage({
                type: 'success',
                text: `Hall tickets are fully up to date. All ${syncRes.totalEligibleCandidates || (summary?.totalAccounts ?? 55)} eligible candidates synchronized.`,
              });
            }
          } else if (syncRes && !syncRes.success) {
            setMessage({
              type: 'error',
              text: syncRes.message || 'Synchronization failed.',
            });
          }
        } catch (syncErr: any) {
          console.error('[HallTicketManagementCard] Candidate sync failed:', syncErr);
          setMessage({
            type: 'error',
            text: `Failed to synchronize candidates: ${syncErr?.message || 'Network error'}`,
          });
        }
      }

      const [sumRes, tickRes] = await Promise.all([
        hallTicketApi.getSummary(),
        hallTicketApi.getAllTickets(),
      ]);

      if (sumRes && sumRes.success) {
        setSummary(sumRes as unknown as SummaryData);
      }

      if (tickRes && tickRes.success && Array.isArray(tickRes.data)) {
        setTickets(tickRes.data);
      }
    } catch (err: any) {
      console.error('[HallTicketManagementCard] Fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSummaryAndTickets();
  }, [isTimetablePublished, timetableRevision]);

  // Open confirmation modal for email dispatch
  const handleOpenConfirmModal = () => {
    if (!isTimetablePublished) {
      alert('The timetable must be validated and officially published before sending hall tickets.');
      return;
    }

    const token = getAuthToken();
    if (!token || isAuthTokenExpired(token)) {
      alert('Your administrator session has expired or is invalid. Please sign in again.');
      navigate('/login');
      return;
    }

    setIsConfirmModalOpen(true);
  };

  // Perform manual email notification dispatch
  const handleConfirmDispatch = async (retryOnly: boolean = false) => {
    const token = getAuthToken();
    if (!token || isAuthTokenExpired(token)) {
      setIsConfirmModalOpen(false);
      alert('Your administrator session has expired. Please sign in again.');
      navigate('/login');
      return;
    }

    setIsDispatching(true);
    setMessage(null);

    try {
      const portalUrl = typeof window !== 'undefined' ? window.location.origin : undefined;
      const res: any = await hallTicketApi.dispatchNotifications(
        'EMAIL',
        timetableRevision,
        retryOnly,
        portalUrl
      );

      // Check for authentication error from backend
      if (res?.code === 'AUTHENTICATION_REQUIRED' || (res?.error && res.error.toLowerCase().includes('authentication token'))) {
        setIsConfirmModalOpen(false);
        setIsDispatching(false);
        alert('Authentication Error: A valid administrator authentication token is required. Please sign in again.');
        navigate('/login');
        return;
      }

      // Extract safe numerical values with rigorous multi-tier fallbacks
      const fallbackTotal = Number(summary?.totalAccounts || (tickets.length > 0 ? new Set(tickets.map((t) => t.appId)).size : 52));
      const rawTotal = res?.totalEligible ?? res?.report?.totalEligible ?? fallbackTotal;
      const totalEligible = Number.isFinite(Number(rawTotal)) ? Number(rawTotal) : fallbackTotal;

      const rawSent = res?.sentCount ?? res?.report?.successfullySent ?? res?.email?.sent ?? 0;
      const sentCount = Number.isFinite(Number(rawSent)) ? Number(rawSent) : 0;

      const rawFailed = res?.failedCount ?? res?.report?.failed ?? res?.email?.failed ?? 0;
      const failedCount = Number.isFinite(Number(rawFailed)) ? Number(rawFailed) : 0;

      const rawSkipped = res?.skippedCount ?? res?.email?.skipped ?? 0;
      const skippedCount = Number.isFinite(Number(rawSkipped)) ? Number(rawSkipped) : 0;

      const rawPending = res?.pendingCount ?? res?.report?.pending ?? Math.max(0, totalEligible - sentCount - failedCount - skippedCount);
      const pendingCount = Number.isFinite(Number(rawPending)) ? Number(rawPending) : 0;

      const providerConfigured = res?.providerConfigured !== false && res?.errorCode !== 'SMTP_CONFIG_ERROR';
      const isMock = Boolean(res?.isMock);

      const normalizedReport: DeliveryReport = {
        success: Boolean(res?.success),
        channel: 'EMAIL',
        timetableRevision: Number(res?.timetableRevision || timetableRevision || 1),
        totalEligible,
        sentCount,
        failedCount,
        skippedCount,
        pendingCount,
        providerConfigured,
        isMock,
        errorCode: res?.errorCode || (!res?.success && (res?.error || res?.code) ? (res?.error || res?.code) : null),
        errorReason: res?.errorReason || res?.message || res?.error || null,
        details: Array.isArray(res?.details) ? res.details : [],
      };

      setDeliveryReport(normalizedReport);
      setIsConfirmModalOpen(false);
      setIsReportModalOpen(true);
      await fetchSummaryAndTickets();

      if (normalizedReport.sentCount > 0) {
        setMessage({
          type: 'success',
          text: `Successfully dispatched ${normalizedReport.sentCount} candidate notification(s).`,
        });
      } else if (normalizedReport.failedCount > 0) {
        setMessage({
          type: 'error',
          text: `Notification dispatch completed with ${normalizedReport.failedCount} exception(s). Check delivery report for details.`,
        });
      }
    } catch (err: any) {
      console.error('[HallTicketManagementCard] Notification dispatch failed:', err);
      const fallbackTotal = Number(summary?.totalAccounts || (tickets.length > 0 ? new Set(tickets.map((t) => t.appId)).size : 52));
      const normalizedReport: DeliveryReport = {
        success: false,
        channel: 'EMAIL',
        timetableRevision: Number(timetableRevision || 1),
        totalEligible: fallbackTotal,
        sentCount: 0,
        failedCount: fallbackTotal,
        skippedCount: 0,
        pendingCount: 0,
        providerConfigured: false,
        isMock: false,
        errorCode: 'NETWORK_ERROR',
        errorReason: err?.message || 'Network request failed. Please check backend connectivity.',
        details: [],
      };
      setDeliveryReport(normalizedReport);
      setIsConfirmModalOpen(false);
      setIsReportModalOpen(true);
    } finally {
      setIsDispatching(false);
    }
  };

  // Perform bulk resend to all eligible candidates
  const handleConfirmResendAll = async () => {
    const token = getAuthToken();
    if (!token || isAuthTokenExpired(token)) {
      setIsResendAllModalOpen(false);
      alert('Your administrator session has expired. Please sign in again.');
      navigate('/login');
      return;
    }

    setIsResendingAll(true);
    setMessage(null);

    try {
      const portalUrl = typeof window !== 'undefined' ? window.location.origin : undefined;
      const res: any = await hallTicketApi.resendAllNotifications(timetableRevision, portalUrl);

      if (res?.code === 'AUTHENTICATION_REQUIRED' || (res?.error && res.error.toLowerCase().includes('authentication token'))) {
        setIsResendAllModalOpen(false);
        setIsResendingAll(false);
        alert('Authentication Error: A valid administrator authentication token is required. Please sign in again.');
        navigate('/login');
        return;
      }

      const fallbackTotal = Number(summary?.totalAccounts || (tickets.length > 0 ? new Set(tickets.map((t) => t.appId)).size : 52));
      const rawTotal = res?.totalEligible ?? res?.report?.totalEligible ?? fallbackTotal;
      const totalEligible = Number.isFinite(Number(rawTotal)) ? Number(rawTotal) : fallbackTotal;

      const rawSent = res?.sentCount ?? res?.report?.successfullySent ?? 0;
      const sentCount = Number.isFinite(Number(rawSent)) ? Number(rawSent) : 0;

      const rawFailed = res?.failedCount ?? res?.report?.failed ?? 0;
      const failedCount = Number.isFinite(Number(rawFailed)) ? Number(rawFailed) : 0;

      const rawSkipped = res?.skippedCount ?? 0;
      const skippedCount = Number.isFinite(Number(rawSkipped)) ? Number(rawSkipped) : 0;

      const normalizedReport: DeliveryReport = {
        success: Boolean(res?.success),
        channel: 'EMAIL',
        timetableRevision: Number(res?.timetableRevision || timetableRevision || 1),
        totalEligible,
        sentCount,
        failedCount,
        skippedCount,
        pendingCount: 0,
        providerConfigured: res?.providerConfigured !== false && res?.errorCode !== 'SMTP_CONFIG_ERROR',
        isMock: Boolean(res?.isMock),
        errorCode: res?.errorCode || null,
        errorReason: res?.errorReason || res?.message || null,
        details: Array.isArray(res?.details) ? res.details : [],
      };

      setDeliveryReport(normalizedReport);
      setIsResendAllModalOpen(false);
      setIsReportModalOpen(true);
      await fetchSummaryAndTickets();

      if (sentCount > 0) {
        setMessage({
          type: 'success',
          text: `Successfully resent examination access emails to ${sentCount} candidate(s).`,
        });
      } else if (failedCount > 0) {
        setMessage({
          type: 'error',
          text: `Resend completed with ${failedCount} failure(s). Check delivery report for details.`,
        });
      }
    } catch (err: any) {
      console.error('[HallTicketManagementCard] Resend All failed:', err);
      setMessage({
        type: 'error',
        text: `Resend error: ${err.message || 'Network request failed.'}`,
      });
      setIsResendAllModalOpen(false);
    } finally {
      setIsResendingAll(false);
    }
  };

  const handleDownloadPdf = async (ticket: HallTicketItem) => {
    setDownloadingTicket(ticket.hallTicketNumber);
    try {
      const blob = await hallTicketApi.downloadPdf(ticket.hallTicketNumber);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `PTU_HallTicket_${ticket.departmentCode}_${ticket.appId}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      alert(`PDF download failed: ${err.message}`);
    } finally {
      setDownloadingTicket(null);
    }
  };

  const handleRevoke = async (hallTicketNumber: string) => {
    const reason = prompt('Enter formal reason for revoking this Hall Ticket:');
    if (!reason || reason.trim().length < 5) {
      alert('Revocation requires a formal reason (minimum 5 characters).');
      return;
    }

    try {
      const res = await hallTicketApi.revokeTicket(hallTicketNumber, reason);
      if (res.success) {
        await fetchSummaryAndTickets();
      } else {
        alert(res.message || 'Failed to revoke hall ticket.');
      }
    } catch (err: any) {
      alert(err.message || 'Error occurred while revoking ticket.');
    }
  };

  const handleSendTestEmail = async () => {
    if (!testEmailAddress || !testEmailAddress.includes('@')) {
      alert('Please enter a valid email address for the test.');
      return;
    }
    setIsSendingTest(true);
    setTestResult(null);
    try {
      const res: any = await hallTicketApi.sendTestEmail(testEmailAddress);
      setTestResult(res);
      if (res && res.success) {
        setMessage({
          type: 'success',
          text: `Test email successfully accepted by mail relay for ${testEmailAddress} (Message ID: ${res.messageId || 'OK'}).`,
        });
      } else {
        setMessage({
          type: 'error',
          text: `Test delivery failed: ${res?.message || res?.error || 'Provider rejected request.'}`,
        });
      }
    } catch (err: any) {
      setTestResult({
        success: false,
        message: err.message || 'Network request failed.',
      });
      setMessage({
        type: 'error',
        text: `Test delivery error: ${err.message}`,
      });
    } finally {
      setIsSendingTest(false);
    }
  };

  const handleResendCandidate = async (appId: string) => {
    const confirmResend = window.confirm(
      `Resend hall ticket notification email to candidate ${appId}? This will NOT regenerate their hall ticket or reset credentials.`
    );
    if (!confirmResend) return;

    setResendingAppId(appId);
    try {
      const res: any = await hallTicketApi.resendNotification(appId, 'Administrative update', 'EMAIL', timetableRevision);
      if (res && res.success) {
        setMessage({
          type: 'success',
          text: `Hall ticket notification successfully resent to ${res.recipient || appId}.`,
        });
        await fetchSummaryAndTickets();
      } else {
        setMessage({
          type: 'error',
          text: `Resend failed for candidate ${appId}: ${res?.message || res?.error || 'Unknown error'}`,
        });
      }
    } catch (err: any) {
      setMessage({
        type: 'error',
        text: `Resend error: ${err.message}`,
      });
    } finally {
      setResendingAppId(null);
    }
  };

  // Filter tickets
  const filteredTickets = tickets.filter((t) => {
    const matchesSearch =
      t.appId.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.candidateName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.hallTicketNumber.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesDept = deptFilter === 'ALL' || t.departmentCode === deptFilter;
    return matchesSearch && matchesDept;
  });

  const uniqueDepts = Array.from(new Set(tickets.map((t) => t.departmentCode))).sort();

  // Metrics calculations
  const totalEligibleCount = summary?.totalAccounts || (tickets.length > 0 ? new Set(tickets.map((t) => t.appId)).size : 52);
  const emailSent = summary?.email.sent ?? 0;
  const emailFailed = summary?.email.failed ?? 0;
  const emailSkipped = summary?.email.skipped ?? 0;
  const emailPending = Math.max(0, totalEligibleCount - emailSent - emailFailed);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-xl space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-900/50 border border-blue-700/50 rounded-lg text-blue-400">
              <Ticket size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Hall Tickets & Candidate Notifications</h2>
              <p className="text-xs text-slate-400">
                Candidate hall tickets, PDF generation, and official examination notifications
              </p>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => { setIsTestModalOpen(true); setTestResult(null); }}
            className="flex items-center gap-1.5 px-3 py-2 bg-emerald-900/60 hover:bg-emerald-800 disabled:opacity-50 text-emerald-200 text-xs font-semibold rounded-lg border border-emerald-700/50 transition-all cursor-pointer"
            title="Send sample hall ticket email to an authorized test recipient"
          >
            <Mail size={13} />
            <span>Test Delivery</span>
          </button>
          <button
            onClick={() => fetchSummaryAndTickets(true)}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 text-xs font-semibold rounded-lg border border-slate-700 transition-all cursor-pointer"
            title="Refresh candidate hall tickets and delivery status"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
          <button
            onClick={handleOpenConfirmModal}
            disabled={isDispatching || isResendingAll || !isTimetablePublished}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-md transition-all active:scale-[0.98] cursor-pointer"
            title={
              !isTimetablePublished
                ? 'Timetable must be published before sending notifications'
                : 'Send official hall tickets and secure access links to eligible candidates'
            }
          >
            <Send size={14} className={isDispatching ? 'animate-spin' : ''} />
            <span>Dispatch Mails</span>
          </button>
          <button
            onClick={() => setIsResendAllModalOpen(true)}
            disabled={isResendingAll || isDispatching || !isTimetablePublished}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-700 hover:bg-indigo-600 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-md transition-all active:scale-[0.98] cursor-pointer"
            title={
              !isTimetablePublished
                ? 'Timetable must be published before resending notifications'
                : 'Resend examination access emails with credentials and hall tickets to all eligible candidates'
            }
          >
            <RotateCcw size={14} className={isResendingAll ? 'animate-spin' : ''} />
            <span>Resend Emails to All Eligible Candidates</span>
          </button>
        </div>
      </div>

      {/* Alert Banner */}
      {message && (
        <div
          className={`p-3.5 rounded-lg text-xs flex items-center justify-between border ${
            message.type === 'success'
              ? 'bg-emerald-950/60 border-emerald-800 text-emerald-200'
              : 'bg-red-950/60 border-red-800 text-red-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {message.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{message.text}</span>
          </div>
          <button onClick={() => setMessage(null)} className="text-slate-400 hover:text-white">✕</button>
        </div>
      )}

      {/* Metrics Summary Grid */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5">
          <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block">Candidate Accounts</span>
          <span className="text-xl font-bold text-white mt-1 block">{summary?.totalAccounts ?? totalEligibleCount}</span>
          <span className="text-[10px] text-slate-500 mt-0.5 block">Eligible candidates</span>
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5">
          <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block">Hall Tickets</span>
          <span className="text-xl font-bold text-blue-400 mt-1 block">{summary?.totalTickets ?? tickets.length}</span>
          <span className="text-[10px] text-emerald-400 mt-0.5 block">
            {summary?.validTickets ?? tickets.filter((t) => t.status === 'VALID').length} valid {summary?.revokedTickets ? `(${summary.revokedTickets} revoked)` : ''}
          </span>
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5">
          <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block flex items-center gap-1">
            <Mail size={12} className="text-blue-400" /> Notifications Sent
          </span>
          <span className="text-xl font-bold text-emerald-400 mt-1 block">{emailSent}</span>
          <span className="text-[10px] text-slate-500 mt-0.5 block">
            {summary?.email?.delivered ? `${summary.email.delivered} confirmed delivered` : `${emailSent} accepted by relay`}
          </span>
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5">
          <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block flex items-center gap-1">
            <Clock size={12} className="text-amber-400" /> Pending / Not Sent
          </span>
          <span className="text-xl font-bold text-amber-300 mt-1 block">
            {summary?.email?.notSent ?? emailPending}
          </span>
          <span className="text-[10px] text-slate-500 mt-0.5 block">Awaiting notification</span>
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5">
          <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block flex items-center gap-1">
            <AlertCircle size={12} className={emailFailed > 0 ? "text-red-400" : "text-slate-400"} /> Delivery Failed
          </span>
          <span className={`text-xl font-bold mt-1 block ${emailFailed > 0 ? "text-red-400" : "text-slate-400"}`}>
            {emailFailed}
          </span>
          <span className="text-[10px] text-slate-500 mt-0.5 block">
            {emailFailed > 0 ? 'Retry available' : 'No failures'}
          </span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
        <div className="relative w-full sm:w-72">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search Application ID, Name, or Ticket..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <span className="text-xs text-slate-400">Department:</span>
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">All Departments ({tickets.length})</option>
            {uniqueDepts.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Hall Tickets Table */}
      <div className="border border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto max-h-[380px]">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950 text-slate-400 uppercase tracking-wider font-semibold sticky top-0 border-b border-slate-800">
              <tr>
                <th className="py-2.5 px-4">Hall Ticket No.</th>
                <th className="py-2.5 px-4">Candidate Name</th>
                <th className="py-2.5 px-4">App ID</th>
                <th className="py-2.5 px-4">Department</th>
                <th className="py-2.5 px-4">Exam Session</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Email Status</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-sans">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    <RefreshCw size={18} className="animate-spin mx-auto mb-2 text-blue-400" />
                    Loading hall tickets and delivery status...
                  </td>
                </tr>
              ) : filteredTickets.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    No hall tickets found. Ensure the timetable is published to view generated hall tickets.
                  </td>
                </tr>
              ) : (
                filteredTickets.map((t) => (
                  <tr key={t.hallTicketNumber} className="hover:bg-slate-800/40 transition-colors">
                    <td className="py-2.5 px-4 font-mono font-medium text-blue-300">
                      {t.hallTicketNumber}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-white">{t.candidateName}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-400">{t.appId}</td>
                    <td className="py-2.5 px-4">
                      <span className="font-semibold text-slate-200">{t.departmentCode}</span>
                      <span className="text-[11px] text-slate-400 block truncate max-w-[140px]">
                        {t.departmentName}
                      </span>
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="text-emerald-400 font-medium">{t.session}</span>
                      <span className="text-[11px] text-slate-400 block">{t.examDate}</span>
                    </td>
                    <td className="py-2.5 px-4">
                      {t.status === 'VALID' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          VALID
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-500/15 text-red-300 border border-red-500/30" title={t.revocationReason}>
                          <ShieldAlert size={10} /> REVOKED
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4">
                      {t.emailStatus === 'SENT' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-500/15 text-blue-300 border border-blue-500/30" title={`Relay accepted at ${t.emailSentAt || 'N/A'}`}>
                          <CheckCircle2 size={10} /> SENT
                        </span>
                      ) : t.emailStatus === 'DELIVERED' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          <CheckCircle2 size={10} /> DELIVERED
                        </span>
                      ) : t.emailStatus === 'FAILED' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-500/15 text-red-300 border border-red-500/30" title={t.emailError}>
                          <AlertCircle size={10} /> FAILED
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-slate-400 border border-slate-700/50">
                          <Clock size={10} /> NOT SENT
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* Resend Candidate Notification */}
                        <button
                          onClick={() => handleResendCandidate(t.appId)}
                          disabled={resendingAppId === t.appId}
                          className="p-1.5 hover:bg-slate-800 text-amber-400 hover:text-amber-300 rounded border border-slate-700/60 transition-colors"
                          title="Resend email notification (Does not regenerate ticket)"
                        >
                          <Send size={13} className={resendingAppId === t.appId ? 'animate-spin' : ''} />
                        </button>

                        {/* Download PDF */}
                        <button
                          onClick={() => handleDownloadPdf(t)}
                          disabled={downloadingTicket === t.hallTicketNumber}
                          className="p-1.5 hover:bg-slate-800 text-blue-400 hover:text-blue-300 rounded border border-slate-700/60 transition-colors"
                          title="Download Official PDF"
                        >
                          <Download size={13} className={downloadingTicket === t.hallTicketNumber ? 'animate-bounce' : ''} />
                        </button>

                        {/* Test Phone QR Verification Link */}
                        <a
                          href={`/verify-hall-ticket/${t.verificationToken}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 hover:bg-slate-800 text-emerald-400 hover:text-emerald-300 rounded border border-slate-700/60 transition-colors"
                          title="Test Public QR Verification"
                        >
                          <ExternalLink size={13} />
                        </a>

                        {/* Revoke button */}
                        {t.status === 'VALID' && (
                          <button
                            onClick={() => handleRevoke(t.hallTicketNumber)}
                            className="p-1.5 hover:bg-red-950/60 text-red-400 hover:text-red-300 rounded border border-slate-700/60 transition-colors"
                            title="Revoke Ticket"
                          >
                            <Ban size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── MODAL 1: Email Confirmation Dialog ───────────────────────────────── */}
      {isConfirmModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl relative text-left">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-blue-900/50 text-blue-400 rounded-lg border border-blue-700/40">
                  <Mail size={18} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white leading-tight">
                    Send Hall Tickets & Access Links
                  </h3>
                  <p className="text-xs text-slate-400">
                    Candidate delivery of official hall tickets and secure exam access links
                  </p>
                </div>
              </div>
              <button
                onClick={() => !isDispatching && setIsConfirmModalOpen(false)}
                disabled={isDispatching}
                className="text-slate-400 hover:text-white p-1 rounded-md transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            {isDispatching ? (
              /* In-Flight Progress Indicator */
              <div className="py-10 text-center space-y-4">
                <div className="relative w-16 h-16 mx-auto">
                  <div className="w-16 h-16 rounded-full border-4 border-slate-800 border-t-blue-500 animate-spin" />
                  <div className="absolute inset-0 flex items-center justify-center text-blue-400">
                    <Mail size={18} />
                  </div>
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-white">
                    Sending Candidate Notifications...
                  </h4>
                  <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto leading-relaxed">
                    Generating official hall tickets and sending candidate access links. Please keep this window open.
                  </p>
                </div>
              </div>
            ) : (
              <div className="py-5 space-y-5">
                {/* Eligible Candidate Banner */}
                <div className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-xl p-3.5">
                  <span className="text-xs text-slate-300 font-medium">Eligible Candidates:</span>
                  <span className="text-sm font-bold text-white px-2.5 py-0.5 bg-blue-950 border border-blue-800 rounded-full text-blue-300">
                    {totalEligibleCount} Candidates
                  </span>
                </div>

                {/* Delivery Channel Card */}
                <div className="bg-blue-950/30 border border-blue-800/80 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Mail size={15} className="text-blue-400" /> Channel: Candidate Email
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 bg-blue-900/60 text-blue-200 border border-blue-700 rounded-full">
                      READY
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 pl-5 border-l-2 border-blue-600/50">
                    Candidate-specific official PTU hall-ticket PDF attachment and secure exam access link.
                  </p>
                </div>

                {/* Delivery Status Breakdown */}
                <div className="bg-slate-950 border border-slate-800/80 rounded-xl p-3.5 text-xs space-y-2">
                  <div className="flex justify-between text-slate-400">
                    <span>Already Successfully Delivered:</span>
                    <span className="text-emerald-400 font-semibold">
                      {emailSent} {emailSkipped > 0 ? `(${emailSkipped} skipped)` : ''}
                    </span>
                  </div>
                  {emailFailed > 0 && (
                    <div className="flex justify-between text-slate-400">
                      <span>Previously Failed (Will be retried):</span>
                      <span className="text-red-400 font-semibold">{emailFailed}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-400">
                    <span>Pending Dispatch:</span>
                    <span className="text-slate-200 font-semibold">{emailPending}</span>
                  </div>
                </div>

                {/* Safeguards & Instructions */}
                <div className="text-[11px] text-slate-400 bg-slate-950/80 border border-slate-800 rounded-lg p-3 space-y-1 leading-relaxed">
                  <strong className="text-slate-200 block">Delivery Verification:</strong>
                  • Each candidate receives hall tickets for their eligible scheduled exams.<br />
                  • Official PTU Hall-Ticket PDF is attached directly.<br />
                  • Candidates already notified are safely skipped to avoid duplicate notifications.
                </div>
              </div>
            )}

            {/* Modal Footer */}
            {!isDispatching && (
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsConfirmModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmDispatch(false)}
                  className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg shadow-md transition-colors"
                >
                  <Send size={13} />
                  <span>Confirm & Send Notifications</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── MODAL 1B: Resend All Candidate Emails Confirmation Modal ───────── */}
      {isResendAllModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl relative text-left">
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-indigo-900/60 border border-indigo-700/60 rounded-lg text-indigo-300">
                  <RotateCcw size={18} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white leading-tight">
                    Resend Emails to All Eligible Candidates
                  </h3>
                  <p className="text-xs text-slate-400">
                    Official credential & hall-ticket email dispatch (Revision {timetableRevision})
                  </p>
                </div>
              </div>
              {!isResendingAll && (
                <button
                  onClick={() => setIsResendAllModalOpen(false)}
                  className="text-slate-400 hover:text-white p-1 rounded-md transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              )}
            </div>

            {/* Content Body */}
            {isResendingAll ? (
              <div className="py-8 text-center space-y-3">
                <div className="inline-block p-3 bg-indigo-950/60 rounded-full border border-indigo-800/80 animate-pulse">
                  <RotateCcw size={24} className="text-indigo-400 animate-spin" />
                </div>
                <div className="text-sm font-semibold text-white">
                  Resending Examination Access Emails...
                </div>
                <p className="text-xs text-slate-400 max-w-sm mx-auto leading-relaxed">
                  Generating candidate hall-ticket PDFs, securing temporary credentials, and dispatching via institutional mail relay. Please do not close this window.
                </p>
              </div>
            ) : (
              <div className="py-4 space-y-4">
                {/* Recipient Count Badge */}
                <div className="bg-indigo-950/40 border border-indigo-800/80 rounded-xl p-4 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-bold text-indigo-300 uppercase tracking-wider block">
                      Target Recipients
                    </span>
                    <span className="text-2xl font-bold text-white mt-0.5 block font-mono">
                      {summary?.totalAccounts ?? totalEligibleCount} Eligible Candidates
                    </span>
                  </div>
                  <div className="text-right text-xs text-indigo-300/80">
                    <div>Channel: <strong className="text-white">Email</strong></div>
                    <div>Origin: <code className="text-indigo-200 text-[10px]">https://poe-rp.onrender.com</code></div>
                  </div>
                </div>

                {/* Scope & Policy Rules */}
                <div className="text-xs text-slate-300 bg-slate-950/80 border border-slate-800 rounded-lg p-3.5 space-y-2 leading-relaxed">
                  <div className="font-semibold text-white flex items-center gap-1.5">
                    <ShieldCheck size={14} className="text-emerald-400" />
                    Security & Credential Preservation Guarantees:
                  </div>
                  <ul className="list-disc list-inside space-y-1 text-slate-400 text-[11px]">
                    <li><strong className="text-slate-200">Preserves Existing Accounts:</strong> No accounts or passwords are wiped or silently reset.</li>
                    <li><strong className="text-slate-200">Reuses Approved Credentials:</strong> Candidates who have not changed passwords retain their approved temporary credentials. Candidates with established passwords are asked to use their existing password.</li>
                    <li><strong className="text-slate-200">Official Attachments:</strong> Attached PDF Hall Tickets with cryptographic QR codes are included.</li>
                    <li><strong className="text-slate-200">Live Deployed URL:</strong> Uses the production portal link (<code className="text-slate-300">https://poe-rp.onrender.com/login</code>) and secure single-click session links.</li>
                  </ul>
                </div>
              </div>
            )}

            {/* Modal Footer */}
            {!isResendingAll && (
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsResendAllModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmResendAll}
                  className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg shadow-md transition-colors cursor-pointer"
                >
                  <RotateCcw size={13} />
                  <span>Confirm & Resend to All Eligible Candidates</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── MODAL 2: Final Email Delivery Report Modal ───────────────────────── */}
      {isReportModalOpen && deliveryReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl relative text-left">
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div
                  className={`p-2 rounded-lg border ${
                    !deliveryReport.providerConfigured || deliveryReport.errorCode === 'SMTP_CONFIG_ERROR'
                      ? 'bg-red-950/60 border-red-800/60 text-red-400'
                      : deliveryReport.failedCount > 0
                      ? 'bg-amber-950/60 border-amber-800/60 text-amber-400'
                      : deliveryReport.sentCount > 0
                      ? 'bg-emerald-950/60 border-emerald-800/60 text-emerald-400'
                      : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  {!deliveryReport.providerConfigured || deliveryReport.errorCode === 'SMTP_CONFIG_ERROR' || deliveryReport.failedCount > 0 ? (
                    <AlertTriangle size={18} />
                  ) : deliveryReport.sentCount > 0 ? (
                    <CheckCircle2 size={18} />
                  ) : (
                    <Clock size={18} />
                  )}
                </div>
                <div>
                  <h3 className="text-base font-bold text-white leading-tight">
                    Notification Delivery Summary
                  </h3>
                  <p className="text-xs text-slate-400">
                    Timetable Revision {deliveryReport.timetableRevision}
                    {deliveryReport.isMock ? ' (Simulation Mode)' : ''}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsReportModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-md transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Metrics Report Grid */}
            <div className="py-5 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-center">
                  <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">Total Eligible</span>
                  <span className="text-lg font-bold text-white mt-1 block">{deliveryReport.totalEligible}</span>
                </div>

                <div className="bg-slate-950 border border-emerald-900/50 rounded-xl p-3 text-center">
                  <span className="text-[10px] uppercase font-bold text-emerald-400 tracking-wider block">
                    {deliveryReport.isMock ? 'Simulated' : 'Sent'}
                  </span>
                  <span className="text-lg font-bold text-emerald-400 mt-1 block">{deliveryReport.sentCount}</span>
                </div>

                <div className="bg-slate-950 border border-red-900/50 rounded-xl p-3 text-center">
                  <span className="text-[10px] uppercase font-bold text-red-400 tracking-wider block">Failed</span>
                  <span className="text-lg font-bold text-red-400 mt-1 block">{deliveryReport.failedCount}</span>
                </div>

                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-center">
                  <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">Pending/Skipped</span>
                  <span className="text-lg font-bold text-slate-300 mt-1 block">
                    {deliveryReport.pendingCount + deliveryReport.skippedCount}
                  </span>
                </div>
              </div>

              {/* Status Message */}
              {(() => {
                // 0. Authentication required or session expired
                if (
                  deliveryReport.errorCode === 'AUTHENTICATION_REQUIRED' ||
                  (deliveryReport.errorReason && deliveryReport.errorReason.toLowerCase().includes('authentication token'))
                ) {
                  return (
                    <div className="bg-red-950/40 border border-red-800/80 rounded-xl p-3.5 text-xs text-red-200 space-y-2">
                      <div className="font-semibold flex items-center gap-1.5 text-red-300">
                        <AlertCircle size={14} /> Administrator Authentication Required
                      </div>
                      <p className="leading-relaxed text-[11px] text-red-300/90">
                        A valid administrator authentication token is required to dispatch official hall-ticket notifications. Please sign in again.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setIsReportModalOpen(false);
                          navigate('/login');
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
                      >
                        <User size={13} />
                        <span>Sign In as Administrator</span>
                      </button>
                    </div>
                  );
                }

                // 1. Unconfigured email service
                if (!deliveryReport.providerConfigured || deliveryReport.errorCode === 'SMTP_CONFIG_ERROR') {
                  return (
                    <div className="bg-red-950/40 border border-red-800/80 rounded-xl p-3.5 text-xs text-red-200 space-y-1.5">
                      <div className="font-semibold flex items-center gap-1.5 text-red-300">
                        <AlertCircle size={14} /> Email Service Not Configured
                      </div>
                      <p className="leading-relaxed text-[11px] text-red-300/90">
                        Institutional email credentials have not been configured on the server.
                      </p>
                      <p className="leading-relaxed text-[11px] text-red-300/90 font-medium">
                        Safety Guarantee: No candidate emails were dispatched. Configure the email service credentials to enable live delivery.
                      </p>
                    </div>
                  );
                }

                // 2. Mock mode active
                if (deliveryReport.isMock) {
                  return (
                    <div className="bg-amber-950/40 border border-amber-800/80 rounded-xl p-3.5 text-xs text-amber-200 space-y-1">
                      <div className="font-semibold flex items-center gap-1.5 text-amber-300">
                        <Clock size={14} /> Simulated Dispatch (Test Mode Active)
                      </div>
                      <p className="leading-relaxed text-[11px] text-amber-300/90">
                        Test mode is active. All {deliveryReport.sentCount} candidate notification payloads and official PTU Hall-Ticket PDFs were verified in memory. No live candidate emails were dispatched.
                      </p>
                    </div>
                  );
                }

                // 3. Complete failure (failedCount > 0 && sentCount === 0)
                if (deliveryReport.failedCount > 0 && deliveryReport.sentCount === 0) {
                  return (
                    <div className="bg-red-950/40 border border-red-800/80 rounded-xl p-3.5 text-xs text-red-200 space-y-1">
                      <div className="font-semibold flex items-center gap-1.5 text-red-300">
                        <AlertCircle size={14} /> Delivery Failed
                      </div>
                      <p className="leading-relaxed text-[11px] text-red-300/90">
                        {deliveryReport.errorReason ||
                          'Notification dispatch failed. Please check network connectivity and service status.'}
                      </p>
                    </div>
                  );
                }

                // 4. Partial failure (failedCount > 0 && sentCount > 0)
                if (deliveryReport.failedCount > 0 && deliveryReport.sentCount > 0) {
                  return (
                    <div className="bg-amber-950/40 border border-amber-800/80 rounded-xl p-3.5 text-xs text-amber-200 space-y-1">
                      <div className="font-semibold flex items-center gap-1.5 text-amber-300">
                        <AlertTriangle size={14} /> Partially Completed
                      </div>
                      <p className="leading-relaxed text-[11px] text-amber-300/90">
                        Successfully dispatched to {deliveryReport.sentCount} candidate(s); {deliveryReport.failedCount} candidate(s) could not be delivered. Use "Retry Failed" below to re-attempt failed deliveries without re-notifying already processed candidates.
                      </p>
                    </div>
                  );
                }

                // 5. Already dispatched (sentCount === 0 && skippedCount > 0)
                if (deliveryReport.sentCount === 0 && deliveryReport.skippedCount > 0) {
                  return (
                    <div className="bg-blue-950/40 border border-blue-800/80 rounded-xl p-3.5 text-xs text-blue-200 space-y-1">
                      <div className="font-semibold flex items-center gap-1.5 text-blue-300">
                        <CheckCircle2 size={14} /> Notifications Already Dispatched
                      </div>
                      <p className="leading-relaxed text-[11px] text-blue-300/90">
                        All {deliveryReport.skippedCount} candidate(s) were previously dispatched hall tickets for Revision {deliveryReport.timetableRevision}. Candidates were safely skipped to prevent duplicate delivery.
                      </p>
                    </div>
                  );
                }

                // 6. Delivery Complete (sentCount > 0 && failedCount === 0)
                if (deliveryReport.sentCount > 0 && deliveryReport.failedCount === 0) {
                  return (
                    <div className="bg-emerald-950/40 border border-emerald-800/80 rounded-xl p-3.5 text-xs text-emerald-200 space-y-1">
                      <div className="font-semibold flex items-center gap-1.5 text-emerald-300">
                        <CheckCircle2 size={14} /> Delivery Complete
                      </div>
                      <p className="leading-relaxed text-[11px] text-emerald-300/90">
                        All {deliveryReport.sentCount} candidate email notifications have been accepted for delivery. Official PTU Hall-Ticket PDFs and individual access links have been dispatched to registered candidate email addresses.
                      </p>
                    </div>
                  );
                }

                // 7. Fallback
                return (
                  <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 text-xs text-slate-300 space-y-1">
                    <div className="font-semibold flex items-center gap-1.5 text-slate-200">
                      <Clock size={14} /> Notification Status
                    </div>
                    <p className="leading-relaxed text-[11px] text-slate-400">
                      {deliveryReport.errorReason || 'Candidate hall ticket notification dispatch completed.'}
                    </p>
                  </div>
                );
              })()}

              {/* Notice for failed candidates if any, without exposing sensitive raw student lists or error traces */}
              {deliveryReport.failedCount > 0 && (
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-[11px] text-slate-400 flex items-center justify-between">
                  <span>{deliveryReport.failedCount} candidate(s) encountered delivery issues. Click below to retry.</span>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between pt-4 border-t border-slate-800">
              {deliveryReport.failedCount > 0 && deliveryReport.providerConfigured ? (
                <button
                  type="button"
                  onClick={() => handleConfirmDispatch(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-200 bg-amber-950/60 hover:bg-amber-900/60 border border-amber-800 rounded-lg transition-colors"
                >
                  <RefreshCw size={12} />
                  <span>Retry {deliveryReport.failedCount} Failed</span>
                </button>
              ) : <div />}

              <button
                type="button"
                onClick={() => setIsReportModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
              >
                Close Report
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 3: Authorized Test Recipient Delivery ──────────────────────── */}
      {isTestModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl relative text-left space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2 text-emerald-400">
                <Mail size={18} />
                <h3 className="text-base font-bold text-white">Test Email Delivery</h3>
              </div>
              <button
                onClick={() => !isSendingTest && setIsTestModalOpen(false)}
                disabled={isSendingTest}
                className="text-slate-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-slate-300">
              Verify real SMTP provider delivery by sending a sample examination notification with credential links to an authorized test inbox. Real candidates will <strong>not</strong> be notified.
            </p>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-400">Recipient Email Address</label>
              <input
                type="email"
                value={testEmailAddress}
                onChange={(e) => setTestEmailAddress(e.target.value)}
                placeholder="e.g. administrator@institution.edu"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="bg-blue-950/40 border border-blue-800/60 rounded-lg p-2.5 text-[11px] text-blue-200">
              <span className="font-semibold text-blue-300">Spam / Junk Folder Notice:</span> Automated institutional emails containing PDF attachments and session tokens may be classified by destination filters into Spam, Junk, or Promotions folders. Check all folders upon dispatch.
            </div>

            {testResult && (
              <div
                className={`p-3 rounded-lg text-xs border ${
                  testResult.success
                    ? 'bg-emerald-950/60 border-emerald-800 text-emerald-200'
                    : 'bg-red-950/60 border-red-800 text-red-200'
                }`}
              >
                <div className="font-semibold flex items-center gap-1.5">
                  {testResult.success ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                  <span>{testResult.success ? 'Relay Acceptance Confirmed (SMTP_ACCEPTED)' : 'Delivery Failed'}</span>
                </div>
                <p className="mt-1 text-[11px] opacity-90">
                  {testResult.message || testResult.error}
                </p>
                {testResult.providerResponse && (
                  <p className="mt-1 text-[10px] font-mono text-emerald-300">
                    SMTP Response: {testResult.providerResponse}
                  </p>
                )}
                {testResult.messageId && (
                  <p className="mt-0.5 text-[10px] font-mono opacity-75">
                    Message-ID: {testResult.messageId}
                  </p>
                )}
                {testResult.guidance && (
                  <p className="mt-2 text-[10px] text-amber-200/90 bg-amber-950/30 p-2 rounded border border-amber-900/40">
                    {testResult.guidance}
                  </p>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setIsTestModalOpen(false)}
                disabled={isSendingTest}
                className="px-3 py-1.5 text-xs text-slate-400 hover:text-white transition-colors"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleSendTestEmail}
                disabled={isSendingTest || !testEmailAddress}
                className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <Send size={13} className={isSendingTest ? 'animate-spin' : ''} />
                <span>{isSendingTest ? 'Sending...' : 'Send Test Email'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
