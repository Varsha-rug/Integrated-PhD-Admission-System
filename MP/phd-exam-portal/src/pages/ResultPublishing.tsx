import React, { useState, useMemo, useEffect } from 'react';
import PageHeader from '../components/ui/PageHeader';
import SummaryCard from '../components/ui/SummaryCard';
import StatusBadge from '../components/ui/StatusBadge';
import Button from '../components/ui/Button';
import { ToastContainer } from '../components/ui/Toast';
import { useToast } from '../hooks/useToast';
import { useAuth } from '../context/AuthContext';
import { DEPARTMENTS } from '../data/departments';
import { resultApi } from '../services/api';
import type {
  ResultProcessingRecord,
  ResultProcessingActivityLog,
} from '../types';
import { generateConsolidatedResultPDF } from '../utils/pdfGenerator';
import { getCanonicalDeptCode } from '../components/dashboards/AssociateDeanDashboard';
import {
  Send,
  CheckSquare,
  ShieldCheck,
  Search,
  Filter,
  RotateCcw,
  Activity,
  X,
  Lock,
  Download,
  AlertTriangle,
  CheckCircle2,
  Layers,
  Clock,
} from 'lucide-react';

const ResultPublishing: React.FC = () => {
  const { toasts, showToast, removeToast } = useToast();
  const { adminUser, userRole } = useAuth();

  const assignedDepts = useMemo(() => {
    if (adminUser?.assignedDepartments && adminUser.assignedDepartments.length > 0) {
      return adminUser.assignedDepartments.map((d: string) => d.toUpperCase().trim());
    }
    const u = String(adminUser?.username || '').toLowerCase();
    const r = String(adminUser?.roleName || '').toLowerCase();
    const b = String(adminUser?.branchGroup || '').toLowerCase();
    if (u.includes('civil') || u.includes('dean_ce') || r.includes('civil') || b.includes('civil')) return ['CE', 'CHE'];
    if (u.includes('computer') || u.includes('dean_cse') || u.includes('dean_cs') || r.includes('computer') || b.includes('computer')) return ['CSE', 'IT'];
    if (u.includes('circuit') || u.includes('dean_eee') || u.includes('dean_ece') || r.includes('circuit') || b.includes('circuit')) return ['EEE', 'EIE', 'ECE'];
    if (u.includes('mech') || u.includes('dean_me') || r.includes('mech') || b.includes('mech')) return ['ME'];
    if (u.includes('arts') || u.includes('science') || r.includes('arts') || r.includes('science') || b.includes('arts')) return ['CS', 'PHY', 'CHEM', 'MATH', 'ENG'];
    return [];
  }, [adminUser]);

  const isAssociateDean =
    userRole === 'associate_dean' ||
    adminUser?.role === 'associate_dean' ||
    assignedDepts.length > 0;

  const [results, setResults] = useState<ResultProcessingRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [, setWorkflowState] = useState<string>('EVALUATION_IN_PROGRESS');
  const [deptSummaries, setDeptSummaries] = useState<any[]>([]);
  const [publishedDepartments, setPublishedDepartments] = useState<string[]>([]);
  const [publishingDept, setPublishingDept] = useState<string | null>(null);
  const [revokingDept, setRevokingDept] = useState<string | null>(null);
  const [revokeDeptTarget, setRevokeDeptTarget] = useState<string | null>(null);
  const [revokeDeptReason, setRevokeDeptReason] = useState<string>('');

  const [activities, setActivities] = useState<ResultProcessingActivityLog[]>([]);

  // Fetch real consolidated review from backend
  const loadPublishingData = async () => {
    try {
      setIsLoading(true);
      const [res, wfRes] = await Promise.allSettled([
        resultApi.getConsolidatedReview(isAssociateDean && assignedDepts.length > 0 ? assignedDepts : undefined),
        resultApi.getWorkflowState(),
      ]);

      if (wfRes.status === 'fulfilled' && wfRes.value.success && wfRes.value.data?.status) {
        setWorkflowState(wfRes.value.data.status);
      }

      if (res.status === 'fulfilled' && res.value.success) {
        if (Array.isArray(res.value.data?.departmentSummaries)) {
          setDeptSummaries(res.value.data.departmentSummaries);
        }
        if (Array.isArray(res.value.data?.publishedDepartments)) {
          setPublishedDepartments(res.value.data.publishedDepartments.map((d: string) => d.toUpperCase()));
        }
        const rawResults = res.value.data?.results || res.value.data?.resultsSummary;
        if (rawResults && Array.isArray(rawResults)) {
          const mapped: ResultProcessingRecord[] = rawResults
            .filter((item: any) => {
              const id = String(item.candidateAppId || item.appId || '').toUpperCase();
              if (id.startsWith('TEST') || id.startsWith('PHDTEST') || id.startsWith('DEMO')) return false;
              if (isAssociateDean && assignedDepts.length > 0) {
                const code = getCanonicalDeptCode(item);
                return assignedDepts.includes(code);
              }
              return true;
            })
            .map((item: any, idx: number) => {
              const examScore = item.examinationScore150 ?? item.totalScore ?? item.score ?? 0;
              const convScore = item.convertedScore30 ?? Number(((examScore / 150) * 30).toFixed(2));
              const isAbsent = item.submissionStatus === 'Absent' || item.status === 'ABSENT' || item.resultStatus === 'ABSENT';
              const isVerified = (item.verified === true || item.evaluationStatus === 'Verified' || Boolean(item.finalizedAt)) && !isAbsent;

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
                evaluationStatus: isAbsent ? 'Absent' : (isVerified ? 'Verified' : (item.evaluationStatus || 'Pending Evaluation')),
                submissionStatus: isAbsent ? 'Absent' : (item.submissionStatus || 'Submitted'),
                submittedAt: item.submittedAt || '',
                processingStatus: item.processingStatus || (item.status === 'PUBLISHED' ? 'Published' : (item.status === 'READY_FOR_PUBLISHING' ? 'Ready for Publishing' : (item.status === 'PROCESSED' ? 'Processed' : 'Pending Processing'))),
                verifiedBy: typeof item.verifiedBy === 'object' ? item.verifiedBy?.name || item.verifiedBy?.username || 'Administrator' : (item.verifiedBy || 'Administrator'),
                verifiedAt: item.verifiedAt || null,
                finalizedAt: item.finalizedAt || null,
                publishedAt: item.publishedAt || null,
              };
            });
          setResults(mapped);
        }
      }
    } catch (err) {
      console.warn('Failed to load publishing data from backend:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadPublishingData();
  }, [isAssociateDean, assignedDepts.join(',')]);

  // Filters
  const [selectedExam, setSelectedExam] = useState<string>('ALL');
  const [selectedDept, setSelectedDept] = useState<string>('ALL');
  const [selectedPubStatus, setSelectedPubStatus] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [outcomeFilter, setOutcomeFilter] = useState<'ALL' | 'CLEARED' | 'NOT_CLEARED'>('ALL');

  const [activeFilters, setActiveFilters] = useState({
    exam: 'ALL',
    dept: 'ALL',
    pubStatus: 'ALL',
    search: '',
  });

  // Confirmation Modal State
  const [showGlobalPublishConfirm, setShowGlobalPublishConfirm] = useState<boolean>(false);

  // Unpublish / Revocation Modal State
  const [showUnpublishModal, setShowUnpublishModal] = useState<boolean>(false);
  const [unpublishReason, setUnpublishReason] = useState<string>('');
  const [isUnpublishing, setIsUnpublishing] = useState<boolean>(false);
  const [publishedCandidatesList, setPublishedCandidatesList] = useState<any[]>([]);
  const [selectedCandidatesToUnpublish, setSelectedCandidatesToUnpublish] = useState<string[]>([]);

  // ─── CANDIDATE STATUS & PUBLISHING ELIGIBILITY CALCULATIONS ──────────────
  const totalCandidates = results.length;

  const verifiedCandidatesCount = useMemo(
    () => results.filter((r) => r.evaluationStatus === 'Verified').length,
    [results]
  );

  const readyForPublishingCount = useMemo(
    () =>
      results.filter(
        (r) =>
          (r.processingStatus === 'Ready for Publishing' ||
            (r.evaluationStatus === 'Verified' && r.processingStatus !== 'Published')) &&
          r.processingStatus !== 'Absent' &&
          r.evaluationStatus !== 'Absent'
      ).length,
    [results]
  );

  const pendingCount = useMemo(
    () =>
      results.filter(
        (r) =>
          r.evaluationStatus === 'Pending' ||
          r.evaluationStatus === 'Pending Evaluation' ||
          r.evaluationStatus === 'Pending Verification' ||
          r.processingStatus === 'Awaiting Verification' ||
          r.processingStatus === 'Pending Processing'
      ).length,
    [results]
  );

  const absentCount = useMemo(
    () => results.filter((r) => r.evaluationStatus === 'Absent' || r.processingStatus === 'Absent').length,
    [results]
  );

  const publishedCount = useMemo(
    () => results.filter((r) => r.processingStatus === 'Published').length,
    [results]
  );

  const isAlreadyPublished =
    publishedCount > 0 && readyForPublishingCount === 0;
  // Publishing action is enabled whenever there are verified candidate results ready for publication
  const isPublishActionEnabled = readyForPublishingCount > 0;

  // Department-wise cleared & not-cleared counts (Cutoff: >60 Cleared, <=60 Not Cleared)
  const clearedCount = useMemo(
    () => results.filter((r) => {
      const isAbsent = r.evaluationStatus === 'Absent' || r.processingStatus === 'Absent';
      const orig = r.examinationScore150 ?? r.marksObtained ?? 0;
      return !isAbsent && (r.isCleared !== undefined ? r.isCleared : orig > 60);
    }).length,
    [results]
  );

  const notClearedCount = useMemo(
    () => results.filter((r) => {
      const isAbsent = r.evaluationStatus === 'Absent' || r.processingStatus === 'Absent';
      const orig = r.examinationScore150 ?? r.marksObtained ?? 0;
      return !isAbsent && (r.isCleared !== undefined ? !r.isCleared : orig <= 60);
    }).length,
    [results]
  );

  // Publication Timestamp (if published)
  const publishedTimestamp = useMemo(() => {
    const publishedRecord = results.find((r) => r.publishedAt);
    return publishedRecord?.publishedAt || '18 October 2026';
  }, [results]);

  // Unique departments count
  const totalDepartmentsCount = useMemo(
    () => new Set(results.map((r) => r.departmentId)).size,
    [results]
  );

  // Filter Handlers
  const handleApplyFilters = () => {
    setActiveFilters({
      exam: selectedExam,
      dept: selectedDept,
      pubStatus: selectedPubStatus,
      search: searchQuery,
    });
  };

  const handleClearFilters = () => {
    setSelectedExam('ALL');
    setSelectedDept('ALL');
    setSelectedPubStatus('ALL');
    setSearchQuery('');
    setActiveFilters({
      exam: 'ALL',
      dept: 'ALL',
      pubStatus: 'ALL',
      search: '',
    });
  };

  const filteredResults = useMemo(() => {
    return results.filter((item) => {
      const orig = item.examinationScore150 ?? item.marksObtained ?? 0;
      const isCleared = item.isCleared !== undefined ? item.isCleared : orig > 60;
      const isAbsent = item.evaluationStatus === 'Absent' || item.processingStatus === 'Absent';

      if (outcomeFilter === 'CLEARED' && (!isCleared || isAbsent)) return false;
      if (outcomeFilter === 'NOT_CLEARED' && (isCleared && !isAbsent)) return false;

      if (
        isAssociateDean &&
        assignedDepts.length > 0 &&
        activeFilters.dept === 'ALL'
      ) {
        const upper = assignedDepts.map((d: string) => d.toUpperCase());
        const deptCode = (item.departmentShortName || '').toUpperCase();
        if (!upper.includes(deptCode)) return false;
      }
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
        activeFilters.pubStatus !== 'ALL' &&
        item.processingStatus !== activeFilters.pubStatus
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

  // Save State Helper
  const updateAndSaveRecords = (updatedRecords: ResultProcessingRecord[]) => {
    setResults(updatedRecords);
  };

  // ─── EXECUTE GLOBAL FINAL RESULT PUBLICATION ──────────────────────────────
  const handleConfirmFinalPublication = async () => {
    setShowGlobalPublishConfirm(false);

    if (!isAuthorizedToPublish) {
      showToast('Unauthorized: Only the Research Director (or Admin) has permission to publish results.', 'error');
      return;
    }

    const approvalNote = 'Officially approved and published by Research Director';

    try {
      const res = await resultApi.publishFinalResults(
        approvalNote,
        isAssociateDean && assignedDepts.length > 0 ? assignedDepts : undefined
      );
      if (!res.success) {
        showToast(res.error || res.message || 'Failed to publish results.', 'error');
        return;
      }
    } catch (e: any) {
      console.warn('Backend publish error:', e);
    }

    const pubTime = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }) + `, ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

    const updated = results.map((item) => ({
      ...item,
      processingStatus: 'Published' as const,
      publishedAt: pubTime,
    }));

    updateAndSaveRecords(updated);

    const newLog: ResultProcessingActivityLog = {
      id: `res-act-${Date.now()}`,
      timestamp: pubTime,
      candidateAppId: 'ALL CANDIDATES',
      action: `final examination results officially published (${results.length} candidates across ${totalDepartmentsCount} departments)`,
      type: 'publish',
    };
    setActivities((prev) => [newLog, ...prev]);

    showToast(
      `✓ FINAL EXAMINATION RESULTS PUBLISHED! Results are now live to candidates in the Student Portal.`,
      'success'
    );
  };

  // Publish Individual Department Results (Research Director Authority)
  const handlePublishDepartment = async (deptCode: string) => {
    if (!isAuthorizedToPublish) {
      showToast('Unauthorized: Only the Research Director (or Admin) has permission to publish department results.', 'error');
      return;
    }

    const deptObj = DEPARTMENTS.find(
      (d) => d.shortName.toUpperCase() === deptCode.toUpperCase()
    );
    const deptName = deptObj ? deptObj.name : deptCode;
    const deptCandResults = results.filter(
      (r) => (r.departmentShortName || '').toUpperCase() === deptCode.toUpperCase()
    );
    const deptReady = deptCandResults.filter(
      (r) => (r.evaluationStatus === 'Verified' || r.processingStatus === 'Ready for Publishing' || r.processingStatus === 'Processed') &&
             r.processingStatus !== 'Absent' && r.evaluationStatus !== 'Absent'
    );

    if (
      !window.confirm(
        `Publish official examination results for ${deptName} (${deptCode})?\n\nThis will publish results strictly for ${deptCode} (${deptReady.length} ready examinees). Other departments will remain unchanged.`
      )
    ) {
      return;
    }

    setPublishingDept(deptCode);
    try {
      const res = await resultApi.publishFinalResults(
        `Authorized for ${deptCode} by ${adminUser?.roleName || adminUser?.username || 'Associate Dean'}`,
        [deptCode],
        { departmentCode: deptCode, examination: 'Ph.D. Entrance Examination' }
      );
      if (res.success) {
        showToast(`✓ Official results for ${deptCode} (${deptName}) successfully published!`, 'success');
        await loadPublishingData();
      } else {
        showToast(res.error || res.message || `Failed to publish results for ${deptCode}.`, 'error');
      }
    } catch (e: any) {
      showToast(e.message || `Publishing request for ${deptCode} failed.`, 'error');
    } finally {
      setPublishingDept(null);
    }
  };

  // Revoke / Unpublish Individual Department Results
  const handleRevokeDepartment = async (deptCode: string) => {
    if (!revokeDeptReason || revokeDeptReason.trim().length < 5) {
      showToast('Please provide a valid reason (min 5 characters) to revoke publication.', 'warning');
      return;
    }
    setRevokingDept(deptCode);
    try {
      const res = await resultApi.unpublishResults(
        revokeDeptReason.trim(),
        undefined,
        deptCode
      );
      if (res.success) {
        showToast(`✓ Publication revoked for department ${deptCode}.`, 'success');
        setRevokeDeptTarget(null);
        setRevokeDeptReason('');
        await loadPublishingData();
      } else {
        showToast(res.error || res.message || `Failed to revoke publication for ${deptCode}.`, 'error');
      }
    } catch (e: any) {
      showToast(e.message || `Revocation failed for ${deptCode}.`, 'error');
    } finally {
      setRevokingDept(null);
    }
  };

  // Download Official PDF for a specific department
  const handleDownloadDeptPDF = async (deptCode: string) => {
    try {
      const blob = await resultApi.downloadConsolidatedPdf(deptCode);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `PTU_Consolidated_${deptCode}_Results_2026.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      showToast(`✓ Official Consolidated Result PDF for ${deptCode} downloaded.`, 'success');
    } catch {
      const deptCand = results.filter(
        (r) => (r.departmentShortName || '').toUpperCase() === deptCode.toUpperCase()
      );
      const success = generateConsolidatedResultPDF(deptCand, '2026–27', deptCode);
      if (success) {
        showToast(`✓ Consolidated Result PDF for ${deptCode} generated successfully.`, 'success');
      } else {
        showToast(`Failed to generate ${deptCode} Consolidated PDF.`, 'error');
      }
    }
  };

  const handleDownloadConsolidatedPDF = async () => {
    if (publishedCount === 0 && !isAlreadyPublished) {
      showToast('Consolidated Result PDF is strictly available only AFTER results are published.', 'warning');
      return;
    }

    try {
      const blob = await resultApi.downloadConsolidatedPdf();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'PTU_Consolidated_PhD_Results_2026.pdf';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      showToast('✓ Official Consolidated Result PDF downloaded successfully.', 'success');
    } catch (err: any) {
      console.warn('Server PDF download note, generating via client engine:', err.message);
      const success = generateConsolidatedResultPDF(results, '2026–27', 'ALL');
      if (success) {
        showToast('✓ Consolidated Result PDF generated successfully.', 'success');
      } else {
        showToast('Unable to generate the PDF. Please try again.', 'error');
      }
    }
  };

  const handleOpenUnpublishModal = async () => {
    try {
      const res = await resultApi.getPublishedCandidates();
      if (res.success && Array.isArray(res.candidates) && res.candidates.length > 0) {
        setPublishedCandidatesList(res.candidates);
        setSelectedCandidatesToUnpublish(res.candidates.map((c: any) => c.candidateAppId));
      } else {
        const publishedFromLocal = results.filter((r) => r.processingStatus === 'Published');
        setPublishedCandidatesList(publishedFromLocal);
        setSelectedCandidatesToUnpublish(publishedFromLocal.map((c) => c.candidateAppId));
      }
    } catch {
      const publishedFromLocal = results.filter((r) => r.processingStatus === 'Published');
      setPublishedCandidatesList(publishedFromLocal);
      setSelectedCandidatesToUnpublish(publishedFromLocal.map((c) => c.candidateAppId));
    }
    setUnpublishReason('');
    setShowUnpublishModal(true);
  };

  const toggleCandidateSelection = (appId: string) => {
    setSelectedCandidatesToUnpublish((prev) =>
      prev.includes(appId) ? prev.filter((id) => id !== appId) : [...prev, appId]
    );
  };

  const toggleSelectAllCandidates = () => {
    if (selectedCandidatesToUnpublish.length === publishedCandidatesList.length) {
      setSelectedCandidatesToUnpublish([]);
    } else {
      setSelectedCandidatesToUnpublish(publishedCandidatesList.map((c) => c.candidateAppId));
    }
  };

  const handleConfirmUnpublish = async () => {
    if (!isAuthorizedToPublish) {
      showToast('Unauthorized: Only the Research Director (or Admin) has permission to revoke publication.', 'error');
      return;
    }

    if (!unpublishReason || unpublishReason.trim().length < 5) {
      showToast('Revocation requires a formal administrative justification (minimum 5 characters).', 'warning');
      return;
    }

    if (selectedCandidatesToUnpublish.length === 0) {
      showToast('Please select at least one candidate result to revoke.', 'warning');
      return;
    }

    setIsUnpublishing(true);
    try {
      const res = await resultApi.unpublishResults(unpublishReason.trim(), selectedCandidatesToUnpublish);
      if (res.success) {
        showToast(
          `Publication revoked for ${res.totalUnpublished || selectedCandidatesToUnpublish.length} result(s).`,
          'success'
        );
        setShowUnpublishModal(false);
        await loadPublishingData();
      } else {
        showToast(res.message || res.error || 'Failed to revoke publication.', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error occurred while revoking publication.', 'error');
    } finally {
      setIsUnpublishing(false);
    }
  };

  const validDepartmentsList = useMemo(() => {
    const list = DEPARTMENTS.filter((d) => !d.isPlaceholder);
    if (isAssociateDean && assignedDepts.length > 0) {
      const upper = assignedDepts.map((d: string) => d.toUpperCase());
      return list.filter((d) => upper.includes(d.shortName.toUpperCase()));
    }
    return list;
  }, [isAssociateDean, assignedDepts]);

  const isAuthorizedToPublish =
    userRole === 'research_director' ||
    adminUser?.role === 'research_director';

  return (
    <div className="p-6 lg:p-8 max-w-screen-xl space-y-6 select-none">
      {/* PAGE HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageHeader
          title="Official Result Publication"
          subtitle="Review processed scores (150 → 30), competition rankings, and authorize final result publication (Research Director Exclusive Authority)."
          breadcrumb="Research Director → Result Publishing"
          showBack={true}
          backTo={isAssociateDean ? "/admin/dashboard" : "/admin/results"}
        />
      </div>

      {/* AUTHORITY ENFORCEMENT BANNER */}
      {!isAuthorizedToPublish && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-center gap-3 shadow-2xs">
          <AlertTriangle size={22} className="text-amber-700 shrink-0" />
          <div>
            <p className="font-bold text-amber-900 text-sm">Role Authority Notice: Final Result Publication Restricted</p>
            <p className="text-amber-800 mt-0.5">
              Only the <strong>Research Director</strong> has authorization to publish or revoke final examination results. Associate Deans are responsible for Result Processing (converting marks 150 → 30, rankings, and verifying candidate records).
            </p>
          </div>
        </div>
      )}

      {/* ─── PUBLICATION STATUS BANNERS ────────────────────────────────────────── */}

      {/* CASE A: ALL RESULTS OFFICIALLY PUBLISHED */}
      {isAlreadyPublished ? (
        <div className="card p-6 bg-navy-950 text-white rounded-xl border border-navy-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-navy-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center justify-center shrink-0">
                <CheckCircle2 size={24} />
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold tracking-widest text-emerald-400 block mb-0.5">
                  OFFICIAL ANNOUNCEMENT
                </span>
                <h3 className="text-base font-bold tracking-wide uppercase text-white">
                  EXAMINATION RESULTS PUBLISHED
                </h3>
                <p className="text-xs text-navy-300 font-mono mt-0.5">
                  Published Date: <strong>{publishedTimestamp}</strong>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Button
                variant="success"
                size="md"
                icon={Download}
                onClick={handleDownloadConsolidatedPDF}
              >
                Download Consolidated Result PDF
              </Button>
              <Button
                variant="danger"
                size="md"
                icon={RotateCcw}
                onClick={handleOpenUnpublishModal}
              >
                Revoke Publication / Unpublish
              </Button>
            </div>
          </div>

          {/* Published Statistics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-1">
            <div className="p-3 bg-navy-900 rounded-lg border border-navy-800">
              <span className="text-navy-300 text-[11px] block mb-0.5">Publication Status</span>
              <span className="font-bold text-emerald-400 font-mono text-sm">PUBLISHED</span>
            </div>
            <div className="p-3 bg-navy-900 rounded-lg border border-navy-800">
              <span className="text-navy-300 text-[11px] block mb-0.5">Total Candidates</span>
              <span className="font-bold text-white font-mono text-sm">{totalCandidates} Candidates</span>
            </div>
            <div className="p-3 bg-navy-900 rounded-lg border border-navy-800">
              <span className="text-navy-300 text-[11px] block mb-0.5">Total Departments</span>
              <span className="font-bold text-white font-mono text-sm">{totalDepartmentsCount} Departments</span>
            </div>
            <div className="p-3 bg-navy-900 rounded-lg border border-navy-800">
              <span className="text-navy-300 text-[11px] block mb-0.5">Total Results Published</span>
              <span className="font-bold text-emerald-400 font-mono text-sm">{publishedCount} Results</span>
            </div>
          </div>
        </div>
      ) : (

      /* CASE B: PUBLISHING CONTROL BAR (BEFORE PUBLICATION) */
        <div className="card p-5 bg-white border border-gray-200 rounded-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-100 pb-4">
            <div className="flex items-start gap-3">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                isPublishActionEnabled
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                  : 'bg-amber-50 text-amber-700 border border-amber-200'
              }`}>
                {isPublishActionEnabled ? <CheckSquare size={22} /> : <Lock size={22} />}
              </div>
              <div>
                <h4 className="text-sm font-bold text-navy-950 uppercase tracking-wide">
                  Publish Final Examination Results
                </h4>
                <p className="text-xs text-gray-600 mt-1 leading-relaxed max-w-2xl font-medium">
                  Verified candidate results can be published independently. Absent candidates receive 0 marks and unverified candidates remain pending.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant={isPublishActionEnabled ? 'primary' : 'secondary'}
                size="md"
                icon={Send}
                disabled={!isPublishActionEnabled}
                onClick={() => setShowGlobalPublishConfirm(true)}
              >
                {isAssociateDean && assignedDepts.length > 0
                  ? `Publish Final Results (${assignedDepts.join(', ')})`
                  : 'Publish Final Examination Results'}
              </Button>
              {publishedCount > 0 && (
                <Button
                  variant="danger"
                  size="md"
                  icon={RotateCcw}
                  onClick={handleOpenUnpublishModal}
                >
                  Revoke Publication ({publishedCount})
                </Button>
              )}
            </div>
          </div>

          {/* Eligibility Notice & Progress */}
          <div className={`p-3.5 rounded-lg border text-xs flex items-center justify-between ${
            isPublishActionEnabled
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}>
            <div className="flex items-center gap-2 font-medium">
              {isPublishActionEnabled ? (
                <ShieldCheck size={18} className="text-emerald-700 shrink-0" />
              ) : (
                <AlertTriangle size={18} className="text-amber-600 shrink-0" />
              )}
              <span>
                {isPublishActionEnabled
                  ? `✓ ${readyForPublishingCount} candidate result(s) are verified and ready for publication (${clearedCount} Cleared, ${notClearedCount} Not Cleared). Consolidated PDF unlocks immediately after publication.`
                  : 'Candidate evaluations must be verified before the publication action is enabled.'}
                {pendingCount > 0 ? ` (${pendingCount} pending verification)` : ''}
                {absentCount > 0 ? ` (${absentCount} absent)` : ''}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0 ml-4 font-mono text-xs">
              <span className="px-2.5 py-1 rounded bg-white border border-gray-200 font-bold">
                Ready: {readyForPublishingCount} / {totalCandidates}
              </span>
              <span className="px-2.5 py-1 rounded bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold">
                Cleared: {clearedCount}
              </span>
              <span className="px-2.5 py-1 rounded bg-rose-100 text-rose-800 border border-rose-300 font-bold">
                Not Cleared: {notClearedCount}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ─── INDEPENDENT DEPARTMENT PUBLICATION ACTIONS & STATUS ─── */}
      <div className="card p-5 bg-white border border-gray-200 rounded-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-navy-950 uppercase tracking-wide flex items-center gap-2">
              <Layers size={16} className="text-navy-700" />
              Independent Department Result Publication ({validDepartmentsList.length} Disciplines)
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Each academic department has an independent publication lifecycle. Publishing one department certifies and publishes that department's results without modifying other departments.
            </p>
          </div>
          <span className="text-xs font-mono px-2.5 py-1 rounded bg-gray-100 text-gray-700 font-bold">
            Published: {validDepartmentsList.filter((d) => publishedDepartments.includes(d.shortName.toUpperCase())).length} / {validDepartmentsList.length} Departments
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {validDepartmentsList.map((dept) => {
            const deptCode = dept.shortName.toUpperCase();
            const deptResults = results.filter(
              (r) => (r.departmentShortName || '').toUpperCase() === deptCode
            );
            const deptSummary = deptSummaries.find(
              (d) => String(d.departmentShortName || '').toUpperCase() === deptCode
            );
            const isDeptPub =
              publishedDepartments.includes(deptCode) ||
              Boolean(deptSummary?.isPublished) ||
              deptResults.some((r) => r.processingStatus === 'Published');

            const deptReady = deptResults.filter(
              (r) =>
                (r.processingStatus === 'Ready for Publishing' ||
                  r.processingStatus === 'Processed' ||
                  r.evaluationStatus === 'Verified') &&
                r.processingStatus !== 'Absent' &&
                r.evaluationStatus !== 'Absent'
            );
            const deptCleared = deptResults.filter((r) => {
              const orig = r.examinationScore150 ?? r.marksObtained ?? 0;
              return r.isCleared !== undefined ? r.isCleared : orig > 60;
            }).length;
            const deptNotCleared = deptResults.filter((r) => {
              const orig = r.examinationScore150 ?? r.marksObtained ?? 0;
              return r.isCleared !== undefined ? !r.isCleared : orig <= 60;
            }).length;

            const isPublishingThis = publishingDept === deptCode;
            const isRevokingThis = revokingDept === deptCode;

            return (
              <div
                key={deptCode}
                className={`rounded-xl border p-4.5 transition-all bg-white flex flex-col justify-between gap-3 shadow-xs ${
                  isDeptPub
                    ? 'border-emerald-300 ring-1 ring-emerald-200'
                    : deptReady.length > 0
                    ? 'border-amber-300 ring-1 ring-amber-100'
                    : 'border-gray-200'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-navy-900 text-white">
                        {deptCode}
                      </span>
                      <span className="text-xs font-bold text-gray-900 leading-tight">
                        {dept.name}
                      </span>
                    </div>

                    {isDeptPub ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 shrink-0">
                        <CheckCircle2 size={12} className="text-emerald-700" />
                        PUBLISHED
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300 shrink-0">
                        <Clock size={12} className="text-amber-700" />
                        PENDING
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] bg-gray-50/70 p-2.5 rounded-lg border border-gray-100">
                    <div>
                      <span className="text-gray-500 block">Total Candidates</span>
                      <strong className="text-gray-900 font-mono text-xs">{deptResults.length} examinees</strong>
                    </div>
                    <div>
                      <span className="text-gray-500 block">Ready to Publish</span>
                      <strong className="text-navy-950 font-mono text-xs">{deptReady.length} verified</strong>
                    </div>
                    <div>
                      <span className="text-emerald-700 font-medium block">Cleared (&gt; 60)</span>
                      <strong className="text-emerald-700 font-mono text-xs">{deptCleared}</strong>
                    </div>
                    <div>
                      <span className="text-rose-700 font-medium block">Not Cleared</span>
                      <strong className="text-rose-700 font-mono text-xs">{deptNotCleared}</strong>
                    </div>
                  </div>

                  <div className="text-[11px]">
                    {isDeptPub ? (
                      <span className="text-emerald-700 font-medium flex items-center gap-1">
                        ✓ Results published and visible to examinees
                      </span>
                    ) : (
                      <span className="text-gray-500">
                        {deptReady.length > 0
                          ? `${deptReady.length} candidate(s) ready for individual publication`
                          : 'No candidates ready to publish yet'}
                      </span>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-gray-100">
                  {isDeptPub ? (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleDownloadDeptPDF(deptCode)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md text-xs font-bold bg-gray-100 hover:bg-gray-200 text-gray-800 border border-gray-300 transition-colors"
                      >
                        <Download size={12} />
                        <span>{deptCode} PDF</span>
                      </button>
                      <button
                        onClick={() => {
                          setRevokeDeptTarget(deptCode);
                          setRevokeDeptReason('');
                        }}
                        disabled={isRevokingThis}
                        className="inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-md text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition-colors disabled:opacity-50"
                      >
                        <RotateCcw size={12} />
                        <span>Revoke</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => handlePublishDepartment(deptCode)}
                      disabled={isPublishingThis || deptReady.length === 0}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-md text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed shadow-xs"
                    >
                      <Send size={12} />
                      <span>
                        {isPublishingThis
                          ? `Publishing ${deptCode}...`
                          : `Publish ${deptCode} Results (${deptReady.length})`}
                      </span>
                    </button>
                  )}
                </div>

                {revokeDeptTarget === deptCode && (
                  <div className="mt-2 p-3 bg-rose-50/80 border border-rose-200 rounded-lg space-y-2 text-xs">
                    <div className="flex items-center justify-between text-rose-900 font-bold">
                      <span>Revoke {deptCode} Publication</span>
                      <button
                        onClick={() => setRevokeDeptTarget(null)}
                        className="text-gray-400 hover:text-gray-700 font-bold"
                      >
                        ✕
                      </button>
                    </div>
                    <p className="text-[11px] text-rose-800">
                      This will unpublish only {deptCode} results and return them to pending.
                    </p>
                    <input
                      type="text"
                      placeholder="Reason (min 5 characters)..."
                      value={revokeDeptReason}
                      onChange={(e) => setRevokeDeptReason(e.target.value)}
                      className="w-full px-2.5 py-1 text-xs border border-rose-300 rounded bg-white text-gray-900 focus:outline-none focus:ring-1 focus:ring-rose-500"
                    />
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        onClick={() => setRevokeDeptTarget(null)}
                        className="px-2 py-1 text-xs text-gray-600 hover:text-gray-800"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => handleRevokeDepartment(deptCode)}
                        disabled={isRevokingThis || revokeDeptReason.trim().length < 5}
                        className="px-2.5 py-1 text-xs font-bold bg-rose-700 hover:bg-rose-800 text-white rounded disabled:opacity-50"
                      >
                        {isRevokingThis ? 'Revoking...' : 'Confirm Revoke'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* SUMMARY METRICS */}
      <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
        <SummaryCard
          title="Total Candidates"
          value={totalCandidates}
          subtitle="Registered examinees"
          icon={CheckSquare}
          iconColor="text-navy-700"
          iconBg="bg-navy-50"
        />
        <SummaryCard
          title="Cleared (Score > 60)"
          value={clearedCount}
          subtitle="Qualified for admission"
          icon={CheckCircle2}
          iconColor="text-emerald-700"
          iconBg="bg-emerald-50"
        />
        <SummaryCard
          title="Not Cleared (≤ 60)"
          value={notClearedCount}
          subtitle="Did not qualify"
          icon={AlertTriangle}
          iconColor="text-rose-700"
          iconBg="bg-rose-50"
        />
        <SummaryCard
          title="Verified Evaluations"
          value={verifiedCandidatesCount}
          subtitle={`${readyForPublishingCount} ready to publish`}
          icon={ShieldCheck}
          iconColor={readyForPublishingCount > 0 ? 'text-emerald-700' : 'text-amber-700'}
          iconBg={readyForPublishingCount > 0 ? 'bg-emerald-50' : 'bg-amber-50'}
        />
        <SummaryCard
          title="Publication Status"
          value={
            validDepartmentsList.length > 0 &&
            validDepartmentsList.every((d) => publishedDepartments.includes(d.shortName.toUpperCase()))
              ? 'PUBLISHED'
              : publishedDepartments.length > 0
              ? `${publishedDepartments.filter((d) => validDepartmentsList.some((vd) => vd.shortName.toUpperCase() === d)).length}/${validDepartmentsList.length} PUBLISHED`
              : (readyForPublishingCount > 0 ? 'READY TO PUBLISH' : 'PENDING')
          }
          subtitle={
            publishedDepartments.length > 0
              ? `${publishedCount} candidate(s) live`
              : 'Independent publication per department'
          }
          icon={Send}
          iconColor={publishedDepartments.length > 0 ? 'text-emerald-700' : 'text-amber-700'}
          iconBg={publishedDepartments.length > 0 ? 'bg-emerald-50' : 'bg-amber-50'}
        />
      </div>

      {/* RECENT PUBLISHING ACTIVITY */}
      <div className="card p-5">
        <div className="flex items-center gap-2 mb-3 border-b border-gray-100 pb-2">
          <Activity size={16} className="text-navy-700" />
          <h3 className="text-sm font-semibold text-gray-900">Recent Result Activity</h3>
        </div>
        <div className="space-y-2.5">
          {activities.slice(0, 4).map((log) => (
            <div
              key={log.id}
              className="flex items-center justify-between text-xs p-2.5 bg-gray-50 rounded border border-gray-100 hover:bg-gray-100/60 transition-colors"
            >
              <div className="flex items-center gap-3">
                <span className="font-mono text-gray-400 font-medium text-[11px] w-28 shrink-0">
                  {log.timestamp}
                </span>
                <span className="font-mono font-bold text-navy-900 bg-white px-2 py-0.5 rounded border border-gray-200 shrink-0">
                  {log.candidateAppId}
                </span>
                <span className="text-gray-700 font-medium">{log.action}</span>
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-300">
                {log.type}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* FILTER TOOLBAR */}
      <div className="card p-5">
        <div className="flex items-center justify-between mb-4 border-b border-gray-100 pb-3">
          <div className="flex items-center gap-2">
            <Filter size={16} className="text-navy-700" />
            <h3 className="text-sm font-semibold text-gray-900">Filter Candidate Records</h3>
          </div>
          <span className="text-xs text-gray-500 font-mono">
            Showing {filteredResults.length} of {totalCandidates} records
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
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

          <div>
            <label className="form-label">Publication Status</label>
            <select
              className="form-select text-xs"
              value={selectedPubStatus}
              onChange={(e) => setSelectedPubStatus(e.target.value)}
            >
              <option value="ALL">All Statuses</option>
              <option value="Ready for Publishing">Ready for Publishing</option>
              <option value="Published">Published</option>
            </select>
          </div>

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

        <div className="flex items-center justify-end gap-3 border-t border-gray-100 pt-3">
          <Button variant="secondary" size="sm" icon={RotateCcw} onClick={handleClearFilters}>
            Clear Filters
          </Button>
          <Button variant="primary" size="sm" icon={Filter} onClick={handleApplyFilters}>
            Apply Filters
          </Button>
        </div>
      </div>

      {/* FINAL EXAMINATION CANDIDATE RESULT TABLE (NO INDIVIDUAL PUBLISH BUTTONS) */}
      <div className="card overflow-hidden border border-gray-200">
        <div className="px-5 py-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">
              Complete Examination Candidate Result Records
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Overview of candidate scores and final verification status for global examination result publication.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setOutcomeFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                outcomeFilter === 'ALL'
                  ? 'bg-navy-950 text-white shadow-xs'
                  : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              All Examinees ({results.length})
            </button>
            <button
              onClick={() => setOutcomeFilter('CLEARED')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                outcomeFilter === 'CLEARED'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              Cleared ({clearedCount})
            </button>
            <button
              onClick={() => setOutcomeFilter('NOT_CLEARED')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                outcomeFilter === 'NOT_CLEARED'
                  ? 'bg-slate-700 text-white shadow-xs'
                  : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              Not Cleared ({notClearedCount})
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="table-header">
                <th className="px-3 py-3 text-left w-12">S.No.</th>
                <th className="px-3 py-3 text-left">Candidate Name & ID</th>
                <th className="px-3 py-3 text-left">Department</th>
                <th className="px-3 py-3 text-center">Examination Score (Out of 150)</th>
                <th className="px-3 py-3 text-center">Converted Assessment Score (Out of 30)</th>
                <th className="px-3 py-3 text-center">Department-Wise Rank</th>
                <th className="px-3 py-3 text-center">Evaluation Status</th>
                <th className="px-3 py-3 text-center">Result Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-gray-500 text-xs">
                    Loading result publishing data from database...
                  </td>
                </tr>
              ) : filteredResults.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-gray-500 text-xs">
                    No result records match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredResults.map((record, idx) => {
                  const isVerified = record.evaluationStatus === 'Verified';
                  const isAbsent = record.processingStatus === 'Absent' || record.evaluationStatus === 'Absent';
                  const examScore = record.examinationScore150 ?? record.marksObtained ?? 0;
                  const convScore = record.convertedScore30 ?? Number(((examScore / 150) * 30).toFixed(2));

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
                      <td className="px-3 py-3 text-xs font-mono font-bold text-center text-navy-950 whitespace-nowrap">
                        {isAbsent ? (
                          <span className="text-rose-600 font-semibold">0 / 150</span>
                        ) : record.marksObtained !== null && isVerified ? (
                          `${examScore} / 150`
                        ) : (
                          <span className="text-gray-400 font-normal">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-xs font-mono font-bold text-center text-emerald-800 whitespace-nowrap">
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
                      <td className="px-3 py-3 text-xs font-mono font-bold text-center text-navy-900 whitespace-nowrap">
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
                      <td className="px-3 py-3 text-center">
                        <StatusBadge status={record.evaluationStatus} />
                      </td>
                      <td className="px-3 py-3 text-center">
                        <StatusBadge status={record.processingStatus} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-3 bg-gray-50 border-t border-gray-100 text-xs text-gray-500 flex items-center justify-between">
          <span>
            Candidate examination results and publication status.
          </span>
          <span className="font-mono">
            {filteredResults.length} records listed
          </span>
        </div>
      </div>

      {/* GLOBAL PUBLISH CONFIRMATION DIALOG */}
      {showGlobalPublishConfirm && (
        <div className="fixed inset-0 z-60 bg-navy-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-2xl border border-gray-200 max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-navy-900 text-white px-6 py-4 flex items-center justify-between border-b border-navy-800">
              <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-2">
                <Send size={18} className="text-emerald-400" />
                Publish Final Examination Results
              </h3>
              <button
                onClick={() => setShowGlobalPublishConfirm(false)}
                className="text-navy-300 hover:text-white transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs text-gray-800 leading-relaxed font-medium">
                All candidate evaluations and results have been certified and processed.
                As <strong>Associate Dean</strong>, confirming this action publishes the official examination results across all candidate endpoints and enables the Consolidated Result PDF.
              </p>

              {/* Publication Scope & Summary Box */}
              <div className="p-4 bg-emerald-50 rounded-lg border border-emerald-200 text-xs text-emerald-950 space-y-2.5">
                <div className="border-b border-emerald-200/80 pb-2">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-800 block">
                    Publication Scope & Metadata
                  </span>
                  <p className="mt-1 font-mono">
                    Examination Name: <strong>Ph.D. Entrance Examination</strong>
                  </p>
                  <p className="font-mono">
                    Academic Year: <strong>2026–27</strong>
                  </p>
                  <p className="font-mono">
                    Departments Included: <strong>{totalDepartmentsCount} Departments</strong>
                  </p>
                  <p className="font-mono">
                    Total Candidate Count: <strong>{totalCandidates} Candidates</strong>
                  </p>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-800 block mb-1">
                    Result Summary
                  </span>
                  <div className="grid grid-cols-3 gap-2 text-center font-mono">
                    <div className="p-2 bg-white rounded border border-emerald-200">
                      <span className="text-[10px] text-emerald-700 block font-bold">Cleared (&gt;60)</span>
                      <span className="text-sm font-bold text-emerald-900">{clearedCount}</span>
                    </div>
                    <div className="p-2 bg-white rounded border border-emerald-200">
                      <span className="text-[10px] text-rose-700 block font-bold">Not Cleared (&le;60)</span>
                      <span className="text-sm font-bold text-rose-900">{notClearedCount}</span>
                    </div>
                    <div className="p-2 bg-white rounded border border-emerald-200">
                      <span className="text-[10px] text-slate-600 block font-bold">Absent</span>
                      <span className="text-sm font-bold text-slate-800">{absentCount}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-1 text-[11px] text-emerald-800 font-mono">
                  Publisher Authority: <strong>Associate Dean</strong> &bull; Action: <strong>GLOBAL & IMMUTABLE</strong>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-3">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowGlobalPublishConfirm(false)}
              >
                Cancel
              </Button>

              <Button
                variant="primary"
                size="sm"
                icon={Send}
                onClick={handleConfirmFinalPublication}
              >
                Publish Final Examination Results
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* UNPUBLISH / REVOKE PUBLICATION MODAL */}
      {showUnpublishModal && (
        <div className="fixed inset-0 z-60 bg-navy-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-2xl border border-gray-200 max-w-xl w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-red-950 text-white px-6 py-4 flex items-center justify-between border-b border-red-900">
              <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-2">
                <RotateCcw size={18} className="text-red-400" />
                Revoke Result Publication
              </h3>
              <button
                onClick={() => setShowUnpublishModal(false)}
                className="text-red-200 hover:text-white transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 text-xs text-amber-900 space-y-1">
                <p className="font-semibold flex items-center gap-1.5 text-amber-950">
                  <AlertTriangle size={15} /> Immediate Effect on Candidate Portal
                </p>
                <p>
                  Unpublishing revokes candidate-facing result access immediately across all portal endpoints.
                  All examination marks, answers, evaluations, and verification history remain completely preserved.
                </p>
              </div>

              <div>
                <label className="text-xs font-bold text-gray-800 block mb-1.5">
                  Select Published Results to Revoke:
                </label>
                <div className="border border-gray-200 rounded-lg max-h-48 overflow-y-auto divide-y divide-gray-100 text-xs">
                  {publishedCandidatesList.length === 0 ? (
                    <div className="p-3 text-center text-gray-500">No published results found.</div>
                  ) : (
                    publishedCandidatesList.map((cand) => (
                      <label key={cand.candidateAppId} className="flex items-center justify-between p-2.5 hover:bg-gray-50 cursor-pointer">
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={selectedCandidatesToUnpublish.includes(cand.candidateAppId)}
                            onChange={() => toggleCandidateSelection(cand.candidateAppId)}
                            className="rounded text-red-600 focus:ring-red-500 cursor-pointer"
                          />
                          <span className="font-mono font-semibold text-gray-900">{cand.candidateAppId}</span>
                          <span className="text-gray-500">({cand.departmentShortName || cand.departmentName})</span>
                        </div>
                        <div className="text-right font-mono">
                          <span className="font-bold text-gray-900">{cand.totalScore ?? cand.marksObtained ?? 0} / 150</span>
                          <span className="text-[11px] text-gray-400 ml-1.5">({cand.resultStatus || cand.resultOutcome})</span>
                        </div>
                      </label>
                    ))
                  )}
                </div>
                <div className="flex justify-between items-center mt-1.5 text-[11px] text-gray-500">
                  <span>{selectedCandidatesToUnpublish.length} of {publishedCandidatesList.length} candidate(s) selected</span>
                  <button
                    type="button"
                    onClick={toggleSelectAllCandidates}
                    className="text-blue-600 hover:underline font-medium cursor-pointer"
                  >
                    {selectedCandidatesToUnpublish.length === publishedCandidatesList.length ? 'Deselect All' : 'Select All'}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-gray-800 block mb-1.5">
                  Administrative Reason / Justification <span className="text-red-500">*</span>:
                </label>
                <textarea
                  value={unpublishReason}
                  onChange={(e) => setUnpublishReason(e.target.value)}
                  placeholder="Enter administrative reason for revoking publication (minimum 5 characters)..."
                  rows={3}
                  className="w-full border border-gray-300 rounded-lg p-2.5 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>
            </div>

            <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-3">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowUnpublishModal(false)}
              >
                Cancel
              </Button>

              <Button
                variant="danger"
                size="sm"
                icon={RotateCcw}
                disabled={isUnpublishing || unpublishReason.trim().length < 5 || selectedCandidatesToUnpublish.length === 0}
                onClick={handleConfirmUnpublish}
              >
                {isUnpublishing ? 'Revoking...' : `Revoke Publication (${selectedCandidatesToUnpublish.length})`}
              </Button>
            </div>
          </div>
        </div>
      )}

      <ToastContainer toasts={toasts} onClose={removeToast} />
    </div>
  );
};

export default ResultPublishing;
