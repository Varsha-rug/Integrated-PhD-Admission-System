import React, { useState, useEffect, useMemo } from 'react';
import {
  Layers,
  AlertCircle,
  CheckCircle,
  RefreshCw,
  Eye,
  History,
  Lock,
  Send,
  Users,
  Search,
  ChevronLeft,
  ChevronRight,
  Filter,
  CheckCircle2,
  Award,
  Undo2,
  Clock,
  Download,
} from 'lucide-react';
import PageHeader from '../ui/PageHeader';
import Button from '../ui/Button';
import SummaryCard from '../ui/SummaryCard';
import { useAuth } from '../../context/AuthContext';
import { questionPaperApi, conductionApi, admissionApi, resultApi } from '../../services/api';
import { ReminderBanner } from '../reminders/ReminderBanner';
import { DEPARTMENTS } from '../../data/departments';
import { generateConsolidatedResultPDF } from '../../utils/pdfGenerator';

/**
 * Strict Canonical Department Code Resolver:
 * Maps any item (session, candidate, result) to its authoritative short department code.
 * Prevents substring collisions (e.g. 'CE' matching 'Computer Science and Engineering', 'ME' matching 'Chemistry').
 */
export const getCanonicalDeptCode = (item: any): string => {
  if (!item) return '';

  const rawCode = String(
    item.dept_code ||
    item.deptCode ||
    item.departmentCode ||
    item.departmentShortName ||
    ''
  ).toUpperCase().trim();

  const knownCodes = ['CSE', 'IT', 'EEE', 'EIE', 'ECE', 'CE', 'CHE', 'CS', 'PHY', 'CHEM', 'MATH', 'ENG', 'ME'];
  if (knownCodes.includes(rawCode)) return rawCode;

  const rawName = String(
    item.departmentName ||
    item.dept ||
    item.department ||
    ''
  ).toLowerCase().trim();

  if (!rawName) return rawCode;

  // Exact name match against DEPARTMENTS list
  const exactDept = DEPARTMENTS.find(
    (d) => d.name.toLowerCase() === rawName || d.shortName.toLowerCase() === rawName
  );
  if (exactDept) return exactDept.shortName.toUpperCase();

  // Strict disambiguation:
  // Must check "computer science and engineering" before "computer science"
  if (rawName.includes('computer science and engineering') || rawName.includes('cse')) return 'CSE';
  if (rawName.includes('computer science') || rawName === 'cs') return 'CS';
  if (rawName.includes('information technology') || rawName === 'it') return 'IT';
  if (rawName.includes('electronics and communication') || rawName.includes('ece')) return 'ECE';
  if (rawName.includes('electrical and electronics') || rawName.includes('eee')) return 'EEE';
  if (rawName.includes('electronics and instrumentation') || rawName.includes('instrumentation') || rawName.includes('eie')) return 'EIE';
  if (rawName.includes('chemical engineering') || rawName.includes('chemical') || rawName.includes('che')) return 'CHE';
  if (rawName.includes('civil engineering') || rawName.includes('civil') || rawName.includes('highways') || rawName.includes('structure') || rawName === 'ce') return 'CE';
  if (rawName.includes('mechanical engineering') || rawName.includes('mechanical') || rawName === 'me') return 'ME';
  if (rawName.includes('mathematics') || rawName.includes('maths') || rawName === 'math') return 'MATH';
  if (rawName.includes('physics') || rawName === 'phy') return 'PHY';
  if (rawName.includes('chemistry') || rawName === 'chem') return 'CHEM';
  if (rawName.includes('english') || rawName === 'eng') return 'ENG';

  return rawCode;
};

