import React from 'react';
import PageHeader from '../../components/ui/PageHeader';
import ClearedCandidatesExcelManager from '../../components/results/ClearedCandidatesExcelManager';
import {
  FileSpreadsheet,
  Award,
  ShieldCheck,
} from 'lucide-react';

export const RDEvaluation: React.FC = () => {
  return (
    <div className="p-6 lg:p-8 max-w-screen-xl space-y-7">
      <PageHeader
        title="Exam Evaluation & Cleared Candidates"
        subtitle="Automatic exam evaluation with negative marking, cleared candidates filtering (Score > 60/150), and Excel sheet download/upload operations."
        breadcrumb="Research Director → Exam Evaluation"
        showBack={true}
        onBack={() => { window.location.href = '/rd/overview'; }}
        actions={
          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline-flex px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
              Automatic Evaluation: Enabled
            </span>
            <span className="hidden sm:inline-flex px-3 py-1 rounded-full text-xs font-bold bg-navy-50 text-navy-800 border border-navy-200">
              Academic Year: 2026–2027
            </span>
          </div>
        }
      />

      {/* Evaluation & Negative Marking Information Banner */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-gradient-to-br from-navy-900 to-navy-800 text-white rounded-xl p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <h4 className="font-semibold text-sm">Negative Marking Schema</h4>
          </div>
          <div className="text-xs text-navy-200 space-y-1">
            <p>• <span className="text-white font-medium">Section A (Q1–50):</span> +1 Mark Correct, -1 Mark Wrong</p>
            <p>• <span className="text-white font-medium">Section B (Q51–100):</span> +2 Marks Correct, -2 Marks Wrong</p>
            <p>• <span className="text-white font-medium">Unanswered:</span> 0 Marks</p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-2">
            <Award className="w-5 h-5 text-indigo-600" />
            <h4 className="font-semibold text-sm text-slate-900">Score Conversion Matrix</h4>
          </div>
          <div className="text-xs text-slate-600 space-y-1">
            <p>• <span className="font-medium text-slate-800">Exam Score:</span> Evaluated out of 150 Marks</p>
            <p>• <span className="font-medium text-slate-800">Converted Score:</span> (Exam Score / 150) × 30</p>
            <p>• <span className="font-medium text-slate-800">PG Qualification:</span> Stored out of 20 Marks</p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-2">
            <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
            <h4 className="font-semibold text-sm text-slate-900">Excel Sync Architecture</h4>
          </div>
          <div className="text-xs text-slate-600 space-y-1">
            <p>• Download contains only cleared candidates</p>
            <p>• Upload validates ranges and deduplicates by App_ID</p>
            <p>• Multi-collection sync with MongoDB collections</p>
          </div>
        </div>
      </div>

      {/* Cleared Candidates Excel Manager Component */}
      <ClearedCandidatesExcelManager initialDept="ALL" showTitle={true} />
    </div>
  );
};

export default RDEvaluation;
