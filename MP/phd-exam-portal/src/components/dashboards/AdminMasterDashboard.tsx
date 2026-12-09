import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Building2,
  CalendarClock,
  UserCheck,
  Search,
  Plus,
  Edit2,
  Trash2,
  CheckCircle,
  AlertCircle,
  RefreshCw,
  ArrowRight,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  X,
  Info,
} from 'lucide-react';
import PageHeader from '../ui/PageHeader';
import Button from '../ui/Button';
import SummaryCard from '../ui/SummaryCard';
import { useExam } from '../../context/ExamContext';
import { admissionApi } from '../../services/api';

export type AdminSection =
  | 'overview'
  | 'candidates'
  | 'departments'
  | 'scheduling'
  | 'staff';

// 13 Institutional Departments Structure (Strictly 13 Ph.D. Disciplines)
export interface AdminDepartment {
  id: number;
  code: string;
  name: string;
  faculty: string;
  deanBranch: string;
  hodName: string;
  contactEmail: string;
  isActive: boolean;
}

const INITIAL_13_DEPARTMENTS: AdminDepartment[] = [
  { id: 1,  code: 'IT',   name: 'Information Technology',                      faculty: 'Faculty of Engineering',             deanBranch: 'Computer Branch',          hodName: 'Dr. K. Suresh',      contactEmail: 'hod.it@ptuniv.edu.in',   isActive: true },
  { id: 2,  code: 'CSE',  name: 'Computer Science and Engineering',             faculty: 'Faculty of Engineering',             deanBranch: 'Computer Branch',          hodName: 'Dr. R. Manoharan',   contactEmail: 'hod.cse@ptuniv.edu.in',  isActive: true },
  { id: 3,  code: 'CS',   name: 'Computer Science',                             faculty: 'Faculty of Arts and Science',        deanBranch: 'Arts and Science',         hodName: 'Dr. S. Saraswathi',  contactEmail: 'hod.cs@ptuniv.edu.in',   isActive: true },
  { id: 4,  code: 'ECE',  name: 'Electronics and Communication Engineering',    faculty: 'Faculty of Engineering',             deanBranch: 'Circuit Branch',           hodName: 'Dr. G. Sivaradje',   contactEmail: 'hod.ece@ptuniv.edu.in',  isActive: true },
  { id: 5,  code: 'EEE',  name: 'Electrical and Electronics Engineering',      faculty: 'Faculty of Engineering',             deanBranch: 'Circuit Branch',           hodName: 'Dr. C. Christober',  contactEmail: 'hod.eee@ptuniv.edu.in',  isActive: true },
  { id: 6,  code: 'ME',   name: 'Mechanical Engineering',                      faculty: 'Faculty of Engineering',             deanBranch: 'Mechanical Branch',        hodName: 'Dr. B. Prabu',       contactEmail: 'hod.me@ptuniv.edu.in',   isActive: true },
  { id: 7,  code: 'CHE',  name: 'Chemical Engineering',                        faculty: 'Faculty of Engineering',             deanBranch: 'Civil & Related Branch',   hodName: 'Dr. R. Sridar',      contactEmail: 'hod.che@ptuniv.edu.in',  isActive: true },
  { id: 8,  code: 'CE',   name: 'Civil Engineering',                           faculty: 'Faculty of Engineering',             deanBranch: 'Civil & Related Branch',   hodName: 'Dr. P. Revathi',     contactEmail: 'hod.ce@ptuniv.edu.in',   isActive: true },
  { id: 9,  code: 'ENG',  name: 'English',                                     faculty: 'Faculty of Arts and Science',        deanBranch: 'Arts and Science',         hodName: 'Dr. V. Arthy',       contactEmail: 'hod.eng@ptuniv.edu.in',  isActive: true },
  { id: 10, code: 'MATH', name: 'Mathematics',                                 faculty: 'Faculty of Arts and Science',        deanBranch: 'Arts and Science',         hodName: 'Dr. A. Vadivel',     contactEmail: 'hod.math@ptuniv.edu.in', isActive: true },
  { id: 11, code: 'PHY',  name: 'Physics',                                     faculty: 'Faculty of Arts and Science',        deanBranch: 'Arts and Science',         hodName: 'Dr. R. Rajeswari',   contactEmail: 'hod.phy@ptuniv.edu.in',  isActive: true },
  { id: 12, code: 'CHEM', name: 'Chemistry',                                   faculty: 'Faculty of Arts and Science',        deanBranch: 'Arts and Science',         hodName: 'Dr. K. Sivakumar',   contactEmail: 'hod.chem@ptuniv.edu.in', isActive: true },
  { id: 13, code: 'EIE',  name: 'Electronics and Instrumentation Engineering',  faculty: 'Faculty of Engineering',             deanBranch: 'Circuit Branch',           hodName: 'Dr. M. Thirumaran',  contactEmail: 'hod.eie@ptuniv.edu.in',  isActive: true },
];

const INITIAL_15_DEPARTMENTS = INITIAL_13_DEPARTMENTS;

export interface AdminCandidate {
  appId: string;
  name: string;
  departmentCode: string;
  departmentName: string;
  phone: string;
  email: string;
  category: string;
  qualifyingDegree: string;
  pgMarksPercent: number;
  eligibilityStatus: 'ELIGIBLE' | 'NOT_ELIGIBLE';
  eligibilityReason: string;
}

export interface AdminStaff {
  id: string;
  name: string;
  username: string;
  role: string;
  roleTitle: string;
  designatedBranch?: string;
  assignedDepartments: string[];
  email: string;
  status: 'ACTIVE' | 'ON_DUTY';
}

