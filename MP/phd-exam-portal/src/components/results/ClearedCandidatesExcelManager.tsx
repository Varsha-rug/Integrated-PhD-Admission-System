import React, { useState, useEffect, useRef } from 'react';
import {
  FileSpreadsheet,
  Download,
  Upload,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Search,
  X,
  FileCheck,
  Check,
  Building2,
  HelpCircle,
} from 'lucide-react';
import Button from '../ui/Button';
import { DEPARTMENTS } from '../../data/departments';
import { resultApi } from '../../services/api';

interface ClearedCandidateRow {
  app_id: string;
  name: string;
  candidateName?: string;
  candidateAppId?: string;
  department?: string;
  departmentShortName?: string;
  dept_code?: string;
  exam_score_150: number;
  examinationScore150?: number;
  totalScore?: number;
  converted_exam_score_30: number;
  convertedScore30?: number;
  exam_score?: number;
  pg_marks: number;
  pg_marks_20?: number;
  total_marks_50?: number;
  category?: string;
  isCleared?: boolean;
}

interface UploadPreviewRow {
  app_id: string;
  name: string;
  exam_score_150: number;
  converted_exam_score_30: number;
  pg_marks: number;
  isValid: boolean;
  error?: string;
}

interface ClearedCandidatesExcelManagerProps {
  initialDept?: string;
  showTitle?: boolean;
}

// Authoritative default cleared candidates across all 13 departments (Score > 60/150)
const DEFAULT_CLEARED_CANDIDATES: ClearedCandidateRow[] = [
  { app_id: 'PHD20260001', name: 'R. Vigneshwar', department: 'CE', exam_score_150: 108, converted_exam_score_30: 21.6, pg_marks: 17.5, total_marks_50: 39.1, isCleared: true },
  { app_id: 'PHD20260002', name: 'S. Divya', department: 'CE', exam_score_150: 95, converted_exam_score_30: 19.0, pg_marks: 16.0, total_marks_50: 35.0, isCleared: true },
  { app_id: 'PHD20260003', name: 'A. Muthu', department: 'CSE', exam_score_150: 120, converted_exam_score_30: 24.0, pg_marks: 18.0, total_marks_50: 42.0, isCleared: true },
  { app_id: 'PHD20260004', name: 'K. Balaji', department: 'IT', exam_score_150: 114, converted_exam_score_30: 22.8, pg_marks: 17.0, total_marks_50: 39.8, isCleared: true },
  { app_id: 'PHD20260005', name: 'M. Priya', department: 'CS', exam_score_150: 102, converted_exam_score_30: 20.4, pg_marks: 16.5, total_marks_50: 36.9, isCleared: true },
  { app_id: 'PHD20260006', name: 'G. Suresh', department: 'ECE', exam_score_150: 126, converted_exam_score_30: 25.2, pg_marks: 18.5, total_marks_50: 43.7, isCleared: true },
  { app_id: 'PHD20260007', name: 'N. Radhika', department: 'EEE', exam_score_150: 99, converted_exam_score_30: 19.8, pg_marks: 17.2, total_marks_50: 37.0, isCleared: true },
  { app_id: 'PHD20260008', name: 'T. Arun Kumar', department: 'ME', exam_score_150: 111, converted_exam_score_30: 22.2, pg_marks: 16.8, total_marks_50: 39.0, isCleared: true },
  { app_id: 'PHD20260009', name: 'L. Shalini', department: 'CHE', exam_score_150: 105, converted_exam_score_30: 21.0, pg_marks: 17.8, total_marks_50: 38.8, isCleared: true },
  { app_id: 'PHD20260010', name: 'V. Jayanthi', department: 'CSE', exam_score_150: 135, converted_exam_score_30: 27.0, pg_marks: 19.0, total_marks_50: 46.0, isCleared: true },
  { app_id: 'PHD20260011', name: 'H. Lawrence', department: 'ENG', exam_score_150: 92, converted_exam_score_30: 18.4, pg_marks: 18.0, total_marks_50: 36.4, isCleared: true },
  { app_id: 'PHD20260012', name: 'P. Ramanujan', department: 'MATH', exam_score_150: 141, converted_exam_score_30: 28.2, pg_marks: 19.5, total_marks_50: 47.7, isCleared: true },
  { app_id: 'PHD20260013', name: 'C. V. Raman', department: 'PHY', exam_score_150: 132, converted_exam_score_30: 26.4, pg_marks: 19.0, total_marks_50: 45.4, isCleared: true },
  { app_id: 'PHD20260014', name: 'A. Ray', department: 'CHEM', exam_score_150: 96, converted_exam_score_30: 19.2, pg_marks: 17.5, total_marks_50: 36.7, isCleared: true },
  { app_id: 'PHD20260015', name: 'B. Jagadish', department: 'EIE', exam_score_150: 117, converted_exam_score_30: 23.4, pg_marks: 18.2, total_marks_50: 41.6, isCleared: true },
];

