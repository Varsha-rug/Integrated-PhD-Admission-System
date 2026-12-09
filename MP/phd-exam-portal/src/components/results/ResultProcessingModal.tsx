import React, { useState } from 'react';
import type { ResultProcessingRecord } from '../../types';
import StatusBadge from '../ui/StatusBadge';
import Button from '../ui/Button';
import {
  X,
  CheckCircle2,
  Award,
  ShieldCheck,
  Calculator,
  FileSpreadsheet,
  CheckSquare,
} from 'lucide-react';

interface ResultProcessingModalProps {
  isOpen: boolean;
  record: ResultProcessingRecord | null;
  onClose: () => void;
  onProcessResult: (record: ResultProcessingRecord) => void;
  onFinalizeResult: (record: ResultProcessingRecord) => void;
}

const ResultProcessingModal: React.FC<ResultProcessingModalProps> = ({
  isOpen,
  record,
  onClose,
  onProcessResult,
  onFinalizeResult,
}) => {
  if (!isOpen || !record) return null;

  // Confirmation Modals State
  const [showProcessConfirm, setShowProcessConfirm] = useState(false);
  const [showFinalizeConfirm, setShowFinalizeConfirm] = useState(false);

  const isVerified = record.evaluationStatus === 'Verified';
  const isProcessed = record.processingStatus === 'Processed';
  const isFinalized = record.processingStatus === 'Ready for Publishing' || record.processingStatus === 'Published';

  const marksDisplay = record.marksObtained !== null ? `${record.marksObtained} / ${record.maxMarks}` : '—';
  const percentageDisplay = record.percentage !== null ? `${record.percentage}%` : '—';

  // Handlers
  const handleConfirmProcess = () => {
    setShowProcessConfirm(false);
    const updated: ResultProcessingRecord = {
      ...record,
      processingStatus: 'Processed',
      processedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    onProcessResult(updated);
  };

  const handleConfirmFinalize = () => {
    setShowFinalizeConfirm(false);
    const updated: ResultProcessingRecord = {
      ...record,
      processingStatus: 'Ready for Publishing',
      finalizedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    onFinalizeResult(updated);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-navy-950/60 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 select-none">
      <div className="bg-white rounded-lg shadow-2xl border border-gray-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        
        {/* Modal Header */}
        <div className="px-6 py-4 bg-navy-900 text-white flex items-center justify-between shrink-0 border-b border-navy-800">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-base font-bold tracking-wide uppercase flex items-center gap-2">
                <FileSpreadsheet size={18} className="text-blue-400" />
                Result Processing Details
              </h2>
              <span className="text-xs bg-navy-800 text-white px-2.5 py-0.5 rounded font-mono font-bold border border-navy-700">
                {record.candidateAppId}
              </span>
            </div>
            <p className="text-xs text-navy-300 mt-0.5">
              Ph.D. Entrance Examination — Official Result Processing & Record Consolidation
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-navy-300 hover:text-white p-1 rounded-md transition-colors cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Status Notification Banner */}
        {isFinalized && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-6 py-3 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 text-emerald-800">
              <CheckCircle2 size={18} className="text-emerald-600" />
              <span className="text-xs font-bold uppercase tracking-wider">✓ Result Finalized</span>
              <span className="text-xs text-emerald-700 font-medium">— Ready for Publishing</span>
            </div>
            <span className="text-xs font-bold text-emerald-800 bg-emerald-100 px-3 py-1 rounded border border-emerald-200 font-mono">
              Ready for Publishing
            </span>
          </div>
        )}

        {isProcessed && !isFinalized && (
          <div className="bg-indigo-50 border-b border-indigo-200 px-6 py-3 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 text-indigo-900">
              <Award size={18} className="text-indigo-600" />
              <span className="text-xs font-bold uppercase tracking-wider">✓ Result Processed Successfully</span>
              <span className="text-xs text-indigo-700 font-medium">— Awaiting Admin Finalization</span>
            </div>
            <span className="text-xs font-bold text-indigo-800 bg-indigo-100 px-3 py-1 rounded border border-indigo-200">
              Status: Processed
            </span>
          </div>
        )}

        {/* Modal Scrollable Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 bg-gray-50/50">

          {/* SECTION 1: Candidate & Examination Information */}
          <div className="card p-5 bg-white border border-gray-200">
            <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-2">
              <CheckSquare size={14} className="text-navy-700" />
              Section 1: Candidate & Examination Information
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <p className="text-gray-500 mb-0.5">Candidate / Application ID</p>
                <p className="font-bold text-navy-950 font-mono text-sm">{record.candidateAppId}</p>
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
                <p className="text-gray-500 mb-0.5">Academic Year</p>
                <p className="font-mono text-gray-800 font-semibold">{record.academicYear}</p>
              </div>
              <div>
                <p className="text-gray-500 mb-0.5">Submission Status</p>
                <StatusBadge status={record.submissionStatus} />
              </div>
              <div>
                <p className="text-gray-500 mb-0.5">Submitted At</p>
                <p className="font-mono text-gray-700">{record.submittedAt}</p>
              </div>
              <div>
                <p className="text-gray-500 mb-0.5">Evaluation Status</p>
                <StatusBadge status={record.evaluationStatus} />
              </div>
              <div>
                <p className="text-gray-500 mb-0.5">Processing Status</p>
                <StatusBadge status={record.processingStatus} />
              </div>
            </div>
          </div>

          {/* SECTION 2: Verified Evaluation Summary & Reference */}
          <div className="card p-5 bg-white border border-gray-200">
            <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-2">
              <ShieldCheck size={14} className="text-emerald-700" />
              Section 2: Evaluation Verification Reference
            </h3>
            <div className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-emerald-950 text-sm">Evaluation Status:</span>
                  <span className="bg-emerald-100 text-emerald-900 font-bold px-2.5 py-0.5 rounded border border-emerald-200">
                    ✓ Verified Evaluation
                  </span>
                </div>
                <p className="text-emerald-800 font-medium">
                  Verified Evaluation: <strong className="text-emerald-950">Available</strong>
                </p>
                <p className="text-emerald-700 text-[11px] italic font-semibold">
                  "Based on Verified Evaluation — Certified for Result Processing"
                </p>
              </div>
              <div className="text-right border-t sm:border-t-0 sm:border-l border-emerald-200 pt-2 sm:pt-0 sm:pl-4 space-y-1 text-emerald-900 font-mono">
                <p><span className="text-emerald-700 font-sans">Verified At:</span> {record.verifiedAt || '12 September 2026, 12:30 PM'}</p>
                <p><span className="text-emerald-700 font-sans">Verified By:</span> {record.verifiedBy || 'Administrator'}</p>
              </div>
            </div>
          </div>

          {/* SECTION 3: Result Calculation & Score Summary */}
          <div className="card p-5 bg-white border border-gray-200">
            <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-2">
              <Calculator size={14} className="text-blue-700" />
              Section 3: Examination Result Summary & Calculation
            </h3>

            <div className="p-4 bg-navy-950 text-white rounded-lg mb-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-center">
              <div className="p-3 bg-navy-900/80 rounded border border-navy-800">
                <p className="text-xs text-navy-300 mb-1">Maximum Marks</p>
                <p className="text-2xl font-bold font-mono text-white">{record.maxMarks}</p>
              </div>
              <div className="p-3 bg-navy-900/80 rounded border border-navy-800">
                <p className="text-xs text-navy-300 mb-1">Marks Obtained</p>
                <p className="text-2xl font-bold font-mono text-emerald-400">{marksDisplay}</p>
              </div>
              <div className="p-3 bg-navy-900/80 rounded border border-navy-800">
                <p className="text-xs text-navy-300 mb-1">Official Percentage</p>
                <p className="text-2xl font-bold font-mono text-blue-300">{percentageDisplay}</p>
              </div>
            </div>

            {record.marksObtained !== null && (
              <div className="p-3 bg-gray-50 border border-gray-200 rounded text-xs flex items-center justify-between font-mono text-gray-700">
                <span>Calculation Formula:</span>
                <span className="font-bold text-navy-900 bg-white px-3 py-1 rounded border border-gray-200">
                  ({record.marksObtained} / {record.maxMarks}) × 100 = {record.percentage}%
                </span>
              </div>
            )}
          </div>

          {/* SECTION 4: Processing Status Summary */}
          <div className="card p-5 bg-white border border-gray-200">
            <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 flex items-center gap-2">
              <Award size={14} className="text-indigo-700" />
              Section 4: Processing Workflow Status
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-2.5 bg-gray-50 rounded border border-gray-200">
                <span className="text-gray-500 block text-[11px]">Evaluation Status</span>
                <span className="font-bold text-gray-900">{record.evaluationStatus}</span>
              </div>
              <div className="p-2.5 bg-gray-50 rounded border border-gray-200">
                <span className="text-gray-500 block text-[11px]">Current Processing Status</span>
                <span className="font-bold text-navy-900">{record.processingStatus}</span>
              </div>
              <div className="p-2.5 bg-gray-50 rounded border border-gray-200 col-span-2 sm:col-span-1">
                <span className="text-gray-500 block text-[11px]">Publishing Readiness</span>
                <span className={`font-bold ${isFinalized ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {isFinalized ? 'Ready for Publishing' : 'Processing Pending'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer / SECTION 5: Administrative Actions */}
        <div className="px-6 py-4 bg-white border-t border-gray-200 flex items-center justify-between gap-3 shrink-0">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>

          <div className="flex items-center gap-2">
            {!isProcessed && !isFinalized && isVerified && (
              <Button
                variant="primary"
                size="sm"
                icon={FileSpreadsheet}
                onClick={() => setShowProcessConfirm(true)}
              >
                Process Result
              </Button>
            )}

            {isProcessed && !isFinalized && (
              <span className="text-xs font-bold text-indigo-800 bg-indigo-50 px-3.5 py-2 rounded border border-indigo-200 flex items-center gap-2">
                <CheckCircle2 size={16} className="text-indigo-600" />
                <span>
                  <strong>✓ Result Processed</strong> — Score: {marksDisplay} ({percentageDisplay})
                </span>
              </span>
            )}

            {isFinalized && (
              <span className="text-xs font-bold text-emerald-800 bg-emerald-50 px-3.5 py-2 rounded border border-emerald-200 flex items-center gap-2">
                <CheckCircle2 size={16} className="text-emerald-600" />
                <span>
                  <strong>✓ Result Finalized</strong> — Ready for Publishing
                </span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* PROCESS RESULT CONFIRMATION MODAL */}
      {showProcessConfirm && (
        <div className="fixed inset-0 z-60 bg-navy-950/70 backdrop-blur-xs flex items-center justify-center p-4 select-none">
          <div className="bg-white rounded-lg shadow-2xl border border-gray-200 max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-navy-900 text-white px-5 py-4 flex items-center justify-between border-b border-navy-800">
              <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-2">
                <FileSpreadsheet size={18} className="text-blue-400" />
                Process Result?
              </h3>
              <button onClick={() => setShowProcessConfirm(false)} className="text-navy-300 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-3">
              <p className="text-xs text-gray-700 leading-relaxed font-medium">
                This will create the official result record using the verified examination evaluation.
              </p>
              <div className="p-3 bg-navy-50 rounded border border-navy-100 text-xs text-navy-900 font-mono">
                Candidate: {record.candidateAppId} | Verified Score: {marksDisplay} ({percentageDisplay})
              </div>
            </div>

            <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-3">
              <Button variant="secondary" size="sm" onClick={() => setShowProcessConfirm(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" icon={FileSpreadsheet} onClick={handleConfirmProcess}>
                Process Result
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* FINALIZE RESULT CONFIRMATION MODAL */}
      {showFinalizeConfirm && (
        <div className="fixed inset-0 z-60 bg-navy-950/70 backdrop-blur-xs flex items-center justify-center p-4 select-none">
          <div className="bg-white rounded-lg shadow-2xl border border-gray-200 max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-emerald-900 text-white px-5 py-4 flex items-center justify-between border-b border-emerald-800">
              <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-2">
                <Award size={18} className="text-emerald-300" />
                Finalize Result?
              </h3>
              <button onClick={() => setShowFinalizeConfirm(false)} className="text-emerald-300 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-3">
              <p className="text-xs text-gray-700 leading-relaxed font-medium">
                Please review the processed marks and percentage before finalizing the result.
              </p>
              <div className="p-3 bg-emerald-50 rounded border border-emerald-200 text-xs text-emerald-900 font-mono font-semibold">
                Candidate: {record.candidateAppId} | Official Score: {marksDisplay} ({percentageDisplay})
              </div>
            </div>

            <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-3">
              <Button variant="secondary" size="sm" onClick={() => setShowFinalizeConfirm(false)}>
                Cancel
              </Button>
              <Button variant="success" size="sm" icon={CheckCircle2} onClick={handleConfirmFinalize}>
                Finalize Result
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ResultProcessingModal;