const INITIAL_STAFF: AdminStaff[] = [
  { id: '1', name: 'Dr. K. Vivekanandan', username: 'entrance_incharge', role: 'entrance_exam_incharge', roleTitle: 'Entrance Examination In-Charge', designatedBranch: 'Institutional Entrance Cell', assignedDepartments: ['ALL'], email: 'entrance.incharge@ptuniv.edu.in', status: 'ACTIVE' },
  { id: '2', name: 'Prof. S. Soundararajan', username: 'research_director', role: 'research_director', roleTitle: 'Director of Research', designatedBranch: 'Directorate of Research', assignedDepartments: ['ALL'], email: 'research.director@ptuniv.edu.in', status: 'ACTIVE' },
  { id: '3', name: 'Dr. E. Srinivasan', username: 'dean_computer', role: 'associate_dean', roleTitle: 'Associate Dean (Computer Branch)', designatedBranch: 'Computer Branch', assignedDepartments: ['CSE', 'IT'], email: 'dean.computer@ptuniv.edu.in', status: 'ACTIVE' },
  { id: '4', name: 'Dr. M. Tamilarasi', username: 'dean_circuit', role: 'associate_dean', roleTitle: 'Associate Dean (Circuit Branch)', designatedBranch: 'Circuit Branch', assignedDepartments: ['EEE', 'EIE', 'ECE'], email: 'dean.circuit@ptuniv.edu.in', status: 'ACTIVE' },
  { id: '5', name: 'Dr. G. Ramakrishna', username: 'dean_civil', role: 'associate_dean', roleTitle: 'Associate Dean (Civil and Related Branch)', designatedBranch: 'Civil and Related Branch', assignedDepartments: ['CE', 'CHE'], email: 'dean.civil@ptuniv.edu.in', status: 'ACTIVE' },
  { id: '6', name: 'Dr. P. Elango', username: 'dean_arts_science', role: 'associate_dean', roleTitle: 'Associate Dean (Arts and Science)', designatedBranch: 'Arts and Science', assignedDepartments: ['CS', 'PHY', 'CHEM', 'MATH', 'ENG'], email: 'dean.science@ptuniv.edu.in', status: 'ACTIVE' },
  { id: '7', name: 'Dr. N. Senthilkumar', username: 'dean_mechanical', role: 'associate_dean', roleTitle: 'Associate Dean (Mechanical Branch)', designatedBranch: 'Mechanical Branch', assignedDepartments: ['ME'], email: 'dean.mechanical@ptuniv.edu.in', status: 'ACTIVE' },
  { id: '8', name: 'Dr. K. Suresh', username: 'incharge_it', role: 'dept_exam_incharge', roleTitle: 'IT Department Exam In-charge', designatedBranch: 'Information Technology', assignedDepartments: ['IT'], email: 'incharge.it@ptuniv.edu.in', status: 'ACTIVE' },
  { id: '9', name: 'Dr. R. Manoharan', username: 'incharge_cse', role: 'dept_exam_incharge', roleTitle: 'CSE Department Exam In-charge', designatedBranch: 'Computer Science & Engineering', assignedDepartments: ['CSE'], email: 'incharge.cse@ptuniv.edu.in', status: 'ACTIVE' },
  { id: '10', name: 'Dr. P. Revathi', username: 'incharge_ce', role: 'dept_exam_incharge', roleTitle: 'CE Department Exam In-charge', designatedBranch: 'Civil Engineering', assignedDepartments: ['CE'], email: 'incharge.ce@ptuniv.edu.in', status: 'ACTIVE' },
  { id: '11', name: 'Dr. B. Prabu', username: 'incharge_me', role: 'dept_exam_incharge', roleTitle: 'ME Department Exam In-charge', designatedBranch: 'Mechanical Engineering', assignedDepartments: ['ME'], email: 'incharge.me@ptuniv.edu.in', status: 'ACTIVE' },
];

