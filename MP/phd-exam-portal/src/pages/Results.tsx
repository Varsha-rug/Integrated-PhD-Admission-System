import React, { useState, useMemo, useEffect, useCallback } from 'react';
import PageHeader from '../components/ui/PageHeader';
import SummaryCard from '../components/ui/SummaryCard';
import StatusBadge from '../components/ui/StatusBadge';
import Button from '../components/ui/Button';
import { ToastContainer } from '../components/ui/Toast';
import { useToast } from '../hooks/useToast';
import { DEPARTMENTS } from '../data/departments';
import { resultApi, conductionApi } from '../services/api';
import { useAuth } from '../context/AuthContext';
import type {
  ResultProcessingRecord,
  ResultProcessingActivityLog,
} from '../types';
import ResultProcessingModal from '../components/results/ResultProcessingModal';
import ConsolidatedResultPreviewModal from '../components/results/ConsolidatedResultPreviewModal';
import { generateConsolidatedResultPDF } from '../utils/pdfGenerator';
import { generateInitialResultProcessingData } from '../data/mockResultProcessingData';
import {
  FileSpreadsheet,
  CheckSquare,
  Award,
  ShieldCheck,
  Search,
  Filter,
  RotateCcw,
  Eye,
  Lock,
  FileText,
  Download,
  Send,
  Building2,
  AlertTriangle,
  Undo2,
  type LucideIcon,
} from 'lucide-react';

