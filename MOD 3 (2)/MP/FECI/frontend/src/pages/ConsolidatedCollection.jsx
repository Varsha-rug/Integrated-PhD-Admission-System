import React, { useEffect, useState, useMemo, useRef } from "react";
import Header from "../components/Header";
import { consolidatedAPI } from "../services/api";
import { useAuth } from "../context/AuthContext";

const DEPT_FULL_NAMES = {
  CSE: "Computer Science and Engineering",
  CS: "Computer Science",
  IT: "Information Technology",
  ECE: "Electronics and Communication Engineering",
  EEE: "Electrical and Electronics Engineering",
  Chemical: "Chemical Engineering",
  CHE: "Chemistry",
  MAT: "Mathematics",
  Civil: "Civil Engineering",
  CE: "Civil Engineering",
  Mechanical: "Mechanical Engineering",
  ME: "Mechanical Engineering",
  PHY: "Physics",
  ENG: "English",
  EI: "Electronics and Instrumentation",
  EIE: "Electronics and Instrumentation",
};

const isTestCandidate = (c) => {
  if (!c) return false;
  const appId = (
    c.regNo ||
    c.candidateId ||
    c.applicationId ||
    c.applicantId ||
    c.app_id ||
    ""
  ).toUpperCase();
  const name = (c.name || c.candidateName || "").toLowerCase().trim();
  const email = (c.email || c.mail_id || "").toLowerCase().trim();
  return (
    appId.includes("PHD20269999") ||
    appId.includes("26CSE1999") ||
    name === "test candidate" ||
    name.includes("test candidate") ||
    email.includes("test@gmail")
  );
};

