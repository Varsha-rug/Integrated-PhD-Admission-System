import React, { useState, useEffect } from 'react';
import {
  Download,
  Lock,
  CheckCircle2,
  AlertTriangle,
  Search,
  Building2,
  Users,
  Award,
  Send,
  Layers,
  Clock,
  RotateCcw,
} from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader';
import SummaryCard from '../../components/ui/SummaryCard';
import Button from '../../components/ui/Button';
import { resultApi } from '../../services/api';
import { generateConsolidatedResultPDF } from '../../utils/pdfGenerator';
import { DEPARTMENTS } from '../../data/departments';
import { getCanonicalDeptCode } from '../../components/dashboards/AssociateDeanDashboard';

export const RDConsolidatedResults: React.FC = () => {
  const [reviewData, setReviewData] = useState<any>(null);
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [downloading, setDownloading] = useState<boolean>(false);
  const [downloadingDept, setDownloadingDept] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [publishing, setPublishing] = useState<boolean>(false);
  const [publishedDepts, setPublishedDepts] = useState<string[]>([]);
  const [publishingDept, setPublishingDept] = useState<string | null>(null);
  const [revokingDept, setRevokingDept] = useState<string | null>(null);
  const [revokeDeptTarget, setRevokeDeptTarget] = useState<string | null>(null);
  const [revokeDeptReason, setRevokeDeptReason] = useState<string>('');

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await resultApi.getConsolidatedReview();
      if (res.success && res.data) {
        setReviewData(res.data);
        setResults(res.data.results || []);

        const pubDeptsFromBackend = Array.isArray(res.data.publishedDepartments)
          ? res.data.publishedDepartments.map((d: string) => d.toUpperCase())
          : (res.data.departmentSummaries || [])
              .filter((d: any) => d.isPublished)
              .map((d: any) => String(d.departmentShortName || '').toUpperCase());
        setPublishedDepts(pubDeptsFromBackend);
      }
    } catch (err: any) {
      console.warn('Consolidated review fetch note:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const validDeptsList = DEPARTMENTS.filter((d) => !d.isPlaceholder);
  const allDeptsPublished = validDeptsList.length > 0 && validDeptsList.every((d) => publishedDepts.includes(d.shortName.toUpperCase()));
  const isPublished = allDeptsPublished || Boolean(reviewData?.isPublished);
  const totalCount = results.length;
  const clearedCount = results.filter((r) => r.isCleared === true).length;
  const notClearedCount = results.filter((r) => !r.isCleared && r.resultStatus !== 'ABSENT').length;
  const absentCount = results.filter((r) => r.resultStatus === 'ABSENT').length;

  // Step 5: Research Director publishes final examination results
  const handlePublishResults = async (deptCode?: string) => {
    const targetLabel = deptCode ? `department ${deptCode}` : 'all institutional departments';
    if (!window.confirm(`Publish final examination results for ${targetLabel}? This will officially certify results and release them to candidates.`)) {
      return;
    }
    setPublishing(true);
    setStatusMessage('');
    try {
      const res = await resultApi.publishFinalResults(
        'Authorized by Research Director',
        deptCode ? [deptCode] : undefined,
        deptCode ? { departmentCode: deptCode, examination: 'Ph.D. Entrance Examination' } : undefined
      );
      if (res && res.success) {
        setStatusMessage(`✓ Final examination results for ${targetLabel} successfully published by Research Director.`);
        await loadData();
      } else {
        setStatusMessage(res?.error || res?.message || 'Failed to publish results.');
      }
    } catch (err: any) {
      setStatusMessage(err.message || 'Publication request failed.');
    } finally {
      setPublishing(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!isPublished) {
      setStatusMessage('Consolidated Result PDF is strictly locked until the Research Director publishes the results.');
      return;
    }

    setDownloading(true);
    setStatusMessage('');
    try {
      const blob = await resultApi.downloadConsolidatedPdf();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'PTU_Consolidated_PhD_Results_2026.pdf';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      setStatusMessage('✓ Official Consolidated Result PDF downloaded successfully.');
    } catch (err: any) {
      console.warn('Server download fallback to client PDF engine:', err.message);
      const ok = generateConsolidatedResultPDF(results, '2026–27', 'ALL');
      if (ok) {
        setStatusMessage('✓ Official Consolidated Result PDF generated successfully.');
      } else {
        setStatusMessage('Failed to download PDF. Please verify publication state.');
      }
    } finally {
      setDownloading(false);
    }
  };

  // Department-specific PDF download handler
  const handleDownloadDeptPdf = async (deptCode: string, deptName?: string) => {
    const cleanDept = (deptCode || 'ALL').toUpperCase().trim();
    const isThisDeptPublished = cleanDept === 'ALL'
      ? allDeptsPublished
      : publishedDepts.includes(cleanDept);

    if (!isThisDeptPublished) {
      setStatusMessage(`Department Result PDF for ${deptName || cleanDept} is locked until published by the Associate Dean.`);
      return;
    }
    setDownloadingDept(cleanDept);
    setStatusMessage('');
    try {
      const blob = await resultApi.downloadConsolidatedPdf(cleanDept);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `PTU_Consolidated_${cleanDept}_Results_2026.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      setStatusMessage(`✓ Official Result PDF for ${deptName || cleanDept} (${cleanDept}) downloaded successfully.`);
    } catch (err: any) {
      console.warn(`Server download fallback for ${cleanDept}:`, err.message);
      const ok = generateConsolidatedResultPDF(results, '2026–27', cleanDept);
      if (ok) {
        setStatusMessage(`✓ Official Result PDF for ${deptName || cleanDept} (${cleanDept}) generated successfully.`);
      } else {
        setStatusMessage(`Failed to generate PDF for ${cleanDept}.`);
      }
    } finally {
      setDownloadingDept(null);
    }
  };

  const isCandidateAttended = (r: any): boolean => {
    if (!r) return false;
    const status = String(r.status || r.resultStatus || r.processingStatus || '').toUpperCase();
    if (status === 'ABSENT' || status === 'NOT_ATTENDED') return false;
    if (r.hasAttended === true || r.attended === true) return true;
    if (typeof r.examinationScore150 === 'number' && r.examinationScore150 > 0) return true;
    if (typeof r.totalScore === 'number' && r.totalScore > 0) return true;
    if (typeof r.convertedScore30 === 'number' && r.convertedScore30 > 0) return true;
    if (status === 'SUBMITTED' || status === 'COMPLETED' || status === 'PUBLISHED' || status === 'PROCESSED' || status === 'READY FOR PUBLISHING') return true;
    return false;
  };

  // Department-specific publish handler for Research Director
  const handlePublishDepartment = async (deptCode: string) => {
    const deptObj = DEPARTMENTS.find(
      (d) => d.shortName.toUpperCase() === deptCode.toUpperCase()
    );
    const deptName = deptObj ? deptObj.name : deptCode;
    const deptCandResults = results.filter(
      (r) => getCanonicalDeptCode(r) === deptCode.toUpperCase()
    );
    const deptAttended = deptCandResults.filter(isCandidateAttended);

    if (
      !window.confirm(
        `Publish official examination results for ${deptName} (${deptCode})?\n\nThis will certify and release results strictly for ${deptCode} (${deptAttended.length} examinee(s)). Other departments will remain unchanged.`
      )
    ) {
      return;
    }

    setPublishingDept(deptCode);
    setStatusMessage('');
    try {
      const res = await resultApi.publishFinalResults(
        `Authorized for ${deptCode} by Research Director`,
        [deptCode],
        { departmentCode: deptCode, examination: 'Ph.D. Entrance Examination' }
      );
      if (res && res.success) {
        setStatusMessage(`✓ Official results for ${deptCode} (${deptName}) successfully published by Research Director.`);
        await loadData();
      } else {
        setStatusMessage(res?.error || res?.message || `Failed to publish results for ${deptCode}.`);
      }
    } catch (err: any) {
      setStatusMessage(err.message || `Publishing request for ${deptCode} failed.`);
    } finally {
      setPublishingDept(null);
    }
  };

  // Revoke / Unpublish Individual Department Results
  const handleRevokeDepartment = async (deptCode: string) => {
    if (!revokeDeptReason || revokeDeptReason.trim().length < 5) {
      setStatusMessage('Please provide a valid administrative justification (at least 5 characters) to revoke publication.');
      return;
    }

    setRevokingDept(deptCode);
    setStatusMessage('');
    try {
      const res = await resultApi.unpublishResults(revokeDeptReason.trim(), undefined, deptCode);
      if (res && res.success) {
        setStatusMessage(`✓ Official results for ${deptCode} successfully revoked and returned to pending.`);
        setRevokeDeptTarget(null);
        setRevokeDeptReason('');
        await loadData();
      } else {
        setStatusMessage(res?.error || res?.message || `Failed to revoke results for ${deptCode}.`);
      }
    } catch (err: any) {
      setStatusMessage(err.message || `Revoking request for ${deptCode} failed.`);
    } finally {
      setRevokingDept(null);
    }
  };

  const sortedResults = [...results].sort((a, b) => {
    const aScore = typeof a.examinationScore150 === 'number'
      ? a.examinationScore150
      : (typeof a.totalScore === 'number' ? a.totalScore : (typeof a.convertedScore30 === 'number' ? a.convertedScore30 * 5 : 0));
    const bScore = typeof b.examinationScore150 === 'number'
      ? b.examinationScore150
      : (typeof b.totalScore === 'number' ? b.totalScore : (typeof b.convertedScore30 === 'number' ? b.convertedScore30 * 5 : 0));
    if (bScore !== aScore) return bScore - aScore;
    const aRank = typeof a.departmentRank === 'number' ? a.departmentRank : 999999;
    const bRank = typeof b.departmentRank === 'number' ? b.departmentRank : 999999;
    if (aRank !== bRank) return aRank - bRank;
    return String(a.candidateAppId || '').localeCompare(String(b.candidateAppId || ''));
  });

  const filteredResults = sortedResults.filter((r) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      (r.candidateAppId || '').toLowerCase().includes(q) ||
      (r.candidateName || '').toLowerCase().includes(q) ||
      (r.departmentShortName || '').toLowerCase().includes(q) ||
      (r.departmentName || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="p-6 lg:p-8 max-w-screen-xl space-y-6">
      <PageHeader
        title="Consolidated University Results & Publication"
        subtitle="Official institution-wide candidate rankings, qualification rule verification, and post-publication PDF downloads."
        breadcrumb="Research Director → Consolidated Results"
        showBack={true}
        backTo="/rd/overview"
        actions={
          <Button
            variant={isPublished ? 'success' : 'secondary'}
            size="md"
            icon={isPublished ? Download : Lock}
            onClick={handleDownloadPdf}
            disabled={!isPublished || downloading}
          >
            {downloading ? 'Preparing PDF...' : isPublished ? 'Download Consolidated Result PDF' : 'PDF Locked (Pre-Publication)'}
          </Button>
        }
      />

      {statusMessage && (
        <div className={`p-4 rounded-lg text-xs font-medium flex items-center justify-between ${
          statusMessage.startsWith('✓')
            ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
            : 'bg-amber-50 border border-amber-200 text-amber-900'
        }`}>
          <span>{statusMessage}</span>
          <button onClick={() => setStatusMessage('')} className="ml-2 font-bold">✕</button>
        </div>
      )}

      {/* PUBLICATION STATUS & ACTION BANNER (RESEARCH DIRECTOR AUTHORITY) */}
      <div className={`card p-6 rounded-xl border text-white ${
        isPublished ? 'bg-navy-950 border-navy-800' : 'bg-slate-900 border-slate-800'
      }`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 border ${
              isPublished
                ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                : 'bg-indigo-500/20 text-indigo-400 border-indigo-500/40'
            }`}>
              {isPublished ? <CheckCircle2 size={24} /> : <Award size={24} />}
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold tracking-widest text-emerald-400 block mb-0.5">
                INSTITUTIONAL RESULT PUBLICATION (RESEARCH DIRECTOR AUTHORITY)
              </span>
              <h3 className="text-base font-bold text-white uppercase tracking-wide">
                {isPublished ? 'RESULTS OFFICIALLY PUBLISHED' : 'PROCESSED BY ASSOCIATE DEAN — READY FOR PUBLICATION'}
              </h3>
              <p className="text-xs text-navy-300 font-mono mt-0.5">
                {isPublished
                  ? `Published on ${reviewData.publishedAt ? new Date(reviewData.publishedAt).toLocaleString('en-IN') : 'Official Date'} by ${reviewData.publishedBy || 'Research Director'}`
                  : 'Processed results verified by Associate Dean. Research Director alone publishes the final results.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {!allDeptsPublished && (
              <Button
                variant="primary"
                size="md"
                onClick={() => handlePublishResults()}
                disabled={publishing || totalCount === 0}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
              >
                <Send size={15} />
                {publishing ? 'Publishing All Results...' : 'Publish Final Results (All Departments)'}
              </Button>
            )}
            {allDeptsPublished && (
              <Button variant="success" size="md" icon={Download} onClick={handleDownloadPdf} disabled={downloading}>
                Download Consolidated Result PDF
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* SUMMARY STATS */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <SummaryCard
          title="Total Examinees"
          value={totalCount}
          subtitle="All academic departments"
          icon={Users}
          iconColor="text-navy-700"
          iconBg="bg-navy-50"
        />
        <SummaryCard
          title="Cleared (Score > 60)"
          value={clearedCount}
          subtitle="Qualified for Ph.D. Admission"
          icon={Award}
          iconColor="text-emerald-700"
          iconBg="bg-emerald-50"
        />
        <SummaryCard
          title="Not Cleared (≤ 60)"
          value={notClearedCount}
          subtitle="Score ≤ 60 / 150"
          icon={AlertTriangle}
          iconColor="text-rose-700"
          iconBg="bg-rose-50"
        />
        <SummaryCard
          title="Absent Examinees"
          value={absentCount}
          subtitle="Assigned converted score 0.00"
          icon={Building2}
          iconColor="text-slate-600"
          iconBg="bg-slate-50"
        />
      </div>

      {/* SECTION: DEPARTMENT-SPECIFIC RESULT PUBLICATION (13 DEPARTMENTS) */}
      <div className="card overflow-hidden border border-gray-200 rounded-xl shadow-xs">
        <div className="p-5 bg-navy-50/40 border-b border-gray-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3.5">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-navy-950 flex items-center gap-1.5">
                <Layers size={14} className="text-navy-700" />
                Department-Specific Result Publication ({DEPARTMENTS.filter(d => !d.isPlaceholder).length} Departments)
              </h4>
              <p className="text-[11px] text-gray-500 mt-0.5">
                Each department operates independently. Authorizing publication for one department publishes only that department's results without affecting others.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono px-2.5 py-1 rounded bg-white border border-gray-300 text-gray-700 font-bold">
                Published: {
                  DEPARTMENTS.filter(d => !d.isPlaceholder).filter((deptObj) => {
                    const code = deptObj.shortName.toUpperCase();
                    return publishedDepts.includes(code);
                  }).length
                } / {DEPARTMENTS.filter(d => !d.isPlaceholder).length} Departments
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {DEPARTMENTS.filter(d => !d.isPlaceholder).map((deptObj) => {
              const deptCode = deptObj.shortName.toUpperCase();
              const deptName = deptObj.name;
              const summary = reviewData?.departmentSummaries?.find(
                (d: any) => String(d.departmentShortName || d.shortName || '').toUpperCase() === deptCode
              );
              const deptResults = results.filter(
                (r) => getCanonicalDeptCode(r) === deptCode
              );
              const deptAttended = deptResults.filter(isCandidateAttended);
              const deptCleared = deptAttended.filter(
                (r) => r.isCleared === true || (r.examinationScore150 ?? r.totalScore) > 60
              ).length;
              const deptNotCleared = deptAttended.filter(
                (r) => !r.isCleared && (r.examinationScore150 ?? r.totalScore) <= 60 && r.resultStatus !== 'ABSENT'
              ).length;

              const isDeptPub = publishedDepts.includes(deptCode);

              const isPublishingThis = publishingDept === deptCode;
              const isRevokingThis = revokingDept === deptCode;

              return (
                <div
                  key={deptCode}
                  className={`rounded-xl border p-4.5 transition-all bg-white flex flex-col justify-between gap-3 shadow-xs ${
                    isDeptPub
                      ? 'border-emerald-300 ring-1 ring-emerald-200'
                      : deptAttended.length > 0
                      ? 'border-amber-300 ring-1 ring-amber-100'
                      : 'border-gray-200'
                  }`}
                >
                  <div className="space-y-3">
                    {/* Header: Code, Name, Status Badge */}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-navy-900 text-white">
                            {deptCode}
                          </span>
                          <span className="text-xs font-bold text-gray-900 leading-tight">
                            {deptName}
                          </span>
                        </div>
                      </div>

                      {isDeptPub ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 shrink-0">
                          <CheckCircle2 size={12} className="text-emerald-700" />
                          PUBLISHED
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300 shrink-0">
                          <Clock size={12} className="text-amber-700" />
                          PENDING
                        </span>
                      )}
                    </div>

                    {/* Department Stats */}
                    <div className="grid grid-cols-2 gap-2 text-[11px] bg-gray-50/70 p-2.5 rounded-lg border border-gray-100">
                      <div>
                        <span className="text-gray-500 block">Registered</span>
                        <strong className="text-gray-900 font-mono text-xs">{deptResults.length} candidates</strong>
                      </div>
                      <div>
                        <span className="text-gray-500 block">Attended Exam</span>
                        <strong className="text-navy-950 font-mono text-xs">{deptAttended.length} examinees</strong>
                      </div>
                      <div>
                        <span className="text-emerald-700 font-medium block">Cleared (&gt; 60)</span>
                        <strong className="text-emerald-700 font-mono text-xs">{deptCleared}</strong>
                      </div>
                      <div>
                        <span className="text-rose-700 font-medium block">Not Cleared</span>
                        <strong className="text-rose-700 font-mono text-xs">{deptNotCleared}</strong>
                      </div>
                    </div>

                    {/* Publication Detail Note */}
                    <div className="text-[11px]">
                      {isDeptPub ? (
                        <span className="text-emerald-700 font-medium flex items-center gap-1">
                          ✓ Live to candidates in Student Portal
                          {summary?.publishedAt ? ` (${new Date(summary.publishedAt).toLocaleDateString()})` : ''}
                        </span>
                      ) : (
                        <span className="text-gray-500">
                          {deptAttended.length > 0
                            ? `${deptAttended.length} candidate(s) ready for individual publication`
                            : 'No examinees attended yet'}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions for this department */}
                  <div className="pt-2 border-t border-gray-100">
                    {isDeptPub ? (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleDownloadDeptPdf(deptCode, deptName)}
                          disabled={Boolean(downloadingDept)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md text-xs font-bold bg-gray-100 hover:bg-gray-200 text-gray-800 border border-gray-300 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Download size={12} />
                          <span>{downloadingDept === deptCode ? 'Downloading...' : `${deptCode} PDF`}</span>
                        </button>
                        <button
                          onClick={() => {
                            setRevokeDeptTarget(deptCode);
                            setRevokeDeptReason('');
                          }}
                          disabled={isRevokingThis}
                          className="inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-md text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          <RotateCcw size={12} />
                          <span>Revoke</span>
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => handlePublishDepartment(deptCode)}
                        disabled={isPublishingThis || deptAttended.length === 0}
                        className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-md text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed shadow-xs cursor-pointer"
                      >
                        <Send size={12} />
                        <span>
                          {isPublishingThis
                            ? `Publishing ${deptCode}...`
                            : `Publish ${deptCode} Results (${deptAttended.length})`}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Inline Revoke Modal / Box */}
                  {revokeDeptTarget === deptCode && (
                    <div className="mt-2 p-3 bg-rose-50/80 border border-rose-200 rounded-lg space-y-2 text-xs">
                      <div className="flex items-center justify-between text-rose-900 font-bold">
                        <span>Revoke {deptCode} Publication</span>
                        <button
                          onClick={() => setRevokeDeptTarget(null)}
                          className="text-gray-400 hover:text-gray-700 font-bold"
                        >
                          ✕
                        </button>
                      </div>
                      <p className="text-[11px] text-rose-800">
                        This will unpublish only {deptCode} results and return them to pending.
                      </p>
                      <input
                        type="text"
                        placeholder="Reason (min 5 characters)..."
                        value={revokeDeptReason}
                        onChange={(e) => setRevokeDeptReason(e.target.value)}
                        className="w-full px-2.5 py-1 text-xs border border-rose-300 rounded bg-white text-gray-900 focus:outline-none focus:ring-1 focus:ring-rose-500"
                      />
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          onClick={() => setRevokeDeptTarget(null)}
                          className="px-2 py-1 text-xs text-gray-600 hover:text-gray-800 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => handleRevokeDepartment(deptCode)}
                          disabled={isRevokingThis || revokeDeptReason.trim().length < 5}
                          className="px-2.5 py-1 text-xs font-bold bg-rose-700 hover:bg-rose-800 text-white rounded disabled:opacity-50 cursor-pointer"
                        >
                          {isRevokingThis ? 'Revoking...' : 'Confirm Revoke'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* CANDIDATE ROSTER TABLE */}
      <div className="card overflow-hidden border border-gray-200">
        <div className="px-5 py-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">
              Consolidated University Candidate Results
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Official 6-column institutional dataset formatted with strictly two decimal precision on the 30-mark converted scale.
            </p>
          </div>

          <div className="relative w-64">
            <input
              type="text"
              placeholder="Search candidate number or name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-input pl-8 text-xs"
            />
            <Search size={14} className="absolute left-2.5 top-2.5 text-gray-400" />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="table-header">
                <th className="px-3 py-3 text-left w-12">Serial Number</th>
                <th className="px-3 py-3 text-left">Candidate Number</th>
                <th className="px-3 py-3 text-left">Candidate Name</th>
                <th className="px-3 py-3 text-center">Department</th>
                <th className="px-3 py-3 text-center">Examination Score (out of 30)</th>
                <th className="px-3 py-3 text-center">Result Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-500 text-xs">
                    Loading consolidated records...
                  </td>
                </tr>
              ) : filteredResults.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-500 text-xs">
                    No results match your search query.
                  </td>
                </tr>
              ) : (
                filteredResults.map((r, idx) => {
                  const isCleared = r.isCleared === true;
                  const isAbsent = r.resultStatus === 'ABSENT';
                  const origScore = r.totalScore ?? r.examinationScore150 ?? 0;
                  const convStr = isAbsent
                    ? '0.00'
                    : (typeof r.convertedScore30 === 'number'
                      ? r.convertedScore30.toFixed(2)
                      : Number(((origScore / 150) * 30).toFixed(2)).toFixed(2));

                  return (
                    <tr key={r.candidateAppId || idx} className="table-row-hover">
                      <td className="px-3 py-3 text-gray-400 font-mono text-xs">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="px-3 py-3 font-mono font-bold text-navy-950 text-xs">
                        {r.candidateAppId}
                      </td>
                      <td className="px-3 py-3 font-semibold text-gray-900 text-xs">
                        {r.candidateName || 'Candidate'}
                      </td>
                      <td className="px-3 py-3 text-xs font-mono text-center text-gray-700">
                        {r.departmentShortName || r.departmentName}
                      </td>
                      <td className="px-3 py-3 text-center font-mono font-bold text-xs">
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                          {convStr} / 30
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span className={`px-2.5 py-0.5 rounded text-[11px] font-bold ${
                          isCleared
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : isAbsent
                            ? 'bg-slate-100 text-slate-700 border border-slate-300'
                            : 'bg-rose-100 text-rose-800 border border-rose-300'
                        }`}>
                          {isCleared ? 'Cleared' : isAbsent ? 'Absent' : 'Not Cleared'}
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
    </div>
  );
};
export default RDConsolidatedResults;
