import React, { useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { candidatesAPI } from "../services/api";
import Header from "../components/Header";
import { useAuth } from "../context/AuthContext";
import { DepartmentBadge } from "../components/StatusBadge";

// Standard departments list & full names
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

// Verbatim 17 numbered entries as shown in reference document image
const VERIFICATION_ENTRIES = [
  {
    id: 1,
    num: "1.",
    text: "High School/Higher Secondary Certificate/Birth Certificate for verification of Date of Birth",
    subtext: null,
    isItalicBold: false,
    remarks: null,
  },
  {
    id: 2,
    num: "2.",
    text: "H.Sc. Mark sheet",
    subtext: null,
    isItalicBold: false,
    remarks: null,
  },
  {
    id: 3,
    num: "3.",
    text: "B.E /B.Tech/ B.Sc/ B.A Degree Certificate",
    subtext: null,
    isItalicBold: false,
    remarks: null,
  },
  {
    id: 4,
    num: "4.",
    text: "M.E/M.Tech./M.Sc/MCA/M.A Degree Certificate",
    subtext: null,
    isItalicBold: false,
    remarks: null,
  },
  {
    id: 5,
    num: "5.",
    text: "PG Mark sheets",
    subtext: null,
    isItalicBold: false,
    remarks: null,
  },
  {
    id: 6,
    num: "6.",
    text: "Transfer Certificate & Conduct Certificate",
    subtext: null,
    isItalicBold: false,
    remarks: null,
  },
  {
    id: 7,
    num: "7.",
    text: "Residence Certificate to claim Puducherry U.T. (to be endorsed/obtained on or after 24.08.2023",
    subtext: null,
    isItalicBold: false,
    remarks: null,
  },
  {
    id: 8,
    num: "8.",
    text: "Community / Freedom Fighter / Ex-Serviceman/ Person with Disabilities/Sports certificates, if applicable",
    subtext: null,
    isItalicBold: false,
    remarks: null,
  },
  {
    id: 9,
    num: "9.",
    text: "Research proposal not exceeding 2 pages. (8 copies)",
    subtext: null,
    isItalicBold: false,
    remarks: null,
  },
  {
    id: 10,
    num: "10",
    text: "Reprint of Research Publications( if any)",
    subtext: null,
    isItalicBold: false,
    remarks: null,
  },
  {
    id: 11,
    num: "11",
    text: "Additional Documents For Part Time candidates only:",
    subtext: null,
    isItalicBold: true,
    remarks: null,
  },
  {
    id: 12,
    num: "12",
    text: "No Objection Certificate as given in Form(i) (attached)",
    subtext: null,
    isItalicBold: false,
    remarks: null,
  },
  {
    id: 13,
    num: "13",
    text: "Experience Certificate as given in Form(ii)",
    subtext: "(Experience will be counted after obtaining qualifying degree (PG))",
    isItalicBold: false,
    subtextItalic: true,
    remarks: null,
  },
  {
    id: 14,
    num: "14",
    text: "Proof of AICTE affiliation of Institute / Centrally Funded Research Institute candidates",
    subtext: null,
    isItalicBold: false,
    remarks: null,
  },
  {
    id: 15,
    num: "15",
    text: "Additional Documents For Other state candidates who claim OBC (if applicable)",
    subtext: "To claim OBC status,(if applicable) non creamy layer OBC certificate dated on or after 24.08.2023 is to be produced.",
    isItalicBold: true,
    subtextItalic: true,
    remarks: null,
  },
  {
    id: 16,
    num: "16",
    text: "Additional Document for the candidate who have applied under FN only:",
    subtext: "Sponsorship certificate by Government of India or their respective Government on any exchange programme are admitted in this category.",
    isItalicBold: true,
    subtextItalic: true,
    remarks: null,
  },
  {
    id: 17,
    num: "17",
    text: "Additional Comments/ Remarks",
    subtext: null,
    isItalicBold: true,
    remarks: [
      "1. Candidates from Polytechnic colleges and school will be considered only for Full-Time Ph.D mode",
      "2. The shortlisted candidates for Part time mode will be considered for admission only if their Institute is recognized as Research centre by PTU fulfilling the conditions as in PTU Ph.D regulations.",
      "3. Admitted candidates (both part-time and full-time) have to do the coursework in PTU campus as per regulation (in offline mode only)",
    ],
  },
];

// Helper to determine badge styling for individual checklist items
function getItemStatusStyle(status) {
  switch (status) {
    case "Verified":
      return {
        background: "#DEF7EC",
        color: "#03543F",
        border: "1px solid #BCF0DA",
      };
    case "Pending":
      return {
        background: "#FEF08A",
        color: "#854D0E",
        border: "1px solid #FDE047",
      };
    case "Rejected":
      return {
        background: "#FDE8E8",
        color: "#9B1C1C",
        border: "1px solid #F8B4B4",
      };
    case "Not Applicable":
    default:
      return {
        background: "#F1F5F9",
        color: "#475569",
        border: "1px solid #CBD5E1",
      };
  }
}

// Helper to compute overall verification status and badge for a candidate
function getCandidateVerificationMeta(candidate) {
  const sign = (candidate?.sign || "P").toUpperCase();
  if (sign === "A") {
    return {
      status: "Absent",
      label: "● Absent",
      badgeClass: "absent",
      verifiedCount: 0,
      totalCount: 17,
      bg: "#FEE2E2",
      color: "#991B1B",
      border: "#FECACA",
    };
  }

  const cert = candidate?.certificateVerification || candidate?.certificate_verification;
  if (!cert) {
    return {
      status: "Pending",
      label: "● Pending Review",
      badgeClass: "pending",
      verifiedCount: 0,
      totalCount: 17,
      bg: "#FEF3C7",
      color: "#92400E",
      border: "#FDE68A",
    };
  }

  const statuses = cert.statuses || {};
  const verifiedCount =
    cert.verifiedCount != null
      ? cert.verifiedCount
      : Object.values(statuses).filter((s) => s === "Verified").length;
  const rejectedCount = Object.values(statuses).filter((s) => s === "Rejected").length;
  const naCount = Object.values(statuses).filter((s) => s === "Not Applicable").length;

  if (cert.overallStatus === "Rejected" || rejectedCount > 0) {
    return {
      status: "Rejected",
      label: `✕ Rejected (${rejectedCount} Failed)`,
      badgeClass: "rejected",
      verifiedCount,
      totalCount: 17,
      bg: "#FEE2E2",
      color: "#991B1B",
      border: "#FECACA",
    };
  }

  if (cert.overallStatus === "Verified" || verifiedCount === 17 || (verifiedCount + naCount === 17 && verifiedCount > 0)) {
    return {
      status: "Verified",
      label: `✓ Verified (${verifiedCount}/17)`,
      badgeClass: "verified",
      verifiedCount,
      totalCount: 17,
      bg: "#DCFCE7",
      color: "#166534",
      border: "#86EFAC",
    };
  }

  if (verifiedCount > 0) {
    return {
      status: "In Progress",
      label: `⏳ In Progress (${verifiedCount}/17)`,
      badgeClass: "in-progress",
      verifiedCount,
      totalCount: 17,
      bg: "#DBEAFE",
      color: "#1E40AF",
      border: "#BFDBFE",
    };
  }

  return {
    status: "Pending",
    label: "● Pending Review",
    badgeClass: "pending",
    verifiedCount: 0,
    totalCount: 17,
    bg: "#FEF3C7",
    color: "#92400E",
    border: "#FDE68A",
  };
}

export default function CertificateVerification() {
  const navigate = useNavigate();
  const { user, isResearchDirector } = useAuth();
  const userDept = (!isResearchDirector && user?.department) ? user.department : "All";

  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters
  const [searchVal, setSearchVal] = useState("");
  const [deptFilter, setDeptFilter] = useState(userDept);
  const [signFilter, setSignFilter] = useState("All"); // "All" | "P" | "A"
  const [statusFilter, setStatusFilter] = useState("All");

  useEffect(() => {
    if (!isResearchDirector && user?.department) {
      setDeptFilter(user.department);
    }
  }, [isResearchDirector, user?.department]);

  // Detailed Modal State
  const [activeCandidate, setActiveCandidate] = useState(null);
  const [modalStatuses, setModalStatuses] = useState({});
  const [modalNotes, setModalNotes] = useState("");
  const [savingStatus, setSavingStatus] = useState(false);

  // Inline remarks editing
  const [editingRemarksId, setEditingRemarksId] = useState(null);
  const [editingRemarksVal, setEditingRemarksVal] = useState("");

  // Notification Toast
  const [toastMessage, setToastMessage] = useState(null);

  const showToast = (msg, type = "success") => {
    setToastMessage({ msg, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Fetch candidates from MongoDB feci database
  const loadCandidates = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await candidatesAPI.getEligible();
      const list = res.data?.data || [];
      setCandidates(list);
    } catch (err) {
      console.error("Failed to load candidates:", err);
      setError(err.response?.data?.detail || err.message || "Failed to load candidate records.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCandidates();
  }, []);

  // Filter eligible candidates
  const eligibleCandidates = useMemo(() => {
    return candidates.filter((c) => {
      const status = c.eligibilityStatus || c.eligibility;
      return status === "Eligible" || status === "ELIGIBLE";
    });
  }, [candidates]);

  // Apply search & status & sign & department filters
  const filteredCandidates = useMemo(() => {
    return eligibleCandidates.filter((c) => {
      // Search filter
      const q = searchVal.trim().toLowerCase();
      if (q) {
        const nameMatch = c.name && c.name.toLowerCase().includes(q);
        const appMatch =
          (c.applicantId && String(c.applicantId).toLowerCase().includes(q)) ||
          (c.applicant_id && String(c.applicant_id).toLowerCase().includes(q)) ||
          (c.candidateId && String(c.candidateId).toLowerCase().includes(q));
        const deptIdMatch = c.dept_id && String(c.dept_id).toLowerCase().includes(q);
        const remarksMatch = c.remarks && String(c.remarks).toLowerCase().includes(q);
        if (!nameMatch && !appMatch && !deptIdMatch && !remarksMatch) {
          return false;
        }
      }

      // Department filter
      if (deptFilter !== "All") {
        const candDept = c.department || c.category;
        if (candDept !== deptFilter) return false;
      }

      // Sign filter
      if (signFilter !== "All") {
        const candSign = (c.sign || "P").toUpperCase();
        if (candSign !== signFilter) return false;
      }

      // Status filter
      if (statusFilter !== "All") {
        const meta = getCandidateVerificationMeta(c);
        if (statusFilter === "Verified" && meta.status !== "Verified") return false;
        if (statusFilter === "In Progress" && meta.status !== "In Progress") return false;
        if (statusFilter === "Pending" && meta.status !== "Pending") return false;
        if (statusFilter === "Rejected" && meta.status !== "Rejected") return false;
        if (statusFilter === "Absent" && meta.status !== "Absent") return false;
      }

      return true;
    });
  }, [eligibleCandidates, searchVal, deptFilter, signFilter, statusFilter]);

  // Unique departments present in the dataset
  const availableDepts = useMemo(() => {
    const fromList = Array.from(
      new Set(eligibleCandidates.map((c) => c.department || c.category).filter(Boolean))
    );
    const sorted = [...DEPARTMENTS];
    fromList.forEach((d) => {
      if (!sorted.includes(d)) sorted.push(d);
    });
    return sorted.filter((d) => eligibleCandidates.some((c) => (c.department || c.category) === d));
  }, [eligibleCandidates]);

  // Department-wise grouping
  const visibleDepts = useMemo(() => {
    if (deptFilter !== "All") {
      return availableDepts.filter((d) => d === deptFilter && filteredCandidates.some((c) => (c.department || c.category) === d));
    }
    return availableDepts.filter((d) => filteredCandidates.some((c) => (c.department || c.category) === d));
  }, [availableDepts, filteredCandidates, deptFilter]);

  // Summary counts
  const summaryCounts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let verified = 0;
    let inProgress = 0;
    let pending = 0;

    eligibleCandidates.forEach((c) => {
      const signVal = (c.sign || "P").toUpperCase();
      if (signVal === "A") {
        absent++;
      } else {
        present++;
        const meta = getCandidateVerificationMeta(c);
        if (meta.status === "Verified") verified++;
        else if (meta.status === "In Progress") inProgress++;
        else pending++;
      }
    });

    return {
      total: eligibleCandidates.length,
      present,
      absent,
      verified,
      inProgress,
      pending,
    };
  }, [eligibleCandidates]);

  // ── Handle Sign Status Change (P or A) ────────────────────────────────────
  const handleSignChange = async (candidate, newSign) => {
    const candId = candidate._id || candidate.candidateId || candidate.applicantId;
    if (!candId) return;

    const currentSign = (candidate.sign || "P").toUpperCase();
    if (currentSign === "A") {
      showToast("Attendance status is permanently locked as Absent (A).", "warning");
      return;
    }
    if (currentSign === newSign) return;

    // Optimistically update candidate in memory
    setCandidates((prev) =>
      prev.map((c) => {
        const isMatch =
          c._id === candId || c.candidateId === candId || c.applicantId === candId;
        if (isMatch) {
          return { ...c, sign: newSign };
        }
        return c;
      })
    );

    // If candidate was set to Absent and modal is open for them, close modal
    if (
      newSign === "A" &&
      activeCandidate &&
      (activeCandidate._id === candId ||
        activeCandidate.candidateId === candId ||
        activeCandidate.applicantId === candId)
    ) {
      setActiveCandidate(null);
    }

    try {
      await candidatesAPI.updateSign(candId, { sign: newSign });
    } catch (err) {
      console.error("Failed to update sign status:", err);
      // Revert on failure
      setCandidates((prev) =>
        prev.map((c) => {
          const isMatch =
            c._id === candId || c.candidateId === candId || c.applicantId === candId;
          if (isMatch) {
            return { ...c, sign: currentSign };
          }
          return c;
        })
      );
      showToast(
        err.response?.data?.detail || err.message || "Failed to update attendance sign status.",
        "error"
      );
    }
  };

  // ── Inline Remarks Editing ────────────────────────────────────────────────
  const handleStartEditRemarks = (candidate) => {
    const candId = candidate._id || candidate.candidateId || candidate.applicantId;
    setEditingRemarksId(candId);
    setEditingRemarksVal(candidate.remarks || candidate.certificateVerification?.notes || "");
  };

  const handleSaveRemarks = async (candidate) => {
    const candId = candidate._id || candidate.candidateId || candidate.applicantId;
    if (!candId) return;

    try {
      setCandidates((prev) =>
        prev.map((c) => {
          const isMatch =
            c._id === candId || c.candidateId === candId || c.applicantId === candId;
          if (isMatch) {
            return { ...c, remarks: editingRemarksVal };
          }
          return c;
        })
      );
      setEditingRemarksId(null);
      await candidatesAPI.updateRemarks(candId, { remarks: editingRemarksVal });
      showToast(`Remarks updated for ${candidate.name}.`, "success");
    } catch (err) {
      console.error("Failed to save remarks:", err);
      showToast("Failed to save candidate remarks.", "error");
    }
  };

  // Active Candidate Modal Lock status - allows evaluator to review and edit
  const activeCert = activeCandidate?.certificateVerification || activeCandidate?.certificate_verification;
  const isVerificationLocked = false;

  // Department candidates list for sequential navigation
  const currentDeptCandidates = useMemo(() => {
    if (!activeCandidate) return [];
    const candDept = activeCandidate.department || activeCandidate.category;
    return filteredCandidates.filter((c) => (c.department || c.category) === candDept);
  }, [filteredCandidates, activeCandidate]);

  const currentCandidateIndex = useMemo(() => {
    if (!activeCandidate || currentDeptCandidates.length === 0) return -1;
    const id = activeCandidate._id || activeCandidate.candidateId || activeCandidate.applicantId;
    return currentDeptCandidates.findIndex(
      (c) => (c._id && c._id === id) || (c.candidateId && c.candidateId === id) || (c.applicantId && c.applicantId === id)
    );
  }, [activeCandidate, currentDeptCandidates]);

  // ── Open Detailed Verification Modal for a Candidate ──────────────────────
  const handleOpenVerification = (candidate) => {
    setActiveCandidate(candidate);

    const signVal = (candidate.sign || "P").toUpperCase();
    const cert = candidate.certificateVerification || candidate.certificate_verification;
    const initialStatuses = {};

    VERIFICATION_ENTRIES.forEach((entry) => {
      if (entry.id === 11) {
        initialStatuses[entry.id] = "Not Applicable";
      } else if (cert?.statuses && cert.statuses[entry.id]) {
        initialStatuses[entry.id] = cert.statuses[entry.id];
      } else if (signVal === "A") {
        initialStatuses[entry.id] = "Not Applicable";
      } else {
        initialStatuses[entry.id] = "Verified";
      }
    });

    setModalStatuses(initialStatuses);
    setModalNotes(
      cert?.notes ||
        candidate.remarks ||
        (signVal === "A"
          ? "Absent - Candidate did not appear for certificate verification."
          : "All original certificates verified in person.")
    );
  };

  const handleCloseModal = () => {
    if (savingStatus) return;
    setActiveCandidate(null);
  };

  // Candidate Stepper: Previous / Next
  const handlePrevCandidate = () => {
    if (savingStatus) return;
    if (currentCandidateIndex > 0) {
      handleOpenVerification(currentDeptCandidates[currentCandidateIndex - 1]);
    }
  };

  const handleNextCandidate = () => {
    if (savingStatus) return;
    if (currentCandidateIndex >= 0 && currentCandidateIndex < currentDeptCandidates.length - 1) {
      handleOpenVerification(currentDeptCandidates[currentCandidateIndex + 1]);
    }
  };

  // Change status of a specific entry in modal
  const handleItemStatusChange = (entryId, newStatus) => {
    setModalStatuses((prev) => ({
      ...prev,
      [entryId]: newStatus,
    }));
  };

  // Bulk set in modal
  const handleBulkStatusChange = (statusVal) => {
    const updated = {};
    VERIFICATION_ENTRIES.forEach((entry) => {
      if (entry.id === 11) {
        updated[entry.id] = "Not Applicable";
      } else {
        updated[entry.id] = statusVal;
      }
    });
    setModalStatuses(updated);
    showToast(`All entries marked as '${statusVal}'`);
  };

  const handleSetRemainingNA = () => {
    const updated = { ...modalStatuses };
    VERIFICATION_ENTRIES.forEach((entry) => {
      if (entry.id === 11) {
        updated[entry.id] = "Not Applicable";
      } else if (!updated[entry.id] || updated[entry.id] === "Pending") {
        updated[entry.id] = "Not Applicable";
      }
    });
    setModalStatuses(updated);
    showToast("Pending entries set to 'Not Applicable'");
  };

  // ── Sequential Action: Complete Verification & Auto-Proceed to Next Candidate ────
  const handleCompleteVerificationAndNext = async () => {
    if (!activeCandidate || savingStatus) return;

    const candId = activeCandidate._id || activeCandidate.candidateId || activeCandidate.applicantId;
    if (!candId) {
      showToast("Cannot save: Candidate ID missing.", "error");
      return;
    }

    try {
      setSavingStatus(true);

      const completeStatuses = {};
      VERIFICATION_ENTRIES.forEach((entry) => {
        if (entry.id === 11) {
          completeStatuses[entry.id] = "Not Applicable";
        } else {
          completeStatuses[entry.id] = "Verified";
        }
      });

      const remarksText = modalNotes.trim() || "All original certificates verified in person.";

      const payload = {
        statuses: completeStatuses,
        overallStatus: "Verified",
        verifiedCount: 16,
        totalEntries: 17,
        notes: remarksText,
        remarks: remarksText,
        sign: "P",
        isLocked: true,
        locked: true,
      };

      await candidatesAPI.updateCertificates(candId, payload);

      // Optimistically update candidate in state
      setCandidates((prev) =>
        prev.map((c) => {
          const isMatch =
            (c._id && c._id === candId) ||
            (c.candidateId && c.candidateId === candId) ||
            (c.applicantId && c.applicantId === candId);
          if (isMatch) {
            return {
              ...c,
              sign: "P",
              remarks: remarksText,
              certificateVerification: {
                ...payload,
                updatedAt: new Date().toISOString(),
              },
            };
          }
          return c;
        })
      );

      const hasNext = currentCandidateIndex >= 0 && currentCandidateIndex < currentDeptCandidates.length - 1;

      if (hasNext) {
        const nextCand = currentDeptCandidates[currentCandidateIndex + 1];
        showToast(`✓ Verified for ${activeCandidate.name}. Advancing to ${nextCand.name}...`, "success");
        handleOpenVerification(nextCand);
      } else {
        showToast(`🎉 Verified for ${activeCandidate.name}. All candidates in this department have been addressed!`, "success");
        setActiveCandidate(null);
      }

      loadCandidates();
    } catch (err) {
      console.error("Failed to complete verification:", err);
      showToast(err.response?.data?.detail || err.message || "Failed to complete verification.", "error");
    } finally {
      setSavingStatus(false);
    }
  };

  // ── Sequential Action: Mark Absent & Auto-Proceed to Next Candidate ──────────────
  const handleMarkAbsentAndNext = async () => {
    if (!activeCandidate || savingStatus) return;

    const candId = activeCandidate._id || activeCandidate.candidateId || activeCandidate.applicantId;
    if (!candId) {
      showToast("Cannot save: Candidate ID missing.", "error");
      return;
    }

    try {
      setSavingStatus(true);

      const absentStatuses = {};
      VERIFICATION_ENTRIES.forEach((entry) => {
        absentStatuses[entry.id] = "Not Applicable";
      });

      const remarksText = modalNotes.trim() || "Absent - Candidate did not appear for certificate verification.";

      // 1. Update sign to A
      await candidatesAPI.updateSign(candId, { sign: "A", remarks: remarksText });

      // 2. Update certificates payload
      const payload = {
        statuses: absentStatuses,
        overallStatus: "Absent",
        verifiedCount: 0,
        totalEntries: 17,
        notes: remarksText,
        remarks: remarksText,
        sign: "A",
        isLocked: true,
        locked: true,
      };

      try {
        await candidatesAPI.updateCertificates(candId, payload);
      } catch (e) {
        // Sign endpoint already set absent
      }

      // Optimistically update candidate in state
      setCandidates((prev) =>
        prev.map((c) => {
          const isMatch =
            (c._id && c._id === candId) ||
            (c.candidateId && c.candidateId === candId) ||
            (c.applicantId && c.applicantId === candId);
          if (isMatch) {
            return {
              ...c,
              sign: "A",
              remarks: remarksText,
              interviewStatus: "Absent",
              shortlistStatus: "Not Shortlisted",
              certificateVerification: {
                ...payload,
                updatedAt: new Date().toISOString(),
              },
            };
          }
          return c;
        })
      );

      const hasNext = currentCandidateIndex >= 0 && currentCandidateIndex < currentDeptCandidates.length - 1;

      if (hasNext) {
        const nextCand = currentDeptCandidates[currentCandidateIndex + 1];
        showToast(`● Marked ${activeCandidate.name} as Absent. Advancing to ${nextCand.name}...`, "warning");
        handleOpenVerification(nextCand);
      } else {
        showToast(`Marked ${activeCandidate.name} as Absent. All candidates in this department have been addressed!`, "success");
        setActiveCandidate(null);
      }

      loadCandidates();
    } catch (err) {
      console.error("Failed to mark absent:", err);
      showToast(err.response?.data?.detail || err.message || "Failed to mark candidate absent.", "error");
    } finally {
      setSavingStatus(false);
    }
  };

  // ── Save Certificate Verification Status to Database ──────────────────────
  const handleSaveVerification = async () => {
    if (!activeCandidate) return;

    const candId = activeCandidate._id || activeCandidate.candidateId || activeCandidate.applicantId;
    if (!candId) {
      showToast("Cannot save: Candidate ID missing.", "error");
      return;
    }

    try {
      setSavingStatus(true);

      const verifiedCount = Object.values(modalStatuses).filter((s) => s === "Verified").length;
      const rejectedCount = Object.values(modalStatuses).filter((s) => s === "Rejected").length;
      const naCount = Object.values(modalStatuses).filter((s) => s === "Not Applicable").length;

      let overallStatus = "Pending";
      if (rejectedCount > 0) {
        overallStatus = "Rejected";
      } else if (verifiedCount === 17 || (verifiedCount + naCount === 17 && verifiedCount > 0)) {
        overallStatus = "Verified";
      } else if (verifiedCount > 0) {
        overallStatus = "Partially Verified";
      }

      const payload = {
        statuses: modalStatuses,
        overallStatus,
        verifiedCount,
        totalEntries: 17,
        notes: modalNotes,
        remarks: modalNotes || activeCandidate.remarks,
        sign: activeCandidate.sign || "P",
        isLocked: true,
        locked: true,
      };

      const res = await candidatesAPI.updateCertificates(candId, payload);
      const updatedCandidate = res.data?.data;

      // Update state in memory cleanly without creating duplicate department entries
      setCandidates((prev) =>
        prev.map((c) => {
          if (c._id && updatedCandidate && c._id === updatedCandidate._id) {
            return updatedCandidate;
          }
          if (c._id && candId && c._id === candId) {
            return updatedCandidate || {
              ...c,
              remarks: modalNotes || c.remarks,
              certificateVerification: {
                ...payload,
                isLocked: true,
                locked: true,
                updatedAt: new Date().toISOString(),
              },
            };
          }

          const isSameApplicant =
            activeCandidate &&
            c.applicantId &&
            (c.applicantId === activeCandidate.applicantId || c.applicantId === updatedCandidate?.applicantId);

          if (isSameApplicant) {
            return {
              ...c,
              remarks: modalNotes || c.remarks,
              certificateVerification: updatedCandidate?.certificateVerification || {
                ...payload,
                isLocked: true,
                locked: true,
                updatedAt: new Date().toISOString(),
              },
            };
          }

          return c;
        })
      );

      await loadCandidates();
      showToast(`Verification status saved successfully for ${activeCandidate.name}!`, "success");
      setActiveCandidate(null);
    } catch (err) {
      console.error("Failed to save verification status:", err);
      showToast(
        err.response?.data?.detail || err.response?.data?.message || err.message || "Failed to save verification status.",
        "error"
      );
    } finally {
      setSavingStatus(false);
    }
  };

  // Metrics for active candidate modal
  const modalVerifiedCount = Object.values(modalStatuses).filter((s) => s === "Verified").length;
  const modalPendingCount = Object.values(modalStatuses).filter((s) => s === "Pending").length;
  const modalNaCount = Object.values(modalStatuses).filter((s) => s === "Not Applicable").length;
  const modalRejectedCount = Object.values(modalStatuses).filter((s) => s === "Rejected").length;

  return (
    <>
      <Header
        title="Certificate Verification"
        subtitle="Department-Wise Physical Document Authentication & Scrutiny"
        icon={
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <path d="M9 15l2 2 4-4" />
          </svg>
        }
      />

      {/* Floating Notification */}
      {toastMessage && (
        <div
          style={{
            position: "fixed",
            top: 24,
            right: 24,
            zIndex: 9999,
            padding: "14px 22px",
            borderRadius: "8px",
            background: toastMessage.type === "error" ? "#DC2626" : toastMessage.type === "info" ? "#1D4ED8" : "#16A34A",
            color: "#ffffff",
            fontWeight: 600,
            boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.25)",
            fontSize: "0.90rem",
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <span>{toastMessage.type === "error" ? "✕" : toastMessage.type === "info" ? "ℹ" : "✓"}</span>
          <span>{toastMessage.msg}</span>
        </div>
      )}

      <div className="page-content">
        {/* KPI Stats Row */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 14, marginBottom: 20 }}>
          <div className="compact-stat-card total" style={{ flex: 1 }}>
            <div className="compact-stat-content" style={{ padding: "14px 18px" }}>
              <div className="compact-stat-value">{summaryCounts.total}</div>
              <div className="compact-stat-label">Total Eligible Candidates</div>
            </div>
          </div>
          <div className="compact-stat-card eligible" style={{ flex: 1 }}>
            <div className="compact-stat-content" style={{ padding: "14px 18px" }}>
              <div className="compact-stat-value" style={{ color: "#16A34A" }}>{summaryCounts.present}</div>
              <div className="compact-stat-label">Present (P)</div>
            </div>
          </div>
          <div className="compact-stat-card" style={{ flex: 1, borderLeft: "4px solid #DC2626", background: "#fff", border: "1px solid var(--border-light)" }}>
            <div className="compact-stat-content" style={{ padding: "14px 18px" }}>
              <div className="compact-stat-value" style={{ color: "#DC2626" }}>{summaryCounts.absent}</div>
              <div className="compact-stat-label">Absent (A - Excluded)</div>
            </div>
          </div>
          <div className="compact-stat-card" style={{ flex: 1, borderLeft: "4px solid #1D4ED8", background: "#fff", border: "1px solid var(--border-light)" }}>
            <div className="compact-stat-content" style={{ padding: "14px 18px" }}>
              <div className="compact-stat-value" style={{ color: "#1D4ED8" }}>{summaryCounts.verified}</div>
              <div className="compact-stat-label">Fully Verified (17/17)</div>
            </div>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div
          className="card"
          style={{
            marginBottom: 20,
            padding: "16px 20px",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-lg, 12px)",
            background: "#fff",
            boxShadow: "var(--shadow-sm)",
          }}
        >
          <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap", justifyContent: "space-between" }}>
            {/* Search Input */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1, minWidth: 240 }}>
              <span style={{ color: "var(--text-muted)" }}>🔍</span>
              <input
                type="text"
                className="filter-input"
                placeholder="Search by Applicant ID, Dept ID, Name, or Remarks..."
                value={searchVal}
                onChange={(e) => setSearchVal(e.target.value)}
                style={{ paddingLeft: 12 }}
              />
            </div>

            {/* Department Filter */}
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <label style={{ fontSize: "0.82rem", fontWeight: 600, color: "var(--text-dark)", whiteSpace: "nowrap" }}>
                Department:
              </label>
              <select
                className="filter-select"
                value={isResearchDirector ? deptFilter : (user?.department || deptFilter)}
                onChange={(e) => isResearchDirector && setDeptFilter(e.target.value)}
                disabled={!isResearchDirector}
                style={{
                  minWidth: 160,
                  background: !isResearchDirector ? "var(--bg-card, #f8fafc)" : undefined,
                  cursor: !isResearchDirector ? "not-allowed" : "pointer"
                }}
              >
                {isResearchDirector ? (
                  <>
                    <option value="All">All Departments ({availableDepts.length})</option>
                    {availableDepts.map((d) => (
                      <option key={d} value={d}>
                        {d} &ndash; {DEPARTMENT_NAMES[d] || d}
                      </option>
                    ))}
                  </>
                ) : (
                  <option value={user?.department}>{user?.department} &ndash; {DEPARTMENT_NAMES[user?.department] || user?.department}</option>
                )}
              </select>
            </div>

            {/* Sign Filter */}
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <label style={{ fontSize: "0.82rem", fontWeight: 600, color: "var(--text-dark)", whiteSpace: "nowrap" }}>
                Sign:
              </label>
              <select
                className="filter-select"
                value={signFilter}
                onChange={(e) => setSignFilter(e.target.value)}
                style={{ minWidth: 120 }}
              >
                <option value="All">All Signs</option>
                <option value="P">P (Present)</option>
                <option value="A">A (Absent)</option>
              </select>
            </div>

            {/* Status Filter */}
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <label style={{ fontSize: "0.82rem", fontWeight: 600, color: "var(--text-dark)", whiteSpace: "nowrap" }}>
                Status:
              </label>
              <select
                className="filter-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                style={{ minWidth: 140 }}
              >
                <option value="All">All Statuses</option>
                <option value="Verified">Fully Verified</option>
                <option value="In Progress">In Progress</option>
                <option value="Pending">Pending Review</option>
                <option value="Absent">Absent</option>
              </select>
            </div>

            {/* Clear Filters */}
            {(searchVal || deptFilter !== "All" || signFilter !== "All" || statusFilter !== "All") && (
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  const resetDept = (!isResearchDirector && user?.department) ? user.department : "All";
                  setSearchVal("");
                  setDeptFilter(resetDept);
                  setSignFilter("All");
                  setStatusFilter("All");
                }}
                style={{ fontSize: "0.82rem", padding: "7px 14px" }}
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>

        {/* Content Section: Department-Wise Order */}
        {loading ? (
          <div className="card" style={{ padding: "40px 20px", textAlign: "center" }}>
            <div className="spinner" style={{ margin: "0 auto 14px", width: 32, height: 32 }} />
            <div style={{ fontSize: "0.95rem", fontWeight: 600, color: "var(--text-dark)" }}>
              Loading eligible candidates for certificate verification...
            </div>
          </div>
        ) : error ? (
          <div className="card" style={{ padding: "30px 24px", background: "#FEF2F2", border: "1px solid #FECACA" }}>
            <strong style={{ color: "#DC2626" }}>Error:</strong> {error}
            <div style={{ marginTop: 12 }}>
              <button type="button" className="btn btn-primary" onClick={loadCandidates}>
                Retry Loading
              </button>
            </div>
          </div>
        ) : visibleDepts.length === 0 ? (
          <div className="card" style={{ padding: "40px 20px", textAlign: "center" }}>
            <div style={{ fontSize: "1.05rem", fontWeight: 600, color: "var(--text-dark)", marginBottom: 6 }}>
              No candidates found
            </div>
            <p style={{ color: "var(--text-muted)", fontSize: "0.85rem", margin: 0 }}>
              {searchVal || deptFilter !== "All" || signFilter !== "All" || statusFilter !== "All"
                ? "No candidates match your active filters. Try resetting the filters."
                : "No eligible candidates are currently available for verification."}
            </p>
          </div>
        ) : (
          visibleDepts.map((deptKey) => {
            const rawDeptCandidates = filteredCandidates.filter((c) => (c.department || c.category) === deptKey);
            if (rawDeptCandidates.length === 0) return null;

            // Ensure each applicant appears strictly once per department
            const seenApplicants = new Set();
            const deptCandidates = [];
            for (const cand of rawDeptCandidates) {
              const aId = cand.applicantId || cand.applicant_id || cand.candidateId || cand._id;
              if (!seenApplicants.has(aId)) {
                seenApplicants.add(aId);
                deptCandidates.push(cand);
              }
            }

            const deptPresentCount = deptCandidates.filter((c) => (c.sign || "P").toUpperCase() === "P").length;
            const deptAbsentCount = deptCandidates.filter((c) => (c.sign || "P").toUpperCase() === "A").length;
            const deptVerified = deptCandidates.filter(
              (c) => (c.sign || "P").toUpperCase() === "P" && getCandidateVerificationMeta(c).status === "Verified"
            ).length;

            return (
              <div key={deptKey} className="card" style={{ marginBottom: 24, overflow: "hidden" }}>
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
                      {deptKey} &ndash; {DEPARTMENT_NAMES[deptKey] || `${deptKey} Department`}
                    </h3>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <span
                      style={{
                        background: deptVerified === deptPresentCount && deptPresentCount > 0 ? "#DCFCE7" : "#EFF6FF",
                        color: deptVerified === deptPresentCount && deptPresentCount > 0 ? "#15803D" : "#1D4ED8",
                        border: `1px solid ${deptVerified === deptPresentCount && deptPresentCount > 0 ? "#86EFAC" : "#BFDBFE"}`,
                        padding: "3px 12px",
                        borderRadius: 16,
                        fontSize: "0.78rem",
                        fontWeight: 700,
                      }}
                    >
                      {deptVerified} / {deptPresentCount} Verified
                    </span>
                    {deptAbsentCount > 0 && (
                      <span
                        style={{
                          background: "#FEE2E2",
                          color: "#DC2626",
                          border: "1px solid #FECACA",
                          borderRadius: 16,
                          padding: "3px 10px",
                          fontSize: "0.75rem",
                          fontWeight: 700,
                        }}
                      >
                        {deptAbsentCount} Absent
                      </span>
                    )}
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

                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        if (deptCandidates.length > 0) {
                          const target = deptCandidates.find((c) => (c.sign || "P").toUpperCase() !== "A") || deptCandidates[0];
                          handleOpenVerification(target);
                        }
                      }}
                      style={{
                        padding: "4px 12px",
                        fontSize: "0.78rem",
                        fontWeight: 700,
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        borderRadius: 6,
                      }}
                      title="Sequentially verify each candidate in this department"
                    >
                      ⚡ Step-by-Step Verification
                    </button>
                  </div>
                </div>

                {/* Candidates Table - STRICTLY 7 COLUMNS: Applicant ID, Dept ID, Name, Sign, Verification Status, Action, Remarks */}
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th style={{ width: 140, padding: "11px 14px", fontSize: "0.82rem", fontWeight: 700, color: "var(--text-dark)", whiteSpace: "nowrap" }}>
                          Applicant ID
                        </th>
                        <th style={{ width: 120, padding: "11px 14px", fontSize: "0.82rem", fontWeight: 700, color: "var(--text-dark)", whiteSpace: "nowrap" }}>
                          Dept ID
                        </th>
                        <th style={{ minWidth: 160, padding: "11px 14px", fontSize: "0.82rem", fontWeight: 700, color: "var(--text-dark)" }}>
                          Name
                        </th>
                        <th style={{ width: 110, textAlign: "center", padding: "11px 14px", fontSize: "0.82rem", fontWeight: 700, color: "var(--text-dark)", whiteSpace: "nowrap" }}>
                          Sign
                        </th>
                        <th style={{ width: 180, padding: "11px 14px", fontSize: "0.82rem", fontWeight: 700, color: "var(--text-dark)", whiteSpace: "nowrap" }}>
                          Verification Status
                        </th>
                        <th style={{ width: 120, textAlign: "center", padding: "11px 14px", fontSize: "0.82rem", fontWeight: 700, color: "var(--text-dark)", whiteSpace: "nowrap" }}>
                          Action
                        </th>
                        <th style={{ minWidth: 200, padding: "11px 14px", fontSize: "0.82rem", fontWeight: 700, color: "var(--text-dark)" }}>
                          Remarks
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {deptCandidates.map((c, i) => {
                        const meta = getCandidateVerificationMeta(c);
                        const candId = c.applicantId || c.applicant_id || c.candidateId || c._id;
                        const signVal = (c.sign || "P").toUpperCase();
                        const isAbsent = signVal === "A";
                        const isEditingRemarks = editingRemarksId === (c._id || candId);

                        return (
                          <tr key={c._id || candId || i}>
                            {/* 1. Applicant ID */}
                            <td style={{ whiteSpace: "nowrap", padding: "10px 14px" }}>
                              <span className="candidate-id-badge">{candId || "—"}</span>
                            </td>

                            {/* 2. Dept ID */}
                            <td style={{ whiteSpace: "nowrap", padding: "10px 14px" }}>
                              <span
                                style={{
                                  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                                  fontWeight: 700,
                                  fontSize: "0.80rem",
                                  color: "#0A2F7A",
                                  background: "#EFF6FF",
                                  border: "1px solid #BFDBFE",
                                  padding: "3px 8px",
                                  borderRadius: "4px",
                                  letterSpacing: "0.3px",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                {c.dept_id || "—"}
                              </span>
                            </td>

                            {/* 3. Name */}
                            <td style={{ padding: "10px 14px", minWidth: 160, color: "var(--text-dark, #1E293B)", fontWeight: 500, fontSize: "0.88rem" }}>
                              {c.name || "—"}
                            </td>

                            {/* 4. Sign (P or A) */}
                            <td style={{ textAlign: "center", padding: "8px 12px", whiteSpace: "nowrap" }}>
                              <div
                                style={{
                                  display: "inline-flex",
                                  borderRadius: "6px",
                                  border: "1.5px solid #CBD5E1",
                                  overflow: "hidden",
                                  boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                                  background: "#F8FAFC",
                                  opacity: signVal === "A" ? 0.9 : 1,
                                }}
                              >
                                <button
                                  type="button"
                                  disabled={signVal === "A"}
                                  onClick={() => handleSignChange(c, "P")}
                                  title={signVal === "A" ? "Attendance status is permanently locked as Absent (A)" : "Mark as Present"}
                                  style={{
                                    border: "none",
                                    background: signVal === "P" ? "#16A34A" : "transparent",
                                    color: signVal === "P" ? "#FFFFFF" : (signVal === "A" ? "#94A3B8" : "#64748B"),
                                    padding: "4px 10px",
                                    fontWeight: 800,
                                    fontSize: "0.82rem",
                                    cursor: signVal === "A" ? "not-allowed" : "pointer",
                                    transition: "all 0.15s ease",
                                  }}
                                >
                                  P
                                </button>
                                <button
                                  type="button"
                                  disabled={signVal === "A"}
                                  onClick={() => handleSignChange(c, "A")}
                                  title={signVal === "A" ? "Attendance status is permanently locked as Absent (A)" : "Mark as Absent"}
                                  style={{
                                    border: "none",
                                    borderLeft: "1px solid #CBD5E1",
                                    background: signVal === "A" ? "#DC2626" : "transparent",
                                    color: signVal === "A" ? "#FFFFFF" : "#64748B",
                                    padding: "4px 10px",
                                    fontWeight: 800,
                                    fontSize: "0.82rem",
                                    cursor: signVal === "A" ? "not-allowed" : "pointer",
                                    transition: "all 0.15s ease",
                                  }}
                                >
                                  A
                                </button>
                              </div>
                            </td>

                            {/* 5. Verification Status */}
                            <td style={{ padding: "10px 14px", whiteSpace: "nowrap" }}>
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 6,
                                  padding: "3px 10px",
                                  borderRadius: 14,
                                  fontSize: "0.76rem",
                                  fontWeight: 700,
                                  background: meta.bg,
                                  color: meta.color,
                                  border: `1px solid ${meta.border}`,
                                }}
                              >
                                {meta.label}
                              </span>
                            </td>

                            {/* 6. Action */}
                            <td style={{ textAlign: "center", padding: "8px 12px", whiteSpace: "nowrap" }}>
                              <button
                                type="button"
                                className="btn btn-outline"
                                onClick={() => handleOpenVerification(c)}
                                style={{
                                  fontSize: "0.78rem",
                                  padding: "5px 12px",
                                  fontWeight: 600,
                                  whiteSpace: "nowrap",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4,
                                  cursor: "pointer",
                                  color: isAbsent ? "#DC2626" : "var(--blue-primary)",
                                  borderColor: isAbsent ? "#FECACA" : undefined,
                                  background: isAbsent ? "#FEF2F2" : undefined,
                                }}
                                title={isAbsent ? "Review candidate marked as Absent" : "Verify candidate certificates"}
                              >
                                {isAbsent ? "Review (Absent)" : "Verify ➔"}
                              </button>
                            </td>

                            {/* 7. Remarks */}
                            <td style={{ padding: "8px 14px", minWidth: 200 }}>
                              {isEditingRemarks ? (
                                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                  <input
                                    type="text"
                                    autoFocus
                                    value={editingRemarksVal}
                                    onChange={(e) => setEditingRemarksVal(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") handleSaveRemarks(c);
                                      if (e.key === "Escape") setEditingRemarksId(null);
                                    }}
                                    placeholder="Enter remarks..."
                                    style={{
                                      padding: "4px 8px",
                                      fontSize: "0.82rem",
                                      borderRadius: 4,
                                      border: "1px solid var(--blue-primary)",
                                      width: "100%",
                                    }}
                                  />
                                  <button
                                    type="button"
                                    className="btn btn-primary"
                                    onClick={() => handleSaveRemarks(c)}
                                    style={{ padding: "4px 8px", fontSize: "0.75rem" }}
                                    title="Save Remarks"
                                  >
                                    ✓
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-outline"
                                    onClick={() => setEditingRemarksId(null)}
                                    style={{ padding: "4px 8px", fontSize: "0.75rem" }}
                                    title="Cancel"
                                  >
                                    ✕
                                  </button>
                                </div>
                              ) : (
                                <div
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    gap: 6,
                                  }}
                                >
                                  <span
                                    style={{
                                      fontSize: "0.82rem",
                                      color: c.remarks && c.remarks !== "-" ? "var(--text-dark)" : "var(--text-muted)",
                                      fontStyle: c.remarks && c.remarks !== "-" ? "normal" : "italic",
                                      lineHeight: 1.4,
                                    }}
                                  >
                                    {c.remarks || c.certificateVerification?.notes || "—"}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleStartEditRemarks(c)}
                                    title="Edit Remarks"
                                    style={{
                                      border: "none",
                                      background: "none",
                                      cursor: "pointer",
                                      fontSize: "0.82rem",
                                      color: "var(--text-muted)",
                                      padding: "2px 4px",
                                      opacity: 0.7,
                                    }}
                                    onMouseEnter={(e) => (e.currentTarget.style.opacity = 1)}
                                    onMouseLeave={(e) => (e.currentTarget.style.opacity = 0.7)}
                                  >
                                    ✏️
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })
        )}

        {/* Page Navigation Footer */}
        <div className="page-nav-footer" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => navigate("/eligibility")}
            style={{ padding: "10px 20px" }}
          >
            ← Back to Eligibility Results
          </button>

          <button
            type="button"
            className="btn btn-primary btn-next"
            onClick={() => navigate("/interviews")}
            style={{ padding: "10px 24px" }}
            title="Proceed to Interview Conduction"
          >
            Proceed to Interview Conduction
            <span className="btn-next-arrow" style={{ marginLeft: 8 }}>
              →
            </span>
          </button>
        </div>
      </div>

      {/* ── DETAILED CANDIDATE CERTIFICATE VERIFICATION MODAL ────────────────── */}
      {activeCandidate && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(15, 23, 42, 0.65)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            padding: "20px",
          }}
          onClick={handleCloseModal}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "14px",
              width: "100%",
              maxWidth: "1050px",
              maxHeight: "92vh",
              display: "flex",
              flexDirection: "column",
              boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.35)",
              border: "1px solid #CBD5E1",
              overflow: "hidden",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: "18px 24px",
                background: "linear-gradient(135deg, #0A2F7A 0%, #1742B8 100%)",
                color: "#ffffff",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: 14,
              }}
            >
              <div>
                <div style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.6px", opacity: 0.85, fontWeight: 700, marginBottom: 4 }}>
                  Candidate Certificate Scrutiny
                </div>
                <h2 style={{ margin: 0, fontSize: "1.35rem", fontWeight: 800, color: "#ffffff" }}>
                  {activeCandidate.name}
                </h2>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 6, flexWrap: "wrap", fontSize: "0.82rem", opacity: 0.95 }}>
                  <span>
                    <b>Applicant ID:</b> {activeCandidate.applicantId || activeCandidate.candidateId}
                  </span>
                  &bull;
                  <span>
                    <b>Dept ID:</b> {activeCandidate.dept_id || "—"}
                  </span>
                  &bull;
                  <span>
                    <b>Department:</b> {activeCandidate.department || "—"}
                  </span>
                  &bull;
                  <span>
                    <b>Sign:</b>{" "}
                    {(activeCandidate.sign || "P").toUpperCase() === "A" ? (
                      <span style={{ color: "#FCA5A5", fontWeight: 700 }}>Absent (A)</span>
                    ) : (
                      <span style={{ color: "#86EFAC", fontWeight: 700 }}>Present (P)</span>
                    )}
                  </span>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                {currentCandidateIndex >= 0 && currentDeptCandidates.length > 0 && (
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span
                      style={{
                        background: "rgba(255, 255, 255, 0.2)",
                        padding: "4px 10px",
                        borderRadius: "6px",
                        fontSize: "0.78rem",
                        fontWeight: 700,
                        whiteSpace: "nowrap",
                      }}
                    >
                      Candidate {currentCandidateIndex + 1} of {currentDeptCandidates.length}
                    </span>
                    <button
                      type="button"
                      onClick={handlePrevCandidate}
                      disabled={currentCandidateIndex <= 0 || savingStatus}
                      style={{
                        background: "rgba(255, 255, 255, 0.15)",
                        border: "none",
                        borderRadius: "6px",
                        color: "#ffffff",
                        fontSize: "0.80rem",
                        fontWeight: 700,
                        padding: "5px 10px",
                        cursor: currentCandidateIndex <= 0 || savingStatus ? "not-allowed" : "pointer",
                        opacity: currentCandidateIndex <= 0 ? 0.4 : 1,
                      }}
                      title="Previous Candidate"
                    >
                      ← Prev
                    </button>
                    <button
                      type="button"
                      onClick={handleNextCandidate}
                      disabled={currentCandidateIndex >= currentDeptCandidates.length - 1 || savingStatus}
                      style={{
                        background: "rgba(255, 255, 255, 0.15)",
                        border: "none",
                        borderRadius: "6px",
                        color: "#ffffff",
                        fontSize: "0.80rem",
                        fontWeight: 700,
                        padding: "5px 10px",
                        cursor: currentCandidateIndex >= currentDeptCandidates.length - 1 || savingStatus ? "not-allowed" : "pointer",
                        opacity: currentCandidateIndex >= currentDeptCandidates.length - 1 ? 0.4 : 1,
                      }}
                      title="Next Candidate"
                    >
                      Next ➔
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleCloseModal}
                  disabled={savingStatus}
                  style={{
                    background: "rgba(255, 255, 255, 0.15)",
                    border: "none",
                    borderRadius: "8px",
                    color: "#ffffff",
                    fontSize: "1.2rem",
                    width: 34,
                    height: 34,
                    cursor: savingStatus ? "not-allowed" : "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    marginLeft: 4,
                  }}
                  title="Close"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Modal Subheader & Bulk Action Controls */}
            <div
              style={{
                padding: "12px 24px",
                background: "#F8FAFC",
                borderBottom: "1px solid #E2E8F0",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 10,
              }}
            >
              {/* Progress Summary Pills */}
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: "0.80rem" }}>
                <span style={{ fontWeight: 700, color: "var(--text-dark)", marginRight: 4 }}>
                  Progress:
                </span>
                <span style={{ background: "#DEF7EC", color: "#03543F", border: "1px solid #BCF0DA", padding: "2px 8px", borderRadius: 12, fontWeight: 700 }}>
                  ✓ {modalVerifiedCount} Verified
                </span>
                <span style={{ background: "#FEF08A", color: "#854D0E", border: "1px solid #FDE047", padding: "2px 8px", borderRadius: 12, fontWeight: 600 }}>
                  ⏳ {modalPendingCount} Pending
                </span>
                {modalNaCount > 0 && (
                  <span style={{ background: "#F1F5F9", color: "#475569", border: "1px solid #CBD5E1", padding: "2px 8px", borderRadius: 12, fontWeight: 500 }}>
                    — {modalNaCount} N/A
                  </span>
                )}
                {modalRejectedCount > 0 && (
                  <span style={{ background: "#FDE8E8", color: "#9B1C1C", border: "1px solid #F8B4B4", padding: "2px 8px", borderRadius: 12, fontWeight: 700 }}>
                    ✕ {modalRejectedCount} Rejected
                  </span>
                )}
              </div>

              {/* Bulk Actions */}
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => handleBulkStatusChange("Verified")}
                  disabled={isVerificationLocked || savingStatus}
                  title={isVerificationLocked ? "Certificate verification statuses are permanently locked and cannot be changed" : undefined}
                  style={{
                    fontSize: "0.78rem",
                    padding: "5px 10px",
                    cursor: isVerificationLocked ? "not-allowed" : "pointer",
                    opacity: isVerificationLocked ? 0.6 : 1,
                  }}
                >
                  ✓ Mark All Verified
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={handleSetRemainingNA}
                  disabled={isVerificationLocked || savingStatus}
                  title={isVerificationLocked ? "Certificate verification statuses are permanently locked and cannot be changed" : undefined}
                  style={{
                    fontSize: "0.78rem",
                    padding: "5px 10px",
                    cursor: isVerificationLocked ? "not-allowed" : "pointer",
                    opacity: isVerificationLocked ? 0.6 : 1,
                  }}
                >
                  Set Pending to N/A
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => handleBulkStatusChange("Pending")}
                  disabled={isVerificationLocked || savingStatus}
                  title={isVerificationLocked ? "Certificate verification statuses are permanently locked and cannot be changed" : undefined}
                  style={{
                    fontSize: "0.78rem",
                    padding: "5px 10px",
                    cursor: isVerificationLocked ? "not-allowed" : "pointer",
                    opacity: isVerificationLocked ? 0.6 : 1,
                  }}
                >
                  ⟲ Reset All
                </button>
              </div>
            </div>

            {/* Modal Body: Scrollable 17-item Table */}
            <div style={{ overflowY: "auto", flex: 1, padding: "16px 24px" }}>
              <div style={{ border: "1px solid #CBD5E1", borderRadius: 8, overflow: "hidden", marginBottom: 16 }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: "#F1F5F9", borderBottom: "2px solid #CBD5E1" }}>
                      <th
                        style={{
                          width: 55,
                          textAlign: "center",
                          padding: "10px 8px",
                          fontSize: "0.82rem",
                          fontWeight: 700,
                          color: "var(--text-dark)",
                          borderRight: "1px solid #E2E8F0",
                        }}
                      >
                        S.No.
                      </th>
                      <th
                        style={{
                          padding: "10px 14px",
                          fontSize: "0.82rem",
                          fontWeight: 700,
                          color: "var(--text-dark)",
                          borderRight: "1px solid #E2E8F0",
                        }}
                      >
                        Certificate / Document Requirement (Verbatim)
                      </th>
                      <th
                        style={{
                          width: 260,
                          textAlign: "center",
                          padding: "10px 14px",
                          fontSize: "0.82rem",
                          fontWeight: 700,
                          color: "var(--text-dark)",
                        }}
                      >
                        Verification Status
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {VERIFICATION_ENTRIES.map((entry) => {
                      const curStatus = modalStatuses[entry.id] || "Pending";
                      const badgeStyle = getItemStatusStyle(curStatus);

                      return (
                        <tr
                          key={entry.id}
                          style={{
                            borderBottom: "1px solid #E2E8F0",
                            background: entry.id % 2 === 0 ? "#FAFAFA" : "#FFFFFF",
                          }}
                        >
                          {/* S.No. */}
                          <td
                            style={{
                              textAlign: "center",
                              verticalAlign: "top",
                              padding: "10px 8px",
                              fontWeight: 700,
                              color: "var(--text-dark)",
                              fontSize: "0.88rem",
                              borderRight: "1px solid #E2E8F0",
                            }}
                          >
                            {entry.num}
                          </td>

                          {/* Requirement Content verbatim */}
                          <td
                            style={{
                              verticalAlign: "top",
                              padding: "10px 14px",
                              fontSize: "0.86rem",
                              color: "#1E293B",
                              lineHeight: 1.5,
                              borderRight: "1px solid #E2E8F0",
                            }}
                          >
                            {entry.isItalicBold ? (
                              <div
                                style={{
                                  fontWeight: 700,
                                  fontStyle: "italic",
                                  marginBottom: entry.subtext || entry.remarks ? 4 : 0,
                                }}
                              >
                                {entry.text}
                              </div>
                            ) : (
                              <div
                                style={{
                                  fontWeight: 500,
                                  marginBottom: entry.subtext || entry.remarks ? 4 : 0,
                                }}
                              >
                                {entry.text}
                              </div>
                            )}

                            {/* Optional Subtext verbatim */}
                            {entry.subtext && (
                              <div
                                style={{
                                  fontStyle: entry.subtextItalic ? "italic" : "normal",
                                  color: "#334155",
                                  fontSize: "0.82rem",
                                  marginTop: 2,
                                }}
                              >
                                {entry.subtext}
                              </div>
                            )}

                            {/* Optional Remarks List for Entry 17 verbatim */}
                            {entry.remarks && (
                              <div style={{ marginTop: 6, paddingLeft: 4 }}>
                                {entry.remarks.map((r, idx) => (
                                  <div
                                    key={idx}
                                    style={{
                                      fontStyle: "italic",
                                      fontSize: "0.82rem",
                                      color: "#334155",
                                      marginBottom: 4,
                                      lineHeight: 1.45,
                                    }}
                                  >
                                    {r}
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>

                          {/* Interactive Status Selector Column */}
                          <td
                            style={{
                              verticalAlign: "middle",
                              padding: "8px 12px",
                              textAlign: "center",
                            }}
                          >
                            {entry.id !== 11 && (
                              <select
                                value={curStatus}
                                onChange={(e) => handleItemStatusChange(entry.id, e.target.value)}
                                disabled={isVerificationLocked || savingStatus}
                                title={isVerificationLocked ? "Certificate verification statuses are permanently locked and cannot be changed" : undefined}
                                style={{
                                  width: "100%",
                                  maxWidth: 220,
                                  padding: "6px 10px",
                                  borderRadius: "6px",
                                  border: "1.5px solid #CBD5E1",
                                  fontSize: "0.82rem",
                                  fontWeight: 700,
                                  cursor: isVerificationLocked ? "not-allowed" : "pointer",
                                  opacity: isVerificationLocked ? 0.9 : 1,
                                  ...badgeStyle,
                                }}
                              >
                                <option value="Verified">✓ Verified</option>
                                <option value="Pending">⏳ Pending</option>
                                <option value="Not Applicable">— Not Applicable</option>
                                <option value="Rejected">✕ Rejected</option>
                              </select>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Verifier Remarks / Observations */}
              <div style={{ marginBottom: 16 }}>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 700, color: "var(--text-dark)", marginBottom: 6 }}>
                  Verifier Remarks / Observations:
                </label>
                <textarea
                  rows={2}
                  value={modalNotes}
                  onChange={(e) => setModalNotes(e.target.value)}
                  disabled={isVerificationLocked || savingStatus}
                  title={isVerificationLocked ? "Certificate verification statuses are permanently locked and cannot be changed" : undefined}
                  placeholder="e.g. All original mark sheets and certificates verified in person. Transfer certificate pending submission by candidate..."
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: "6px",
                    border: "1px solid #CBD5E1",
                    fontSize: "0.84rem",
                    fontFamily: "inherit",
                    resize: "vertical",
                    cursor: isVerificationLocked ? "not-allowed" : undefined,
                  }}
                />
              </div>

              {/* Mandatory Notice Reproduced verbatim */}
              <div
                style={{
                  background: "#FFFBEB",
                  border: "1px solid #FCD34D",
                  borderRadius: "8px",
                  padding: "12px 16px",
                  fontSize: "0.82rem",
                  color: "#92400E",
                  lineHeight: 1.5,
                  textAlign: "justify",
                }}
              >
                <strong>Notice:</strong> Please, note that any request for change in the date and time of interview will not be entertained. If you do not report for the interview as per the schedule indicated above or if you do not submit all necessary documents, your candidature for admission will stand cancelled.
              </div>
            </div>

            {/* Modal Footer */}
            <div
              style={{
                padding: "14px 24px",
                background: "#F8FAFC",
                borderTop: "1px solid #E2E8F0",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 12,
              }}
            >
              <button
                type="button"
                className="btn btn-outline"
                onClick={handleCloseModal}
                disabled={savingStatus}
                style={{ padding: "9px 20px" }}
              >
                Cancel / Close
              </button>

              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                {/* Mark Absent & Auto-Proceed to Next Candidate */}
                <button
                  type="button"
                  onClick={handleMarkAbsentAndNext}
                  disabled={savingStatus}
                  style={{
                    padding: "9px 18px",
                    fontWeight: 700,
                    fontSize: "0.86rem",
                    background: "#FEF2F2",
                    color: "#DC2626",
                    border: "1.5px solid #FCA5A5",
                    borderRadius: "6px",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    cursor: savingStatus ? "not-allowed" : "pointer",
                    transition: "all 0.15s ease",
                  }}
                  title="Mark candidate as Absent and automatically proceed to the next candidate"
                >
                  ✕ Mark Absent & {currentCandidateIndex < currentDeptCandidates.length - 1 ? "Next ➔" : "Finish"}
                </button>

                {/* Standard Save */}
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={handleSaveVerification}
                  disabled={savingStatus}
                  style={{
                    padding: "9px 18px",
                    fontWeight: 600,
                    fontSize: "0.86rem",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                  title="Save current checkbox selections for this candidate"
                >
                  💾 Save Changes
                </button>

                {/* Complete Verification & Auto-Proceed to Next Candidate */}
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleCompleteVerificationAndNext}
                  disabled={savingStatus}
                  style={{
                    padding: "9px 22px",
                    fontWeight: 700,
                    fontSize: "0.88rem",
                    background: "linear-gradient(135deg, #16A34A 0%, #15803D 100%)",
                    borderColor: "#15803D",
                    boxShadow: "0 2px 8px rgba(22, 163, 74, 0.35)",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    cursor: savingStatus ? "not-allowed" : "pointer",
                  }}
                  title="Verify all available certificates and automatically proceed to the next candidate"
                >
                  {savingStatus ? (
                    <>
                      <span className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} />
                      Processing...
                    </>
                  ) : (
                    <>
                      ✓ Complete Verification & {currentCandidateIndex < currentDeptCandidates.length - 1 ? "Next Candidate ➔" : "Finish"}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
