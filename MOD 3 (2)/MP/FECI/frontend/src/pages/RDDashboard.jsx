import React, { useEffect, useState, useMemo, useCallback } from "react";
import Header from "../components/Header";
import { interviewsAPI } from "../services/api";
import { useAuth, DEPARTMENTS, DEPARTMENT_NAMES } from "../context/AuthContext";
import { CasteBadge } from "../components/StatusBadge";
import { isCertificateFullyVerified } from "../utils/verification";

function normalizeDept(dept) {
  if (!dept) return "";
  const d = String(dept).trim().toUpperCase();
  if (d === "CE" || d === "CIV" || d === "CIVIL") return "Civil";
  if (d === "ME" || d === "MEC" || d === "MECHANICAL") return "Mechanical";
  if (d === "CHE" || d === "CHEMICAL") return "Chemical";
  if (d === "MCT" || d === "MTR" || d === "MECHATRONICS") return "Mechatronics";
  if (d === "EI" || d === "EIE") return "EI";
  return String(dept).trim();
}

// Department accent colours matching Rankings layout
const DEPT_ACCENT = {
  CSE:          "#1D4ED8",
  CS:           "#4338CA",
  IT:           "#0E7490",
  ECE:          "#15803D",
  EEE:          "#A16207",
  Chemical:     "#BE123C",
  Civil:        "#C2410C",
  Mechanical:   "#6D28D9",
  Mechatronics: "#0F766E",
  PHY:          "#7C3AED",
  ENG:          "#4F46E5",
  EI:           "#0284C7",
};

// Department SVG icons matching Rankings layout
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
  PHY: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(30 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(-30 12 12)"/>
    </svg>
  ),
  ENG: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>
    </svg>
  ),
  EI: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>
    </svg>
  ),
};

const CRITERIA_DEFINITIONS = [
  {
    key: "crit1",
    num: 1,
    title: "Competence of the candidate to conduct research in the chosen area",
    subtext: "Evaluates foundational research competence, domain readiness, and methodology aptitude.",
    max: 25,
  },
  {
    key: "crit2",
    num: 2,
    title: "Depth of understanding of concepts associated with the research area",
    subtext: "Assesses theoretical grounding, mastery of core subject concepts, and literature awareness.",
    max: 25,
  },
  {
    key: "crit3",
    num: 3,
    title: "Inquisitiveness and open-mindedness to explore new research questions and ideas",
    subtext: "Measures intellectual curiosity, critical inquiry, innovation capability, and openness to novel perspectives.",
    max: 25,
  },
  {
    key: "crit4",
    num: 4,
    title: "Question and answer performance",
    subtext: "Evaluates clarity of oral defense, problem articulation, viva responsiveness, and conceptual precision.",
    max: 25,
  },
];

