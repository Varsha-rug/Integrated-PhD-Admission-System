import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { applicantsAPI } from "../services/api";
import Header from "../components/Header";
import { useAuth } from "../context/AuthContext";
import { DepartmentBadge, CasteBadge } from "../components/StatusBadge";

const DEPARTMENTS = [
  "CSE",
  "CS",
  "IT",
  "ECE",
  "EEE",
  "Chemical",
  "Civil",
  "Mechanical",
  "CHE",
  "MAT",
  "PHY",
  "ENG",
  "EI",
];

const DEPARTMENT_NAMES = {
  CSE: "Computer Science and Engineering",
  CS: "Computer Science",
  IT: "Information Technology",
  ECE: "Electronics and Communication Engineering",
  EEE: "Electrical and Electronics Engineering",
  Chemical: "Chemical Engineering",
  Civil: "Civil Engineering",
  Mechanical: "Mechanical Engineering",
  CHE: "Chemistry",
  MAT: "Mathematics",
  PHY: "Physics",
  ENG: "English",
  EI: "Electronics and Instrumentation",
};

// Department accent colours
const DEPT_ACCENT = {
  CSE:          "#1D4ED8",
  CS:           "#4338CA",
  IT:           "#0E7490",
  ECE:          "#15803D",
  EEE:          "#A16207",
  Chemical:     "#BE123C",
  Civil:        "#C2410C",
  Mechanical:   "#6D28D9",
  CHE:          "#0D9488",
  MAT:          "#7C3AED",
};


const DEPT_ICONS = {
  CSE: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>
    </svg>
  ),
  CS: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>
    </svg>
  ),
  IT: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="2" y="2" width="20" height="8" rx="2" ry="2"/><rect x="2" y="14" width="20" height="8" rx="2" ry="2"/><line x1="6" y1="6" x2="6.01" y2="6"/><line x1="6" y1="18" x2="6.01" y2="18"/>
    </svg>
  ),
  ECE: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M4.93 4.93a10 10 0 0 1 14.14 0"/><path d="M7.76 7.76a6 6 0 0 1 8.48 0"/><circle cx="12" cy="12" r="2"/><path d="M12 14v7"/>
    </svg>
  ),
  EEE: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
    </svg>
  ),
  Chemical: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M10 2v7.31L4.2 19.34A2 2 0 0 0 5.89 22h12.22a2 2 0 0 0 1.69-2.66L14 9.31V2"/><line x1="8.5" y1="2" x2="15.5" y2="2"/>
    </svg>
  ),
  Civil: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="4" y="2" width="16" height="20" rx="2" ry="2"/><line x1="9" y1="6" x2="9.01" y2="6"/><line x1="15" y1="6" x2="15.01" y2="6"/><line x1="9" y1="10" x2="9.01" y2="10"/><line x1="15" y1="10" x2="15.01" y2="10"/><line x1="9" y1="14" x2="9.01" y2="14"/><line x1="15" y1="14" x2="15.01" y2="14"/>
    </svg>
  ),
  Mechanical: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>
    </svg>
  ),
  Mechatronics: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="11" width="18" height="10" rx="2"/><circle cx="12" cy="5" r="2"/><path d="M12 7v4"/><line x1="8" y1="16" x2="8.01" y2="16"/><line x1="16" y1="16" x2="16.01" y2="16"/>
    </svg>
  ),
  CHE: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M9 3h6l1 7H8L9 3z"/><path d="M8 10c-2 1-4 3-4 6a4 4 0 0 0 8 0"/><path d="M16 10c2 1 4 3 4 6a4 4 0 0 1-8 0"/>
    </svg>
  ),
  MAT: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <line x1="19" y1="5" x2="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>
    </svg>
  ),
};

const TrophyIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/>
    <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/>
    <path d="M4 22h16"/>
    <path d="M10 14.66V17c0 .55-.45 1-1 1H7c-.55 0-1 .45-1 1v1c0 .55.45 1 1 1h10c.55 0 1-.45 1-1v-1c0-.55-.45-1-1-1h-2c-.55 0-1-.45-1-1v-2.34"/>
    <path d="M6 4h12a2 2 0 0 1 2 2v3a6 6 0 0 1-12 0V6a2 2 0 0 1 2-2z"/>
  </svg>
);

const SearchIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
    <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
  </svg>
);

const FilterIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
    <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>
  </svg>
);

const InfoIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
    <circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>
  </svg>
);

function RankBadge({ rank }) {
  if (rank == null) return <span style={{ color: "var(--text-faint)" }}>—</span>;
  const cls   = rank === 1 ? "gold" : rank === 2 ? "silver" : rank === 3 ? "bronze" : "";
  const label = rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : rank;
  return (
    <div className={`rank-badge ${cls}`} title={`Rank ${rank}`}>
      {label}
    </div>
  );
}

function ShortlistingStatusBadge({ status }) {
  const isShortlisted = status === "Shortlisted";
  return (
    <span
      className={`badge ${isShortlisted ? "badge-eligible" : "badge-not-eligible"}`}
    >
      ● {status}
    </span>
  );
}

function isTestCandidate(c) {
  if (!c) return false;
  const appId = String(c.app_id || c.applicantId || c.applicant_id || c.candidateId || "").toUpperCase();
  const name = String(c.name || "").toLowerCase().trim();
  const email = String(c.mail_id || c.email || "").toLowerCase().trim();
  return (
    appId.includes("PHD20269999") ||
    appId.includes("9999") ||
    name === "test candidate" ||
    name.startsWith("test ") ||
    name.includes("dummy") ||
    (email.includes("test") && email.includes("candidate")) ||
    c.is_test === true ||
    c.test_marker === true
  );
}

function getGenuineShortlisted(candidates) {
  if (!candidates || !Array.isArray(candidates)) return [];
  const seen = new Set();
  const result = [];
  for (const c of candidates) {
    if (!c || isTestCandidate(c)) continue;
    const rawId = String(c.app_id || c.applicantId || c.applicant_id || c.candidateId || "");
    const cleanId = rawId.split("::")[0].trim().toUpperCase();
    if (!cleanId || seen.has(cleanId)) continue;
    seen.add(cleanId);
    result.push(c);
  }
  return result;
}

