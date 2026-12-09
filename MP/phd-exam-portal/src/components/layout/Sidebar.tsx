import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  CalendarClock,
  ClipboardList,
  FileCheck,
  BarChart2,
  Send,
  BookOpen,
  Users,
  Award,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useExam } from '../../context/ExamContext';
import ptuLogo from '../../assets/ptu-logo.png';

interface NavItem {
  label: string;
  path: string;
  icon: React.ElementType;
  roles?: string[];
}

const ALL_NAV_ITEMS: NavItem[] = [
  {
    label: 'Dashboard',
    path: '/dashboard',
    icon: LayoutDashboard,
  },
  {
    label: 'Exam Scheduling',
    path: '/admin/scheduling',
    icon: CalendarClock,
    roles: ['entrance_exam_incharge'],
  },
  {
    label: 'Question Paper Preparation & Transfer Status',
    path: '/admin/question-papers',
    icon: BookOpen,
    roles: ['entrance_exam_incharge'],
  },
  {
    label: 'Viewing Eligible Candidates',
    path: '/admin/candidates',
    icon: Users,
    roles: ['entrance_exam_incharge', 'dept_exam_incharge', 'hod'],
  },
  {
    label: 'Exam Evaluation',
    path: '/admin/evaluation',
    icon: FileCheck,
    roles: ['entrance_exam_incharge'],
  },
  {
    label: 'Result Processing',
    path: '/admin/results',
    icon: BarChart2,
    roles: ['associate_dean'],
  },
  {
    label: 'Result Publishing',
    path: '/admin/results/publishing',
    icon: Award,
    roles: ['research_director'],
  },
];

const RD_NAV_ITEMS: NavItem[] = [
  { label: 'Overview', path: '/rd/overview', icon: LayoutDashboard },
  { label: 'Timetable', path: '/rd/timetable', icon: CalendarClock },
  { label: 'Question Papers', path: '/rd/question-papers', icon: BookOpen },
  { label: 'Exam Monitoring', path: '/rd/monitoring', icon: ClipboardList },
  { label: 'Exam Evaluation', path: '/rd/evaluation', icon: FileCheck },
  { label: 'Department Results', path: '/rd/department-results', icon: BarChart2 },
  { label: 'Consolidated Results', path: '/rd/consolidated-results', icon: FileCheck },
  { label: 'Reports', path: '/rd/reports', icon: Send },
];

const Sidebar: React.FC = () => {
  const location = useLocation();
  const { config } = useExam();
  const { userRole, adminUser } = useAuth();

  const effectiveRole = userRole || 'entrance_exam_incharge';

  const visibleNavItems = effectiveRole === 'research_director'
    ? RD_NAV_ITEMS
    : ALL_NAV_ITEMS.filter((item) => {
        if (!item.roles) return true;
        return item.roles.includes(effectiveRole);
      });

  return (
    <aside className="w-64 min-h-screen bg-navy-950 flex flex-col shrink-0 select-none no-print">
      {/* Logo / Branding */}
      <div className="px-5 py-5 border-b border-navy-800">
        <div className="flex items-center gap-3 mb-2">
          <img
            src={ptuLogo}
            alt="PTU Seal"
            className="w-10 h-12 object-contain drop-shadow-sm shrink-0"
          />
          <div>
            <p className="text-white font-bold text-xs uppercase leading-tight tracking-wide">
              Puducherry Technological University
            </p>
            <p className="text-navy-300 text-[11px] leading-tight mt-1 font-medium">
              Ph.D. Examination Portal
            </p>
          </div>
        </div>
        {/* Role tag */}
        <div className="mt-2.5 px-2.5 py-1.5 rounded bg-navy-900 border border-navy-800 text-[11px] text-navy-200">
          <p className="font-semibold text-white truncate">{adminUser?.roleName || 'Portal Staff'}</p>
          {adminUser?.departmentCode && (
            <p className="text-emerald-400 font-mono text-[10px] mt-0.5">
              Dept: {adminUser.departmentCode}
            </p>
          )}
          {adminUser?.branchGroup && (
            <p className="text-cyan-400 text-[10px] mt-0.5 capitalize">
              Branch: {adminUser.branchGroup.replace('_', ' ')}
            </p>
          )}
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-0.5">
        <p className="px-2 mb-3 text-xs font-semibold uppercase tracking-widest text-navy-500">
          Navigation
        </p>
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path || (item.path !== '/dashboard' && location.pathname.startsWith(item.path));

          return (
            <NavLink
              key={item.path}
              to={item.path}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-semibold transition-colors duration-100 ${
                isActive
                  ? 'bg-navy-700 text-white'
                  : 'text-navy-300 hover:bg-navy-800 hover:text-white'
              }`}
            >
              <Icon size={16} className={isActive ? 'text-white' : 'text-navy-400'} />
              {item.label}
            </NavLink>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="px-5 py-4 border-t border-navy-800 space-y-3">
        <a
          href="http://127.0.0.1:8000/#admin"
          className="flex items-center justify-between p-2 rounded bg-navy-900 border border-navy-800 text-xs text-navy-200 hover:text-white hover:bg-navy-800 transition-colors group"
          title="Return to Directorate of Research Main Portal"
        >
          <span className="font-semibold">← Directorate Portal</span>
          <span className="text-[10px] bg-navy-800 text-blue-300 font-mono px-1.5 py-0.5 rounded">Main</span>
        </a>
        <NavLink
          to="/student/login"
          target="_blank"
          className="flex items-center justify-between p-2 rounded bg-navy-900 border border-navy-800 text-xs text-navy-200 hover:text-white hover:bg-navy-800 transition-colors group"
        >
          <span className="font-semibold">Candidate Portal →</span>
          <span className="text-[10px] bg-navy-800 text-emerald-400 font-mono px-1.5 py-0.5 rounded">Live</span>
        </NavLink>
        <div>
          <p className="text-navy-400 text-xs font-medium leading-relaxed">
            Academic Year {config.academicYear}
          </p>
          <p className="text-navy-600 text-xs mt-0.5">POE-RP Secure Distribution</p>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
