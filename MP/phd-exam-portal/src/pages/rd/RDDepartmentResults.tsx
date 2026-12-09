import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Building2,
  Search,
  Users,
  CheckSquare,
  Award,
} from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader';
import SummaryCard from '../../components/ui/SummaryCard';
import { DEPARTMENTS } from '../../data/departments';
import { resultApi } from '../../services/api';

export const RDDepartmentResults: React.FC = () => {
  const [selectedDept, setSelectedDept] = useState<string>('CSE');
  const [activeTab, setActiveTab] = useState<'cleared' | 'complete'>('cleared');
  const [clearedData, setClearedData] = useState<any[]>([]);
  const [completeData, setCompleteData] = useState<any[]>([]);
  const [deptSummary, setDeptSummary] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const validDepts = DEPARTMENTS.filter((d) => !d.isPlaceholder);

  const fetchDeptResults = async (deptCode: string) => {
    setLoading(true);
    try {
      const [clearedRes, completeRes] = await Promise.all([
        resultApi.getDepartmentClearedResults(deptCode),
        resultApi.getDepartmentCompleteResults(deptCode),
      ]);

      if (clearedRes.success && Array.isArray(clearedRes.results)) {
        setClearedData(clearedRes.results);
      } else {
        setClearedData([]);
      }

      if (completeRes.success && Array.isArray(completeRes.results)) {
        setCompleteData(completeRes.results);
        setDeptSummary({
          totalCandidates: completeRes.totalCandidates || 0,
          clearedCount: completeRes.clearedCount || 0,
          notClearedCount: completeRes.notClearedCount || 0,
          absentCount: completeRes.absentCount || 0,
        });
      } else {
        setCompleteData([]);
        setDeptSummary(null);
      }
    } catch (err) {
      console.warn('Failed to load department results:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDeptResults(selectedDept);
  }, [selectedDept]);

  const currentList = activeTab === 'cleared' ? clearedData : completeData;
  const sortedList = [...currentList].sort((a, b) => {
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
  const filteredList = sortedList.filter((item) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    const matchId = (item.candidateAppId || '').toLowerCase().includes(q);
    const matchName = (item.candidateName || '').toLowerCase().includes(q);
    return matchId || matchName;
  });

  return (
    <div className="p-6 lg:p-8 max-w-screen-xl space-y-6">
      <PageHeader
        title="Department-Wise Examination Results"
        subtitle="Independent department analysis featuring distinct Cleared (Score > 60) and Complete results datasets."
        breadcrumb="Research Director → Department Results"
        showBack={true}
        backTo="/rd/overview"
      />

      {/* DEPARTMENT SELECTOR & CONTROLS */}
      <div className="card p-5 bg-white border border-gray-200 rounded-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-navy-50 text-navy-900 flex items-center justify-center font-bold">
              <Building2 size={20} />
            </div>
            <div>
              <label className="text-xs font-bold text-gray-500 uppercase tracking-wide">
                Select Academic Department
              </label>
              <select
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                className="form-input text-xs font-bold text-navy-950 mt-1"
              >
                {validDepts.map((d) => (
                  <option key={d.shortName} value={d.shortName}>
                    {d.name} ({d.shortName})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* TAB SWITCH */}
          <div className="flex items-center gap-2 p-1 bg-gray-100 rounded-lg border border-gray-200">
            <button
              onClick={() => setActiveTab('cleared')}
              className={`px-4 py-2 rounded-md text-xs font-bold transition-all flex items-center gap-2 ${
                activeTab === 'cleared'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-gray-700 hover:text-navy-900'
              }`}
            >
              <CheckCircle2 size={15} />
              Cleared Candidates (Score &gt; 60)
              <span className="ml-1 px-1.5 py-0.2 rounded-full bg-white/20 text-[10px]">
                {deptSummary?.clearedCount ?? clearedData.length}
              </span>
            </button>
            <button
              onClick={() => setActiveTab('complete')}
              className={`px-4 py-2 rounded-md text-xs font-bold transition-all flex items-center gap-2 ${
                activeTab === 'complete'
                  ? 'bg-navy-900 text-white shadow-sm'
                  : 'text-gray-700 hover:text-navy-900'
              }`}
            >
              <Users size={15} />
              Complete Results (All Candidates)
              <span className="ml-1 px-1.5 py-0.2 rounded-full bg-white/20 text-[10px]">
                {deptSummary?.totalCandidates ?? completeData.length}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* DEPARTMENT STATS */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <SummaryCard
          title="Total Examined"
          value={deptSummary?.totalCandidates || 0}
          subtitle={`Department of ${selectedDept}`}
          icon={Users}
          iconColor="text-navy-700"
          iconBg="bg-navy-50"
        />
        <SummaryCard
          title="Cleared (Score > 60)"
          value={deptSummary?.clearedCount || 0}
          subtitle="Qualifying rule satisfied"
          icon={Award}
          iconColor="text-emerald-700"
          iconBg="bg-emerald-50"
        />
        <SummaryCard
          title="Not Cleared (≤ 60)"
          value={deptSummary?.notClearedCount || 0}
          subtitle="Score cutoff ≤ 60 / 150"
          icon={AlertTriangle}
          iconColor="text-rose-700"
          iconBg="bg-rose-50"
        />
        <SummaryCard
          title="Absent / Unattended"
          value={deptSummary?.absentCount || 0}
          subtitle="Assigned score 0.00 / 30"
          icon={CheckSquare}
          iconColor="text-slate-600"
          iconBg="bg-slate-50"
        />
      </div>

      {/* DATASET TABLE */}
      <div className="card overflow-hidden border border-gray-200">
        <div className="px-5 py-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">
              {activeTab === 'cleared'
                ? `Cleared Candidates — Department of ${selectedDept}`
                : `Complete Examination Candidate Roster — Department of ${selectedDept}`}
            </h3>
            {activeTab !== 'cleared' && (
              <p className="text-xs text-gray-500 mt-0.5">
                Complete departmental candidate list showing all examinees and their qualification outcome.
              </p>
            )}
          </div>

          <div className="relative w-64">
            <input
              type="text"
              placeholder="Search candidate ID or name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-input pl-8 text-xs"
            />
            <Search size={14} className="absolute left-2.5 top-2.5 text-gray-400" />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="table-header">
                <th className="px-3 py-3 text-left w-12">S.No</th>
                <th className="px-3 py-3 text-left">Candidate Number</th>
                <th className="px-3 py-3 text-left">Candidate Name</th>
                <th className="px-3 py-3 text-center">Department</th>
                <th className="px-3 py-3 text-center">Converted Score (out of 30)</th>
                <th className="px-3 py-3 text-center">Result Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-500 text-xs">
                    Loading department records from database...
                  </td>
                </tr>
              ) : filteredList.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-500 text-xs">
                    {activeTab === 'cleared'
                      ? 'No candidates scored > 60 in this department.'
                      : 'No candidate examination records found for this department.'}
                  </td>
                </tr>
              ) : (
                filteredList.map((cand, idx) => {
                  const isCleared = cand.isCleared === true;
                  const isAbsent = cand.resultStatus === 'ABSENT' || cand.status === 'ABSENT';
                  const convScoreStr = isAbsent
                    ? '0.00'
                    : (typeof cand.convertedScore30 === 'number'
                      ? cand.convertedScore30.toFixed(2)
                      : Number(((cand.totalScore / 150) * 30).toFixed(2)).toFixed(2));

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
                      <td className="px-3 py-3 text-xs font-mono text-center text-gray-700">
                        {cand.departmentShortName || selectedDept}
                      </td>
                      <td className="px-3 py-3 text-center font-mono font-bold text-xs">
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                          {convScoreStr} / 30
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span className={`px-2.5 py-0.5 rounded text-[11px] font-bold ${
                          isCleared
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : isAbsent
                            ? 'bg-slate-100 text-slate-700 border border-slate-300'
                            : 'bg-rose-100 text-rose-800 border border-rose-300'
                        }`}>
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
      </div>
    </div>
  );
};
export default RDDepartmentResults;