const Results: React.FC = () => {
  const { toasts, showToast, removeToast } = useToast();

  // Active Tab: 'processing' | 'consolidated'
  const [activeTab, setActiveTab] = useState<'processing' | 'consolidated'>('processing');

  // Dynamic result processing dataset state with real backend API
  const [results, setResults] = useState<ResultProcessingRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Dynamic activity log
  const [, setActivities] = useState<ResultProcessingActivityLog[]>([]);

  // Fetch real consolidated review from backend
  const loadResults = useCallback(async () => {
    try {
      setIsLoading(true);
      const res = await resultApi.getConsolidatedReview();
      let mapped: ResultProcessingRecord[] = [];
      if (res.success && (res.data?.results || res.data?.resultsSummary)) {
        const rawResults = res.data?.results || res.data?.resultsSummary;
        if (Array.isArray(rawResults)) {
          mapped = rawResults
            .filter((item: any) => {
              const id = String(item.candidateAppId || item.appId || '').toUpperCase();
              return id && !id.startsWith('TEST') && !id.startsWith('PHDTEST') && !id.startsWith('DEMO');
            })
            .map((item: any, idx: number) => {
              const examScore = item.examinationScore150 ?? item.totalScore ?? item.score ?? 0;
              const convScore = item.convertedScore30 ?? Number(((examScore / 150) * 30).toFixed(2));
              const isAbsent = item.submissionStatus === 'Absent' || item.status === 'ABSENT' || item.resultStatus === 'ABSENT';
              const isVerified = (item.verified === true || item.evaluationStatus === 'Verified' || Boolean(item.finalizedAt)) && !isAbsent;
              const evalStatus = isAbsent ? 'Absent' : (isVerified ? 'Verified' : (item.evaluationStatus || 'Pending Evaluation'));
              
              let procStatus: 'Pending Processing' | 'Processing' | 'Processed' | 'Ready for Publishing' | 'Published' | 'Absent' = 'Pending Processing';
              if (isAbsent) {
                procStatus = 'Absent';
              } else if (!isVerified) {
                // Unverified evaluations can NEVER be processed
                procStatus = 'Pending Processing';
              } else if (item.status === 'PUBLISHED' || item.processingStatus === 'Published') {
                procStatus = 'Published';
              } else if (item.processingStatus === 'Processed' || item.status === 'PROCESSED' || Boolean(item.processedAt)) {
                procStatus = 'Processed';
              } else if (item.processingStatus === 'Ready for Publishing' || item.status === 'READY_FOR_PUBLISHING') {
                procStatus = 'Ready for Publishing';
              } else {
                procStatus = 'Pending Processing';
              }

              return {
                id: item.candidateAppId || `res-${idx}`,
                candidateAppId: item.candidateAppId,
                candidateName: item.candidateName || item.name || '',
                departmentId: item.departmentId || 1,
                departmentName: item.departmentName || '',
                departmentShortName: item.departmentShortName || '',
                examination: 'Ph.D. Entrance Examination',
                academicYear: item.academicYear || '2026–27',
                marksObtained: examScore,
                examinationScore150: examScore,
                convertedScore30: convScore,
                departmentRank: item.departmentRank ?? null,
                maxMarks: item.maxMarks || 150,
                percentage: item.percentage ?? Math.round((examScore / 150) * 10000) / 100,
                resultOutcome: item.resultOutcome || (isAbsent ? 'Absent' : (examScore > 60 ? 'Cleared' : 'Not Cleared')),
                evaluationStatus: evalStatus,
                submissionStatus: isAbsent ? 'Absent' : (item.submissionStatus || 'Submitted'),
                submittedAt: item.submittedAt || '',
                processingStatus: procStatus,
                verifiedBy: typeof item.verifiedBy === 'object' ? item.verifiedBy?.name || item.verifiedBy?.username || 'Administrator' : (item.verifiedBy || 'Administrator'),
                verifiedAt: item.verifiedAt || null,
                finalizedAt: item.finalizedAt || null,
                publishedAt: item.publishedAt || null,
              };
            });
        }
      }

      // Only if backend returned no records, use local processing fallback
      if (mapped.length === 0) {
        try {
          const localProcessing = generateInitialResultProcessingData();
          for (const lr of localProcessing) {
            const id = String(lr.candidateAppId || '').toUpperCase();
            if (id.startsWith('TEST') || id.startsWith('PHDTEST') || id.startsWith('DEMO')) continue;
            mapped.push(lr);
          }
        } catch {
          // ignore
        }
      }

      setResults(mapped);
    } catch (err) {
      console.warn('Failed to load results from backend:', err);
      try {
        const fallback = generateInitialResultProcessingData();
        if (fallback.length > 0) {
          setResults(fallback);
        }
      } catch {
        // ignore
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadResults();
  }, [loadResults]);

  // Filter states for Processing Queue
  const [selectedExam, setSelectedExam] = useState<string>('ALL');
  const [selectedDept, setSelectedDept] = useState<string>('ALL');
  const [selectedEvalStatus, setSelectedEvalStatus] = useState<string>('ALL');
  const [selectedProcStatus, setSelectedProcStatus] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Department filter for Consolidated Tab
  const [consolidatedDeptFilter, setConsolidatedDeptFilter] = useState<string>('ALL');

  // Active filter state
  const [activeFilters, setActiveFilters] = useState({
    exam: 'ALL',
    dept: 'ALL',
    evalStatus: 'ALL',
    procStatus: 'ALL',
    search: '',
  });

  // Selected record for details modal
  const [selectedRecord, setSelectedRecord] =
    useState<ResultProcessingRecord | null>(null);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);

  // Consolidated preview modal state
  const [isPreviewOpen, setIsPreviewOpen] = useState<boolean>(false);

  const { adminUser } = useAuth();
  const [isForwardingToHod, setIsForwardingToHod] = useState(false);

  // Target department for forwarding: user selected dept or assigned depts
  const forwardTargetDepts = useMemo(() => {
    if (activeFilters.dept !== 'ALL') return [activeFilters.dept.toUpperCase()];
    if (adminUser?.assignedDepartments && adminUser.assignedDepartments.length > 0) {
      return adminUser.assignedDepartments.map((d: string) => d.toUpperCase());
    }
    if (adminUser?.departmentCode) return [adminUser.departmentCode.toUpperCase()];
    return ['IT', 'CSE'];
  }, [activeFilters.dept, adminUser]);

  const handleForwardToHod = async () => {
    try {
      setIsForwardingToHod(true);
      let successCount = 0;
      for (const d of forwardTargetDepts) {
        const res = await conductionApi.forwardExamToHod(d);
        if (res && res.success) successCount++;
      }
      showToast(
        `✓ Successfully forwarded examination candidate list to HOD for ${successCount} department(s) (${forwardTargetDepts.join(', ')}).`,
        'success'
      );
    } catch (err: any) {
      showToast(err.message || 'Error forwarding examination list to HOD.', 'error');
    } finally {
      setIsForwardingToHod(false);
    }
  };

  // ─── DYNAMIC SUMMARY CARDS CALCULATIONS ──────────────────────────────────
  const totalEvaluations = results.length;

  const verifiedEvaluationsCount = useMemo(
    () => results.filter((r) => r.evaluationStatus === 'Verified').length,
    [results]
  );

  const pendingProcessingCount = useMemo(
    () =>
      results.filter(
        (r) =>
          r.processingStatus === 'Pending Processing' ||
          r.processingStatus === 'Processing'
      ).length,
    [results]
  );

  const processedResultsCount = useMemo(
    () => results.filter((r) => r.processingStatus === 'Processed').length,
    [results]
  );

  const readyForPublishingCount = useMemo(
    () => results.filter((r) => r.processingStatus === 'Ready for Publishing').length,
    [results]
  );

  const publishedResultsCount = useMemo(
    () => results.filter((r) => r.processingStatus === 'Published').length,
    [results]
  );

  // Finalized records list for consolidated result (Processed, Ready for Publishing, or Published)
  const finalizedRecords = useMemo(
    () =>
      results.filter(
        (r) =>
          r.processingStatus === 'Processed' ||
          r.processingStatus === 'Ready for Publishing' ||
          r.processingStatus === 'Published' ||
          (r.hasAttended && r.evaluationStatus === 'Verified')
      ),
    [results]
  );

  // Check if ALL candidate results have been finalized
  const isAllFinalized = useMemo(
    () => totalEvaluations > 0 && finalizedRecords.length === totalEvaluations,
    [totalEvaluations, finalizedRecords]
  );

  // Filtered finalized records for Consolidated View tab
  const filteredFinalizedRecords = useMemo(() => {
    if (consolidatedDeptFilter === 'ALL') return finalizedRecords;
    return finalizedRecords.filter(
      (r) =>
        r.departmentShortName === consolidatedDeptFilter ||
        r.departmentName.toLowerCase().includes(consolidatedDeptFilter.toLowerCase()) ||
        String(r.departmentId) === consolidatedDeptFilter
    );
  }, [finalizedRecords, consolidatedDeptFilter]);

  // Group filtered finalized records by Department Name
  const finalizedByDepartment = useMemo(() => {
    const map: { [deptName: string]: ResultProcessingRecord[] } = {};
    filteredFinalizedRecords.forEach((r) => {
      if (!map[r.departmentName]) {
        map[r.departmentName] = [];
      }
      map[r.departmentName].push(r);
    });
    return map;
  }, [filteredFinalizedRecords]);

  // Filter handlers
  const handleApplyFilters = () => {
    setActiveFilters({
      exam: selectedExam,
      dept: selectedDept,
      evalStatus: selectedEvalStatus,
      procStatus: selectedProcStatus,
      search: searchQuery,
    });
  };

  const handleClearFilters = () => {
    setSelectedExam('ALL');
    setSelectedDept('ALL');
    setSelectedEvalStatus('ALL');
    setSelectedProcStatus('ALL');
    setSearchQuery('');
    setActiveFilters({
      exam: 'ALL',
      dept: 'ALL',
      evalStatus: 'ALL',
      procStatus: 'ALL',
      search: '',
    });
  };

  // Filtered dataset for processing tab
  const filteredResults = useMemo(() => {
    return results.filter((item) => {
      if (
        activeFilters.exam !== 'ALL' &&
        item.examination !== activeFilters.exam
      ) {
        return false;
      }
      if (
        activeFilters.dept !== 'ALL' &&
        item.departmentShortName !== activeFilters.dept &&
        String(item.departmentId) !== activeFilters.dept
      ) {
        return false;
      }
      if (
        activeFilters.evalStatus !== 'ALL' &&
        item.evaluationStatus !== activeFilters.evalStatus
      ) {
        return false;
      }
      if (
        activeFilters.procStatus !== 'ALL' &&
        item.processingStatus !== activeFilters.procStatus
      ) {
        return false;
      }
      if (activeFilters.search.trim() !== '') {
        const q = activeFilters.search.toLowerCase().trim();
        const matchesAppId = item.candidateAppId.toLowerCase().includes(q);
        const matchesDept = item.departmentName.toLowerCase().includes(q);
        if (!matchesAppId && !matchesDept) return false;
      }
      return true;
    }).sort((a, b) => {
      const aScore = typeof a.examinationScore150 === 'number'
        ? a.examinationScore150
        : (typeof a.marksObtained === 'number' ? a.marksObtained : (typeof a.convertedScore30 === 'number' ? a.convertedScore30 * 5 : 0));
      const bScore = typeof b.examinationScore150 === 'number'
        ? b.examinationScore150
        : (typeof b.marksObtained === 'number' ? b.marksObtained : (typeof b.convertedScore30 === 'number' ? b.convertedScore30 * 5 : 0));
      if (bScore !== aScore) return bScore - aScore;
      const aRank = typeof a.departmentRank === 'number' ? a.departmentRank : 999999;
      const bRank = typeof b.departmentRank === 'number' ? b.departmentRank : 999999;
      if (aRank !== bRank) return aRank - bRank;
      return String(a.candidateAppId || '').localeCompare(String(b.candidateAppId || ''));
    });
  }, [results, activeFilters]);

  // Modal Action Handlers
  const updateAndSaveRecords = (updated: ResultProcessingRecord) => {
    setResults((prev) => {
      const next = prev.map((item) => (item.id === updated.id ? updated : item));
      return next;
    });
  };

  const handleOpenModal = (record: ResultProcessingRecord) => {
    if (record.evaluationStatus !== 'Verified') {
      showToast(
        `Verification Required: ${record.candidateAppId} must be verified in Evaluation Management before result processing.`,
        'warning'
      );
      return;
    }
    setSelectedRecord(record);
    setIsModalOpen(true);
  };

  const handleProcessResult = async (updated: ResultProcessingRecord) => {
    try {
      const res = await resultApi.processResults(updated.candidateAppId);
      if (res && res.success === false) {
        showToast(res.message || 'Result processing failed.', 'error');
        return;
      }
      const processedRecord: ResultProcessingRecord = {
        ...updated,
        processingStatus: 'Processed',
        processedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      updateAndSaveRecords(processedRecord);
      setIsModalOpen(false);
      await loadResults();

      // Add activity log
      const newLog: ResultProcessingActivityLog = {
        id: `res-act-${Date.now()}`,
        timestamp: 'Today, ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        candidateAppId: updated.candidateAppId,
        action: `result processed successfully (Score: ${updated.marksObtained}/${updated.maxMarks})`,
        type: 'process',
      };
      setActivities((prev) => [newLog, ...prev]);

      showToast(
        `✓ Result Processed Successfully for ${updated.candidateAppId} — Score: ${updated.marksObtained}/${updated.maxMarks} (${updated.percentage}%).`,
        'success'
      );
    } catch (e: any) {
      showToast(e.message || 'Result processing failed.', 'error');
    }
  };

  const handleUndoProcessing = async (record: ResultProcessingRecord) => {
    try {
      const res = await resultApi.unprocessResult(record.candidateAppId);
      if (res && res.success === false) {
        showToast(res.message || 'Undo processing failed.', 'error');
        return;
      }
      const reverted: ResultProcessingRecord = {
        ...record,
        processingStatus: 'Pending Processing',
        processedAt: undefined,
      };
      updateAndSaveRecords(reverted);
      await loadResults();
      showToast(`✓ Result processing reverted to Pending for ${record.candidateAppId}`, 'info');
    } catch (e: any) {
      showToast(e.message || 'Failed to revert processing.', 'error');
    }
  };

  const handleFinalizeResult = async (updated: ResultProcessingRecord) => {
    try {
      await resultApi.processResults();
    } catch (e) {
      console.warn('Backend processResults note:', e);
    }
    updateAndSaveRecords(updated);
    setIsModalOpen(false);

    // Add activity log
    const newLog: ResultProcessingActivityLog = {
      id: `res-act-${Date.now()}`,
      timestamp: 'Today, ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      candidateAppId: updated.candidateAppId,
      action: 'result finalized and ready for publishing',
      type: 'finalize',
    };
    setActivities((prev) => [newLog, ...prev]);

    showToast(
      `Result finalized for ${updated.candidateAppId}.`,
      'success'
    );
  };

  const handleDownloadConsolidatedPDF = async () => {
    if (!isAllFinalized) {
      showToast('Complete all candidate result processing before generating the final consolidated result.', 'warning');
      return;
    }

    try {
      // First try downloading authentic PDF from backend with department filter
      const { resultApi } = await import('../services/api');
      const blob = await resultApi.downloadConsolidatedPdf(consolidatedDeptFilter);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = consolidatedDeptFilter !== 'ALL'
        ? `PTU_Consolidated_${consolidatedDeptFilter}_Results_2026.pdf`
        : 'PTU_Consolidated_PhD_Results_2026.pdf';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      showToast('✓ Consolidated Result PDF downloaded from server.', 'success');
      return;
    } catch (e) {
      console.warn('Backend consolidated PDF download error, using client-side generator:', e);
    }

    const success = generateConsolidatedResultPDF(results, '2026–27', consolidatedDeptFilter);
    if (success) {
      showToast(
        `✓ Consolidated Result PDF generated (${consolidatedDeptFilter === 'ALL' ? 'All Departments' : consolidatedDeptFilter}).`,
        'success'
      );
    } else {
      showToast('Unable to generate the PDF. Please try again.', 'error');
    }
  };

  const validDepartmentsList = DEPARTMENTS;

  return (
    <div className="p-6 lg:p-8 max-w-screen-xl space-y-6 select-none">
      {/* PAGE HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageHeader
          title="Result Processing"
          subtitle="Process verified examination evaluations, convert marks (150 → 30), and forward candidate results to HOD."
          breadcrumb="Associate Dean → Result Processing"
          showBack={true}
          backTo="/admin/dashboard"
          actions={
            <div className="flex items-center gap-2">
              <Button
                variant="primary"
                size="sm"
                icon={Send}
                onClick={handleForwardToHod}
                disabled={isForwardingToHod || isLoading}
                className="bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer shadow-sm"
              >
                {isForwardingToHod
                  ? 'Forwarding to HOD...'
                  : `Forward List to HOD (${forwardTargetDepts.join(', ')})`}
              </Button>
            </div>
          }
        />
      </div>

      {/* TABS NAVIGATION: Result Processing | Consolidated Result */}
      <div className="flex items-center border-b border-gray-200 bg-white px-3 pt-2 rounded-t-lg shadow-xs">
        <button
          onClick={() => setActiveTab('processing')}
          className={`flex items-center gap-2 px-4 py-3 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'processing'
              ? 'border-navy-900 text-navy-900 bg-gray-50/50 rounded-t'
              : 'border-transparent text-gray-500 hover:text-navy-900'
          }`}
        >
          <FileSpreadsheet size={16} />
          Result Processing Queue
        </button>

        <button
          onClick={() => setActiveTab('consolidated')}
          className={`flex items-center gap-2 px-4 py-3 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'consolidated'
              ? 'border-navy-900 text-navy-900 bg-gray-50/50 rounded-t'
              : 'border-transparent text-gray-500 hover:text-navy-900'
          }`}
        >
          <FileText size={16} />
          Consolidated Results & PDF ({finalizedRecords.length} / {totalEvaluations})
        </button>
      </div>

      {/* INFORMATION BANNER */}
      <div className="card p-4 bg-blue-50/70 border border-blue-200 rounded-lg flex items-start gap-3">
        <ShieldCheck size={20} className="text-blue-700 shrink-0 mt-0.5" />
        <div>
          <h4 className="text-xs font-bold text-blue-900 uppercase tracking-wider">
            ✓ Verified Evaluation Required — Result Processing & Consolidation
          </h4>
          <p className="text-xs text-blue-800 mt-0.5 leading-relaxed font-medium">
            Result processing uses finalized and verified examination evaluations to prepare official result records. Only verified evaluations are eligible for result processing.
          </p>
        </div>
      </div>

      {/* SUMMARY CARDS (6 Dynamic Cards) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <SummaryCard
          title="Total Submissions"
          value={totalEvaluations}
          subtitle="All candidate scripts"
          icon={CheckSquare}
          iconColor="text-navy-700"
          iconBg="bg-navy-50"
        />
        <SummaryCard
          title="Verified Evaluations"
          value={verifiedEvaluationsCount}
          subtitle="Verified evaluations"
          icon={ShieldCheck}
          iconColor="text-emerald-700"
          iconBg="bg-emerald-50"
        />
        <SummaryCard
          title="Pending Processing"
          value={pendingProcessingCount}
          subtitle="Awaiting processing"
          icon={FileSpreadsheet}
          iconColor={pendingProcessingCount > 0 ? 'text-amber-700' : 'text-emerald-700'}
          iconBg={pendingProcessingCount > 0 ? 'bg-amber-50' : 'bg-emerald-50'}
        />
        <SummaryCard
          title="Processed Results"
          value={processedResultsCount}
          subtitle="Awaiting finalization"
          icon={Award}
          iconColor="text-indigo-700"
          iconBg="bg-indigo-50"
        />
        <SummaryCard
          title="Ready for Publishing"
          value={readyForPublishingCount}
          subtitle="Finalized results"
          icon={CheckSquare}
          iconColor="text-emerald-700"
          iconBg="bg-emerald-50"
        />
        <SummaryCard
          title="Published Results"
          value={publishedResultsCount}
          subtitle="Live to candidates"
          icon={Send}
          iconColor="text-emerald-800"
          iconBg="bg-emerald-100"
        />
      </div>

      {/* ─── TAB 1: RESULT PROCESSING ────────────────────────────────────────── */}
      {activeTab === 'processing' && (
        <div className="space-y-6">
          {/* FILTER AND SEARCH TOOLBAR */}
          <div className="card p-5">
            <div className="flex items-center justify-between mb-4 border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <Filter size={16} className="text-navy-700" />
                <h3 className="text-sm font-semibold text-gray-900">Filter Result Records</h3>
              </div>
              <span className="text-xs text-gray-500 font-mono">
                Showing {filteredResults.length} of {totalEvaluations} records
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-4">
              {/* Examination Filter */}
              <div>
                <label className="form-label">Examination</label>
                <select
                  className="form-select text-xs"
                  value={selectedExam}
                  onChange={(e) => setSelectedExam(e.target.value)}
                >
                  <option value="ALL">All Examinations</option>
                  <option value="Ph.D. Entrance Examination">Ph.D. Entrance Examination</option>
                </select>
              </div>

              {/* Department Filter */}
              <div>
                <label className="form-label">Department</label>
                <select
                  className="form-select text-xs"
                  value={selectedDept}
                  onChange={(e) => setSelectedDept(e.target.value)}
                >
                  <option value="ALL">All Departments</option>
                  {validDepartmentsList.map((d) => (
                    <option key={d.id} value={d.shortName}>
                      {d.shortName} — {d.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Evaluation Status Filter */}
              <div>
                <label className="form-label">Evaluation Status</label>
                <select
                  className="form-select text-xs"
                  value={selectedEvalStatus}
                  onChange={(e) => setSelectedEvalStatus(e.target.value)}
                >
                  <option value="ALL">All Evaluation Statuses</option>
                  <option value="Pending">Pending</option>
                  <option value="Evaluated">Evaluated</option>
                  <option value="Verified">Verified</option>
                </select>
              </div>

              {/* Processing Status Filter */}
              <div>
                <label className="form-label">Processing Status</label>
                <select
                  className="form-select text-xs"
                  value={selectedProcStatus}
                  onChange={(e) => setSelectedProcStatus(e.target.value)}
                >
                  <option value="ALL">All Processing Statuses</option>
                  <option value="Awaiting Verification">Awaiting Verification</option>
                  <option value="Pending Processing">Pending Processing</option>
                  <option value="Processing">Processing</option>
                  <option value="Processed">Processed</option>
                  <option value="Ready for Publishing">Ready for Publishing</option>
                  <option value="Published">Published</option>
                </select>
              </div>

              {/* Search Candidate/Application ID */}
              <div>
                <label className="form-label">Search Candidate ID</label>
                <div className="relative">
                  <input
                    type="text"
                    className="form-input pl-8 text-xs font-mono"
                    placeholder="Search PHDCAND001..."
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setActiveFilters((prev) => ({ ...prev, search: e.target.value }));
                    }}
                  />
                  <Search size={14} className="absolute left-2.5 top-2.5 text-gray-400" />
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-end gap-3 border-t border-gray-100 pt-3">
              <Button
                variant="secondary"
                size="sm"
                icon={RotateCcw}
                onClick={handleClearFilters}
              >
                Clear Filters
              </Button>
              <Button
                variant="primary"
                size="sm"
                icon={Filter}
                onClick={handleApplyFilters}
              >
                Apply Filters
              </Button>
            </div>
          </div>

          {/* RESULT PROCESSING TABLE */}
          <div className="card overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">
                  Verified Examination Result Records &amp; Processing Queue
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Consolidate verified evaluation scores, process official result records, and forward details to HOD.
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <Button
                  variant="primary"
                  size="sm"
                  icon={Send}
                  onClick={handleForwardToHod}
                  disabled={isForwardingToHod || isLoading}
                  className="bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer text-xs shadow-xs"
                >
                  {isForwardingToHod ? 'Forwarding...' : 'Send This List to HOD'}
                </Button>
                <span className="text-xs font-mono font-medium text-navy-800 bg-navy-50 px-2.5 py-1 rounded border border-navy-100">
                  {filteredResults.length} Result Records
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="table-header">
                    <th className="px-3 py-3 text-left w-12">S.No.</th>
                    <th className="px-3 py-3 text-left">Candidate Name & ID</th>
                    <th className="px-3 py-3 text-left">Department</th>
                    <th className="px-3 py-3 text-left">Evaluation Status</th>
                    <th className="px-3 py-3 text-center">Examination Score (Out of 150)</th>
                    <th className="px-3 py-3 text-center">Converted Assessment Score (Out of 30)</th>
                    <th className="px-3 py-3 text-center">Department-Wise Rank</th>
                    <th className="px-3 py-3 text-left">Processing Status</th>
                    <th className="px-3 py-3 text-center w-36">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {isLoading ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-gray-500 text-xs">
                        Loading result processing records from database...
                      </td>
                    </tr>
                  ) : filteredResults.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-gray-500 text-xs">
                        No result processing records match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    filteredResults.map((record, idx) => {
                      const isVerified = record.evaluationStatus === 'Verified';
                      const isAbsent = record.processingStatus === 'Absent' || record.evaluationStatus === 'Absent';
                      const isProcessed = isVerified && (record.processingStatus === 'Processed' || record.processingStatus === 'Published');
                      const examScore = record.examinationScore150 ?? record.marksObtained ?? 0;
                      const convScore = record.convertedScore30 ?? Number(((examScore / 150) * 30).toFixed(2));

                      let actionLabel = 'Process Result';
                      let actionIcon: LucideIcon = FileSpreadsheet;
                      let buttonVariant: 'primary' | 'secondary' | 'success' | 'warning' = 'primary';
                      let isActionDisabled = false;
                      let buttonTooltip = '';

                      if (isAbsent) {
                        actionLabel = 'Candidate Absent';
                        actionIcon = Lock;
                        buttonVariant = 'secondary';
                        isActionDisabled = true;
                        buttonTooltip = 'Candidate was marked absent for this examination.';
                      } else if (record.hasAttended === false || record.evaluationStatus === 'Not Attended') {
                        actionLabel = 'Not Attended';
                        actionIcon = Lock;
                        buttonVariant = 'secondary';
                        isActionDisabled = true;
                        buttonTooltip = 'Candidate has not taken or submitted the examination.';
                      } else if (isProcessed) {
                        actionLabel = 'View Result';
                        actionIcon = Eye;
                        buttonVariant = 'secondary';
                        isActionDisabled = false;
                        buttonTooltip = 'View processed and converted result details.';
                      } else if (isVerified) {
                        // Only after final verification done, enable Process Result
                        actionLabel = 'Process Result';
                        actionIcon = FileSpreadsheet;
                        buttonVariant = 'primary';
                        isActionDisabled = false;
                        buttonTooltip = 'Final verification completed. Click to process official result.';
                      } else {
                        // Not verified yet: button is disabled
                        actionLabel = 'Verification Required';
                        actionIcon = Lock;
                        buttonVariant = 'secondary';
                        isActionDisabled = true;
                        buttonTooltip = 'Examination evaluation must be verified by department/dean before result can be processed.';
                      }

                      return (
                        <tr key={record.id} className="table-row-hover">
                          <td className="px-3 py-3 text-gray-400 font-mono text-xs">
                            {String(idx + 1).padStart(2, '0')}
                          </td>
                          <td className="px-3 py-3">
                            <div className="font-semibold text-gray-900 text-xs">{record.candidateName || record.candidateAppId}</div>
                            <div className="font-mono text-[11px] text-gray-500">{record.candidateAppId}</div>
                          </td>
                          <td className="px-3 py-3 text-xs font-medium text-gray-900">
                            {record.departmentShortName || record.departmentName}
                          </td>
                          <td className="px-3 py-3">
                            <StatusBadge status={record.evaluationStatus} />
                          </td>
                          <td className="px-3 py-3 text-xs font-mono font-bold text-navy-950 text-center whitespace-nowrap">
                            {isAbsent ? (
                              <span className="text-rose-600 font-semibold">0 / 150</span>
                            ) : record.marksObtained !== null && isVerified ? (
                              `${examScore} / 150`
                            ) : (
                              <span className="text-gray-400 font-normal">—</span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-xs font-mono font-bold text-emerald-800 text-center whitespace-nowrap">
                            {isAbsent ? (
                              <span className="text-rose-600 font-semibold">0.00 / 30</span>
                            ) : record.marksObtained !== null && isVerified ? (
                              <span className="bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded border border-emerald-200">
                                {convScore.toFixed(2)} / 30
                              </span>
                            ) : (
                              <span className="text-gray-400 font-normal">—</span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-xs font-mono font-bold text-navy-900 text-center whitespace-nowrap">
                            {isAbsent ? (
                              <span className="text-gray-400 font-normal">—</span>
                            ) : record.departmentRank ? (
                              <span className="bg-navy-50 text-navy-900 px-2 py-0.5 rounded border border-navy-200 font-bold">
                                {record.departmentRank}
                              </span>
                            ) : (
                              <span className="text-gray-400 font-normal">—</span>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <StatusBadge status={isVerified ? record.processingStatus : (isAbsent ? 'Absent' : 'Pending Processing')} />
                          </td>
                          <td className="px-3 py-3 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <Button
                                variant={buttonVariant}
                                size="sm"
                                icon={actionIcon}
                                disabled={isActionDisabled}
                                onClick={() => handleOpenModal(record)}
                                title={buttonTooltip}
                              >
                                {actionLabel}
                              </Button>
                              {isVerified && record.processingStatus === 'Processed' && (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  icon={Undo2}
                                  onClick={() => handleUndoProcessing(record)}
                                  title="Revert result processing to pending"
                                  className="text-amber-700 hover:text-amber-800 hover:bg-amber-50 border-amber-200"
                                >
                                  Undo
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="px-5 py-3 bg-gray-50 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
              <span>
                Verified evaluation records for candidate result processing.
              </span>
              <span>
                {filteredResults.length} records listed
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB 2: CONSOLIDATED RESULTS & PDF GENERATION ────────────────────── */}
      {activeTab === 'consolidated' && (
        <div className="space-y-6">
          {/* CONSOLIDATED SUMMARY HEADER CARD */}
          <div className="card p-6 bg-white border border-gray-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-100 pb-4">
              <div>
                <h3 className="text-base font-bold text-navy-950 flex items-center gap-2 uppercase tracking-wide">
                  <FileText size={20} className="text-navy-700" />
                  Consolidated Results
                </h3>
                <p className="text-xs text-gray-500 mt-1">
                  Official department-wise consolidated examination results for finalized candidates (Academic Year 2026–27).
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Eye}
                  disabled={finalizedRecords.length === 0}
                  onClick={() => setIsPreviewOpen(true)}
                >
                  Preview Document
                </Button>
                <Button
                  variant={finalizedRecords.length > 0 ? 'primary' : 'secondary'}
                  size="sm"
                  icon={Download}
                  disabled={finalizedRecords.length === 0}
                  onClick={handleDownloadConsolidatedPDF}
                >
                  Generate Consolidated PDF
                </Button>
              </div>
            </div>

            {/* PROGRESS & PREREQUISITE INFORMATION */}
            {finalizedRecords.length < totalEvaluations && (
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg flex items-center justify-between text-xs text-amber-900 font-medium">
                <div className="flex items-center gap-2.5">
                  <AlertTriangle size={18} className="text-amber-600 shrink-0" />
                  <span>
                    {finalizedRecords.length === 0
                      ? 'Process verified candidate evaluations in Tab 1 before generating consolidated result PDFs.'
                      : `Candidate processing in progress. You can generate consolidated PDFs for currently processed records (${finalizedRecords.length} records available).`}
                  </span>
                </div>
                <span className="font-mono font-bold text-xs shrink-0 ml-4 px-3 py-1 rounded bg-white border border-amber-300">
                  Progress: {finalizedRecords.length} / {totalEvaluations} Processed
                </span>
              </div>
            )}

            {/* METRICS & DEPARTMENT FILTER SELECTION */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 text-xs">
              <div className="p-3 bg-slate-50 rounded border border-slate-200">
                <span className="text-slate-500 block text-[11px] mb-0.5">Examination</span>
                <span className="font-bold text-slate-900">Ph.D. Entrance Examination</span>
              </div>
              <div className="p-3 bg-slate-50 rounded border border-slate-200">
                <span className="text-slate-500 block text-[11px] mb-0.5">Academic Session</span>
                <span className="font-bold text-slate-900 font-mono">2026–27</span>
              </div>
              <div className="p-3 bg-blue-50/60 rounded border border-blue-200">
                <span className="text-blue-700 block text-[11px] mb-0.5">Finalized Candidates</span>
                <span className="font-bold text-blue-900 text-sm font-mono">{finalizedRecords.length} / {totalEvaluations}</span>
              </div>
              
              {/* Department Filter Dropdown */}
              <div className="p-3 bg-navy-50/70 rounded border border-navy-200">
                <label className="text-navy-900 font-bold block text-[11px] mb-1">
                  Filter PDF & View by Department
                </label>
                <select
                  className="form-select text-xs font-semibold py-1 bg-white"
                  value={consolidatedDeptFilter}
                  onChange={(e) => setConsolidatedDeptFilter(e.target.value)}
                >
                  <option value="ALL">All Departments</option>
                  {validDepartmentsList.map((d) => (
                    <option key={d.id} value={d.shortName}>
                      {d.shortName} — {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* DEPARTMENT-WISE CONSOLIDATED TABLES */}
          {Object.keys(finalizedByDepartment).length === 0 ? (
            <div className="card p-8 text-center text-gray-500 text-xs bg-white">
              No finalized results are currently available for the selected department filter. Complete evaluation and result finalization in Result Processing.
            </div>
          ) : (
            Object.entries(finalizedByDepartment).map(([deptName, deptCandidates]) => (
              <div key={deptName} className="card overflow-hidden border border-gray-200 shadow-sm">
                
                {/* Department Section Header Card */}
                <div className="px-5 py-3.5 bg-navy-950 text-white flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Building2 size={18} className="text-emerald-400" />
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                        DEPARTMENT: {deptName}
                      </h4>
                      <p className="text-[11px] text-navy-300 font-mono">Ph.D. Entrance Examination — 2026–27</p>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold text-emerald-300 bg-navy-900 px-3 py-1 rounded border border-navy-800">
                    {deptCandidates.length} Candidates
                  </span>
                </div>

                {/* Candidate Result Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="table-header bg-slate-50">
                        <th className="px-3 py-3 text-left w-12">S.No.</th>
                        <th className="px-3 py-3 text-left">Candidate Name & ID</th>
                        <th className="px-3 py-3 text-center">Examination Score (Out of 150)</th>
                        <th className="px-3 py-3 text-center">Converted Assessment Score (Out of 30)</th>
                        <th className="px-3 py-3 text-center">Department-Wise Rank</th>
                        <th className="px-3 py-3 text-center">Result Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 font-mono text-xs">
                      {deptCandidates.map((r, idx) => {
                        const examScore = r.examinationScore150 ?? r.marksObtained ?? 0;
                        const convScore = r.convertedScore30 ?? Number(((examScore / 150) * 30).toFixed(2));
                        return (
                          <tr key={r.id} className="table-row-hover">
                            <td className="px-3 py-3 text-gray-400 font-sans text-xs">
                              {String(idx + 1).padStart(2, '0')}
                            </td>
                            <td className="px-3 py-3">
                              <div className="font-bold text-navy-950 text-xs">{r.candidateName || r.candidateAppId}</div>
                              <div className="font-mono text-[11px] text-gray-500">{r.candidateAppId}</div>
                            </td>
                            <td className="px-3 py-3 text-center font-bold text-navy-950">
                              {r.marksObtained !== null ? `${examScore} / 150` : '—'}
                            </td>
                            <td className="px-3 py-3 text-center font-bold text-emerald-800">
                              {r.marksObtained !== null ? (
                                <span className="bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded border border-emerald-200">
                                  {convScore.toFixed(2)} / 30
                                </span>
                              ) : '—'}
                            </td>
                            <td className="px-3 py-3 text-center font-bold text-navy-900">
                              {r.departmentRank ? (
                                <span className="bg-navy-50 text-navy-900 px-2 py-0.5 rounded border border-navy-200">
                                  {r.departmentRank}
                                </span>
                              ) : '—'}
                            </td>
                            <td className="px-3 py-3 text-center">
                              <StatusBadge status={r.processingStatus} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="px-5 py-2.5 bg-gray-50 border-t border-gray-100 text-[11px] text-gray-500 font-mono flex items-center justify-between">
                  <span>Official department score summary</span>
                  <span>{deptCandidates.length} record(s)</span>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* RESULT PROCESSING DETAILS MODAL */}
      <ResultProcessingModal
        isOpen={isModalOpen}
        record={selectedRecord}
        onClose={() => setIsModalOpen(false)}
        onProcessResult={handleProcessResult}
        onFinalizeResult={handleFinalizeResult}
      />

      {/* CONSOLIDATED RESULT PREVIEW MODAL */}
      <ConsolidatedResultPreviewModal
        isOpen={isPreviewOpen}
        records={results}
        onClose={() => setIsPreviewOpen(false)}
      />

      <ToastContainer toasts={toasts} onClose={removeToast} />
    </div>
  );
};

export default Results;
