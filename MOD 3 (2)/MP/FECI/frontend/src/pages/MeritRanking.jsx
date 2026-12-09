import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { meritRankingAPI } from "../services/api";
import Header from "../components/Header";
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
};

export default function MeritRanking() {
  const navigate = useNavigate();
  const [data, setData] = useState({ summary: {}, departmentRankings: {}, allCandidates: [] });
  const [loading, setLoading] = useState(true);
  const [recalculating, setRecalculating] = useState(false);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [toast, setToast] = useState(null);

  // Config weights & limits
  const [configState, setConfigState] = useState({
    entranceWeight: 70,
    interviewWeight: 30,
    shortlistLimit: 3,
    waitlistLimit: 2,
  });

  // Toolbar Filter States
  const [selectedDept, setSelectedDept] = useState("All");
  const [selectedCaste, setSelectedCaste] = useState("All");
  const [selectedState, setSelectedState] = useState("All");
  const [selectedStatus, setSelectedStatus] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");

  const showToast = (message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchMeritRankings = async () => {
    try {
      setLoading(true);
      const res = await meritRankingAPI.get(configState);
      if (res.data.success) {
        setData(res.data.data);
      }
    } catch (err) {
      showToast(err.response?.data?.message || "Failed to load merit rankings", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMeritRankings();
  }, []);

  const handleRecalculate = async () => {
    try {
      setRecalculating(true);
      const res = await meritRankingAPI.recalculate(configState);
      if (res.data.success) {
        setData(res.data.data);
        showToast("Merit shortlisting completed successfully! Final shortlisting results saved to MongoDB.");
        setShowConfigModal(false);
      }
    } catch (err) {
      showToast(err.response?.data?.message || "Recalculation failed", "error");
    } finally {
      setRecalculating(false);
    }
  };

  const handleReset = async () => {
    try {
      setRecalculating(true);
      const res = await meritRankingAPI.reset();
      if (res.data?.success) {
        showToast("Merit shortlisting reset to pending state.", "success");
        await fetchMeritRankings();
      }
    } catch (err) {
      showToast(err.response?.data?.message || "Reset failed", "error");
    } finally {
      setRecalculating(false);
    }
  };

  // Process all candidates for filtered list view
  const deptRankings = data.departmentRankings || {};
  let candidateList = [];

  const deptsToInclude = selectedDept === "All" ? DEPARTMENTS : [selectedDept];
  deptsToInclude.forEach((deptKey) => {
    const deptData = deptRankings[deptKey];
    if (deptData && deptData.candidates) {
      candidateList.push(...deptData.candidates);
    }
  });

  const filteredCandidates = candidateList.filter((c) => {
    if (selectedCaste !== "All" && c.caste !== selectedCaste) return false;
    if (selectedState !== "All" && (c.stateCategory || "Pondicherry") !== selectedState) return false;
    if (selectedStatus !== "All" && (c.shortlistStatus || "Pending Interview") !== selectedStatus) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const appId = (c.applicantId || c.applicant_id || c.candidateId || c.applicationId || c.application_id || "").toLowerCase();
      const name = (c.name || "").toLowerCase();
      const email = (c.email || "").toLowerCase();
      return appId.includes(q) || name.includes(q) || email.includes(q);
    }
    return true;
  });

  const getStatusBadgeClass = (status) => {
    switch (status) {
      case "Shortlisted":
        return "badge-eligible";
      case "Waiting List":
        return "badge-pending";
      case "Not Shortlisted":
        return "badge-not-eligible";
      case "Pending Shortlisting":
        return "badge-pending";
      default:
        return "badge-pending";
    }
  };

  return (
    <>
      <Header title="Interview Shortlisting with Merit-Based Ranking" />

      {/* Toast Notification */}
      {toast && (
        <div
          style={{
            position: "fixed",
            top: 20,
            right: 20,
            zIndex: 9999,
            padding: "12px 20px",
            borderRadius: "var(--radius-md, 8px)",
            background: toast.type === "error" ? "#EF4444" : "#10B981",
            color: "#fff",
            fontWeight: 600,
            boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
            fontSize: "0.88rem",
          }}
        >
          {toast.message}
        </div>
      )}

      <div className="page-content">
        {/* Shortlisting Status Banner */}
        {data.summary?.shortlistingCompleted ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "12px 18px",
              background: "#ECFDF5",
              border: "1px solid #A7F3D0",
              borderRadius: "var(--radius-md, 8px)",
              marginBottom: 16,
              fontSize: "0.85rem",
              color: "#065F46",
              boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <polyline points="20 6 9 17 4 12"/>
              </svg>
              <span>
                <strong>Merit Shortlisting Completed:</strong> Final shortlisting results have been saved to the <code>feci.candidates</code> database and published to the <strong>Shortlisted Candidates</strong> menu.
              </span>
            </div>
            <span style={{ fontSize: "0.75rem", background: "#D1FAE5", color: "#047857", padding: "4px 10px", borderRadius: 12, fontWeight: 700, whiteSpace: "nowrap" }}>
              ✓ Finalized in MongoDB
            </span>
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "12px 18px",
              background: "#FFFBEB",
              border: "1px solid #FCD34D",
              borderRadius: "var(--radius-md, 8px)",
              marginBottom: 16,
              fontSize: "0.85rem",
              color: "#92400E",
              boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>
              </svg>
              <span>
                <strong>Shortlisting Pending:</strong> Candidates are not marked as Shortlisted until the Merit Shortlisting process is finalized. Review scores below and click <strong>Finalize & Persist Shortlist</strong>.
              </span>
            </div>
            <span style={{ fontSize: "0.75rem", background: "#FEF3C7", color: "#B45309", padding: "4px 10px", borderRadius: 12, fontWeight: 700, whiteSpace: "nowrap" }}>
              ● Pending Finalization
            </span>
          </div>
        )}

        {/* Top Summary Stats */}
        <div style={{ display: "flex", gap: 16, marginBottom: 20, flexWrap: "wrap" }}>
          <div className="compact-stat-card total" style={{ flex: 1, minWidth: 140 }}>
            <div className="compact-stat-content" style={{ padding: "14px 18px" }}>
              <div className="compact-stat-value">{data.summary?.totalCandidates || 0}</div>
              <div className="compact-stat-label">Total Eligible Applicants</div>
            </div>
          </div>
          <div className="compact-stat-card eligible" style={{ flex: 1, minWidth: 140 }}>
            <div className="compact-stat-content" style={{ padding: "14px 18px" }}>
              <div className="compact-stat-value">{data.summary?.shortlistedCount || 0}</div>
              <div className="compact-stat-label">Merit Shortlisted</div>
            </div>
          </div>
          <div className="compact-stat-card pending" style={{ flex: 1, minWidth: 140 }}>
            <div className="compact-stat-content" style={{ padding: "14px 18px" }}>
              <div className="compact-stat-value">{data.summary?.waitingListCount || 0}</div>
              <div className="compact-stat-label">Waiting List</div>
            </div>
          </div>
          <div className="compact-stat-card not-eligible" style={{ flex: 1, minWidth: 140 }}>
            <div className="compact-stat-content" style={{ padding: "14px 18px" }}>
              <div className="compact-stat-value">{data.summary?.pendingInterviewCount || 0}</div>
              <div className="compact-stat-label">Awaiting Interview</div>
            </div>
          </div>
        </div>

        {/* Filter Panel & Weight Configuration Bar */}
        <div className="filter-panel-card" style={{ marginBottom: 20 }}>
          <div className="filter-panel-header">
            <div className="filter-panel-title">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ marginRight: 8 }}>
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
              </svg>
              Merit-Based Ranking & Shortlisting System
            </div>
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setShowConfigModal(!showConfigModal)}
                style={{ fontSize: "0.82rem", padding: "6px 12px" }}
              >
                ⚙ Formula: {configState.entranceWeight}% Entrance + {configState.interviewWeight}% Interview
              </button>
              {data.summary?.shortlistingCompleted && (
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={recalculating}
                  onClick={handleReset}
                  style={{ fontSize: "0.82rem", padding: "6px 12px" }}
                  title="Reset shortlisting to pending state"
                >
                  ↺ Reset
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary"
                disabled={recalculating}
                onClick={handleRecalculate}
                style={{ fontSize: "0.82rem", padding: "6px 14px", fontWeight: 600 }}
              >
                {recalculating
                  ? "Processing..."
                  : data.summary?.shortlistingCompleted
                  ? "↻ Recalculate & Persist"
                  : "✓ Finalize & Persist Shortlist"}
              </button>
            </div>
          </div>

          {/* Configuration drawer if opened */}
          {showConfigModal && (
            <div
              style={{
                background: "#EFF6FF",
                borderBottom: "1px solid #BFDBFE",
                padding: "16px 20px",
                display: "grid",
                gridTemplateColumns: "1fr 1fr 1fr 1fr auto",
                gap: 16,
                alignItems: "end",
              }}
            >
              <div>
                <label className="filter-label">Entrance Score Weight (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  className="filter-input"
                  value={configState.entranceWeight}
                  onChange={(e) => setConfigState({ ...configState, entranceWeight: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="filter-label">Interview Score Weight (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  className="filter-input"
                  value={configState.interviewWeight}
                  onChange={(e) => setConfigState({ ...configState, interviewWeight: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="filter-label">Shortlist Limit / Dept</label>
                <input
                  type="number"
                  min="1"
                  className="filter-input"
                  value={configState.shortlistLimit}
                  onChange={(e) => setConfigState({ ...configState, shortlistLimit: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="filter-label">Waiting List Limit / Dept</label>
                <input
                  type="number"
                  min="0"
                  className="filter-input"
                  value={configState.waitlistLimit}
                  onChange={(e) => setConfigState({ ...configState, waitlistLimit: Number(e.target.value) })}
                />
              </div>
              <div>
                <button type="button" className="btn btn-primary" onClick={handleRecalculate} style={{ fontSize: "0.82rem", height: 38 }}>
                  Apply & Recalculate
                </button>
              </div>
            </div>
          )}

          {/* Filters Bar */}
          <div className="filter-panel-body">
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr 1fr", gap: 12 }}>
              {/* Department */}
              <div className="filter-group">
                <label className="filter-label">Department</label>
                <select className="filter-select" value={selectedDept} onChange={(e) => setSelectedDept(e.target.value)}>
                  <option value="All">All Departments</option>
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>

              {/* Caste Category */}
              <div className="filter-group">
                <label className="filter-label">Admission Category</label>
                <select className="filter-select" value={selectedCaste} onChange={(e) => setSelectedCaste(e.target.value)}>
                  <option value="All">All Categories</option>
                  <option value="GENERAL">General</option>
                  <option value="OBC">OBC</option>
                  <option value="MBC">MBC</option>
                  <option value="SC/ST">SC/ST</option>
                </select>
              </div>

              {/* State Category */}
              <div className="filter-group">
                <label className="filter-label">State Category</label>
                <select className="filter-select" value={selectedState} onChange={(e) => setSelectedState(e.target.value)}>
                  <option value="All">All States</option>
                  <option value="Pondicherry">Pondicherry</option>
                  <option value="Other State">Other State</option>
                </select>
              </div>

              {/* Shortlist Status */}
              <div className="filter-group">
                <label className="filter-label">Shortlist Status</label>
                <select className="filter-select" value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)}>
                  <option value="All">All Statuses</option>
                  <option value="Shortlisted">Shortlisted</option>
                  <option value="Waiting List">Waiting List</option>
                  <option value="Pending Shortlisting">Pending Shortlisting</option>
                  <option value="Pending Interview">Awaiting Interview</option>
                  <option value="Not Shortlisted">Not Shortlisted</option>
                </select>
              </div>

              {/* Search */}
              <div className="filter-group">
                <label className="filter-label">Search Candidate</label>
                <input
                  type="text"
                  className="filter-input"
                  placeholder="Applicant ID / Name..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Loading Spinner */}
        {loading ? (
          <div style={{ textAlign: "center", padding: "60px 0" }}>
            <span className="spinner" style={{ width: 36, height: 36, borderWidth: 3 }} />
            <p style={{ marginTop: 12, color: "var(--text-muted)", fontSize: "0.9rem" }}>Generating merit rankings from MongoDB...</p>
          </div>
        ) : filteredCandidates.length === 0 ? (
          <div
            style={{
              background: "#fff",
              borderRadius: "var(--radius-lg)",
              border: "1px solid var(--border-light)",
              padding: "50px 30px",
              textAlign: "center",
            }}
          >
            <div style={{ fontSize: "2.5rem", marginBottom: 12 }}>🏆</div>
            <h3 style={{ fontSize: "1.1rem", fontWeight: 700, color: "var(--text-dark)", marginBottom: 6 }}>
              No Merit Candidates Satisfy Criteria
            </h3>
            <p style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>
              No candidate records match your current department, category, state, or status filter.
            </p>
          </div>
        ) : (
          <div
            style={{
              background: "#fff",
              borderRadius: "var(--radius-lg, 12px)",
              border: "1px solid var(--border-light, #E2E8F0)",
              boxShadow: "var(--shadow-sm)",
              overflow: "hidden",
            }}
          >
            <div className="table-wrapper" style={{ border: "none" }}>
              <table>
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Applicant ID</th>
                    <th>Name</th>
                    <th>Department</th>
                    <th>Category</th>
                    <th>State</th>
                    <th>Entrance Score</th>
                    <th>Interview Marks</th>
                    <th>Total Merit Score</th>
                    <th>Shortlisting Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCandidates.map((c) => {
                    const status = c.shortlistStatus || "Pending Interview";
                    const isRanked = c.departmentRank != null;

                    return (
                      <tr key={c._id}>
                        <td>
                          {isRanked ? (
                            <div
                              className={`rank-badge ${
                                c.departmentRank === 1 ? "gold" : c.departmentRank === 2 ? "silver" : c.departmentRank === 3 ? "bronze" : ""
                              }`}
                            >
                              {c.departmentRank === 1 ? "🥇" : c.departmentRank === 2 ? "🥈" : c.departmentRank === 3 ? "🥉" : `#${c.departmentRank}`}
                            </div>
                          ) : (
                            <span style={{ color: "var(--text-faint)" }}>—</span>
                          )}
                        </td>
                        <td style={{ whiteSpace: "nowrap" }}>
                          <span className="candidate-id-badge">{c.applicantId || c.applicant_id || c.candidateId}</span>
                        </td>
                        <td style={{ fontWeight: 600, color: "var(--text-dark)" }}>
                          {c.name}
                          <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontWeight: 400 }}>
                            {c.email || "—"}
                          </div>
                        </td>
                        <td>
                          <DepartmentBadge category={c.department} />
                        </td>
                        <td>
                          <CasteBadge caste={c.caste || "GENERAL"} />
                        </td>
                        <td>
                          <span
                            style={{
                              fontSize: "0.78rem",
                              fontWeight: 600,
                              color: c.stateCategory === "Pondicherry" ? "#1D4ED8" : "#6B7280",
                              background: c.stateCategory === "Pondicherry" ? "#EFF6FF" : "#F3F4F6",
                              padding: "2px 8px",
                              borderRadius: 4,
                            }}
                          >
                            {c.stateCategory || "Pondicherry"}
                          </span>
                        </td>
                        <td>
                          <span className="score-value">{c.entranceExamScore}</span>
                        </td>
                        <td>
                          {c.interviewMarks !== null ? (
                            <span style={{ fontWeight: 600, color: "#047857" }}>
                              {c.interviewMarks} / {c.maxInterviewMarks || 50}
                            </span>
                          ) : (
                            <span style={{ color: "var(--text-faint)", fontSize: "0.8rem" }}>Pending</span>
                          )}
                        </td>
                        <td>
                          <span
                            style={{
                              fontSize: "0.95rem",
                              fontWeight: 700,
                              color: "var(--blue-primary, #1D4ED8)",
                              background: "#F0F4FE",
                              padding: "4px 10px",
                              borderRadius: 6,
                            }}
                          >
                            {c.meritScore != null ? c.meritScore.toFixed(2) : "—"}
                          </span>
                        </td>
                        <td>
                          <span className={`badge ${getStatusBadgeClass(status)}`}>
                            ● {status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ── Next Page Navigation ──────────────────────────────────── */}
        <div className="page-nav-footer">
          <button
            className="btn-next"
            disabled={filteredCandidates.length === 0}
            onClick={() => navigate("/rankings")}
            title="Proceed to Next Page"
          >
            Next
            <span className="btn-next-arrow">→</span>
          </button>
        </div>
      </div>
    </>
  );
}
