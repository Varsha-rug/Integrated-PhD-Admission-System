import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Navigate } from 'react-router-dom';
import PageHeader from '../components/ui/PageHeader';
import DepartmentCandidateEligibility from '../components/candidates/DepartmentCandidateEligibility';
import SummaryCard from '../components/ui/SummaryCard';
import Button from '../components/ui/Button';
import { useAuth } from '../context/AuthContext';
import { admissionApi, hallTicketApi } from '../services/api';
import { DEPARTMENTS } from '../data/departments';
import {
  Users,
  Search,
  RefreshCw,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

const isTestCandidate = (c: any): boolean => {
  const id = String(c.app_id || c.candidateAppId || c.appId || '').toUpperCase().trim();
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

export const EligibleCandidates: React.FC = () => {
  const { userRole } = useAuth();

  // Role guard: Associate Deans review results in result publishing
  if (userRole === 'associate_dean') {
    return <Navigate to="/admin/dashboard" replace />;
  }

  // If role is Department Examination In-Charge or HOD, show dedicated department-filtered view
  if (userRole === 'dept_exam_incharge' || userRole === 'hod') {
    return <DeptInchargeCandidateView />;
  }

  // Entrance In-Charge / Admin View (with proper outer spacing)
  return (
    <div className="p-6 lg:p-8 max-w-screen-xl mx-auto space-y-6">
      <PageHeader
        title="Eligible Candidates"
        subtitle="Department-wise registered candidates and hall ticket issuance management."
        breadcrumb="Entrance In-Charge → Candidate Directory"
      />
      <DepartmentCandidateEligibility
        title="Department-Wise Candidate Registry"
        subtitle="Master candidate directory, hall ticket generation, and email notification status."
      />
    </div>
  );
};

// ── Department In-Charge Candidate View ────────────────────────────────────────
const DeptInchargeCandidateView: React.FC = () => {
  const { adminUser } = useAuth();
  const deptCode = (
    adminUser?.departmentCode ||
    (adminUser?.assignedDepartments && adminUser.assignedDepartments[0]) ||
    (adminUser?.username && adminUser.username.startsWith('hod_') ? adminUser.username.replace('hod_', '') : '') ||
    'IT'
  ).toUpperCase();
  const deptObj = DEPARTMENTS.find((d) => d.shortName.toUpperCase() === deptCode);
  const deptName = adminUser?.departmentName || deptObj?.name || `${deptCode} Department`;

  const [candidates, setCandidates] = useState<any[]>([]);
  const [ticketMap, setTicketMap] = useState<Map<string, any>>(new Map());
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [isLoading, setIsLoading] = useState(true);

  const loadCandidates = useCallback(async () => {
    try {
      const [candRes, ticketRes] = await Promise.allSettled([
        admissionApi.getEligibleCandidates(deptCode),
        hallTicketApi.getAllTickets(),
      ]);

      let list: any[] = [];
      if (candRes.status === 'fulfilled' && candRes.value?.success && Array.isArray(candRes.value.data)) {
        list = candRes.value.data.filter((c: any) => {
          if (isTestCandidate(c)) return false;
          const rawCode = (c.dept_code || c.deptCode || c.department_code || c.departmentCode || '').toUpperCase().trim();
          if (rawCode === deptCode) return true;
          const rawName = (c.dept || c.department || c.departmentName || '').toUpperCase().trim();
          if (rawName === deptCode) return true;
          if (deptObj && (rawName === deptObj.name.toUpperCase() || rawName.includes(deptObj.name.toUpperCase()))) return true;
          if (c.dept_id && String(c.dept_id).toUpperCase().includes(deptCode)) return true;
          return false;
        });
      }

      // Strictly deduplicate candidates by normalized app_id
      const seenDeptAppIds = new Set<string>();
      const dedupedList: any[] = [];
      for (const c of list) {
        const id = String(c.app_id || c.candidateAppId || c.appId || '').toUpperCase().trim();
        if (!id || seenDeptAppIds.has(id)) continue;
        seenDeptAppIds.add(id);
        dedupedList.push(c);
      }

      const tMap = new Map<string, any>();
      if (ticketRes.status === 'fulfilled' && ticketRes.value?.success && Array.isArray(ticketRes.value.data)) {
        for (const t of ticketRes.value.data) {
          const key = String(t.appId || t.candidateAppId || '').toUpperCase().trim();
          if (key && !isTestCandidate(t) && !tMap.has(key)) {
            tMap.set(key, t);
          }
        }
      }

      setCandidates(dedupedList);
      setTicketMap(tMap);
    } catch (err) {
      console.error('Failed to load department candidates:', err);
    } finally {
      setIsLoading(false);
    }
  }, [deptCode, deptObj]);

  useEffect(() => {
    loadCandidates();
  }, [loadCandidates]);

  // Filtered by search query (token-based multi-field matching)
  const filteredCandidates = useMemo(() => {
    if (!searchQuery.trim()) return candidates;
    const tokens = searchQuery.toLowerCase().trim().split(/\s+/).filter(Boolean);
    return candidates.filter((c) => {
      const id = String(c.app_id || c.candidateAppId || c.appId || '').toLowerCase();
      const name = String(c.name || c.candidateName || '').toLowerCase();
      const roll = String(c.dept_id || c.rollNo || '').toLowerCase();
      const email = String(c.mail_id || c.email || '').toLowerCase();
      const phone = String(c.phone_no || c.phone || '').toLowerCase();

      return tokens.every((token) =>
        id.includes(token) ||
        name.includes(token) ||
        roll.includes(token) ||
        email.includes(token) ||
        phone.includes(token)
      );
    });
  }, [candidates, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredCandidates.length / pageSize));
  const paginatedCandidates = filteredCandidates.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="p-6 lg:p-8 max-w-screen-xl mx-auto space-y-6">
      <PageHeader
        title="Eligible Candidates"
        subtitle={`Verified candidate directory and examination attendance roster for ${deptName}.`}
        breadcrumb="Department In-Charge → Eligible Candidates"
        actions={
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-navy-100 text-navy-800 border border-navy-200">
              <Building2 size={13} className="text-navy-700" />
              Dept: {deptCode}
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={loadCandidates}
              disabled={isLoading}
              className="gap-1.5"
            >
              <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
              Refresh
            </Button>
          </div>
        }
      />

      {/* Department Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <SummaryCard
          title="Assigned Department"
          value={`${deptCode}`}
          subtitle={deptName}
          icon={Building2}
          iconColor="text-navy-700"
          iconBg="bg-navy-50"
        />
        <SummaryCard
          title="Eligible Candidates"
          value={candidates.length}
          subtitle={`Verified applicants in ${deptCode}`}
          icon={Users}
          iconColor="text-emerald-700"
          iconBg="bg-emerald-50"
        />
        <SummaryCard
          title="Number of Candidates Going to Attend Exam"
          value={candidates.length}
          subtitle="Confirmed examinees attending session"
          icon={CalendarCheck}
          iconColor="text-blue-700"
          iconBg="bg-blue-50"
        />
      </div>

      {/* Candidate Roster Table Card */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-xs overflow-hidden">
        {/* Table Controls Header */}
        <div className="px-5 py-4 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-gray-50/50">
          <div className="flex items-center gap-2.5">
            <span className="text-xs font-bold text-gray-900 uppercase tracking-wide">
              {deptName} ({deptCode}) Roster
            </span>
            <span className="text-xs bg-navy-100 text-navy-900 font-bold px-2.5 py-0.5 rounded-full border border-navy-200">
              Showing {filteredCandidates.length} of {candidates.length} candidates
            </span>
          </div>

          <div className="w-full sm:w-72 relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search candidate ID, name, roll..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-gray-300 rounded-md focus:outline-hidden focus:ring-1 focus:ring-navy-600 focus:border-navy-600"
            />
          </div>
        </div>

        {/* Table Content */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-navy-900 text-white font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4 w-12 text-center">S.No</th>
                <th className="py-3 px-4">Application ID</th>
                <th className="py-3 px-4">Candidate Name</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4">Dept Roll / ID</th>
                <th className="py-3 px-4">Hall Ticket No.</th>
                <th className="py-3 px-4">Attendance Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-gray-800">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-gray-400">
                    <RefreshCw size={20} className="animate-spin mx-auto mb-2 text-navy-700" />
                    Loading candidates for {deptName}...
                  </td>
                </tr>
              ) : paginatedCandidates.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-gray-400">
                    No eligible candidates found for {deptName}.
                  </td>
                </tr>
              ) : (
                paginatedCandidates.map((cand, idx) => {
                  const sNo = (page - 1) * pageSize + idx + 1;
                  const appId = cand.app_id || cand.candidateAppId;
                  const key = String(appId).toUpperCase().trim();
                  const ticket = ticketMap.get(key);
                  const hallTicketNo =
                    ticket?.hallTicketNumber || cand.hallTicketNumber || `HT26-${deptCode}-${appId}`;
                  const phone = cand.mobile_no || cand.mobile || cand.phone;

                  return (
                    <tr key={cand._id || appId || idx} className="hover:bg-gray-50/80 transition-colors">
                      <td className="py-3 px-4 text-center font-mono text-gray-500 font-semibold">{sNo}</td>
                      <td className="py-3 px-4 font-mono font-bold text-navy-950">{appId}</td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-gray-900">{cand.name}</div>
                        {phone && <div className="text-[11px] text-gray-500 font-mono mt-0.5">{phone}</div>}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-medium text-gray-800">{deptName}</span>{' '}
                        <span className="text-[10px] bg-gray-100 text-gray-700 font-mono px-1.5 py-0.5 rounded border border-gray-200">
                          {deptCode}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-gray-700">{cand.dept_id || '—'}</td>
                      <td className="py-3 px-4 font-mono font-semibold text-navy-900">
                        <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 text-[11px]">
                          {hallTicketNo}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          <CheckCircle2 size={12} className="text-emerald-700" />
                          ATTENDING EXAM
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
        {totalPages > 1 && (
          <div className="px-5 py-3 border-t border-gray-200 flex items-center justify-between bg-gray-50 text-xs">
            <span className="text-gray-500">
              Page {page} of {totalPages} ({filteredCandidates.length} total candidates)
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="gap-1 px-2.5 py-1"
              >
                <ChevronLeft size={14} />
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="gap-1 px-2.5 py-1"
              >
                Next
                <ChevronRight size={14} />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default EligibleCandidates;