export default function ConsolidatedCollection() {
  const { user, isResearchDirector, isRD } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);
  const [selectedDept, setSelectedDept] = useState("ALL");

  // PDF Modal State
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pdfBlobUrl, setPdfBlobUrl] = useState(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState(null);

  // Print ref
  const printAreaRef = useRef(null);

  // Fetch consolidated data from backend
  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await consolidatedAPI.getData();
      if (res && res.data) {
        const rawData = res.data;
        if (rawData.departments) {
          Object.keys(rawData.departments).forEach((deptKey) => {
            const deptObj = rawData.departments[deptKey];
            if (deptObj && Array.isArray(deptObj.candidates)) {
              deptObj.candidates = deptObj.candidates.filter((c) => !isTestCandidate(c));
              deptObj.totalCount = deptObj.candidates.length;
              deptObj.selectedCount = deptObj.candidates.filter((c) => c.statusCode === "S").length;
              deptObj.waitlistCount = deptObj.candidates.filter((c) => c.statusCode === "W").length;
              deptObj.notSelectedCount = deptObj.candidates.filter((c) => c.statusCode === "N").length;
            }
          });
        }
        if (Array.isArray(rawData.overallCandidates)) {
          rawData.overallCandidates = rawData.overallCandidates.filter((c) => !isTestCandidate(c));
        }
        if (rawData.currentSheet && Array.isArray(rawData.currentSheet.candidates)) {
          rawData.currentSheet.candidates = rawData.currentSheet.candidates.filter((c) => !isTestCandidate(c));
          rawData.currentSheet.totalCount = rawData.currentSheet.candidates.length;
          rawData.currentSheet.selectedCount = rawData.currentSheet.candidates.filter((c) => c.statusCode === "S").length;
          rawData.currentSheet.waitlistCount = rawData.currentSheet.candidates.filter((c) => c.statusCode === "W").length;
          rawData.currentSheet.notSelectedCount = rawData.currentSheet.candidates.filter((c) => c.statusCode === "N").length;
        }
        setData(rawData);
        if (user && user.department && !isResearchDirector && !isRD) {
          setSelectedDept(user.department);
        }
      } else {
        setError("Invalid response format from server.");
      }
    } catch (err) {
      console.error("[ConsolidatedCollection] Error fetching data:", err);
      setError("Failed to load consolidated collection. Please check backend connection.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Total candidates across all departments
  const totalAllCandidates = useMemo(() => {
    if (!data || !data.departments) return 0;
    return Object.values(data.departments).reduce(
      (acc, d) => acc + (d.candidates ? d.candidates.filter((c) => !isTestCandidate(c)).length : (d.totalCount || 0)),
      0
    );
  }, [data]);

  // Sheets to display
  const sheetsToDisplay = useMemo(() => {
    if (!data || !data.departments) return [];
    if (selectedDept === "ALL") {
      // Return all departments that have candidates first, followed by others
      const withCands = Object.values(data.departments).filter((d) => (d.totalCount || 0) > 0);
      return withCands.length > 0 ? withCands : [data.departments["CSE"] || {}];
    }
    const single = data.departments[selectedDept] || {
      department: selectedDept,
      departmentName: `Department of ${DEPT_FULL_NAMES[selectedDept] || selectedDept}`,
      academicYear: "2026-2027",
      candidates: [],
      totalCount: 0,
      selectedCount: 0,
      waitlistCount: 0,
      notSelectedCount: 0,
    };
    return [single];
  }, [data, selectedDept]);

  // Handle PDF Viewing in Modal
  const handleViewPdf = async () => {
    setPdfModalOpen(true);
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

    const deptParam = selectedDept === "ALL" ? "all" : selectedDept;
    try {
      const blob = await consolidatedAPI.getPdfBlob(deptParam);
      const pdfBlob = blob.type === "application/pdf" ? blob : new Blob([blob], { type: "application/pdf" });
      const objectUrl = URL.createObjectURL(pdfBlob);
      setPdfBlobUrl(objectUrl);
    } catch (err) {
      console.warn("[ConsolidatedCollection] View PDF API failed, using static sheet fallback:", err);
      const staticFile = selectedDept === "ALL" ? "all.pdf" : `${selectedDept}.pdf`;
      setPdfBlobUrl(`/consolidated_sheets/${staticFile}`);
    } finally {
      setPdfLoading(false);
    }
  };

  // Handle PDF Download
  const handleDownloadPdf = async () => {
    const deptParam = selectedDept === "ALL" ? "all" : selectedDept;
    const filename = selectedDept === "ALL"
      ? "Consolidated_Evaluation_Sheet_All_Departments.pdf"
      : `Consolidated_Evaluation_Sheet_${selectedDept}.pdf`;

    try {
      const blob = await consolidatedAPI.getPdfBlob(deptParam);
      const pdfBlob = blob.type === "application/pdf" ? blob : new Blob([blob], { type: "application/pdf" });
      const url = URL.createObjectURL(pdfBlob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", filename);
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
      console.warn("[ConsolidatedCollection] Download blob failed, fallback to static file:", err);
      const staticFile = selectedDept === "ALL" ? "all.pdf" : `${selectedDept}.pdf`;
      const link = document.createElement("a");
      link.href = `/consolidated_sheets/${staticFile}`;
      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
  };

  // Handle Print
  const handlePrint = () => {
    window.print();
  };

  const handleClosePdfModal = () => {
    setPdfModalOpen(false);
    if (pdfBlobUrl && pdfBlobUrl.startsWith("blob:")) {
      try {
        URL.revokeObjectURL(pdfBlobUrl);
      } catch (e) {
        // ignore
      }
      setPdfBlobUrl(null);
    }
  };

  return (
    <div className="page-container consolidated-collection-page">
      <Header
        title="Consolidated Collection"
        subtitle="Official Department-wise Consolidated Evaluation Sheet (Overall)"
        icon="📋"
      />

      {/* Control Bar: Department Tabs & Action Buttons */}
      <div className="consolidated-toolbar" style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "12px",
        marginBottom: "20px",
        background: "var(--card-bg, #ffffff)",
        padding: "14px 20px",
        borderRadius: "10px",
        border: "1px solid var(--border-light, #e2e8f0)",
        boxShadow: "0 1px 3px rgba(0,0,0,0.05)"
      }}>
        {/* Department Selection Tabs */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
          <span style={{ fontWeight: 600, fontSize: "13px", color: "var(--text-muted, #64748b)" }}>
            Department:
          </span>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
            {/* All Departments Option */}
            <button
              type="button"
              onClick={() => setSelectedDept("ALL")}
              style={{
                padding: "6px 14px",
                borderRadius: "6px",
                fontSize: "13px",
                fontWeight: selectedDept === "ALL" ? 600 : 500,
                border: selectedDept === "ALL" ? "1.5px solid #2563eb" : "1px solid #cbd5e1",
                background: selectedDept === "ALL" ? "#eff6ff" : "#ffffff",
                color: selectedDept === "ALL" ? "#1d4ed8" : "#334155",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                transition: "all 0.15s ease",
              }}
            >
              <span>All Departments</span>
              {totalAllCandidates > 0 && (
                <span style={{
                  padding: "1px 6px",
                  borderRadius: "10px",
                  fontSize: "11px",
                  fontWeight: 700,
                  background: selectedDept === "ALL" ? "#2563eb" : "#e2e8f0",
                  color: selectedDept === "ALL" ? "#ffffff" : "#475569",
                }}>
                  {totalAllCandidates}
                </span>
              )}
            </button>

            {/* Individual Departments */}
            {["CSE", "Civil", "Mechanical", "ECE", "EEE", "IT", "Chemical"].map((deptKey) => {
              const deptData = data?.departments?.[deptKey];
              const count = deptData?.totalCount || 0;
              const isSelected = selectedDept === deptKey;
              return (
                <button
                  key={deptKey}
                  type="button"
                  onClick={() => setSelectedDept(deptKey)}
                  style={{
                    padding: "6px 14px",
                    borderRadius: "6px",
                    fontSize: "13px",
                    fontWeight: isSelected ? 600 : 500,
                    border: isSelected ? "1.5px solid #2563eb" : "1px solid #cbd5e1",
                    background: isSelected ? "#eff6ff" : "#ffffff",
                    color: isSelected ? "#1d4ed8" : "#334155",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    transition: "all 0.15s ease",
                  }}
                >
                  <span>{deptKey}</span>
                  {count > 0 && (
                    <span style={{
                      padding: "1px 6px",
                      borderRadius: "10px",
                      fontSize: "11px",
                      fontWeight: 700,
                      background: isSelected ? "#2563eb" : "#e2e8f0",
                      color: isSelected ? "#ffffff" : "#475569",
                    }}>
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Action Buttons */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleViewPdf}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "8px 14px",
              fontSize: "13px",
              fontWeight: 600,
              borderRadius: "6px",
              cursor: "pointer",
              background: "#2563eb",
              color: "#ffffff",
              border: "none",
            }}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            <span>View PDF</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleDownloadPdf}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "8px 14px",
              fontSize: "13px",
              fontWeight: 600,
              borderRadius: "6px",
              cursor: "pointer",
              background: "#f1f5f9",
              color: "#1e293b",
              border: "1px solid #cbd5e1",
            }}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            <span>Download PDF</span>
          </button>

          <button
            type="button"
            className="btn btn-outline"
            onClick={handlePrint}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "8px 14px",
              fontSize: "13px",
              fontWeight: 600,
              borderRadius: "6px",
              cursor: "pointer",
              background: "#ffffff",
              color: "#334155",
              border: "1px solid #cbd5e1",
            }}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="6 9 6 2 18 2 18 9" />
              <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
              <rect x="6" y="14" width="12" height="8" />
            </svg>
            <span>Print</span>
          </button>

          <button
            type="button"
            className="btn btn-ghost"
            onClick={fetchData}
            title="Refresh database records"
            style={{
              padding: "8px 10px",
              fontSize: "13px",
              borderRadius: "6px",
              cursor: "pointer",
              background: "transparent",
              color: "#64748b",
              border: "1px solid #cbd5e1",
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
            </svg>
          </button>
        </div>
      </div>

      {/* Main Official Evaluation Sheets Area */}
      <div ref={printAreaRef} style={{ display: "flex", flexDirection: "column", gap: "36px" }}>
        {sheetsToDisplay.map((sheet, sIdx) => {
          const cands = (sheet.candidates || []).filter((c) => !isTestCandidate(c));
          const rows = [...cands];
          const targetCount = Math.max(13, cands.length);
          for (let i = cands.length + 1; i <= targetCount; i++) {
            rows.push({
              slNo: i,
              isBlank: true,
            });
          }

          let yr = String(sheet.academicYear || "2026-2027").trim();
          if (yr === "26" || yr === "26-27" || yr === "2026-27") {
            yr = "2026-2027";
          }

          return (
            <div
              key={sheet.department || sIdx}
              className="official-evaluation-sheet-card"
              style={{
                background: "#ffffff",
                borderRadius: "8px",
                border: "1.5px solid #000000",
                boxShadow: "0 2px 8px rgba(0,0,0,0.06)",
                padding: "36px 32px 48px 32px",
                margin: "0 auto",
                width: "100%",
                maxWidth: "1280px",
                fontFamily: "'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
                color: "#0f172a",
                pageBreakAfter: sIdx < sheetsToDisplay.length - 1 ? "always" : "auto",
              }}
            >
              {/* Document Header - Strictly matching reference screenshot */}
              <div style={{ textAlign: "center", marginBottom: "22px" }}>
                <h2 style={{
                  margin: "0 0 6px 0",
                  fontSize: "20px",
                  fontWeight: 800,
                  letterSpacing: "0.2px",
                  color: "#000000",
                  textTransform: "none",
                }}>
                  {sheet.departmentName}
                </h2>
                <h3 style={{
                  margin: 0,
                  fontSize: "16px",
                  fontWeight: 800,
                  letterSpacing: "0.3px",
                  color: "#000000",
                }}>
                  Consolidated EVALUATION SHEET (OVERALL) ({yr})
                </h3>
              </div>

              {/* Evaluation Table - Replicating Reference Screenshot exactly */}
              <div style={{ overflowX: "auto" }}>
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    border: "1.5px solid #000000",
                    fontSize: "11px",
                    lineHeight: 1.25,
                  }}
                >
                  <thead>
                    <tr style={{ background: "#ffffff" }}>
                      <th style={thStyle(32)}>
                        Sl.<br />No.
                      </th>
                      <th style={thStyle(90)}>
                        Registration<br />number
                      </th>
                      <th style={thStyle(150)}>
                        Name
                      </th>
                      <th style={thStyle(80)}>
                        PhD<br />Category
                      </th>
                      <th style={thStyle(140)}>
                        Marks scored in<br />qualifying post<br />graduate degree<br />examination<br />(20marks) (A)
                      </th>
                      <th style={thStyle(90)}>
                        Entrance Test<br />marks (30<br />marks)<br />(B)
                      </th>
                      <th style={thStyle(90)}>
                        Interview<br />Performance<br />(50 marks)<br />(C)
                      </th>
                      <th style={thStyle(95)}>
                        Total Marks<br />(X=A+B+C)
                      </th>
                      <th style={thStyle(85)}>
                        Rank<br />derived<br />from total<br />marks
                      </th>
                      <th style={thStyle(75)}>
                        Category<br />Claimed
                      </th>
                      <th style={thStyle(75)}>
                        Category<br />allotted
                      </th>
                      <th style={thStyle(95)}>
                        Status<br />Select<br />(S)/<br />Not<br />Selected<br />(N)/<br />Waitlist<br />(W)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, idx) => {
                      const isBlank = r.isBlank;
                      return (
                        <tr
                          key={isBlank ? `blank-${r.slNo}` : (r.candidateId || idx)}
                          style={{
                            height: "28px",
                            background: isBlank ? "#ffffff" : (idx % 2 === 0 ? "#ffffff" : "#fcfdfe"),
                          }}
                        >
                          {/* 1. Sl. No. */}
                          <td style={tdCenterStyle(32, true)}>
                            {r.slNo}
                          </td>

                          {/* 2. Registration number */}
                          <td style={tdCenterStyle(90)}>
                            {!isBlank ? r.regNo : ""}
                          </td>

                          {/* 3. Name */}
                          <td style={tdLeftStyle(150)}>
                            {!isBlank ? r.name : ""}
                          </td>

                          {/* 4. PhD Category (PT(E)/FT/PT(I)) */}
                          <td style={tdCenterStyle(80)}>
                            {!isBlank ? r.phdCategory : ""}
                          </td>

                          {/* 5. Qualifying PG Marks (20) - A */}
                          <td style={tdCenterStyle(140)}>
                            {!isBlank ? r.marksA : ""}
                          </td>

                          {/* 6. Entrance Test Marks (30) - B */}
                          <td style={tdCenterStyle(90)}>
                            {!isBlank ? r.marksB : ""}
                          </td>

                          {/* 7. Interview Performance (50) - C */}
                          <td style={tdCenterStyle(90)}>
                            {!isBlank ? r.marksC : ""}
                          </td>

                          {/* 8. Total Marks (X = A + B + C) */}
                          <td style={{ ...tdCenterStyle(95), fontWeight: !isBlank ? 800 : 400 }}>
                            {!isBlank ? r.totalMarks : ""}
                          </td>

                          {/* 9. Rank derived from total marks */}
                          <td style={{ ...tdCenterStyle(85), fontWeight: !isBlank ? 700 : 400 }}>
                            {!isBlank ? r.rank : ""}
                          </td>

                          {/* 10. Category Claimed */}
                          <td style={tdCenterStyle(75)}>
                            {!isBlank ? r.categoryClaimed : ""}
                          </td>

                          {/* 11. Category Allotted */}
                          <td style={tdCenterStyle(75)}>
                            {!isBlank ? r.categoryAllotted : ""}
                          </td>

                          {/* 12. Status Select (S) / Not Selected (N) / Waitlist (W) */}
                          <td style={tdCenterStyle(95)}>
                            {!isBlank ? (
                              <span style={{
                                fontWeight: 700,
                                color: r.statusCode === "S" ? "#15803d" : (r.statusCode === "W" ? "#b45309" : "#64748b"),
                              }}>
                                {r.status}
                              </span>
                            ) : ""}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Evaluation Committee Signatures Section */}
              <div style={{ marginTop: "44px", paddingTop: "20px" }}>
                <div style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(5, 1fr)",
                  gap: "16px",
                  textAlign: "center",
                }}>
                  <div>
                    <div style={{ borderBottom: "1px solid #000000", marginBottom: "6px", height: "30px" }}></div>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "#000000" }}>Examiner 1 (Internal)</div>
                  </div>
                  <div>
                    <div style={{ borderBottom: "1px solid #000000", marginBottom: "6px", height: "30px" }}></div>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "#000000" }}>Examiner 2 (Internal)</div>
                  </div>
                  <div>
                    <div style={{ borderBottom: "1px solid #000000", marginBottom: "6px", height: "30px" }}></div>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "#000000" }}>External Expert Member</div>
                  </div>
                  <div>
                    <div style={{ borderBottom: "1px solid #000000", marginBottom: "6px", height: "30px" }}></div>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "#000000" }}>Head of Department (HOD)</div>
                  </div>
                  <div>
                    <div style={{ borderBottom: "1px solid #000000", marginBottom: "6px", height: "30px" }}></div>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "#000000" }}>Research Director</div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* PDF Preview Modal */}
      {pdfModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            backgroundColor: "rgba(15, 23, 42, 0.75)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
          }}
          onClick={handleClosePdfModal}
        >
          <div
            style={{
              backgroundColor: "#ffffff",
              borderRadius: "12px",
              boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.35)",
              width: "100%",
              maxWidth: "1140px",
              height: "92vh",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
              border: "1px solid #e2e8f0",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "16px 24px",
              borderBottom: "1px solid #e2e8f0",
              background: "#f8fafc",
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 700, color: "#0f172a" }}>
                  Consolidated Evaluation Sheet PDF - {selectedDept === "ALL" ? "All Departments" : (DEPT_FULL_NAMES[selectedDept] || selectedDept)}
                </h3>
                <div style={{ fontSize: "12px", color: "#64748b", marginTop: "2px" }}>
                  Selection: {selectedDept === "ALL" ? "All Departments (Complete Booklet)" : selectedDept}
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  style={{
                    padding: "7px 14px",
                    borderRadius: "6px",
                    background: "#2563eb",
                    color: "#ffffff",
                    border: "none",
                    fontWeight: 600,
                    fontSize: "13px",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                  }}
                >
                  Download PDF
                </button>
                <button
                  type="button"
                  onClick={handleClosePdfModal}
                  style={{
                    padding: "7px 12px",
                    borderRadius: "6px",
                    background: "#f1f5f9",
                    color: "#475569",
                    border: "1px solid #cbd5e1",
                    fontWeight: 600,
                    fontSize: "13px",
                    cursor: "pointer",
                  }}
                >
                  ✕ Close
                </button>
              </div>
            </div>

            {/* Modal Body / PDF Object */}
            <div style={{ flex: 1, position: "relative", backgroundColor: "#334155" }}>
              {pdfLoading && (
                <div style={{
                  position: "absolute",
                  inset: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#ffffff",
                  fontSize: "15px",
                  fontWeight: 600,
                }}>
                  Generating official Consolidated Evaluation Sheet PDF...
                </div>
              )}
              {pdfBlobUrl && !pdfLoading && (
                <object
                  data={pdfBlobUrl}
                  type="application/pdf"
                  width="100%"
                  height="100%"
                  style={{ border: "none" }}
                >
                  <iframe
                    src={pdfBlobUrl}
                    width="100%"
                    height="100%"
                    style={{ border: "none" }}
                    title="Consolidated Evaluation Sheet"
                  />
                </object>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Table Styling Helpers ───────────────────────────────────────────────────────
function thStyle(minW) {
  return {
    border: "1px solid #000000",
    padding: "6px 4px",
    fontWeight: 700,
    fontSize: "10.5px",
    textAlign: "center",
    verticalAlign: "middle",
    minWidth: minW ? `${minW}px` : "auto",
    color: "#000000",
  };
}

function tdCenterStyle(minW, isSlNo = false) {
  return {
    border: "1px solid #000000",
    padding: "4px 6px",
    textAlign: "center",
    verticalAlign: "middle",
    minWidth: minW ? `${minW}px` : "auto",
    color: "#000000",
  };
}

function tdLeftStyle(minW) {
  return {
    border: "1px solid #000000",
    padding: "4px 8px",
    textAlign: "left",
    verticalAlign: "middle",
    minWidth: minW ? `${minW}px` : "auto",
    color: "#000000",
    fontWeight: 600,
  };
}
