import React, { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { candidatesAPI, processAPI } from "../services/api";
import Header from "../components/Header";
import { DepartmentBadge, CasteBadge, GenderBadge } from "../components/StatusBadge";
import useCandidateStream from "../hooks/useCandidateStream";
import { useAuth } from "../context/AuthContext";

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

const GENDERS = ["Male", "Female"];

const EMPTY_FORM = {
  candidateId: "",
  name: "",
  email: "",
  department: "CSE",
  caste: "GENERAL",
  gender: "Male",
  academicYear: "26",
  qualification: "",
  entranceScore: "",
};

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

export default function CandidateManagement() {
  const navigate = useNavigate();
  const { user, isResearchDirector } = useAuth();
  const userDept = (!isResearchDirector && user?.department) ? user.department : "All";

  const [candidates, setCandidates] = useState([]);
  const [form, setForm] = useState(() => ({
    ...EMPTY_FORM,
    department: (!isResearchDirector && user?.department) ? user.department : "CSE",
  }));
  const [alert, setAlert] = useState(null);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  // Filter input states
  const [searchVal, setSearchVal] = useState("");
  const [deptVal, setDeptVal] = useState(userDept);
  const [categoryVal, setCategoryVal] = useState("All");
  const [genderVal, setGenderVal] = useState("All");

  // Applied filter state
  const [appliedFilters, setAppliedFilters] = useState({
    search: "",
    dept: userDept,
    category: "All",
    gender: "All",
  });

  useEffect(() => {
    if (!isResearchDirector && user?.department) {
      setDeptVal(user.department);
      setAppliedFilters((prev) => ({ ...prev, dept: user.department }));
      setForm((prev) => ({ ...prev, department: user.department }));
    }
  }, [isResearchDirector, user?.department]);

  const fetchCandidates = async () => {
    try {
      const res = await candidatesAPI.getEligible();
      setCandidates(res.data.data || []);
    } catch {
      showAlert("error", "Unable to retrieve candidate records. Please check the MongoDB backend connection.");
    }
  };

  useEffect(() => {
    fetchCandidates();
  }, []);

  const showAlert = (type, msg) => {
    setAlert({ type, msg });
    setTimeout(() => setAlert(null), 4500);
  };

  const handleLiveSync = useCallback((payload) => {
    const { action, candidateId, data, _id } = payload;
    console.log('[LIVE SYNC] Candidate event:', action, candidateId);

    if (action === 'INSERT') {
      setCandidates((prev) => {
        const exists = prev.some((c) => c.candidateId === candidateId || (data && c._id === data._id));
        if (exists) return prev.map((c) => (c.candidateId === candidateId ? { ...c, ...data } : c));
        return [data, ...prev];
      });
      showAlert('success', `⚡ Real-time Sync: Applicant "${data?.name || candidateId}" automatically detected and added.`);
    } else if (action === 'UPDATE') {
      setCandidates((prev) => {
        const index = prev.findIndex((c) => c.candidateId === candidateId || (data && c._id === data._id));
        if (index === -1) {
          return [data, ...prev];
        }
        const updated = [...prev];
        updated[index] = { ...updated[index], ...data };
        return updated;
      });
      showAlert('success', `⚡ Real-time Sync: Applicant/Academic details updated for "${data?.name || candidateId}".`);
    } else if (action === 'DELETE') {
      setCandidates((prev) => prev.filter((c) => c.candidateId !== candidateId && c._id !== _id));
      showAlert('success', `⚡ Real-time Sync: Applicant record "${candidateId}" removed.`);
    }
  }, []);

  useCandidateStream(handleLiveSync);

  const handleProcess = async () => {
    setProcessing(true);
    setAlert(null);
    try {
      const res = await processAPI.run();
      if (res.data.success) {
        showAlert(
          "success",
          "✔ Shortlisting & ranking processed successfully for all records from MongoDB."
        );
        await fetchCandidates();
      } else {
        showAlert("error", res.data.message || "Processing failed. Please try again.");
      }
    } catch (err) {
      const msg = err.response?.data?.message;
      showAlert("error", msg || "Processing failed. Please check the backend connection.");
    } finally {
      setProcessing(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await candidatesAPI.add({
        ...form,
        category: form.department,
        entranceScore: form.entranceScore ? Number(form.entranceScore) : null,
      });
      showAlert("success", `Candidate "${form.name}" added successfully to MongoDB.`);
      setForm(EMPTY_FORM);
      setFormOpen(false);
      fetchCandidates();
    } catch (err) {
      showAlert("error", err.response?.data?.message || "Failed to add candidate.");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Remove candidate "${name}" from MongoDB database? This cannot be undone.`)) return;
    try {
      await candidatesAPI.delete(id);
      showAlert("success", `Candidate "${name}" has been removed from MongoDB.`);
      fetchCandidates();
    } catch (err) {
      showAlert("error", err.response?.data?.message || "Delete failed.");
    }
  };

  const handleApplyFilters = (e) => {
    if (e) e.preventDefault();
    setAppliedFilters({
      search: searchVal,
      dept: deptVal,
      category: categoryVal,
      gender: genderVal,
    });
  };

  const handleClearFilters = () => {
    const resetDept = (!isResearchDirector && user?.department) ? user.department : "All";
    setSearchVal("");
    setDeptVal(resetDept);
    setCategoryVal("All");
    setGenderVal("All");
    setAppliedFilters({
      search: "",
      dept: resetDept,
      category: "All",
      gender: "All",
    });
  };

  const filtered = candidates.filter((c) => {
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
    const matchGender = appliedFilters.gender === "All" || (c.gender && c.gender.toLowerCase() === appliedFilters.gender.toLowerCase());

    return matchSearch && matchDept && matchCategory && matchGender;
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

  const hasActiveFilters =
    appliedFilters.search ||
    appliedFilters.dept !== "All" ||
    appliedFilters.category !== "All" ||
    appliedFilters.gender !== "All";

  return (
    <>
      <Header title="Candidates List" />
      <div className="page-content">
        {/* ── Alert ────────────────────────────────────────────────── */}
        {alert && (
          <div className={`alert alert-${alert.type}`}>
            {alert.type === "success" ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
            )}
            {alert.msg}
          </div>
        )}

        {/* ── Add Candidate Form — Collapsible ─────────────────────── */}
        {formOpen && (
          <div className="card" style={{ marginBottom: 24 }}>
            <div className="card-header">
              <h3>
                <span className="card-header-icon">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#1D4ED8" strokeWidth="2.5">
                    <line x1="12" y1="5" x2="12" y2="19" />
                    <line x1="5" y1="12" x2="19" y2="12" />
                  </svg>
                </span>
                Add Candidate Record
              </h3>
            </div>
            <div className="card-body">
              <form onSubmit={handleSubmit}>
                <div className="form-grid">
                  <div className="form-group">
                    <label>Applicant ID</label>
                    <input
                      placeholder="e.g. PHD20260001 (Auto-generated if left blank)"
                      value={form.candidateId}
                      onChange={(e) => setForm({ ...form, candidateId: e.target.value })}
                      style={{ fontFamily: "monospace" }}
                    />
                  </div>
                  <div className="form-group">
                    <label>
                      Full Name <span style={{ color: "var(--danger)" }}>*</span>
                    </label>
                    <input
                      placeholder="Candidate full name"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>
                      Email Address <span style={{ color: "var(--danger)" }}>*</span>
                    </label>
                    <input
                      type="email"
                      placeholder="email@example.com"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>
                      Department <span style={{ color: "var(--danger)" }}>*</span>
                    </label>
                    <select
                      value={form.department}
                      onChange={(e) => setForm({ ...form, department: e.target.value })}
                    >
                      {DEPARTMENTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Category</label>
                    <select
                      value={form.caste}
                      onChange={(e) => setForm({ ...form, caste: e.target.value })}
                    >
                      {CASTE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Gender</label>
                    <select
                      value={form.gender}
                      onChange={(e) => setForm({ ...form, gender: e.target.value })}
                    >
                      {GENDERS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Qualification</label>
                    <input
                      placeholder="e.g. M.Tech / M.E. / M.Sc"
                      value={form.qualification}
                      onChange={(e) => setForm({ ...form, qualification: e.target.value })}
                    />
                  </div>
                </div>
                <button className="btn btn-success" type="submit" disabled={loading}>
                  {loading ? (
                    <>
                      <span className="spinner" /> Saving…
                    </>
                  ) : (
                    <>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <line x1="12" y1="5" x2="12" y2="19" />
                        <line x1="5" y1="12" x2="19" y2="12" />
                      </svg>
                      Save Candidate to MongoDB
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ── Filter Panel ─────────────────────────────────────────── */}
        <div className="filter-panel-card">
          <div className="filter-panel-header">
            <div className="filter-panel-title">
              <FilterIcon />
              Filter Candidate Records
            </div>
            <div className="filter-panel-status">
              Showing <strong>{filtered.length}</strong> of {candidates.length} candidates
              {hasActiveFilters && " (Refined)"}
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

            {/* Row 2: Department, Category, Gender */}
            <div className="filter-grid-three">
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
                          {d}
                        </option>
                      ))}
                    </>
                  ) : (
                    <option value={user?.department}>{user?.department} (Assigned Department)</option>
                  )}
                </select>
              </div>

              <div className="filter-group">
                <label className="filter-label">Category</label>
                <select
                  className="filter-select"
                  value={categoryVal}
                  onChange={(e) => setCategoryVal(e.target.value)}
                >
                  <option value="All">All Categories</option>
                  {CASTE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="filter-group">
                <label className="filter-label">Gender</label>
                <select
                  className="filter-select"
                  value={genderVal}
                  onChange={(e) => setGenderVal(e.target.value)}
                >
                  <option value="All">All Genders</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </div>
            </div>

            {/* Row 3: Action Buttons */}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "4px" }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleApplyFilters}
                style={{ padding: "8px 18px", fontSize: "0.85rem" }}
              >
                <FilterIcon />
                Apply Criteria
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={handleClearFilters}
                style={{ padding: "8px 16px", fontSize: "0.85rem" }}
              >
                Clear Criteria
              </button>
            </div>
          </div>
        </div>

        {/* ── Candidate Records Department-wise Cards ──────────────── */}
        {filtered.length === 0 ? (
          <div className="card">
            <div className="table-wrapper">
              <div className="no-data" style={{ padding: "40px 20px" }}>
                <span className="no-data-icon">📋</span>
                {hasActiveFilters
                  ? "No candidate records match the selected criteria."
                  : "No applicant records found in MongoDB."}
              </div>
            </div>
          </div>
        ) : (
          visibleDepts.map((deptKey) => {
            const deptCandidates = filtered.filter((c) => (c.department || c.category) === deptKey);
            if (deptCandidates.length === 0) return null;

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
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <DepartmentBadge category={deptKey} />
                    <h3 style={{ margin: 0, fontSize: "1.02rem", fontWeight: 700, color: "var(--text-dark)" }}>
                      {deptKey} – {DEPARTMENT_NAMES[deptKey] || `${deptKey} Department`}
                    </h3>
                  </div>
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
                    {deptCandidates.length} {deptCandidates.length === 1 ? "Candidate" : "Candidates"}
                  </span>
                </div>

                {/* Candidates Table */}
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th className="col-slno" style={{ width: 70, minWidth: 70, textAlign: "center" }}>Sl.No</th>
                        <th>Applicant ID</th>
                        <th>Candidate Name</th>
                        <th>Email ID</th>
                        <th>Department</th>
                        <th>Category</th>
                        <th>Gender</th>
                        <th>Academic Year</th>
                        <th>Action</th>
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
                          <td style={{ color: "var(--text-muted)", fontSize: "0.82rem" }}>
                            {c.email || "—"}
                          </td>
                          <td>
                            <DepartmentBadge category={c.department || c.category} />
                          </td>
                          <td>
                            <CasteBadge caste={c.caste || c.category} />
                          </td>
                          <td>
                            <GenderBadge gender={c.gender} />
                          </td>
                          <td style={{ fontSize: "0.82rem", color: "var(--text-muted)", textAlign: "center" }}>
                            {c.academicYear || "—"}
                          </td>
                          <td>
                            <button
                              className="btn btn-danger btn-compact"
                              onClick={() => handleDelete(c._id, c.name)}
                              title={`Remove ${c.name}`}
                            >
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                                <polyline points="3 6 5 6 21 6" />
                                <path d="M19 6l-1 14H6L5 6" />
                                <path d="M10 11v6m4-6v6" />
                                <path d="M9 6V4h6v2" />
                              </svg>
                              Remove
                            </button>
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

        {/* ── Next Page Navigation ──────────────────────────────────── */}
        <div className="page-nav-footer">
          <button
            className="btn-next"
            disabled={candidates.length === 0}
            onClick={() => navigate("/eligibility")}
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
