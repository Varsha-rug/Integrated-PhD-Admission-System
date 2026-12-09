import React, { useState, useEffect } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { useStudent } from '../../context/StudentContext';
import { studentExamApi } from '../../services/api';
import {
  Clock,
  ChevronLeft,
  ChevronRight,
  Send,
  AlertTriangle,
  X,
  AlertCircle,
} from 'lucide-react';
import ptuLogo from '../../assets/ptu-logo.png';

const StudentExam: React.FC = () => {
  const navigate = useNavigate();
  const {
    studentSession,
    examProgress,
    saveAnswer,
    setCurrentQuestionIndex,
    nextQuestion,
    prevQuestion,
    submitExam,
  } = useStudent();

  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showTimeExpiredModal, setShowTimeExpiredModal] = useState(false);

  // Periodic check if attempt was concluded on server (e.g. admin closed session)
  useEffect(() => {
    if (!examProgress.attemptId || examProgress.attemptId === 'LOCAL-ATTEMPT') return;
    const interval = setInterval(async () => {
      try {
        const res = await studentExamApi.getAttemptStatus(examProgress.attemptId!);
        if (res.success && res.status !== 'IN_PROGRESS') {
          submitExam();
          navigate('/student/submission');
        }
      } catch (e) {
        // network warning
      }
    }, 8000);
    return () => clearInterval(interval);
  }, [examProgress.attemptId, submitExam, navigate]);

  // If exam has been submitted, redirect to submission confirmation
  if (examProgress.isSubmitted) {
    return <Navigate to="/student/submission" replace />;
  }

  // If exam hasn't started yet, redirect to instructions
  if (!examProgress.isExamStarted || examProgress.questions.length === 0) {
    return <Navigate to="/student/instructions" replace />;
  }

  // Auto-submit modal trigger when time hits 0
  useEffect(() => {
    if (examProgress.timeRemaining <= 0 && !examProgress.isSubmitted) {
      setShowTimeExpiredModal(true);
    }
  }, [examProgress.timeRemaining, examProgress.isSubmitted]);

  // Format timer seconds into HH:MM:SS
  const formatTimer = (totalSeconds: number) => {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  };

  const currentIdx = examProgress.currentQuestionIndex;
  const currentQuestion = examProgress.questions[currentIdx];
  const totalQuestions = examProgress.questions.length;
  const selectedOption = examProgress.answers[currentQuestion?.id] || '';

  // Count answered questions
  const answeredCount = Object.keys(examProgress.answers).length;
  const unansweredCount = totalQuestions - answeredCount;

  // Handle option selection
  const handleSelectOption = (optionLabel: string) => {
    saveAnswer(currentQuestion.id, optionLabel);
  };

  const handleConfirmSubmit = () => {
    submitExam();
    setShowSubmitModal(false);
    navigate('/student/submission');
  };

  const handleTimeExpiredRedirect = () => {
    submitExam();
    setShowTimeExpiredModal(false);
    navigate('/student/submission');
  };

  // Timer warnings
  const is15MinWarning = examProgress.timeRemaining > 0 && examProgress.timeRemaining <= 15 * 60 && examProgress.timeRemaining > 14 * 60 + 55;
  const is5MinWarning = examProgress.timeRemaining > 0 && examProgress.timeRemaining <= 5 * 60 && examProgress.timeRemaining > 4 * 60 + 55;
  const isTimerCritical = examProgress.timeRemaining <= 5 * 60;

  if (!studentSession || !currentQuestion) return null;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-between select-none">
      {/* 5. TOP HEADER WITH CONTINUOUS COUNTDOWN TIMER */}
      <header className="bg-navy-950 text-white py-2.5 px-6 border-b border-navy-800 shadow-md sticky top-0 z-20">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          {/* Left Portal Identity */}
          <div className="flex items-center gap-3">
            <img
              src={ptuLogo}
              alt="PTU Seal"
              className="w-9 h-11 object-contain drop-shadow-sm shrink-0"
            />
            <div>
              <h1 className="text-sm font-bold tracking-tight text-white uppercase">
                Puducherry Technological University
              </h1>
              <p className="text-xs text-navy-300 font-medium">
                Ph.D. Entrance Examination — {studentSession.department}
              </p>
            </div>
          </div>

          {/* Center Candidate Details */}
          <div className="hidden md:flex items-center gap-6 text-xs bg-navy-900 border border-navy-800 px-4 py-1.5 rounded">
            <div>
              <span className="text-navy-400 block text-[10px] font-mono">Candidate ID</span>
              <span className="font-bold font-mono text-white text-xs">{studentSession.candidateId}</span>
            </div>
            <div className="h-6 w-px bg-navy-800" />
            <div>
              <span className="text-navy-400 block text-[10px] font-mono">Department</span>
              <span className="font-semibold text-white text-xs">{studentSession.department}</span>
            </div>
          </div>

          {/* Right Countdown Timer */}
          <div className="flex items-center gap-3">
            <div className={`px-4 py-1.5 rounded border flex items-center gap-2 font-mono transition-colors ${
              isTimerCritical
                ? 'bg-rose-950 border-rose-700 text-rose-200 animate-pulse'
                : 'bg-navy-900 border-navy-700 text-white'
            }`}>
              <Clock size={16} className={isTimerCritical ? 'text-rose-400' : 'text-amber-400'} />
              <div>
                <span className="text-[9px] uppercase tracking-wider block font-sans text-navy-300">Remaining Time</span>
                <span className="text-base font-bold tracking-wider leading-none">
                  {formatTimer(examProgress.timeRemaining)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Timer Warnings */}
      {is15MinWarning && (
        <div className="bg-amber-500 text-white text-xs py-2 px-4 text-center font-bold shadow-sm">
          ⚠️ Notice: 15 minutes remaining in your examination session.
        </div>
      )}
      {is5MinWarning && (
        <div className="bg-rose-600 text-white text-xs py-2 px-4 text-center font-bold shadow-sm animate-pulse">
          ⚠️ Critical Warning: Only 5 minutes remaining! Please review and finalize your answers.
        </div>
      )}

      {/* Main Examination Work Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Left Column: Question & Options Display (3 Cols) */}
        <div className="lg:col-span-3 flex flex-col justify-between space-y-4">
          {/* Status Bar */}
          <div className="bg-white rounded-lg border border-gray-200 p-4 shadow-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
              <span className="text-xs font-bold text-navy-900 uppercase tracking-wider">
                Examination in Progress
              </span>
            </div>
            <div className="text-xs font-mono font-bold text-navy-950 bg-navy-50 px-3 py-1 rounded border border-navy-100">
              Questions Answered: <span className="text-emerald-700">{answeredCount}</span> / {totalQuestions}
            </div>
          </div>

          {/* Main Question Card */}
          <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6 flex-1 flex flex-col justify-between min-h-[380px]">
            <div>
              {/* Question Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3 mb-4">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold font-mono text-navy-900 bg-navy-100/70 border border-navy-200 px-3 py-1 rounded">
                    Question {String(currentIdx + 1).padStart(2, '0')} of {totalQuestions}
                  </span>
                  <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded border ${
                    (currentQuestion.marks === 2 || currentQuestion.section === 'SECTION_B')
                      ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                      : 'bg-blue-50 text-blue-800 border-blue-200'
                  }`}>
                    {currentQuestion.sectionName || ((currentQuestion.marks === 2 || currentQuestion.section === 'SECTION_B') ? 'Section B: Discipline-Specific' : 'Section A: English & Analytical Skills')}
                  </span>
                </div>
                <span className={`text-xs font-bold px-2.5 py-0.5 rounded border font-mono ${
                  (currentQuestion.marks === 2)
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                    : 'bg-slate-100 text-slate-800 border-slate-300'
                }`}>
                  {currentQuestion.marks === 2 ? '2 Marks' : '1 Mark'}
                </span>
              </div>

              {/* Question Text */}
              <h2 className="text-sm sm:text-base font-bold text-gray-900 leading-relaxed mb-6">
                {currentQuestion.question}
              </h2>

              {/* Options Radio List */}
              <div className="space-y-3">
                {currentQuestion.options.map((opt) => {
                  const isSelected = selectedOption === opt.label;

                  return (
                    <label
                      key={opt.label}
                      onClick={() => handleSelectOption(opt.label)}
                      className={`w-full flex items-start gap-3 p-4 rounded-lg border text-xs sm:text-sm font-medium transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-navy-50 border-navy-700 text-navy-950 shadow-xs ring-1 ring-navy-700'
                          : 'bg-white border-gray-200 text-gray-800 hover:bg-gray-50 hover:border-gray-300'
                      }`}
                    >
                      <div className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                        isSelected ? 'border-navy-800 bg-navy-800 text-white' : 'border-gray-400 bg-white'
                      }`}>
                        <span className="text-[10px] font-bold font-mono">{opt.label}</span>
                      </div>
                      <span className="flex-1 leading-relaxed">{opt.text}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Previous / Save & Next Controls */}
            <div className="pt-6 border-t border-gray-100 flex items-center justify-between gap-4 mt-6">
              <button
                disabled={currentIdx === 0}
                onClick={prevQuestion}
                className={`px-4 py-2.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition-colors ${
                  currentIdx === 0
                    ? 'bg-gray-100 text-gray-400 border border-gray-200 cursor-not-allowed'
                    : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-100 cursor-pointer'
                }`}
              >
                <ChevronLeft size={16} />
                <span>Previous</span>
              </button>

              <button
                onClick={nextQuestion}
                disabled={currentIdx === totalQuestions - 1}
                className={`px-5 py-2.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition-colors ${
                  currentIdx === totalQuestions - 1
                    ? 'bg-gray-100 text-gray-400 border border-gray-200 cursor-not-allowed'
                    : 'bg-navy-800 hover:bg-navy-900 text-white cursor-pointer shadow-sm'
                }`}
              >
                <span>Save & Next</span>
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Question Palette (1 Col) */}
        <div className="lg:col-span-1 flex flex-col space-y-4">
          <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-4 flex-1 flex flex-col justify-between">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-navy-900 border-b border-gray-100 pb-3 mb-3">
                Question Palette
              </h3>

              {/* Status Legend */}
              <div className="grid grid-cols-3 gap-2 text-[11px] mb-4 pb-3 border-b border-gray-100 text-center font-medium">
                <div className="flex flex-col items-center">
                  <span className="w-3 h-3 rounded-full bg-emerald-600 mb-1" />
                  <span className="text-emerald-800">Answered ({answeredCount})</span>
                </div>
                <div className="flex flex-col items-center">
                  <span className="w-3 h-3 rounded-full border border-gray-400 bg-white mb-1" />
                  <span className="text-gray-600">Unanswered ({unansweredCount})</span>
                </div>
                <div className="flex flex-col items-center">
                  <span className="w-3 h-3 rounded bg-navy-900 mb-1" />
                  <span className="text-navy-900 font-bold">Current</span>
                </div>
              </div>

              {/* 100 Question Numbers Grid */}
              <div className="grid grid-cols-5 gap-1.5 max-h-[420px] overflow-y-auto p-1">
                {examProgress.questions.map((q, idx) => {
                  const isCurrent = idx === currentIdx;
                  const isAnswered = Boolean(examProgress.answers[q.id]);

                  return (
                    <button
                      key={q.id}
                      onClick={() => setCurrentQuestionIndex(idx)}
                      className={`h-9 w-full rounded text-xs font-mono font-bold flex items-center justify-center transition-all cursor-pointer ${
                        isCurrent
                          ? 'bg-navy-950 text-white ring-2 ring-navy-600 ring-offset-1 z-10'
                          : isAnswered
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                          : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-100'
                      }`}
                    >
                      {String(idx + 1).padStart(2, '0')}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bottom Submit Examination Button */}
            <div className="pt-4 border-t border-gray-100 mt-4">
              <button
                onClick={() => setShowSubmitModal(true)}
                className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs uppercase tracking-wider rounded-md transition-colors shadow-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Send size={15} />
                <span>Submit Examination</span>
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* 12. SUBMIT CONFIRMATION MODAL */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 bg-navy-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-gray-200 max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-navy-900 text-white px-5 py-4 flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-2">
                <AlertCircle size={18} className="text-amber-400" />
                Submit Examination?
              </h3>
              <button onClick={() => setShowSubmitModal(false)} className="text-navy-300 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="p-3 bg-navy-50 border border-navy-100 rounded text-xs space-y-1">
                <p className="font-semibold text-navy-950">
                  Questions Answered: <strong className="text-emerald-700 font-mono text-sm">{answeredCount}</strong> out of {totalQuestions}
                </p>
                {unansweredCount > 0 && (
                  <p className="text-amber-800 font-semibold">
                    ⚠️ You have <strong className="font-mono text-sm">{unansweredCount}</strong> unanswered questions remaining.
                  </p>
                )}
              </div>

              <p className="text-xs text-gray-700 leading-relaxed">
                Are you sure you want to submit your examination? After final submission, you will <strong>not be able to modify your answers</strong> or re-enter the test session.
              </p>
            </div>

            <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-3">
              <button
                onClick={() => setShowSubmitModal(false)}
                className="px-4 py-2 text-xs font-semibold text-gray-700 bg-white border border-gray-300 hover:bg-gray-100 rounded cursor-pointer"
              >
                Continue Examination
              </button>
              <button
                onClick={handleConfirmSubmit}
                className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Send size={14} />
                Confirm & Submit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TIME EXPIRED AUTO-SUBMIT MODAL */}
      {showTimeExpiredModal && (
        <div className="fixed inset-0 z-50 bg-navy-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-gray-200 max-w-md w-full overflow-hidden">
            <div className="bg-rose-900 text-white px-5 py-4 flex items-center gap-2">
              <AlertTriangle size={20} className="text-amber-300" />
              <h3 className="text-sm font-bold uppercase tracking-wider">Time Expired</h3>
            </div>

            <div className="p-6 space-y-3">
              <p className="text-sm font-bold text-gray-900">
                Your examination session has ended.
              </p>
              <p className="text-xs text-gray-600 leading-relaxed">
                Your examination has been automatically submitted because the allotted examination time has expired. Your recorded answers have been saved.
              </p>
            </div>

            <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex justify-end">
              <button
                onClick={handleTimeExpiredRedirect}
                className="px-5 py-2 text-xs font-bold text-white bg-navy-800 hover:bg-navy-900 rounded cursor-pointer"
              >
                View Submission Receipt
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="py-3 text-center border-t border-gray-200 bg-white text-xs text-gray-500">
        Ph.D. Entrance Examination Portal | Candidate Session: {studentSession.candidateId}
      </footer>
    </div>
  );
};

export default StudentExam;
