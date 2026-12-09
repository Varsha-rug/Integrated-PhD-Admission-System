import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarClock,
  BookOpen,
  ClipboardList,
  BarChart2,
  FileCheck,
  ShieldCheck,
  ArrowRight,
  TrendingUp,
  Users,
  Search,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Filter,
  CheckCircle2,
  Download,
  FileSpreadsheet,
} from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader';
import SummaryCard from '../../components/ui/SummaryCard';
import Button from '../../components/ui/Button';
import { DEPARTMENTS } from '../../data/departments';
import {
  schedulingApi,
  questionPaperApi,
  conductionApi,
  resultApi,
  admissionApi,
} from '../../services/api';
import { generateCandidatesWrittenPDF } from '../../utils/pdfGenerator';

export const RDOverview: React.FC = () => {
  const navigate = useNavigate();

  // Metrics state
  const [timetableStatus, setTimetableStatus] = useState<string>('Loading...');
  const [totalSessions, setTotalSessions] = useState<number>(0);
  const [papersTransferred, setPapersTransferred] = useState<number>(0);
  const [papersPendingRelease, setPapersPendingRelease] = useState<number>(0);
  const [activeSessionsCount, setActiveSessionsCount] = useState<number>(0);
  const [resultsPublished, setResultsPublished] = useState<boolean>(false);
  const [clearedCandidates, setClearedCandidates] = useState<number>(0);
  const [totalCandidates, setTotalCandidates] = useState<number>(0);

  // Candidates who attended the examination (candidates_wirtten)
  const [candidates, setCandidates] = useState<any[]>([]);
  const [candidatesLoading, setCandidatesLoading] = useState<boolean>(false);
  const [selectedDept, setSelectedDept] = useState<string>('ALL');
  const [candidateSearch, setCandidateSearch] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [downloadingPdf, setDownloadingPdf] = useState<boolean>(false);
  const itemsPerPage = 8;

  const fetchOverview = async () => {
    try {
      const [ttRes, paperRes, sessionRes, resRes] = await Promise.allSettled([
        schedulingApi.getTimetable(),
        questionPaperApi.getWorkflowStatus(),
        conductionApi.getAllSessions(),
        resultApi.getConsolidatedReview(),
      ]);

      if (ttRes.status === 'fulfilled' && ttRes.value.success) {
        const tt = ttRes.value.data;
        setTimetableStatus(tt?.status || 'NOT_GENERATED');
        setTotalSessions(tt?.entries?.length || 0);
      }

      if (paperRes.status === 'fulfilled' && paperRes.value.success) {
        const list = Array.isArray(paperRes.value.data) ? paperRes.value.data : [];
        const transferred = list.filter((p: any) =>
          p.workflowState === 'TRANSFERRED_TO_RESEARCH_DIRECTOR' ||
          p.workflowState === 'RELEASED_TO_ASSOCIATE_DEANS' ||
          p.workflowState === 'FORWARDED_TO_DEPARTMENTS' ||
          p.workflowState === 'READY_TO_OPEN' ||
          p.workflowState === 'IN_PROGRESS' ||
          p.workflowState === 'CLOSED'
        ).length;
        const pendingRelease = list.filter((p: any) =>
          p.workflowState === 'TRANSFERRED_TO_RESEARCH_DIRECTOR'
        ).length;
        setPapersTransferred(transferred);
        setPapersPendingRelease(pendingRelease);
      }

      if (sessionRes.status === 'fulfilled' && sessionRes.value.success) {
        const sList = Array.isArray(sessionRes.value.data) ? sessionRes.value.data : [];
        const inProg = sList.filter((s: any) => s.status === 'IN_PROGRESS' || s.status === 'READY_TO_OPEN').length;
        setActiveSessionsCount(inProg);
      }

      if (resRes.status === 'fulfilled' && resRes.value.success) {
        const rData = resRes.value.data;
        setResultsPublished(Boolean(rData?.isPublished));
        const allRes = rData?.results || [];
        setTotalCandidates(allRes.length);
        const cleared = allRes.filter((r: any) => r.isCleared === true).length;
        setClearedCandidates(cleared);
      }
    } catch (e) {
      console.warn('RD overview load note:', e);
    }
  };

  // Fetch candidates who attended the online exam from candidates_wirtten collection
  const fetchCandidates = async (deptCode?: string) => {
    setCandidatesLoading(true);
    try {
      const deptParam = deptCode && deptCode !== 'ALL' ? deptCode : undefined;
      const res = await resultApi.getCandidatesWritten(deptParam);
      if (res && res.success && Array.isArray(res.candidates)) {
        setCandidates(res.candidates);
      } else {
        // Fallback to eligible candidates if collection is empty
        const fallbackRes = await admissionApi.getEligibleCandidates(deptParam);
        const list = Array.isArray(fallbackRes.data) ? fallbackRes.data : (fallbackRes.data?.records || []);
        setCandidates(list);
      }
    } catch (err) {
      console.warn('Candidates written registry load note:', err);
      try {
        const deptParam = deptCode && deptCode !== 'ALL' ? deptCode : undefined;
        const fallbackRes = await admissionApi.getEligibleCandidates(deptParam);
        const list = Array.isArray(fallbackRes.data) ? fallbackRes.data : (fallbackRes.data?.records || []);
        setCandidates(list);
      } catch {
        setCandidates([]);
      }
    } finally {
      setCandidatesLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
    fetchCandidates();
  }, []);

  const handleDepartmentChange = (dept: string) => {
    setSelectedDept(dept);
    setCurrentPage(1);
    fetchCandidates(dept);
  };

  // Download real PDF file of candidates who attended the examination
  const handleDownloadAttendedPdf = async () => {
    setDownloadingPdf(true);
    try {
      const blob = await resultApi.downloadCandidatesWrittenPdf(selectedDept);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = selectedDept !== 'ALL'
        ? `PTU_PhD_Entrance_Exam_${selectedDept}_Attended_Candidates_2026.pdf`
        : 'PTU_PhD_Entrance_Exam_Attended_Candidates_2026.pdf';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.warn('Server PDF fallback to client-side generator:', err);
      generateCandidatesWrittenPDF(filteredCandidates, '2026–27', selectedDept);
    } finally {
      setDownloadingPdf(false);
    }
  };

  // Filter candidates by search term (includes App ID, Dept Reg ID, Name, Dept)
  const filteredCandidates = candidates.filter((c: any) => {
    const id = String(c.app_id || c.candidateAppId || c.applicationId || c.candidateId || '').toLowerCase();
    const deptId = String(c.dept_id || '').toLowerCase();
    const name = String(c.name || c.candidateName || '').toLowerCase();
    const dept = String(c.dept || c.dept_code || c.department || '').toLowerCase();
    const query = candidateSearch.toLowerCase().trim();
    if (!query) return true;
    return id.includes(query) || deptId.includes(query) || name.includes(query) || dept.includes(query);
  });

  const totalPages = Math.max(1, Math.ceil(filteredCandidates.length / itemsPerPage));
  const paginatedCandidates = filteredCandidates.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const actionPages = [
    {
      title: 'Examination Timetable',
      description: 'View conflict-validated timetable schedules and session distributions.',
      path: '/rd/timetable',
      icon: CalendarClock,
      statusBadge: timetableStatus === 'PUBLISHED' ? 'Published' : 'Under Review',
      badgeColor: timetableStatus === 'PUBLISHED' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800',
    },
    {
      title: 'Question Papers & Release',
      description: 'Track submission compliance from Exam In-Charge and release to Associate Deans.',
      path: '/rd/question-papers',
      icon: BookOpen,
      statusBadge: papersPendingRelease > 0 ? `${papersPendingRelease} Pending Release` : `${papersTransferred} Received`,
      badgeColor: papersPendingRelease > 0 ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800',
    },
    {
      title: 'Live Exam Monitoring',
      description: 'Monitor real-time session progress, hall opening status, and candidate attendance.',
      path: '/rd/monitoring',
      icon: ClipboardList,
      statusBadge: activeSessionsCount > 0 ? `${activeSessionsCount} Active Sessions` : 'Standby / Scheduled',
      badgeColor: activeSessionsCount > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-800',
    },
    {
      title: 'Exam Evaluation & Cleared Excel',
      description: 'Automated minus marking evaluation, filter cleared candidates (>60 marks), and Excel sheet sync.',
      path: '/rd/evaluation',
      icon: FileSpreadsheet,
      statusBadge: clearedCandidates > 0 ? `${clearedCandidates} Cleared` : 'Evaluation Ready',
      badgeColor: 'bg-emerald-100 text-emerald-800',
    },
    {
      title: 'Department-Wise Results',
      description: 'Inspect Cleared candidates (Score > 60) and Complete examination datasets.',
      path: '/rd/department-results',
      icon: BarChart2,
      statusBadge: totalCandidates > 0 ? `${totalCandidates} Candidates` : 'Pending Results',
      badgeColor: 'bg-indigo-100 text-indigo-800',
    },
    {
      title: 'Consolidated Results & PDF',
      description: 'Review final university results and download the Consolidated Result PDF.',
      path: '/rd/consolidated-results',
      icon: FileCheck,
      statusBadge: resultsPublished ? 'Official PDF Available' : 'Awaiting Publication',
      badgeColor: resultsPublished ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800',
    },
    {
      title: 'Reports & Analytics',
      description: 'Review department qualification rates, performance rankings, and statistics.',
      path: '/rd/reports',
      icon: TrendingUp,
      statusBadge: 'Statistical Insights',
      badgeColor: 'bg-purple-100 text-purple-800',
    },
  ];

  return (
    <div className="p-6 lg:p-8 max-w-screen-xl space-y-7">
      <PageHeader
        title="Research Director Portal"
        subtitle="End-to-end examination executive overview, question paper distribution, and institutional candidate registry."
        breadcrumb="Research Director → Overview"
        showBack={true}
        onBack={() => { window.location.href = 'http://127.0.0.1:8000/#admin'; }}
        actions={
          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline-flex px-3 py-1 rounded-full text-xs font-bold bg-navy-50 text-navy-800 border border-navy-200">
              Academic Year: 2026–2027
            </span>
            <Button
              variant="secondary"
              size="sm"
              icon={RefreshCw}
              onClick={() => {
                fetchOverview();
                fetchCandidates(selectedDept);
              }}
            >
              Refresh
            </Button>
          </div>
        }
      />

      {/* METRIC SUMMARY CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard
          title="Timetable Status"
          value={timetableStatus}
          subtitle={`${totalSessions} department sessions scheduled`}
          icon={CalendarClock}
          iconColor={timetableStatus === 'PUBLISHED' ? 'text-emerald-700' : 'text-amber-700'}
          iconBg={timetableStatus === 'PUBLISHED' ? 'bg-emerald-50' : 'bg-amber-50'}
        />
        <SummaryCard
          title="Papers Received"
          value={`${papersTransferred} / 13`}
          subtitle={papersPendingRelease > 0 ? `${papersPendingRelease} awaiting release to Deans` : 'All scheduled papers received'}
          icon={BookOpen}
          iconColor="text-blue-700"
          iconBg="bg-blue-50"
        />
        <SummaryCard
          title="Active Exam Sessions"
          value={activeSessionsCount}
          subtitle="Conducted by Department In-Charges"
          icon={ClipboardList}
          iconColor={activeSessionsCount > 0 ? 'text-emerald-700' : 'text-slate-600'}
          iconBg={activeSessionsCount > 0 ? 'bg-emerald-50' : 'bg-slate-50'}
        />
        <SummaryCard
          title="Results Status"
          value={resultsPublished ? 'PUBLISHED' : 'IN REVIEW'}
          subtitle={resultsPublished ? `${clearedCandidates} cleared of ${totalCandidates}` : 'Awaiting Associate Dean publication'}
          icon={ShieldCheck}
          iconColor={resultsPublished ? 'text-emerald-700' : 'text-amber-700'}
          iconBg={resultsPublished ? 'bg-emerald-50' : 'bg-amber-50'}
        />
      </div>

      {/* MODULE WORKFLOW TILES */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {actionPages.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.path}
              onClick={() => navigate(item.path)}
              className="card p-5 hover:shadow-md hover:border-navy-300 transition-all cursor-pointer flex flex-col justify-between group"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-lg bg-navy-50 text-navy-900 flex items-center justify-center group-hover:bg-navy-900 group-hover:text-white transition-colors">
                    <Icon size={20} />
                  </div>
                  <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${item.badgeColor}`}>
                    {item.statusBadge}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-gray-900 group-hover:text-navy-900">
                  {item.title}
                </h3>
                <p className="text-xs text-gray-600 mt-1.5 leading-relaxed">
                  {item.description}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between text-xs font-bold text-navy-700 group-hover:text-navy-950">
                <span>Access Module</span>
                <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
              </div>
            </div>
          );
        })}
      </div>

      {/* CANDIDATES WHO ATTENDED THE ONLINE EXAMINATION (candidates_wirtten) */}
      <div className="card overflow-hidden border border-gray-200 shadow-sm">
        <div className="px-5 py-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
          <div>
            <div className="flex items-center gap-2">
              <Users size={18} className="text-navy-800" />
              <h3 className="text-sm font-bold text-gray-900">
                Candidates Who Attended the Online Examination
              </h3>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                Attendance Registry
              </span>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Authoritative examination attendance and performance records from <code className="font-mono text-navy-800 font-bold bg-navy-50 px-1 py-0.5 rounded">candidates_wirtten</code> collection. Includes both Cleared and Not-Cleared examinees.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Downloadable PDF option beside candidate list */}
            <Button
              variant="primary"
              size="sm"
              icon={Download}
              onClick={handleDownloadAttendedPdf}
              disabled={downloadingPdf || filteredCandidates.length === 0}
              className="bg-navy-900 hover:bg-navy-800 text-white font-bold cursor-pointer text-xs shadow-xs"
              title="Download official PDF of candidates who attended the examination"
            >
              {downloadingPdf ? 'Generating PDF...' : 'Download Attended Candidates PDF'}
            </Button>

            {/* Department Dropdown */}
            <div className="flex items-center gap-1.5 bg-gray-50 border border-gray-300 rounded-lg px-2.5 py-1 text-xs">
              <Filter size={13} className="text-gray-500" />
              <span className="font-semibold text-gray-700 text-[11px]">Dept:</span>
              <select
                value={selectedDept}
                onChange={(e) => handleDepartmentChange(e.target.value)}
                className="bg-transparent text-xs font-semibold text-navy-900 focus:outline-none cursor-pointer"
              >
                <option value="ALL">All Departments (13)</option>
                {DEPARTMENTS.filter(d => !d.isPlaceholder).map((d) => (
                  <option key={d.shortName} value={d.shortName}>
                    {d.name} ({d.shortName})
                  </option>
                ))}
              </select>
            </div>

            {/* Candidate Search */}
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Search candidate, App ID, Reg ID..."
                value={candidateSearch}
                onChange={(e) => {
                  setCandidateSearch(e.target.value);
                  setCurrentPage(1);
                }}
                className="pl-8 pr-2.5 py-1 text-xs rounded-lg border border-gray-300 focus:outline-none focus:ring-1 focus:ring-navy-600 focus:border-navy-600 bg-white w-48 sm:w-56"
              />
            </div>
          </div>
        </div>

        {/* Attended Candidate Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="table-header">
                <th className="px-4 py-3 text-left w-14">S.No</th>
                <th className="px-4 py-3 text-left">Application ID</th>
                <th className="px-4 py-3 text-left">Dept Reg ID</th>
                <th className="px-4 py-3 text-left">Candidate Name</th>
                <th className="px-4 py-3 text-left">Department</th>
                <th className="px-4 py-3 text-center">Attendance</th>
                <th className="px-4 py-3 text-center">Score / 150</th>
                <th className="px-4 py-3 text-center">Score / 30</th>
                <th className="px-4 py-3 text-center">Result Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {candidatesLoading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-gray-500 text-xs">
                    Loading attended candidate records from candidates_wirtten collection...
                  </td>
                </tr>
              ) : paginatedCandidates.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-gray-500 text-xs">
                    No attended candidates found matching criteria.
                  </td>
                </tr>
              ) : (
                paginatedCandidates.map((c, idx) => {
                  const appId = c.app_id || c.candidateAppId || `PHD2026${String(idx + 1).padStart(4, '0')}`;
                  const deptId = c.dept_id || '-';
                  const name = c.name || c.candidateName || 'Candidate';
                  const deptCode = c.dept_code || c.departmentShortName || c.dept || 'IT';
                  const matchedDept = DEPARTMENTS.find(
                    (d) => d.shortName.toUpperCase() === String(deptCode).toUpperCase() || d.name.toUpperCase() === String(deptCode).toUpperCase()
                  );
                  const displayDeptName = matchedDept ? matchedDept.name : (c.dept || deptCode);
                  const displayDeptCode = matchedDept ? matchedDept.shortName : deptCode;
                  const rowNumber = (currentPage - 1) * itemsPerPage + idx + 1;
                  const score150 = typeof c.examinationScore150 === 'number' ? c.examinationScore150 : (typeof c.totalScore === 'number' ? c.totalScore : '-');
                  const score30 = typeof c.convertedScore30 === 'number' ? c.convertedScore30.toFixed(2) : (typeof c.exam_score === 'number' ? Number(c.exam_score).toFixed(2) : '-');
                  const isCleared = c.isCleared === true;

                  return (
                    <tr key={c._id || appId || idx} className="table-row-hover">
                      <td className="px-4 py-3 text-xs font-mono text-gray-400">
                        {String(rowNumber).padStart(2, '0')}
                      </td>
                      <td className="px-4 py-3 text-xs font-mono font-bold text-navy-900">
                        {appId}
                      </td>
                      <td className="px-4 py-3 text-xs font-mono text-gray-700">
                        {deptId}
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
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 size={11} className="text-emerald-600" />
                          Present
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center text-xs font-mono font-bold text-gray-900">
                        {score150}
                      </td>
                      <td className="px-4 py-3 text-center text-xs font-mono font-bold text-navy-950">
                        {score30}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {isCleared ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                            CLEARED
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                            NOT CLEARED
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION AND STATS FOOTER */}
        <div className="px-5 py-3 border-t border-gray-100 bg-gray-50 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-600">
          <div>
            Showing{' '}
            <span className="font-bold text-gray-900">
              {filteredCandidates.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}
            </span>{' '}
            to{' '}
            <span className="font-bold text-gray-900">
              {Math.min(currentPage * itemsPerPage, filteredCandidates.length)}
            </span>{' '}
            of <span className="font-bold text-navy-900">{filteredCandidates.length}</span> attended candidates
            <span className="ml-2 text-gray-500">
              ({filteredCandidates.filter(c => c.isCleared === true).length} Cleared, {filteredCandidates.filter(c => !c.isCleared).length} Not Cleared)
            </span>
            {selectedDept !== 'ALL' && (
              <span className="ml-2 text-navy-700 font-semibold">({selectedDept} Department)</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="p-1.5 rounded border border-gray-300 bg-white hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed text-gray-700 cursor-pointer"
              title="Previous Page"
            >
              <ChevronLeft size={14} />
            </button>
            <span className="text-xs font-semibold px-2 py-0.5 bg-white border border-gray-200 rounded">
              Page {currentPage} of {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="p-1.5 rounded border border-gray-300 bg-white hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed text-gray-700 cursor-pointer"
              title="Next Page"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RDOverview;