export default function RDDashboard() {
  const { user, isRD } = useAuth();
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null);
  const [allCandidates, setAllCandidates] = useState([]);

  // Determine current evaluator member key based on logged-in stakeholder
  const isReadOnlyOversight = isRD || !user?.sheetKey;
  const currentMemberKey = user?.sheetKey || null;

  // Determine scope: global (RD / Director) vs department stakeholder (Roles 1-5)
  const isGlobalUser = isRD || user?.isGlobal || user?.department === "All";

  // List of visible departments: all 12 for global, or only assigned department for stakeholder
  const visibleDepts = useMemo(() => {
    if (!isGlobalUser && user?.department && user.department !== "All") {
      return [normalizeDept(user.department)];
    }
    return DEPARTMENTS;
  }, [isGlobalUser, user]);

  // Accordion state: map of deptCode -> boolean (whether expanded)
  const [openDepts, setOpenDepts] = useState(() => {
    if (!isGlobalUser && user?.department && user.department !== "All") {
      return { [normalizeDept(user.department)]: true };
    }
    return { CSE: true };
  });

  // Selected candidate for modal evaluation sheet
  const [selectedCandidateId, setSelectedCandidateId] = useState(null);

  // Search & filter
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All"); // "All" | "Submitted" | "Pending"

  // Form states map: candidateId -> { crit1, crit2, crit3, crit4, remarks, total }
  const [evalFormState, setEvalFormState] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = (message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Close modal on Escape key press
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && selectedCandidateId) {
        setSelectedCandidateId(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedCandidateId]);

  const toggleDept = (deptCode) => {
    setOpenDepts((prev) => ({
      ...prev,
      [deptCode]: !prev[deptCode],
    }));
  };

  const expandAllDepts = () => {
    const o = {};
    visibleDepts.forEach((d) => (o[d] = true));
    setOpenDepts(o);
  };

  const collapseAllDepts = () => {
    setOpenDepts({});
  };

  // Fetch all candidate records
  const fetchCandidateData = useCallback(async () => {
    try {
      setLoading(true);
      setFetchError(null);
      const res = await interviewsAPI.get();
      if (res.data?.success && res.data.data) {
        const rawList = res.data.data.allCandidates || [];

        // Filter: only candidates who are fully verified and marked Present (P)
        const seen = new Set();
        const presentVerified = rawList.filter((c) => {
          if (!isCertificateFullyVerified(c)) return false;
          const signVal = (c.sign || "").trim().toUpperCase();
          if (signVal !== "P") return false;
          if (c.department) {
            c.department = normalizeDept(c.department);
          }
          // For department stakeholders, optionally ensure department matches
          if (!isGlobalUser && user?.department && user.department !== "All") {
            if (normalizeDept(c.department) !== normalizeDept(user.department)) {
              return false;
            }
          }
          const key = `${c.applicantId || c.candidateId || c._id}_${c.department}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });

        setAllCandidates(presentVerified);

        // Initialize evaluation form state for each candidate using current stakeholder's sheet
        const formInit = {};
        presentVerified.forEach((c) => {
          const ie = c.internalEvaluation || {};
          const sheets = ie.sheets || {};
          const memberSheet = (currentMemberKey && sheets[currentMemberKey]) || sheets["director"] || {};

          const c1 = memberSheet.crit1 !== null && memberSheet.crit1 !== undefined && memberSheet.crit1 !== "" ? String(memberSheet.crit1) : "";
          const c2 = memberSheet.crit2 !== null && memberSheet.crit2 !== undefined && memberSheet.crit2 !== "" ? String(memberSheet.crit2) : "";
          const c3 = memberSheet.crit3 !== null && memberSheet.crit3 !== undefined && memberSheet.crit3 !== "" ? String(memberSheet.crit3) : "";
          const c4 = memberSheet.crit4 !== null && memberSheet.crit4 !== undefined && memberSheet.crit4 !== "" ? String(memberSheet.crit4) : "";

          const hasAny = [c1, c2, c3, c4].some((v) => v !== "");
          const computedTotal = hasAny
            ? +((Number(c1) || 0) + (Number(c2) || 0) + (Number(c3) || 0) + (Number(c4) || 0)).toFixed(2)
            : (memberSheet.total !== null && memberSheet.total !== undefined ? memberSheet.total : "");

          formInit[c._id] = {
            crit1: c1,
            crit2: c2,
            crit3: c3,
            crit4: c4,
            total: computedTotal,
            remarks: memberSheet.remarks || "",
          };
        });

        setEvalFormState(formInit);
      } else {
        setFetchError("Failed to fetch interview candidates.");
      }
    } catch (err) {
      console.error("Error fetching candidates:", err);
      setFetchError(err.response?.data?.detail || "Failed to load candidates from database.");
    } finally {
      setLoading(false);
    }
  }, [currentMemberKey, isGlobalUser, user]);

  useEffect(() => {
    fetchCandidateData();
  }, [fetchCandidateData]);

  // Department-wise grouping summary
  const departmentStats = useMemo(() => {
    const stats = {};
    DEPARTMENTS.forEach((d) => {
      stats[d] = {
        code: d,
        name: DEPARTMENT_NAMES[d] || d,
        candidates: [],
        total: 0,
        submittedCount: 0,
        pendingCount: 0,
      };
    });

    allCandidates.forEach((c) => {
      const d = normalizeDept(c.department);
      if (stats[d]) {
        stats[d].candidates.push(c);
        stats[d].total += 1;
        const form = evalFormState[c._id] || {};
        const isSubmitted = form.total !== "" && form.total !== undefined && form.total !== null;
        if (isSubmitted) {
          stats[d].submittedCount += 1;
        } else {
          stats[d].pendingCount += 1;
        }
      }
    });

    return stats;
  }, [allCandidates, evalFormState]);

  // Currently selected active candidate object (for modal evaluation sheet)
  const activeCandidate = useMemo(() => {
    if (!selectedCandidateId) return null;
    return allCandidates.find((c) => c._id === selectedCandidateId) || null;
  }, [selectedCandidateId, allCandidates]);

  // Candidate index in department
  const candidateIndexInDept = useMemo(() => {
    if (!activeCandidate) return -1;
    const deptCands = departmentStats[normalizeDept(activeCandidate.department)]?.candidates || [];
    return deptCands.findIndex((c) => c._id === activeCandidate._id);
  }, [activeCandidate, departmentStats]);

  const candidateDeptTotal = useMemo(() => {
    if (!activeCandidate) return 0;
    return departmentStats[normalizeDept(activeCandidate.department)]?.candidates?.length || 0;
  }, [activeCandidate, departmentStats]);

  // Navigation within department candidates
  const getPrevCandidateId = (currentCand) => {
    if (!currentCand) return null;
    const deptCands = departmentStats[normalizeDept(currentCand.department)]?.candidates || [];
    const idx = deptCands.findIndex((c) => c._id === currentCand._id);
    return idx > 0 ? deptCands[idx - 1]._id : null;
  };

  const getNextCandidateId = (currentCand) => {
    if (!currentCand) return null;
    const deptCands = departmentStats[normalizeDept(currentCand.department)]?.candidates || [];
    const idx = deptCands.findIndex((c) => c._id === currentCand._id);
    return idx < deptCands.length - 1 ? deptCands[idx + 1]._id : null;
  };

  // Handle criteria mark change
  const handleCritChange = (candId, critKey, rawValue) => {
    if (isReadOnlyOversight) return;
    setEvalFormState((prev) => {
      const current = prev[candId] || { crit1: "", crit2: "", crit3: "", crit4: "", total: "", remarks: "" };
      const updated = { ...current, [critKey]: rawValue };

      const c1 = parseFloat(updated.crit1);
      const c2 = parseFloat(updated.crit2);
      const c3 = parseFloat(updated.crit3);
      const c4 = parseFloat(updated.crit4);

      const hasAny = [c1, c2, c3, c4].some((v) => !isNaN(v));
      if (hasAny) {
        const sum = (isNaN(c1) ? 0 : c1) + (isNaN(c2) ? 0 : c2) + (isNaN(c3) ? 0 : c3) + (isNaN(c4) ? 0 : c4);
        updated.total = +sum.toFixed(2);
      } else {
        updated.total = "";
      }

      return {
        ...prev,
        [candId]: updated,
      };
    });
  };

  // Handle remarks change
  const handleRemarksChange = (candId, val) => {
    if (isReadOnlyOversight) return;
    setEvalFormState((prev) => ({
      ...prev,
      [candId]: {
        ...(prev[candId] || {}),
        remarks: val,
      },
    }));
  };

  // Save Evaluation for a candidate (persists to currentMemberKey)
  const handleSaveEvaluation = async (candidate) => {
    if (isReadOnlyOversight) {
      showToast("RD oversight mode is read-only. Evaluation marks cannot be modified.", "error");
      return;
    }
    const candId = candidate._id;
    const form = evalFormState[candId] || {};

    // Validate marks
    for (const crit of CRITERIA_DEFINITIONS) {
      const val = form[crit.key];
      if (val !== "" && val !== null && val !== undefined) {
        const num = Number(val);
        if (isNaN(num) || num < 0 || num > crit.max) {
          showToast(`Criterion "${crit.title}" must be between 0 and ${crit.max}.`, "error");
          return;
        }
      }
    }

    try {
      setSavingId(candId);
      const c1 = form.crit1 === "" || form.crit1 === null ? null : Number(form.crit1);
      const c2 = form.crit2 === "" || form.crit2 === null ? null : Number(form.crit2);
      const c3 = form.crit3 === "" || form.crit3 === null ? null : Number(form.crit3);
      const c4 = form.crit4 === "" || form.crit4 === null ? null : Number(form.crit4);

      const hasAny = [c1, c2, c3, c4].some((v) => v !== null);
      const computedTotal = hasAny
        ? +((c1 || 0) + (c2 || 0) + (c3 || 0) + (c4 || 0)).toFixed(2)
        : (form.total === "" || form.total === null ? null : Number(form.total));

      const payload = {
        member: currentMemberKey,
        crit1: c1,
        crit2: c2,
        crit3: c3,
        crit4: c4,
        total: computedTotal,
        remarks: form.remarks || "",
        department: candidate.department,
      };

      const res = await interviewsAPI.updateMemberEvaluation(candId, currentMemberKey, payload);

      if (res.data?.success) {
        const score50 = computedTotal !== null ? +(computedTotal * 0.5).toFixed(2) : 0;
        showToast(`Evaluation successfully saved for ${candidate.name} (Total: ${computedTotal}/100 • Score: ${score50}/50)`);
        await fetchCandidateData();
      } else {
        showToast(res.data?.message || "Failed to save evaluation.", "error");
      }
    } catch (err) {
      console.error("Save error:", err);
      showToast(err.response?.data?.detail || "Failed to save evaluation.", "error");
    } finally {
      setSavingId(null);
    }
  };

  const pageSubtitle = isGlobalUser
    ? "University Directorate · Multi-Department Candidate Interview Evaluation"
    : `${user?.roleTitle || user?.shortTitle || "Stakeholder Evaluator"} · Department of ${DEPARTMENT_NAMES[user?.department] || user?.department}`;

  return (
    <>
      <Header
        title="Internal Evaluation Sheet"
        subtitle={pageSubtitle}
      />

      {/* Floating Toast Notification */}
      {toast && (
        <div
          style={{
            position: "fixed",
            top: 24,
            right: 24,
            zIndex: 99999,
            padding: "14px 22px",
            borderRadius: 10,
            background: toast.type === "error" ? "#DC2626" : "#059669",
            color: "#FFFFFF",
            fontWeight: 700,
            boxShadow: "0 8px 24px rgba(0,0,0,0.2)",
            fontSize: "0.90rem",
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <span>{toast.type === "error" ? "⚠️" : "✓"}</span>
          <span>{toast.message}</span>
        </div>
      )}

      <div className="page-content" style={{ maxWidth: 1400, margin: "0 auto", padding: "24px 20px" }}>
        {/* Global Toolbar: Search, Status Filter & Accordion Expand/Collapse */}
        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #CBD5E1",
            borderRadius: 10,
            padding: "14px 18px",
            marginBottom: 20,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
            boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12, flex: 1, minWidth: 260 }}>
            <span style={{ color: "#64748B", fontSize: "1.05rem" }}>🔍</span>
            <input
              type="text"
              placeholder={isGlobalUser ? "Search candidate name, registration ID across departments..." : "Search candidate name, registration ID in department..."}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: "100%",
                maxWidth: 420,
                padding: "8px 12px",
                borderRadius: 6,
                border: "1px solid #CBD5E1",
                fontSize: "0.86rem",
                outline: "none",
              }}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            {/* Status Filter */}
            <div style={{ display: "flex", background: "#E2E8F0", padding: 2, borderRadius: 6 }}>
              {["All", "Submitted", "Pending"].map((filter) => (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setStatusFilter(filter)}
                  style={{
                    padding: "6px 14px",
                    borderRadius: 5,
                    border: "none",
                    background: statusFilter === filter ? "#FFFFFF" : "transparent",
                    color: statusFilter === filter ? "#0A2F7A" : "#64748B",
                    fontWeight: statusFilter === filter ? 700 : 500,
                    fontSize: "0.78rem",
                    cursor: "pointer",
                    boxShadow: statusFilter === filter ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                    transition: "all 0.15s ease",
                  }}
                >
                  {filter}
                </button>
              ))}
            </div>

            {/* Expand / Collapse All buttons (shown if more than 1 department) */}
            {visibleDepts.length > 1 && (
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  onClick={expandAllDepts}
                  style={{
                    background: "#F8FAFC",
                    border: "1px solid #CBD5E1",
                    color: "#334155",
                    padding: "6px 12px",
                    borderRadius: 6,
                    fontSize: "0.78rem",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Expand All
                </button>
                <button
                  type="button"
                  onClick={collapseAllDepts}
                  style={{
                    background: "#F8FAFC",
                    border: "1px solid #CBD5E1",
                    color: "#334155",
                    padding: "6px 12px",
                    borderRadius: 6,
                    fontSize: "0.78rem",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Collapse All
                </button>
              </div>
            )}
          </div>
        </div>

        {/* SECTION: Department Collapsible Accordions (Consistent across all stakeholders) */}
        <div>
          {loading ? (
            <div style={{ padding: "60px", textAlign: "center", color: "#64748B", background: "#FFFFFF", borderRadius: 10, border: "1px solid #CBD5E1" }}>
              <div style={{ fontSize: "2rem", marginBottom: 10 }}>⏳</div>
              <div style={{ fontWeight: 700, fontSize: "1rem", color: "#1E293B" }}>
                Loading Candidate &amp; Evaluation Records...
              </div>
            </div>
          ) : (
            visibleDepts.map((deptCode) => {
              const stat = departmentStats[deptCode] || { candidates: [], total: 0, submittedCount: 0, pendingCount: 0 };
              const deptFullName = DEPARTMENT_NAMES[deptCode] || deptCode;
              const accent = DEPT_ACCENT[deptCode] || "#1D4ED8";
              const isOpen = !!openDepts[deptCode];

              // Filter candidates for this department by search query and status filter
              const q = searchQuery.trim().toLowerCase();
              const deptCandidates = stat.candidates.filter((c) => {
                if (q) {
                  const matchesName = (c.name || "").toLowerCase().includes(q);
                  const matchesId = (c.dept_id || c.applicationId || c.applicantId || "").toLowerCase().includes(q);
                  const matchesEmail = (c.email || "").toLowerCase().includes(q);
                  if (!matchesName && !matchesId && !matchesEmail) return false;
                }
                const form = evalFormState[c._id] || {};
                const isSubmitted = form.total !== "" && form.total !== undefined && form.total !== null;
                if (statusFilter === "Submitted" && !isSubmitted) return false;
                if (statusFilter === "Pending" && isSubmitted) return false;
                return true;
              });

              const hasCandidates = stat.total > 0;
              const allEvaluated = hasCandidates && stat.submittedCount === stat.total;
              const partiallyEvaluated = hasCandidates && stat.submittedCount > 0 && !allEvaluated;

              return (
                <div
                  key={deptCode}
                  className={`accordion${isOpen ? " accordion-open" : ""}`}
                  style={{ marginBottom: 14 }}
                >
                  {/* Accordion Header */}
                  <button
                    type="button"
                    className="accordion-header"
                    onClick={() => toggleDept(deptCode)}
                    style={{ borderLeft: `4px solid ${accent}` }}
                  >
                    <div className="accordion-header-left">
                      {/* Department Icon Square */}
                      <span
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: 8,
                          background: `${accent}18`,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: accent,
                          flexShrink: 0,
                        }}
                      >
                        {DEPT_ICONS[deptCode] || (
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
                            <path d="M6 12v5c3 3 9 3 12 0v-5" />
                          </svg>
                        )}
                      </span>

                      <div>
                        <div className="accordion-title">
                          {deptCode} – {deptFullName}
                        </div>
                        <div style={{ fontSize: "0.72rem", color: "var(--text-faint)", marginTop: 1 }}>
                          Department-wise Shortlisting
                        </div>
                      </div>
                    </div>

                    {/* Right side: Candidate Progress Badge + Expand/Collapse Chevron */}
                    <div style={{ display: "flex", alignItems: "center", flexShrink: 0, gap: 12 }}>
                      <span
                        style={{
                          fontSize: "0.74rem",
                          fontWeight: 700,
                          padding: "3px 9px",
                          borderRadius: 12,
                          background: allEvaluated
                            ? "#DCFCE7"
                            : partiallyEvaluated
                            ? "#DBEAFE"
                            : hasCandidates
                            ? "#FEF3C7"
                            : "#F1F5F9",
                          color: allEvaluated
                            ? "#166534"
                            : partiallyEvaluated
                            ? "#1E40AF"
                            : hasCandidates
                            ? "#854D0E"
                            : "#94A3B8",
                        }}
                      >
                        {hasCandidates
                          ? allEvaluated
                            ? "✓ All Evaluated"
                            : `${stat.submittedCount}/${stat.total} Done`
                          : "0 Candidates"}
                      </span>

                      <span className="accordion-chevron">
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                        >
                          <polyline points="6 9 12 15 18 9" />
                        </svg>
                      </span>
                    </div>
                  </button>

                  {/* Accordion Body: Displays Department Candidates Table */}
                  <div className="accordion-body" style={{ padding: 0 }}>
                    {deptCandidates.length === 0 ? (
                      <div
                        className="no-data"
                        style={{
                          padding: "24px 20px",
                          textAlign: "center",
                          color: "var(--text-faint)",
                          fontSize: "0.85rem",
                          background: "#F8FAFC",
                        }}
                      >
                        {searchQuery || statusFilter !== "All"
                          ? `No candidates match the filter in ${deptFullName}.`
                          : `No candidates marked Present for interview in ${deptFullName}.`}
                      </div>
                    ) : (
                      <div style={{ overflowX: "auto" }}>
                        <table
                          className="data-table"
                          style={{
                            width: "100%",
                            borderCollapse: "collapse",
                            fontSize: "0.84rem",
                          }}
                        >
                          <thead>
                            <tr style={{ background: "#F8FAFC", borderBottom: "1px solid var(--border-light)" }}>
                              <th style={{ padding: "10px 14px", width: 50, textAlign: "center", fontWeight: 700, color: "var(--text-muted)" }}>
                                SI.
                              </th>
                              <th style={{ padding: "10px 14px", width: 140, textAlign: "left", fontWeight: 700, color: "var(--text-muted)" }}>
                                Applicant ID
                              </th>
                              <th style={{ padding: "10px 14px", textAlign: "left", fontWeight: 700, color: "var(--text-muted)" }}>
                                Candidate Name &amp; Email
                              </th>
                              <th style={{ padding: "10px 14px", width: 110, textAlign: "center", fontWeight: 700, color: "var(--text-muted)" }}>
                                Category
                              </th>
                              <th style={{ padding: "10px 14px", width: 100, textAlign: "center", fontWeight: 700, color: "var(--text-muted)" }}>
                                Attendance
                              </th>
                              <th style={{ padding: "10px 14px", width: 190, textAlign: "center", fontWeight: 700, color: "var(--text-muted)" }}>
                                Evaluation Status
                              </th>
                              <th style={{ padding: "10px 14px", width: 160, textAlign: "center", fontWeight: 700, color: "var(--text-muted)" }}>
                                Action
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {deptCandidates.map((c, idx) => {
                              const form = evalFormState[c._id] || {};
                              const isSubmitted = form.total !== "" && form.total !== undefined && form.total !== null;
                              const totalVal = isSubmitted ? form.total : null;
                              const score50Val = isSubmitted ? +(Number(totalVal) * 0.5).toFixed(2) : null;
                              const isCurrentlyOpen = selectedCandidateId === c._id;

                              return (
                                <tr
                                  key={c._id || idx}
                                  onClick={() => setSelectedCandidateId(c._id)}
                                  style={{
                                    borderBottom: "1px solid var(--border-light)",
                                    cursor: "pointer",
                                    background: isCurrentlyOpen ? "#EFF6FF" : "transparent",
                                    transition: "background 0.12s ease",
                                  }}
                                >
                                  <td style={{ padding: "10px 14px", textAlign: "center", color: "var(--text-muted)", fontWeight: 600 }}>
                                    {idx + 1}
                                  </td>
                                  <td style={{ padding: "10px 14px", whiteSpace: "nowrap" }}>
                                    <span
                                      className="candidate-id-badge"
                                      style={{
                                        fontFamily: "ui-monospace, monospace",
                                        fontWeight: 800,
                                        fontSize: "0.80rem",
                                        color: "#1E40AF",
                                        background: "#EFF6FF",
                                        border: "1px solid #BFDBFE",
                                        padding: "2px 8px",
                                        borderRadius: 4,
                                      }}
                                    >
                                      {c.dept_id || c.applicationId || c.applicantId || "—"}
                                    </span>
                                  </td>
                                  <td style={{ padding: "10px 14px" }}>
                                    <div style={{ fontWeight: 700, color: "var(--text-dark)" }}>
                                      {c.name}
                                    </div>
                                    <div style={{ fontSize: "0.74rem", color: "var(--text-faint)", marginTop: 1 }}>
                                      {c.email || "No email"} · {c.mode || "Full-Time"}
                                    </div>
                                  </td>
                                  <td style={{ padding: "10px 14px", textAlign: "center" }}>
                                    <CasteBadge caste={c.category || c.caste || "GENERAL"} />
                                  </td>
                                  <td style={{ padding: "10px 14px", textAlign: "center" }}>
                                    <span
                                      style={{
                                        fontSize: "0.74rem",
                                        fontWeight: 800,
                                        color: "#166534",
                                        background: "#DCFCE7",
                                        border: "1px solid #86EFAC",
                                        padding: "2px 7px",
                                        borderRadius: 12,
                                      }}
                                    >
                                      ✓ Present
                                    </span>
                                  </td>
                                  <td style={{ padding: "10px 14px", textAlign: "center" }}>
                                    {isSubmitted ? (
                                      <span
                                        style={{
                                          background: "#DCFCE7",
                                          border: "1px solid #86EFAC",
                                          color: "#166534",
                                          padding: "3px 9px",
                                          borderRadius: 12,
                                          fontSize: "0.76rem",
                                          fontWeight: 800,
                                          display: "inline-flex",
                                          alignItems: "center",
                                          gap: 4,
                                        }}
                                      >
                                        <span>✓</span>
                                        <span>{totalVal}/100 · {score50Val}/50</span>
                                      </span>
                                    ) : (
                                      <span
                                        style={{
                                          background: "#FEF3C7",
                                          border: "1px solid #FDE047",
                                          color: "#854D0E",
                                          padding: "3px 9px",
                                          borderRadius: 12,
                                          fontSize: "0.76rem",
                                          fontWeight: 700,
                                        }}
                                      >
                                        ⏳ Evaluation Pending
                                      </span>
                                    )}
                                  </td>
                                  <td style={{ padding: "10px 14px", textAlign: "center" }}>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedCandidateId(c._id);
                                      }}
                                      style={{
                                        background: isCurrentlyOpen ? "#1D4ED8" : "#EFF6FF",
                                        color: isCurrentlyOpen ? "#FFFFFF" : "#1D4ED8",
                                        border: isCurrentlyOpen ? "none" : "1.5px solid #BFDBFE",
                                        padding: "6px 14px",
                                        borderRadius: 6,
                                        fontSize: "0.78rem",
                                        fontWeight: 700,
                                        cursor: "pointer",
                                        whiteSpace: "nowrap",
                                        boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                                      }}
                                    >
                                      Open Sheet ➔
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
            })
          )}
        </div>
      </div>

      {/* ── Internal Evaluation Sheet Modal / Popup Overlay ───────────────── */}
      {activeCandidate && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setSelectedCandidateId(null);
            }
          }}
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 10000,
            background: "rgba(15, 23, 42, 0.65)",
            backdropFilter: "blur(4px)",
            WebkitBackdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
            overflowY: "auto",
          }}
        >
          <div
            style={{
              background: "#FFFFFF",
              borderRadius: 14,
              width: "100%",
              maxWidth: 960,
              maxHeight: "92vh",
              display: "flex",
              flexDirection: "column",
              boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(0, 0, 0, 0.1)",
              overflow: "hidden",
            }}
          >
            {/* Modal Header Bar */}
            <div
              style={{
                background: "linear-gradient(90deg, #0A2F7A 0%, #1742B8 100%)",
                color: "#FFFFFF",
                padding: "16px 24px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 12,
                flexShrink: 0,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <span style={{ fontSize: "1.4rem" }}>📝</span>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 800, color: "#FFFFFF" }}>
                      Internal Evaluation Sheet (Interview)
                    </h3>
                    <span
                      style={{
                        background: "rgba(255, 255, 255, 0.2)",
                        color: "#E0E7FF",
                        padding: "2px 9px",
                        borderRadius: 10,
                        fontSize: "0.72rem",
                        fontWeight: 700,
                      }}
                    >
                      {activeCandidate.department} · #{candidateIndexInDept + 1} of {candidateDeptTotal}
                    </span>
                  </div>
                  <div style={{ fontSize: "0.78rem", color: "#C7D2FE", marginTop: 2 }}>
                    {activeCandidate.name} ({activeCandidate.dept_id || activeCandidate.applicationId || activeCandidate.applicantId || "—"}) · Evaluator: <strong>{user?.roleTitle || user?.shortTitle || "Evaluator"}</strong>
                  </div>
                </div>
              </div>

              {/* Prev/Next & Close button */}
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <button
                  type="button"
                  title="Previous Candidate in Department"
                  disabled={!getPrevCandidateId(activeCandidate)}
                  onClick={() => setSelectedCandidateId(getPrevCandidateId(activeCandidate))}
                  style={{
                    background: "rgba(255, 255, 255, 0.15)",
                    border: "1px solid rgba(255, 255, 255, 0.25)",
                    color: "#FFFFFF",
                    padding: "6px 12px",
                    borderRadius: 6,
                    fontSize: "0.78rem",
                    fontWeight: 700,
                    cursor: !getPrevCandidateId(activeCandidate) ? "not-allowed" : "pointer",
                    opacity: !getPrevCandidateId(activeCandidate) ? 0.4 : 1,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  ◀ Prev
                </button>

                <button
                  type="button"
                  title="Next Candidate in Department"
                  disabled={!getNextCandidateId(activeCandidate)}
                  onClick={() => setSelectedCandidateId(getNextCandidateId(activeCandidate))}
                  style={{
                    background: "rgba(255, 255, 255, 0.15)",
                    border: "1px solid rgba(255, 255, 255, 0.25)",
                    color: "#FFFFFF",
                    padding: "6px 12px",
                    borderRadius: 6,
                    fontSize: "0.78rem",
                    fontWeight: 700,
                    cursor: !getNextCandidateId(activeCandidate) ? "not-allowed" : "pointer",
                    opacity: !getNextCandidateId(activeCandidate) ? 0.4 : 1,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  Next ▶
                </button>

                {/* Clear Close Button */}
                <button
                  type="button"
                  onClick={() => setSelectedCandidateId(null)}
                  title="Close Evaluation Sheet (Esc)"
                  style={{
                    background: "rgba(255, 255, 255, 0.2)",
                    border: "1px solid rgba(255, 255, 255, 0.35)",
                    color: "#FFFFFF",
                    width: 36,
                    height: 36,
                    borderRadius: 8,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                    fontSize: "1.15rem",
                    fontWeight: 800,
                    marginLeft: 6,
                    transition: "all 0.15s ease",
                  }}
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Modal Body: Scrollable Form */}
            <div style={{ padding: "22px 26px", overflowY: "auto", flex: 1 }}>
              {/* Candidate Identity Meta Header */}
              <div
                style={{
                  background: "#F8FAFC",
                  border: "1px solid #E2E8F0",
                  borderRadius: 10,
                  padding: "16px 20px",
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
                  gap: 14,
                  marginBottom: 22,
                }}
              >
                <div>
                  <span style={{ display: "block", fontSize: "0.70rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>
                    Registration / App ID
                  </span>
                  <span
                    style={{
                      fontFamily: "ui-monospace, monospace",
                      fontSize: "0.86rem",
                      fontWeight: 800,
                      color: "#1E40AF",
                      background: "#EFF6FF",
                      border: "1px solid #BFDBFE",
                      padding: "2px 8px",
                      borderRadius: 4,
                      display: "inline-block",
                      marginTop: 2,
                    }}
                  >
                    {activeCandidate.dept_id || activeCandidate.applicationId || activeCandidate.applicantId || "—"}
                  </span>
                </div>

                <div>
                  <span style={{ display: "block", fontSize: "0.70rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>
                    Candidate Name
                  </span>
                  <span style={{ fontSize: "0.95rem", fontWeight: 800, color: "#0F172A", display: "block", marginTop: 2 }}>
                    {activeCandidate.name}
                  </span>
                </div>

                <div>
                  <span style={{ display: "block", fontSize: "0.70rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>
                    Department
                  </span>
                  <span style={{ fontSize: "0.86rem", fontWeight: 700, color: "#334155", display: "block", marginTop: 2 }}>
                    {activeCandidate.department} – {DEPARTMENT_NAMES[activeCandidate.department] || activeCandidate.department}
                  </span>
                </div>

                <div>
                  <span style={{ display: "block", fontSize: "0.70rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>
                    Category / Caste
                  </span>
                  <div style={{ marginTop: 2 }}>
                    <CasteBadge caste={activeCandidate.category || activeCandidate.caste || "GENERAL"} />
                  </div>
                </div>

                <div>
                  <span style={{ display: "block", fontSize: "0.70rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>
                    Admission Mode
                  </span>
                  <span style={{ fontSize: "0.86rem", fontWeight: 600, color: "#334155", display: "block", marginTop: 2 }}>
                    {activeCandidate.mode || "Full-Time"}
                  </span>
                </div>

                <div>
                  <span style={{ display: "block", fontSize: "0.70rem", color: "#64748B", fontWeight: 700, textTransform: "uppercase" }}>
                    Interview Attendance
                  </span>
                  <span
                    style={{
                      display: "inline-block",
                      background: "#DCFCE7",
                      color: "#166534",
                      border: "1px solid #86EFAC",
                      fontSize: "0.75rem",
                      fontWeight: 800,
                      padding: "2px 8px",
                      borderRadius: 12,
                      marginTop: 2,
                    }}
                  >
                    ✓ Present
                  </span>
                </div>
              </div>

              {isReadOnlyOversight && (
                <div
                  style={{
                    background: "#EFF6FF",
                    border: "1.5px solid #93C5FD",
                    borderRadius: 8,
                    padding: "12px 16px",
                    marginBottom: 20,
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    color: "#1E40AF",
                    fontSize: "0.86rem",
                    fontWeight: 700,
                  }}
                >
                  <span style={{ fontSize: "1.2rem" }}>👁️</span>
                  <div>
                    <strong>Oversight &amp; Monitoring Mode (Read-Only)</strong>: As the Research Directorate / RD, you have institutional oversight. Evaluation marks can only be scored and submitted by designated evaluators and the Research Director.
                  </div>
                </div>
              )}

              {/* PTU Interview Evaluation Table (4 criteria of 25 marks each) */}
              <div style={{ marginBottom: 22 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <h4 style={{ margin: 0, fontSize: "0.96rem", fontWeight: 800, color: "#0F172A" }}>
                    PTU Interview Evaluation Form (4 Criteria · Max 25 Each)
                  </h4>
                  <span style={{ fontSize: "0.76rem", color: "#64748B" }}>
                    Evaluator: <strong>{user?.roleTitle || user?.shortTitle || "Evaluator"}</strong> · Max 100 (converted to 50)
                  </span>
                </div>

                <table style={{ width: "100%", borderCollapse: "collapse", border: "1.5px solid #CBD5E1", borderRadius: 8, overflow: "hidden" }}>
                  <thead>
                    <tr style={{ background: "#F1F5F9", borderBottom: "1.5px solid #CBD5E1" }}>
                      <th style={{ width: 50, padding: "11px 8px", textAlign: "center", fontSize: "0.78rem", fontWeight: 800, color: "#1E293B" }}>
                        SI. No.
                      </th>
                      <th style={{ padding: "11px 14px", textAlign: "left", fontSize: "0.78rem", fontWeight: 800, color: "#1E293B" }}>
                        Evaluation Criteria
                      </th>
                      <th style={{ width: 110, padding: "11px 10px", textAlign: "center", fontSize: "0.78rem", fontWeight: 800, color: "#1E293B" }}>
                        Max Marks
                      </th>
                      <th style={{ width: 140, padding: "11px 14px", textAlign: "center", fontSize: "0.78rem", fontWeight: 800, color: "#1E293B" }}>
                        Marks Awarded
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {CRITERIA_DEFINITIONS.map((crit, cIdx) => {
                      const currentVal = evalFormState[activeCandidate._id]?.[crit.key] ?? "";
                      const numVal = currentVal !== "" ? Number(currentVal) : null;
                      const isInvalid = numVal !== null && (isNaN(numVal) || numVal < 0 || numVal > crit.max);

                      return (
                        <tr
                          key={crit.key}
                          style={{
                            borderBottom: "1px solid #E2E8F0",
                            background: cIdx % 2 === 0 ? "#FFFFFF" : "#F8FAFC",
                          }}
                        >
                          <td style={{ textAlign: "center", fontWeight: 700, color: "#64748B", fontSize: "0.82rem", padding: "12px 8px" }}>
                            {crit.num}
                          </td>
                          <td style={{ padding: "12px 14px" }}>
                            <div style={{ fontWeight: 700, color: "#0F172A", fontSize: "0.86rem", marginBottom: 2 }}>
                              {crit.title}
                            </div>
                            <div style={{ fontSize: "0.74rem", color: "#64748B", lineHeight: 1.35 }}>
                              {crit.subtext}
                            </div>
                          </td>
                          <td style={{ textAlign: "center", fontWeight: 800, color: "#475569", fontSize: "0.86rem", padding: "12px 10px" }}>
                            {crit.max}
                          </td>
                          <td style={{ textAlign: "center", padding: "10px 14px" }}>
                            <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                              <input
                                type="number"
                                min="0"
                                max={crit.max}
                                step="0.5"
                                placeholder={isReadOnlyOversight ? "—" : "0 - 25"}
                                disabled={isReadOnlyOversight}
                                readOnly={isReadOnlyOversight}
                                value={currentVal}
                                onChange={(e) => handleCritChange(activeCandidate._id, crit.key, e.target.value)}
                                style={{
                                  width: 86,
                                  padding: "7px 10px",
                                  textAlign: "center",
                                  borderRadius: 6,
                                  border: isInvalid ? "2px solid #EF4444" : "1.5px solid #94A3B8",
                                  background: isInvalid ? "#FEF2F2" : "#FFFFFF",
                                  fontSize: "0.90rem",
                                  fontWeight: 700,
                                  color: "#0F172A",
                                  outline: "none",
                                }}
                              />
                              <span style={{ fontSize: "0.78rem", color: "#64748B", fontWeight: 600 }}>
                                / {crit.max}
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Calculated Scores & Remarks */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                  gap: 16,
                  marginBottom: 10,
                }}
              >
                {/* Score Summary Box */}
                <div
                  style={{
                    background: "#F0FDF4",
                    border: "1.5px solid #86EFAC",
                    borderRadius: 8,
                    padding: "16px 20px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <div>
                    <div style={{ fontSize: "0.72rem", color: "#166534", fontWeight: 800, textTransform: "uppercase" }}>
                      Auto-Calculated Evaluation Score
                    </div>
                    <div style={{ fontSize: "1.45rem", fontWeight: 900, color: "#15803D", marginTop: 2 }}>
                      {evalFormState[activeCandidate._id]?.total !== "" && evalFormState[activeCandidate._id]?.total !== undefined
                        ? `${evalFormState[activeCandidate._id]?.total} / 100`
                        : "— / 100"}
                    </div>
                  </div>

                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: "0.72rem", color: "#166534", fontWeight: 800, textTransform: "uppercase" }}>
                      Converted to 50 Marks (50%)
                    </div>
                    <div style={{ fontSize: "1.45rem", fontWeight: 900, color: "#047857", marginTop: 2 }}>
                      {evalFormState[activeCandidate._id]?.total !== "" && evalFormState[activeCandidate._id]?.total !== undefined
                        ? `${+(Number(evalFormState[activeCandidate._id]?.total) * 0.5).toFixed(2)} / 50`
                        : "— / 50"}
                    </div>
                  </div>
                </div>

                {/* Remarks Box */}
                <div>
                  <label
                    htmlFor={`remarks-${activeCandidate._id}`}
                    style={{ display: "block", fontSize: "0.74rem", fontWeight: 800, color: "#334155", marginBottom: 4, textTransform: "uppercase" }}
                  >
                    Assessment Remarks &amp; Feedback
                  </label>
                  <textarea
                    id={`remarks-${activeCandidate._id}`}
                    rows="2"
                    placeholder={isReadOnlyOversight ? "No remarks entered." : "Enter overall interview remarks, recommendations, or research observations..."}
                    disabled={isReadOnlyOversight}
                    readOnly={isReadOnlyOversight}
                    value={evalFormState[activeCandidate._id]?.remarks || ""}
                    onChange={(e) => handleRemarksChange(activeCandidate._id, e.target.value)}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: 6,
                      border: "1px solid #CBD5E1",
                      fontSize: "0.84rem",
                      outline: "none",
                      resize: "vertical",
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Modal Footer Bar */}
            <div
              style={{
                borderTop: "1px solid #E2E8F0",
                background: "#F8FAFC",
                padding: "14px 24px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexShrink: 0,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                {evalFormState[activeCandidate._id]?.total !== "" && evalFormState[activeCandidate._id]?.total !== undefined ? (
                  <span
                    style={{
                      background: "#DCFCE7",
                      border: "1px solid #86EFAC",
                      color: "#166534",
                      padding: "4px 10px",
                      borderRadius: 14,
                      fontSize: "0.76rem",
                      fontWeight: 800,
                    }}
                  >
                    ✓ Evaluated ({evalFormState[activeCandidate._id]?.total}/100 • {+(evalFormState[activeCandidate._id]?.total * 0.5).toFixed(2)}/50)
                  </span>
                ) : (
                  <span
                    style={{
                      background: "#FEF3C7",
                      border: "1px solid #FDE047",
                      color: "#854D0E",
                      padding: "4px 10px",
                      borderRadius: 14,
                      fontSize: "0.76rem",
                      fontWeight: 700,
                    }}
                  >
                    ⏳ Evaluation Pending
                  </span>
                )}
              </div>

              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <button
                  type="button"
                  onClick={() => setSelectedCandidateId(null)}
                  style={{
                    background: "#FFFFFF",
                    border: "1.5px solid #CBD5E1",
                    color: "#334155",
                    padding: "9px 20px",
                    borderRadius: 6,
                    fontSize: "0.84rem",
                    fontWeight: 700,
                    cursor: "pointer",
                    transition: "background 0.12s ease",
                  }}
                >
                  Close
                </button>

                {!isReadOnlyOversight && (
                  <button
                    type="button"
                    disabled={savingId === activeCandidate._id}
                    onClick={() => handleSaveEvaluation(activeCandidate)}
                    style={{
                      background: "linear-gradient(135deg, #1D4ED8 0%, #1E40AF 100%)",
                      color: "#FFFFFF",
                      border: "none",
                      padding: "9px 24px",
                      borderRadius: 6,
                      fontSize: "0.86rem",
                      fontWeight: 800,
                      cursor: savingId === activeCandidate._id ? "not-allowed" : "pointer",
                      boxShadow: "0 2px 6px rgba(29, 78, 216, 0.3)",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <span>{savingId === activeCandidate._id ? "⏳ Saving..." : "💾 Save Evaluation Marks"}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