export const AssociateDeanDashboard: React.FC = () => {
  const { adminUser, userRole } = useAuth();
  const isDean = userRole === 'dean';
  const roleTitle = isDean ? 'Dean' : 'Associate Dean';

  // Strict mapping of Dean / Associate Dean to allocated departments
  const assignedDepts = useMemo(() => {
    if (adminUser?.assignedDepartments && adminUser.assignedDepartments.length > 0) {
      return adminUser.assignedDepartments.map((d: string) => d.toUpperCase().trim());
    }
    const u = String(adminUser?.username || '').toLowerCase();
    if (u.includes('computer') || u.includes('dean_cse') || u.includes('dean_cs') || u === 'dean_computer') {
      return ['CSE', 'IT'];
    }
    if (u.includes('circuit') || u.includes('dean_eee') || u.includes('dean_ece') || u === 'dean_circuit') {
      return ['EEE', 'EIE', 'ECE'];
    }
    if (u.includes('civil') || u.includes('dean_ce') || u === 'dean_civil') {
      return ['CE', 'CHE'];
    }
    if (u.includes('arts') || u.includes('science') || u === 'dean_arts_science') {
      return ['CS', 'PHY', 'CHEM', 'MATH', 'ENG'];
    }
    if (u.includes('mech') || u.includes('dean_me') || u === 'dean_mechanical') {
      return ['ME'];
    }
    return ['CE', 'CHE'];
  }, [adminUser]);

  const branchName = adminUser?.roleName || 'Associate Dean (Civil and Related Branch)';

  // Loading and messages
  const [isLoading, setIsLoading] = useState(true);
  const [isActionLoading, setIsActionLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // 1. Paper Forwarding State
  const [sessions, setSessions] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [paperModalItem, setPaperModalItem] = useState<any | null>(null);

  // 2. Eligible Candidates State (Strictly Assigned Departments)
  const [candidates, setCandidates] = useState<any[]>([]);
  const [selectedCandidateDept, setSelectedCandidateDept] = useState('ALL');
  const [candidateSearch, setCandidateSearch] = useState('');
  const [candidatePage, setCandidatePage] = useState(1);
  const candidatePageSize = 8;

  // 3. Processed Results State & Examination Forwarding
  const [branchResults, setBranchResults] = useState<any[]>([]);
  const [isPublished, setIsPublished] = useState(false);
  const [publishedDepts, setPublishedDepts] = useState<string[]>([]);
  const [examWorkflow, setExamWorkflow] = useState<any[]>([]);
  const [isProcessingResults, setIsProcessingResults] = useState(false);
  const [forwardingDept, setForwardingDept] = useState<string | null>(null);
  const [viewingForwardDept, setViewingForwardDept] = useState<string | null>(null);
  const [selectedResultDept, setSelectedResultDept] = useState('ALL');
  const [resultSearch, setResultSearch] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState<'ATTENDED' | 'CLEARED' | 'NOT_CLEARED' | 'NOT_ATTENDED' | 'ALL'>('ATTENDED');
  const [resultPage, setResultPage] = useState(1);
  const resultPageSize = 8;

  // Strict department matching helper: matches exact canonical code only
  const isDeptMatch = (item: any, assignedCodes: string[]) => {
    const assignedUpper = assignedCodes.map((d) => d.toUpperCase().trim());
    const canonicalCode = getCanonicalDeptCode(item);
    return assignedUpper.includes(canonicalCode);
  };

  const loadData = async () => {
    if (sessions.length === 0 && candidates.length === 0) {
      setIsLoading(true);
    }
    setErrorMessage('');
    try {
      const [sessionsRes, auditRes, candidatesRes, resultsRes, workflowRes] = await Promise.allSettled([
        conductionApi.getAllSessions(),
        questionPaperApi.getDistributionAudit(),
        admissionApi.getEligibleCandidates(),
        resultApi.getConsolidatedReview(assignedDepts),
        conductionApi.getExaminationWorkflow(),
      ]);

      // 0. Examination Forwarding Workflow
      if (workflowRes.status === 'fulfilled' && workflowRes.value?.success && Array.isArray(workflowRes.value.data)) {
        setExamWorkflow(workflowRes.value.data);
      }

      // 1. Sessions
      if (sessionsRes.status === 'fulfilled' && sessionsRes.value?.success && Array.isArray(sessionsRes.value.data)) {
        const groupSessions = sessionsRes.value.data.filter((s: any) =>
          isDeptMatch(s, assignedDepts)
        );
        setSessions(groupSessions);
      }

      // 2. Audit logs
      if (auditRes.status === 'fulfilled' && auditRes.value?.success && Array.isArray(auditRes.value.data)) {
        const groupLogs = auditRes.value.data.filter((l: any) =>
          isDeptMatch(l, assignedDepts)
        );
        setAuditLogs(groupLogs);
      }

      // 3. Eligible Candidates strictly within assigned departments
      if (candidatesRes.status === 'fulfilled' && candidatesRes.value?.success && candidatesRes.value.data) {
        const rawList = Array.isArray(candidatesRes.value.data)
          ? candidatesRes.value.data
          : (candidatesRes.value.data.records || []);
        const branchOnly = rawList
          .filter((c: any) => {
            const id = String(c.app_id || c.applicationId || '').toUpperCase();
            return !id.startsWith('TEST') && !id.startsWith('PHDTEST') && !id.startsWith('DEMO');
          })
          .filter((c: any) => isDeptMatch(c, assignedDepts));
        setCandidates(branchOnly);
      }

      // 4. Processed Results strictly within assigned departments
      if (resultsRes.status === 'fulfilled' && resultsRes.value?.success && resultsRes.value.data) {
        const rData = resultsRes.value.data;
        const allRes = rData.results || [];
        const branchOnly = allRes
          .filter((r: any) => {
            const id = String(r.candidateAppId || '').toUpperCase();
            return !id.startsWith('TEST') && !id.startsWith('PHDTEST') && !id.startsWith('DEMO');
          })
          .filter((r: any) => isDeptMatch(r, assignedDepts));
        setBranchResults(branchOnly);

        const pubDeptsFromBackend = Array.isArray(rData.publishedDepartments)
          ? rData.publishedDepartments.map((d: string) => d.toUpperCase())
          : (rData.departmentSummaries || [])
              .filter((d: any) => d.isPublished)
              .map((d: any) => String(d.departmentShortName || '').toUpperCase());
        setPublishedDepts(pubDeptsFromBackend);

        // Branch-wide published status: true only if ALL assigned departments with examinees are published
        const assignedPubDepts = pubDeptsFromBackend.filter((d: string) => assignedDepts.includes(d));
        const allDeptsPublished = assignedDepts.length > 0 && assignedPubDepts.length === assignedDepts.length;
        setIsPublished(allDeptsPublished);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to load branch data.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [adminUser?.username, assignedDepts.join(',')]);

  // Paper forwarding
  const handleForward = async (sessionId: string, isOverride: boolean = true) => {
    setIsActionLoading(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const res = await questionPaperApi.forwardToDept(sessionId, isOverride, 'Associate Dean authorized forwarding');
      if (res.success) {
        setSuccessMessage(`Paper successfully forwarded to departmental examination in-charge.`);
        await loadData();
      } else {
        setErrorMessage(res.error || 'Failed to forward paper to department.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Forwarding request failed.');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleUnsend = async (sessionId: string) => {
    setIsActionLoading(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const res = await questionPaperApi.unsendForwardToDept(sessionId, 'Associate Dean recalled paper forwarding');
      if (res.success) {
        setSuccessMessage(`Paper forwarding recalled successfully. State reverted to Released to Deans.`);
        await loadData();
      } else {
        setErrorMessage(res.error || 'Failed to unsend paper forwarding.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Unsend request failed.');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleViewPaper = async (deptCode: string, sessionId?: string) => {
    setIsActionLoading(true);
    setErrorMessage('');
    try {
      const res = await questionPaperApi.getSafePaperView(deptCode, sessionId);
      if (res.success) {
        setPaperModalItem(res.data);
      } else {
        setErrorMessage(res.error || 'Unable to retrieve paper.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Paper view request failed.');
    } finally {
      setIsActionLoading(false);
    }
  };

  // Helper to determine if a candidate actually attended the exam
  const isCandidateAttended = (r: any) => {
    return Boolean(
      r.hasAttended === true ||
      r.attendanceStatus === 'ATTENDED' ||
      (typeof r.examinationScore150 === 'number' && r.examinationScore150 > 0) ||
      (typeof r.marksObtained === 'number' && r.marksObtained > 0) ||
      (r.submissionStatus === 'Submitted' && (r.attemptId || r.evaluationStatus === 'Verified' || r.evaluationStatus === 'Evaluated'))
    );
  };

  const attendedResults = branchResults.filter(isCandidateAttended);
  const notAttendedResults = branchResults.filter((r) => !isCandidateAttended(r));

  const attendedCount = attendedResults.length;
  const notAttendedCount = notAttendedResults.length;
  const clearedCount = attendedResults.filter((r) => r.isCleared === true || (r.examinationScore150 ?? r.totalScore) > 60).length;
  const notClearedCount = attendedResults.filter((r) => !r.isCleared && (r.examinationScore150 ?? r.totalScore) <= 60 && r.resultStatus !== 'ABSENT').length;

  // Result Processing Operation (Strictly Associate Dean Responsibility)
  // Converts marks from 150 to 30: (Score / 150) * 30, generates competition ranks (1, 2, 2, 4)
  const handleProcessResults = async () => {
    setIsProcessingResults(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const res = await resultApi.processResults();
      if (res && res.success) {
        setSuccessMessage('✓ Examination results processed successfully. 150 → 30 converted assessment scores and competition rankings updated. Verified records are ready for Research Director publication.');
        await loadData();
      } else {
        setErrorMessage(res?.error || res?.message || 'Failed to process results.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Result processing request failed.');
    } finally {
      setIsProcessingResults(false);
    }
  };

  // Step 2 Forwarding: Associate Dean forwards examination details to respective HOD
  const handleForwardToHod = async (deptCode: string) => {
    const deptObj = DEPARTMENTS.find(
      (d) => d.shortName.toUpperCase() === deptCode.toUpperCase()
    );
    const deptName = deptObj ? deptObj.name : deptCode;

    setForwardingDept(deptCode);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const res = await conductionApi.forwardExamToHod(deptCode);
      if (res && res.success) {
        setSuccessMessage(`✓ Examination details for ${deptCode} (${deptName}) successfully forwarded to Head of Department (HOD).`);
        await loadData();
      } else {
        setErrorMessage(res?.error || res?.message || `Failed to forward details for ${deptCode}.`);
      }
    } catch (err: any) {
      setErrorMessage(err.message || `Forwarding to HOD failed for ${deptCode}.`);
    } finally {
      setForwardingDept(null);
    }
  };

  // Step 2 Forwarding: Forward all assigned departments to their respective HODs
  const handleForwardAllToHod = async () => {
    setIsActionLoading(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      let forwardedCount = 0;
      for (const d of assignedDepts) {
        const res = await conductionApi.forwardExamToHod(d);
        if (res && res.success) forwardedCount++;
      }
      setSuccessMessage(`✓ Examination details successfully forwarded to HOD for ${forwardedCount} department(s) (${assignedDepts.join(', ')}).`);
      await loadData();
    } catch (err: any) {
      setErrorMessage(err.message || 'Error forwarding examination details to HOD.');
    } finally {
      setIsActionLoading(false);
    }
  };

  // Download Official PDF for a specific department
  const handleDownloadDeptPDF = async (deptCode: string) => {
    setErrorMessage('');
    setSuccessMessage('');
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
      setSuccessMessage(`Consolidated results PDF for ${deptCode} downloaded successfully.`);
    } catch {
      const deptCand = branchResults.filter(
        (r) => getCanonicalDeptCode(r) === deptCode.toUpperCase()
      );
      const success = generateConsolidatedResultPDF(deptCand, '2026–27', deptCode);
      if (success) {
        setSuccessMessage(`Consolidated results PDF for ${deptCode} generated successfully.`);
      } else {
        setErrorMessage(`Failed to generate ${deptCode} Consolidated PDF.`);
      }
    }
  };

  // Download Official Department Consolidated PDF
  const handleDownloadBranchPDF = async () => {
    setErrorMessage('');
    setSuccessMessage('');
    const deptCode = selectedResultDept !== 'ALL' ? selectedResultDept : (assignedDepts.length === 1 ? assignedDepts[0] : 'ALL');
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
      setSuccessMessage(`Consolidated results PDF for ${deptCode} downloaded successfully.`);
    } catch {
      // Client-side PDF generator fallback
      const success = generateConsolidatedResultPDF(branchResults, '2026–27', deptCode);
      if (success) {
        setSuccessMessage(`Consolidated results PDF for ${deptCode} generated successfully.`);
      } else {
        setErrorMessage('Failed to generate Department Consolidated PDF.');
      }
    }
  };

  // KPI calculations
  const assignedPublishedDepts = useMemo(
    () => publishedDepts.filter((d) => assignedDepts.includes(d)),
    [publishedDepts, assignedDepts]
  );
  const assignedPublishedCount = assignedPublishedDepts.length;

  const forwardedCount = sessions.filter((s) => {
    const state = s.paperWorkflowState || s.workflowState || '';
    return ['FORWARDED_TO_DEPARTMENTS', 'IN_PROGRESS', 'CLOSED'].includes(state);
  }).length;

  // Filtered Candidates (Scoped strictly to assigned departments)
  const filteredCandidates = useMemo(() => {
    return candidates.filter((c: any) => {
      if (selectedCandidateDept !== 'ALL') {
        if (!isDeptMatch(c, [selectedCandidateDept])) return false;
      }
      if (candidateSearch.trim()) {
        const query = candidateSearch.toLowerCase().trim();
        const id = String(c.app_id || c.applicationId || '').toLowerCase();
        const name = String(c.name || c.candidateName || '').toLowerCase();
        const dept = String(c.dept || c.dept_code || '').toLowerCase();
        return id.includes(query) || name.includes(query) || dept.includes(query);
      }
      return true;
    });
  }, [candidates, selectedCandidateDept, candidateSearch]);

  const candidateTotalPages = Math.max(1, Math.ceil(filteredCandidates.length / candidatePageSize));
  const paginatedCandidates = filteredCandidates.slice(
    (candidatePage - 1) * candidatePageSize,
    candidatePage * candidatePageSize
  );

  // Filtered Results (Scoped strictly to assigned departments & attendance segregation)
  const filteredResults = useMemo(() => {
    return branchResults.filter((r: any) => {
      const hasAttended = isCandidateAttended(r);
      const originalScore = r.examinationScore150 ?? r.totalScore ?? 0;
      const isCleared = r.isCleared === true || originalScore > 60;
      const isAbsent = r.resultStatus === 'ABSENT' || r.submissionStatus === 'Absent';

      if (outcomeFilter === 'ATTENDED' && !hasAttended) return false;
      if (outcomeFilter === 'CLEARED' && (!hasAttended || !isCleared || isAbsent)) return false;
      if (outcomeFilter === 'NOT_CLEARED' && (!hasAttended || isCleared || isAbsent)) return false;
      if (outcomeFilter === 'NOT_ATTENDED' && hasAttended) return false;

      if (selectedResultDept !== 'ALL') {
        if (!isDeptMatch(r, [selectedResultDept])) return false;
      }
      if (resultSearch.trim()) {
        const query = resultSearch.toLowerCase().trim();
        const id = String(r.candidateAppId || '').toLowerCase();
        const name = String(r.candidateName || '').toLowerCase();
        const dept = String(r.departmentShortName || r.departmentName || '').toLowerCase();
        return id.includes(query) || name.includes(query) || dept.includes(query);
      }
      return true;
    });
  }, [branchResults, selectedResultDept, resultSearch, outcomeFilter]);

  const resultTotalPages = Math.max(1, Math.ceil(filteredResults.length / resultPageSize));
  const paginatedResults = filteredResults.slice(
    (resultPage - 1) * resultPageSize,
    resultPage * resultPageSize
  );

  return (
    <div className="p-6 lg:p-8 max-w-screen-xl mx-auto space-y-6">
      <PageHeader
        title={isDean ? "Dean Portal" : "Associate Dean Portal"}
        subtitle={isDean 
          ? "Access examination details, review candidate submissions, and forward verified candidate lists to respective HODs."
          : "Access examination details, forward completed submissions to respective HODs, and process candidate scores (150 → 30)."
        }
        breadcrumb={`${roleTitle} → Overview`}
        showBack={true}
        onBack={() => { window.location.href = 'http://127.0.0.1:8000/#admin'; }}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={handleForwardAllToHod}
              disabled={Boolean(forwardingDept) || isActionLoading}
              className="gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer shadow-sm"
            >
              <Send size={14} />
              <span>
                {isActionLoading
                  ? 'Forwarding...'
                  : assignedDepts.length === 1
                  ? `Forward to ${assignedDepts[0]} HOD`
                  : `Forward to HOD (${assignedDepts.join(', ')})`}
              </span>
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleProcessResults}
              disabled={isProcessingResults || isLoading}
              className="gap-1.5 bg-indigo-700 hover:bg-indigo-800 text-white"
            >
              <Award size={14} />
              {isProcessingResults ? 'Processing Results...' : 'Process Branch Results (150 → 30)'}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={loadData}
              disabled={isLoading || isActionLoading}
              className="gap-1.5"
            >
              <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
              Refresh
            </Button>
          </div>
        }
      />

      {/* Notifications */}
      {successMessage && (
        <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between font-medium">
          <div className="flex items-center gap-2.5">
            <CheckCircle size={16} className="text-emerald-600 shrink-0" />
            <span>{successMessage}</span>
          </div>
          <button onClick={() => setSuccessMessage('')} className="text-emerald-600 font-bold ml-4">
            ✕
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between font-medium">
          <div className="flex items-center gap-2.5">
            <AlertCircle size={16} className="text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button onClick={() => setErrorMessage('')} className="text-rose-600 font-bold ml-4">
            ✕
          </button>
        </div>
      )}

      {/* Reminder Notification Banner */}
      <ReminderBanner roleName={roleTitle} />

      {/* EXECUTIVE SUMMARY KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard
          title="Assigned Disciplines"
          value={`${assignedDepts.length} Departments`}
          subtitle={assignedDepts.join(', ')}
          icon={Layers}
          iconColor="text-navy-700"
          iconBg="bg-navy-50"
        />
        <SummaryCard
          title="Paper Forwarding"
          value={`${forwardedCount} / ${sessions.length || assignedDepts.length}`}
          subtitle="Forwarded to In-charges"
          icon={Send}
          iconColor="text-blue-700"
          iconBg="bg-blue-50"
        />
        <SummaryCard
          title="Responsible Candidates"
          value={candidates.length}
          subtitle={`Eligible in ${assignedDepts.join(', ')}`}
          icon={Users}
          iconColor="text-indigo-700"
          iconBg="bg-indigo-50"
        />
        <SummaryCard
          title="Results Publication"
          value={
            assignedDepts.length > 0 && assignedPublishedCount === assignedDepts.length
              ? 'ALL PUBLISHED'
              : assignedPublishedCount > 0
              ? `${assignedPublishedCount}/${assignedDepts.length} PUBLISHED`
              : 'PENDING'
          }
          subtitle={
            assignedPublishedCount > 0
              ? `${assignedPublishedCount} dept(s) live (${assignedPublishedDepts.join(', ')})`
              : 'Independent publication per department'
          }
          icon={CheckCircle2}
          iconColor={assignedPublishedCount > 0 ? 'text-emerald-700' : 'text-amber-700'}
          iconBg={assignedPublishedCount > 0 ? 'bg-emerald-50' : 'bg-amber-50'}
        />
      </div>

      {/* SECTION 1: QUESTION PAPERS & FORWARDING TABLE */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-gray-900">
              Assigned Branch Sessions & Paper Forwarding
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Review release status by Research Director and forward to respective departments 5 minutes before exam.
            </p>
          </div>
          <span className="text-xs bg-gray-100 font-mono text-gray-700 px-2.5 py-1 rounded">
            Assigned: {assignedDepts.length} Departments
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 border-b border-gray-200 text-gray-600 font-semibold uppercase">
              <tr>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4">Slot & Time</th>
                <th className="py-3 px-4 text-center">Director Release</th>
                <th className="py-3 px-4 text-center">Forwarding Status</th>
                <th className="py-3 px-4 text-center">Paper Content</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-gray-800">
              {sessions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-gray-400">
                    No scheduled sessions found for your assigned departments ({assignedDepts.join(', ')}).
                  </td>
                </tr>
              ) : (
                sessions.map((s) => {
                  const state = s.paperWorkflowState || s.workflowState || 'TRANSFERRED_TO_RESEARCH_DIRECTOR';
                  const isReleasedByDirector = [
                    'RELEASED_TO_ASSOCIATE_DEANS',
                    'FORWARDED_TO_DEPARTMENTS',
                    'IN_PROGRESS',
                    'CLOSED',
                  ].includes(state);

                  const isForwardedToDept = [
                    'FORWARDED_TO_DEPARTMENTS',
                    'IN_PROGRESS',
                    'CLOSED',
                  ].includes(state);

                  return (
                    <tr key={s.sessionId} className="hover:bg-gray-50/70 transition-colors">
                      <td className="py-3 px-4 font-bold text-navy-950">
                        {s.departmentName} ({s.departmentShortName})
                      </td>
                      <td className="py-3 px-4 font-mono text-gray-600">
                        {s.slotLabel || s.date} — {s.startTime}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            isReleasedByDirector
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              : 'bg-amber-100 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {isReleasedByDirector ? 'Released by Director' : 'Awaiting 15m Release'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            isForwardedToDept
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              : 'bg-gray-100 text-gray-700 border border-gray-200'
                          }`}
                        >
                          {isForwardedToDept ? 'Forwarded to In-charge' : 'Awaiting 5m Forward'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <button
                          onClick={() => handleViewPaper(s.departmentShortName, s.sessionId)}
                          className="inline-flex items-center gap-1 text-navy-700 hover:text-navy-900 font-semibold cursor-pointer"
                        >
                          <Eye size={13} />
                          <span>View Safe Status</span>
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {!isForwardedToDept ? (
                          <button
                            onClick={() => handleForward(s.sessionId, true)}
                            disabled={isActionLoading || !isReleasedByDirector}
                            className={`px-3 py-1 text-xs font-semibold rounded text-white transition-colors ${
                              isReleasedByDirector
                                ? 'bg-navy-800 hover:bg-navy-900 cursor-pointer'
                                : 'bg-gray-400 cursor-not-allowed opacity-60'
                            }`}
                            title={
                              isReleasedByDirector
                                ? 'Forward Paper to Department Examination In-charge'
                                : 'Disabled: Research Director must release the paper before forwarding'
                            }
                          >
                            Forward to Dept
                          </button>
                        ) : (
                          <div className="flex items-center justify-end gap-1.5">
                            <span className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                              <CheckCircle size={13} /> Forwarded
                            </span>
                            <button
                              onClick={() => handleForward(s.sessionId, true)}
                              disabled={isActionLoading}
                              className="px-2 py-0.5 text-[11px] font-semibold rounded bg-navy-50 hover:bg-navy-100 text-navy-800 border border-navy-200 cursor-pointer disabled:opacity-50 transition-colors"
                              title="Send Again (Re-forward paper to departmental examination in-charge)"
                            >
                              Send Again
                            </button>
                            <button
                              onClick={() => handleUnsend(s.sessionId)}
                              disabled={isActionLoading}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer disabled:opacity-50 transition-colors"
                              title="Unsend / Recall paper forwarding from department"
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

      {/* SECTION 2: RESPONSIBLE BRANCH ELIGIBLE CANDIDATES (NO MAILS SENDING) */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
          <div>
            <div className="flex items-center gap-2">
              <Users size={17} className="text-navy-800" />
              <h3 className="text-sm font-bold text-gray-900">
                {branchName} — Verified Eligible Candidates
              </h3>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                {filteredCandidates.length} Candidates
              </span>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Verified candidates qualifying for Ph.D. online examinations strictly in your responsible departments: <strong>{assignedDepts.join(', ')}</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Department Dropdown (Scoped to Assigned Departments) */}
            {assignedDepts.length > 1 && (
              <div className="flex items-center gap-1.5 bg-gray-50 border border-gray-300 rounded-lg px-2.5 py-1 text-xs">
                <Filter size={13} className="text-gray-500" />
                <span className="font-semibold text-gray-700 text-[11px]">Dept:</span>
                <select
                  value={selectedCandidateDept}
                  onChange={(e) => {
                    setSelectedCandidateDept(e.target.value);
                    setCandidatePage(1);
                  }}
                  className="bg-transparent text-xs font-semibold text-navy-900 focus:outline-none cursor-pointer"
                >
                  <option value="ALL">All Responsible Depts ({assignedDepts.join(', ')})</option>
                  {assignedDepts.map((dCode: string) => {
                    const match = DEPARTMENTS.find((d) => d.shortName.toUpperCase() === dCode.toUpperCase());
                    return (
                      <option key={dCode} value={dCode}>
                        {match ? `${match.name} (${dCode})` : dCode}
                      </option>
                    );
                  })}
                </select>
              </div>
            )}

            {/* Candidate Search */}
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Search candidate name or ID..."
                value={candidateSearch}
                onChange={(e) => {
                  setCandidateSearch(e.target.value);
                  setCandidatePage(1);
                }}
                className="pl-8 pr-2.5 py-1 text-xs rounded-lg border border-gray-300 focus:outline-none focus:ring-1 focus:ring-navy-600 focus:border-navy-600 bg-white w-48 sm:w-56"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="table-header">
                <th className="px-4 py-3 text-left w-14">S.No</th>
                <th className="px-4 py-3 text-left">Application ID</th>
                <th className="px-4 py-3 text-left">Candidate Name</th>
                <th className="px-4 py-3 text-left">Department</th>
                <th className="px-4 py-3 text-center">Eligibility Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-gray-500 text-xs">
                    Loading verified candidates for {assignedDepts.join(', ')}...
                  </td>
                </tr>
              ) : paginatedCandidates.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-gray-500 text-xs">
                    No eligible candidates found for your assigned departments ({assignedDepts.join(', ')}).
                  </td>
                </tr>
              ) : (
                paginatedCandidates.map((c, idx) => {
                  const appId = c.app_id || c.applicationId || `PHD2026${String(idx + 1).padStart(4, '0')}`;
                  const name = c.name || c.candidateName || 'Candidate';
                  const canonicalCode = getCanonicalDeptCode(c);
                  const matchedDept = DEPARTMENTS.find(
                    (d) => d.shortName.toUpperCase() === canonicalCode
                  );
                  const displayDeptName = matchedDept ? matchedDept.name : (c.dept || canonicalCode);
                  const displayDeptCode = canonicalCode || (matchedDept ? matchedDept.shortName : 'GEN');
                  const rowNumber = (candidatePage - 1) * candidatePageSize + idx + 1;

                  return (
                    <tr key={c._id || appId || idx} className="table-row-hover">
                      <td className="px-4 py-3 text-xs font-mono text-gray-400">
                        {String(rowNumber).padStart(2, '0')}
                      </td>
                      <td className="px-4 py-3 text-xs font-mono font-bold text-navy-900">
                        {appId}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-gray-900">
                        {name}
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-700">
                        <span className="font-semibold text-gray-900">{displayDeptName}</span>
                        <span className="ml-2 font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 border border-gray-200">
                          {displayDeptCode}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          <CheckCircle2 size={11} className="text-emerald-700" />
                          ELIGIBLE
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-5 py-3 border-t border-gray-100 bg-gray-50 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-600">
          <div>
            Showing{' '}
            <span className="font-bold text-gray-900">
              {filteredCandidates.length === 0 ? 0 : (candidatePage - 1) * candidatePageSize + 1}
            </span>{' '}
            to{' '}
            <span className="font-bold text-gray-900">
              {Math.min(candidatePage * candidatePageSize, filteredCandidates.length)}
            </span>{' '}
            of <span className="font-bold text-navy-900">{filteredCandidates.length}</span> eligible candidates
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setCandidatePage((p) => Math.max(1, p - 1))}
              disabled={candidatePage === 1}
              className="p-1.5 rounded border border-gray-300 bg-white hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed text-gray-700"
            >
              <ChevronLeft size={14} />
            </button>
            <span className="text-xs font-semibold px-2 py-0.5 bg-white border border-gray-200 rounded">
              Page {candidatePage} of {candidateTotalPages}
            </span>
            <button
              onClick={() => setCandidatePage((p) => Math.min(candidateTotalPages, p + 1))}
              disabled={candidatePage === candidateTotalPages}
              className="p-1.5 rounded border border-gray-300 bg-white hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed text-gray-700"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* SECTION 3: RESULT PROCESSING & FORWARDING TO HOD (ASSOCIATE DEAN RESPONSIBILITY) */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-xs overflow-hidden space-y-0">
        <div className="px-5 py-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
          <div>
            <div className="flex items-center gap-2">
              <Award size={18} className="text-indigo-700" />
              <h3 className="text-sm font-bold text-gray-900">
                {branchName} — Examination Result Processing & 150 → 30 Marks Conversion
              </h3>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Process candidate scores, convert marks (150 → 30), generate department rankings (1, 2, 2, 4), and forward details to HODs. Final result publication is conducted exclusively by the Research Director.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                if (selectedResultDept !== 'ALL') {
                  handleForwardToHod(selectedResultDept);
                } else {
                  handleForwardAllToHod();
                }
              }}
              disabled={Boolean(forwardingDept) || isActionLoading}
              className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs gap-1.5 cursor-pointer shadow-xs"
            >
              <Send size={13} />
              <span>
                {selectedResultDept !== 'ALL'
                  ? `Forward ${selectedResultDept} Candidates to HOD`
                  : `Forward Candidates to HOD (${assignedDepts.join(', ')})`}
              </span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleDownloadBranchPDF}
              disabled={branchResults.length === 0}
              className="bg-white hover:bg-gray-50 text-gray-800 font-bold text-xs gap-1.5 border border-gray-300"
            >
              <Download size={13} />
              <span>Department Result PDF</span>
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleProcessResults}
              disabled={isProcessingResults || attendedCount === 0}
              className="bg-indigo-700 hover:bg-indigo-800 text-white font-bold text-xs gap-1.5"
            >
              <Award size={13} />
              <span>{isProcessingResults ? 'Processing Results...' : `Process Branch Results (${attendedCount})`}</span>
            </Button>
          </div>
        </div>

        {/* ─── DEPARTMENT EXAMINATION FORWARDING TO HOD & STATUS ─── */}
        <div className="p-5 bg-navy-50/40 border-b border-gray-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3.5">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-navy-950 flex items-center gap-1.5">
                <Layers size={14} className="text-indigo-700" />
                Examination Details Forwarding to HOD ({assignedDepts.length} Departments)
              </h4>
              <p className="text-[11px] text-gray-500 mt-0.5">
                Forward completed examination details received from Research Director to respective Head of Departments (HOD).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono px-2.5 py-1 rounded bg-white border border-gray-300 text-gray-700 font-bold">
                Assigned: {assignedDepts.join(', ')}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {assignedDepts.map((deptCode) => {
              const deptObj = DEPARTMENTS.find(
                (d) => d.shortName.toUpperCase() === deptCode.toUpperCase()
              );
              const deptResults = branchResults.filter(
                (r) => getCanonicalDeptCode(r) === deptCode.toUpperCase()
              );
              const deptAttended = deptResults.filter(isCandidateAttended);
              const deptCleared = deptAttended.filter(
                (r) => r.isCleared === true || (r.examinationScore150 ?? r.totalScore) > 60
              ).length;
              const deptNotCleared = deptAttended.filter(
                (r) => !r.isCleared && (r.examinationScore150 ?? r.totalScore) <= 60 && r.resultStatus !== 'ABSENT'
              ).length;

              const wfItem = examWorkflow.find(
                (w) => String(w.departmentCode || '').toUpperCase() === deptCode.toUpperCase()
              );
              const isForwardedToHod =
                wfItem?.status === 'FORWARDED_TO_HOD' ||
                wfItem?.status === 'FORWARDED_TO_DEPT_INCHARGE' ||
                Boolean(wfItem?.forwardedToHodAt);

              const isForwardingThis = forwardingDept === deptCode;

              return (
                <div
                  key={deptCode}
                  className={`rounded-xl border p-4.5 transition-all bg-white flex flex-col justify-between gap-3 shadow-xs ${
                    isForwardedToHod
                      ? 'border-emerald-300 ring-1 ring-emerald-200'
                      : 'border-blue-300 ring-1 ring-blue-100'
                  }`}
                >
                  <div className="space-y-3">
                    {/* Header: Code, Name, Forwarding Status Badge */}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-navy-900 text-white">
                            {deptCode}
                          </span>
                          <span className="text-xs font-bold text-gray-900 leading-tight">
                            {deptObj?.name || deptCode}
                          </span>
                        </div>
                      </div>

                      {isForwardedToHod ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 shrink-0">
                          <CheckCircle2 size={12} className="text-emerald-700" />
                          FORWARDED TO HOD
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800 border border-blue-300 shrink-0">
                          <Clock size={12} className="text-blue-700" />
                          READY FOR HOD
                        </span>
                      )}
                    </div>

                    {/* Department Stats */}
                    <div className="grid grid-cols-2 gap-2 text-[11px] bg-gray-50/70 p-2.5 rounded-lg border border-gray-100">
                      <div>
                        <span className="text-gray-500 block">Registered</span>
                        <strong className="text-gray-900 font-mono text-xs">{deptResults.length} candidates</strong>
                      </div>
                      <div>
                        <span className="text-gray-500 block">Attended Exam</span>
                        <strong className="text-navy-950 font-mono text-xs">{deptAttended.length} examinees</strong>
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

                    {/* Status & Forwarding Info */}
                    <div className="text-[11px]">
                      {isForwardedToHod ? (
                        <span className="text-emerald-700 font-medium flex items-center gap-1">
                          ✓ Forwarded to HOD {wfItem?.forwardedToHodAt ? `(${new Date(wfItem.forwardedToHodAt).toLocaleDateString()})` : ''}
                        </span>
                      ) : (
                        <span className="text-blue-700 font-medium">
                          Examination details ready to be forwarded to HOD
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions for this department */}
                  <div className="pt-2 border-t border-gray-100 flex items-center gap-2">
                    <button
                      onClick={() => setViewingForwardDept(deptCode)}
                      className="inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-md text-xs font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 transition-colors cursor-pointer"
                      title="View candidate examination list being forwarded to HOD"
                    >
                      <Eye size={12} />
                      <span>View List ({deptAttended.length})</span>
                    </button>

                    <button
                      onClick={() => handleDownloadDeptPDF(deptCode)}
                      className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md text-xs font-bold bg-gray-100 hover:bg-gray-200 text-gray-800 border border-gray-300 transition-colors cursor-pointer"
                    >
                      <Download size={12} />
                      <span>{deptCode} PDF</span>
                    </button>

                    <button
                      onClick={() => handleForwardToHod(deptCode)}
                      disabled={isForwardingThis}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-md text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer ${
                        isForwardedToHod
                          ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300'
                          : 'bg-indigo-700 hover:bg-indigo-800 text-white'
                      }`}
                    >
                      <Send size={12} />
                      <span>
                        {isForwardingThis
                          ? `Forwarding...`
                          : isForwardedToHod
                          ? `Forward Again to HOD`
                          : `Forward to HOD`}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Quick Branch Score Stats Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-gray-100 bg-gray-50 border-b border-gray-100 text-xs">
          <div className="p-3 px-5 flex items-center justify-between">
            <span className="text-gray-600 font-medium">Test Attended</span>
            <span className="font-bold text-navy-950 font-mono">{attendedCount}</span>
          </div>
          <div className="p-3 px-5 flex items-center justify-between">
            <span className="text-gray-600 font-medium">Cleared (Score &gt; 60)</span>
            <span className="font-bold text-emerald-700 font-mono">{clearedCount}</span>
          </div>
          <div className="p-3 px-5 flex items-center justify-between">
            <span className="text-gray-600 font-medium">Not Cleared</span>
            <span className="font-bold text-rose-700 font-mono">{notClearedCount}</span>
          </div>
          <div className="p-3 px-5 flex items-center justify-between">
            <span className="text-gray-600 font-medium">Not Attended / Absent</span>
            <span className="font-bold text-amber-700 font-mono">{notAttendedCount}</span>
          </div>
        </div>

        {/* Results Filters Bar */}
        <div className="p-3.5 px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => { setOutcomeFilter('ATTENDED'); setResultPage(1); }}
              className={`px-3 py-1 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 ${
                outcomeFilter === 'ATTENDED'
                  ? 'bg-navy-950 text-white shadow-xs'
                  : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              <Users size={12} />
              <span>Test Attended ({attendedCount})</span>
            </button>
            <button
              onClick={() => { setOutcomeFilter('CLEARED'); setResultPage(1); }}
              className={`px-3 py-1 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 ${
                outcomeFilter === 'CLEARED'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              <CheckCircle2 size={12} />
              <span>Cleared ({clearedCount})</span>
            </button>
            <button
              onClick={() => { setOutcomeFilter('NOT_CLEARED'); setResultPage(1); }}
              className={`px-3 py-1 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 ${
                outcomeFilter === 'NOT_CLEARED'
                  ? 'bg-rose-700 text-white shadow-xs'
                  : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              <AlertCircle size={12} />
              <span>Not Cleared ({notClearedCount})</span>
            </button>
            <button
              onClick={() => { setOutcomeFilter('NOT_ATTENDED'); setResultPage(1); }}
              className={`px-3 py-1 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 ${
                outcomeFilter === 'NOT_ATTENDED'
                  ? 'bg-amber-700 text-white shadow-xs'
                  : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              <Clock size={12} />
              <span>Not Attended ({notAttendedCount})</span>
            </button>
            <button
              onClick={() => { setOutcomeFilter('ALL'); setResultPage(1); }}
              className={`px-3 py-1 rounded-md text-xs font-bold transition-all ${
                outcomeFilter === 'ALL'
                  ? 'bg-gray-800 text-white shadow-xs'
                  : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              All Registered ({branchResults.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {assignedDepts.length > 1 && (
              <div className="flex items-center gap-1.5 bg-gray-50 border border-gray-300 rounded px-2 py-1 text-xs">
                <Filter size={12} className="text-gray-500" />
                <select
                  value={selectedResultDept}
                  onChange={(e) => {
                    setSelectedResultDept(e.target.value);
                    setResultPage(1);
                  }}
                  className="bg-transparent text-xs font-semibold text-navy-900 focus:outline-none cursor-pointer"
                >
                  <option value="ALL">All Branch ({assignedDepts.join(', ')})</option>
                  {assignedDepts.map((dCode: string) => (
                    <option key={dCode} value={dCode}>
                      {dCode}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="relative">
              <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Search examinee or ID..."
                value={resultSearch}
                onChange={(e) => {
                  setResultSearch(e.target.value);
                  setResultPage(1);
                }}
                className="pl-8 pr-2.5 py-1 text-xs rounded border border-gray-300 focus:outline-none focus:ring-1 focus:ring-navy-600 focus:border-navy-600 bg-white w-44"
              />
            </div>

            <button
              onClick={() => {
                const targetDept = selectedResultDept === 'ALL' ? assignedDepts[0] : selectedResultDept;
                handleForwardToHod(targetDept);
              }}
              disabled={Boolean(forwardingDept) || isActionLoading}
              className="py-1 px-3 rounded text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors shrink-0"
              title="Forward this candidate examination list to Head of Department (HOD)"
            >
              <Send size={12} />
              <span>
                {selectedResultDept === 'ALL'
                  ? 'Send List to HOD'
                  : `Send ${selectedResultDept} List to HOD`}
              </span>
            </button>
          </div>
        </div>

        {/* Results Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="table-header">
                <th className="px-3 py-3 text-left w-12">S.No</th>
                <th className="px-3 py-3 text-left">Application ID</th>
                <th className="px-3 py-3 text-left">Candidate Name</th>
                <th className="px-3 py-3 text-center">Department</th>
                <th className="px-3 py-3 text-center">Attendance</th>
                <th className="px-3 py-3 text-center">Original (150)</th>
                <th className="px-3 py-3 text-center bg-navy-50/70 text-navy-900 font-bold">
                  Converted (30)
                </th>
                <th className="px-3 py-3 text-center">Percentage</th>
                <th className="px-3 py-3 text-center">Dept. Rank</th>
                <th className="px-3 py-3 text-center">Outcome</th>
                <th className="px-3 py-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {isLoading ? (
                <tr>
                  <td colSpan={11} className="px-4 py-8 text-center text-gray-500 text-xs">
                    Loading examination results for {assignedDepts.join(', ')}...
                  </td>
                </tr>
              ) : paginatedResults.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-8 text-center text-gray-500 text-xs">
                    No results found matching the selected filter.
                  </td>
                </tr>
              ) : (
                paginatedResults.map((r, idx) => {
                  const appId = r.candidateAppId || `PHD2026${String(idx + 1).padStart(4, '0')}`;
                  const name = r.candidateName || 'Candidate';
                  const deptCode = r.departmentShortName || r.departmentCode || 'GEN';
                  const hasAttended = isCandidateAttended(r);
                  const originalScore = r.examinationScore150 ?? r.totalScore ?? 0;
                  const convertedScore = r.convertedScore30 ?? Number(((originalScore / 150) * 30).toFixed(2));
                  const percentage = r.percentage ?? Number(((originalScore / 150) * 100).toFixed(2));
                  const rank = r.departmentRank;
                  const isCleared = r.isCleared === true || (hasAttended && originalScore > 60);
                  const isAbsent = r.resultStatus === 'ABSENT' || r.submissionStatus === 'Absent';
                  const rowNumber = (resultPage - 1) * resultPageSize + idx + 1;

                  return (
                    <tr key={r.resultId || appId || idx} className="table-row-hover">
                      <td className="px-3 py-3 text-xs font-mono text-gray-400">
                        {String(rowNumber).padStart(2, '0')}
                      </td>
                      <td className="px-3 py-3 text-xs font-mono font-bold text-navy-900">
                        {appId}
                      </td>
                      <td className="px-3 py-3 text-xs font-medium text-gray-900">
                        {name}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-gray-100 text-gray-700 border border-gray-200">
                          {deptCode}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center">
                        {hasAttended ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            <CheckCircle2 size={10} />
                            Attended
                          </span>
                        ) : isAbsent ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                            <AlertCircle size={10} />
                            Absent
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            <Clock size={10} />
                            Not Attended
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center font-mono text-xs font-bold text-gray-900">
                        {hasAttended ? `${originalScore} / 150` : <span className="text-gray-400 font-normal font-mono">—</span>}
                      </td>
                      <td className="px-3 py-3 text-center bg-navy-50/40">
                        {hasAttended ? (
                          <span className="font-mono text-xs font-extrabold text-navy-900 px-2 py-0.5 rounded bg-navy-100/70 border border-navy-200">
                            {convertedScore.toFixed(2)} / 30
                          </span>
                        ) : (
                          <span className="text-gray-400 font-normal font-mono">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center font-mono text-xs text-gray-700">
                        {hasAttended ? `${percentage.toFixed(1)}%` : <span className="text-gray-400 font-normal font-mono">—</span>}
                      </td>
                      <td className="px-3 py-3 text-center font-mono text-xs font-bold text-navy-800">
                        {hasAttended && rank ? `${rank}` : <span className="text-gray-400 font-normal font-mono">—</span>}
                      </td>
                      <td className="px-3 py-3 text-center">
                        {hasAttended ? (
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              isCleared
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {isCleared ? 'Cleared' : 'Not Cleared'}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-gray-100 text-gray-500">
                            {isAbsent ? 'Absent' : 'Not Attended'}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            isPublished
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                              : hasAttended
                              ? 'bg-blue-100 text-blue-800 border border-blue-200'
                              : 'bg-gray-100 text-gray-500'
                          }`}
                        >
                          {isPublished ? 'PUBLISHED' : (hasAttended ? 'READY' : 'NOT ATTENDED')}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Results Pagination */}
        <div className="px-5 py-3 border-t border-gray-100 bg-gray-50 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-600">
          <div>
            Showing{' '}
            <span className="font-bold text-gray-900">
              {filteredResults.length === 0 ? 0 : (resultPage - 1) * resultPageSize + 1}
            </span>{' '}
            to{' '}
            <span className="font-bold text-gray-900">
              {Math.min(resultPage * resultPageSize, filteredResults.length)}
            </span>{' '}
            of <span className="font-bold text-navy-900">{filteredResults.length}</span> examinees in branch
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setResultPage((p) => Math.max(1, p - 1))}
              disabled={resultPage === 1}
              className="p-1.5 rounded border border-gray-300 bg-white hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed text-gray-700"
            >
              <ChevronLeft size={14} />
            </button>
            <span className="text-xs font-semibold px-2 py-0.5 bg-white border border-gray-200 rounded">
              Page {resultPage} of {resultTotalPages}
            </span>
            <button
              onClick={() => setResultPage((p) => Math.min(resultTotalPages, p + 1))}
              disabled={resultPage === resultTotalPages}
              className="p-1.5 rounded border border-gray-300 bg-white hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed text-gray-700"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* SECTION 4: BRANCH DISTRIBUTION AUDIT HISTORY */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History size={16} className="text-gray-500" />
            <h3 className="text-sm font-bold text-gray-900">Branch Distribution Audit History</h3>
          </div>
          <span className="text-xs text-gray-500">{auditLogs.length} Events</span>
        </div>
        <div className="max-h-48 overflow-y-auto divide-y divide-gray-100 text-xs">
          {auditLogs.length === 0 ? (
            <p className="p-4 text-center text-gray-400">No branch distribution audit events found.</p>
          ) : (
            auditLogs.map((log, idx) => (
              <div key={idx} className="p-3 px-5 flex items-center justify-between hover:bg-gray-50">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-gray-400 text-[11px]">
                    {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </span>
                  <span className="font-bold text-navy-950">{log.action?.replace(/_/g, ' ')}</span>
                  <span className="text-gray-500">Dept: <strong className="text-gray-700">{log.departmentCode}</strong></span>
                  <span className="text-gray-400">by {log.actor}</span>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {log.status}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Safe Paper View Modal */}
      {paperModalItem && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-gray-300 max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-sm font-bold text-gray-900">
                Question Paper Status — {paperModalItem.departmentName} ({paperModalItem.departmentCode})
              </h3>
              <button
                onClick={() => setPaperModalItem(null)}
                className="text-gray-400 hover:text-gray-700 font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 rounded bg-gray-50 border border-gray-200 space-y-1">
                <p><strong>Workflow State:</strong> {paperModalItem.workflowState}</p>
                <p><strong>Version:</strong> v{paperModalItem.version}</p>
                <p><strong>Total MCQs:</strong> {paperModalItem.totalQuestions} (150 Marks)</p>
                <p><strong>Release Status:</strong> {paperModalItem.statusMessage}</p>
              </div>

              {paperModalItem.questionsRedacted ? (
                <div className="p-3.5 rounded bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2.5">
                  <Lock size={16} className="text-amber-700 shrink-0 mt-0.5" />
                  <p>{paperModalItem.redactionReason}</p>
                </div>
              ) : (
                <div className="p-3.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-start gap-2.5">
                  <CheckCircle size={16} className="text-emerald-700 shrink-0 mt-0.5" />
                  <p>Question paper text is released and verified for session delivery ({paperModalItem.questions?.length || 100} MCQs).</p>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <Button variant="secondary" size="sm" onClick={() => setPaperModalItem(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────────
          MODAL: CANDIDATE EXAMINATION DETAILS BEING FORWARDED TO HOD
      ──────────────────────────────────────────────────────────────────────── */}
      {viewingForwardDept && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-5 border-b border-gray-200 flex items-center justify-between bg-gray-50/70">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-indigo-50 text-indigo-700">
                  <Eye size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-gray-900">
                    Candidate Examination List Being Forwarded to HOD ({viewingForwardDept})
                  </h3>
                  <p className="text-xs text-gray-500">
                    Department of {DEPARTMENTS.find((d) => d.shortName.toUpperCase() === viewingForwardDept)?.name || `${viewingForwardDept} Department`} &bull; Official Examinee Responses and Marks (150 &rarr; 30)
                  </p>
                </div>
              </div>
              <button
                onClick={() => setViewingForwardDept(null)}
                className="text-gray-400 hover:text-gray-700 text-2xl font-bold px-2 py-1 cursor-pointer"
              >
                &times;
              </button>
            </div>

            {/* Modal Content - Candidates Table */}
            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              {/* Summary Badges */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                {(() => {
                  const deptList = branchResults.filter(
                    (r) =>
                      getCanonicalDeptCode(r) === viewingForwardDept &&
                      (r.isAttended || r.status === 'ATTENDED' || r.status === 'SUBMITTED')
                  );
                  const cleared = deptList.filter(
                    (r) => r.isCleared || (r.rawTotalScore ?? r.score150 ?? 0) > 60
                  ).length;
                  const notCleared = deptList.length - cleared;
                  const wfItem = examWorkflow.find(
                    (w) => (w.departmentCode || '').toUpperCase() === viewingForwardDept
                  );
                  const isFwd =
                    wfItem?.status === 'FORWARDED_TO_HOD' ||
                    wfItem?.status === 'FORWARDED_TO_DEPT_INCHARGE';

                  return (
                    <>
                      <div className="p-2.5 rounded-lg bg-gray-50 border border-gray-200">
                        <span className="text-[10px] uppercase font-bold text-gray-500">Examinees Attended</span>
                        <p className="text-lg font-bold text-navy-950 font-mono mt-0.5">{deptList.length}</p>
                      </div>
                      <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200">
                        <span className="text-[10px] uppercase font-bold text-emerald-700">Cleared (&gt;60)</span>
                        <p className="text-lg font-bold text-emerald-800 font-mono mt-0.5">{cleared}</p>
                      </div>
                      <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200">
                        <span className="text-[10px] uppercase font-bold text-rose-700">Not Cleared</span>
                        <p className="text-lg font-bold text-rose-800 font-mono mt-0.5">{notCleared}</p>
                      </div>
                      <div className="p-2.5 rounded-lg bg-indigo-50 border border-indigo-200">
                        <span className="text-[10px] uppercase font-bold text-indigo-700">Forwarding Status</span>
                        <p className="text-xs font-bold text-indigo-900 mt-1">
                          {isFwd ? '✓ Forwarded to HOD' : 'Ready to Forward'}
                        </p>
                      </div>
                    </>
                  );
                })()}
              </div>

              {/* Candidates Table */}
              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <div className="overflow-x-auto max-h-[400px] overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 z-10 bg-gray-100 border-b border-gray-200 text-gray-600 font-semibold uppercase tracking-wider text-[11px]">
                      <tr>
                        <th className="py-2.5 px-3 w-10">#</th>
                        <th className="py-2.5 px-3">Application ID</th>
                        <th className="py-2.5 px-3">Dept Reg ID</th>
                        <th className="py-2.5 px-3">Candidate Name</th>
                        <th className="py-2.5 px-3 text-center">Raw Score (/150)</th>
                        <th className="py-2.5 px-3 text-center">Converted (/30)</th>
                        <th className="py-2.5 px-3 text-center">Clearance Status</th>
                        <th className="py-2.5 px-3 text-center">Verification</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 bg-white">
                      {(() => {
                        const deptList = branchResults.filter(
                          (r) =>
                            getCanonicalDeptCode(r) === viewingForwardDept &&
                            (r.isAttended || r.status === 'ATTENDED' || r.status === 'SUBMITTED')
                        );
                        if (deptList.length === 0) {
                          return (
                            <tr>
                              <td colSpan={8} className="py-8 text-center text-gray-400">
                                No candidate examination attempts found for {viewingForwardDept}.
                              </td>
                            </tr>
                          );
                        }
                        return deptList.map((r, idx) => {
                          const raw =
                            r.rawTotalScore ??
                            r.score150 ??
                            (r.convertedScore30 ? (r.convertedScore30 / 30) * 150 : 0);
                          const conv30 =
                            r.convertedScore30 ?? Number(((raw / 150) * 30).toFixed(2));
                          const isCleared =
                            r.isCleared !== undefined ? r.isCleared : raw > 60 || conv30 >= 12;

                          return (
                            <tr key={idx} className="hover:bg-gray-50/80 transition-colors">
                              <td className="py-2.5 px-3 text-gray-400 font-mono">{idx + 1}</td>
                              <td className="py-2.5 px-3 font-mono font-bold text-navy-950">
                                {r.app_id || r.applicationNumber || r.candidateAppId}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-indigo-700 font-semibold">
                                {r.dept_id || `26${viewingForwardDept}1001`}
                              </td>
                              <td className="py-2.5 px-3 font-medium text-gray-900">
                                {r.candidateName || r.name}
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono font-bold text-navy-950">
                                {raw} / 150
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono font-bold text-indigo-700">
                                {conv30} / 30
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                {isCleared ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-300">
                                    CLEARED
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-800 border border-rose-300">
                                    NOT CLEARED
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-blue-50 text-blue-700 border border-blue-200">
                                  {r.isVerified ? 'VERIFIED' : 'PROCESSED'}
                                </span>
                              </td>
                            </tr>
                          );
                        });
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-gray-200 bg-gray-50 flex items-center justify-between">
              <button
                onClick={() => {
                  setSelectedResultDept(viewingForwardDept);
                  setViewingForwardDept(null);
                  const el = document.getElementById('results-section');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
                className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 underline cursor-pointer"
              >
                View &amp; Filter in Main Results Table &darr;
              </button>

              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => handleDownloadDeptPDF(viewingForwardDept)}
                  className="py-1.5 px-3 rounded-lg text-xs font-bold bg-white border border-gray-300 text-gray-700 hover:bg-gray-100 flex items-center gap-1.5 cursor-pointer"
                >
                  <Download size={13} />
                  <span>Download PDF</span>
                </button>
                <button
                  onClick={() => {
                    handleForwardToHod(viewingForwardDept);
                  }}
                  disabled={forwardingDept === viewingForwardDept}
                  className="py-1.5 px-3 rounded-lg text-xs font-bold bg-indigo-700 hover:bg-indigo-800 text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <Send size={13} />
                  <span>{forwardingDept === viewingForwardDept ? 'Forwarding...' : 'Forward to HOD'}</span>
                </button>
                <button
                  onClick={() => setViewingForwardDept(null)}
                  className="py-1.5 px-3 rounded-lg text-xs font-bold bg-gray-200 hover:bg-gray-300 text-gray-800 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AssociateDeanDashboard;