// ── Collapsible department accordion ────────────────────────────────────────────
function DepartmentAccordion({ dept, data, defaultOpen, searchQuery, onDownloadPdf }) {
  const [open, setOpen] = useState(defaultOpen);
  const accent = DEPT_ACCENT[dept] || "#1D4ED8";
  const deptFullName = DEPARTMENT_NAMES[dept] || `${dept} Department`;

  // Only show genuine shortlisted candidates in the final list (deduplicated by applicant ID, excluding dummy/test)
  const shortlisted = React.useMemo(() => getGenuineShortlisted(data.shortlistedCandidates), [data.shortlistedCandidates]);

  // Filter by search query if provided
  const q = searchQuery.trim().toLowerCase();
  const visible = !q
    ? shortlisted
    : shortlisted.filter(
        (c) =>
          ((c.app_id || c.applicantId || c.applicant_id || c.candidateId) && String(c.app_id || c.applicantId || c.applicant_id || c.candidateId).toLowerCase().includes(q)) ||
          ((c.dept_id || c.applicationId || c.application_id) && String(c.dept_id || c.applicationId || c.application_id).toLowerCase().includes(q)) ||
          (c.name && c.name.toLowerCase().includes(q)) ||
          (c.mail_id && c.mail_id.toLowerCase().includes(q)) ||
          (c.email && c.email.toLowerCase().includes(q))
      );

  return (
    <div className={`accordion${open ? " accordion-open" : ""}`}>
      {/* Header */}
      <button
        className="accordion-header"
        onClick={() => setOpen((v) => !v)}
        style={{ borderLeft: `4px solid ${accent}` }}
      >
        <div className="accordion-header-left">
          {/* Department icon circle */}
          <span style={{
            width: 36, height: 36,
            borderRadius: 8,
            background: `${accent}18`,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            color: accent,
            flexShrink: 0,
          }}>
          {DEPT_ICONS && DEPT_ICONS[dept] ? DEPT_ICONS[dept] : (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>
            </svg>
          )}
          </span>

          <div>
            <div className="accordion-title">{dept} – {deptFullName}</div>
            <div style={{ fontSize: "0.72rem", color: "var(--text-faint)", marginTop: 1 }}>
              Department-wise Shortlisting
            </div>
          </div>
        </div>

        {/* Right: chevron only */}
        <div style={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
          <span className="accordion-chevron">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <polyline points="6 9 12 15 18 9"/>
            </svg>
          </span>
        </div>
      </button>

      {/* Body: candidate table */}
      <div className="accordion-body" style={{ padding: "0" }}>
        {visible.length === 0 ? (
          <div className="no-data" style={{ padding: "20px 16px", fontSize: "0.82rem" }}>
            {q ? "No candidates match the search query." : "No shortlisted candidates in this department."}
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="data-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.82rem" }}>
              <thead>
                <tr>
                  <th style={{ padding: "10px 14px", textAlign: "left", background: "#f8fafc", borderBottom: "1px solid var(--border-light)", fontWeight: 600, color: "var(--text-muted)" }}>Rank</th>
                  <th style={{ padding: "10px 14px", textAlign: "left", background: "#f8fafc", borderBottom: "1px solid var(--border-light)", fontWeight: 600, color: "var(--text-muted)" }}>Applicant ID</th>
                  <th style={{ padding: "10px 14px", textAlign: "left", background: "#f8fafc", borderBottom: "1px solid var(--border-light)", fontWeight: 600, color: "var(--text-muted)" }}>Name</th>
                  <th style={{ padding: "10px 14px", textAlign: "left", background: "#f8fafc", borderBottom: "1px solid var(--border-light)", fontWeight: 600, color: "var(--text-muted)" }}>Category</th>
                  <th style={{ padding: "10px 14px", textAlign: "right", background: "#f8fafc", borderBottom: "1px solid var(--border-light)", fontWeight: 600, color: "var(--text-muted)" }}>Interview Marks (out of 50)</th>
                  <th style={{ padding: "10px 14px", textAlign: "left", background: "#f8fafc", borderBottom: "1px solid var(--border-light)", fontWeight: 600, color: "var(--text-muted)" }}>Status</th>
                  <th style={{ padding: "10px 14px", textAlign: "center", background: "#f8fafc", borderBottom: "1px solid var(--border-light)", fontWeight: 600, color: "var(--text-muted)" }}>Admission PDF Form</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((c, idx) => {
                  const appId = c.app_id || c.applicantId || c.applicant_id || c.candidateId || "—";
                  const caste = c.caste_category || c.caste || c.category || "GENERAL";
                  const interviewMarks = c.interview_mark_50 ?? c.interviewMarks ?? c.score50 ?? c.internalEvaluation?.score50 ?? c.internal_evaluation?.score50 ?? c.interview_marks;
                  return (
                    <tr key={c._id || `${appId}-${idx}`} style={{ borderBottom: "1px solid var(--border-light)" }}>
                      <td style={{ padding: "10px 14px" }}>
                        <RankBadge rank={c.departmentRank} />
                      </td>
                      <td style={{ padding: "10px 14px", whiteSpace: "nowrap" }}>
                        <span className="candidate-id-badge">{appId}</span>
                      </td>
                      <td style={{ padding: "10px 14px", fontWeight: 500, color: "var(--text-dark)" }}>{c.name || "—"}</td>
                      <td style={{ padding: "10px 14px" }}><CasteBadge caste={caste} /></td>
                      <td style={{ padding: "10px 14px", textAlign: "right", fontWeight: 600 }}>{typeof interviewMarks === "number" ? interviewMarks.toFixed(2) : (interviewMarks != null && interviewMarks !== "" && !isNaN(Number(interviewMarks)) ? Number(interviewMarks).toFixed(2) : (interviewMarks != null && interviewMarks !== "" ? interviewMarks : "—"))}</td>
                      <td style={{ padding: "10px 14px" }}><ShortlistingStatusBadge status={c.shortlistingStatus || "Shortlisted"} /></td>
                      <td style={{ padding: "10px 14px", textAlign: "center", whiteSpace: "nowrap" }}>
                        <button
                          type="button"
                          onClick={() => onDownloadPdf && onDownloadPdf(c)}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "5px",
                            fontSize: "0.78rem",
                            padding: "5px 12px",
                            borderRadius: "6px",
                            fontWeight: 600,
                            background: "#1d4ed8",
                            color: "#ffffff",
                            border: "1px solid #1d4ed8",
                            cursor: "pointer",
                            boxShadow: "0 1px 2px 0 rgba(0, 0, 0, 0.05)",
                            transition: "all 0.15s ease",
                          }}
                          title={`Download PDF Form for ${c.name || appId}`}
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <polyline points="7 10 12 15 17 10" />
                            <line x1="12" y1="15" x2="12" y2="3" />
                          </svg>
                          Download PDF
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main Shortlisted Candidates page ──────────────────────────────────────────
export default function Rankings() {
  const navigate = useNavigate();
  const { user, isResearchDirector } = useAuth();
  const userDept = (!isResearchDirector && user?.department) ? user.department : "All";

  const [deptData, setDeptData]     = useState({});
  const [summary, setSummary]       = useState(null);
  const [note, setNote]             = useState("");
  const [loading, setLoading]       = useState(true);
  const [hasData, setHasData]       = useState(false);

  // Filter input states
  const [searchVal, setSearchVal]   = useState("");
  const [deptVal, setDeptVal]       = useState(userDept);

  // Applied filter state
  const [appliedFilters, setAppliedFilters] = useState({
    search: "",
    dept: userDept,
  });

  // State for active candidate PDF viewing modal
  const [pdfModalCandidate, setPdfModalCandidate] = useState(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState(null);

  const handleClosePdfModal = () => {
    if (pdfBlobUrl && pdfBlobUrl.startsWith("blob:")) {
      try {
        URL.revokeObjectURL(pdfBlobUrl);
      } catch (e) {
        // ignore
      }
    }
    setPdfBlobUrl(null);
    setPdfModalCandidate(null);
    setPdfError(null);
    setPdfLoading(false);
  };

  // Close modal on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        handleClosePdfModal();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [pdfBlobUrl]);

  const handleViewPdf = async (candidate) => {
    setPdfModalCandidate(candidate);
    setPdfLoading(true);
    setPdfError(null);

    if (pdfBlobUrl && pdfBlobUrl.startsWith("blob:")) {
      try {
        URL.revokeObjectURL(pdfBlobUrl);
      } catch (e) {
        // ignore
      }
      setPdfBlobUrl(null);
    }

    const candidateId = candidate.candidateId || candidate.applicantId || candidate.app_id || candidate._id;
    try {
      const blob = await applicantsAPI.getCandidatePdfBlob(candidateId);
      const pdfBlob = blob.type === "application/pdf" ? blob : new Blob([blob], { type: "application/pdf" });
      const objectUrl = URL.createObjectURL(pdfBlob);
      setPdfBlobUrl(objectUrl);
    } catch (err) {
      console.warn("View PDF API fetch failed, falling back to static pre-generated PDF:", err);
      const cid = String(candidateId || "").trim();
      const safeCid = cid.replace(/::/g, "_").replace(/[\/\\]/g, "_");
      setPdfBlobUrl(`/admission_forms/${safeCid}_admission_form.pdf`);
    } finally {
      setPdfLoading(false);
    }
  };

  const handleDownloadPdf = async (candidate) => {
    const candidateId = candidate.candidateId || candidate.applicantId || candidate.app_id || candidate._id;
    const appId = candidate.app_id || candidate.applicantId || candidate.candidateId || "Candidate";
    try {
      const blob = await applicantsAPI.getCandidatePdfBlob(candidateId);
      const pdfBlob = blob.type === "application/pdf" ? blob : new Blob([blob], { type: "application/pdf" });
      const url = URL.createObjectURL(pdfBlob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `${appId}_admission_form.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => {
        try {
          URL.revokeObjectURL(url);
        } catch (e) {
          // ignore
        }
      }, 10000);
    } catch (err) {
      console.warn("Download blob failed, falling back to direct URL:", err);
      const downloadUrl = applicantsAPI.getCandidatePdfUrl(candidateId, true);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.setAttribute("download", `${appId}_admission_form.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
  };

  useEffect(() => {
    if (!isResearchDirector && user?.department) {
      setDeptVal(user.department);
      setAppliedFilters((prev) => ({ ...prev, dept: user.department }));
    }
  }, [isResearchDirector, user?.department]);

  useEffect(() => {
    async function load() {
      try {
        const res = await applicantsAPI.getShortlisted();
        if (res.data.success) {
          const data = res.data.data;
          setDeptData(data.departments || {});
          setSummary(data.summary);
          setNote(data.note || "");
          let genuineTotal = 0;
          Object.values(data.departments || {}).forEach((d) => {
            const genuine = getGenuineShortlisted(d.shortlistedCandidates);
            genuineTotal += genuine.length;
          });
          setHasData(genuineTotal > 0);
        }
      } catch {
        // silently fail - empty state shown below
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const handleApplyFilters = (e) => {
    if (e) e.preventDefault();
    setAppliedFilters({
      search: searchVal,
      dept: deptVal,
    });
  };

  const handleClearFilters = () => {
    const resetDept = (!isResearchDirector && user?.department) ? user.department : "All";
    setSearchVal("");
    setDeptVal(resetDept);
    setAppliedFilters({
      search: "",
      dept: resetDept,
    });
  };

  const visibleDepartments =
    appliedFilters.dept === "All"
      ? DEPARTMENTS
      : DEPARTMENTS.filter((d) => d === appliedFilters.dept);

  // Compute total visible shortlisted candidate count (deduplicated, excluding test candidates)
  let totalVisibleCandidates = 0;
  visibleDepartments.forEach((dept) => {
    const dd = deptData[dept];
    if (!dd) return;
    const shortlisted = getGenuineShortlisted(dd.shortlistedCandidates);
    const q = appliedFilters.search.trim().toLowerCase();
    if (!q) {
      totalVisibleCandidates += shortlisted.length;
    } else {
      totalVisibleCandidates += shortlisted.filter(
        (c) =>
          ((c.app_id || c.applicantId || c.applicant_id || c.candidateId) && String(c.app_id || c.applicantId || c.applicant_id || c.candidateId).toLowerCase().includes(q)) ||
          ((c.dept_id || c.applicationId || c.application_id) && String(c.dept_id || c.applicationId || c.application_id).toLowerCase().includes(q)) ||
          (c.name && c.name.toLowerCase().includes(q)) ||
          (c.mail_id && c.mail_id.toLowerCase().includes(q)) ||
          (c.email && c.email.toLowerCase().includes(q))
      ).length;
    }
  });

  const hasActiveFilters =
    appliedFilters.search ||
    appliedFilters.dept !== "All";

  if (loading) {
    return (
      <>
        <Header title="Shortlisted Candidates" />
        <div className="page-content">
          <div style={{ display: "flex", justifyContent: "center", padding: "80px 0" }}>
            <span className="spinner" style={{ width: 32, height: 32, borderWidth: 3, borderColor: "rgba(29,78,216,0.2)", borderTopColor: "var(--blue-primary)" }} />
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <Header title="Shortlisted Candidates" />
      <div className="page-content">
        {/* Empty state — no applicants found */}
        {!hasData ? (
          <div style={{
            background: "#fff",
            borderRadius: "var(--radius-lg)",
            border: "1px solid var(--border-light)",
            boxShadow: "var(--shadow-sm)",
            padding: "60px 40px",
            textAlign: "center",
          }}>
            <div style={{ fontSize: "3rem", marginBottom: 16 }}>📋</div>
            <div style={{ fontSize: "1.1rem", fontWeight: 700, color: "var(--text-dark)", marginBottom: 8 }}>
              No Applicant Records Found
            </div>
            <div style={{ fontSize: "0.88rem", color: "var(--text-muted)", maxWidth: 420, margin: "0 auto" }}>
              No applicant records were found in the <strong>feci.candidates</strong> MongoDB collection. Please ensure candidate data exists in the database.
            </div>
          </div>
        ) : (
          <>
            {/* ── Search & Department Filter Panel ─────────────────── */}
            <div className="filter-panel-card">
              <div className="filter-panel-header">
                <div className="filter-panel-title">
                  <TrophyIcon />
                  Shortlisted Candidates
                </div>
                <div className="filter-panel-status">
                  Showing <strong>{totalVisibleCandidates}</strong> shortlisted candidates
                  {hasActiveFilters && " (Searched)"}
                </div>
              </div>
              <div className="filter-panel-body">
                {/* Row 1: Search Full Width */}
                <div className="filter-group-full">
                  <label className="filter-label">Search Applicant ID / Candidate Name / Email</label>
                  <div className="filter-input-wrap">
                    <span className="filter-input-icon">
                      <SearchIcon />
                    </span>
                    <input
                      type="text"
                      className="filter-input"
                      placeholder="Search by Applicant ID, candidate name, or email..."
                      value={searchVal}
                      onChange={(e) => setSearchVal(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleApplyFilters(e);
                      }}
                    />
                  </div>
                </div>

                {/* Row 2: Department Dropdown */}
                <div className="filter-grid-two-equal">
                  <div className="filter-group">
                    <label className="filter-label">Department</label>
                    <select
                      className="filter-select"
                      value={isResearchDirector ? deptVal : (user?.department || deptVal)}
                      onChange={(e) => isResearchDirector && setDeptVal(e.target.value)}
                      disabled={!isResearchDirector}
                      style={!isResearchDirector ? { background: "var(--bg-card, #f8fafc)", cursor: "not-allowed" } : {}}
                    >
                      {isResearchDirector ? (
                        <>
                          <option value="All">All Departments</option>
                          {DEPARTMENTS.map((d) => (
                            <option key={d} value={d}>
                              {d} ({DEPARTMENT_NAMES[d]})
                            </option>
                          ))}
                        </>
                      ) : (
                        <option value={user?.department}>{user?.department} ({DEPARTMENT_NAMES[user?.department] || user?.department})</option>
                      )}
                    </select>
                  </div>
                  <div style={{ display: "flex", alignItems: "flex-end", gap: "8px" }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={handleApplyFilters}
                      style={{ padding: "8px 18px", fontSize: "0.85rem" }}
                    >
                      <FilterIcon />
                      Apply
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={handleClearFilters}
                      style={{ padding: "8px 16px", fontSize: "0.85rem" }}
                    >
                      Clear
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* ── Department Accordions ─────────────────────────────── */}
            <div className="section-divider" style={{ marginTop: 4 }}>
              <span className="section-divider-label">
                {appliedFilters.dept === "All"
                  ? "All Departments"
                  : `${appliedFilters.dept} – ${DEPARTMENT_NAMES[appliedFilters.dept] || "Department"}`}
              </span>
              <span className="section-divider-line" />
            </div>

            {visibleDepartments.map((dept, i) => {
              const data = deptData[dept] || {
                department: dept,
                fullName: DEPARTMENT_NAMES[dept],
                totalApplicants: 0,
                highestScore: 0,
                threshold: 0,
                shortlistedCount: 0,
                notShortlistedCount: 0,
                shortlistedCandidates: [],
                allCandidates: [],
              };
              return (
                <DepartmentAccordion
                  key={dept}
                  dept={dept}
                  data={data}
                  defaultOpen={appliedFilters.dept !== "All" || i === 0}
                  searchQuery={appliedFilters.search}
                  onDownloadPdf={handleDownloadPdf}
                />
              );
            })}
          </>
        )}
      </div>

      {/* ── Individual Ph.D. Admission Form PDF Modal Overlay ── */}
      {pdfModalCandidate && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setPdfModalCandidate(null);
            }
          }}
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(15, 23, 42, 0.72)",
            backdropFilter: "blur(5px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: "16px",
          }}
        >
          <div
            style={{
              background: "#fff",
              borderRadius: "14px",
              boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.35)",
              width: "100%",
              maxWidth: "960px",
              height: "92vh",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
              border: "1px solid rgba(226, 232, 240, 0.9)",
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: "14px 20px",
                background: "linear-gradient(135deg, #1e3a8a 0%, #1e40af 100%)",
                color: "#fff",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexShrink: 0,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 8,
                    background: "rgba(255, 255, 255, 0.15)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="16" y1="13" x2="8" y2="13" />
                    <line x1="16" y1="17" x2="8" y2="17" />
                  </svg>
                </div>
                <div>
                  <div style={{ fontSize: "1.02rem", fontWeight: 700, letterSpacing: "-0.01em" }}>
                    Ph.D. Admission Form – {pdfModalCandidate.name}
                  </div>
                  <div style={{ fontSize: "0.78rem", color: "#bfdbfe", marginTop: 2 }}>
                    Reg / App ID: <strong>{pdfModalCandidate.app_id || pdfModalCandidate.applicantId || pdfModalCandidate.candidateId}</strong>
                    <span style={{ margin: "0 8px", opacity: 0.6 }}>•</span>
                    Department: <strong>{pdfModalCandidate.departmentName || pdfModalCandidate.dept || pdfModalCandidate.department}</strong>
                    <span style={{ margin: "0 8px", opacity: 0.6 }}>•</span>
                    Official A4 Admission Template
                  </div>
                </div>
              </div>

              {/* Action Buttons in Header */}
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <button
                  type="button"
                  onClick={() => handleDownloadPdf(pdfModalCandidate)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    fontSize: "0.82rem",
                    fontWeight: 600,
                    padding: "7px 14px",
                    background: "#2563eb",
                    color: "#fff",
                    border: "1px solid rgba(255, 255, 255, 0.25)",
                    borderRadius: "7px",
                    cursor: "pointer",
                  }}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                  Download PDF
                </button>

                <button
                  type="button"
                  onClick={handlePrintPdf}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    fontSize: "0.82rem",
                    fontWeight: 600,
                    padding: "7px 12px",
                    background: "rgba(255, 255, 255, 0.15)",
                    color: "#fff",
                    border: "1px solid rgba(255, 255, 255, 0.2)",
                    borderRadius: "7px",
                    cursor: "pointer",
                  }}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="6 9 6 2 18 2 18 9" />
                    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                    <rect x="6" y="14" width="12" height="8" />
                  </svg>
                  Print
                </button>

                <button
                  type="button"
                  onClick={handleClosePdfModal}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: "7px",
                    background: "rgba(255, 255, 255, 0.15)",
                    border: "none",
                    color: "#fff",
                    fontSize: "1.2rem",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                    marginLeft: 4,
                  }}
                  title="Close"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Modal Body: Embedded PDF viewer */}
            <div style={{ flex: 1, background: "#525659", position: "relative" }}>
              {pdfLoading && (
                <div
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    background: "rgba(30, 41, 59, 0.85)",
                    color: "#fff",
                    zIndex: 2,
                    gap: 12,
                  }}
                >
                  <span className="spinner" style={{ width: 36, height: 36, borderWidth: 3, borderColor: "rgba(255,255,255,0.2)", borderTopColor: "#fff" }} />
                  <span style={{ fontSize: "0.88rem", fontWeight: 500 }}>Loading Official Admission PDF...</span>
                </div>
              )}
              {pdfError ? (
                <div style={{ padding: 40, textAlign: "center", color: "#fff", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", gap: 12 }}>
                  <p style={{ fontSize: "0.95rem", color: "#fca5a5" }}>{pdfError}</p>
                  <button
                    onClick={() => handleViewPdf(pdfModalCandidate)}
                    style={{
                      padding: "8px 18px",
                      background: "#2563eb",
                      color: "#fff",
                      border: "none",
                      borderRadius: "6px",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Retry
                  </button>
                </div>
              ) : pdfBlobUrl ? (
                <iframe
                  id="admission-pdf-iframe"
                  key={pdfBlobUrl}
                  title="Ph.D. Admission Form PDF Preview"
                  src={pdfBlobUrl}
                  style={{
                    width: "100%",
                    height: "100%",
                    border: "none",
                    display: "block",
                  }}
                />
              ) : null}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