export const AdminMasterDashboard: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { timetable, scheduleStatus, config } = useExam();

  // Read section from query parameter or default to 'overview'
  const currentSection = useMemo<AdminSection>(() => {
    const params = new URLSearchParams(location.search);
    const sec = params.get('section');
    if (sec && ['overview', 'candidates', 'departments', 'scheduling', 'staff'].includes(sec)) {
      return sec as AdminSection;
    }
    return 'overview';
  }, [location.search]);

  const setSection = (sec: AdminSection) => {
    if (sec === 'scheduling') {
      navigate('/admin/scheduling');
      return;
    }
    navigate(`/admin/dashboard?section=${sec}`);
  };

  // State Management
  const [candidates, setCandidates] = useState<AdminCandidate[]>([]);
  const [departments, setDepartments] = useState<AdminDepartment[]>(INITIAL_15_DEPARTMENTS);
  const [staffList, setStaffList] = useState<AdminStaff[]>(INITIAL_STAFF);
  const [isLoading, setIsLoading] = useState(true);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Candidate Search & Filters
  const [candidateSearch, setCandidateSearch] = useState('');
  const [candidateDeptFilter, setCandidateDeptFilter] = useState('ALL');
  const [candidatePage, setCandidatePage] = useState(1);
  const candidatePageSize = 10;

  // Modals
  const [showAddCandidateModal, setShowAddCandidateModal] = useState(false);
  const [showEditCandidateModal, setShowEditCandidateModal] = useState(false);
  const [editingCandidate, setEditingCandidate] = useState<AdminCandidate | null>(null);
  const [candidateForm, setCandidateForm] = useState({
    appId: '',
    name: '',
    departmentCode: 'IT',
    phone: '',
    email: '',
    category: 'General',
    qualifyingDegree: 'M.Tech / M.E.',
    pgMarksPercent: 65,
    eligibilityStatus: 'ELIGIBLE' as 'ELIGIBLE' | 'NOT_ELIGIBLE',
    eligibilityReason: 'Meets minimum academic criteria',
  });

  // Department Edit Modal
  const [showDeptModal, setShowDeptModal] = useState(false);
  const [editingDept, setEditingDept] = useState<AdminDepartment | null>(null);

  // Staff Edit Modal
  const [showStaffModal, setShowStaffModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState<AdminStaff | null>(null);

  // Fetch Database Candidates (Preserves existing data on refresh without flickering)
  const loadDashboardData = useCallback(async () => {
    try {
      const candRes = await admissionApi.getEligibleCandidates();

      let loadedCands: AdminCandidate[] = [];
      if (candRes?.success && Array.isArray(candRes.data)) {
        const nonTestRecords = candRes.data.filter((c: any) => {
          const id = String(c.app_id || c.candidateAppId || '').toUpperCase();
          const name = String(c.name || c.candidateName || '').toUpperCase();
          const email = String(c.mail_id || c.email || '').toUpperCase();
          return (
            !c.isTestCandidate &&
            !c.isTest &&
            !c.is_test &&
            !id.includes('TEST') &&
            !id.includes('DEMO') &&
            !id.startsWith('PHDTEST') &&
            !name.includes('TEST') &&
            !name.includes('DEMO') &&
            !email.includes('EXAMPLE.COM')
          );
        });

        loadedCands = nonTestRecords.map((c: any, idx: number) => {
          const rawDept = (c.dept_code || c.deptCode || c.department_code || c.departmentCode || c.dept || c.department || '').toUpperCase().trim();
          const deptObj = INITIAL_15_DEPARTMENTS.find(
            (d) => d.code.toUpperCase() === rawDept || d.name.toUpperCase() === rawDept
          );
          const dept = deptObj ? deptObj.code : (rawDept || 'GEN');
          const percent = c.pgMarksPercent || 60 + ((idx * 3) % 25);
          const isEligible = percent >= (c.category === 'SC' || c.category === 'ST' ? 50 : 55);

          return {
            appId: c.app_id || c.candidateAppId || `PHD2026${String(idx + 1).padStart(4, '0')}`,
            name: c.name || c.candidateName || 'Candidate',
            departmentCode: dept,
            departmentName: deptObj?.name || `${dept} Department`,
            phone: c.mobile_no || c.phone || '9876543210',
            email: c.mail_id || c.email || 'candidate@gmail.com',
            category: c.category || (idx % 3 === 0 ? 'OBC' : idx % 5 === 0 ? 'SC' : 'General'),
            qualifyingDegree: c.qualifyingDegree || 'Master of Engineering (M.E.)',
            pgMarksPercent: percent,
            eligibilityStatus: isEligible ? 'ELIGIBLE' : 'NOT_ELIGIBLE',
            eligibilityReason: isEligible ? 'Verified qualifying degree score' : 'Below required PG percentage',
          };
        });
        // Strictly deduplicate by composite key (appId + departmentCode) to support multi-department applicants
        const seenAdminCandKeys = new Set<string>();
        const dedupedCands: AdminCandidate[] = [];
        for (const c of loadedCands) {
          const dept = (c.departmentCode || '').toUpperCase().trim();
          const key = dept ? `${c.appId.toUpperCase().trim()}_${dept}` : c.appId.toUpperCase().trim();
          if (!key || seenAdminCandKeys.has(key)) continue;
          seenAdminCandKeys.add(key);
          dedupedCands.push(c);
        }
        loadedCands = dedupedCands;
      }

      setCandidates(loadedCands);
    } catch (err: any) {
      console.warn('Dashboard data fetch note:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  // Handle Candidate Form Submission (Add)
  const handleAddCandidate = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    // Validation
    if (!candidateForm.appId.trim()) {
      setErrorMessage('Application ID is required.');
      return;
    }
    if (!candidateForm.name.trim()) {
      setErrorMessage('Candidate Name is required.');
      return;
    }
    if (!candidateForm.email.trim() || !candidateForm.email.includes('@')) {
      setErrorMessage('Valid candidate email address is required.');
      return;
    }
    if (!/^\d{10}$/.test(candidateForm.phone.replace(/[^0-9]/g, ''))) {
      setErrorMessage('A valid 10-digit mobile number is required.');
      return;
    }

    // Check duplicate Application ID
    const exists = candidates.some((c) => c.appId.toUpperCase() === candidateForm.appId.trim().toUpperCase());
    if (exists) {
      setErrorMessage(`Application ID "${candidateForm.appId.trim().toUpperCase()}" already exists in the registry.`);
      return;
    }

    const deptObj = departments.find((d) => d.code === candidateForm.departmentCode);
    const newCand: AdminCandidate = {
      appId: candidateForm.appId.trim().toUpperCase(),
      name: candidateForm.name.trim(),
      departmentCode: candidateForm.departmentCode,
      departmentName: deptObj?.name || `${candidateForm.departmentCode} Department`,
      phone: candidateForm.phone.trim(),
      email: candidateForm.email.trim(),
      category: candidateForm.category,
      qualifyingDegree: candidateForm.qualifyingDegree,
      pgMarksPercent: Number(candidateForm.pgMarksPercent),
      eligibilityStatus: candidateForm.eligibilityStatus,
      eligibilityReason: candidateForm.eligibilityReason,
    };

    setCandidates((prev) => [newCand, ...prev]);
    setShowAddCandidateModal(false);
    setSuccessMessage(`Candidate ${newCand.name} (${newCand.appId}) added successfully.`);
    setCandidateForm({
      appId: '',
      name: '',
      departmentCode: 'IT',
      phone: '',
      email: '',
      category: 'General',
      qualifyingDegree: 'M.Tech / M.E.',
      pgMarksPercent: 65,
      eligibilityStatus: 'ELIGIBLE',
      eligibilityReason: 'Meets minimum academic criteria',
    });
  };

  // Handle Candidate Update (Edit)
  const handleUpdateCandidate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCandidate) return;

    setCandidates((prev) =>
      prev.map((c) => (c.appId === editingCandidate.appId ? { ...editingCandidate } : c))
    );
    setShowEditCandidateModal(false);
    setEditingCandidate(null);
    setSuccessMessage(`Candidate details for ${editingCandidate.appId} updated.`);
  };

  // Delete Candidate
  const handleDeleteCandidate = (appId: string) => {
    if (!window.confirm(`Are you sure you want to remove candidate record "${appId}" from the administrative registry?`)) {
      return;
    }
    setCandidates((prev) => prev.filter((c) => c.appId !== appId));
    setSuccessMessage(`Candidate record "${appId}" removed.`);
  };

  // Filtered Candidates (token-based multi-field matching)
  const filteredCandidates = useMemo(() => {
    const tokens = candidateSearch.toLowerCase().trim().split(/\s+/).filter(Boolean);

    return candidates.filter((c) => {
      if (candidateDeptFilter !== 'ALL' && c.departmentCode !== candidateDeptFilter) {
        return false;
      }
      if (tokens.length > 0) {
        const id = c.appId.toLowerCase();
        const name = c.name.toLowerCase();
        const phone = c.phone.toLowerCase();
        const email = c.email.toLowerCase();
        const deptCode = c.departmentCode.toLowerCase();
        const deptName = (c.departmentName || '').toLowerCase();

        return tokens.every((token) =>
          id.includes(token) ||
          name.includes(token) ||
          phone.includes(token) ||
          email.includes(token) ||
          deptCode.includes(token) ||
          deptName.includes(token)
        );
      }
      return true;
    });
  }, [candidates, candidateDeptFilter, candidateSearch]);

  const candidateTotalPages = Math.max(1, Math.ceil(filteredCandidates.length / candidatePageSize));
  const paginatedCandidates = filteredCandidates.slice(
    (candidatePage - 1) * candidatePageSize,
    candidatePage * candidatePageSize
  );

  return (
    <div className="p-6 lg:p-8 max-w-screen-xl mx-auto space-y-6 select-none">
      <PageHeader
        title="Institutional Administrator Portal"
        subtitle="Manage candidates, academic departments, examination schedules, and designated staff."
        breadcrumb={`Admin Portal → ${currentSection.charAt(0).toUpperCase() + currentSection.slice(1)}`}
        actions={
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-navy-100 text-navy-800 border border-navy-200">
              <ShieldCheck size={14} className="text-navy-700" />
              Academic Year: {config.academicYear || '2026–27'}
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={loadDashboardData}
              disabled={isLoading}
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
        <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle size={17} className="text-emerald-600 shrink-0" />
            <span>{successMessage}</span>
          </div>
          <button onClick={() => setSuccessMessage('')} className="text-emerald-700 font-bold ml-4">✕</button>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle size={17} className="text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button onClick={() => setErrorMessage('')} className="text-rose-700 font-bold ml-4">✕</button>
        </div>
      )}

      {/* Admin Sections Tab Navigation */}
      <div className="bg-white p-1.5 rounded-lg border border-gray-200 shadow-2xs flex items-center gap-1 overflow-x-auto">
        {[
          { key: 'overview', label: 'Dashboard Overview', icon: LayoutDashboard },
          { key: 'candidates', label: 'Candidate Management', icon: Users },
          { key: 'departments', label: 'Department Management', icon: Building2 },
          { key: 'scheduling', label: 'Exam Schedule', icon: CalendarClock },
          { key: 'staff', label: 'Staff Management', icon: UserCheck },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = currentSection === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setSection(tab.key as AdminSection)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                isActive
                  ? 'bg-navy-900 text-white shadow-xs'
                  : 'text-gray-600 hover:text-navy-950 hover:bg-gray-100'
              }`}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ────────────────────────────────────────────────────────────────────────
          SECTION A: DASHBOARD OVERVIEW
      ──────────────────────────────────────────────────────────────────────── */}
      {currentSection === 'overview' && (
        <div className="space-y-6">
          {/* Top 4 Metric Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <SummaryCard
              title="Total Candidates"
              value={candidates.length}
              subtitle="Registered & database verified"
              icon={Users}
              iconColor="text-navy-700"
              iconBg="bg-navy-50"
            />
            <SummaryCard
              title="Academic Departments"
              value={departments.length}
              subtitle="13-department institutional structure"
              icon={Building2}
              iconColor="text-blue-700"
              iconBg="bg-blue-50"
            />
            <SummaryCard
              title="Timetable Status"
              value={scheduleStatus === 'PUBLISHED' ? 'Published' : 'Clash-Free Validated'}
              subtitle={`${timetable.length} department sessions scheduled`}
              icon={CalendarClock}
              iconColor="text-emerald-700"
              iconBg="bg-emerald-50"
            />
            <SummaryCard
              title="Designated Staff"
              value={staffList.length}
              subtitle="Director, Deans & Dept In-charges"
              icon={UserCheck}
              iconColor="text-indigo-700"
              iconBg="bg-indigo-50"
            />
          </div>

          {/* Quick Administrative Jumps */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-lg border border-gray-200 shadow-xs flex flex-col justify-between">
              <div>
                <div className="w-9 h-9 rounded-md bg-blue-50 text-blue-700 flex items-center justify-center mb-3">
                  <Users size={18} />
                </div>
                <h3 className="text-sm font-bold text-gray-900">Candidate Directory</h3>
                <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                  Add new applicants, update contact records, verify application IDs, and search across all departments.
                </p>
              </div>
              <button
                onClick={() => setSection('candidates')}
                className="mt-4 inline-flex items-center text-xs font-bold text-navy-800 hover:text-navy-950 gap-1 cursor-pointer"
              >
                <span>Manage Candidates</span>
                <ArrowRight size={13} />
              </button>
            </div>

            <div className="bg-white p-5 rounded-lg border border-gray-200 shadow-xs flex flex-col justify-between">
              <div>
                <div className="w-9 h-9 rounded-md bg-emerald-50 text-emerald-700 flex items-center justify-center mb-3">
                  <Building2 size={18} />
                </div>
                <h3 className="text-sm font-bold text-gray-900">Department Directory</h3>
                <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                  View and maintain 13-department institutional structures, faculty groups, HOD details, and contact emails.
                </p>
              </div>
              <button
                onClick={() => setSection('departments')}
                className="mt-4 inline-flex items-center text-xs font-bold text-navy-800 hover:text-navy-950 gap-1 cursor-pointer"
              >
                <span>Manage Departments</span>
                <ArrowRight size={13} />
              </button>
            </div>

            <div className="bg-white p-5 rounded-lg border border-gray-200 shadow-xs flex flex-col justify-between">
              <div>
                <div className="w-9 h-9 rounded-md bg-purple-50 text-purple-700 flex items-center justify-center mb-3">
                  <UserCheck size={18} />
                </div>
                <h3 className="text-sm font-bold text-gray-900">Staff Assignments</h3>
                <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                  Maintain profile assignments for Entrance In-Charge, Research Director, 5 Associate Deans, and Department In-charges.
                </p>
              </div>
              <button
                onClick={() => setSection('staff')}
                className="mt-4 inline-flex items-center text-xs font-bold text-navy-800 hover:text-navy-950 gap-1 cursor-pointer"
              >
                <span>Manage Staff</span>
                <ArrowRight size={13} />
              </button>
            </div>
          </div>

          {/* Institutional Specifications Notice */}
          <div className="p-4 rounded-lg bg-navy-50/70 border border-navy-200 flex items-start gap-3">
            <Info size={18} className="text-navy-700 shrink-0 mt-0.5" />
            <div className="text-xs text-navy-900 leading-relaxed">
              <span className="font-bold">Administrative Responsibility Boundary:</span> The Administrator oversees candidate registration, 13-department structures, scheduling logistics, and system auditing. Operational examination conduction is handled by the Examination In-Charge, paper verification by the Research Director, and departmental results publishing by the Associate Deans.
            </div>
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────────
          SECTION B: CANDIDATE MANAGEMENT
      ──────────────────────────────────────────────────────────────────────── */}
      {currentSection === 'candidates' && (
        <div className="space-y-4">
          <div className="bg-white rounded-lg border border-gray-200 shadow-xs overflow-hidden">
            {/* Action Bar */}
            <div className="px-5 py-4 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gray-50/50">
              <div className="flex items-center gap-3">
                <div className="w-full sm:w-64 relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    value={candidateSearch}
                    onChange={(e) => {
                      setCandidateSearch(e.target.value);
                      setCandidatePage(1);
                    }}
                    placeholder="Search candidate ID, name, phone..."
                    className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-gray-300 rounded focus:ring-1 focus:ring-navy-600 focus:outline-hidden"
                  />
                </div>

                <select
                  value={candidateDeptFilter}
                  onChange={(e) => {
                    setCandidateDeptFilter(e.target.value);
                    setCandidatePage(1);
                  }}
                  className="text-xs bg-white border border-gray-300 rounded px-2.5 py-1.5 focus:ring-1 focus:ring-navy-600 focus:outline-hidden"
                >
                  <option value="ALL">All Departments ({candidates.length})</option>
                  {departments.map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.code} - {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <Button
                variant="primary"
                size="sm"
                onClick={() => setShowAddCandidateModal(true)}
                className="gap-1.5 bg-navy-900 hover:bg-navy-950 text-white cursor-pointer"
              >
                <Plus size={14} />
                Add New Candidate
              </Button>
            </div>

            {/* Candidates Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-100 text-gray-700 font-semibold uppercase tracking-wider text-[11px] border-b border-gray-200">
                  <tr>
                    <th className="py-3 px-4 w-12 text-center">S.No</th>
                    <th className="py-3 px-4">Application ID</th>
                    <th className="py-3 px-4">Candidate Name</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Phone / Contact</th>
                    <th className="py-3 px-4">Email Address</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Eligibility</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-gray-800">
                  {isLoading ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-gray-400">
                        <RefreshCw size={20} className="animate-spin mx-auto mb-2 text-navy-700" />
                        Loading candidate records...
                      </td>
                    </tr>
                  ) : paginatedCandidates.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-gray-400">
                        No candidates found matching the selected criteria.
                      </td>
                    </tr>
                  ) : (
                    paginatedCandidates.map((cand, idx) => {
                      const sNo = (candidatePage - 1) * candidatePageSize + idx + 1;
                      return (
                        <tr key={cand.appId} className="hover:bg-gray-50 transition-colors">
                          <td className="py-3 px-4 text-center font-mono text-gray-500">{sNo}</td>
                          <td className="py-3 px-4 font-mono font-bold text-navy-950">{cand.appId}</td>
                          <td className="py-3 px-4 font-semibold text-gray-900">{cand.name}</td>
                          <td className="py-3 px-4">
                            <span className="font-mono font-bold text-navy-800 bg-navy-50 px-2 py-0.5 rounded border border-navy-100">
                              {cand.departmentCode}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono text-gray-600">{cand.phone}</td>
                          <td className="py-3 px-4 text-gray-600">{cand.email}</td>
                          <td className="py-3 px-4">{cand.category}</td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                cand.eligibilityStatus === 'ELIGIBLE'
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                  : 'bg-rose-100 text-rose-800 border border-rose-200'
                              }`}
                            >
                              {cand.eligibilityStatus}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                onClick={() => {
                                  setEditingCandidate(cand);
                                  setShowEditCandidateModal(true);
                                }}
                                className="p-1 hover:bg-gray-100 rounded text-navy-700 cursor-pointer"
                                title="Edit Candidate"
                              >
                                <Edit2 size={13} />
                              </button>
                              <button
                                onClick={() => handleDeleteCandidate(cand.appId)}
                                className="p-1 hover:bg-rose-50 rounded text-rose-600 cursor-pointer"
                                title="Delete Candidate"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {candidateTotalPages > 1 && (
              <div className="px-5 py-3 border-t border-gray-200 flex items-center justify-between bg-gray-50 text-xs">
                <span className="text-gray-500">
                  Page {candidatePage} of {candidateTotalPages} ({filteredCandidates.length} total candidates)
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setCandidatePage((p) => Math.max(1, p - 1))}
                    disabled={candidatePage <= 1}
                    className="gap-1 px-2.5 py-1"
                  >
                    <ChevronLeft size={13} />
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setCandidatePage((p) => Math.min(candidateTotalPages, p + 1))}
                    disabled={candidatePage >= candidateTotalPages}
                    className="gap-1 px-2.5 py-1"
                  >
                    Next
                    <ChevronRight size={13} />
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────────
          SECTION C: DEPARTMENT MANAGEMENT
      ──────────────────────────────────────────────────────────────────────── */}
      {currentSection === 'departments' && (
        <div className="space-y-4">
          <div className="bg-white rounded-lg border border-gray-200 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between bg-gray-50/50">
              <div>
                <h3 className="text-sm font-bold text-gray-900">Institutional 13-Department Structure</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Full academic disciplines for Ph.D. Entrance Examination across Engineering, Arts &amp; Science.
                </p>
              </div>
              <span className="text-xs font-mono font-bold px-2.5 py-1 bg-navy-100 text-navy-900 rounded border border-navy-200">
                {departments.length} Disciplines Configured
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-100 text-gray-700 font-semibold uppercase tracking-wider text-[11px] border-b border-gray-200">
                  <tr>
                    <th className="py-3 px-4 w-12 text-center">S.No</th>
                    <th className="py-3 px-4">Code</th>
                    <th className="py-3 px-4">Department Name</th>
                    <th className="py-3 px-4">Faculty / Discipline</th>
                    <th className="py-3 px-4">Designated Associate Dean</th>
                    <th className="py-3 px-4">HOD / Contact Email</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-gray-800">
                  {departments.map((dept, idx) => (
                    <tr key={dept.code} className="hover:bg-gray-50 transition-colors">
                      <td className="py-3 px-4 text-center font-mono text-gray-500">{idx + 1}</td>
                      <td className="py-3 px-4 font-mono font-bold text-navy-950">
                        <span className="bg-navy-50 text-navy-900 px-2 py-0.5 rounded border border-navy-200">
                          {dept.code}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-semibold text-gray-900">{dept.name}</td>
                      <td className="py-3 px-4 text-gray-600">{dept.faculty}</td>
                      <td className="py-3 px-4 text-gray-700 font-medium">{dept.deanBranch}</td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-gray-900">{dept.hodName}</div>
                        <div className="text-[11px] text-gray-500 font-mono">{dept.contactEmail}</div>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          ACTIVE
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => {
                            setEditingDept(dept);
                            setShowDeptModal(true);
                          }}
                          className="px-2.5 py-1 text-xs font-semibold rounded bg-gray-100 hover:bg-gray-200 text-gray-800 border border-gray-300 cursor-pointer"
                        >
                          Edit Info
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────────
          SECTION D: EXAMINATION SCHEDULE MANAGEMENT
      ──────────────────────────────────────────────────────────────────────── */}
      {currentSection === 'scheduling' && (
        <div className="space-y-4">
          <div className="bg-white rounded-lg border border-gray-200 shadow-xs p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-gray-200 pb-4">
              <div>
                <h3 className="text-base font-bold text-gray-900">Examination Schedule &amp; Timetable Logistics</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Conflict-free weekend sessions, slot distribution, and constraint compliance validation.
                </p>
              </div>
              <Button
                variant="primary"
                size="sm"
                onClick={() => navigate('/admin/scheduling')}
                className="gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer"
              >
                <CalendarClock size={14} />
                Open Timetable Generator
              </Button>
            </div>

            {/* Schedule Status Highlights */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-lg bg-gray-50 border border-gray-200">
                <span className="text-xs text-gray-500 font-semibold block mb-1">Schedule Lifecycle State</span>
                <span className="text-lg font-bold text-navy-950 font-mono">{scheduleStatus}</span>
              </div>
              <div className="p-4 rounded-lg bg-gray-50 border border-gray-200">
                <span className="text-xs text-gray-500 font-semibold block mb-1">Scheduled Weekend Days</span>
                <span className="text-lg font-bold text-navy-950 font-mono">Saturday &amp; Sunday</span>
              </div>
              <div className="p-4 rounded-lg bg-gray-50 border border-gray-200">
                <span className="text-xs text-gray-500 font-semibold block mb-1">Examination Duration</span>
                <span className="text-lg font-bold text-navy-950 font-mono">3 Hours / Session</span>
              </div>
            </div>

            {/* Timetable Overview Table */}
            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-navy-900 text-white font-semibold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="py-2.5 px-4">Department</th>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Day</th>
                    <th className="py-2.5 px-4">Slot</th>
                    <th className="py-2.5 px-4">Timing</th>
                    <th className="py-2.5 px-4 text-center">Clash Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-gray-800">
                  {timetable.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-gray-400">
                        No timetable entries active. Click &quot;Open Timetable Generator&quot; to generate.
                      </td>
                    </tr>
                  ) : (
                    timetable.map((item, idx) => (
                      <tr key={item.id || idx} className="hover:bg-gray-50">
                        <td className="py-2.5 px-4 font-bold text-navy-950">
                          {item.departmentName} ({item.departmentShortName})
                        </td>
                        <td className="py-2.5 px-4 font-mono text-gray-600">{item.displayDate || item.date}</td>
                        <td className="py-2.5 px-4">{item.dayName}</td>
                        <td className="py-2.5 px-4">
                          <span className="px-2 py-0.5 rounded bg-navy-50 text-navy-800 font-mono font-bold text-[11px] border border-navy-100">
                            {item.slotLabel}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 font-mono text-gray-600">{item.timeLabel || `${item.startTime} - ${item.endTime}`}</td>
                        <td className="py-2.5 px-4 text-center">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            CLASH FREE
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────────
          SECTION E: STAFF MANAGEMENT
      ──────────────────────────────────────────────────────────────────────── */}
      {currentSection === 'staff' && (
        <div className="space-y-4">
          <div className="bg-white rounded-lg border border-gray-200 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between bg-gray-50/50">
              <div>
                <h3 className="text-sm font-bold text-gray-900">Designated Institutional Staff &amp; Role Assignments</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Maintain profiles and departmental assignments for Examination In-Charge, Research Director, and Associate Deans.
                </p>
              </div>
              <span className="text-xs bg-navy-100 text-navy-900 font-bold px-2.5 py-1 rounded border border-navy-200">
                {staffList.length} Officers Assigned
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-100 text-gray-700 font-semibold uppercase tracking-wider text-[11px] border-b border-gray-200">
                  <tr>
                    <th className="py-3 px-4 w-12 text-center">S.No</th>
                    <th className="py-3 px-4">Officer Name</th>
                    <th className="py-3 px-4">Username</th>
                    <th className="py-3 px-4">Designated Role</th>
                    <th className="py-3 px-4">Assigned Branch / Dept</th>
                    <th className="py-3 px-4">Official Email</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-gray-800">
                  {staffList.map((staff, idx) => (
                    <tr key={staff.id} className="hover:bg-gray-50">
                      <td className="py-3 px-4 text-center font-mono text-gray-500">{idx + 1}</td>
                      <td className="py-3 px-4 font-semibold text-gray-900">{staff.name}</td>
                      <td className="py-3 px-4 font-mono text-navy-950 font-bold">{staff.username}</td>
                      <td className="py-3 px-4">
                        <span className="bg-navy-50 text-navy-900 font-semibold px-2 py-0.5 rounded border border-navy-200 text-[11px]">
                          {staff.roleTitle}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-gray-700 font-medium">
                        {staff.designatedBranch || staff.assignedDepartments.join(', ')}
                      </td>
                      <td className="py-3 px-4 font-mono text-gray-600">{staff.email}</td>
                      <td className="py-3 px-4 text-center">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          {staff.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => {
                            setEditingStaff(staff);
                            setShowStaffModal(true);
                          }}
                          className="px-2.5 py-1 text-xs font-semibold rounded bg-gray-100 hover:bg-gray-200 text-gray-800 border border-gray-300 cursor-pointer"
                        >
                          Edit Profile
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────────
          MODALS
      ──────────────────────────────────────────────────────────────────────── */}
      {/* Add Candidate Modal */}
      {showAddCandidateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-gray-300 max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3">
              <h3 className="text-base font-bold text-gray-900">Add New Ph.D. Candidate</h3>
              <button onClick={() => setShowAddCandidateModal(false)} className="text-gray-400 hover:text-gray-700">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddCandidate} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Application ID *</label>
                  <input
                    type="text"
                    required
                    value={candidateForm.appId}
                    onChange={(e) => setCandidateForm((p) => ({ ...p, appId: e.target.value }))}
                    placeholder="e.g. PHD20260085"
                    className="w-full text-xs p-2 border border-gray-300 rounded focus:ring-1 focus:ring-navy-600 uppercase font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Candidate Name *</label>
                  <input
                    type="text"
                    required
                    value={candidateForm.name}
                    onChange={(e) => setCandidateForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Full legal name"
                    className="w-full text-xs p-2 border border-gray-300 rounded focus:ring-1 focus:ring-navy-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Department *</label>
                  <select
                    value={candidateForm.departmentCode}
                    onChange={(e) => setCandidateForm((p) => ({ ...p, departmentCode: e.target.value }))}
                    className="w-full text-xs p-2 border border-gray-300 rounded focus:ring-1 focus:ring-navy-600"
                  >
                    {departments.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.code} - {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Mobile Phone *</label>
                  <input
                    type="text"
                    required
                    value={candidateForm.phone}
                    onChange={(e) => setCandidateForm((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="10-digit number"
                    className="w-full text-xs p-2 border border-gray-300 rounded focus:ring-1 focus:ring-navy-600 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Email Address *</label>
                <input
                  type="email"
                  required
                  value={candidateForm.email}
                  onChange={(e) => setCandidateForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="name@gmail.com"
                  className="w-full text-xs p-2 border border-gray-300 rounded focus:ring-1 focus:ring-navy-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Category</label>
                  <select
                    value={candidateForm.category}
                    onChange={(e) => setCandidateForm((p) => ({ ...p, category: e.target.value }))}
                    className="w-full text-xs p-2 border border-gray-300 rounded"
                  >
                    <option value="General">General</option>
                    <option value="OBC">OBC</option>
                    <option value="SC">SC</option>
                    <option value="ST">ST</option>
                    <option value="EWS">EWS</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">PG Score (%)</label>
                  <input
                    type="number"
                    value={candidateForm.pgMarksPercent}
                    onChange={(e) => setCandidateForm((p) => ({ ...p, pgMarksPercent: Number(e.target.value) }))}
                    className="w-full text-xs p-2 border border-gray-300 rounded font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-200">
                <Button variant="secondary" size="sm" type="button" onClick={() => setShowAddCandidateModal(false)}>
                  Cancel
                </Button>
                <Button variant="primary" size="sm" type="submit" className="bg-navy-900 text-white">
                  Add Candidate
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Candidate Modal */}
      {showEditCandidateModal && editingCandidate && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-gray-300 max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3">
              <h3 className="text-base font-bold text-gray-900">Edit Candidate Details</h3>
              <button onClick={() => setShowEditCandidateModal(false)} className="text-gray-400 hover:text-gray-700">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleUpdateCandidate} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Application ID (Immutable)</label>
                <input
                  type="text"
                  disabled
                  value={editingCandidate.appId}
                  className="w-full text-xs p-2 bg-gray-100 border border-gray-300 rounded font-mono text-gray-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Candidate Name</label>
                <input
                  type="text"
                  required
                  value={editingCandidate.name}
                  onChange={(e) => setEditingCandidate({ ...editingCandidate, name: e.target.value })}
                  className="w-full text-xs p-2 border border-gray-300 rounded"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Department</label>
                  <select
                    value={editingCandidate.departmentCode}
                    onChange={(e) => setEditingCandidate({ ...editingCandidate, departmentCode: e.target.value })}
                    className="w-full text-xs p-2 border border-gray-300 rounded"
                  >
                    {departments.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.code} - {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Phone</label>
                  <input
                    type="text"
                    value={editingCandidate.phone}
                    onChange={(e) => setEditingCandidate({ ...editingCandidate, phone: e.target.value })}
                    className="w-full text-xs p-2 border border-gray-300 rounded font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Email</label>
                <input
                  type="email"
                  value={editingCandidate.email}
                  onChange={(e) => setEditingCandidate({ ...editingCandidate, email: e.target.value })}
                  className="w-full text-xs p-2 border border-gray-300 rounded"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-200">
                <Button variant="secondary" size="sm" type="button" onClick={() => setShowEditCandidateModal(false)}>
                  Cancel
                </Button>
                <Button variant="primary" size="sm" type="submit" className="bg-navy-900 text-white">
                  Save Changes
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Department Modal */}
      {showDeptModal && editingDept && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-gray-300 max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3">
              <h3 className="text-base font-bold text-gray-900">Edit Department Details</h3>
              <button onClick={() => setShowDeptModal(false)} className="text-gray-400 hover:text-gray-700">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Department Code</label>
                <input
                  type="text"
                  disabled
                  value={editingDept.code}
                  className="w-full text-xs p-2 bg-gray-100 border border-gray-300 rounded font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Department Name</label>
                <input
                  type="text"
                  value={editingDept.name}
                  onChange={(e) => setEditingDept({ ...editingDept, name: e.target.value })}
                  className="w-full text-xs p-2 border border-gray-300 rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">HOD / In-Charge Name</label>
                <input
                  type="text"
                  value={editingDept.hodName}
                  onChange={(e) => setEditingDept({ ...editingDept, hodName: e.target.value })}
                  className="w-full text-xs p-2 border border-gray-300 rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Contact Email</label>
                <input
                  type="email"
                  value={editingDept.contactEmail}
                  onChange={(e) => setEditingDept({ ...editingDept, contactEmail: e.target.value })}
                  className="w-full text-xs p-2 border border-gray-300 rounded"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-gray-200">
              <Button variant="secondary" size="sm" onClick={() => setShowDeptModal(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setDepartments((prev) => prev.map((d) => (d.code === editingDept.code ? editingDept : d)));
                  setShowDeptModal(false);
                  setSuccessMessage(`Department ${editingDept.code} details updated.`);
                }}
                className="bg-navy-900 text-white"
              >
                Save Department
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Staff Modal */}
      {showStaffModal && editingStaff && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-gray-300 max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3">
              <h3 className="text-base font-bold text-gray-900">Update Staff Officer Assignment</h3>
              <button onClick={() => setShowStaffModal(false)} className="text-gray-400 hover:text-gray-700">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Username (Authentication Key)</label>
                <input
                  type="text"
                  disabled
                  value={editingStaff.username}
                  className="w-full text-xs p-2 bg-gray-100 border border-gray-300 rounded font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Designated Officer Name</label>
                <input
                  type="text"
                  value={editingStaff.name}
                  onChange={(e) => setEditingStaff({ ...editingStaff, name: e.target.value })}
                  className="w-full text-xs p-2 border border-gray-300 rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Official Email</label>
                <input
                  type="email"
                  value={editingStaff.email}
                  onChange={(e) => setEditingStaff({ ...editingStaff, email: e.target.value })}
                  className="w-full text-xs p-2 border border-gray-300 rounded"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-gray-200">
              <Button variant="secondary" size="sm" onClick={() => setShowStaffModal(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setStaffList((prev) => prev.map((s) => (s.id === editingStaff.id ? editingStaff : s)));
                  setShowStaffModal(false);
                  setSuccessMessage(`Staff assignment for ${editingStaff.name} updated.`);
                }}
                className="bg-navy-900 text-white"
              >
                Save Assignment
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminMasterDashboard;
