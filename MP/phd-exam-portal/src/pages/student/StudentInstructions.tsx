import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStudent } from '../../context/StudentContext';
import { useAuth } from '../../context/AuthContext';
import { studentExamApi } from '../../services/api';
import StatusBadge from '../../components/ui/StatusBadge';
import {
  LogOut,
  Clock,
  HelpCircle,
  Award,
  AlertTriangle,
  Play,
  X,
  Lock,
  CheckCircle2,
  RotateCw,
} from 'lucide-react';
import ptuLogo from '../../assets/ptu-logo.png';

interface AvailableSessionResponse {
  success: boolean;
  department?: {
    id: number;
    name: string;
    shortName: string;
  };
  session?: {
    sessionId: string;
    date: string;
    displayDate: string;
    dayName: string;
    slotLabel: string;
    startTime: string;
    endTime: string;
    timeLabel: string;
    durationMinutes: number;
    status: 'SCHEDULED' | 'ACTIVE' | 'CONCLUDED';
    departmentName: string;
    departmentShortName: string;
    totalQuestions: number;
  } | null;
  hasExistingAttempt?: boolean;
  attemptSummary?: {
    attemptId: string;
    status: string;
    startedAt: string;
    expiresAt: string;
    submittedAt?: string;
  } | null;
}

const StudentInstructions: React.FC = () => {
  const navigate = useNavigate();
  const { studentSession, logoutStudent, startExam, examProgress } = useStudent();
  const { logout, studentUser } = useAuth();

  const [sessionData, setSessionData] = useState<AvailableSessionResponse | null>(null);
  const [isLoadingSession, setIsLoadingSession] = useState(true);
  const [isAgreed, setIsAgreed] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Fetch live session status from backend
  const fetchSessionStatus = useCallback(async () => {
    try {
      const res = await studentExamApi.getAvailableSession();
      if (res && res.success) {
        setSessionData(res);
      }
    } catch (err: any) {
      console.warn('Student session check error:', err);
    } finally {
      setIsLoadingSession(false);
    }
  }, []);

  useEffect(() => {
    fetchSessionStatus();
    // Poll every 4 seconds to sync backend state immediately without manual page reload
    const interval = setInterval(fetchSessionStatus, 4000);
    return () => clearInterval(interval);
  }, [fetchSessionStatus]);

  // Derived state
  const session = sessionData?.session;
  const isSessionActive = session?.status === 'ACTIVE';
  const isSessionClosed = session?.status === 'CONCLUDED';
  const isSessionScheduled = session?.status === 'SCHEDULED' || (!session && !isSessionActive);
  const isAlreadySubmitted =
    examProgress.isSubmitted ||
    (sessionData?.hasExistingAttempt &&
      (sessionData?.attemptSummary?.status === 'SUBMITTED' ||
        sessionData?.attemptSummary?.status === 'CONCLUDED' ||
        sessionData?.attemptSummary?.status === 'AUTO_EXPIRED'));

  const handleLogout = () => {
    logoutStudent();
    logout();
    navigate('/login');
  };

  const handleConfirmStart = async () => {
    setErrorMessage('');
    setIsStarting(true);
    try {
      await startExam(session?.sessionId);
      setShowModal(false);
      navigate('/student/exam');
    } catch (err: any) {
      setErrorMessage(err.message || 'Unable to start examination. Session may not be open.');
      setShowModal(false);
    } finally {
      setIsStarting(false);
    }
  };

  const candidateId = studentUser?.candidateId || studentSession?.candidateId || 'Candidate';
  const deptName =
    session?.departmentName ||
    sessionData?.department?.name ||
    studentSession?.department ||
    studentUser?.department ||
    'Ph.D. Discipline';

  if (isLoadingSession && !sessionData) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <RotateCw size={28} className="animate-spin text-navy-800 mx-auto" />
          <p className="text-xs font-semibold text-gray-600">Verifying examination session status...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-between select-none">
      {/* Header */}
      <header className="bg-navy-950 text-white py-3 px-6 border-b border-navy-800 shadow-sm sticky top-0 z-10">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src={ptuLogo}
              alt="PTU Seal"
              className="w-10 h-12 object-contain drop-shadow-sm shrink-0"
            />
            <div>
              <h1 className="text-sm font-bold tracking-tight text-white uppercase">
                Puducherry Technological University
              </h1>
              <p className="text-xs text-navy-300 font-medium">
                Ph.D. Entrance Examination — Candidate Instructions
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right hidden sm:block">
              <p className="text-xs text-navy-300 font-mono">Candidate ID</p>
              <p className="text-sm font-bold font-mono text-white">{candidateId}</p>
            </div>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-navy-900 hover:bg-navy-800 border border-navy-700 rounded text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <LogOut size={14} />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Body */}
      <main className="flex-1 max-w-5xl w-full mx-auto p-6 space-y-6">
        {errorMessage && (
          <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
            <AlertTriangle size={16} className="text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* CASE 1: ALREADY SUBMITTED */}
        {isAlreadySubmitted ? (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 text-center p-8 sm:p-12 space-y-6">
            <div className="w-16 h-16 bg-blue-50 text-blue-700 rounded-full flex items-center justify-center mx-auto border border-blue-200 shadow-xs">
              <CheckCircle2 size={32} />
            </div>
            <div className="space-y-2 max-w-lg mx-auto">
              <span className="inline-block px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-blue-100 text-blue-900 border border-blue-300">
                Examination Completed
              </span>
              <h2 className="text-lg font-bold text-gray-900 pt-2">
                Examination Already Submitted
              </h2>
              <p className="text-xs text-gray-600 leading-relaxed font-medium">
                Your examination attempt has been officially received and submitted. You cannot re-enter or start another attempt for this session.
              </p>
            </div>

            <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 text-xs font-mono text-slate-700 max-w-md mx-auto space-y-1 text-left">
              <p>Candidate ID: <strong className="text-navy-950">{candidateId}</strong></p>
              <p>Department: <strong className="text-navy-950">{deptName}</strong></p>
              <p>Status: <strong className="text-emerald-700">SUBMITTED</strong></p>
            </div>

            <div className="pt-2">
              <button
                onClick={handleLogout}
                className="px-6 py-2.5 bg-navy-900 hover:bg-navy-800 text-white rounded text-xs font-bold transition-colors cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          </div>
        ) : isSessionClosed ? (
          /* CASE 2: SESSION CLOSED */
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 text-center p-8 sm:p-12 space-y-6">
            <div className="w-16 h-16 bg-slate-100 text-slate-600 rounded-full flex items-center justify-center mx-auto border border-slate-300 shadow-xs">
              <Lock size={32} />
            </div>
            <div className="space-y-2 max-w-lg mx-auto">
              <span className="inline-block px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-slate-100 text-slate-800 border border-slate-300">
                Closed
              </span>
              <h2 className="text-lg font-bold text-gray-900 pt-2">
                Examination Session Closed
              </h2>
              <p className="text-xs text-gray-600 leading-relaxed font-medium">
                This examination session has concluded and is closed. No further attempts or submissions are permitted.
              </p>
            </div>

            <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 text-xs font-mono text-slate-700 max-w-md mx-auto space-y-1 text-left">
              <p>Candidate ID: <strong className="text-navy-950">{candidateId}</strong></p>
              <p>Department: <strong className="text-navy-950">{deptName}</strong></p>
              <p>Session Status: <strong className="text-slate-800">Closed</strong></p>
            </div>

            <div className="pt-2">
              <button
                onClick={handleLogout}
                className="px-6 py-2.5 bg-navy-900 hover:bg-navy-800 text-white rounded text-xs font-bold transition-colors cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          </div>
        ) : isSessionScheduled ? (
          /* CASE 3: SESSION SCHEDULED - WAITING FOR ADMIN OPENING */
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 text-center p-8 sm:p-12 space-y-6">
            <div className="w-16 h-16 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center mx-auto border border-amber-200 shadow-xs animate-pulse">
              <Lock size={32} />
            </div>

            <div className="space-y-2 max-w-lg mx-auto">
              <span className="inline-block px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300">
                Scheduled
              </span>
              <h2 className="text-xl font-bold text-gray-900 pt-2">
                Examination Scheduled
              </h2>
              <p className="text-xs sm:text-sm text-gray-600 leading-relaxed font-medium">
                Waiting for the administrator to open the examination session. Access will unlock automatically once opened.
              </p>
            </div>

            <div className="p-5 bg-slate-50 rounded-lg border border-slate-200 text-xs font-mono text-slate-700 max-w-md mx-auto space-y-1.5 text-left">
              <div className="flex justify-between border-b border-slate-200 pb-1.5 mb-1.5">
                <span className="text-gray-500">Candidate ID</span>
                <strong className="text-navy-950">{candidateId}</strong>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-1.5 mb-1.5">
                <span className="text-gray-500">Department</span>
                <strong className="text-navy-950">{deptName}</strong>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-1.5 mb-1.5">
                <span className="text-gray-500">Scheduled Date</span>
                <strong className="text-navy-950">{session?.displayDate || 'Published Schedule'}</strong>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-1.5 mb-1.5">
                <span className="text-gray-500">Scheduled Session</span>
                <strong className="text-navy-950">{session?.slotLabel || 'Standard'} ({session?.timeLabel || '09:00 AM – 12:00 PM'})</strong>
              </div>
              <div className="flex justify-between pt-0.5 items-center">
                <span className="text-gray-500">Session Status</span>
                <StatusBadge status="Scheduled" size="sm" />
              </div>
            </div>

            <div className="inline-flex items-center gap-2 text-xs text-navy-700 font-medium bg-navy-50 border border-navy-100 px-4 py-2 rounded-full">
              <RotateCw size={13} className="animate-spin text-navy-600" />
              <span>Monitoring session status live from university server...</span>
            </div>
          </div>
        ) : (
          /* CASE 4: SESSION ACTIVE - OPEN FOR EXAMINATION */
          <>
            {/* Active Banner */}
            <div className="bg-white rounded-lg shadow-sm border border-emerald-200 p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-900 border border-emerald-300 mb-1">
                  In Progress
                </span>
                <h2 className="text-base font-bold text-gray-900 uppercase tracking-wide flex items-center gap-2">
                  <CheckCircle2 size={18} className="text-emerald-600" />
                  Examination Session Open
                </h2>
                <p className="text-xs text-gray-600 mt-1 leading-relaxed">
                  The examination is now active. Review the instructions carefully and start when ready.
                </p>
              </div>
              <span className="text-xs font-mono font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 px-3 py-1 rounded">
                Authorized: {deptName}
              </span>
            </div>

            {/* Exam Pattern Summary */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
              <div className="bg-navy-900 text-white px-5 py-3 border-b border-navy-800">
                <h3 className="text-xs font-bold uppercase tracking-wider">Examination Pattern</h3>
              </div>
              <div className="p-5 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-4 text-center">
                <div className="p-3 bg-gray-50 rounded border border-gray-100">
                  <span className="text-[11px] text-gray-500 block mb-0.5">Department</span>
                  <span className="text-xs font-bold text-gray-900 block leading-tight">{deptName}</span>
                </div>
                <div className="p-3 bg-navy-50 rounded border border-navy-100">
                  <span className="text-[11px] text-navy-700 block mb-0.5 flex items-center justify-center gap-1">
                    <Clock size={12} /> Duration
                  </span>
                  <span className="text-xs font-bold font-mono text-navy-950 block">3 Hours</span>
                </div>
                <div className="p-3 bg-blue-50/60 rounded border border-blue-100">
                  <span className="text-[11px] text-blue-700 block mb-0.5 flex items-center justify-center gap-1">
                    <HelpCircle size={12} /> Questions
                  </span>
                  <span className="text-xs font-bold font-mono text-blue-950 block">100 MCQs</span>
                </div>
                <div className="p-3 bg-emerald-50/60 rounded border border-emerald-100">
                  <span className="text-[11px] text-emerald-700 block mb-0.5 flex items-center justify-center gap-1">
                    <Award size={12} /> Total Marks
                  </span>
                  <span className="text-xs font-bold font-mono text-emerald-950 block">150 Marks</span>
                </div>
                <div className="p-3 bg-indigo-50/60 rounded border border-indigo-100">
                  <span className="text-[11px] text-indigo-700 block mb-0.5">Section A</span>
                  <span className="text-xs font-bold font-mono text-indigo-950 block">50 Qs × 1M (50M)</span>
                </div>
                <div className="p-3 bg-purple-50/60 rounded border border-purple-100">
                  <span className="text-[11px] text-purple-700 block mb-0.5">Section B</span>
                  <span className="text-xs font-bold font-mono text-purple-950 block">50 Qs × 2M (100M)</span>
                </div>
              </div>
            </div>

            {/* Instructions */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 space-y-4">
              <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wide border-b border-gray-100 pb-3">
                Official Candidate Instructions
              </h3>

              <ol className="space-y-2.5 text-xs text-gray-700 list-decimal list-inside leading-relaxed font-medium">
                <li className="p-2 bg-gray-50 rounded border border-gray-100">
                  Total duration is <strong>3 hours (180 minutes)</strong> with <strong>100 MCQs (150 Marks)</strong>.
                </li>
                <li className="p-2 bg-indigo-50/60 rounded border border-indigo-100">
                  <strong>Section A:</strong> English & Analytical Skills (50 questions × 1 Mark = 50 Marks).
                </li>
                <li className="p-2 bg-purple-50/60 rounded border border-purple-100">
                  <strong>Section B:</strong> Discipline-Specific Subject Knowledge (50 questions × 2 Marks = 100 Marks).
                </li>
                <li className="p-2 bg-emerald-50/60 rounded border border-emerald-100">
                  <strong>Marking Scheme:</strong> For the 1st 50 Questions (Section A), +1 mark for correct and minus 1 mark (-1) if wrong. For the next 50 Questions (Section B: Questions 51 to 100), +2 marks for correct and minus 2 marks (-2) if wrong. Unanswered questions receive zero marks.
                </li>
                <li className="p-2 bg-gray-50 rounded border border-gray-100">
                  You can jump to any question using the question palette and modify answers anytime before submitting.
                </li>
                <li className="p-2 bg-amber-50/60 rounded border border-amber-200 text-amber-900">
                  Do not refresh or close browser during the exam. The exam will auto-submit when the 3-hour timer expires.
                </li>
              </ol>

              {/* Agreement */}
              <div className="pt-4 border-t border-gray-200">
                <label className="flex items-start gap-3 cursor-pointer p-3 bg-navy-50/50 rounded border border-navy-100">
                  <input
                    type="checkbox"
                    checked={isAgreed}
                    onChange={(e) => setIsAgreed(e.target.checked)}
                    className="mt-0.5 w-4 h-4 text-navy-800 focus:ring-navy-700 rounded border-gray-300 cursor-pointer"
                  />
                  <span className="text-xs font-semibold text-navy-950 leading-relaxed">
                    I confirm that I have read and agree to all examination rules and regulations.
                  </span>
                </label>
              </div>

              {/* Start Button */}
              <div className="pt-2 flex justify-end">
                <button
                  disabled={!isAgreed || isStarting}
                  onClick={() => setShowModal(true)}
                  className={`py-3 px-6 rounded-md text-sm font-bold flex items-center gap-2 transition-colors ${
                    isAgreed && !isStarting
                      ? 'bg-navy-800 hover:bg-navy-900 text-white cursor-pointer shadow-md'
                      : 'bg-gray-200 text-gray-400 cursor-not-allowed border border-gray-300'
                  }`}
                >
                  <Play size={16} fill="currentColor" />
                  <span>Start Examination</span>
                </button>
              </div>
            </div>
          </>
        )}
      </main>

      {/* Confirmation Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-navy-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-gray-200 max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-navy-900 text-white px-5 py-4 flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-2">
                <Play size={16} fill="currentColor" className="text-emerald-400" />
                Confirm Start Examination
              </h3>
              <button
                disabled={isStarting}
                onClick={() => setShowModal(false)}
                className="text-navy-300 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-3">
              <p className="text-sm font-bold text-gray-900">
                Begin Ph.D. Entrance Examination for {deptName}?
              </p>
              <p className="text-xs text-gray-600 leading-relaxed">
                The <strong>3-hour (180-minute) server timer</strong> will commence immediately upon starting and cannot be paused.
              </p>
            </div>

            <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-3">
              <button
                disabled={isStarting}
                onClick={() => setShowModal(false)}
                className="px-4 py-2 text-xs font-semibold text-gray-700 bg-white border border-gray-300 hover:bg-gray-100 rounded cursor-pointer"
              >
                Cancel
              </button>
              <button
                disabled={isStarting}
                onClick={handleConfirmStart}
                className="px-5 py-2 text-xs font-bold text-white bg-navy-800 hover:bg-navy-900 rounded flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-50"
              >
                <Play size={14} fill="currentColor" />
                {isStarting ? 'Starting...' : 'Start Examination Now'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="py-4 text-center border-t border-gray-200 bg-white text-xs text-gray-500">
        Ph.D. Entrance Examination Portal | Puducherry Technological University
      </footer>
    </div>
  );
};

export default StudentInstructions;
