import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { generateCandidateResultPDF } from '../../utils/pdfGenerator';
import { resultApi } from '../../services/api';
import Button from '../../components/ui/Button';
import StatusBadge from '../../components/ui/StatusBadge';
import {
  Download,
  AlertCircle,
  CheckCircle2,
  Lock,
  LogOut,
  FileSpreadsheet,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import ptuLogo from '../../assets/ptu-logo.png';

import { useStudent } from '../../context/StudentContext';

const StudentResult: React.FC = () => {
  const { studentUser, logout } = useAuth();
  const { studentSession } = useStudent();
  const navigate = useNavigate();

  // Get active candidate App ID from authenticated session
  const candidateAppId = studentUser?.candidateId || studentSession?.candidateId || '';

  const [backendResult, setBackendResult] = useState<any>(null);
  const [isPublished, setIsPublished] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    async function fetchCandidateResult() {
      try {
        setIsLoading(true);
        const res = await resultApi.getCandidatePublishedResult();
        if (res.success && res.isPublished) {
          setBackendResult(res);
          setIsPublished(true);
        } else {
          setIsPublished(false);
        }
      } catch (e) {
        console.warn('Backend result fetch:', e);
        setIsPublished(false);
      } finally {
        setIsLoading(false);
      }
    }
    fetchCandidateResult();
  }, [candidateAppId]);

  const studentRecord = backendResult
    ? {
        id: backendResult.candidateAppId || candidateAppId,
        candidateAppId: backendResult.candidateAppId || candidateAppId,
        departmentName: backendResult.departmentName || '',
        departmentShortName: backendResult.departmentShortName || '',
        examinationScore150: backendResult.examinationScore150 ?? backendResult.totalScore ?? 0,
        marksObtained: backendResult.examinationScore150 ?? backendResult.totalScore ?? 0,
        convertedScore30: backendResult.convertedScore30 ?? Number((((backendResult.totalScore ?? 0) / 150) * 30).toFixed(2)),
        departmentRank: backendResult.departmentRank ?? null,
        maxMarks: backendResult.maxScore || 150,
        percentage: backendResult.percentage ?? 0,
        resultOutcome: backendResult.resultStatus === 'QUALIFIED' ? 'Qualified' : 'Not Qualified',
        processingStatus: 'Published' as const,
        examination: 'Ph.D. Entrance Examination',
        academicYear: '2026–27',
        publishedAt: backendResult.publishedAt || 'Published',
      }
    : {
        id: candidateAppId,
        candidateAppId: candidateAppId,
        departmentName: '',
        departmentShortName: '',
        examinationScore150: 0,
        marksObtained: 0,
        convertedScore30: 0,
        departmentRank: null,
        maxMarks: 150,
        percentage: 0,
        resultOutcome: 'Not Qualified',
        processingStatus: 'Published' as const,
        examination: 'Ph.D. Entrance Examination',
        academicYear: '2026–27',
        publishedAt: 'Published',
      };

  const handleDownloadPDF = async () => {
    try {
      // First try real backend PDF download
      const blob = await resultApi.downloadScorecardPdf();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `PTU_Scorecard_${candidateAppId}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      return;
    } catch (e) {
      console.warn('Backend PDF download error, using client-side generator:', e);
    }

    if (studentRecord) {
      const success = generateCandidateResultPDF(studentRecord as any);
      if (!success) {
        alert('Unable to generate the PDF. Please try again.');
      }
    } else {
      alert('Unable to generate the PDF. Please try again.');
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-navy-950 flex flex-col justify-between p-4 sm:p-6 lg:p-8 select-none">
      
      {/* Top Student Portal Bar */}
      <div className="max-w-4xl w-full mx-auto flex items-center justify-between bg-navy-900 border border-navy-800 rounded-lg px-6 py-4 mb-6 shadow-lg">
        <div className="flex items-center gap-3.5">
          <img
            src={ptuLogo}
            alt="PTU Seal"
            className="w-10 h-12 object-contain drop-shadow-sm shrink-0"
          />
          <div>
            <h1 className="text-white font-bold text-sm sm:text-base leading-tight">
              Puducherry Technological University
            </h1>
            <p className="text-navy-300 text-xs mt-0.5 font-mono">
              Candidate Portal · App ID: <span className="font-bold text-white">{candidateAppId}</span>
            </p>
          </div>
        </div>

        <Button variant="ghost" size="sm" icon={LogOut} onClick={handleLogout} className="text-navy-300 hover:text-white">
          Sign Out
        </Button>
      </div>

      {/* Main Content Area */}
      <main className="max-w-4xl w-full mx-auto flex-1 flex flex-col justify-center my-4">
        {isLoading ? (
          <div className="bg-white rounded-xl shadow-2xl border border-gray-200 overflow-hidden text-center p-8 sm:p-12 space-y-4">
            <p className="text-sm font-semibold text-gray-700">Checking published result status...</p>
          </div>
        ) : !isPublished ? (
          <div className="bg-white rounded-xl shadow-2xl border border-gray-200 overflow-hidden text-center p-8 sm:p-12 space-y-6">
            <div className="w-16 h-16 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center mx-auto border border-amber-200">
              <Lock size={32} />
            </div>

            <div className="space-y-2 max-w-md mx-auto">
              <h2 className="text-xl font-bold text-gray-900">Result Not Yet Published</h2>
              <p className="text-xs text-gray-600 leading-relaxed font-medium">
                Your examination result has not yet been published. Please check again after the official publication announcement by the university examination board.
              </p>
            </div>

            <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 text-xs font-mono text-slate-700 max-w-sm mx-auto">
              Candidate App ID: <span className="font-bold text-navy-900">{candidateAppId}</span>
              <br />
              Examination: <span className="font-semibold text-slate-900">Ph.D. Entrance Examination</span>
            </div>

            <div className="pt-2 text-[11px] text-gray-400">
              Official updates will be communicated directly through institutional channels.
            </div>
          </div>
        ) : (

        /* CASE 2: RESULT IS PUBLISHED */
          <div className="bg-white rounded-xl shadow-2xl border border-gray-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            
            {/* Certificate Header Banner */}
            <div className="bg-navy-900 text-white p-6 sm:p-8 text-center border-b border-navy-800">
              <div className="flex justify-center mb-3">
                <div className="w-12 h-12 bg-navy-800 rounded-full flex items-center justify-center text-emerald-400 border border-navy-700">
                  <FileSpreadsheet size={24} />
                </div>
              </div>
              <h2 className="text-lg font-bold uppercase tracking-wider">PH.D. ENTRANCE EXAMINATION</h2>
              <h3 className="text-xs text-emerald-400 font-bold tracking-widest uppercase mt-0.5">
                OFFICIAL PUBLISHED EXAMINATION RESULT
              </h3>
              <p className="text-xs text-navy-300 font-mono mt-1">Academic Session: 2026–27</p>
            </div>

            {/* Content Area */}
            <div className="p-6 sm:p-8 space-y-6 bg-gray-50/50">
              
              {/* Notification Badge */}
              <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-lg flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 text-emerald-900 font-semibold">
                  <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
                  <span>Your examination result has been officially published.</span>
                </div>
                <StatusBadge status="Published" />
              </div>

              {/* Candidate Info Grid */}
              <div className="card p-5 bg-white border border-gray-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                <div>
                  <span className="text-gray-500 block mb-0.5">Candidate / Application ID</span>
                  <span className="font-bold font-mono text-navy-950 text-sm">{studentRecord.candidateAppId}</span>
                </div>
                <div>
                  <span className="text-gray-500 block mb-0.5">Department / Programme</span>
                  <span className="font-semibold text-gray-900">{studentRecord.departmentName}</span>
                </div>
                <div>
                  <span className="text-gray-500 block mb-0.5">Examination</span>
                  <span className="font-medium text-gray-800">{studentRecord.examination}</span>
                </div>
                <div>
                  <span className="text-gray-500 block mb-0.5">Publication Date</span>
                  <span className="font-mono text-gray-700">{studentRecord.publishedAt || '17 September 2026, 11:50 AM'}</span>
                </div>
              </div>

              {/* Official Marks & Converted Assessment Score Card */}
              <div className="card p-6 bg-navy-950 text-white text-center rounded-xl space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-widest text-navy-300">
                  OFFICIAL EXAMINATION SCORE & CONVERTED ASSESSMENT SCORE
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-1">
                  <div className="p-4 bg-navy-900 rounded-lg border border-navy-800">
                    <span className="text-xs text-navy-300 block mb-1">Examination Score (Out of 150)</span>
                    <span className="text-2xl font-bold font-mono text-white">
                      {studentRecord.marksObtained !== null ? `${studentRecord.marksObtained} / 150` : '—'}
                    </span>
                  </div>
                  <div className="p-4 bg-navy-900 rounded-lg border border-emerald-900/50 bg-emerald-950/20">
                    <span className="text-xs text-emerald-300 block mb-1">Converted Assessment Score (Out of 30)</span>
                    <span className="text-2xl font-bold font-mono text-emerald-400">
                      {studentRecord.convertedScore30 !== null && studentRecord.convertedScore30 !== undefined
                        ? `${studentRecord.convertedScore30.toFixed(2)} / 30`
                        : '—'}
                    </span>
                  </div>
                  <div className="p-4 bg-navy-900 rounded-lg border border-navy-800">
                    <span className="text-xs text-navy-300 block mb-1">Department-Wise Rank</span>
                    <span className="text-2xl font-bold font-mono text-amber-300">
                      {studentRecord.departmentRank ? `${studentRecord.departmentRank}` : '—'}
                    </span>
                  </div>
                  <div className="p-4 bg-navy-900 rounded-lg border border-navy-800">
                    <span className="text-xs text-navy-300 block mb-1">Official Percentage</span>
                    <span className="text-2xl font-bold font-mono text-blue-300">
                      {studentRecord.percentage !== null ? `${studentRecord.percentage.toFixed(2)}%` : '—'}
                    </span>
                  </div>
                </div>

                <p className="text-[11px] text-navy-300 font-mono text-center pt-1 border-t border-navy-800/60">
                  Conversion Formula: Converted Assessment Score (Out of 30) = (Examination Score (Out of 150) ÷ 150) × 30
                </p>
              </div>

              {/* Information Notice */}
              <div className="p-4 bg-white border border-gray-200 rounded-lg text-xs text-gray-600 flex items-start gap-2.5">
                <AlertCircle size={16} className="text-navy-700 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  This official result record is issued by the Ph.D. Examination Board. You may download your individual computer-generated Result Certificate PDF for official records.
                </p>
              </div>
            </div>

            {/* Footer Action Bar */}
            <div className="p-6 bg-white border-t border-gray-200 flex flex-wrap items-center justify-between gap-4">
              <span className="text-xs text-gray-500 font-mono">
                Issued by Ph.D. Online Examination Portal
              </span>

              <Button
                variant="primary"
                size="md"
                icon={Download}
                onClick={handleDownloadPDF}
              >
                Download Result PDF
              </Button>
            </div>
          </div>
        )}
      </main>

      {/* Portal Footer */}
      <footer className="max-w-4xl w-full mx-auto text-center text-xs text-navy-400 py-3 font-mono">
        © 2026 Academic Examination Board. All rights reserved.
      </footer>
    </div>
  );
};

export default StudentResult;