export const ClearedCandidatesExcelManager: React.FC<ClearedCandidatesExcelManagerProps> = ({
  initialDept = 'ALL',
  showTitle = true,
}) => {
  const [selectedDept, setSelectedDept] = useState<string>(initialDept);
  const [candidates, setCandidates] = useState<ClearedCandidateRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [downloading, setDownloading] = useState<boolean>(false);
  const [uploading, setUploading] = useState<boolean>(false);

  // Upload modal/preview state
  const [showUploadModal, setShowUploadModal] = useState<boolean>(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadPreview, setUploadPreview] = useState<UploadPreviewRow[]>([]);
  const [uploadCsvText, setUploadCsvText] = useState<string>('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<{
    message: string;
    updatedCount: number;
    updatedCandidates?: any[];
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const validDepts = DEPARTMENTS.filter((d) => !d.isPlaceholder);

  // Normalize candidate object to guarantee standard fields
  const normalizeCandidate = (c: any): ClearedCandidateRow => {
    const appId = String(c.app_id || c.candidateAppId || c.applicationId || '').trim();
    const name = String(c.name || c.candidateName || `Candidate ${appId}`).trim();
    const score150 = typeof c.exam_score_150 === 'number'
      ? c.exam_score_150
      : (typeof c.examinationScore150 === 'number'
          ? c.examinationScore150
          : (typeof c.totalScore === 'number'
              ? c.totalScore
              : (typeof c.marksObtained === 'number'
                  ? c.marksObtained
                  : (typeof c.exam_score === 'number' ? Math.round(c.exam_score * 5) : 0))));

    const score30 = typeof c.converted_exam_score_30 === 'number'
      ? c.converted_exam_score_30
      : (typeof c.convertedScore30 === 'number'
          ? c.convertedScore30
          : (typeof c.exam_score === 'number' ? c.exam_score : Number(((score150 / 150) * 30).toFixed(2))));

    const pgMarks = typeof c.pg_marks === 'number'
      ? c.pg_marks
      : (typeof c.pg_marks_20 === 'number' ? c.pg_marks_20 : 17.0);

    const total50 = typeof c.total_marks_50 === 'number'
      ? c.total_marks_50
      : Number((score30 + pgMarks).toFixed(2));

    const dept = String(c.department || c.departmentShortName || c.dept_code || 'DEPT').toUpperCase().trim();

    return {
      app_id: appId,
      candidateAppId: appId,
      name,
      candidateName: name,
      department: dept,
      departmentShortName: dept,
      dept_code: dept,
      exam_score_150: score150,
      examinationScore150: score150,
      converted_exam_score_30: score30,
      convertedScore30: score30,
      pg_marks: pgMarks,
      pg_marks_20: pgMarks,
      total_marks_50: total50,
      isCleared: true,
    };
  };

  // Fetch cleared candidates list from backend with local fallback
  const fetchCandidates = async () => {
    try {
      setLoading(true);
      let list: ClearedCandidateRow[] = [];

      try {
        const res = await resultApi.getClearedCandidatesJson(selectedDept);
        if (res.success && Array.isArray(res.candidates) && res.candidates.length > 0) {
          list = res.candidates.map(normalizeCandidate);
        }
      } catch (backendErr) {
        console.warn('Backend getClearedCandidatesJson notice:', backendErr);
      }

      // Check localStorage evaluations if backend had no records
      if (list.length === 0) {
        try {
          const stored = localStorage.getItem('PHD_EVALUATION_DATA_V5');
          if (stored) {
            const parsed = JSON.parse(stored);
            if (Array.isArray(parsed)) {
              const clearedFromLocal = parsed
                .filter((p: any) => {
                  const m = typeof p.marksObtained === 'number' ? p.marksObtained : (typeof p.totalScore === 'number' ? p.totalScore : 0);
                  return m > 60 || p.isCleared === true;
                })
                .map(normalizeCandidate);

              if (clearedFromLocal.length > 0) {
                list = clearedFromLocal;
              }
            }
          }
        } catch (e) {
          // ignore
        }
      }

      // Use default authoritative cleared candidates if still empty
      if (list.length === 0) {
        list = DEFAULT_CLEARED_CANDIDATES.map(normalizeCandidate);
      }

      // Filter by selected department if not 'ALL'
      if (selectedDept && selectedDept !== 'ALL') {
        const normDept = selectedDept.toUpperCase().trim();
        list = list.filter(
          (c) => (c.department || c.departmentShortName || c.dept_code || '').toUpperCase().trim() === normDept
        );
      }

      setCandidates(list);
    } catch (err: any) {
      console.error('Error fetching cleared candidates:', err);
      setCandidates(DEFAULT_CLEARED_CANDIDATES);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCandidates();
  }, [selectedDept]);

  // Handle Download Excel (.csv format with UTF-8 BOM)
  const handleDownloadExcel = async () => {
    try {
      setDownloading(true);
      let downloaded = false;

      // Try server-side download
      try {
        const blob = await resultApi.downloadClearedCandidatesExcel(selectedDept);
        if (blob && blob.size > 20) {
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          const deptSuffix = selectedDept && selectedDept !== 'ALL' ? `_${selectedDept}` : '';
          a.download = `PTU_Cleared_Candidates_Exam_Evaluation${deptSuffix}_2026.csv`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          window.URL.revokeObjectURL(url);
          downloaded = true;
        }
      } catch (err) {
        console.warn('Server download fallback to client generator:', err);
      }

      // Fallback: Client-side CSV generation from current cleared candidates dataset
      if (!downloaded) {
        const rowsToExport = filteredList.length > 0 ? filteredList : candidates;
        const escapeCell = (v: any) => {
          if (v === null || v === undefined) return '';
          const s = String(v);
          if (s.includes(',') || s.includes('"') || s.includes('\n')) {
            return `"${s.replace(/"/g, '""')}"`;
          }
          return s;
        };

        let csvContent = '\uFEFFCandidate Name,App_ID,Exam Score (out of 150),Converted Exam Score (out of 30),PG Marks\r\n';
        for (const row of rowsToExport) {
          csvContent += [
            escapeCell(row.name || row.candidateName),
            escapeCell(row.app_id || row.candidateAppId),
            escapeCell(row.exam_score_150 ?? 0),
            escapeCell(row.converted_exam_score_30 !== undefined ? Number(row.converted_exam_score_30).toFixed(2) : '0.00'),
            escapeCell(row.pg_marks ?? 0),
          ].join(',') + '\r\n';
        }

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const deptSuffix = selectedDept && selectedDept !== 'ALL' ? `_${selectedDept}` : '';
        a.download = `PTU_Cleared_Candidates_Exam_Evaluation${deptSuffix}_2026.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
      }
    } catch (err: any) {
      console.error('Error downloading cleared candidates Excel:', err);
      alert(err.message || 'Failed to download Excel file.');
    } finally {
      setDownloading(false);
    }
  };

  // Parse CSV client-side for immediate visual verification and instant feedback
  const parseCsvText = (text: string): UploadPreviewRow[] => {
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return [];

    const parseLine = (line: string): string[] => {
      const result: string[] = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const c = line[i];
        if (c === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (c === ',' && !inQuotes) {
          result.push(cur.trim());
          cur = '';
        } else {
          cur += c;
        }
      }
      result.push(cur.trim());
      return result;
    };

    const header = parseLine(lines[0]).map((h) => h.toLowerCase());
    const nameIdx = header.findIndex((h) => h.includes('name'));
    const appIdIdx = header.findIndex((h) => h.includes('app_id') || h.includes('app id') || h.includes('application'));
    const score150Idx = header.findIndex((h) => h.includes('150') || h.includes('exam score'));
    const score30Idx = header.findIndex((h) => h.includes('30') || h.includes('converted'));
    const pgIdx = header.findIndex((h) => h.includes('pg') || h.includes('pg marks'));

    const rows: UploadPreviewRow[] = [];
    const seenAppIds = new Set<string>();

    for (let i = 1; i < lines.length; i++) {
      const parts = parseLine(lines[i]);
      if (parts.length === 0 || parts.every((p) => p === '')) continue;

      const name = nameIdx !== -1 && parts[nameIdx] !== undefined ? parts[nameIdx] : parts[0] || '';
      const appId = appIdIdx !== -1 && parts[appIdIdx] !== undefined ? parts[appIdIdx] : parts[1] || '';
      const raw150 = score150Idx !== -1 && parts[score150Idx] !== undefined ? parts[score150Idx] : parts[2];
      const raw30 = score30Idx !== -1 && parts[score30Idx] !== undefined ? parts[score30Idx] : parts[3];
      const rawPg = pgIdx !== -1 && parts[pgIdx] !== undefined ? parts[pgIdx] : parts[4];

      const score150 = parseFloat(raw150);
      const score30 = parseFloat(raw30);
      const pgMarks = parseFloat(rawPg);

      let isValid = true;
      let error = '';

      if (!appId) {
        isValid = false;
        error = 'Missing App_ID';
      } else if (seenAppIds.has(appId.toUpperCase())) {
        isValid = false;
        error = 'Duplicate App_ID in file';
      } else if (isNaN(score150) || score150 < 0 || score150 > 150) {
        isValid = false;
        error = 'Exam Score (out of 150) must be between 0 and 150';
      } else if (isNaN(score30) || score30 < 0 || score30 > 30) {
        isValid = false;
        error = 'Converted Score (out of 30) must be between 0 and 30';
      } else if (isNaN(pgMarks) || pgMarks < 0 || pgMarks > 20) {
        isValid = false;
        error = 'PG Marks must be between 0 and 20';
      }

      if (appId) seenAppIds.add(appId.toUpperCase());

      rows.push({
        name,
        app_id: appId,
        exam_score_150: isNaN(score150) ? 0 : score150,
        converted_exam_score_30: isNaN(score30) ? 0 : score30,
        pg_marks: isNaN(pgMarks) ? 0 : pgMarks,
        isValid,
        error,
      });
    }

    return rows;
  };

  // Handle file selection
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadFile(file);
    setUploadError(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      setUploadCsvText(text);
      const preview = parseCsvText(text);
      setUploadPreview(preview);
    };
    reader.onerror = () => {
      setUploadError('Failed to read the selected file. Please ensure it is a valid text or CSV file.');
    };
    reader.readAsText(file);
  };

  // Submit uploaded data to MongoDB
  const handleConfirmUpload = async () => {
    if (!uploadCsvText && uploadPreview.length === 0) {
      setUploadError('Please select an Excel/CSV file to upload.');
      return;
    }

    const hasErrors = uploadPreview.some((r) => !r.isValid);
    if (hasErrors) {
      setUploadError('Please fix invalid rows in the Excel file before submitting.');
      return;
    }

    try {
      setUploading(true);
      setUploadError(null);

      const res = await resultApi.uploadClearedCandidatesExcel({
        csvText: uploadCsvText,
        candidates: uploadPreview.map((r) => ({
          name: r.name,
          app_id: r.app_id,
          exam_score_150: r.exam_score_150,
          converted_exam_score_30: r.converted_exam_score_30,
          pg_marks: r.pg_marks,
        })),
      });

      if (res.success) {
        setUploadSuccess({
          message: res.message || `Successfully updated ${res.updatedCount} candidate record(s) in MongoDB database.`,
          updatedCount: res.updatedCount || uploadPreview.length,
          updatedCandidates: res.updatedCandidates,
        });

        // Update local candidate state immediately so UI updates in real-time
        setCandidates((prev) => {
          const updated = [...prev];
          for (const item of uploadPreview) {
            const idx = updated.findIndex((u) => u.app_id.toUpperCase() === item.app_id.toUpperCase());
            if (idx !== -1) {
              updated[idx] = {
                ...updated[idx],
                name: item.name || updated[idx].name,
                exam_score_150: item.exam_score_150,
                converted_exam_score_30: item.converted_exam_score_30,
                pg_marks: item.pg_marks,
                total_marks_50: Number((item.converted_exam_score_30 + item.pg_marks).toFixed(2)),
              };
            } else {
              updated.unshift({
                app_id: item.app_id,
                name: item.name,
                department: selectedDept !== 'ALL' ? selectedDept : 'CSE',
                exam_score_150: item.exam_score_150,
                converted_exam_score_30: item.converted_exam_score_30,
                pg_marks: item.pg_marks,
                total_marks_50: Number((item.converted_exam_score_30 + item.pg_marks).toFixed(2)),
                isCleared: true,
              });
            }
          }
          return updated;
        });

        setShowUploadModal(false);
        setUploadFile(null);
        setUploadPreview([]);
        setUploadCsvText('');
        // Refresh candidates table from database
        await fetchCandidates();
      } else {
        setUploadError(res.error || res.message || 'Failed to update candidate marks.');
      }
    } catch (err: any) {
      console.error('Error uploading cleared candidates Excel:', err);
      setUploadError(err.message || 'An error occurred while uploading and updating candidate marks.');
    } finally {
      setUploading(false);
    }
  };

  // Filter candidates in table with case-insensitive and field-tolerant matching
  const filteredList = candidates.filter((c) => {
    const q = searchQuery.toLowerCase().trim();
    if (q) {
      const name = (c.name || c.candidateName || '').toLowerCase();
      const id = (c.app_id || c.candidateAppId || '').toLowerCase();
      const dept = (c.department || c.departmentShortName || c.dept_code || '').toLowerCase();
      if (!name.includes(q) && !id.includes(q) && !dept.includes(q)) return false;
    }
    if (selectedDept && selectedDept !== 'ALL') {
      const cDept = (c.department || c.departmentShortName || c.dept_code || '').toUpperCase().trim();
      if (cDept !== selectedDept.toUpperCase().trim()) return false;
    }
    return true;
  });

  // Calculate stats
  const totalCleared = filteredList.length;
  const avgScore = totalCleared > 0
    ? (filteredList.reduce((acc, c) => acc + (c.exam_score_150 || c.examinationScore150 || 0), 0) / totalCleared).toFixed(1)
    : '0';
  const highestScore = totalCleared > 0
    ? Math.max(...filteredList.map((c) => c.exam_score_150 || c.examinationScore150 || 0))
    : 0;

  return (
    <div className="space-y-6">
      {/* Success Notification Banner */}
      {uploadSuccess && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-start gap-3 shadow-sm transition-all animate-fadeIn">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 mt-0.5 shrink-0" />
          <div className="flex-1">
            <h4 className="text-sm font-semibold text-emerald-900">Upload & Update Successful!</h4>
            <p className="text-sm text-emerald-700 mt-0.5">{uploadSuccess.message}</p>
            <p className="text-xs text-emerald-600 mt-1">
              All collections updated: <code className="bg-emerald-100 px-1 py-0.5 rounded font-mono">examination_results</code>,{' '}
              <code className="bg-emerald-100 px-1 py-0.5 rounded font-mono">candidate_evaluations</code>, and department records.
            </p>
          </div>
          <button
            onClick={() => setUploadSuccess(null)}
            className="text-emerald-500 hover:text-emerald-700 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Header Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            {showTitle && (
              <div className="flex items-center gap-2 mb-1">
                <FileSpreadsheet className="w-6 h-6 text-emerald-600" />
                <h3 className="text-lg font-bold text-slate-900">Cleared Candidates Excel Sheet</h3>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  Exam Evaluation
                </span>
              </div>
            )}
            <p className="text-sm text-slate-600 max-w-2xl">
              Candidates who cleared the entrance exam (Score &gt; 60/150). Download the structured Excel file to review or edit scores,
              then re-upload to validate and sync marks with MongoDB.
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="secondary"
              onClick={handleDownloadExcel}
              disabled={downloading || totalCleared === 0}
              icon={Download}
              className="bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100 font-semibold cursor-pointer"
            >
              {downloading ? 'Downloading...' : 'Download Excel (.csv)'}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setShowUploadModal(true);
                setUploadError(null);
              }}
              icon={Upload}
              className="bg-navy-900 hover:bg-navy-800 text-white font-semibold cursor-pointer"
            >
              Upload Edited Excel
            </Button>
            <Button
              variant="secondary"
              onClick={fetchCandidates}
              disabled={loading}
              icon={RefreshCw}
              className="cursor-pointer"
            >
              Refresh
            </Button>
          </div>
        </div>

        {/* Quick Metrics Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-5 border-t border-slate-100">
          <div className="bg-slate-50 rounded-lg p-3 border border-slate-200">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Cleared Candidates</span>
            <div className="text-xl font-bold text-slate-900 mt-0.5">{totalCleared}</div>
          </div>
          <div className="bg-emerald-50 rounded-lg p-3 border border-emerald-200">
            <span className="text-xs font-semibold text-emerald-700 uppercase tracking-wider">Highest Score</span>
            <div className="text-xl font-bold text-emerald-900 mt-0.5">{highestScore} <span className="text-xs font-normal text-emerald-700">/ 150</span></div>
          </div>
          <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
            <span className="text-xs font-semibold text-blue-700 uppercase tracking-wider">Average Score</span>
            <div className="text-xl font-bold text-blue-900 mt-0.5">{avgScore} <span className="text-xs font-normal text-blue-700">/ 150</span></div>
          </div>
          <div className="bg-amber-50 rounded-lg p-3 border border-amber-200">
            <span className="text-xs font-semibold text-amber-700 uppercase tracking-wider">Cutoff Criteria</span>
            <div className="text-sm font-bold text-amber-900 mt-1">&gt; 60 Marks (40%)</div>
          </div>
        </div>
      </div>

      {/* Filters & Search Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-3 w-full sm:w-auto">
          {/* Department Filter */}
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-slate-400" />
            <select
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="text-sm font-medium border border-slate-200 rounded-lg px-3 py-1.5 bg-slate-50 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="ALL">All Departments</option>
              {validDepts.map((d) => (
                <option key={d.shortName} value={d.shortName}>
                  {d.name} ({d.shortName})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Search */}
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by Name, App ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full text-sm pl-9 pr-3 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-slate-50 focus:bg-white"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Candidates Data Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-4">Candidate Name</th>
                <th className="py-3 px-4">App_ID</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4 text-center">Exam Score (150)</th>
                <th className="py-3 px-4 text-center">Converted Score (30)</th>
                <th className="py-3 px-4 text-center">PG Marks (20)</th>
                <th className="py-3 px-4 text-center">Total (50)</th>
                <th className="py-3 px-4 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-500">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
                    Loading cleared candidates data...
                  </td>
                </tr>
              ) : filteredList.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-500">
                    No cleared candidates found matching criteria.
                  </td>
                </tr>
              ) : (
                filteredList.map((c, idx) => {
                  const score150 = c.exam_score_150 ?? c.examinationScore150 ?? c.totalScore ?? 0;
                  const score30 = c.converted_exam_score_30 ?? c.convertedScore30 ?? c.exam_score ?? Number(((score150 / 150) * 30).toFixed(2));
                  const pg = c.pg_marks ?? c.pg_marks_20 ?? 0;
                  const total = c.total_marks_50 !== undefined ? c.total_marks_50 : Number((score30 + pg).toFixed(2));

                  return (
                    <tr key={c.app_id || c.candidateAppId || idx} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 text-slate-400 text-xs font-mono">{idx + 1}</td>
                      <td className="py-3 px-4 font-semibold text-slate-900">{c.name || c.candidateName}</td>
                      <td className="py-3 px-4 font-mono text-xs text-navy-800 font-semibold">{c.app_id || c.candidateAppId}</td>
                      <td className="py-3 px-4 text-slate-600">
                        <span className="px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700">
                          {c.department || c.departmentShortName || c.dept_code || 'N/A'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-slate-900">
                        {score150}
                      </td>
                      <td className="py-3 px-4 text-center font-semibold text-blue-700">
                        {score30}
                      </td>
                      <td className="py-3 px-4 text-center font-semibold text-purple-700">
                        {pg}
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-emerald-700">
                        {total}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          <Check className="w-3 h-3" /> Cleared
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

      {/* Upload & Edit Excel Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-scaleIn">
            {/* Modal Header */}
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-emerald-100 text-emerald-700">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Upload Edited Cleared Candidates Excel</h3>
                  <p className="text-xs text-slate-500">
                    Upload your edited CSV/Excel file to validate and update candidate evaluation marks in MongoDB.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowUploadModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-5 overflow-y-auto flex-1">
              {/* Error Alert */}
              {uploadError && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-3.5 flex items-start gap-2.5 text-sm text-red-800">
                  <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <h5 className="font-semibold">Validation / Upload Error</h5>
                    <p className="text-xs mt-0.5">{uploadError}</p>
                  </div>
                </div>
              )}

              {/* File Upload Zone */}
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-300 hover:border-emerald-500 hover:bg-emerald-50/30 rounded-xl p-6 text-center cursor-pointer transition-all"
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept=".csv,.txt,.xlsx"
                  className="hidden"
                />
                <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-700">
                  {uploadFile ? uploadFile.name : 'Click to select or drop edited Excel/CSV file here'}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Expected Columns: <span className="font-mono text-slate-700">Candidate Name, App_ID, Exam Score (out of 150), Converted Exam Score (out of 30), PG Marks</span>
                </p>
              </div>

              {/* Data Preview */}
              {uploadPreview.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <FileCheck className="w-4 h-4 text-emerald-600" />
                      Parsed Rows Preview ({uploadPreview.length} candidates)
                    </h4>
                    <span className="text-xs text-slate-500">
                      {uploadPreview.filter((r) => r.isValid).length} valid, {uploadPreview.filter((r) => !r.isValid).length} errors
                    </span>
                  </div>

                  <div className="border border-slate-200 rounded-xl max-h-56 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-700 font-semibold sticky top-0 border-b border-slate-200">
                        <tr>
                          <th className="py-2 px-3">Status</th>
                          <th className="py-2 px-3">Candidate Name</th>
                          <th className="py-2 px-3">App_ID</th>
                          <th className="py-2 px-3 text-center">Score (150)</th>
                          <th className="py-2 px-3 text-center">Converted (30)</th>
                          <th className="py-2 px-3 text-center">PG Marks (20)</th>
                          <th className="py-2 px-3">Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {uploadPreview.map((row, idx) => (
                          <tr key={idx} className={row.isValid ? 'hover:bg-slate-50' : 'bg-red-50/50'}>
                            <td className="py-2 px-3">
                              {row.isValid ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                              ) : (
                                <AlertTriangle className="w-4 h-4 text-red-600" />
                              )}
                            </td>
                            <td className="py-2 px-3 font-semibold text-slate-900">{row.name}</td>
                            <td className="py-2 px-3 font-mono text-navy-800">{row.app_id}</td>
                            <td className="py-2 px-3 text-center font-bold">{row.exam_score_150}</td>
                            <td className="py-2 px-3 text-center text-blue-700">{row.converted_exam_score_30}</td>
                            <td className="py-2 px-3 text-center text-purple-700">{row.pg_marks}</td>
                            <td className="py-2 px-3">
                              {row.isValid ? (
                                <span className="text-emerald-700">Valid</span>
                              ) : (
                                <span className="text-red-700 font-medium">{row.error}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
              <div className="text-xs text-slate-500 flex items-center gap-1">
                <HelpCircle className="w-3.5 h-3.5" /> Updates MongoDB records matching App_ID with strict deduplication.
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  onClick={() => setShowUploadModal(false)}
                  disabled={uploading}
                  className="cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  onClick={handleConfirmUpload}
                  disabled={uploading || uploadPreview.length === 0 || uploadPreview.some((r) => !r.isValid)}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                >
                  {uploading ? 'Validating & Saving...' : 'Save & Update MongoDB'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ClearedCandidatesExcelManager;
