import React, { useState, useMemo, useEffect } from 'react';
import PageHeader from '../components/ui/PageHeader';
import SummaryCard from '../components/ui/SummaryCard';
import StatusBadge from '../components/ui/StatusBadge';
import Button from '../components/ui/Button';
import { ToastContainer } from '../components/ui/Toast';
import { useToast } from '../hooks/useToast';
import { DEPARTMENTS } from '../data/departments';
import { generateInitialEvaluationData } from '../data/mockEvaluationData';
import { resultApi } from '../services/api';
import type {
  CandidateEvaluationRecord,
  QuestionEvaluationItem,
} from '../types';
import EvaluationDetailModal from '../components/evaluation/EvaluationDetailModal';
import ClearedCandidatesExcelManager from '../components/results/ClearedCandidatesExcelManager';
import {
  FileCheck,
  CheckSquare,
  Award,
  Clock,
  Search,
  Filter,
  RotateCcw,
  Eye,
  PieChart,
  ShieldCheck,
  Play,
  Edit3,
  Send,
  AlertCircle,
  X,
  FileSpreadsheet,
} from 'lucide-react';

const EvaluationManagement: React.FC = () => {
  const { toasts, showToast, removeToast } = useToast();
  const [mainView, setMainView] = useState<'submissions' | 'cleared_excel'>('submissions');

  // Dynamic evaluation dataset state with backend synchronization
  const [evaluations, setEvaluations] = useState<CandidateEvaluationRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [_workflowState, setWorkflowState] = useState<string>('EVALUATION_IN_PROGRESS');
  void _workflowState;
  const [showMarkReadyModal, setShowMarkReadyModal] = useState<boolean>(false);
  const [isMarkingReady, setIsMarkingReady] = useState<boolean>(false);
  const [readyNotes, setReadyNotes] = useState<string>('');

  // Fetch real evaluations from backend
  useEffect(() => {
    let isMounted = true;
    async function loadEvaluations() {
      try {
        setIsLoading(true);
        const [res, wfRes] = await Promise.allSettled([
          resultApi.getAllEvaluations(),
          resultApi.getWorkflowState(),
        ]);

        if (!isMounted) return;

        if (wfRes.status === 'fulfilled' && wfRes.value.success && wfRes.value.data?.status) {
          setWorkflowState(wfRes.value.data.status);
        }

        if (res.status === 'fulfilled' && res.value.success && Array.isArray(res.value.data)) {
          const mapped: CandidateEvaluationRecord[] = res.value.data
            .filter((item: any) => {
              const id = String(item.candidateAppId || '').toUpperCase();
              return !id.startsWith('TEST') && !id.startsWith('PHDTEST') && !id.startsWith('DEMO');
            })
            .map((item: any, idx: number) => {
            const rawQuestions = item.breakdown || item.questions || item.evaluations || [];
            const questions = rawQuestions.map((e: any, qIdx: number) => {
              const qNo = e.questionNumber || qIdx + 1;

              // DB stores 'SECTION_A' / 'SECTION_B'; also support short 'A'/'B'
              const rawSection = e.section || '';
              const isSecA =
                rawSection === 'SECTION_A' ||
                rawSection === 'A' ||
                rawSection.includes('SECTION_A') ||
                (e.marks || e.maxMarks) === 1;
              const sectionKey = isSecA ? 'A' : 'B';

              // DB field is 'marks'; 'maxMarks' is a synthetic alias added by enrichEvaluationQuestions
              const maxMarks =
                e.marks !== undefined ? e.marks :
                e.maxMarks !== undefined ? e.maxMarks :
                (isSecA ? 1 : 2);

              const candidateAns = e.candidateAnswer || '';

              // DB status is uppercase: 'CORRECT', 'INCORRECT', 'UNANSWERED'
              const dbStatus = (e.status || '').toUpperCase();
              const isUnanswered =
                dbStatus === 'UNANSWERED' ||
                e.unanswered === true ||
                !candidateAns ||
                candidateAns === 'Unanswered';
              const isCorrect =
                dbStatus === 'CORRECT' ||
                e.isCorrect === true ||
                (!isUnanswered && candidateAns && candidateAns === e.correctAnswer);

              // Prefer DB-stored awardedMarks; fall back to score; then derive
              const awardedMarks =
                e.awardedMarks !== undefined ? e.awardedMarks :
                e.score !== undefined ? e.score :
                (isCorrect ? maxMarks : (isUnanswered ? 0 : (isSecA ? -1 : -2)));

              const frontendStatus: 'Correct' | 'Incorrect' | 'Unanswered' =
                isUnanswered ? 'Unanswered' : isCorrect ? 'Correct' : 'Incorrect';

              return {
                id: qIdx + 1,
                questionNumber: qNo,
                section: sectionKey,
                sectionName:
                  e.sectionName ||
                  (isSecA ? 'English & Analytical Skills' : 'Discipline-Specific'),
                questionText: e.questionText || `Question ${qNo}`,
                candidateAnswer: isUnanswered ? '' : candidateAns,
                correctAnswer: e.correctAnswer || '',
                maxMarks,
                awardedMarks,
                status: frontendStatus,
              };
            });

            // Prefer server-side aggregate counts; derive from mapped questions if absent
            const attempted =
              item.attemptedCount ?? (100 - (item.unansweredCount ?? questions.filter((q: any) => !q.candidateAnswer).length));
            const correct =
              item.correctCount ?? questions.filter((q: any) => q.status === 'Correct').length;
            const incorrect =
              item.incorrectCount ?? questions.filter((q: any) => q.status === 'Incorrect').length;
            const unanswered =
              item.unansweredCount ?? questions.filter((q: any) => q.status === 'Unanswered').length;
            const totalQ = item.totalQuestions || questions.length || 100;
            const maxM = item.maxScore || item.maxMarks || 150;
            const marksObt = item.totalScore ?? item.marksObtained ?? 0;
            const pct =
              item.percentage ?? (maxM > 0 ? Math.round((marksObt / maxM) * 10000) / 100 : 0);

            // Show full date-time, not just time
            const submittedAtDisplay = item.submittedAt
              ? new Date(item.submittedAt).toLocaleString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
              : item.evaluatedAt
              ? new Date(item.evaluatedAt).toLocaleString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
              : '—';

            return {
              id: item.evaluationId || `eval-${idx}`,
              candidateAppId: item.candidateAppId || `APP-${idx}`,
              departmentId: item.departmentId || 1,
              departmentName: item.departmentName || 'Information Technology',
              departmentShortName: item.departmentShortName || 'IT',
              examination: 'Ph.D. Entrance Examination',
              submissionStatus: 'Submitted' as const,
              submittedAt: submittedAtDisplay,
              examDuration: '3 Hours',
              questions,
              totalQuestions: totalQ,
              attemptedQuestions: attempted,
              correctAnswers: correct,
              incorrectAnswers: incorrect,
              unansweredQuestions: unanswered,
              maxMarks: maxM,
              marksObtained: marksObt,
              percentage: pct,
              evaluationStatus: item.verified
                ? 'Verified'
                : (item.evaluationStatus || (item.totalScore !== undefined ? 'Evaluated' : 'Pending')) as any,
              verificationStatus: item.verified ? 'Verified' : 'Unverified',
              evaluatorNotes: item.evaluatorNotes || '',
              isTestRecord: Boolean(item.isTestRecord),
            };
          });

          // Merge any local client submissions if not already in backend records
          try {
            const localRecords = generateInitialEvaluationData();
            for (const lr of localRecords) {
              if (!mapped.some((m) => m.candidateAppId === lr.candidateAppId)) {
                mapped.unshift(lr);
              }
            }
          } catch (e) {
            // ignore
          }

          setEvaluations(mapped);
        }
      } catch (err) {
        console.warn('Failed to load evaluations from backend:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }
    loadEvaluations();
    return () => {
      isMounted = false;
    };
  }, []);

  // Filter states
  const [selectedExam, setSelectedExam] = useState<string>('ALL');
  const [selectedDept, setSelectedDept] = useState<string>('ALL');
  const [selectedEvalStatus, setSelectedEvalStatus] = useState<string>('ALL');
  const [selectedSubStatus, setSelectedSubStatus] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Active filter state (applied filters)
  const [activeFilters, setActiveFilters] = useState({
    exam: 'ALL',
    dept: 'ALL',
    evalStatus: 'ALL',
    subStatus: 'ALL',
    search: '',
  });

  // Selected record for evaluation modal
  const [selectedRecord, setSelectedRecord] =
    useState<CandidateEvaluationRecord | null>(null);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);

  // ─── 5 DYNAMIC SUMMARY CARDS CALCULATIONS ──────────────────────────────────
  const totalSubmissions = evaluations.length;

  const pendingCount = useMemo(
    () =>
      evaluations.filter(
        (e) => e.evaluationStatus === 'Pending' || e.evaluationStatus === 'In Progress'
      ).length,
    [evaluations]
  );

  const evaluatedCount = useMemo(
    () => evaluations.filter((e) => e.evaluationStatus === 'Evaluated').length,
    [evaluations]
  );

  const verifiedCount = useMemo(
    () => evaluations.filter((e) => e.evaluationStatus === 'Verified').length,
    [evaluations]
  );

  const completionPercentage =
    totalSubmissions > 0
      ? Math.round((verifiedCount / totalSubmissions) * 100)
      : 0;

  const inProgressCount = useMemo(
    () => evaluations.filter((e) => e.evaluationStatus === 'In Progress').length,
    [evaluations]
  );

  const pendingOnlyCount = useMemo(
    () => evaluations.filter((e) => e.evaluationStatus === 'Pending').length,
    [evaluations]
  );

  // Filter handlers
  const handleApplyFilters = () => {
    setActiveFilters({
      exam: selectedExam,
      dept: selectedDept,
      evalStatus: selectedEvalStatus,
      subStatus: selectedSubStatus,
      search: searchQuery,
    });
  };

  const handleClearFilters = () => {
    setSelectedExam('ALL');
    setSelectedDept('ALL');
    setSelectedEvalStatus('ALL');
    setSelectedSubStatus('ALL');
    setSearchQuery('');
    setActiveFilters({
      exam: 'ALL',
      dept: 'ALL',
      evalStatus: 'ALL',
      subStatus: 'ALL',
      search: '',
    });
  };

  // Filtered dataset
  const filteredEvaluations = useMemo(() => {
    return evaluations.filter((item) => {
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
        activeFilters.subStatus !== 'ALL' &&
        item.submissionStatus !== activeFilters.subStatus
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
    });
  }, [evaluations, activeFilters]);

  const updateAndSaveRecords = (updated: CandidateEvaluationRecord) => {
    setEvaluations((prev) => {
      const next = prev.map((item) => (item.id === updated.id ? updated : item));
      return next;
    });
  };

  // Modal Action Handlers
  const handleOpenModal = async (record: CandidateEvaluationRecord) => {
    let recordToOpen = { ...record };

    if (!recordToOpen.questions || recordToOpen.questions.length < 100) {
      try {
        const detailsRes = await resultApi.getEvaluationDetails(recordToOpen.id);
        if (detailsRes && detailsRes.success && detailsRes.data) {
          const evalData = detailsRes.data.evaluation || detailsRes.data;
          const rawQuestions = evalData.breakdown || evalData.questions || evalData.evaluations || [];
          if (rawQuestions.length > 0) {
            const mappedQ: QuestionEvaluationItem[] = rawQuestions.map((e: any, qIdx: number) => {
              const qNo = e.questionNumber || qIdx + 1;

              const rawSection = e.section || '';
              const isSecA =
                rawSection === 'SECTION_A' ||
                rawSection === 'A' ||
                rawSection.includes('SECTION_A') ||
                (e.marks || e.maxMarks) === 1;
              const sectionKey = isSecA ? 'A' : 'B';

              const maxMarks =
                e.marks !== undefined ? e.marks :
                e.maxMarks !== undefined ? e.maxMarks :
                (isSecA ? 1 : 2);

              const candidateAns = e.candidateAnswer || '';
              const dbStatus = (e.status || '').toUpperCase();
              const isUnanswered =
                dbStatus === 'UNANSWERED' ||
                e.unanswered === true ||
                !candidateAns ||
                candidateAns === 'Unanswered';
              const isCorrect =
                dbStatus === 'CORRECT' ||
                e.isCorrect === true ||
                (!isUnanswered && candidateAns && candidateAns === e.correctAnswer);

              const awardedMarks =
                e.awardedMarks !== undefined ? e.awardedMarks :
                e.score !== undefined ? e.score :
                (isCorrect ? maxMarks : (isUnanswered ? 0 : (isSecA ? -1 : -2)));

              const frontendStatus: 'Correct' | 'Incorrect' | 'Unanswered' =
                isUnanswered ? 'Unanswered' : isCorrect ? 'Correct' : 'Incorrect';

              return {
                id: qIdx + 1,
                questionNumber: qNo,
                section: sectionKey,
                sectionName: e.sectionName || (isSecA ? 'English & Analytical Skills' : 'Discipline-Specific'),
                questionText: e.questionText || `Question ${qNo}`,
                candidateAnswer: isUnanswered ? '' : candidateAns,
                correctAnswer: e.correctAnswer || '',
                maxMarks,
                awardedMarks,
                status: frontendStatus,
              };
            });
            recordToOpen = {
              ...recordToOpen,
              questions: mappedQ,
              totalQuestions: mappedQ.length,
              attemptedQuestions: evalData.attemptedCount ?? (100 - (evalData.unansweredCount ?? mappedQ.filter((q) => !q.candidateAnswer).length)),
              correctAnswers: evalData.correctCount ?? mappedQ.filter((q) => q.status === 'Correct').length,
              incorrectAnswers: evalData.incorrectCount ?? mappedQ.filter((q) => q.status === 'Incorrect').length,
              unansweredQuestions: evalData.unansweredCount ?? mappedQ.filter((q) => q.status === 'Unanswered').length,
              maxMarks: evalData.maxScore || evalData.maxMarks || 150,
              marksObtained: evalData.totalScore ?? recordToOpen.marksObtained,
              percentage: evalData.percentage ?? recordToOpen.percentage,
              evaluationStatus: evalData.verified ? 'Verified' : (evalData.evaluationStatus || recordToOpen.evaluationStatus),
              verificationStatus: evalData.verified ? 'Verified' : 'Unverified',
              evaluatorNotes: evalData.evaluatorNotes || recordToOpen.evaluatorNotes || '',
            };
          }
        }
      } catch (err) {
        console.warn('Failed to fetch detailed evaluation:', err);
      }
    }

    if (recordToOpen.evaluationStatus === 'Pending') {
      recordToOpen = {
        ...recordToOpen,
        evaluationStatus: 'In Progress',
      };
      updateAndSaveRecords(recordToOpen);
    }
    setSelectedRecord(recordToOpen);
    setIsModalOpen(true);
  };

  const handleSaveDraftEvaluation = async (updated: CandidateEvaluationRecord) => {
    try {
      if (updated.id) {
        await resultApi.saveDraftEvaluation(updated.id, {
          evaluatorNotes: updated.evaluatorNotes,
          questions: updated.questions,
        });
      }
    } catch (e) {
      console.warn('Backend draft save warning:', e);
    }
    updateAndSaveRecords(updated);
    setIsModalOpen(false);
    showToast(`Evaluation draft saved successfully for ${updated.candidateAppId}.`, 'success');
  };

  const handleFinalizeEvaluation = async (updated: CandidateEvaluationRecord) => {
    const verifiedRecord: CandidateEvaluationRecord = {
      ...updated,
      evaluationStatus: 'Verified',
      verificationStatus: 'Verified',
    };
    try {
      if (verifiedRecord.id || verifiedRecord.candidateAppId) {
        const targetId = verifiedRecord.id || verifiedRecord.candidateAppId;
        const res = await resultApi.finalizeEvaluation(targetId, verifiedRecord.evaluatorNotes, verifiedRecord.candidateAppId);
        if (res && !res.success && res.message) {
          showToast(`Finalize notice: ${res.message}`, 'warning');
        }
        // Also call verifyEvaluation to ensure verification status is fully confirmed
        try {
          await resultApi.verifyEvaluation(targetId, verifiedRecord.evaluatorNotes || 'Verified by examination evaluator', verifiedRecord.candidateAppId);
        } catch {
          // non-blocking
        }
      }
    } catch (e: any) {
      console.warn('Backend finalize call error:', e);
    }
    updateAndSaveRecords(verifiedRecord);
    setIsModalOpen(false);

    showToast(`Evaluation finalized & verified for ${verifiedRecord.candidateAppId} — Score: ${verifiedRecord.marksObtained}/${verifiedRecord.maxMarks} (${verifiedRecord.percentage}%).`, 'success');
  };

  const handleVerifyEvaluation = async (updated: CandidateEvaluationRecord) => {
    try {
      if (updated.id || updated.candidateAppId) {
        const targetId = updated.id || updated.candidateAppId;
        const res = await resultApi.verifyEvaluation(targetId, updated.evaluatorNotes || 'Verified by examination evaluator', updated.candidateAppId);
        if (res && !res.success && res.message) {
          showToast(`Verification failed: ${res.message}`, 'error');
          return;
        }
      }
    } catch (e: any) {
      console.warn('Backend verification call error:', e);
      showToast(`Verification error: ${e?.message || 'Failed to verify evaluation'}`, 'error');
      return;
    }

    updateAndSaveRecords({
      ...updated,
      evaluationStatus: 'Verified',
      verificationStatus: 'Verified',
    });
    setIsModalOpen(false);

    showToast(`Evaluation verified for ${updated.candidateAppId}.`, 'success');
  };

  const handleConfirmMarkReady = async () => {
    try {
      setIsMarkingReady(true);
      const res = await resultApi.markEvaluationsReady(
        readyNotes || 'Evaluations certified and verified by Examination In-Charge.'
      );
      if (res && res.success) {
        setWorkflowState('READY_FOR_PUBLISHING');
        showToast('All verified evaluations have been marked READY FOR PUBLISHING.', 'success');
        setShowMarkReadyModal(false);
        setEvaluations((prev) =>
          prev.map((e) => ({
            ...e,
            evaluationStatus: 'Verified',
            verificationStatus: 'Verified',
          }))
        );
      } else {
        showToast(res.error || 'Failed to mark evaluations ready.', 'error');
      }
    } catch (e: any) {
      showToast(e.message || 'Error updating workflow status.', 'error');
    } finally {
      setIsMarkingReady(false);
    }
  };

  const validDepartmentsList = DEPARTMENTS.filter((d) => !d.isPlaceholder);

  return (
    <div className="p-6 lg:p-8 max-w-screen-xl space-y-6">
      {/* 3. PAGE HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageHeader
          title="Evaluation Management"
          subtitle="Review examination submissions, evaluate responses, verify scores, and prepare results for processing."
          breadcrumb="Evaluation Management"
          showBack={true}
          backTo="/admin/dashboard"
        />
      </div>

      {/* View Switcher Tabs */}
      <div className="flex items-center gap-2 border-b border-gray-200 pb-3">
        <button
          onClick={() => setMainView('submissions')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
            mainView === 'submissions'
              ? 'bg-navy-900 text-white shadow-sm'
              : 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200'
          }`}
        >
          <CheckSquare size={16} />
          Submissions Evaluation
        </button>
        <button
          onClick={() => setMainView('cleared_excel')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
            mainView === 'cleared_excel'
              ? 'bg-emerald-700 text-white shadow-sm'
              : 'bg-white text-emerald-800 hover:bg-emerald-50 border border-emerald-200'
          }`}
        >
          <FileSpreadsheet size={16} />
          Cleared Candidates Excel Sheet
        </button>
      </div>

      {mainView === 'cleared_excel' ? (
        <ClearedCandidatesExcelManager initialDept="ALL" showTitle={false} />
      ) : (
        <>
      {/* 5. SUMMARY CARDS (5 Dynamic Cards) */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <SummaryCard
          title="Total Submissions"
          value={totalSubmissions}
          subtitle="Enrolled candidate records"
          icon={CheckSquare}
          iconColor="text-navy-700"
          iconBg="bg-navy-50"
        />
        <SummaryCard
          title="Pending Evaluation"
          value={pendingCount}
          subtitle="Awaiting/In Progress scoring"
          icon={Clock}
          iconColor={pendingCount > 0 ? 'text-amber-700' : 'text-emerald-700'}
          iconBg={pendingCount > 0 ? 'bg-amber-50' : 'bg-emerald-50'}
        />
        <SummaryCard
          title="Evaluated"
          value={evaluatedCount}
          subtitle="Scored, awaiting verification"
          icon={Award}
          iconColor="text-indigo-700"
          iconBg="bg-indigo-50"
        />
        <SummaryCard
          title="Verified"
          value={verifiedCount}
          subtitle="Verified for result processing"
          icon={ShieldCheck}
          iconColor="text-emerald-700"
          iconBg="bg-emerald-50"
        />
        <SummaryCard
          title="Completion Status"
          value={`${completionPercentage}%`}
          subtitle={`${verifiedCount} of ${totalSubmissions} Verified`}
          icon={PieChart}
          iconColor="text-blue-700"
          iconBg="bg-blue-50"
        />
      </div>

      {/* EVALUATION OVERVIEW */}
      <div className="card p-5">
        <div className="flex items-center gap-2 mb-3 border-b border-gray-100 pb-2">
          <PieChart size={16} className="text-navy-700" />
          <h3 className="text-sm font-semibold text-gray-900">Evaluation Overview</h3>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div className="p-2.5 bg-gray-50 rounded border border-gray-100 flex flex-col justify-between">
            <span className="text-gray-600 font-medium">Total Submissions</span>
            <span className="font-mono font-bold text-gray-900 text-sm mt-1">{totalSubmissions}</span>
          </div>
          <div className="p-2.5 bg-amber-50/60 rounded border border-amber-100 flex flex-col justify-between">
            <span className="text-amber-800 font-medium">Pending</span>
            <span className="font-mono font-bold text-amber-900 text-sm mt-1">{pendingOnlyCount}</span>
          </div>
          <div className="p-2.5 bg-blue-50/60 rounded border border-blue-100 flex flex-col justify-between">
            <span className="text-blue-800 font-medium">In Progress</span>
            <span className="font-mono font-bold text-blue-900 text-sm mt-1">{inProgressCount}</span>
          </div>
          <div className="p-2.5 bg-indigo-50/60 rounded border border-indigo-100 flex flex-col justify-between">
            <span className="text-indigo-800 font-medium">Evaluated</span>
            <span className="font-mono font-bold text-indigo-900 text-sm mt-1">{evaluatedCount}</span>
          </div>
          <div className="p-2.5 bg-emerald-50/60 rounded border border-emerald-100 flex flex-col justify-between">
            <span className="text-emerald-800 font-medium">Verified</span>
            <span className="font-mono font-bold text-emerald-900 text-sm mt-1">{verifiedCount}</span>
          </div>
          <div className="p-2.5 bg-navy-900 text-white rounded flex flex-col justify-between font-semibold">
            <span className="text-navy-100">Ready for Results</span>
            <span className="font-mono font-bold text-emerald-300 text-sm mt-1">{verifiedCount}</span>
          </div>
        </div>
      </div>

      {/* 7. FILTER AND SEARCH AREA */}
      <div className="card p-5">
        <div className="flex items-center justify-between mb-4 border-b border-gray-100 pb-3">
          <div className="flex items-center gap-2">
            <Filter size={16} className="text-navy-700" />
            <h3 className="text-sm font-semibold text-gray-900">Filter Submissions</h3>
          </div>
          <span className="text-xs text-gray-500 font-mono">
            Showing {filteredEvaluations.length} of {totalSubmissions} records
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

          {/* Submission Status Filter */}
          <div>
            <label className="form-label">Submission Status</label>
            <select
              className="form-select text-xs"
              value={selectedSubStatus}
              onChange={(e) => setSelectedSubStatus(e.target.value)}
            >
              <option value="ALL">All Submission Statuses</option>
              <option value="Submitted">Submitted</option>
              <option value="Auto-Submitted">Auto-Submitted</option>
              <option value="In Progress">In Progress</option>
              <option value="Not Started">Not Started</option>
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
              <option value="In Progress">In Progress</option>
              <option value="Evaluated">Evaluated</option>
              <option value="Verified">Verified</option>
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
        <div className="flex items-center justify-end gap-2 border-t border-gray-100 pt-3">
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

      {/* 8. EVALUATION TABLE */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">
              Candidate Examination Submissions & Evaluation Records
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Review candidate answer sheets, evaluate response scores, and certify verified evaluations for result processing.
            </p>
          </div>
          <span className="text-xs font-mono font-medium text-navy-800 bg-navy-50 px-2.5 py-1 rounded border border-navy-100">
            {filteredEvaluations.length} Submissions Listed
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="table-header">
                <th className="px-4 py-3 text-left w-14">S.No.</th>
                <th className="px-4 py-3 text-left">Candidate/Application ID</th>
                <th className="px-4 py-3 text-left">Department</th>
                <th className="px-4 py-3 text-left">Examination</th>
                <th className="px-4 py-3 text-left">Submission Status</th>
                <th className="px-4 py-3 text-left">Submitted At</th>
                <th className="px-4 py-3 text-left">Marks Obtained</th>
                <th className="px-4 py-3 text-left">Evaluation Status</th>
                <th className="px-4 py-3 text-center w-36">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {isLoading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-gray-500 text-xs">
                    Loading evaluations from database...
                  </td>
                </tr>
              ) : filteredEvaluations.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-gray-500 text-xs">
                    No candidate evaluation records match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredEvaluations.map((record, idx) => {
                  // Determine Action button label & variant based on requirement #9
                  let actionLabel = 'View';
                  let actionIcon = Eye;
                  let buttonVariant: 'primary' | 'secondary' | 'success' | 'warning' = 'secondary';

                  if (record.evaluationStatus === 'Pending') {
                    actionLabel = 'Start Evaluation';
                    actionIcon = Play;
                    buttonVariant = 'primary';
                  } else if (record.evaluationStatus === 'In Progress') {
                    actionLabel = 'Continue Evaluation';
                    actionIcon = Edit3;
                    buttonVariant = 'warning';
                  } else if (record.evaluationStatus === 'Evaluated') {
                    actionLabel = 'Review';
                    actionIcon = FileCheck;
                    buttonVariant = 'secondary';
                  } else if (record.evaluationStatus === 'Verified') {
                    actionLabel = 'View';
                    actionIcon = Eye;
                    buttonVariant = 'secondary';
                  }

                  return (
                    <tr key={record.id} className="table-row-hover">
                      <td className="px-4 py-3 text-gray-400 font-mono text-xs">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-navy-900 text-xs">
                        <div className="flex items-center gap-1.5">
                          <span>{record.candidateAppId}</span>
                          {record.isTestRecord && (
                            <span className="px-1.5 py-0.5 text-[9px] font-semibold bg-purple-100 text-purple-800 border border-purple-200 rounded tracking-wide">
                              TEST
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-gray-900">
                        {record.departmentName}
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-600">
                        {record.examination}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={record.submissionStatus} />
                      </td>
                      <td className="px-4 py-3 text-xs font-mono text-gray-600 whitespace-nowrap">
                        {record.submittedAt}
                      </td>
                      <td className="px-4 py-3 text-xs font-mono font-bold text-gray-900 whitespace-nowrap">
                        {record.marksObtained !== null ? (
                          <span className="text-emerald-800">
                            {record.marksObtained} / {record.maxMarks}{' '}
                            <span className="text-xs font-normal text-emerald-600">
                              ({record.percentage}%)
                            </span>
                          </span>
                        ) : (
                          <span className="text-gray-400 font-normal">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={record.evaluationStatus} />
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Button
                          variant={buttonVariant}
                          size="sm"
                          icon={actionIcon}
                          onClick={() => handleOpenModal(record)}
                        >
                          {actionLabel}
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-3 bg-gray-50 border-t border-gray-100 flex items-center justify-end text-xs text-gray-500">
          <span>
            {filteredEvaluations.length} records listed
          </span>
        </div>
      </div>
      </>
      )}

      {/* 10. EVALUATION DETAILS MODAL / DRAWER */}
      <EvaluationDetailModal
        isOpen={isModalOpen}
        record={selectedRecord}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSaveDraftEvaluation}
        onFinalize={handleFinalizeEvaluation}
        onVerify={handleVerifyEvaluation}
      />

      {/* READY FOR PUBLISHING CONFIRMATION MODAL */}
      {showMarkReadyModal && (
        <div className="fixed inset-0 z-60 bg-navy-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-2xl border border-gray-200 max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-purple-900 text-white px-6 py-4 flex items-center justify-between border-b border-purple-800">
              <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-2">
                <Send size={18} className="text-purple-300" />
                Mark Evaluations Ready for Publishing
              </h3>
              <button
                onClick={() => setShowMarkReadyModal(false)}
                className="text-purple-200 hover:text-white transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs text-gray-700 leading-relaxed">
                As <strong>Examination In-Charge</strong>, submitting this action certifies that candidate responses have been scored, marks validated within <strong>0–150</strong>, and results are ready for Result Director ranking and Associate Dean publishing.
              </p>

              <div className="p-3.5 bg-purple-50 rounded-lg border border-purple-200 text-xs text-purple-950 font-mono space-y-1">
                <p>Total Evaluations: <strong>{totalSubmissions} Candidates</strong></p>
                <p>Verified Records: <strong>{verifiedCount} Verified</strong></p>
                <p>Workflow Transition: <strong>EVALUATION_IN_PROGRESS &rarr; READY_FOR_PUBLISHING</strong></p>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Certification Notes / Remarks (Optional)
                </label>
                <textarea
                  rows={2}
                  value={readyNotes}
                  onChange={(e) => setReadyNotes(e.target.value)}
                  placeholder="e.g., All 13 department scripts scored and certified clash-free..."
                  className="w-full text-xs p-2.5 border border-gray-300 rounded focus:ring-1 focus:ring-purple-700"
                />
              </div>

              <div className="p-3 bg-amber-50 rounded border border-amber-200 text-amber-900 text-[11px] leading-relaxed">
                <p className="font-semibold flex items-center gap-1 text-amber-950">
                  <AlertCircle size={13} className="shrink-0" /> Authorization Reminder
                </p>
                <p className="mt-0.5">
                  The Examination In-Charge does not possess permission to publish final results directly. Once marked ready, the Result Director will process rankings and the Associate Dean will publish official results.
                </p>
              </div>
            </div>

            <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-3">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowMarkReadyModal(false)}
                disabled={isMarkingReady}
              >
                Cancel
              </Button>

              <Button
                variant="primary"
                size="sm"
                icon={Send}
                onClick={handleConfirmMarkReady}
                disabled={isMarkingReady}
                className="bg-purple-700 hover:bg-purple-800 text-white"
              >
                {isMarkingReady ? 'Certifying...' : 'Certify & Mark Ready for Publishing'}
              </Button>
            </div>
          </div>
        </div>
      )}

      <ToastContainer toasts={toasts} onClose={removeToast} />
    </div>
  );
};

export default EvaluationManagement;
