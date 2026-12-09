import React, { useState, useEffect, useMemo } from 'react';
import {
  TrendingUp,
  Award,
  Users,
  Search,
  Filter,
  Building2,
  CheckCircle2,
  AlertTriangle,
  X,
} from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader';
import SummaryCard from '../../components/ui/SummaryCard';
import { resultApi } from '../../services/api';
import { DEPARTMENTS } from '../../data/departments';

interface DeptMetric {
  code: string;
  name: string;
  total: number;
  cleared: number;
  notCleared: number;
  absent: number;
  passPercentage: number;
  avgScore30: number;
}

export const RDReports: React.FC = () => {
  const [loading, setLoading] = useState<boolean>(true);
  const [metrics, setMetrics] = useState<DeptMetric[]>([]);
  const [allStudents, setAllStudents] = useState<any[]>([]);
  const [totalAppeared, setTotalAppeared] = useState<number>(0);
  const [totalCleared, setTotalCleared] = useState<number>(0);

  // Student filter controls
  const [selectedDept, setSelectedDept] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  useEffect(() => {
    async function loadReportData() {
      setLoading(true);
      try {
        const res = await resultApi.getConsolidatedReview();
        if (res.success && res.data && Array.isArray(res.data.results)) {
          const allRes = res.data.results;
          setAllStudents(allRes);

          const appeared = allRes.filter((r: any) => r.resultStatus !== 'ABSENT');
          const cleared = allRes.filter((r: any) => r.isCleared === true);

          setTotalAppeared(appeared.length);
          setTotalCleared(cleared.length);

          // Group by department
          const deptMap: Record<string, any[]> = {};
          allRes.forEach((r: any) => {
            const d = r.departmentShortName || 'OTHER';
            if (!deptMap[d]) deptMap[d] = [];
            deptMap[d].push(r);
          });

          const deptMetrics: DeptMetric[] = Object.entries(deptMap).map(([code, list]) => {
            const deptAppeared = list.filter((r) => r.resultStatus !== 'ABSENT');
            const deptCleared = list.filter((r) => r.isCleared === true);
            const deptNotCleared = list.filter((r) => !r.isCleared && r.resultStatus !== 'ABSENT');
            const deptAbsent = list.filter((r) => r.resultStatus === 'ABSENT');

            const sumScore = deptAppeared.reduce((acc, r) => {
              const sc = typeof r.convertedScore30 === 'number' ? r.convertedScore30 : (r.totalScore / 150) * 30;
              return acc + sc;
            }, 0);

            const avgScore = deptAppeared.length ? sumScore / deptAppeared.length : 0;
            const passPct = deptAppeared.length ? (deptCleared.length / deptAppeared.length) * 100 : 0;

            return {
              code,
              name: list[0]?.departmentName || code,
              total: list.length,
              cleared: deptCleared.length,
              notCleared: deptNotCleared.length,
              absent: deptAbsent.length,
              passPercentage: Math.round(passPct * 10) / 10,
              avgScore30: Math.round(avgScore * 100) / 100,
            };
          });

          // Sort by pass percentage descending
          deptMetrics.sort((a, b) => b.passPercentage - a.passPercentage);
          setMetrics(deptMetrics);
        }
      } catch (err) {
        console.warn('Reports load error:', err);
      } finally {
        setLoading(false);
      }
    }
    loadReportData();
  }, []);

  const overallQualificationRate = totalAppeared > 0 ? ((totalCleared / totalAppeared) * 100).toFixed(1) : '0.0';

  // Filter student results
  const filteredStudents = useMemo(() => {
    return allStudents.filter((student) => {
      // Department filter
      if (selectedDept !== 'ALL') {
        const deptCode = student.departmentShortName || '';
        if (deptCode.toUpperCase() !== selectedDept.toUpperCase()) {
          return false;
        }
      }

      // Status filter
      if (statusFilter !== 'ALL') {
        const isAbsent = student.resultStatus === 'ABSENT' || student.status === 'ABSENT';
        const isCleared = student.isCleared === true;
        if (statusFilter === 'CLEARED' && !isCleared) return false;
        if (statusFilter === 'NOT_CLEARED' && (isCleared || isAbsent)) return false;
        if (statusFilter === 'ABSENT' && !isAbsent) return false;
      }

      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchId = (student.candidateAppId || '').toLowerCase().includes(q);
        const matchName = (student.candidateName || '').toLowerCase().includes(q);
        const matchDept = (student.departmentName || '').toLowerCase().includes(q) || (student.departmentShortName || '').toLowerCase().includes(q);
        if (!matchId && !matchName && !matchDept) return false;
      }

      return true;
    }).sort((a, b) => {
      const aScore = typeof a.examinationScore150 === 'number'
        ? a.examinationScore150
        : (typeof a.totalScore === 'number' ? a.totalScore : (typeof a.convertedScore30 === 'number' ? a.convertedScore30 * 5 : 0));
      const bScore = typeof b.examinationScore150 === 'number'
        ? b.examinationScore150
        : (typeof b.totalScore === 'number' ? b.totalScore : (typeof b.convertedScore30 === 'number' ? b.convertedScore30 * 5 : 0));
      if (bScore !== aScore) return bScore - aScore;
      const aRank = typeof a.departmentRank === 'number' ? a.departmentRank : 999999;
      const bRank = typeof b.departmentRank === 'number' ? b.departmentRank : 999999;
      if (aRank !== bRank) return aRank - bRank;
      return String(a.candidateAppId || '').localeCompare(String(b.candidateAppId || ''));
    });
  }, [allStudents, selectedDept, statusFilter, searchQuery]);

  return (
    <div className="p-6 lg:p-8 max-w-screen-xl space-y-6">
      <PageHeader
        title="Institutional Examination Reports & Analytics"
        subtitle="Department qualification rates, comparative performance rankings, and examination statistics."
        breadcrumb="Research Director → Reports"
        showBack={true}
        backTo="/rd/overview"
      />

      {/* OVERALL SUMMARY METRICS (3 CARDS) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <SummaryCard
          title="Total Appeared Examinees"
          value={totalAppeared}
          subtitle="Non-absent candidates"
          icon={Users}
          iconColor="text-navy-700"
          iconBg="bg-navy-50"
        />
        <SummaryCard
          title="Overall Qualification Rate"
          value={`${overallQualificationRate}%`}
          subtitle={`${totalCleared} of ${totalAppeared} examinees cleared`}
          icon={TrendingUp}
          iconColor="text-emerald-700"
          iconBg="bg-emerald-50"
        />
        <SummaryCard
          title="Total Cleared (>60 Marks)"
          value={totalCleared}
          subtitle="Qualifying rule satisfied"
          icon={Award}
          iconColor="text-emerald-700"
          iconBg="bg-emerald-50"
        />
      </div>

      {/* DEPARTMENT RANKINGS TABLE */}
      <div className="card overflow-hidden border border-gray-200">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">
              Department Qualification Performance Rankings
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Comparative pass rates and candidate distribution across disciplines.
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-navy-800 bg-navy-50 px-2.5 py-1 rounded">
            Ranked by Clearance %
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="table-header">
                <th className="px-3 py-3 text-left w-12">Rank</th>
                <th className="px-3 py-3 text-left">Department</th>
                <th className="px-3 py-3 text-center">Examinees</th>
                <th className="px-3 py-3 text-center">Cleared (&gt;60)</th>
                <th className="px-3 py-3 text-center">Not Cleared</th>
                <th className="px-3 py-3 text-center">Absent</th>
                <th className="px-3 py-3 text-center w-48">Qualification Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-gray-500 text-xs">
                    Calculating department qualification statistics...
                  </td>
                </tr>
              ) : metrics.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-gray-500 text-xs">
                    No result records available to compute reports.
                  </td>
                </tr>
              ) : (
                metrics.map((m, idx) => (
                  <tr key={m.code} className="table-row-hover">
                    <td className="px-3 py-3 font-mono font-bold text-navy-950 text-xs">
                      #{idx + 1}
                    </td>
                    <td className="px-3 py-3 text-xs font-semibold text-gray-900">
                      {m.name}
                      <span className="ml-2 font-mono text-gray-400 font-normal">({m.code})</span>
                    </td>
                    <td className="px-3 py-3 text-xs font-mono text-center text-gray-800 font-bold">
                      {m.total}
                    </td>
                    <td className="px-3 py-3 text-xs font-mono text-center text-emerald-700 font-bold">
                      {m.cleared}
                    </td>
                    <td className="px-3 py-3 text-xs font-mono text-center text-rose-700">
                      {m.notCleared}
                    </td>
                    <td className="px-3 py-3 text-xs font-mono text-center text-gray-500">
                      {m.absent}
                    </td>
                    <td className="px-3 py-3 text-center">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 bg-gray-200 rounded-full h-2 overflow-hidden">
                          <div
                            className="bg-emerald-600 h-2 rounded-full transition-all"
                            style={{ width: `${Math.min(m.passPercentage, 100)}%` }}
                          />
                        </div>
                        <span className="font-mono font-bold text-xs text-navy-950 w-12 text-right">
                          {m.passPercentage.toFixed(1)}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* DEPARTMENT-WISE ALL STUDENTS RESULTS TABLE */}
      <div className="card overflow-hidden border border-gray-200">
        <div className="px-5 py-4 border-b border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
              <Building2 size={16} className="text-navy-700" />
              Department-Wise Student Examination Results
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Comprehensive student examination scores, conversions, rankings, and qualification status by department.
            </p>
          </div>

          <div className="flex items-center gap-2 font-mono text-xs">
            <span className="px-2.5 py-1 bg-navy-50 text-navy-900 font-bold rounded border border-navy-100">
              {filteredStudents.length} Students Displayed
            </span>
            <span className="px-2.5 py-1 bg-gray-100 text-gray-700 rounded">
              Total {allStudents.length} Examinees
            </span>
          </div>
        </div>

        {/* Filter Controls Bar */}
        <div className="p-4 bg-gray-50/70 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {/* Department Dropdown */}
            <div className="flex items-center gap-1.5 bg-white border border-gray-200 rounded px-2.5 py-1.5">
              <Filter size={14} className="text-gray-400" />
              <label htmlFor="dept-report-select" className="text-xs text-gray-500 font-medium">Department:</label>
              <select
                id="dept-report-select"
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                className="bg-transparent text-xs font-semibold text-navy-900 border-none focus:outline-hidden cursor-pointer"
              >
                <option value="ALL">All Departments ({allStudents.length})</option>
                {DEPARTMENTS.map((d) => {
                  const count = allStudents.filter(
                    (s) => (s.departmentShortName || '').toUpperCase() === d.shortName.toUpperCase()
                  ).length;
                  return (
                    <option key={d.id} value={d.shortName}>
                      {d.name} ({d.shortName}) — {count}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Status Dropdown */}
            <div className="flex items-center gap-1.5 bg-white border border-gray-200 rounded px-2.5 py-1.5">
              <label htmlFor="status-report-select" className="text-xs text-gray-500 font-medium">Status:</label>
              <select
                id="status-report-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-transparent text-xs font-semibold text-navy-900 border-none focus:outline-hidden cursor-pointer"
              >
                <option value="ALL">All Outcomes</option>
                <option value="CLEARED">Cleared (&gt;60)</option>
                <option value="NOT_CLEARED">Not Cleared (&le;60)</option>
                <option value="ABSENT">Absent</option>
              </select>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-2.5 text-gray-400" />
              <input
                type="text"
                placeholder="Search candidate ID or name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-7 py-1.5 text-xs bg-white border border-gray-200 rounded focus:outline-hidden focus:border-navy-600 w-52 sm:w-64"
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
        </div>

        {/* Student Results Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="table-header">
                <th className="px-3 py-3 text-left w-12">S.No</th>
                <th className="px-3 py-3 text-left">Candidate ID</th>
                <th className="px-3 py-3 text-left">Candidate Name</th>
                <th className="px-3 py-3 text-left">Department</th>
                <th className="px-3 py-3 text-center">Score (/150)</th>
                <th className="px-3 py-3 text-center">Score (/30)</th>
                <th className="px-3 py-3 text-center">Percentage</th>
                <th className="px-3 py-3 text-center">Dept Rank</th>
                <th className="px-3 py-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-gray-500 text-xs">
                    Loading student results from database...
                  </td>
                </tr>
              ) : filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-gray-500 text-xs">
                    No student results match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((cand, idx) => {
                  const isCleared = cand.isCleared === true;
                  const isAbsent = cand.resultStatus === 'ABSENT' || cand.status === 'ABSENT';
                  const origScore = isAbsent ? 0 : (cand.totalScore ?? cand.marksObtained ?? 0);
                  const convScore = isAbsent
                    ? '0.00'
                    : (typeof cand.convertedScore30 === 'number'
                      ? cand.convertedScore30.toFixed(2)
                      : ((origScore / 150) * 30).toFixed(2));
                  const pct = isAbsent
                    ? '0.00%'
                    : (cand.percentageFormatted || `${(((origScore / 150) * 100)).toFixed(2)}%`);

                  return (
                    <tr key={cand.candidateAppId || idx} className="table-row-hover">
                      <td className="px-3 py-3 text-gray-400 font-mono text-xs">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="px-3 py-3 font-mono font-bold text-navy-950 text-xs">
                        {cand.candidateAppId}
                      </td>
                      <td className="px-3 py-3 font-semibold text-gray-900 text-xs">
                        {cand.candidateName || 'Candidate'}
                      </td>
                      <td className="px-3 py-3 text-xs text-gray-700">
                        <span>{cand.departmentName}</span>{' '}
                        <span className="font-mono text-gray-400 font-normal">
                          ({cand.departmentShortName})
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center font-mono font-semibold text-xs text-navy-950">
                        {isAbsent ? 'Absent' : `${origScore} / 150`}
                      </td>
                      <td className="px-3 py-3 text-center font-mono font-bold text-xs">
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                          {convScore} / 30
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center font-mono text-xs">
                        <span className={isCleared ? 'text-emerald-700 font-bold' : 'text-gray-600'}>
                          {pct}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center font-mono text-xs">
                        {cand.departmentRank ? (
                          <span className="px-2 py-0.5 rounded bg-navy-50 text-navy-900 font-bold border border-navy-100">
                            {cand.departmentRank}
                          </span>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-bold ${
                            isCleared
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                              : isAbsent
                              ? 'bg-slate-100 text-slate-700 border border-slate-300'
                              : 'bg-rose-100 text-rose-800 border border-rose-300'
                          }`}
                        >
                          {isCleared && <CheckCircle2 size={11} />}
                          {!isCleared && !isAbsent && <AlertTriangle size={11} />}
                          {isCleared ? 'Cleared' : isAbsent ? 'Absent' : 'Not Cleared'}
                        </span>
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
            Showing {filteredStudents.length} of {allStudents.length} candidate results across departments.
          </span>
          <span className="font-mono text-[11px] text-gray-400">
            Institutional Result Registry &bull; POE-RP
          </span>
        </div>
      </div>
    </div>
  );
};
export default RDReports;
