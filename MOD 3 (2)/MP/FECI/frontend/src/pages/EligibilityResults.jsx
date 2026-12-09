import React, { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { resultsAPI, emailAPI } from "../services/api";
import Header from "../components/Header";
import { useAuth } from "../context/AuthContext";
import { EligibilityBadge, DepartmentBadge, CasteBadge } from "../components/StatusBadge";
import useCandidateStream from "../hooks/useCandidateStream";

const DEPARTMENTS = [
  "CSE",
  "CS",
  "IT",
  "ECE",
  "EEE",
  "Chemical",
  "Civil",
  "Mechanical",
  "Mechatronics",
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
  Mechatronics: "Mechatronics Engineering",
  PHY: "Physics",
  ENG: "English",
  EI: "Electronics and Instrumentation",
  Chemistry: "Chemistry",
  CE: "Civil Engineering",
  MAT: "Mathematics",
};

const CASTE_CATEGORIES = [
  "GENERAL",
  "OBC",
  "MBC",
  "SC/ST",
  "EWS",
  "Other",
];

const STATUS_OPTIONS = [
  { value: "All", label: "All Status" },
  { value: "Eligible", label: "Eligible" },
];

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

const CheckIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="9 11 12 14 22 4"/>
    <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
  </svg>
);

export default function EligibilityResults() {
  const navigate = useNavigate();
  const [allCandidates, setAllCandidates] = useState([]);
  const [loading, setLoading]             = useState(true);
  const [fetchError, setFetchError]       = useState("");
  const [sendingEmails, setSendingEmails] = useState(false);
  const [emailAlert, setEmailAlert]       = useState(null);
  const [emailOverview, setEmailOverview] = useState({ directorDispatches: {}, hodBroadcasts: {}, hods: {} });
  const [actionLoading, setActionLoading] = useState({});
  const [isHodModalOpen, setIsHodModalOpen] = useState(false);
  const [editingDept, setEditingDept]     = useState(null);
  const { user, isResearchDirector, isHOD } = useAuth();
  const userDept = (!isResearchDirector && user?.department) ? user.department : "All";

  const [editHodForm, setEditHodForm]     = useState({ email: "", name: "", designation: "" });
  const [showLogDetails, setShowLogDetails] = useState(false);

  // Filter input states
  const [searchVal, setSearchVal]     = useState("");
  const [deptVal, setDeptVal]         = useState(userDept);
  const [categoryVal, setCategoryVal] = useState("All");
  const [statusVal, setStatusVal]     = useState("All");

  // Applied filters state
  const [appliedFilters, setAppliedFilters] = useState({
    search: "",
    dept: userDept,
    category: "All",
    status: "All",
  });

  useEffect(() => {
    if (!isResearchDirector && user?.department) {
      setDeptVal(user.department);
      setAppliedFilters((prev) => ({ ...prev, dept: user.department }));
    }
  }, [isResearchDirector, user?.department]);

  const fetchOverview = useCallback(async () => {
    try {
      const res = await emailAPI.getStatusOverview();
      if (res.data?.success && res.data?.data) {
        setEmailOverview(res.data.data);
      }
    } catch (e) {
      console.warn("Could not load email status overview", e);
    }
  }, []);

  const load = useCallback(async () => {
    setFetchError("");
    try {
      const res = await resultsAPI.get();
      const rawCandidates = res.data.data.eligibleCandidates || (res.data.data.allCandidates || []).filter(
        (c) => c.eligibilityStatus === "Eligible" || c.eligibility === "ELIGIBLE"
      );
      // Strictly display only eligible candidates. Exclude all ineligible candidates from the table.
      const eligibleOnly = rawCandidates.filter(
        (c) => c.eligibilityStatus === "Eligible" || c.eligibility === "ELIGIBLE"
      );
      setAllCandidates(eligibleOnly);
    } catch (err) {
      setFetchError("Failed to load eligibility records. Please ensure the backend server is running and try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    fetchOverview();
  }, [load, fetchOverview]);

  useCandidateStream(load);

  const handleApplyFilters = (e) => {
    if (e) e.preventDefault();
    setAppliedFilters({
      search: searchVal,
      dept: deptVal,
      category: categoryVal,
      status: statusVal,
    });
  };

  const handleClearFilters = () => {
    const resetDept = (!isResearchDirector && user?.department) ? user.department : "All";
    setSearchVal("");
    setDeptVal(resetDept);
    setCategoryVal("All");
    setStatusVal("All");
    setAppliedFilters({
      search: "",
      dept: resetDept,
      category: "All",
      status: "All",
    });
  };

  // Filtered pool based on search, dept, category, status - strictly eligible candidates
  const filtered = allCandidates.filter((c) => {
    if (c.eligibilityStatus !== "Eligible" && c.eligibility !== "ELIGIBLE") {
      return false;
    }
    const q = appliedFilters.search.trim().toLowerCase();
    const matchSearch =
      !q ||
      ((c.applicantId || c.applicant_id || c.candidateId) && String(c.applicantId || c.applicant_id || c.candidateId).toLowerCase().includes(q)) ||
      ((c.applicationId || c.application_id) && String(c.applicationId || c.application_id).toLowerCase().includes(q)) ||
      (c.name && c.name.toLowerCase().includes(q)) ||
      (c.email && c.email.toLowerCase().includes(q));

    const dept = c.department || c.category;
    const matchDept = appliedFilters.dept === "All" || dept === appliedFilters.dept;
    const matchCategory = appliedFilters.category === "All" || (c.caste || c.category) === appliedFilters.category;
    const matchStatus = appliedFilters.status === "All" || c.eligibilityStatus === appliedFilters.status;

    return matchSearch && matchDept && matchCategory && matchStatus;
  });

  const allDepts = Array.from(
    new Set([
      ...DEPARTMENTS,
      ...filtered.map((c) => c.department || c.category).filter(Boolean),
    ])
  );

  const visibleDepts =
    appliedFilters.dept === "All"
      ? allDepts.filter((d) => filtered.some((c) => (c.department || c.category) === d))
      : allDepts.filter((d) => d === appliedFilters.dept && filtered.some((c) => (c.department || c.category) === d));

  // ── Director sends specific department's list to its HOD ──────────────────
  const handleSendDeptListToHod = async (deptKey) => {
    const key = `send_hod_${deptKey}`;
    if (actionLoading[key]) return;
    setActionLoading((prev) => ({ ...prev, [key]: true }));
    setEmailAlert(null);
    try {
      const res = await emailAPI.sendDeptListToHod({ department: deptKey });
      const d = res.data?.data;
      setEmailAlert({
        type: res.data?.success ? "success" : "error",
        title: res.data?.success ? `Director Dispatch: ${deptKey} List Sent to HOD` : `Director Dispatch Failed: ${deptKey}`,
        message: res.data?.message || `Processed sending eligible candidates list for ${deptKey}.`,
        details: d,
        sentCount: d?.delivered ? 1 : 0,
        failedCount: d?.delivered ? 0 : 1,
      });
      fetchOverview();
    } catch (err) {
      setEmailAlert({
        type: "error",
        title: `Director Dispatch Failed: ${deptKey}`,
        message: err.response?.data?.detail || err.response?.data?.message || err.message || "Failed to dispatch list to HOD.",
      });
    } finally {
      setActionLoading((prev) => ({ ...prev, [key]: false }));
    }
  };

  // ── Director sends all department lists to respective HODs ───────────────
  const handleSendAllListsToHods = async () => {
    const key = "bulk_hod";
    if (actionLoading[key]) return;
    setActionLoading((prev) => ({ ...prev, [key]: true }));
    setEmailAlert(null);
    try {
      const res = await emailAPI.sendAllListsToHods();
      const payload = res.data;
      const d = payload?.data;
      const sentCount = d?.sentCount ?? 0;
      const failedCount = d?.failedCount ?? 0;
      setEmailAlert({
        type: payload?.success ? "success" : "error",
        title: payload?.success ? "Director: All Department Lists Dispatched to Respective HODs" : "Director Dispatch Incomplete",
        message: payload?.message || `Dispatched eligible lists to ${sentCount} HOD(s).`,
        sentCount,
        failedCount,
        details: d,
      });
      fetchOverview();
    } catch (err) {
      setEmailAlert({
        type: "error",
        title: "Director Dispatch Failed",
        message: err.response?.data?.detail || err.response?.data?.message || err.message || "Failed to dispatch department lists to HODs.",
      });
    } finally {
      setActionLoading((prev) => ({ ...prev, [key]: false }));
    }
  };

  // ── HOD broadcasts call letters to their department candidates ───────────
  const handleBroadcastDeptCandidates = async (deptKey) => {
    const key = `broadcast_${deptKey}`;
    if (actionLoading[key]) return;
    setActionLoading((prev) => ({ ...prev, [key]: true }));
    setEmailAlert(null);
    try {
      const res = await emailAPI.broadcastDeptCandidates(deptKey);
      const payload = res.data;
      const d = payload?.data;
      const sentCount = d?.sentCount ?? 0;
      const failedCount = d?.failedCount ?? 0;
      const skippedCount = d?.skippedCount ?? 0;
      setEmailAlert({
        type: payload?.success && sentCount > 0 ? "success" : (payload?.success ? "info" : "error"),
        title: `HOD Broadcast: ${deptKey} Department`,
        message: payload?.message || `Processed broadcast for ${deptKey}.`,
        sentCount,
        failedCount,
        skippedCount,
        details: d,
        department: deptKey,
      });
      fetchOverview();
    } catch (err) {
      setEmailAlert({
        type: "error",
        title: `HOD Broadcast Failed: ${deptKey}`,
        message: err.response?.data?.detail || err.response?.data?.message || err.message || `Failed to broadcast to ${deptKey} students.`,
      });
    } finally {
      setActionLoading((prev) => ({ ...prev, [key]: false }));
    }
  };

  // ── Open HOD Contact Editor Modal ─────────────────────────────────────────
  const handleOpenEditHod = (deptKey) => {
    const current = emailOverview.hods?.[deptKey] || {};
    setEditingDept(deptKey);
    setEditHodForm({
      email: current.email || `hod.${deptKey.toLowerCase()}@ptu.edu.in`,
      name: current.name || `Head of Department (${deptKey})`,
      designation: current.designation || "Professor & Head",
    });
    setIsHodModalOpen(true);
  };

  const handleSaveHod = async (e) => {
    if (e) e.preventDefault();
    if (!editingDept) return;
    try {
      await emailAPI.updateHod(editingDept, editHodForm);
      await fetchOverview();
      setIsHodModalOpen(false);
      setEditingDept(null);
    } catch (err) {
      alert("Failed to update HOD contact: " + (err.response?.data?.detail || err.message));
    }
  };

  // ── Legacy Bulk Call Letter Sender ────────────────────────────────────────
  const handleSendEmails = async () => {
    if (sendingEmails) return;
    setSendingEmails(true);
    setEmailAlert(null);
    try {
      const res = await emailAPI.sendAllEligible();
      const payload = res.data;
      const d = payload?.data;
      const sentCount = d?.sentCount ?? 0;
      const failedCount = d?.failedCount ?? 0;
      const skippedCount = d?.skippedCount ?? 0;
      const isConfigured = d?.smtpConfigured ?? false;

      if (payload?.success && sentCount > 0) {
        setEmailAlert({
          type: "success",
          title: "Broadcast to All Eligible Students",
          message: `✉️ Successfully sent interview call letters to ${sentCount} eligible candidate(s)!`,
          details: d,
          sentCount,
          failedCount,
          skippedCount,
          isConfigured,
        });
      } else {
        const errorMsg = payload?.message || d?.message || "Failed to dispatch call letters.";
        setEmailAlert({
          type: "error",
          title: "Call Letter Broadcast Incomplete",
          message: errorMsg,
          details: d,
          sentCount,
          failedCount,
          skippedCount,
          isConfigured,
        });
      }
      fetchOverview();
    } catch (err) {
      setEmailAlert({
        type: "error",
        title: "Broadcast Exception",
        message: err.response?.data?.detail || err.response?.data?.message || err.message || "Failed to dispatch call letters. Please check backend connection.",
      });
    } finally {
      setSendingEmails(false);
    }
  };

  const hasActiveFilters =
    appliedFilters.search ||
    appliedFilters.dept !== "All" ||
    appliedFilters.category !== "All" ||
    appliedFilters.status !== "All";

  if (loading) {
    return (
      <>
        <Header title="Eligibility Results" />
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
      <Header title="Eligibility Results" />
      <div className="page-content">
        {/* ── Error Banner ──────────────────────────────────────────── */}
        {fetchError && (
          <div style={{
            display: "flex", alignItems: "center", gap: 10,
            padding: "12px 16px", background: "#FEF2F2",
            border: "1px solid #FECACA", borderRadius: "var(--radius-md, 8px)",
            marginBottom: 16, fontSize: "0.85rem", color: "#991B1B", lineHeight: 1.5,
          }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
            <span>{fetchError}</span>
          </div>
        )}
        {/* ── Empty State ──────────────────────────────────────────── */}
        {allCandidates.length === 0 ? (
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
              No Candidate Records Found
            </div>
            <div style={{ fontSize: "0.88rem", color: "var(--text-muted)" }}>
              No candidate records found in MongoDB database (<code>feci.candidates</code>).
            </div>
          </div>
        ) : (
          <>
            {/* ── Director & HOD Communication Control Center ──────── */}
            <div
              className="card"
              style={{
                marginBottom: 24,
                border: "1px solid #C7D2FE",
                background: "linear-gradient(180deg, #F8FAFC 0%, #EEF2FF 100%)",
                boxShadow: "var(--shadow-sm)",
                borderRadius: "var(--radius-lg, 12px)",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  padding: "16px 20px",
                  borderBottom: "1px solid #E0E7FF",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 12,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 8,
                      background: "#0A2F7A",
                      color: "#fff",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "1.1rem",
                    }}
                  >
                    ✉️
                  </span>
                  <div>
                    <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700, color: "#0A2F7A" }}>
                      Director &amp; Department HOD Communication Portal
                    </h3>
                    <p style={{ margin: 0, fontSize: "0.78rem", color: "var(--text-muted)" }}>
                      Two-stage dispatch: Director sends verified eligible lists to HODs &bull; HODs broadcast interview call letters to students
                    </p>
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => {
                      setEditingDept(visibleDepts[0] || "CSE");
                      const cur = emailOverview.hods?.[visibleDepts[0] || "CSE"] || {};
                      setEditHodForm({
                        email: cur.email || `hod.${(visibleDepts[0] || "CSE").toLowerCase()}@ptu.edu.in`,
                        name: cur.name || `Head of Department`,
                        designation: cur.designation || "Professor & Head",
                      });
                      setIsHodModalOpen(true);
                    }}
                    style={{
                      padding: "7px 14px",
                      fontSize: "0.82rem",
                      fontWeight: 600,
                      background: "#fff",
                      borderColor: "#C7D2FE",
                      color: "#3730A3",
                    }}
                    title="Configure HOD contact emails for all departments"
                  >
                    ⚙️ Manage HOD Emails
                  </button>
                </div>
              </div>

              {/* Dual Workflow Action Grid */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))",
                  gap: 16,
                  padding: "18px 20px",
                }}
              >
                {/* Workflow 1: Director to HOD */}
                <div
                  style={{
                    background: "#ffffff",
                    borderRadius: "8px",
                    border: "1px solid #E2E8F0",
                    padding: "16px 18px",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                  }}
                >
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                      <span style={{ background: "#DBEAFE", color: "#1D4ED8", padding: "2px 8px", borderRadius: 4, fontSize: "0.74rem", fontWeight: 700 }}>
                        STAGE 1 &bull; DIRECTOR
                      </span>
                      <strong style={{ fontSize: "0.92rem", color: "var(--text-dark)" }}>Send Department Lists to HODs</strong>
                    </div>
                    <p style={{ margin: "0 0 14px 0", fontSize: "0.82rem", color: "var(--text-muted)", lineHeight: 1.45 }}>
                      Allow the Director to dispatch each department’s verified eligible candidate list to the respective HOD’s registered email address. Each HOD receives only their department’s roster with interview schedule.
                    </p>
                  </div>

                  <button
                    type="button"
                    className="btn"
                    onClick={handleSendAllListsToHods}
                    disabled={actionLoading["bulk_hod"] || allCandidates.length === 0}
                    style={{
                      padding: "9px 16px",
                      fontSize: "0.85rem",
                      fontWeight: 700,
                      borderRadius: "6px",
                      background: "#0A2F7A",
                      color: "#ffffff",
                      border: "none",
                      boxShadow: "0 2px 8px rgba(10, 47, 122, 0.25)",
                      cursor: actionLoading["bulk_hod"] || allCandidates.length === 0 ? "not-allowed" : "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "8px",
                    }}
                  >
                    {actionLoading["bulk_hod"] ? (
                      <>
                        <span className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} />
                        Dispatching to All HODs...
                      </>
                    ) : (
                      <>
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                          <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
                          <polyline points="22,6 12,13 2,6"/>
                        </svg>
                        Director: Send All Department Lists to Respective HODs
                      </>
                    )}
                  </button>
                </div>

                {/* Workflow 2: HOD to Students */}
                <div
                  style={{
                    background: "#ffffff",
                    borderRadius: "8px",
                    border: "1px solid #E2E8F0",
                    padding: "16px 18px",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                  }}
                >
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                      <span style={{ background: "#D1FAE5", color: "#065F46", padding: "2px 8px", borderRadius: 4, fontSize: "0.74rem", fontWeight: 700 }}>
                        STAGE 2 &bull; HOD BROADCAST
                      </span>
                      <strong style={{ fontSize: "0.92rem", color: "var(--text-dark)" }}>Broadcast Call Letters to Students</strong>
                    </div>
                    <p style={{ margin: "0 0 14px 0", fontSize: "0.82rem", color: "var(--text-muted)", lineHeight: 1.45 }}>
                      Department HODs broadcast personalized Ph.D. interview call letters to all eligible students using their registered email addresses, including certificate verification and research guidelines.
                    </p>
                  </div>

                  <button
                    type="button"
                    className="btn"
                    onClick={handleSendEmails}
                    disabled={sendingEmails || allCandidates.length === 0}
                    style={{
                      padding: "9px 16px",
                      fontSize: "0.85rem",
                      fontWeight: 700,
                      borderRadius: "6px",
                      background: "linear-gradient(135deg, #10B981 0%, #059669 100%)",
                      color: "#ffffff",
                      border: "none",
                      boxShadow: "0 2px 8px rgba(16, 185, 129, 0.25)",
                      cursor: sendingEmails || allCandidates.length === 0 ? "not-allowed" : "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "8px",
                    }}
                  >
                    {sendingEmails ? (
                      <>
                        <span className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} />
                        Broadcasting to All Students...
                      </>
                    ) : (
                      <>
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                          <path d="M22 2L11 13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>
                        </svg>
                        HODs: Broadcast Call Letters to All Eligible Candidates
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* ── Email Delivery Alert Banner ─────────────────────────── */}
            {emailAlert && (
              <div
                style={{
                  padding: "16px 20px",
                  borderRadius: "8px",
                  fontSize: "0.88rem",
                  background: emailAlert.type === "success" ? "#ECFDF5" : (emailAlert.type === "info" ? "#EFF6FF" : "#FEF2F2"),
                  color: emailAlert.type === "success" ? "#065F46" : (emailAlert.type === "info" ? "#1E40AF" : "#991B1B"),
                  border: `1px solid ${emailAlert.type === "success" ? "#A7F3D0" : (emailAlert.type === "info" ? "#BFDBFE" : "#FECACA")}`,
                  boxShadow: "var(--shadow-sm)",
                  marginBottom: 20,
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: "1.1rem" }}>
                      {emailAlert.type === "success" ? "✓" : (emailAlert.type === "info" ? "ℹ️" : "✕")}
                    </span>
                    <strong style={{ fontSize: "0.95rem" }}>
                      {emailAlert.title || (emailAlert.type === "success" ? "Email Delivery Confirmed" : "Email Notification")}
                    </strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEmailAlert(null)}
                    style={{ border: "none", background: "none", cursor: "pointer", fontSize: "1.05rem", color: "inherit", opacity: 0.7 }}
                    title="Dismiss"
                  >
                    ✕
                  </button>
                </div>

                <div style={{ fontSize: "0.86rem", lineHeight: 1.45 }}>
                  {emailAlert.message}
                </div>

                {emailAlert.sentCount !== undefined && (
                  <div style={{ display: "flex", gap: "10px", marginTop: "4px", flexWrap: "wrap", alignItems: "center" }}>
                    <span style={{ padding: "3px 10px", borderRadius: "12px", fontSize: "0.78rem", fontWeight: 700, background: "#D1FAE5", color: "#065F46" }}>
                      ✓ Delivered: {emailAlert.sentCount}
                    </span>
                    {emailAlert.skippedCount !== undefined && emailAlert.skippedCount > 0 && (
                      <span style={{ padding: "3px 10px", borderRadius: "12px", fontSize: "0.78rem", fontWeight: 700, background: "#FEF3C7", color: "#92400E" }}>
                        ⚠️ Skipped (Invalid/Blank Email): {emailAlert.skippedCount}
                      </span>
                    )}
                    {emailAlert.failedCount !== undefined && emailAlert.failedCount > 0 && (
                      <span style={{ padding: "3px 10px", borderRadius: "12px", fontSize: "0.78rem", fontWeight: 700, background: "#FEE2E2", color: "#991B1B" }}>
                        ✕ Failed: {emailAlert.failedCount}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ── Eligibility Results Department-wise Cards ──────────── */}
            {filtered.length === 0 ? (
              <div className="card">
                <div className="table-wrapper">
                  <div className="no-data" style={{ padding: "40px 20px" }}>
                    <span className="no-data-icon">📋</span>
                    {hasActiveFilters
                      ? "No eligible candidates match the selected criteria."
                      : "No eligible candidate records available."}
                  </div>
                </div>
              </div>
            ) : (
              visibleDepts.map((deptKey) => {
                const deptCandidates = filtered.filter((c) => (c.department || c.category) === deptKey);
                if (deptCandidates.length === 0) return null;

                const hodInfo = emailOverview.hods?.[deptKey] || {
                  name: `Head of Department (${deptKey})`,
                  email: `hod.${deptKey.toLowerCase()}@ptu.edu.in`,
                  designation: "Professor & Head",
                };

                const directorDispatch = emailOverview.directorDispatches?.[deptKey];
                const hodBroadcast = emailOverview.hodBroadcasts?.[deptKey];

                const isHodSending = actionLoading[`send_hod_${deptKey}`];
                const isBroadcasting = actionLoading[`broadcast_${deptKey}`];

                return (
                  <div
                    key={deptKey}
                    className="card"
                    style={{ marginBottom: 24, overflow: "hidden" }}
                  >
                    {/* Department Header */}
                    <div
                      className="card-header"
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "14px 20px",
                        background: "#F8FAFC",
                        borderBottom: "1px solid var(--border-light, #E2E8F0)",
                        flexWrap: "wrap",
                        gap: 10,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <DepartmentBadge category={deptKey} />
                        <h3 style={{ margin: 0, fontSize: "1.02rem", fontWeight: 700, color: "var(--text-dark)" }}>
                          {deptKey} – {DEPARTMENT_NAMES[deptKey] || `${deptKey} Department`}
                        </h3>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                        {/* HOD Email Badge */}
                        <div
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            background: "#EEF2FF",
                            border: "1px solid #C7D2FE",
                            borderRadius: 16,
                            padding: "3px 10px",
                            fontSize: "0.75rem",
                            color: "#3730A3",
                          }}
                        >
                          <span>👤 HOD: <strong>{hodInfo.email}</strong></span>
                          <button
                            type="button"
                            onClick={() => handleOpenEditHod(deptKey)}
                            title="Edit HOD Contact Information"
                            style={{
                              border: "none",
                              background: "none",
                              cursor: "pointer",
                              fontSize: "0.85rem",
                              padding: "0 2px",
                              lineHeight: 1,
                            }}
                          >
                            ✏️
                          </button>
                        </div>

                        {/* Candidate Count */}
                        <span
                          style={{
                            background: "var(--blue-xlight)",
                            color: "var(--blue-primary)",
                            border: "1px solid var(--blue-light)",
                            borderRadius: 20,
                            padding: "2px 10px",
                            fontSize: "0.75rem",
                            fontWeight: 700,
                          }}
                        >
                          {deptCandidates.length} {deptCandidates.length === 1 ? "Eligible Candidate" : "Eligible Candidates"}
                        </span>
                      </div>
                    </div>

                    {/* Department Email Dispatch Toolbar */}
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "10px 20px",
                        background: "#F1F5F9",
                        borderBottom: "1px solid #E2E8F0",
                        flexWrap: "wrap",
                        gap: 10,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                        {/* Director Action: Send to HOD */}
                        <button
                          type="button"
                          className="btn"
                          onClick={() => handleSendDeptListToHod(deptKey)}
                          disabled={isHodSending}
                          style={{
                            padding: "6px 14px",
                            fontSize: "0.82rem",
                            fontWeight: 600,
                            borderRadius: "6px",
                            background: "#0A2F7A",
                            color: "#ffffff",
                            border: "none",
                            cursor: isHodSending ? "not-allowed" : "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "6px",
                            boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
                          }}
                          title={`Send ${deptKey} eligible candidates list to HOD (${hodInfo.email})`}
                        >
                          {isHodSending ? (
                            <>
                              <span className="spinner" style={{ width: 13, height: 13, borderWidth: 2 }} />
                              Sending to HOD...
                            </>
                          ) : (
                            <>
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                                <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
                                <polyline points="22,6 12,13 2,6"/>
                              </svg>
                              Director: Send List to HOD
                            </>
                          )}
                        </button>

                        {/* HOD Action: Broadcast to Students */}
                        <button
                          type="button"
                          className="btn"
                          onClick={() => handleBroadcastDeptCandidates(deptKey)}
                          disabled={isBroadcasting}
                          style={{
                            padding: "6px 14px",
                            fontSize: "0.82rem",
                            fontWeight: 600,
                            borderRadius: "6px",
                            background: "linear-gradient(135deg, #10B981 0%, #059669 100%)",
                            color: "#ffffff",
                            border: "none",
                            cursor: isBroadcasting ? "not-allowed" : "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "6px",
                            boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
                          }}
                          title={`Broadcast Interview Call Letters to all ${deptCandidates.length} eligible students in ${deptKey}`}
                        >
                          {isBroadcasting ? (
                            <>
                              <span className="spinner" style={{ width: 13, height: 13, borderWidth: 2 }} />
                              Broadcasting to Students...
                            </>
                          ) : (
                            <>
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                                <path d="M22 2L11 13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>
                              </svg>
                              HOD: Broadcast to {deptKey} Students ({deptCandidates.length})
                            </>
                          )}
                        </button>
                      </div>

                      {/* Department Status Badges */}
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: "0.76rem" }}>
                        {/* Director-to-HOD Status */}
                        {directorDispatch?.delivered ? (
                          <span style={{ background: "#DCFCE7", color: "#15803D", border: "1px solid #86EFAC", padding: "2px 8px", borderRadius: 12, fontWeight: 600 }}>
                            ✓ List Delivered to HOD
                          </span>
                        ) : (
                          <span style={{ background: "#FEF3C7", color: "#B45309", border: "1px solid #FDE68A", padding: "2px 8px", borderRadius: 12, fontWeight: 500 }}>
                            ● List Pending to HOD
                          </span>
                        )}

                        {/* HOD Broadcast Status */}
                        {hodBroadcast?.sentCount > 0 ? (
                          <span style={{ background: "#EFF6FF", color: "#1D4ED8", border: "1px solid #BFDBFE", padding: "2px 8px", borderRadius: 12, fontWeight: 600 }}>
                            ✓ Broadcasted ({hodBroadcast.sentCount}/{deptCandidates.length})
                          </span>
                        ) : (
                          <span style={{ background: "#F1F5F9", color: "#64748B", border: "1px solid #CBD5E1", padding: "2px 8px", borderRadius: 12, fontWeight: 500 }}>
                            ● Broadcast Pending
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Department Candidates Table */}
                    <div className="table-wrapper">
                      <table>
                        <thead>
                          <tr>
                            <th className="col-slno" style={{ width: 70, minWidth: 70, textAlign: "center" }}>Sl.No</th>
                            <th>Applicant ID</th>
                            <th>Candidate Name</th>
                            <th>Registered Email</th>
                            <th>Department</th>
                            <th>Category</th>
                            <th>Entrance Score</th>
                            <th>Eligibility Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {deptCandidates.map((c, i) => (
                            <tr key={c._id || i}>
                              <td className="col-slno" style={{ color: "var(--text-muted)", fontSize: "0.85rem", width: 70, minWidth: 70, textAlign: "center", whiteSpace: "nowrap" }}>
                                {i + 1}
                              </td>
                              <td style={{ whiteSpace: "nowrap" }}>
                                <span className="candidate-id-badge">
                                  {c.applicantId || c.applicant_id || c.candidateId || "—"}
                                </span>
                              </td>
                              <td style={{ fontWeight: 600, color: "var(--text-dark)", minWidth: 140 }}>
                                {c.name}
                              </td>
                              <td style={{ fontSize: "0.82rem", color: c.email ? "var(--text-body)" : "#DC2626", fontFamily: c.email ? "inherit" : "italic" }}>
                                {c.email || "Missing Email"}
                              </td>
                              <td>
                                <DepartmentBadge category={c.department || c.category} />
                              </td>
                              <td>
                                <CasteBadge caste={c.caste || c.category} />
                              </td>
                              <td>
                                <span
                                  className="score-value"
                                  style={{
                                    color: "var(--success)",
                                  }}
                                >
                                  {c.entranceExamScore != null ? c.entranceExamScore : c.entranceScore != null ? c.entranceScore : "—"}
                                </span>
                              </td>
                              <td>
                                <EligibilityBadge status={c.eligibilityStatus} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })
            )}

            {/* ── Page Navigation Footer ─────────────────────────────── */}
            <div style={{ marginTop: "32px", display: "flex", flexDirection: "column", alignItems: "center", gap: "16px" }}>
              <div className="page-nav-footer" style={{ marginTop: 0 }}>
                <button
                  className="btn-next"
                  disabled={allCandidates.length === 0}
                  onClick={() => navigate("/interviews")}
                  title="Proceed to Interview Conduction"
                >
                  Next
                  <span className="btn-next-arrow">→</span>
                </button>
              </div>
            </div>

            {/* ── HOD Email Management Modal ──────────────────────────── */}
            {isHodModalOpen && (
              <div
                style={{
                  position: "fixed",
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  background: "rgba(15, 23, 42, 0.6)",
                  backdropFilter: "blur(4px)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  zIndex: 9999,
                  padding: 16,
                }}
              >
                <div
                  style={{
                    background: "#ffffff",
                    borderRadius: "12px",
                    maxWidth: "520px",
                    width: "100%",
                    boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.2)",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      padding: "16px 20px",
                      background: "#0A2F7A",
                      color: "#ffffff",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <div>
                      <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700 }}>
                        Configure Head of Department (HOD)
                      </h3>
                      <p style={{ margin: "2px 0 0 0", fontSize: "0.76rem", color: "#BFDBFE" }}>
                        Department: <strong>{editingDept} &ndash; {DEPARTMENT_NAMES[editingDept]}</strong>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsHodModalOpen(false)}
                      style={{ background: "none", border: "none", color: "#ffffff", fontSize: "1.2rem", cursor: "pointer" }}
                    >
                      ✕
                    </button>
                  </div>

                  <form onSubmit={handleSaveHod} style={{ padding: "20px" }}>
                    <div style={{ marginBottom: 14 }}>
                      <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, color: "var(--text-dark)", marginBottom: 4 }}>
                        Select Department to Edit
                      </label>
                      <select
                        value={editingDept || ""}
                        onChange={(e) => {
                          const newDept = e.target.value;
                          setEditingDept(newDept);
                          const cur = emailOverview.hods?.[newDept] || {};
                          setEditHodForm({
                            email: cur.email || `hod.${newDept.toLowerCase()}@ptu.edu.in`,
                            name: cur.name || `Head of Department (${newDept})`,
                            designation: cur.designation || "Professor & Head",
                          });
                        }}
                        style={{
                          width: "100%",
                          padding: "8px 10px",
                          borderRadius: "6px",
                          border: "1px solid #CBD5E1",
                          fontSize: "0.88rem",
                        }}
                      >
                        {DEPARTMENTS.map((d) => (
                          <option key={d} value={d}>
                            {d} &ndash; {DEPARTMENT_NAMES[d] || d}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div style={{ marginBottom: 14 }}>
                      <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, color: "var(--text-dark)", marginBottom: 4 }}>
                        HOD Official Email Address <span style={{ color: "#DC2626" }}>*</span>
                      </label>
                      <input
                        type="email"
                        required
                        value={editHodForm.email}
                        onChange={(e) => setEditHodForm({ ...editHodForm, email: e.target.value })}
                        placeholder="e.g. hod.cse@ptu.edu.in or your-test-email@gmail.com"
                        style={{
                          width: "100%",
                          padding: "8px 10px",
                          borderRadius: "6px",
                          border: "1px solid #CBD5E1",
                          fontSize: "0.88rem",
                        }}
                      />
                      <small style={{ color: "var(--text-muted)", fontSize: "0.72rem", marginTop: 4, display: "block" }}>
                        💡 To test receiving real emails, you can enter your personal email address here.
                      </small>
                    </div>

                    <div style={{ marginBottom: 14 }}>
                      <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, color: "var(--text-dark)", marginBottom: 4 }}>
                        HOD Name
                      </label>
                      <input
                        type="text"
                        value={editHodForm.name}
                        onChange={(e) => setEditHodForm({ ...editHodForm, name: e.target.value })}
                        placeholder="e.g. Dr. E. Sivasankar"
                        style={{
                          width: "100%",
                          padding: "8px 10px",
                          borderRadius: "6px",
                          border: "1px solid #CBD5E1",
                          fontSize: "0.88rem",
                        }}
                      />
                    </div>

                    <div style={{ marginBottom: 18 }}>
                      <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, color: "var(--text-dark)", marginBottom: 4 }}>
                        Designation
                      </label>
                      <input
                        type="text"
                        value={editHodForm.designation}
                        onChange={(e) => setEditHodForm({ ...editHodForm, designation: e.target.value })}
                        placeholder="e.g. Professor & Head"
                        style={{
                          width: "100%",
                          padding: "8px 10px",
                          borderRadius: "6px",
                          border: "1px solid #CBD5E1",
                          fontSize: "0.88rem",
                        }}
                      />
                    </div>

                    <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                      <button
                        type="button"
                        className="btn btn-outline"
                        onClick={() => setIsHodModalOpen(false)}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="btn btn-primary"
                      >
                        Save HOD Details
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
