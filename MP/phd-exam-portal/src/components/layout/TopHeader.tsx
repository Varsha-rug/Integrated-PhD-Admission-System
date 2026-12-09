import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useExam } from '../../context/ExamContext';
import { useAuth } from '../../context/AuthContext';
import { LogOut, ShieldCheck, ArrowLeft } from 'lucide-react';

const TopHeader: React.FC = () => {
  const navigate = useNavigate();
  const { config } = useExam();
  const { logout, adminUser, userRole } = useAuth();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleBackToMainPortal = () => {
    window.location.href = 'http://127.0.0.1:8000/#admin';
  };

  const isDirectorOrDean =
    userRole === 'research_director' ||
    userRole === 'dean' ||
    userRole === 'associate_dean';

  const backButtonLabel = userRole === 'research_director'
    ? '← Back to Research Director'
    : userRole === 'dean'
    ? '← Back to Dean Portal'
    : '← Back to Main Portal';

  return (
    <header className="h-14 bg-white border-b border-gray-200 flex items-center justify-between px-6 shrink-0 shadow-xs no-print">
      {/* Left — Clean spacer */}
      <div className="flex items-center gap-3">
        {isDirectorOrDean && (
          <button
            onClick={handleBackToMainPortal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-navy-50 hover:bg-navy-100 border border-navy-200 rounded text-xs font-semibold text-navy-800 transition-colors cursor-pointer"
            title="Return to Directorate of Research Main Portal"
          >
            <ArrowLeft size={14} />
            <span>{backButtonLabel}</span>
          </button>
        )}
      </div>

      {/* Right — Meta Info & Actions */}
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-1.5 hidden md:flex">
          <span className="text-xs text-gray-500">Academic Year:</span>
          <span className="text-xs font-bold text-gray-900 bg-gray-100 px-2 py-0.5 rounded border border-gray-200">
            {config.academicYear}
          </span>
        </div>

        <div className="flex items-center gap-2 border-l border-gray-200 pl-4">
          <span className="text-xs font-semibold text-navy-900 bg-navy-50 px-2.5 py-1 rounded border border-navy-100 flex items-center gap-1">
            <ShieldCheck size={13} className="text-navy-700" />
            {adminUser?.roleName || 'Administrator'}
          </span>

          {isDirectorOrDean ? (
            <button
              onClick={handleBackToMainPortal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-semibold transition-colors cursor-pointer shadow-xs border border-blue-700"
              title="Return to Starting Page"
            >
              <ArrowLeft size={14} />
              <span>Back to Portal</span>
            </button>
          ) : (
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 hover:bg-gray-200 border border-gray-300 rounded text-xs font-semibold text-gray-700 transition-colors cursor-pointer"
              title="Logout"
            >
              <LogOut size={14} />
              <span>Logout</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};

export default TopHeader;
