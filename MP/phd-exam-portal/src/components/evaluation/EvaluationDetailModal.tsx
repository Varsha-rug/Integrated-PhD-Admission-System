import React, { useState, useEffect } from 'react';
import type { CandidateEvaluationRecord, QuestionEvaluationItem } from '../../types';
import StatusBadge from '../ui/StatusBadge';
import Button from '../ui/Button';
import { calculateRecordScore } from '../../data/mockEvaluationData';
import { resultApi } from '../../services/api';
import {
  X,
  CheckCircle2,
  Save,
  Award,
  AlertCircle,
  HelpCircle,
  ShieldCheck,
  CheckSquare,
} from 'lucide-react';

interface EvaluationDetailModalProps {
  isOpen: boolean;
  record: CandidateEvaluationRecord | null;
  onClose: () => void;
  onSave: (updatedRecord: CandidateEvaluationRecord) => void;
  onFinalize: (updatedRecord: CandidateEvaluationRecord) => void;
  onVerify: (updatedRecord: CandidateEvaluationRecord) => void;
}

const EvaluationDetailModal: React.FC<EvaluationDetailModalProps> = ({
  isOpen,
  record,
  onClose,
  onSave,
  onFinalize,
  onVerify,
}) => {
  if (!isOpen || !record) return null;

  const [questions, setQuestions] = useState<QuestionEvaluationItem[]>(record.questions || []);
  const [evaluatorNotes, setEvaluatorNotes] = useState<string>(record.evaluatorNotes || '');
  const [isLoadingDetails, setIsLoadingDetails] = useState<boolean>(false);

  // Confirmation modal states
  const [showFinalizeConfirm, setShowFinalizeConfirm] = useState(false);
  const [showVerifyConfirm, setShowVerifyConfirm] = useState(false);

  useEffect(() => {
    if (!record) return;

    const mapQuestions = (rawQuestions: any[]): QuestionEvaluationItem[] =>
      rawQuestions.map((e: any, qIdx: number) => {
        const qNo = e.questionNumber || qIdx + 1;

        const rawSection = e.section || '';
        const isSecA =
          rawSection === 'SECTION_A' ||
          rawSection === 'A' ||
          rawSection.includes('SECTION_A') ||
          (e.marks || e.maxMarks) === 1 ||
          qNo <= 50;
        const sectionKey = isSecA ? 'A' : 'B';
        const penalty = isSecA ? 1 : 2;

        const maxMarks =
          e.marks !== undefined ? e.marks :
          e.maxMarks !== undefined ? e.maxMarks :
          (isSecA ? 1 : 2);

        const candidateAns = e.candidateAnswer || '';
        const dbStatus = (e.status || '').toUpperCase();
        const isUnanswered =
          dbStatus === 'UNANSWERED' ||
          e.unanswered === true ||
          !candidateAns ||
          candidateAns === 'Unanswered';
        const isCorrect =
          dbStatus === 'CORRECT' ||
          e.isCorrect === true ||
          (!isUnanswered && candidateAns && candidateAns === e.correctAnswer);

        const awardedMarks =
          e.awardedMarks !== undefined ? e.awardedMarks :
          e.score !== undefined ? e.score :
          (isCorrect ? maxMarks : (isUnanswered ? 0 : -penalty));

        const frontendStatus: 'Correct' | 'Incorrect' | 'Unanswered' =
          isUnanswered ? 'Unanswered' : isCorrect ? 'Correct' : 'Incorrect';

        return {
          id: qIdx + 1,
          questionNumber: qNo,
          section: sectionKey,
          sectionName: e.sectionName || (isSecA ? 'English & Analytical Skills' : 'Discipline-Specific'),
          questionText: e.questionText || `Question ${qNo}`,
          candidateAnswer: isUnanswered ? '' : candidateAns,
          correctAnswer: e.correctAnswer || '',
          maxMarks,
          awardedMarks,
          status: frontendStatus,
        };
      });

    if (record.questions && record.questions.length >= 100) {
      setQuestions(mapQuestions(record.questions));
      setEvaluatorNotes(record.evaluatorNotes || '');
    } else if (record.id) {
      setIsLoadingDetails(true);
      resultApi.getEvaluationDetails(record.id)
        .then((res) => {
          if (res && res.success && res.data) {
            const evalData = res.data.evaluation || res.data;
            const rawQuestions = evalData.breakdown || evalData.questions || evalData.evaluations || [];
            if (rawQuestions.length > 0) {
              setQuestions(mapQuestions(rawQuestions));
            }
            if (evalData.evaluatorNotes) {
              setEvaluatorNotes(evalData.evaluatorNotes);
            }
          }
        })
        .catch((err) => console.warn('Error fetching evaluation details in modal:', err))
        .finally(() => setIsLoadingDetails(false));
    } else {
      setQuestions(mapQuestions(record.questions || []));
      setEvaluatorNotes(record.evaluatorNotes || '');
    }
  }, [record]);

  // Compute live score based on questions
  const liveStats = calculateRecordScore(questions);

  const isVerified = record.evaluationStatus === 'Verified';
  const isEvaluated = record.evaluationStatus === 'Evaluated' || isVerified;
  const isDataComplete = questions.length === 100 && liveStats.maxMarks === 150;

  // Validation function for marks
  const validateMarks = (): boolean => {
    if (liveStats.marksObtained < -150 || liveStats.marksObtained > 150) {
      alert(`Invalid score: Total marks (${liveStats.marksObtained}) must be between -150 and 150.`);
      return false;
    }
    const hasInvalid = questions.some((q) => {
      const isSecA = q.section === 'A' || q.questionNumber <= 50 || q.maxMarks === 1;
      const minAllowed = isSecA ? -1 : -2;
      return q.awardedMarks < minAllowed || q.awardedMarks > (q.maxMarks || 2);
    });
    if (hasInvalid) {
      alert('Invalid question marks detected: Each question mark must be between its negative penalty and its maximum allotted mark.');
      return false;
    }
    return true;
  };

  // Handlers
  const handleSaveDraft = () => {
    if (!validateMarks()) return;
    const updated: CandidateEvaluationRecord = {
      ...record,
      questions,
      evaluatorNotes,
      totalQuestions: liveStats.totalQuestions,
      attemptedQuestions: liveStats.attemptedQuestions,
      correctAnswers: liveStats.correctAnswers,
      incorrectAnswers: liveStats.incorrectAnswers,
      unansweredQuestions: liveStats.unansweredQuestions,
      maxMarks: liveStats.maxMarks,
      evaluationStatus: record.evaluationStatus === 'Pending' ? 'In Progress' : record.evaluationStatus,
    };
    onSave(updated);
  };

  const handleConfirmFinalize = () => {
    if (!validateMarks()) return;
    if (!isDataComplete) {
      alert('Cannot finalize evaluation: All 100 questions and full 150 marks evaluation data are required.');
      return;
    }
    setShowFinalizeConfirm(false);
    const updated: CandidateEvaluationRecord = {
      ...record,
      questions,
      evaluatorNotes,
      totalQuestions: liveStats.totalQuestions,
      attemptedQuestions: liveStats.attemptedQuestions,
      correctAnswers: liveStats.correctAnswers,
      incorrectAnswers: liveStats.incorrectAnswers,
      unansweredQuestions: liveStats.unansweredQuestions,
      maxMarks: liveStats.maxMarks,
      marksObtained: liveStats.marksObtained,
      percentage: liveStats.percentage,
      evaluationStatus: 'Verified',
      verificationStatus: 'Verified',
    };
    onFinalize(updated);
  };

  const handleConfirmVerify = () => {
    if (!validateMarks()) return;
    if (!isDataComplete) {
      alert('Cannot verify evaluation: All 100 questions and full 150 marks evaluation data are required.');
      return;
    }
    setShowVerifyConfirm(false);
    const updated: CandidateEvaluationRecord = {
      ...record,
      questions,
      evaluatorNotes,
      totalQuestions: liveStats.totalQuestions,
      attemptedQuestions: liveStats.attemptedQuestions,
      correctAnswers: liveStats.correctAnswers,
      incorrectAnswers: liveStats.incorrectAnswers,
      unansweredQuestions: liveStats.unansweredQuestions,
      maxMarks: liveStats.maxMarks,
      marksObtained: liveStats.marksObtained,
      percentage: liveStats.percentage,
      evaluationStatus: 'Verified',
      verificationStatus: 'Verified',
    };
    onVerify(updated);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-navy-950/60 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6">
      <div className="bg-white rounded-lg shadow-xl border border-gray-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="px-6 py-4 bg-navy-900 text-white flex items-center justify-between shrink-0 border-b border-navy-800">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-base font-bold tracking-wide uppercase">Evaluation Details</h2>
              <span className="text-xs bg-navy-800 text-white px-2.5 py-0.5 rounded font-mono font-bold border border-navy-700">
                {record.candidateAppId}
              </span>
            </div>
            <p className="text-xs text-navy-300 mt-0.5">
              Ph.D. Entrance Examination — Candidate Response Sheet & Evaluator Interface
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-navy-300 hover:text-white p-1 rounded-md transition-colors cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Status Notification Banners */}
        {isVerified && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-6 py-3 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 text-emerald-800">
              <CheckCircle2 size={18} className="text-emerald-600" />
              <span className="text-xs font-bold uppercase tracking-wider">✓ Evaluation Verified</span>
              <span className="text-xs text-emerald-700 font-medium">— Ready for Result Processing</span>
            </div>
            <span className="text-xs font-bold text-emerald-800 bg-emerald-100 px-3 py-1 rounded border border-emerald-200">
              Verified & Certified
            </span>
          </div>
        )}

        {record.evaluationStatus === 'Evaluated' && !isVerified && (
          <div className="bg-indigo-50 border-b border-indigo-200 px-6 py-3 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 text-indigo-900">
              <Award size={18} className="text-indigo-600" />
              <span className="text-xs font-bold uppercase tracking-wider">✓ Evaluation Finalized</span>
              <span className="text-xs text-indigo-700 font-medium">— Awaiting Senior Verification</span>
            </div>
            <span className="text-xs font-bold text-indigo-800 bg-indigo-100 px-3 py-1 rounded border border-indigo-200">
              Status: Evaluated
            </span>
          </div>
        )}

        {/* Modal Scrollable Content Area */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 bg-gray-50/50">
          {/* Candidate & Examination Metadata Header Card */}
          <div className="card p-5 bg-white border border-gray-200 grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
            <div>
              <p className="text-gray-500 mb-0.5">Candidate / Application ID</p>
              <p className="font-bold text-gray-900 font-mono text-sm">{record.candidateAppId}</p>
            </div>
            <div>
              <p className="text-gray-500 mb-0.5">Department / Programme</p>
              <p className="font-semibold text-gray-900">{record.departmentName}</p>
            </div>
            <div>
              <p className="text-gray-500 mb-0.5">Examination</p>
              <p className="font-medium text-gray-800">{record.examination}</p>
            </div>
            <div>
              <p className="text-gray-500 mb-0.5">Submission Status</p>
              <StatusBadge status={record.submissionStatus} />
            </div>
            <div>
              <p className="text-gray-500 mb-0.5">Submitted At</p>
              <p className="font-mono text-gray-700">{record.submittedAt || 'Submitted'}</p>
            </div>
            <div>
              <p className="text-gray-500 mb-0.5">Exam Duration</p>
              <p className="font-medium text-gray-800">{record.examDuration || '3 Hours'}</p>
            </div>
            <div>
              <p className="text-gray-500 mb-0.5">Evaluation Scheme</p>
              <p className="font-medium text-gray-800">100 MCQs / 150 Marks</p>
            </div>
            <div>
              <p className="text-gray-500 mb-0.5">Evaluation Status</p>
              <StatusBadge status={record.evaluationStatus} />
            </div>
          </div>

          {/* Evaluation Progress Card */}
          <div className="card p-5 bg-white border border-gray-200">
            <div className="flex items-center justify-between mb-3 border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center gap-2">
                  <CheckSquare size={16} className="text-navy-700" />
                  Evaluation Progress
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  {liveStats.attemptedQuestions} / {liveStats.totalQuestions} Questions Answered & Evaluated
                </p>
              </div>

              <div className="text-right">
                <span className="text-xs text-gray-500 block">Marks Awarded</span>
                <span className="text-base font-bold text-navy-950 font-mono">
                  {liveStats.marksObtained} / {liveStats.maxMarks}
                  <span className="text-xs text-emerald-700 font-bold ml-2">
                    ({liveStats.percentage}%)
                  </span>
                </span>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="w-full bg-gray-100 rounded-full h-2.5 overflow-hidden border border-gray-200 mb-4">
              <div
                className="bg-navy-800 h-full transition-all duration-300 rounded-full"
                style={{ width: `${liveStats.totalQuestions > 0 ? Math.min(100, Math.round((liveStats.attemptedQuestions / liveStats.totalQuestions) * 100)) : 0}%` }}
              />
            </div>

            {/* Metrics Breakdown Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-center">
              <div className="p-2.5 bg-gray-50 rounded border border-gray-100">
                <p className="text-[11px] text-gray-500 mb-0.5">Total Questions</p>
                <p className="text-sm font-bold text-gray-900 font-mono">{liveStats.totalQuestions}</p>
              </div>
              <div className="p-2.5 bg-blue-50/50 rounded border border-blue-100">
                <p className="text-[11px] text-blue-700 mb-0.5">Attempted</p>
                <p className="text-sm font-bold text-blue-900 font-mono">{liveStats.attemptedQuestions}</p>
              </div>
              <div className="p-2.5 bg-emerald-50/50 rounded border border-emerald-100">
                <p className="text-[11px] text-emerald-700 mb-0.5">Correct</p>
                <p className="text-sm font-bold text-emerald-900 font-mono">{liveStats.correctAnswers}</p>
              </div>
              <div className="p-2.5 bg-rose-50/50 rounded border border-rose-100">
                <p className="text-[11px] text-rose-700 mb-0.5">Incorrect</p>
                <p className="text-sm font-bold text-rose-900 font-mono">{liveStats.incorrectAnswers}</p>
              </div>
              <div className="p-2.5 bg-navy-50 rounded border border-navy-100">
                <p className="text-[11px] text-navy-700 mb-0.5">Max Marks</p>
                <p className="text-sm font-bold text-navy-950 font-mono">{liveStats.maxMarks}</p>
              </div>
              <div className="p-2.5 bg-emerald-100/60 rounded border border-emerald-200">
                <p className="text-[11px] text-emerald-800 mb-0.5 font-bold">Percentage</p>
                <p className="text-sm font-bold text-emerald-950 font-mono">{liveStats.percentage}%</p>
              </div>
            </div>
          </div>

          {/* Question-Wise Evaluation Table */}
          <div className="card overflow-hidden">
            <div className="px-5 py-3.5 bg-navy-900 text-white flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider">
                  Question-Wise Evaluation ({questions.length} MCQs)
                </h3>
                <p className="text-[11px] text-navy-300 mt-0.5">
                  Section A: Q1–50 (50 × 1 Mark) | Section B: Q51–100 (50 × 2 Marks)
                </p>
              </div>
              <span className="text-xs text-navy-200 font-mono font-bold bg-navy-800 px-2.5 py-1 rounded border border-navy-700">
                150 Max Marks
              </span>
            </div>

            <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="sticky top-0 z-10 bg-gray-100 border-b border-gray-200 text-gray-700 uppercase tracking-wider font-bold shadow-xs">
                  <tr>
                    <th className="px-3 py-2.5 text-left w-12">Q.No</th>
                    <th className="px-3 py-2.5 text-center w-24">Section</th>
                    <th className="px-4 py-2.5 text-left">Question Text</th>
                    <th className="px-3 py-2.5 text-center w-28">Candidate Answer</th>
                    <th className="px-3 py-2.5 text-center w-28">Correct Answer</th>
                    <th className="px-3 py-2.5 text-center w-20">Max Marks</th>
                    <th className="px-3 py-2.5 text-center w-20">Awarded Marks</th>
                    <th className="px-3 py-2.5 text-center w-28">Evaluation Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {questions.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-gray-500 font-medium">
                        {isLoadingDetails ? 'Loading candidate responses and evaluation...' : 'No question responses found for this candidate attempt.'}
                      </td>
                    </tr>
                  ) : (
                    questions.map((q) => {
                      const isCorrect = q.status === 'Correct';
                      const isUnanswered = q.status === 'Unanswered';
                      const sectionLetter = q.section || (q.questionNumber <= 50 ? 'A' : 'B');
                      const sectionBadgeColor = sectionLetter === 'A'
                        ? 'bg-blue-50 text-blue-700 border-blue-200'
                        : 'bg-purple-50 text-purple-700 border-purple-200';

                      return (
                        <tr key={q.id || q.questionNumber} className="hover:bg-gray-50 transition-colors">
                          <td className="px-3 py-2.5 font-mono font-bold text-gray-500">{q.questionNumber}</td>
                          <td className="px-3 py-2.5 text-center">
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${sectionBadgeColor}`}>
                              Sec {sectionLetter} ({sectionLetter === 'A' ? '1M' : '2M'})
                            </span>
                          </td>
                          <td className="px-4 py-2.5 font-medium text-gray-900 leading-snug">{q.questionText}</td>
                          <td className="px-3 py-2.5 text-center">
                            <span className={`font-mono font-bold px-2 py-0.5 rounded text-[11px] inline-block ${
                              isCorrect
                                ? 'bg-emerald-100 text-emerald-900'
                                : isUnanswered
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-rose-100 text-rose-900'
                            }`}>
                              {isUnanswered ? 'Unanswered' : (q.candidateAnswer.startsWith('Option') ? q.candidateAnswer : `Option ${q.candidateAnswer}`)}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            <span className="font-mono font-bold bg-navy-100 text-navy-950 px-2 py-0.5 rounded text-[11px] inline-block border border-navy-200">
                              {q.correctAnswer.startsWith('Option') ? q.correctAnswer : `Option ${q.correctAnswer}`}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-center font-mono font-semibold text-gray-700">{q.maxMarks}</td>
                          <td className="px-3 py-2.5 text-center font-mono font-bold text-gray-900">{q.awardedMarks}</td>
                          <td className="px-3 py-2.5 text-center">
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-[10px] font-bold rounded-full border ${
                              isCorrect
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : isUnanswered
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}>
                              {isCorrect && <CheckCircle2 size={11} />}
                              {isUnanswered && <HelpCircle size={11} />}
                              {!isCorrect && !isUnanswered && <AlertCircle size={11} />}
                              {q.status}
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

          {/* Evaluator Notes / Remarks */}
          <div className="card p-4 bg-white border border-gray-200">
            <label className="block text-xs font-bold text-gray-700 mb-1">
              Evaluator / Audit Notes (Optional)
            </label>
            <textarea
              disabled={isVerified}
              rows={2}
              value={evaluatorNotes}
              onChange={(e) => setEvaluatorNotes(e.target.value)}
              placeholder="Enter optional remarks or compliance verification notes..."
              className="w-full text-xs p-2.5 border border-gray-300 rounded focus:ring-1 focus:ring-navy-700 disabled:bg-gray-100 disabled:text-gray-500"
            />
          </div>
        </div>

        {/* Modal Footer Actions */}
        <div className="px-6 py-4 bg-white border-t border-gray-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>

          <div className="flex flex-wrap items-center gap-2">
            {!isVerified && (
              <>
                <Button variant="secondary" size="sm" icon={Save} onClick={handleSaveDraft}>
                  Save Draft Evaluation
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  icon={Award}
                  disabled={!isDataComplete}
                  title={!isDataComplete ? 'All 100 questions must be evaluated to finalize' : ''}
                  onClick={() => setShowFinalizeConfirm(true)}
                >
                  Finalize Evaluation
                </Button>
              </>
            )}

            {isEvaluated && !isVerified && (
              <Button
                variant="success"
                size="sm"
                icon={CheckCircle2}
                disabled={!isDataComplete}
                title={!isDataComplete ? 'All 100 questions must be evaluated to verify' : ''}
                onClick={() => setShowVerifyConfirm(true)}
              >
                Verify Evaluation
              </Button>
            )}

            {isVerified && (
              <span className="text-xs font-bold text-emerald-800 bg-emerald-50 px-3 py-2 rounded border border-emerald-200 flex items-center gap-2">
                <CheckCircle2 size={16} className="text-emerald-600" />
                <span>
                  <strong>✓ Evaluation Verified</strong> — Ready for Result Processing
                </span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* FINALIZE CONFIRMATION MODAL */}
      {showFinalizeConfirm && (
        <div className="fixed inset-0 z-60 bg-navy-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-2xl border border-gray-200 max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-navy-900 text-white px-5 py-4 flex items-center justify-between border-b border-navy-800">
              <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-2">
                <Award size={18} className="text-amber-400" />
                Finalize Evaluation?
              </h3>
              <button onClick={() => setShowFinalizeConfirm(false)} className="text-navy-300 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-3">
              <p className="text-xs text-gray-700 leading-relaxed font-medium">
                Please ensure that all submitted responses and awarded marks have been reviewed before finalizing this evaluation.
              </p>
              <div className="p-3 bg-navy-50 rounded border border-navy-100 text-xs text-navy-900 font-mono">
                Candidate: {record.candidateAppId} | Score: {liveStats.marksObtained}/{liveStats.maxMarks} ({liveStats.percentage}%)
              </div>
            </div>

            <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-3">
              <Button variant="secondary" size="sm" onClick={() => setShowFinalizeConfirm(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" icon={Award} onClick={handleConfirmFinalize}>
                Finalize Evaluation
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* VERIFY CONFIRMATION MODAL */}
      {showVerifyConfirm && (
        <div className="fixed inset-0 z-60 bg-navy-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-2xl border border-gray-200 max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-emerald-900 text-white px-5 py-4 flex items-center justify-between border-b border-emerald-800">
              <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-2">
                <ShieldCheck size={18} className="text-emerald-300" />
                Verify Evaluation?
              </h3>
              <button onClick={() => setShowVerifyConfirm(false)} className="text-emerald-300 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-3">
              <p className="text-xs text-gray-700 leading-relaxed font-medium">
                Please confirm that the evaluation and awarded marks have been reviewed and verified.
              </p>
              <div className="p-3 bg-emerald-50 rounded border border-emerald-200 text-xs text-emerald-900 font-mono font-semibold">
                Candidate: {record.candidateAppId} | Certified Score: {liveStats.marksObtained}/{liveStats.maxMarks} ({liveStats.percentage}%)
              </div>
            </div>

            <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-3">
              <Button variant="secondary" size="sm" onClick={() => setShowVerifyConfirm(false)}>
                Cancel
              </Button>
              <Button variant="success" size="sm" icon={CheckCircle2} onClick={handleConfirmVerify}>
                Verify Evaluation
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default EvaluationDetailModal;
