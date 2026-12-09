import React from 'react';
import type { ResultProcessingRecord } from '../../types';
import Button from '../ui/Button';
import { generateConsolidatedResultPDF } from '../../utils/pdfGenerator';
import {
  X,
  FileText,
  Download,
  GraduationCap,
} from 'lucide-react';

interface ConsolidatedResultPreviewModalProps {
  isOpen: boolean;
  records: ResultProcessingRecord[];
  onClose: () => void;
}

const ConsolidatedResultPreviewModal: React.FC<ConsolidatedResultPreviewModalProps> = ({
  isOpen,
  records,
  onClose,
}) => {
  if (!isOpen) return null;

  // Filter only finalized or published records and sort descending by marks
  const finalizedRecords = records.filter(
    (r) => r.processingStatus === 'Ready for Publishing' || r.processingStatus === 'Published'
  ).sort((a, b) => {
    const aScore = typeof a.examinationScore150 === 'number'
      ? a.examinationScore150
      : (typeof a.marksObtained === 'number' ? a.marksObtained : (typeof a.convertedScore30 === 'number' ? a.convertedScore30 * 5 : 0));
    const bScore = typeof b.examinationScore150 === 'number'
      ? b.examinationScore150
      : (typeof b.marksObtained === 'number' ? b.marksObtained : (typeof b.convertedScore30 === 'number' ? b.convertedScore30 * 5 : 0));
    if (bScore !== aScore) return bScore - aScore;
    const aRank = typeof a.departmentRank === 'number' ? a.departmentRank : 999999;
    const bRank = typeof b.departmentRank === 'number' ? b.departmentRank : 999999;
    if (aRank !== bRank) return aRank - bRank;
    return String(a.candidateAppId || '').localeCompare(String(b.candidateAppId || ''));
  });

  const handleDownloadPDF = () => {
    generateConsolidatedResultPDF(records);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-navy-950/70 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 select-none">
      <div className="bg-white rounded-lg shadow-2xl border border-gray-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        
        {/* Modal Header */}
        <div className="px-6 py-4 bg-navy-900 text-white flex items-center justify-between shrink-0 border-b border-navy-800">
          <div className="flex items-center gap-3">
            <FileText size={20} className="text-emerald-400" />
            <div>
              <h2 className="text-base font-bold tracking-wide uppercase">
                Consolidated Result Document Preview
              </h2>
              <p className="text-xs text-navy-300 mt-0.5">
                Institutional Ph.D. Entrance Examination Final Consolidated Report
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-navy-300 hover:text-white p-1 rounded-md transition-colors cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Scrollable Document Preview Container (Paper-like view) */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 bg-gray-100">
          <div className="bg-white p-8 sm:p-10 rounded shadow-md border border-gray-300 max-w-4xl mx-auto space-y-6 font-sans">
            
            {/* Document Header */}
            <div className="text-center border-b border-gray-300 pb-5 space-y-1">
              <div className="flex items-center justify-center gap-2 mb-2">
                <GraduationCap size={28} className="text-navy-900" />
              </div>
              <h1 className="text-lg font-bold tracking-wider text-navy-950 uppercase">
                UNIVERSITY PH.D. EXAMINATION BOARD
              </h1>
              <h2 className="text-sm font-bold text-navy-900 uppercase tracking-widest">
                PH.D. ENTRANCE EXAMINATION — CONSOLIDATED RESULT REPORT
              </h2>
              <p className="text-xs text-gray-600 font-mono pt-1">
                Academic Year: <strong>2026–27</strong> &nbsp;|&nbsp; Examination: <strong>Ph.D. Entrance Examination</strong>
              </p>
            </div>

            {/* Document Metadata Bar */}
            <div className="flex flex-wrap items-center justify-between bg-slate-50 p-3.5 rounded border border-slate-200 text-xs text-slate-800 font-mono">
              <div>
                <span>Total Candidates Listed: </span>
                <strong className="text-navy-900 font-bold">{finalizedRecords.length}</strong>
              </div>
              <div>
                <span>Maximum Marks: </span>
                <strong className="text-navy-900 font-bold">150</strong>
              </div>
              <div>
                <span>Result Status: </span>
                <strong className="text-emerald-700 font-bold">FINALIZED & CERTIFIED</strong>
              </div>
            </div>

            {/* Consolidated Result Table */}
            <div className="overflow-x-auto border border-gray-300 rounded">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-navy-900 text-white font-bold uppercase tracking-wider text-left border-b border-navy-800">
                    <th className="px-3 py-2.5 w-12 text-center">S.No.</th>
                    <th className="px-3 py-2.5">Candidate Name & ID</th>
                    <th className="px-4 py-2.5">Department</th>
                    <th className="px-3 py-2.5 text-center">Examination Score (Out of 150)</th>
                    <th className="px-3 py-2.5 text-center">Converted Assessment Score (Out of 30)</th>
                    <th className="px-3 py-2.5 text-center">Department-Wise Rank</th>
                    <th className="px-3 py-2.5 text-center">Result Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 bg-white font-mono text-gray-800">
                  {finalizedRecords.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-gray-500 font-sans text-xs">
                        No finalized result records are currently ready for consolidation.
                      </td>
                    </tr>
                  ) : (
                    finalizedRecords.map((r, idx) => {
                      const examScore = r.examinationScore150 ?? r.marksObtained ?? 0;
                      const convScore = r.convertedScore30 ?? Number(((examScore / 150) * 30).toFixed(2));
                      return (
                        <tr key={r.id} className="hover:bg-slate-50 transition-colors">
                          <td className="px-3 py-2.5 text-center text-gray-500 font-sans">{String(idx + 1).padStart(2, '0')}</td>
                          <td className="px-3 py-2.5">
                            <div className="font-bold text-navy-950 font-sans">{r.candidateName || r.candidateAppId}</div>
                            <div className="font-mono text-[10px] text-gray-500">{r.candidateAppId}</div>
                          </td>
                          <td className="px-4 py-2.5 font-sans font-medium text-gray-900">{r.departmentShortName || r.departmentName}</td>
                          <td className="px-3 py-2.5 text-center font-bold text-navy-950">
                            {r.marksObtained !== null ? `${examScore} / 150` : '—'}
                          </td>
                          <td className="px-3 py-2.5 text-center font-bold text-emerald-800">
                            {r.marksObtained !== null ? (
                              <span className="bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded border border-emerald-200">
                                {convScore.toFixed(2)} / 30
                              </span>
                            ) : '—'}
                          </td>
                          <td className="px-3 py-2.5 text-center font-bold text-navy-900">
                            {r.departmentRank ? (
                              <span className="bg-navy-50 text-navy-900 px-2 py-0.5 rounded border border-navy-200">
                                {r.departmentRank}
                              </span>
                            ) : '—'}
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            <span className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded uppercase tracking-wider ${
                              r.processingStatus === 'Published'
                                ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                                : 'bg-blue-100 text-blue-900 border border-blue-300'
                            }`}>
                              {r.processingStatus === 'Published' ? 'Published' : 'Finalized'}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Institutional Summary Footer */}
            <div className="border-t border-gray-300 pt-4 flex items-center justify-between text-xs text-gray-600 font-mono">
              <div className="space-y-0.5">
                <p>Result Processing Status: <span className="font-bold text-navy-900">Finalized</span></p>
                <p>Result Publication Status: <span className="font-bold text-emerald-700">Ready for Publishing</span></p>
              </div>
              <div className="text-right">
                <p className="italic text-[11px]">Generated by Ph.D. Online Examination Portal</p>
                <p className="text-[10px] text-gray-400">Official Computer-Generated Document</p>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 bg-white border-t border-gray-200 flex items-center justify-between gap-3 shrink-0">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close Preview
          </Button>

          <Button
            variant="primary"
            size="sm"
            icon={Download}
            disabled={finalizedRecords.length === 0}
            onClick={handleDownloadPDF}
          >
            Generate Consolidated Result PDF
          </Button>
        </div>
      </div>
    </div>
  );
};

export default ConsolidatedResultPreviewModal;
