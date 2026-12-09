import React, { useEffect, useState, useCallback, useMemo } from "react";
import { applicantsAPI } from "../services/api";
import Header from "../components/Header";
import useCandidateStream from "../hooks/useCandidateStream";
import {
  Users,
  UserCheck,
  Clock,
  UserX,
  Building2,
  RefreshCw,
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  Database,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";

export default function DepartmentApplicants() {
  const [data, setData] = useState({
    summary: { totalActive: 0, approved: 0, pending: 0, rejected: 0, unknown: 0 },
    departments: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState("");

  // Filters
  const [searchVal, setSearchVal] = useState("");
  const [selectedDept, setSelectedDept] = useState("All");
  const [selectedStatus, setSelectedStatus] = useState("All");

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await applicantsAPI.getDepartmentWise();
      if (res.data?.success && res.data.data) {
        setData(res.data.data);
        setLastUpdated(new Date().toLocaleTimeString());
      } else {
        setError("Failed to fetch department applicant data from MongoDB Atlas.");
      }
    } catch (err) {
      console.error("Error fetching department-wise applicant details:", err);
      setError("Unable to connect to the database. Please check backend service and retry.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Real-time synchronization
  useCandidateStream(fetchData);

  // Available departments for dropdown (dynamically derived from database)
  const availableDepartments = useMemo(() => {
    return (data.departments || []).map((d) => d.department);
  }, [data.departments]);

  // Filtered department groups and applicants
  const filteredDepartments = useMemo(() => {
    const q = searchVal.trim().toLowerCase();

    return (data.departments || [])
      .filter((deptGroup) => {
        if (selectedDept !== "All" && deptGroup.department !== selectedDept) {
          return false;
        }
        return true;
      })
      .map((deptGroup) => {
        const filteredApplicants = deptGroup.applicants.filter((app) => {
          // Status filter
          if (selectedStatus !== "All" && app.status !== selectedStatus) {
            return false;
          }
          // Search query filter
          if (q) {
            const matchId = String(app.applicantId || "").toLowerCase().includes(q);
            const matchName = String(app.name || "").toLowerCase().includes(q);
            const matchDept = String(app.department || "").toLowerCase().includes(q);
            if (!matchId && !matchName && !matchDept) return false;
          }
          return true;
        });

        return {
          ...deptGroup,
          filteredApplicants,
        };
      })
      .filter((deptGroup) => deptGroup.filteredApplicants.length > 0);
  }, [data.departments, searchVal, selectedDept, selectedStatus]);

  const hasActiveFilters =
    searchVal.trim() !== "" || selectedDept !== "All" || selectedStatus !== "All";

  const clearFilters = () => {
    setSearchVal("");
    setSelectedDept("All");
    setSelectedStatus("All");
  };

  const { summary } = data;

  return (
    <>
      <Header
        title="Department-Wise PhD Applicants"
        subtitle="Live department-wise applicant details and dynamic counts based on admission status from MongoDB Atlas"
        icon={<Building2 />}
      />

      <div className="page-content" style={{ padding: "24px 32px" }}>
        {/* Top Metadata Row */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "12px",
            marginBottom: "20px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              className={`db-status ${error ? "error" : ""}`}
              style={{ padding: "6px 14px", fontSize: "0.78rem" }}
            >
              <span className="dot" />
              {error ? (
                <span>Atlas Connection Error</span>
              ) : (
                <span>
                  MongoDB Atlas Connected: <strong>{summary.totalActive}</strong> Active PhD Applicants
                </span>
              )}
            </div>
            <span
              style={{
                fontSize: "0.75rem",
                color: "var(--text-muted)",
                background: "var(--white)",
                border: "1px solid var(--border-light)",
                borderRadius: "20px",
                padding: "4px 12px",
                fontWeight: 600,
              }}
            >
              Academic Year 2026
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            {lastUpdated && (
              <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                Last synced: <strong>{lastUpdated}</strong>
              </span>
            )}
            <button
              className="btn btn-outline"
              onClick={fetchData}
              disabled={loading}
              style={{
                padding: "7px 16px",
                fontSize: "0.82rem",
                background: "var(--white)",
                gap: "6px",
              }}
              title="Fetch latest records from MongoDB Atlas"
            >
              <RefreshCw size={15} className={loading ? "spinning" : ""} />
              {loading ? "Refreshing..." : "Refresh Data"}
            </button>
          </div>
        </div>

        {/* Error Notification */}
        {error && (
          <div className="alert alert-error" style={{ marginBottom: "20px" }}>
            <AlertCircle size={18} />
            <div style={{ flex: 1 }}>{error}</div>
            <button
              className="btn btn-danger"
              onClick={fetchData}
              style={{ padding: "4px 10px", fontSize: "0.75rem" }}
            >
              Retry
            </button>
          </div>
        )}

        {/* ── 4 KPI Summary Cards ─────────────────────────────────────── */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: "18px",
            marginBottom: "24px",
          }}
        >
          {/* Card 1: Total Active Applicants */}
          <div
            className="stat-card"
            style={{
              borderLeft: "4px solid var(--blue-primary)",
              background: "#FFFFFF",
              position: "relative",
            }}
          >
            <div
              className="stat-icon-wrap"
              style={{ background: "var(--blue-xlight)", color: "var(--blue-primary)" }}
            >
              <Users size={26} />
            </div>
            <div className="stat-info">
              <div className="stat-value" style={{ color: "var(--blue-deep)" }}>
                {summary.totalActive}
              </div>
              <div className="stat-label" style={{ fontWeight: 600 }}>
                Total Active Applicants
              </div>
              <div
                style={{
                  fontSize: "0.70rem",
                  color: "var(--blue-medium)",
                  marginTop: "3px",
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "center",
                  gap: "4px",
                }}
              >
                <CheckCircle2 size={12} />
                <span>
                  {summary.approved} Approved + {summary.pending} Pending
                </span>
              </div>
            </div>
          </div>

          {/* Card 2: Approved Applicants */}
          <div
            className="stat-card"
            style={{
              borderLeft: "4px solid var(--success)",
              background: "#FFFFFF",
            }}
          >
            <div
              className="stat-icon-wrap"
              style={{ background: "var(--success-bg)", color: "var(--success)" }}
            >
              <UserCheck size={26} />
            </div>
            <div className="stat-info">
              <div className="stat-value" style={{ color: "var(--success)" }}>
                {summary.approved}
              </div>
              <div className="stat-label" style={{ fontWeight: 600 }}>
                Approved Applicants
              </div>
              <div
                style={{
                  fontSize: "0.70rem",
                  color: "var(--success)",
                  marginTop: "3px",
                  fontWeight: 500,
                }}
              >
                Continuing in admission
              </div>
            </div>
          </div>

          {/* Card 3: Pending Applicants */}
          <div
            className="stat-card"
            style={{
              borderLeft: "4px solid var(--warning)",
              background: "#FFFFFF",
            }}
          >
            <div
              className="stat-icon-wrap"
              style={{ background: "var(--warning-bg)", color: "var(--warning)" }}
            >
              <Clock size={26} />
            </div>
            <div className="stat-info">
              <div className="stat-value" style={{ color: "var(--warning)" }}>
                {summary.pending}
              </div>
              <div className="stat-label" style={{ fontWeight: 600 }}>
                Pending Applicants
              </div>
              <div
                style={{
                  fontSize: "0.70rem",
                  color: "var(--warning)",
                  marginTop: "3px",
                  fontWeight: 500,
                }}
              >
                Admission process ongoing
              </div>
            </div>
          </div>

          {/* Card 4: Rejected Applicants */}
          <div
            className="stat-card"
            style={{
              borderLeft: "4px solid var(--danger)",
              background: "#FFFFFF",
            }}
          >
            <div
              className="stat-icon-wrap"
              style={{ background: "var(--danger-bg)", color: "var(--danger)" }}
            >
              <UserX size={26} />
            </div>
            <div className="stat-info">
              <div className="stat-value" style={{ color: "var(--danger)" }}>
                {summary.rejected}
              </div>
              <div className="stat-label" style={{ fontWeight: 600 }}>
                Rejected Applicants
              </div>
              <div
                style={{
                  fontSize: "0.68rem",
                  color: "var(--danger)",
                  marginTop: "3px",
                  fontWeight: 500,
                }}
              >
                Summary only (Excluded from list)
              </div>
            </div>
          </div>
        </div>

        {/* ── Filters & Controls Card ─────────────────────────────────── */}
        <div
          className="card"
          style={{
            marginBottom: "24px",
            boxShadow: "var(--shadow-sm)",
          }}
        >
          <div className="card-header" style={{ padding: "14px 22px" }}>
            <h3 style={{ fontSize: "0.92rem", fontWeight: 700 }}>
              <span className="card-header-icon">
                <Filter size={16} color="var(--blue-primary)" />
              </span>
              Filter Active PhD Applicants
              {hasActiveFilters && (
                <span
                  style={{
                    fontSize: "0.72rem",
                    fontWeight: 600,
                    color: "var(--blue-primary)",
                    background: "var(--blue-xlight)",
                    padding: "2px 8px",
                    borderRadius: "12px",
                    marginLeft: "8px",
                  }}
                >
                  Filtered
                </span>
              )}
            </h3>

            {hasActiveFilters && (
              <button
                className="btn btn-outline"
                onClick={clearFilters}
                style={{ padding: "5px 12px", fontSize: "0.75rem" }}
              >
                Reset Filters
              </button>
            )}
          </div>

          <div
            className="card-body"
            style={{
              padding: "16px 22px",
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: "16px",
              alignItems: "flex-end",
            }}
          >
            {/* Search Input */}
            <div className="form-group">
              <label style={{ fontSize: "0.78rem", fontWeight: 600 }}>
                Search Applicant Name or ID
              </label>
              <div style={{ position: "relative" }}>
                <Search
                  size={15}
                  style={{
                    position: "absolute",
                    left: "12px",
                    top: "50%",
                    transform: "translateY(-50%)",
                    color: "var(--text-muted)",
                  }}
                />
                <input
                  type="text"
                  placeholder="e.g. PHD20260001 or Mohan..."
                  value={searchVal}
                  onChange={(e) => setSearchVal(e.target.value)}
                  style={{
                    paddingLeft: "36px",
                    width: "100%",
                    padding: "9px 12px 9px 36px",
                    borderRadius: "var(--radius-sm)",
                    border: "1.5px solid var(--border)",
                    fontSize: "0.85rem",
                  }}
                />
              </div>
            </div>

            {/* Department Filter */}
            <div className="form-group">
              <label style={{ fontSize: "0.78rem", fontWeight: 600 }}>
                Filter Department
              </label>
              <select
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "var(--radius-sm)",
                  border: "1.5px solid var(--border)",
                  fontSize: "0.85rem",
                }}
              >
                <option value="All">All Departments ({availableDepartments.length})</option>
                {availableDepartments.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>

            {/* Status Filter */}
            <div className="form-group">
              <label style={{ fontSize: "0.78rem", fontWeight: 600 }}>
                Admission Status
              </label>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "var(--radius-sm)",
                  border: "1.5px solid var(--border)",
                  fontSize: "0.85rem",
                }}
              >
                <option value="All">All Active Statuses (Approved + Pending)</option>
                <option value="Approved">Approved Only</option>
                <option value="Pending">Pending Only</option>
              </select>
            </div>
          </div>
        </div>

        {/* ── Department-Wise Groups ───────────────────────────────────── */}
        {loading && !data.departments.length ? (
          <div
            style={{
              padding: "60px 0",
              textAlign: "center",
              background: "#FFFFFF",
              borderRadius: "var(--radius-md)",
              border: "1px solid var(--border-light)",
            }}
          >
            <span
              className="spinner"
              style={{
                width: 32,
                height: 32,
                borderWidth: 3,
                borderColor: "rgba(29,78,216,0.2)",
                borderTopColor: "var(--blue-primary)",
                margin: "0 auto 12px",
              }}
            />
            <p style={{ color: "var(--text-muted)", fontSize: "0.88rem" }}>
              Fetching department-wise applicant details from MongoDB Atlas...
            </p>
          </div>
        ) : filteredDepartments.length === 0 ? (
          <div
            style={{
              background: "#FFFFFF",
              borderRadius: "var(--radius-md)",
              border: "1px solid var(--border-light)",
              padding: "60px 20px",
              textAlign: "center",
            }}
          >
            <Building2 size={40} style={{ color: "var(--text-muted)", marginBottom: "12px" }} />
            <div
              style={{
                fontSize: "1.05rem",
                fontWeight: 700,
                color: "var(--text-dark)",
                marginBottom: "6px",
              }}
            >
              No Active Applicants Found
            </div>
            <p style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
              {hasActiveFilters
                ? "No active candidates match your filter criteria. Try resetting filters."
                : "No active applicant records currently available in MongoDB Atlas."}
            </p>
            {hasActiveFilters && (
              <button
                className="btn btn-primary"
                onClick={clearFilters}
                style={{ marginTop: "14px", padding: "8px 18px", fontSize: "0.82rem" }}
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "22px" }}>
            {filteredDepartments.map((deptGroup) => (
              <div
                key={deptGroup.department}
                className="card"
                style={{
                  boxShadow: "var(--shadow-sm)",
                  border: "1px solid var(--border-light)",
                  overflow: "hidden",
                }}
              >
                {/* Department Header */}
                <div
                  style={{
                    padding: "16px 22px",
                    background: "linear-gradient(90deg, #F8FAFC 0%, #FFFFFF 100%)",
                    borderBottom: "1px solid var(--border-light)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: "12px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <div
                      style={{
                        width: "34px",
                        height: "34px",
                        borderRadius: "8px",
                        background: "var(--blue-xlight)",
                        color: "var(--blue-primary)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontWeight: 700,
                      }}
                    >
                      <Building2 size={18} />
                    </div>
                    <div>
                      <h3
                        style={{
                          fontSize: "1rem",
                          fontWeight: 700,
                          color: "var(--text-dark)",
                          margin: 0,
                        }}
                      >
                        {deptGroup.department}
                      </h3>
                      <div
                        style={{
                          fontSize: "0.72rem",
                          color: "var(--text-muted)",
                          marginTop: "2px",
                        }}
                      >
                        Academic Applied Department
                      </div>
                    </div>
                  </div>

                  {/* Department Counts Breakdown */}
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span
                      style={{
                        background: "var(--blue-xlight)",
                        color: "var(--blue-primary)",
                        border: "1px solid var(--blue-light)",
                        borderRadius: "20px",
                        padding: "4px 12px",
                        fontSize: "0.75rem",
                        fontWeight: 700,
                      }}
                    >
                      Total Active: {deptGroup.activeCount}
                    </span>

                    <span
                      style={{
                        background: "var(--success-bg)",
                        color: "var(--success)",
                        border: "1px solid var(--success-border)",
                        borderRadius: "20px",
                        padding: "4px 12px",
                        fontSize: "0.75rem",
                        fontWeight: 600,
                      }}
                    >
                      Approved: {deptGroup.approvedCount}
                    </span>

                    <span
                      style={{
                        background: "var(--warning-bg)",
                        color: "var(--warning)",
                        border: "1px solid var(--warning-border)",
                        borderRadius: "20px",
                        padding: "4px 12px",
                        fontSize: "0.75rem",
                        fontWeight: 600,
                      }}
                    >
                      Pending: {deptGroup.pendingCount}
                    </span>
                  </div>
                </div>

                {/* Department Applicant Table */}
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th className="col-slno" style={{ width: 70, minWidth: 70, textAlign: "center" }}>Sl.No</th>
                        <th>Department</th>
                        <th>Applicant Name</th>
                        <th>Applicant ID</th>
                        <th style={{ width: "160px" }}>Admission Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {deptGroup.filteredApplicants.map((app, index) => (
                        <tr key={app.applicantId}>
                          <td
                            className="col-slno"
                            style={{
                              color: "var(--text-muted)",
                              fontWeight: 500,
                              fontSize: "0.85rem",
                              width: 70,
                              minWidth: 70,
                              textAlign: "center",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {index + 1}
                          </td>
                          <td style={{ fontWeight: 600, color: "var(--text-dark)" }}>
                            {app.department}
                          </td>
                          <td
                            style={{
                              fontWeight: 600,
                              color: "var(--blue-deep)",
                              fontSize: "0.88rem",
                            }}
                          >
                            {app.name}
                          </td>
                          <td>
                            <span className="candidate-id-badge">{app.applicantId}</span>
                          </td>
                          <td>
                            {app.status === "Approved" ? (
                              <span
                                className="badge badge-eligible"
                                style={{
                                  padding: "4px 12px",
                                  fontSize: "0.76rem",
                                  fontWeight: 700,
                                  gap: "6px",
                                }}
                              >
                                <CheckCircle2 size={13} />
                                Approved
                              </span>
                            ) : app.status === "Pending" ? (
                              <span
                                className="badge badge-pending"
                                style={{
                                  padding: "4px 12px",
                                  fontSize: "0.76rem",
                                  fontWeight: 700,
                                  gap: "6px",
                                }}
                              >
                                <Clock size={13} />
                                Pending
                              </span>
                            ) : (
                              <span
                                className="badge"
                                style={{
                                  background: "#F1F5F9",
                                  color: "var(--text-muted)",
                                  padding: "4px 12px",
                                  fontSize: "0.76rem",
                                }}
                              >
                                {app.status}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
