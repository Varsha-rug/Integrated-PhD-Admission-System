import React from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { useStudent } from '../../context/StudentContext';
import { useAuth } from '../../context/AuthContext';
import { CheckCircle2, LogOut, FileText, Lock } from 'lucide-react';
import ptuLogo from '../../assets/ptu-logo.png';

const StudentSubmission: React.FC = () => {
  const navigate = useNavigate();
  const { studentSession, examProgress, logoutStudent } = useStudent();
  const { logout } = useAuth();

  if (!studentSession) {
    return <Navigate to="/login" replace />;
  }

  const handleLogout = () => {
    logoutStudent();
    logout();
    navigate('/login');
  };

  const answeredCount = Object.keys(examProgress.answers).length;
  const totalQuestions = examProgress.questions.length > 0 ? examProgress.questions.length : 100;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-between select-none">
      {/* Top Header */}
      <header className="bg-navy-950 text-white py-3.5 px-6 border-b border-navy-800 shadow-sm">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <img
              src={ptuLogo}
              alt="PTU Seal"
              className="w-10 h-12 object-contain drop-shadow-sm shrink-0"
            />
            <div>
              <h1 className="text-base font-bold tracking-tight text-white uppercase">
                Puducherry Technological University
              </h1>
              <p className="text-xs text-navy-300 font-medium">
                Ph.D. Entrance Examination — Submission Confirmation
              </p>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-navy-900 hover:bg-navy-800 border border-navy-700 rounded text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <LogOut size={14} />
            <span>Logout</span>
          </button>
        </div>
      </header>

      {/* Main Confirmation Content */}
      <main className="flex-1 max-w-2xl w-full mx-auto p-6 flex items-center justify-center">
        <div className="bg-white rounded-lg shadow-md border border-gray-200 overflow-hidden w-full text-center">
          {/* Header Banner */}
          <div className="bg-emerald-700 text-white p-6 border-b border-emerald-800 flex flex-col items-center">
            <div className="w-16 h-16 rounded-full bg-white/10 border-2 border-white/30 flex items-center justify-center mb-3">
              <CheckCircle2 size={40} className="text-white" />
            </div>
            <h2 className="text-lg font-bold tracking-wide uppercase">
              Examination Submitted Successfully
            </h2>
            <p className="text-xs text-emerald-100 mt-1">
              Official Session Receipt & Confirmation
            </p>
          </div>

          {/* Submission Receipt Card Details */}
          <div className="p-6 space-y-6 text-left">
            <div className="bg-gray-50 rounded-lg border border-gray-200 p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between border-b border-gray-200 pb-2">
                <span className="text-gray-500 font-medium">Candidate ID</span>
                <span className="font-bold font-mono text-navy-950 text-sm">{studentSession.candidateId}</span>
              </div>
              <div className="flex items-center justify-between border-b border-gray-200 pb-2">
                <span className="text-gray-500 font-medium">Examination</span>
                <span className="font-semibold text-gray-900">{studentSession.examination}</span>
              </div>
              <div className="flex items-center justify-between border-b border-gray-200 pb-2">
                <span className="text-gray-500 font-medium">Department</span>
                <span className="font-semibold text-gray-900">{studentSession.department}</span>
              </div>
              <div className="flex items-center justify-between border-b border-gray-200 pb-2">
                <span className="text-gray-500 font-medium">Submission Status</span>
                <span className="font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded border border-emerald-200">
                  Submitted
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-gray-200 pb-2">
                <span className="text-gray-500 font-medium">Submission Time</span>
                <span className="font-mono text-gray-800">{examProgress.submittedAt || '12.09.2026 12:00 PM'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-500 font-medium">Questions Answered</span>
                <span className="font-bold font-mono text-navy-900 text-sm">{answeredCount} / {totalQuestions}</span>
              </div>
            </div>

            {/* Official Confirmation Notice */}
            <div className="p-4 bg-navy-50 border border-navy-100 rounded-md text-xs text-navy-900 space-y-2">
              <p className="font-bold flex items-center gap-1.5">
                <FileText size={14} className="text-navy-800" />
                Official Session Record
              </p>
              <p className="leading-relaxed text-navy-800">
                Your responses have been successfully submitted and recorded in the university examination database. Your examination session is now closed.
              </p>
              <p className="text-[11px] text-navy-700 font-medium flex items-center gap-1 pt-1">
                <Lock size={12} /> Examination re-entry is disabled for this candidate session.
              </p>
            </div>

            {/* Logout Action */}
            <div className="pt-2 text-center">
              <button
                onClick={handleLogout}
                className="w-full py-3 px-4 bg-navy-800 hover:bg-navy-900 text-white font-bold text-xs uppercase tracking-wider rounded-md transition-colors shadow-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut size={16} />
                <span>Logout Session</span>
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="py-4 text-center border-t border-gray-200 bg-white text-xs text-gray-500">
        Ph.D. Entrance Examination Portal | Academic Year 2026–27
      </footer>
    </div>
  );
};

export default StudentSubmission;
