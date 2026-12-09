import RDDashboard from "./RDDashboard.jsx";
import React, { useEffect, useState, useMemo } from "react";

import { useNavigate } from "react-router-dom";

import { interviewsAPI, candidatesAPI } from "../services/api";

import Header from "../components/Header";

import { useAuth } from "../context/AuthContext";

import { DepartmentBadge, CasteBadge } from "../components/StatusBadge";
import { isCertificateFullyVerified } from "../utils/verification";



const API_BASE = "";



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

  CE: "Civil Engineering",

  CIV: "Civil Engineering",

  Mechanical: "Mechanical Engineering",

  Mechatronics: "Mechatronics Engineering",

  PHY: "Physics",

  ENG: "English",

  EI: "Electronics and Instrumentation",

};



const CRITERIA_DEFINITIONS = [
  {
    key: "crit1",
    num: 1,
    title: "Competence of candidate to conduct research in the chosen area",
    subtext: "Foundational domain readiness, conceptual depth, and methodology aptitude.",
    max: 25,
  },
  {
    key: "crit2",
    num: 2,
    title: "Depth of understanding of concepts associated with research area",
    subtext: "Theoretical grounding, core subject mastery, and literature awareness.",
    max: 25,
  },
  {
    key: "crit3",
    num: 3,
    title: "Inquisitiveness and open-mindedness to explore new research questions",
    subtext: "Intellectual curiosity, critical inquiry, innovation, and openness to novel ideas.",
    max: 25,
  },
  {
    key: "crit4",
    num: 4,
    title: "Question and answer performance",
    subtext: "Clarity of oral defense, problem articulation, viva responsiveness, and precision.",
    max: 25,
  },
];

const EVAL_MEMBERS = [
  { key: "pm1", label: "QE Internal 1", fullTitle: "QE Internal Expert Member 1", icon: "🛡️" },
  { key: "pm2", label: "QE Internal 2", fullTitle: "QE Internal Expert Member 2", icon: "🛡️" },
  { key: "researchDirector", label: "QE External 1", fullTitle: "QE External Expert Member 1", icon: "🌐" },
  { key: "associateDean", label: "QE External 2", fullTitle: "QE External Expert Member 2", icon: "🌐" },
  { key: "hod", label: "HOD", fullTitle: "Head of Department (HOD)", icon: "🏛️" },
  { key: "director", label: "Research Director", fullTitle: "Research Director", icon: "🎓" },
];







function normalizeDeptName(dept) {
  if (!dept) return "";
  const d = String(dept).trim().toUpperCase();
  if (d === "CE" || d === "CIV" || d === "CIVIL") return "Civil";
  if (d === "ME" || d === "MEC" || d === "MECHANICAL") return "Mechanical";
  if (d === "CHE" || d === "CHEMICAL") return "Chemical";
  if (d === "MCT" || d === "MTR" || d === "MECHATRONICS") return "Mechatronics";
  if (d === "EI" || d === "EIE") return "EI";
  return String(dept).trim();
}

function isCandidateInDept(candidate, deptKey) {
  if (!candidate || !deptKey) return false;
  if (deptKey === "All") return true;
  const candDept = normalizeDeptName(candidate.department || candidate.dept_code || candidate.dept);
  const targetDept = normalizeDeptName(deptKey);
  return candDept === targetDept;
}

export default function InterviewConduction() {

  const navigate = useNavigate();

  const [data, setData] = useState({ summary: {}, departments: {}, allCandidates: [] });

  const [loading, setLoading] = useState(true);

  const [fetchError, setFetchError] = useState(null);

  const [savingId, setSavingId] = useState(null);

  const [batchSaving, setBatchSaving] = useState(false);

  const [toast, setToast] = useState(null);

  const [sendingEmailId, setSendingEmailId] = useState(null);

  const { user, isResearchDirector, isHOD, isExpertMember, sheetKey } = useAuth();

  const userDept = (!isResearchDirector && user?.department) ? user.department : "All";

  const initialEvalMember = (isExpertMember && sheetKey) ? sheetKey : "pm1";





  // Filters

  const [selectedDept, setSelectedDept] = useState(userDept);

  const [searchQuery, setSearchQuery] = useState("");

  const [statusFilter, setStatusFilter] = useState("All");



  // Section Navigation in exact order: "attendance" (1) | "internal_eval" (2) | "interview_marks" (3)

  const [activeSection, setActiveSection] = useState("attendance");

  const [attendanceCandidates, setAttendanceCandidates] = useState([]);

  const [loadingAttendance, setLoadingAttendance] = useState(false);

  const [attendanceDept, setAttendanceDept] = useState(userDept);

  const [attendanceSign, setAttendanceSign] = useState("All");

  const [attendanceSearch, setAttendanceSearch] = useState("");

  const [editingRemarksId, setEditingRemarksId] = useState(null);

  const [editingRemarksVal, setEditingRemarksVal] = useState("");



  // Section 2: Internal Evaluation state

  const [evalFormState, setEvalFormState] = useState({});

  const [activeEvalMember, setActiveEvalMember] = useState(initialEvalMember);

  const [evalDept, setEvalDept] = useState(userDept);



  useEffect(() => {

    if (!isResearchDirector && user?.department) {

      setSelectedDept(user.department);

      setAttendanceDept(user.department);

      setEvalDept(user.department);

    }

    if (isExpertMember && sheetKey) {

      setActiveEvalMember(sheetKey);

    }

  }, [isResearchDirector, isExpertMember, user?.department, sheetKey]);

  const [evalSearch, setEvalSearch] = useState("");

  const [savingEvalId, setSavingEvalId] = useState(null);

  const [batchSavingEvalDept, setBatchSavingEvalDept] = useState(null);

  const [evalViewMode, setEvalViewMode] = useState("individual"); // "individual" | "roster"



  // Section 3: Local candidate form state for Interview Marks

  const [candidateFormState, setCandidateFormState] = useState({});

  // Filter candidates for display (Interview Marks)

  // Only candidates whose certificates are fully verified and marked P (Present) in the Attendance List.

  // Candidates marked A (Absent) and unverified candidates are excluded from all further processes.

  const allCandidatesList = data.allCandidates || [];

  const filteredCandidates = allCandidatesList.filter((c) => {

    if (!isCertificateFullyVerified(c)) return false;

    const signVal = (c.sign || "P").toUpperCase();

    if (signVal === "A") return false;

    const form = candidateFormState[c._id] || {};

    const evalForm = evalFormState[c._id] || {};

    const marksVal = (form.interviewMarks !== undefined && form.interviewMarks !== "" && form.interviewMarks !== null)

      ? form.interviewMarks

      : (evalForm.score50 !== undefined && evalForm.score50 !== null && evalForm.score50 !== ""

          ? evalForm.score50

          : (c.interviewMarks !== null && c.interviewMarks !== undefined ? c.interviewMarks : ""));

    const status = (marksVal !== "" && marksVal !== null && marksVal !== undefined)

      ? "Completed"

      : (form.interviewStatus || c.interviewStatus || "Pending");

    if (statusFilter !== "All" && status !== statusFilter) return false;

    if (searchQuery.trim()) {

      const q = searchQuery.toLowerCase().trim();

      const appId = (c.applicantId || c.applicant_id || c.candidateId || c.applicationId || c.application_id || "").toLowerCase();

      const deptId = (c.dept_id || c.applicationId || "").toLowerCase();

      const name = (c.name || "").toLowerCase();

      const email = (c.email || "").toLowerCase();

      return appId.includes(q) || deptId.includes(q) || name.includes(q) || email.includes(q);

    }

    return true;

  });

  // 6-Panel Member Detailed Evaluation Modal State
  const [activePanelModalCandidate, setActivePanelModalCandidate] = useState(null);
  const [activePanelMemberTab, setActivePanelMemberTab] = useState("pm1");
  const [panelValidationWarning, setPanelValidationWarning] = useState(null);

  // Department candidates list for sequential 6-panel evaluation
  const currentDeptInterviewCandidates = useMemo(() => {
    if (!activePanelModalCandidate) return [];
    return filteredCandidates.filter((c) => isCandidateInDept(c, activePanelModalCandidate.department));
  }, [filteredCandidates, activePanelModalCandidate]);

  const currentInterviewCandidateIndex = useMemo(() => {
    if (!activePanelModalCandidate || currentDeptInterviewCandidates.length === 0) return -1;
    return currentDeptInterviewCandidates.findIndex((c) => c._id === activePanelModalCandidate._id);
  }, [activePanelModalCandidate, currentDeptInterviewCandidates]);

  const handleOpenPanelModal = (candidate) => {
    setActivePanelModalCandidate(candidate);
    setActivePanelMemberTab("pm1");
    setPanelValidationWarning(null);
  };

  const handleClosePanelModal = () => {
    if (savingEvalId) return;
    setActivePanelModalCandidate(null);
    setPanelValidationWarning(null);
  };

  const handleStartSequentialEvaluation = (deptKey) => {
    const deptCands = filteredCandidates.filter((c) => isCandidateInDept(c, deptKey));
    if (deptCands.length > 0) {
      handleOpenPanelModal(deptCands[0]);
    }
  };

  const handlePrevInterviewCandidate = () => {
    if (savingEvalId) return;
    if (currentInterviewCandidateIndex > 0) {
      setActivePanelModalCandidate(currentDeptInterviewCandidates[currentInterviewCandidateIndex - 1]);
      setActivePanelMemberTab("pm1");
      setPanelValidationWarning(null);
    }
  };

  const handleNextInterviewCandidate = () => {
    if (savingEvalId) return;
    if (currentInterviewCandidateIndex >= 0 && currentInterviewCandidateIndex < currentDeptInterviewCandidates.length - 1) {
      setActivePanelModalCandidate(currentDeptInterviewCandidates[currentInterviewCandidateIndex + 1]);
      setActivePanelMemberTab("pm1");
      setPanelValidationWarning(null);
    }
  };

  const handleSaveAndProceedNextCandidate = async () => {
    if (!activePanelModalCandidate || savingEvalId) return;
    const candId = activePanelModalCandidate._id;
    const evalData = evalFormState[candId] || {};
    const sheets = evalData.sheets || {};

    // Validate that ALL SIX panel members have completed evaluations
    const memberCheck = EVAL_MEMBERS.map((m) => {
      const s = sheets[m.key] || {};
      const tot = parseFloat(s.total);
      const hasCrit = [s.crit1, s.crit2, s.crit3, s.crit4].some(
        (v) => v !== "" && v !== null && v !== undefined && !isNaN(parseFloat(v))
      );
      const isDone = (!isNaN(tot) && tot > 0) || hasCrit;
      return { ...m, isDone, total: isDone ? tot : 0 };
    });

    const completedCount = memberCheck.filter((m) => m.isDone).length;
    const incompleteMembers = memberCheck.filter((m) => !m.isDone);

    if (completedCount < 6) {
      const missingNames = incompleteMembers.map((m) => m.label).join(", ");
      setPanelValidationWarning(
        `Cannot proceed to next candidate: All six panel member evaluations must be completed for ${activePanelModalCandidate.name}. Currently ${completedCount}/6 completed. Pending evaluations: ${missingNames}.`
      );
      showToast(`Incomplete evaluation: All 6 panel member evaluations are required before proceeding.`, "error");
      if (incompleteMembers.length > 0) {
        setActivePanelMemberTab(incompleteMembers[0].key);
      }
      return;
    }

    setPanelValidationWarning(null);

    try {
      setSavingEvalId(candId);

      const mTotals = memberCheck.map((m) => m.total);
      const combined = +mTotals.reduce((a, b) => a + b, 0).toFixed(2);
      const average = +(combined / 6.0).toFixed(2);
      const score50 = +(average * 0.5).toFixed(2);

      const payload = {
        sheets: sheets,
        pm1: memberCheck[0].total,
        pm2: memberCheck[1].total,
        researchDirector: memberCheck[2].total,
        associateDean: memberCheck[3].total,
        hod: memberCheck[4].total,
        director: memberCheck[5].total,
        total: combined,
        combined: combined,
        average: average,
        score50: score50,
        remarks: evalData.remarks || "Interview completed with consensus marks from all 6 panel members.",
        department: activePanelModalCandidate.department,
      };

      const res = await interviewsAPI.updateInternalEvaluation(candId, payload);

      if (res.data?.success) {
        setCandidateFormState((prev) => ({
          ...prev,
          [candId]: {
            ...(prev[candId] || {}),
            interviewMarks: score50,
            interviewStatus: "Completed",
          },
        }));

        showToast(`✓ All 6 panel evaluations saved for ${activePanelModalCandidate.name}! (Score: ${score50}/50)`, "success");

        const hasNext =
          currentInterviewCandidateIndex >= 0 &&
          currentInterviewCandidateIndex < currentDeptInterviewCandidates.length - 1;

        if (hasNext) {
          const nextCand = currentDeptInterviewCandidates[currentInterviewCandidateIndex + 1];
          setActivePanelModalCandidate(nextCand);
          setActivePanelMemberTab("pm1");
          showToast(
            `Advancing to next candidate: ${nextCand.name} (${currentInterviewCandidateIndex + 2} of ${currentDeptInterviewCandidates.length})`
          );
        } else {
          showToast(
            `🎉 All candidates in ${activePanelModalCandidate.department} department have been fully evaluated by all 6 panel members!`,
            "success"
          );
          setActivePanelModalCandidate(null);
        }

        await fetchCandidates();
      } else {
        showToast(res.data?.message || "Failed to save evaluation.", "error");
      }
    } catch (err) {
      console.error("Failed to save 6-panel evaluation:", err);
      showToast(err.response?.data?.detail || err.message || "Failed to save evaluation.", "error");
    } finally {
      setSavingEvalId(null);
    }
  };



  const showToast = (message, type = "success") => {

    setToast({ message, type });

    setTimeout(() => setToast(null), 4000);

  };



  const fetchCandidates = async () => {

    try {

      setLoading(true);

      setFetchError(null);

      const res = await interviewsAPI.get();

      if (res.data && res.data.success) {

        setFetchError(null);

        const resultData = res.data.data;



        // Display only candidates whose certificates are fully verified in the Certificate Verification menu.

        // Within Interview Conduction, only candidates marked P (Present) in the Attendance List should proceed to the

        // subsequent processes, including Internal Evaluation and Interview Marks. Candidates marked A (Absent) must be excluded.

        // Deduplicate candidates so each candidate appears only once per department.

        if (resultData && resultData.allCandidates) {

          const seen = new Set();

          resultData.allCandidates = resultData.allCandidates.filter((c) => {

            if (!isCertificateFullyVerified(c)) return false;

            const signVal = (c.sign || "").toUpperCase();

            if (c.department) c.department = normalizeDeptName(c.department);

            if (signVal === "A") return false;

            const key = `${c.applicantId || c.candidateId || c._id}_${c.department}`;

            if (seen.has(key)) return false;

            seen.add(key);

            return true;

          });

        }

        if (resultData && resultData.departments) {

          Object.keys(resultData.departments).forEach((deptKey) => {

            const deptObj = resultData.departments[deptKey];

            if (deptObj && deptObj.candidates) {

              const deptSeen = new Set();

              deptObj.candidates = deptObj.candidates.filter((c) => {

                if (!isCertificateFullyVerified(c)) return false;

                const signVal = (c.sign || "").toUpperCase();

            if (c.department) c.department = normalizeDeptName(c.department);

                if (signVal === "A") return false;

                const key = `${c.applicantId || c.candidateId || c._id}_${c.department}`;

                if (deptSeen.has(key)) return false;

                deptSeen.add(key);

                return true;

              });

              deptObj.totalEligible = deptObj.candidates.length;

            }

          });

        }



        setData(resultData);



        // Initialize local candidate form states & internal evaluation form states

        const initialForm = {};

        const initialEval = {};

        (resultData.allCandidates || []).forEach((c) => {

          const ev = c.internalEvaluation || {};

          const evSheets = ev.sheets || {};



          const parseSheet = (memberKey) => {

            const s = evSheets[memberKey] || {};

            const legacyVal = ev[memberKey];

            let tVal = s.total !== null && s.total !== undefined

              ? s.total

              : (legacyVal !== null && legacyVal !== undefined ? legacyVal : "");

            const c1 = s.crit1 !== null && s.crit1 !== undefined && s.crit1 !== "" ? Number(s.crit1) : null;

            const c2 = s.crit2 !== null && s.crit2 !== undefined && s.crit2 !== "" ? Number(s.crit2) : null;

            const c3 = s.crit3 !== null && s.crit3 !== undefined && s.crit3 !== "" ? Number(s.crit3) : null;

            const c4 = s.crit4 !== null && s.crit4 !== undefined && s.crit4 !== "" ? Number(s.crit4) : null;

            if ([c1, c2, c3, c4].some((v) => v !== null)) {

              tVal = +((c1 || 0) + (c2 || 0) + (c3 || 0) + (c4 || 0)).toFixed(2);

            }

            return {

              crit1: s.crit1 !== null && s.crit1 !== undefined ? s.crit1 : "",

              crit2: s.crit2 !== null && s.crit2 !== undefined ? s.crit2 : "",

              crit3: s.crit3 !== null && s.crit3 !== undefined ? s.crit3 : "",

              crit4: s.crit4 !== null && s.crit4 !== undefined ? s.crit4 : "",

              total: tVal !== "" && tVal !== null && tVal !== undefined ? tVal : "",

              remarks: s.remarks !== null && s.remarks !== undefined ? s.remarks : "",

            };

          };



          const pm1Sheet = parseSheet("pm1");
          const pm2Sheet = parseSheet("pm2");
          const rdSheet = parseSheet("researchDirector");
          const adSheet = parseSheet("associateDean");
          const hodSheet = parseSheet("hod");
          const dirSheet = parseSheet("director");

          const mTotals = [pm1Sheet.total, pm2Sheet.total, rdSheet.total, adSheet.total, hodSheet.total, dirSheet.total].map((v) => (typeof v === "number" ? v : null));
          const completedCount = mTotals.filter((v) => v !== null).length;
          const all6Submitted = completedCount === 6;

          // Only calculate combined, average, and score50 when all 6 members have submitted!
          // Do not allow missing or unsubmitted evaluations to be treated as zero or generate an incomplete final score.
          const computedCombined = all6Submitted ? +(mTotals.reduce((a, b) => a + (b || 0), 0)).toFixed(2) : "";
          const computedAverage = all6Submitted ? +(computedCombined / 6.0).toFixed(2) : "";
          const computedScore50 = all6Submitted ? +(computedAverage * 0.5).toFixed(2) : "";

          const score50Val = all6Submitted
            ? ((ev.score50 !== null && ev.score50 !== undefined) ? ev.score50 : computedScore50)
            : "";

          const totalVal = all6Submitted
            ? ((ev.total !== null && ev.total !== undefined) ? ev.total : computedCombined)
            : (completedCount > 0 ? +(mTotals.reduce((a, b) => a + (b || 0), 0)).toFixed(2) : "");

          const avgVal = all6Submitted
            ? ((ev.average !== null && ev.average !== undefined) ? ev.average : computedAverage)
            : "";

          initialEval[c._id] = {
            sheets: {
              pm1: pm1Sheet,
              pm2: pm2Sheet,
              researchDirector: rdSheet,
              associateDean: adSheet,
              hod: hodSheet,
              director: dirSheet,
            },
            pm1: pm1Sheet.total,
            pm2: pm2Sheet.total,
            researchDirector: rdSheet.total,
            associateDean: adSheet.total,
            hod: hodSheet.total,
            director: dirSheet.total,
            completedCount,
            all6Submitted,
            total: totalVal,
            average: avgVal,
            score50: score50Val,
            remarks: ev.remarks || c.remarks || "",
          };



          initialForm[c._id] = {
            interviewMarks: all6Submitted && score50Val !== "" ? score50Val : "",
            maxInterviewMarks: c.maxInterviewMarks || 50,
            interviewNotes: c.interviewNotes || "",
            interviewStatus: all6Submitted ? (c.interviewStatus || "Completed") : (completedCount > 0 ? `Pending (${completedCount}/6)` : "Pending"),
          };

        });

        setEvalFormState(initialEval);

        setCandidateFormState(initialForm);

      } else {

        const errMsg = res.data?.message || "Failed to retrieve candidates from DB";

        setFetchError(errMsg);

        showToast(errMsg, "error");

      }

    } catch (err) {

      const errMsg = err.response?.data?.detail || err.response?.data?.message || "Failed to retrieve candidates from DB";

      setFetchError(errMsg);

      showToast(errMsg, "error");

    } finally {

      setLoading(false);

    }

  };



  const fetchAttendanceCandidates = async () => {

    try {

      setLoadingAttendance(true);

      let list = [];

      try {

        const res = await interviewsAPI.getAttendance();

        if (res.data?.success && Array.isArray(res.data.data)) {

          list = res.data.data;

        }

      } catch (e) {

        const res = await candidatesAPI.getEligible();

        if (res.data?.success && Array.isArray(res.data.data)) {

          list = res.data.data;

        }

      }



      // Display only candidates whose certificates are fully verified in Certificate Verification.

      // Deduplicate so each candidate appears only once per department.

      const seen = new Set();

      const verifiedList = [];

      (list || []).forEach((c) => {

        if (!isCertificateFullyVerified(c)) return;

        if (c.department) c.department = normalizeDeptName(c.department);

        const key = `${c.applicantId || c.candidateId || c._id}_${c.department}`;

        if (!seen.has(key)) {

          seen.add(key);

          verifiedList.push(c);

        }

      });

      setAttendanceCandidates(verifiedList);

    } catch (err) {

      console.error("Failed to fetch attendance candidates:", err);

    } finally {

      setLoadingAttendance(false);

    }

  };



  useEffect(() => {

    fetchCandidates();

    fetchAttendanceCandidates();

  }, []);



  const handleAttendanceSignChange = async (candidate, newSign) => {

    const candId = candidate._id || candidate.candidateId || candidate.applicantId;

    if (!candId) return;



    const currentSign = (candidate.sign || "P").toUpperCase();

    if (currentSign === "A") {

      showToast("Attendance status is permanently locked as Absent (A) and cannot be changed.", "warning");

      return;

    }

    if (currentSign === newSign) return;



    // Optimistically update attendance list

    setAttendanceCandidates((prev) =>

      prev.map((c) => {

        const isMatch = c._id === candId || c.candidateId === candId || c.applicantId === candId;

        if (isMatch) {

          return { ...c, sign: newSign };

        }

        return c;

      })

    );



    try {

      await candidatesAPI.updateSign(candId, { sign: newSign });

      showToast(`Sign updated to ${newSign}.`, "success");

      // Refresh both interview candidates and attendance candidates so absent candidates are filtered out from interview assessment

      await fetchCandidates();

      await fetchAttendanceCandidates();

    } catch (err) {

      console.error("Failed to update attendance sign:", err);

      // Revert on error

      setAttendanceCandidates((prev) =>

        prev.map((c) => {

          const isMatch = c._id === candId || c.candidateId === candId || c.applicantId === candId;

          if (isMatch) {

            return { ...c, sign: currentSign };

          }

          return c;

        })

      );

      showToast(err.response?.data?.detail || "Failed to update attendance sign status.", "error");

    }

  };



  const handleStartEditRemarks = (candidate) => {

    const candId = candidate._id || candidate.candidateId || candidate.applicantId;

    setEditingRemarksId(candId);

    setEditingRemarksVal(candidate.remarks || "");

  };



  const handleAttendanceSaveRemarks = async (candidate) => {

    const candId = candidate._id || candidate.candidateId || candidate.applicantId;

    if (!candId) return;



    try {

      setAttendanceCandidates((prev) =>

        prev.map((c) => {

          const isMatch = c._id === candId || c.candidateId === candId || c.applicantId === candId;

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



  const handleInputChange = (id, field, value) => {

    setCandidateFormState((prev) => ({

      ...prev,

      [id]: {

        ...prev[id],

        [field]: value,

      },

    }));

  };



  const handleSaveCandidate = async (candidate) => {

    const form = candidateFormState[candidate._id] || {};

    const evalForm = evalFormState[candidate._id] || {};

    const marksVal = (form.interviewMarks !== undefined && form.interviewMarks !== "" && form.interviewMarks !== null)

      ? form.interviewMarks

      : (evalForm.score50 !== undefined && evalForm.score50 !== null && evalForm.score50 !== ""

          ? evalForm.score50

          : (candidate.interviewMarks !== null && candidate.interviewMarks !== undefined ? candidate.interviewMarks : ""));



    if (marksVal !== "" && marksVal !== null && marksVal !== undefined) {

      const numMarks = Number(marksVal);

      const maxMarks = Number(form.maxInterviewMarks || 50);

      if (isNaN(numMarks) || numMarks < 0 || numMarks > maxMarks) {

        showToast(`Interview marks must be between 0 and ${maxMarks}`, "error");

        return;

      }

    }



    try {

      setSavingId(candidate._id);

      const res = await interviewsAPI.updateMarks(candidate._id, {

        interviewMarks: (marksVal === "" || marksVal === null || marksVal === undefined) ? null : Number(marksVal),

        maxInterviewMarks: Number(form.maxInterviewMarks || 50),

        department: candidate.department,

        interviewNotes: form.interviewNotes || candidate.interviewNotes || "",

        interviewStatus: (marksVal !== "" && marksVal !== null && marksVal !== undefined) ? "Completed" : (form.interviewStatus || candidate.interviewStatus || "Pending"),

      });



      if (res.data?.success) {

        showToast(`Interview marks saved for ${candidate.name}`);

        await fetchCandidates();

      }

    } catch (err) {

      showToast(err.response?.data?.detail || err.response?.data?.message || "Failed to save candidate marks", "error");

    } finally {

      setSavingId(null);

    }

  };



  const handleBatchSaveDept = async (deptKey) => {

    const deptCandidates = (data.allCandidates || []).filter(

      (c) => isCandidateInDept(c, deptKey) && isCertificateFullyVerified(c) && (c.sign || "P").toUpperCase() !== "A"

    );

    if (!deptCandidates || deptCandidates.length === 0) return;



    const updates = deptCandidates.map((c) => {

      const form = candidateFormState[c._id] || {};

      const evalForm = evalFormState[c._id] || {};

      const marksVal = (form.interviewMarks !== undefined && form.interviewMarks !== "" && form.interviewMarks !== null)

        ? form.interviewMarks

        : (evalForm.score50 !== undefined && evalForm.score50 !== null && evalForm.score50 !== ""

            ? evalForm.score50

            : (c.interviewMarks !== null && c.interviewMarks !== undefined ? c.interviewMarks : null));



      return {

        _id: c._id,

        id: c._id,

        interviewMarks: (marksVal === "" || marksVal === null || marksVal === undefined) ? null : Number(marksVal),

        maxInterviewMarks: Number(form.maxInterviewMarks || 50),

        stateCategory: form.stateCategory || c.stateCategory,

        interviewNotes: form.interviewNotes || c.interviewNotes || "",

        interviewStatus: (marksVal !== "" && marksVal !== null && marksVal !== undefined) ? "Completed" : (form.interviewStatus || c.interviewStatus || "Pending"),

        department: c.department,

      };

    });



    try {

      setBatchSaving(true);

      const res = await interviewsAPI.batchUpdate(updates);

      if (res.data.success) {

        showToast(`Saved all interview marks for ${deptKey} department!`);

        await fetchCandidates();

      }

    } catch (err) {

      showToast(err.response?.data?.message || "Batch save failed", "error");

    } finally {

      setBatchSaving(false);

    }

  };



  // ── Internal Evaluation Handlers ──────────────────────────────────────────

  const handleMemberCritChange = (candidateId, memberKey, critKey, rawValue) => {

    setEvalFormState((prev) => {

      const currentCand = prev[candidateId] || {

        sheets: {

          pm1: { crit1: "", crit2: "", crit3: "", crit4: "", total: "", remarks: "" },

          pm2: { crit1: "", crit2: "", crit3: "", crit4: "", total: "", remarks: "" },

          researchDirector: { crit1: "", crit2: "", crit3: "", crit4: "", total: "", remarks: "" },

          associateDean: { crit1: "", crit2: "", crit3: "", crit4: "", total: "", remarks: "" },

          hod: { crit1: "", crit2: "", crit3: "", crit4: "", total: "", remarks: "" },

        },

        pm1: "",

        pm2: "",

        researchDirector: "",

        associateDean: "",

        total: "",

        average: "",

        score50: "",

        remarks: "",

      };



      const sheets = currentCand.sheets || {};

      const memberSheet = { ...(sheets[memberKey] || { crit1: "", crit2: "", crit3: "", crit4: "", total: "", remarks: "" }) };

      memberSheet[critKey] = rawValue;



      // Recalculate member total from 4 criteria (max 25 each, total max 100)

      const c1 = parseFloat(memberSheet.crit1);

      const c2 = parseFloat(memberSheet.crit2);

      const c3 = parseFloat(memberSheet.crit3);

      const c4 = parseFloat(memberSheet.crit4);



      const hasAnyCrit = [c1, c2, c3, c4].some((v) => !isNaN(v));

      if (hasAnyCrit) {

        const sum = (isNaN(c1) ? 0 : c1) + (isNaN(c2) ? 0 : c2) + (isNaN(c3) ? 0 : c3) + (isNaN(c4) ? 0 : c4);

        memberSheet.total = +sum.toFixed(2);

      } else {

        memberSheet.total = "";

      }



      const updatedSheets = {

        ...sheets,

        [memberKey]: memberSheet,

      };



      // Calculate combined score across all 6 members
      const mTotals = ["pm1", "pm2", "researchDirector", "associateDean", "hod", "director"].map((k) => {
        const v = parseFloat(updatedSheets[k]?.total);
        return isNaN(v) ? null : v;
      });

      const completedCount = mTotals.filter((v) => v !== null).length;
      const all6Submitted = completedCount === 6;

      let totalMarks = "";
      let avgMarks = "";
      let score50Marks = "";

      if (all6Submitted) {
        const sumCombined = mTotals.reduce((acc, curr) => acc + (curr !== null ? curr : 0), 0);
        totalMarks = +sumCombined.toFixed(2);
        avgMarks = +(sumCombined / 6.0).toFixed(2);
        score50Marks = +(avgMarks * 0.5).toFixed(2);

        // Auto-update Interview Marks candidateFormState so Section 3 automatically stays in sync!
        setCandidateFormState((prevForm) => ({
          ...prevForm,
          [candidateId]: {
            ...(prevForm[candidateId] || {}),
            interviewMarks: score50Marks,
            interviewStatus: "Completed",
          },
        }));
      } else {
        setCandidateFormState((prevForm) => ({
          ...prevForm,
          [candidateId]: {
            ...(prevForm[candidateId] || {}),
            interviewMarks: "",
            interviewStatus: `Pending (${completedCount}/6)`,
          },
        }));
      }

      return {
        ...prev,
        [candidateId]: {
          ...currentCand,
          sheets: updatedSheets,
          pm1: updatedSheets.pm1?.total !== undefined ? updatedSheets.pm1.total : "",
          pm2: updatedSheets.pm2?.total !== undefined ? updatedSheets.pm2.total : "",
          researchDirector: updatedSheets.researchDirector?.total !== undefined ? updatedSheets.researchDirector.total : "",
          associateDean: updatedSheets.associateDean?.total !== undefined ? updatedSheets.associateDean.total : "",
          hod: updatedSheets.hod?.total !== undefined ? updatedSheets.hod.total : "",
          director: updatedSheets.director?.total !== undefined ? updatedSheets.director.total : "",
          completedCount,
          all6Submitted,
          total: totalMarks,
          average: avgMarks,
          score50: score50Marks,
        },

      };

    });

  };



  const handleMemberRemarksChange = (candidateId, memberKey, rawValue) => {

    setEvalFormState((prev) => {

      const currentCand = prev[candidateId] || {

        sheets: {

          pm1: { crit1: "", crit2: "", crit3: "", crit4: "", total: "", remarks: "" },

          pm2: { crit1: "", crit2: "", crit3: "", crit4: "", total: "", remarks: "" },

          researchDirector: { crit1: "", crit2: "", crit3: "", crit4: "", total: "", remarks: "" },

          associateDean: { crit1: "", crit2: "", crit3: "", crit4: "", total: "", remarks: "" },

        },

        pm1: "",

        pm2: "",

        researchDirector: "",

        associateDean: "",

        total: "",

        average: "",

        score50: "",

        remarks: "",

      };



      const sheets = currentCand.sheets || {};

      const memberSheet = { ...(sheets[memberKey] || { crit1: "", crit2: "", crit3: "", crit4: "", total: "", remarks: "" }) };

      memberSheet.remarks = rawValue;



      return {

        ...prev,

        [candidateId]: {

          ...currentCand,

          sheets: {

            ...sheets,

            [memberKey]: memberSheet,

          },

        },

      };

    });

  };



  const handleSaveMemberEval = async (candidate, memberKey) => {

    const form = evalFormState[candidate._id] || {};

    const sheets = form.sheets || {};

    const memberSheet = sheets[memberKey] || {};

    const memberObj = EVAL_MEMBERS.find((m) => m.key === memberKey);

    const memberLabel = memberObj?.label || memberKey;



    // Validate criteria (each criterion max 25)

    for (const [val, label] of [

      [memberSheet.crit1, "Competence of the candidate to conduct research in the chosen area"],

      [memberSheet.crit2, "Depth of understanding of concepts associated with the research area"],

      [memberSheet.crit3, "Inquisitiveness and open-mindedness to explore new research questions and ideas"],

      [memberSheet.crit4, "Question and answer performance"],

    ]) {

      if (val !== "" && val !== null && val !== undefined) {

        const num = Number(val);

        if (isNaN(num) || num < 0 || num > 25) {

          showToast(`${label} must be a valid score between 0 and 25.`, "error");

          return;

        }

      }

    }



    try {

      setSavingEvalId(`${candidate._id}_${memberKey}`);

      const c1 = parseFloat(memberSheet.crit1);

      const c2 = parseFloat(memberSheet.crit2);

      const c3 = parseFloat(memberSheet.crit3);

      const c4 = parseFloat(memberSheet.crit4);

      const hasAnyCrit = [c1, c2, c3, c4].some((v) => !isNaN(v));

      const computedTotal = hasAnyCrit

        ? +((isNaN(c1) ? 0 : c1) + (isNaN(c2) ? 0 : c2) + (isNaN(c3) ? 0 : c3) + (isNaN(c4) ? 0 : c4)).toFixed(2)

        : (memberSheet.total === "" || memberSheet.total === null ? null : Number(memberSheet.total));



      const res = await interviewsAPI.updateMemberEvaluation(candidate._id, memberKey, {

        member: memberKey,

        crit1: memberSheet.crit1 === "" || memberSheet.crit1 === null ? null : Number(memberSheet.crit1),

        crit2: memberSheet.crit2 === "" || memberSheet.crit2 === null ? null : Number(memberSheet.crit2),

        crit3: memberSheet.crit3 === "" || memberSheet.crit3 === null ? null : Number(memberSheet.crit3),

        crit4: memberSheet.crit4 === "" || memberSheet.crit4 === null || memberSheet.crit4 === undefined ? null : Number(memberSheet.crit4),

        total: computedTotal,

        remarks: memberSheet.remarks || "",

        department: candidate.department,

      });



      if (res.data?.success) {

        showToast(`${memberLabel} evaluation saved for ${candidate.name} (Total Score: ${computedTotal !== null ? computedTotal : 0}/100)`);

        await fetchCandidates();

      } else {

        showToast(res.data?.message || "Failed to save evaluation.", "error");

      }

    } catch (err) {

      console.error("Failed to save member evaluation:", err);

      showToast(err.response?.data?.detail || "Failed to save member evaluation.", "error");

    } finally {

      setSavingEvalId(null);

    }

  };



  const handleSaveAllDeptMemberEvaluations = async (deptName, deptCandidates, memberKey) => {

    const memberObj = EVAL_MEMBERS.find((m) => m.key === memberKey);

    const memberLabel = memberObj?.label || memberKey;

    const updates = [];



    for (const c of deptCandidates) {

      const form = evalFormState[c._id] || {};

      const sheets = form.sheets || {};

      const memberSheet = sheets[memberKey] || {};

      const hasAny = [memberSheet.crit1, memberSheet.crit2, memberSheet.crit3, memberSheet.crit4].some(

        (v) => v !== "" && v !== null && v !== undefined

      ) || Boolean(memberSheet.remarks);

      if (hasAny) {

        const c1 = parseFloat(memberSheet.crit1);

        const c2 = parseFloat(memberSheet.crit2);

        const c3 = parseFloat(memberSheet.crit3);

        const c4 = parseFloat(memberSheet.crit4);

        const hasAnyCrit = [c1, c2, c3, c4].some((v) => !isNaN(v));

        const computedTotal = hasAnyCrit

          ? +((isNaN(c1) ? 0 : c1) + (isNaN(c2) ? 0 : c2) + (isNaN(c3) ? 0 : c3) + (isNaN(c4) ? 0 : c4)).toFixed(2)

          : (memberSheet.total === "" || memberSheet.total === null ? null : Number(memberSheet.total));



        updates.push({

          id: c._id,

          _id: c._id,

          member: memberKey,

          crit1: memberSheet.crit1 === "" || memberSheet.crit1 === null ? null : Number(memberSheet.crit1),

          crit2: memberSheet.crit2 === "" || memberSheet.crit2 === null ? null : Number(memberSheet.crit2),

          crit3: memberSheet.crit3 === "" || memberSheet.crit3 === null ? null : Number(memberSheet.crit3),

          crit4: memberSheet.crit4 === "" || memberSheet.crit4 === null || memberSheet.crit4 === undefined ? null : Number(memberSheet.crit4),

          total: computedTotal,

          remarks: memberSheet.remarks || "",

          department: c.department,

        });

      }

    }



    if (updates.length === 0) {

      showToast(`No evaluation marks to save for ${deptName} (${memberLabel}).`, "error");

      return;

    }



    try {

      setBatchSavingEvalDept(`${deptName}_${memberKey}`);

      const res = await interviewsAPI.batchUpdateInternalEvaluation(updates, memberKey);

      if (res.data?.success) {

        showToast(`Saved ${memberLabel} marks for ${updates.length} ${deptName} candidates.`);

        await fetchCandidates();

      } else {

        showToast(res.data?.message || "Failed to batch save evaluations.", "error");

      }

    } catch (err) {

      console.error("Batch save member evaluations error:", err);

      showToast(err.response?.data?.detail || "Failed to batch save evaluations.", "error");

    } finally {

      setBatchSavingEvalDept(null);

    }

  };



  const handleEvalInputChange = (candidateId, field, rawValue) => {

    setEvalFormState((prev) => {

      const current = prev[candidateId] || {

        pm1: "",

        pm2: "",

        researchDirector: "",

        associateDean: "",

        total: "",

        average: "",

        score50: "",

        remarks: "",

      };

      const updated = { ...current, [field]: rawValue };



      const hasAny = [updated.pm1, updated.pm2, updated.researchDirector, updated.associateDean].some(

        (v) => v !== "" && v !== null && v !== undefined && !isNaN(parseFloat(v))

      );



      if (hasAny) {

        const p1 = parseFloat(updated.pm1) || 0;

        const p2 = parseFloat(updated.pm2) || 0;

        const rd = parseFloat(updated.researchDirector) || 0;

        const ad = parseFloat(updated.associateDean) || 0;

        const total = +(p1 + p2 + rd + ad).toFixed(2);

        const avg = +(total / 4.0).toFixed(2);

        const score50 = +(avg * 0.5).toFixed(2);



        updated.total = total;

        updated.average = avg;

        updated.score50 = score50;



        // Auto-update Interview Marks candidateFormState so Section 3 automatically stays in sync!

        setCandidateFormState((prevForm) => ({

          ...prevForm,

          [candidateId]: {

            ...(prevForm[candidateId] || {}),

            interviewMarks: score50,

            interviewStatus: "Completed",

          },

        }));

      } else {

        updated.total = "";

        updated.average = "";

        updated.score50 = "";

      }



      return { ...prev, [candidateId]: updated };

    });

  };



  const handleSaveInternalEval = async (candidate) => {

    const form = evalFormState[candidate._id] || {};

    const { pm1, pm2, researchDirector, associateDean, total, average, score50, remarks } = form;



    for (const [val, label] of [

      [pm1, "PM1"],

      [pm2, "PM2"],

      [researchDirector, "Research Director"],

      [associateDean, "Associate Dean"],

    ]) {

      if (val !== "" && val !== null && val !== undefined) {

        const num = Number(val);

        if (isNaN(num) || num < 0 || num > 100) {

          showToast(`${label} marks must be between 0 and 100`, "error");

          return;

        }

      }

    }



    try {

      setSavingEvalId(candidate._id);

      const res = await interviewsAPI.updateInternalEvaluation(candidate._id, {

        pm1: pm1 === "" || pm1 === null || pm1 === undefined ? null : Number(pm1),

        pm2: pm2 === "" || pm2 === null || pm2 === undefined ? null : Number(pm2),

        researchDirector: researchDirector === "" || researchDirector === null || researchDirector === undefined ? null : Number(researchDirector),

        associateDean: associateDean === "" || associateDean === null || associateDean === undefined ? null : Number(associateDean),

        total: total === "" || total === null || total === undefined ? null : Number(total),

        average: average === "" || average === null || average === undefined ? null : Number(average),

        score50: score50 === "" || score50 === null || score50 === undefined ? null : Number(score50),

        remarks: remarks || "",

        department: candidate.department,

      });



      if (res.data?.success) {

        showToast(`Evaluation saved for ${candidate.name} (50% Score: ${score50 || 0})`);

        await fetchCandidates();

      } else {

        showToast(res.data?.message || "Failed to save internal evaluation.", "error");

      }

    } catch (err) {

      console.error("Failed to save internal evaluation:", err);

      showToast(err.response?.data?.detail || "Failed to save internal evaluation.", "error");

    } finally {

      setSavingEvalId(null);

    }

  };



  const handleSaveAllDeptEvaluations = async (deptName, deptCandidates) => {

    const updates = [];

    for (const c of deptCandidates) {

      const form = evalFormState[c._id] || {};

      const { pm1, pm2, researchDirector, associateDean, total, average, score50, remarks } = form;

      const hasAny = [pm1, pm2, researchDirector, associateDean].some((v) => v !== "" && v !== null && v !== undefined) || Boolean(remarks);

      if (hasAny) {

        updates.push({

          id: c._id,

          _id: c._id,

          pm1: pm1 === "" || pm1 === null || pm1 === undefined ? null : Number(pm1),

          pm2: pm2 === "" || pm2 === null || pm2 === undefined ? null : Number(pm2),

          researchDirector: researchDirector === "" || researchDirector === null || researchDirector === undefined ? null : Number(researchDirector),

          associateDean: associateDean === "" || associateDean === null || associateDean === undefined ? null : Number(associateDean),

          total: total === "" || total === null || total === undefined ? null : Number(total),

          average: average === "" || average === null || average === undefined ? null : Number(average),

          score50: score50 === "" || score50 === null || score50 === undefined ? null : Number(score50),

          remarks: remarks || "",

          department: c.department,

        });

      }

    }



    if (updates.length === 0) {

      showToast(`No evaluation marks to save for ${deptName}.`, "error");

      return;

    }



    try {

      setBatchSavingEvalDept(deptName);

      const res = await interviewsAPI.batchUpdateInternalEvaluation(updates);

      if (res.data?.success) {

        showToast(`Successfully saved evaluations for ${updates.length} ${deptName} candidates.`);

        await fetchCandidates();

      } else {

        showToast(res.data?.message || "Failed to batch save evaluations.", "error");

      }

    } catch (err) {

      console.error("Batch save evaluations error:", err);

      showToast(err.response?.data?.detail || "Failed to batch save evaluations.", "error");

    } finally {

      setBatchSavingEvalDept(null);

    }

  };



  // ── Email handlers ────────────────────────────────────────────────────────

  const handleSendCallLetter = async (candidate) => {

    const id = candidate._id;

    try {

      setSendingEmailId(id);

      const res = await fetch(`${API_BASE}/api/email/send-call-letter`, {

        method: "POST",

        headers: { "Content-Type": "application/json" },

        body: JSON.stringify({ candidate_id: id }),

      });

      const json = await res.json();

      if (res.ok && json.success) {

        showToast(`✉️ Call letter sent to ${json.data?.sent_to || candidate.email}`);

      } else {

        showToast(json.detail || json.message || "Failed to send call letter", "error");

      }

    } catch (err) {

      showToast("Network error while sending email", "error");

    } finally {

      setSendingEmailId(null);

    }

  };











  const visibleDepts = selectedDept === "All" ? DEPARTMENTS : [normalizeDeptName(selectedDept)];



  // Attendance List metrics & filtering

  // In the Interview Conduction menu, display only candidates whose certificates are fully verified.

  const verifiedAttendanceCandidates = attendanceCandidates.filter(isCertificateFullyVerified);

  const attendancePresentCount = verifiedAttendanceCandidates.filter((c) => (c.sign || "P").toUpperCase() === "P").length;

  const attendanceAbsentCount = verifiedAttendanceCandidates.filter((c) => (c.sign || "P").toUpperCase() === "A").length;



  const filteredAttendanceCandidates = verifiedAttendanceCandidates.filter((c) => {

    if (attendanceDept !== "All" && !isCandidateInDept(c, attendanceDept)) return false;

    const signVal = (c.sign || "P").toUpperCase();

    if (attendanceSign !== "All" && signVal !== attendanceSign) return false;

    if (attendanceSearch.trim()) {

      const q = attendanceSearch.toLowerCase().trim();

      const appId = (c.applicantId || c.applicant_id || c.candidateId || "").toLowerCase();

      const deptId = (c.dept_id || "").toLowerCase();

      const name = (c.name || "").toLowerCase();

      const remarks = (c.remarks || "").toLowerCase();

      return appId.includes(q) || deptId.includes(q) || name.includes(q) || remarks.includes(q);

    }

    return true;

  });



  const visibleAttendanceDepts = attendanceDept === "All" ? DEPARTMENTS : [normalizeDeptName(attendanceDept)];



  // Section 2: Internal Evaluation metrics & filtering

  // Only candidates marked P (Present) in the Attendance List should be displayed for Internal Evaluation.

  // Candidates marked A (Absent) and unverified candidates must be excluded from further evaluation.

  const filteredEvalCandidates = allCandidatesList.filter((c) => {

    if (!isCertificateFullyVerified(c)) return false;

    const signVal = (c.sign || "").toUpperCase();

    if (signVal !== "P") return false;

    if (evalDept !== "All" && !isCandidateInDept(c, evalDept)) return false;

    if (evalSearch.trim()) {

      const q = evalSearch.toLowerCase().trim();

      const appId = (c.applicantId || c.applicant_id || c.candidateId || "").toLowerCase();

      const deptId = (c.dept_id || "").toLowerCase();

      const name = (c.name || "").toLowerCase();

      return appId.includes(q) || deptId.includes(q) || name.includes(q);

    }

    return true;

  });



  const visibleEvalDepts = evalDept === "All" ? DEPARTMENTS : [normalizeDeptName(evalDept)];

  // ─────────────────────────────────────────────────────────────────────────────
  // STAKEHOLDER PORTAL VIEW (For Roles 1-5: QE Internal 1 & 2, QE External 1 & 2, HOD)
  // Displays ONLY the Internal Evaluation Sheet (collapsible accordion + modal popup)
  // ─────────────────────────────────────────────────────────────────────────────
  if (!isResearchDirector) {
    return <RDDashboard />;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // RESEARCH DIRECTOR VIEW (Retains access to entire project across all departments)
  // ─────────────────────────────────────────────────────────────────────────────

  return (

    <>

      <Header title="Department-Wise Interview Conduction & Mark Processing" />



      {/* Toast Alert */}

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

        {/* Section Navigation Switcher in exact specified order */}

        <div style={{ display: "flex", gap: 12, marginBottom: 20, flexWrap: "wrap" }}>

          <button

            type="button"

            onClick={() => {

              setActiveSection("attendance");

              fetchAttendanceCandidates();

            }}

            style={{

              padding: "10px 22px",

              borderRadius: "8px",

              border: activeSection === "attendance" ? "2px solid #1D4ED8" : "1px solid #CBD5E1",

              background: activeSection === "attendance" ? "#EFF6FF" : "#FFFFFF",

              color: activeSection === "attendance" ? "#1D4ED8" : "#475569",

              fontWeight: 700,

              fontSize: "0.90rem",

              cursor: "pointer",

              display: "inline-flex",

              alignItems: "center",

              gap: 8,

              boxShadow: activeSection === "attendance" ? "0 2px 4px rgba(29, 78, 216, 0.12)" : "none",

              transition: "all 0.15s ease",

            }}

          >

            <span>📋</span>

            <span>1. Attendance List</span>

          </button>







          <button

            type="button"

            onClick={() => {

              setActiveSection("interview_marks");

              fetchCandidates();

            }}

            style={{

              padding: "10px 22px",

              borderRadius: "8px",

              border: activeSection === "interview_marks" ? "2px solid #1D4ED8" : "1px solid #CBD5E1",

              background: activeSection === "interview_marks" ? "#EFF6FF" : "#FFFFFF",

              color: activeSection === "interview_marks" ? "#1D4ED8" : "#475569",

              fontWeight: 700,

              fontSize: "0.90rem",

              cursor: "pointer",

              display: "inline-flex",

              alignItems: "center",

              gap: 8,

              boxShadow: activeSection === "interview_marks" ? "0 2px 4px rgba(29, 78, 216, 0.12)" : "none",

              transition: "all 0.15s ease",

            }}

          >

            <span>🎙️</span>

            <span>2. Interview Marks</span>

          </button>

        </div>



        {/* ── SECTION 1: Attendance List ───────────────────────────────────── */}

        {activeSection === "attendance" && (

          <div>

            {/* Attendance KPI Stats */}

            <div style={{ display: "flex", gap: 16, marginBottom: 20, flexWrap: "wrap" }}>

              <div className="compact-stat-card total" style={{ flex: 1, minWidth: 150 }}>

                <div className="compact-stat-content" style={{ padding: "14px 18px" }}>

                  <div className="compact-stat-value">{verifiedAttendanceCandidates.length}</div>

                  <div className="compact-stat-label">Total Eligible Candidates</div>

                </div>

              </div>

              <div className="compact-stat-card eligible" style={{ flex: 1, minWidth: 150 }}>

                <div className="compact-stat-content" style={{ padding: "14px 18px" }}>

                  <div className="compact-stat-value" style={{ color: "#16A34A" }}>{attendancePresentCount}</div>

                  <div className="compact-stat-label">Present (P)</div>

                </div>

              </div>

              <div className="compact-stat-card" style={{ flex: 1, minWidth: 150, borderLeft: "4px solid #DC2626", background: "#fff", border: "1px solid var(--border-light)" }}>

                <div className="compact-stat-content" style={{ padding: "14px 18px" }}>

                  <div className="compact-stat-value" style={{ color: "#DC2626" }}>{attendanceAbsentCount}</div>

                  <div className="compact-stat-label">Absent (A - Disqualified)</div>

                </div>

              </div>

            </div>



            {/* Attendance Filter Panel */}

            <div className="filter-panel-card" style={{ marginBottom: 20 }}>

              <div className="filter-panel-header">

                <div className="filter-panel-title">

                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ marginRight: 8 }}>

                    <path d="M9 11l3 3L22 4" />

                    <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />

                  </svg>

                  Candidate Attendance Scrutiny & Sign Verification

                </div>

                <div className="filter-panel-status">

                  Showing <strong>{filteredAttendanceCandidates.length}</strong> candidates

                </div>

              </div>

              <div className="filter-panel-body">

                <div className="filter-grid-two-equal" style={{ gridTemplateColumns: "1fr 1fr 1fr", gap: 16 }}>

                  {/* Department Select */}

                  <div className="filter-group">

                    <label className="filter-label">Select Department</label>

                    <select

                      className="filter-select"

                      value={isResearchDirector ? attendanceDept : (user?.department || attendanceDept)}

                      onChange={(e) => isResearchDirector && setAttendanceDept(e.target.value)}

                      disabled={!isResearchDirector}

                      style={!isResearchDirector ? { background: "var(--bg-card, #f8fafc)", cursor: "not-allowed" } : {}}

                    >

                      {isResearchDirector ? (

                        <>

                          <option value="All">All Departments ({DEPARTMENTS.length})</option>

                          {DEPARTMENTS.map((d) => (

                            <option key={d} value={d}>

                              {d} – {DEPARTMENT_NAMES[d]}

                            </option>

                          ))}

                        </>

                      ) : (

                        <option value={user?.department}>{user?.department} – {DEPARTMENT_NAMES[user?.department] || user?.department}</option>

                      )}

                    </select>

                  </div>



                  {/* Attendance Sign Filter */}

                  <div className="filter-group">

                    <label className="filter-label">Sign Attendance Status</label>

                    <select

                      className="filter-select"

                      value={attendanceSign}

                      onChange={(e) => setAttendanceSign(e.target.value)}

                    >

                      <option value="All">All Signs (P &amp; A)</option>

                      <option value="P">P (Present Only)</option>

                      <option value="A">A (Absent Only)</option>

                    </select>

                  </div>



                  {/* Search Bar */}

                  <div className="filter-group">

                    <label className="filter-label">Search Candidate</label>

                    <input

                      type="text"

                      className="filter-input"

                      placeholder="Applicant ID, Dept ID, Name, Remarks..."

                      value={attendanceSearch}

                      onChange={(e) => setAttendanceSearch(e.target.value)}

                    />

                  </div>

                </div>

              </div>

            </div>



            {/* Attendance Loading or Content */}

            {loadingAttendance ? (

              <div style={{ textAlign: "center", padding: "60px 0" }}>

                <span className="spinner" style={{ width: 36, height: 36, borderWidth: 3 }} />

                <p style={{ marginTop: 12, color: "var(--text-muted)", fontSize: "0.9rem" }}>Loading attendance records...</p>

              </div>

            ) : filteredAttendanceCandidates.length === 0 ? (

              <div

                style={{

                  background: "#fff",

                  borderRadius: "var(--radius-lg)",

                  border: "1px solid var(--border-light)",

                  padding: "50px 30px",

                  textAlign: "center",

                }}

              >

                <div style={{ fontSize: "2.5rem", marginBottom: 12 }}>📋</div>

                <h3 style={{ fontSize: "1.1rem", fontWeight: 700, color: "var(--text-dark)", marginBottom: 6 }}>

                  No Attendance Records Found

                </h3>

                <p style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>

                  No candidates match the selected filters.

                </p>

              </div>

            ) : (

              visibleAttendanceDepts.map((deptKey) => {

                const deptCandidates = filteredAttendanceCandidates.filter((c) => isCandidateInDept(c, deptKey));

                if (deptCandidates.length === 0) return null;



                const deptPresent = deptCandidates.filter((c) => (c.sign || "P").toUpperCase() === "P").length;

                const deptAbsent = deptCandidates.filter((c) => (c.sign || "P").toUpperCase() === "A").length;



                return (

                  <div

                    key={deptKey}

                    style={{

                      background: "#fff",

                      borderRadius: "var(--radius-lg, 12px)",

                      border: "1px solid var(--border-light, #E2E8F0)",

                      boxShadow: "var(--shadow-sm)",

                      marginBottom: 24,

                      overflow: "hidden",

                    }}

                  >

                    {/* Department Header */}

                    <div

                      style={{

                        display: "flex",

                        justifyContent: "space-between",

                        alignItems: "center",

                        padding: "16px 20px",

                        background: "var(--bg-card, #F8FAFC)",

                        borderBottom: "1px solid var(--border-light, #E2E8F0)",

                        flexWrap: "wrap",

                        gap: 10,

                      }}

                    >

                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>

                        <DepartmentBadge category={deptKey} />

                        <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700, color: "var(--text-dark)" }}>

                          {deptKey} – {DEPARTMENT_NAMES[deptKey] || "Department"}

                        </h3>

                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>

                        <span style={{ fontSize: "0.78rem", background: "#DCFCE7", color: "#166534", border: "1px solid #86EFAC", padding: "2px 10px", borderRadius: 12, fontWeight: 700 }}>

                          {deptPresent} Present

                        </span>

                        {deptAbsent > 0 && (

                          <span style={{ fontSize: "0.78rem", background: "#FEE2E2", color: "#991B1B", border: "1px solid #FECACA", padding: "2px 10px", borderRadius: 12, fontWeight: 700 }}>

                            {deptAbsent} Absent

                          </span>

                        )}

                        <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>

                          Total: {deptCandidates.length}

                        </span>

                      </div>

                    </div>



                    {/* STRICTLY 5 COLUMNS: Applicant ID, Department ID, Name, Signature (P/A), Remarks */}

                    <div className="table-wrapper" style={{ border: "none" }}>

                      <table>

                        <thead>

                          <tr>

                            <th style={{ width: 160, padding: "12px 16px", fontSize: "0.82rem", fontWeight: 700, color: "var(--text-dark)", whiteSpace: "nowrap" }}>

                              Applicant ID

                            </th>

                            <th style={{ width: 140, padding: "12px 16px", fontSize: "0.82rem", fontWeight: 700, color: "var(--text-dark)", whiteSpace: "nowrap" }}>

                              Department ID

                            </th>

                            <th style={{ minWidth: 180, padding: "12px 16px", fontSize: "0.82rem", fontWeight: 700, color: "var(--text-dark)" }}>

                              Name

                            </th>

                            <th style={{ width: 140, textAlign: "center", padding: "12px 16px", fontSize: "0.82rem", fontWeight: 700, color: "var(--text-dark)", whiteSpace: "nowrap" }}>

                              Signature (P/A)

                            </th>

                            <th style={{ minWidth: 220, padding: "12px 16px", fontSize: "0.82rem", fontWeight: 700, color: "var(--text-dark)" }}>

                              Remarks

                            </th>

                          </tr>

                        </thead>

                        <tbody>

                          {deptCandidates.map((c) => {

                            const candId = c.applicantId || c.applicant_id || c.candidateId || c._id;

                            const signVal = (c.sign || "P").toUpperCase();

                            const isEditingRemarks = editingRemarksId === (c._id || candId);



                            return (

                              <tr key={c._id || candId}>

                                {/* 1. Applicant ID */}

                                <td style={{ whiteSpace: "nowrap", padding: "12px 16px" }}>

                                  <span className="candidate-id-badge">{candId}</span>

                                </td>



                                {/* 2. Department ID */}

                                <td style={{ whiteSpace: "nowrap", padding: "12px 16px" }}>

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

                                <td style={{ padding: "12px 16px", fontWeight: 500, color: "var(--text-dark, #1E293B)", fontSize: "0.88rem" }}>

                                  {c.name || "—"}

                                </td>



                                {/* 4. Signature (P/A) */}

                                <td style={{ textAlign: "center", padding: "10px 16px", whiteSpace: "nowrap" }}>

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

                                      onClick={() => handleAttendanceSignChange(c, "P")}

                                      title={signVal === "A" ? "Attendance status is permanently locked as Absent (A)" : "Mark as Present"}

                                      style={{

                                        border: "none",

                                        background: signVal === "P" ? "#16A34A" : "transparent",

                                        color: signVal === "P" ? "#FFFFFF" : (signVal === "A" ? "#94A3B8" : "#64748B"),

                                        padding: "4px 12px",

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

                                      onClick={() => handleAttendanceSignChange(c, "A")}

                                      title={signVal === "A" ? "Attendance status is permanently locked as Absent (A)" : "Mark as Absent"}

                                      style={{

                                        border: "none",

                                        borderLeft: "1px solid #CBD5E1",

                                        background: signVal === "A" ? "#DC2626" : "transparent",

                                        color: signVal === "A" ? "#FFFFFF" : "#64748B",

                                        padding: "4px 12px",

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



                                {/* 5. Remarks */}

                                <td style={{ padding: "10px 16px", minWidth: 220 }}>

                                  {isEditingRemarks ? (

                                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>

                                      <input

                                        type="text"

                                        autoFocus

                                        value={editingRemarksVal}

                                        onChange={(e) => setEditingRemarksVal(e.target.value)}

                                        onKeyDown={(e) => {

                                          if (e.key === "Enter") handleAttendanceSaveRemarks(c);

                                          if (e.key === "Escape") setEditingRemarksId(null);

                                        }}

                                        placeholder="Enter remarks..."

                                        style={{

                                          padding: "5px 10px",

                                          fontSize: "0.82rem",

                                          borderRadius: 4,

                                          border: "1px solid var(--blue-primary)",

                                          width: "100%",

                                        }}

                                      />

                                      <button

                                        type="button"

                                        className="btn btn-primary"

                                        onClick={() => handleAttendanceSaveRemarks(c)}

                                        style={{ fontSize: "0.75rem", padding: "5px 10px", whiteSpace: "nowrap" }}

                                      >

                                        Save

                                      </button>

                                      <button

                                        type="button"

                                        className="btn btn-secondary"

                                        onClick={() => setEditingRemarksId(null)}

                                        style={{ fontSize: "0.75rem", padding: "5px 8px" }}

                                      >

                                        ✕

                                      </button>

                                    </div>

                                  ) : (

                                    <div

                                      onClick={() => handleStartEditRemarks(c)}

                                      title="Click to edit remarks"

                                      style={{

                                        display: "inline-flex",

                                        alignItems: "center",

                                        gap: 6,

                                        cursor: "pointer",

                                        padding: "4px 8px",

                                        borderRadius: 4,

                                        background: c.remarks ? "transparent" : "#F8FAFC",

                                        border: "1px dashed #CBD5E1",

                                        minWidth: 120,

                                        fontSize: "0.82rem",

                                        color: c.remarks ? "var(--text-dark)" : "var(--text-muted)",

                                      }}

                                    >

                                      <span>{c.remarks || "Add remarks..."}</span>

                                      <span style={{ fontSize: "0.72rem", opacity: 0.6 }}>✏️</span>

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



            {/* Attendance Navigation to Section 2 */}

            <div className="page-nav-footer" style={{ marginTop: 20 }}>

              <button

                type="button"

                className="btn-next"

                onClick={() => {

                  setActiveSection("interview_marks");

                  fetchCandidates();

                }}

                title="Proceed to Interview Marks"

              >

                Proceed to Interview Marks

                <span className="btn-next-arrow">→</span>

              </button>

            </div>

          </div>

        )}



        {/* ── SECTION 2: Interview Marks ───────────────────────────────────── */}

        {activeSection === "interview_marks" && (

          <>

            {/* Error Notification Banner: Displays ONLY if retrieval genuinely fails */}

            {fetchError && (

              <div

                className="alert-banner alert-banner-error"

                style={{

                  marginBottom: 20,

                  display: "flex",

                  alignItems: "center",

                  justifyContent: "space-between",

                  gap: 12,

                  padding: "14px 18px",

                  background: "#FEE2E2",

                  border: "1px solid #FCA5A5",

                  borderRadius: "var(--radius-md, 8px)",

                  color: "#991B1B",

                }}

              >

                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>

                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">

                    <circle cx="12" cy="12" r="10" />

                    <line x1="12" y1="8" x2="12" y2="12" />

                    <line x1="12" y1="16" x2="12.01" y2="16" />

                  </svg>

                  <span style={{ fontSize: "0.88rem", fontWeight: 600 }}>{fetchError}</span>

                </div>

                <button

                  type="button"

                  onClick={fetchCandidates}

                  className="btn btn-secondary"

                  style={{ padding: "4px 14px", fontSize: "0.80rem", background: "#fff", cursor: "pointer" }}

                >

                  Retry

                </button>

              </div>

            )}



            {/* Summary Stats */}

            <div style={{ display: "flex", gap: 16, marginBottom: 20, flexWrap: "wrap" }}>

              <div className="compact-stat-card total" style={{ flex: 1, minWidth: 150 }}>

                <div className="compact-stat-content" style={{ padding: "14px 18px" }}>

                  <div className="compact-stat-value">{filteredCandidates.length}</div>

                  <div className="compact-stat-label">Total Eligible Candidates</div>

                </div>

              </div>

              <div className="compact-stat-card eligible" style={{ flex: 1, minWidth: 150 }}>

                <div className="compact-stat-content" style={{ padding: "14px 18px" }}>

                  <div className="compact-stat-value">

                    {filteredCandidates.filter((c) => {

                      const form = candidateFormState[c._id] || {};

                      const evalForm = evalFormState[c._id] || {};

                      const marks = (form.interviewMarks !== undefined && form.interviewMarks !== "" && form.interviewMarks !== null)

                        ? form.interviewMarks

                        : (evalForm.score50 !== undefined && evalForm.score50 !== null ? evalForm.score50 : c.interviewMarks);

                      return (marks !== "" && marks !== null && marks !== undefined) || form.interviewStatus === "Completed" || c.interviewStatus === "Completed";

                    }).length}

                  </div>

                  <div className="compact-stat-label">Interviews Completed</div>

                </div>

              </div>

              <div className="compact-stat-card pending" style={{ flex: 1, minWidth: 150 }}>

                <div className="compact-stat-content" style={{ padding: "14px 18px" }}>

                  <div className="compact-stat-value">

                    {filteredCandidates.filter((c) => {

                      const form = candidateFormState[c._id] || {};

                      const evalForm = evalFormState[c._id] || {};

                      const marks = (form.interviewMarks !== undefined && form.interviewMarks !== "" && form.interviewMarks !== null)

                        ? form.interviewMarks

                        : (evalForm.score50 !== undefined && evalForm.score50 !== null ? evalForm.score50 : c.interviewMarks);

                      const done = (marks !== "" && marks !== null && marks !== undefined) || form.interviewStatus === "Completed" || c.interviewStatus === "Completed";

                      return !done;

                    }).length}

                  </div>

                  <div className="compact-stat-label">Interviews Pending</div>

                </div>

              </div>

            </div>



            {/* Toolbar: Department selector, Search & Status Filter */}

            <div className="filter-panel-card" style={{ marginBottom: 20 }}>

              <div className="filter-panel-header">

                <div className="filter-panel-title">

                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ marginRight: 8 }}>

                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>

                  </svg>

                  Interview Panel Assessment Interface

                </div>

                <div className="filter-panel-status">

                  Showing <strong>{filteredCandidates.length}</strong> eligible candidates

                </div>

              </div>

              <div className="filter-panel-body">

                <div className="filter-grid-two-equal" style={{ gridTemplateColumns: "1fr 1fr 1fr", gap: 16 }}>

                  {/* Department Select */}

                  <div className="filter-group">

                    <label className="filter-label">Select Department</label>

                    <select

                      className="filter-select"

                      value={isResearchDirector ? selectedDept : (user?.department || selectedDept)}

                      onChange={(e) => isResearchDirector && setSelectedDept(e.target.value)}

                      disabled={!isResearchDirector}

                      style={!isResearchDirector ? { background: "var(--bg-card, #f8fafc)", cursor: "not-allowed" } : {}}

                    >

                      {isResearchDirector ? (

                        <>

                          <option value="All">All Departments ({DEPARTMENTS.length})</option>

                          {DEPARTMENTS.map((d) => (

                            <option key={d} value={d}>

                              {d} – {DEPARTMENT_NAMES[d]}

                            </option>

                          ))}

                        </>

                      ) : (

                        <option value={user?.department}>{user?.department} – {DEPARTMENT_NAMES[user?.department] || user?.department}</option>

                      )}

                    </select>

                  </div>



                  {/* Status Filter */}

                  <div className="filter-group">

                    <label className="filter-label">Interview Status</label>

                    <select

                      className="filter-select"

                      value={statusFilter}

                      onChange={(e) => setStatusFilter(e.target.value)}

                    >

                      <option value="All">All Statuses</option>

                      <option value="Pending">Pending</option>

                      <option value="Scheduled">Scheduled</option>

                      <option value="Completed">Completed</option>

                    </select>

                  </div>



                  {/* Search Bar */}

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

                <p style={{ marginTop: 12, color: "var(--text-muted)", fontSize: "0.9rem" }}>Fetching interview candidates from MongoDB...</p>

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

                <div style={{ fontSize: "2.5rem", marginBottom: 12 }}>📋</div>

                <h3 style={{ fontSize: "1.1rem", fontWeight: 700, color: "var(--text-dark)", marginBottom: 6 }}>

                  No Eligible Candidates Found

                </h3>

                <p style={{ color: "var(--text-muted)", fontSize: "0.85rem", marginBottom: 12 }}>

                  No candidates with <strong>Eligible</strong> status were found. This usually means eligibility processing has not been run yet.

                </p>

                <p style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>

                  Please go to the{" "}

                  <a href="/eligibility" style={{ color: "var(--blue-primary)", fontWeight: 600, textDecoration: "underline" }}>

                    Eligibility Results

                  </a>{" "}

                  page and click <strong>"Process Eligibility"</strong> to evaluate candidates, then return here.

                </p>

              </div>

            ) : (

              visibleDepts.map((deptKey) => {

                const deptCandidates = filteredCandidates.filter((c) => isCandidateInDept(c, deptKey));

                if (deptCandidates.length === 0) return null;



                return (

                  <div

                    key={deptKey}

                    style={{

                      background: "#fff",

                      borderRadius: "var(--radius-lg, 12px)",

                      border: "1px solid var(--border-light, #E2E8F0)",

                      boxShadow: "var(--shadow-sm)",

                      marginBottom: 24,

                      overflow: "hidden",

                    }}

                  >

                    {/* Department Header */}

                    <div

                      style={{

                        display: "flex",

                        justifyContent: "space-between",

                        alignItems: "center",

                        padding: "16px 20px",

                        background: "var(--bg-card, #F8FAFC)",

                        borderBottom: "1px solid var(--border-light, #E2E8F0)",

                        flexWrap: "wrap",

                        gap: 10,

                      }}

                    >

                      <div>

                        <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700, color: "var(--text-dark)" }}>

                          {deptKey} – {DEPARTMENT_NAMES[deptKey] || "Department"}

                        </h3>

                        <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>

                          Total Eligible: {deptCandidates.length} | Completed: {deptCandidates.filter((c) => {

                            const form = candidateFormState[c._id] || {};

                            const evalForm = evalFormState[c._id] || {};

                            const marks = (form.interviewMarks !== undefined && form.interviewMarks !== "" && form.interviewMarks !== null)

                              ? form.interviewMarks

                              : (evalForm.score50 !== undefined && evalForm.score50 !== null ? evalForm.score50 : c.interviewMarks);

                            return (marks !== "" && marks !== null && marks !== undefined) || form.interviewStatus === "Completed" || c.interviewStatus === "Completed";

                          }).length}

                        </span>

                      </div>



                      {/* Batch Action & Sequential 6-Panel Evaluation */}

                      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>

                        <button

                          type="button"

                          className="btn btn-primary"

                          onClick={() => handleStartSequentialEvaluation(deptKey)}

                          style={{
                            fontSize: "0.80rem",
                            padding: "6px 14px",
                            whiteSpace: "nowrap",
                            fontWeight: 700,
                            background: "linear-gradient(135deg, #1D4ED8 0%, #1E40AF 100%)",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                          }}
                          title="Evaluate all candidates in this department candidate-by-candidate across all 6 panel members"

                        >

                          ⚡ Step-by-Step 6-Panel Evaluation

                        </button>

                        <button

                          type="button"

                          className="btn btn-secondary"

                          disabled={batchSaving}

                          onClick={() => handleBatchSaveDept(deptKey)}

                          style={{ fontSize: "0.80rem", padding: "6px 14px", whiteSpace: "nowrap" }}

                        >

                          {batchSaving ? "Saving..." : `Save All ${deptKey} Marks`}

                        </button>

                      </div>

                    </div>



                    {/* Candidate Interview Conduction Table */}

                    <div className="table-wrapper" style={{ border: "none" }}>

                      <table>

                        <thead>

                          <tr>

                            <th>Applicant ID</th>

                            <th>Department ID</th>

                            <th>Name</th>

                            <th>Caste</th>

                            <th>Entrance Score</th>

                            <th style={{ width: 170 }}>Interview Marks (Max 50)</th>

                            <th>Status</th>

                            <th>Actions</th>

                          </tr>

                        </thead>

                        <tbody>

                          {deptCandidates.map((c) => {

                            const form = candidateFormState[c._id] || {};

                            const evalForm = evalFormState[c._id] || {};

                            const isSaving = savingId === c._id;

                            const currentMarks = (form.interviewMarks !== undefined && form.interviewMarks !== "" && form.interviewMarks !== null)

                              ? form.interviewMarks

                              : (evalForm.score50 !== undefined && evalForm.score50 !== null && evalForm.score50 !== ""

                                  ? evalForm.score50

                                  : (c.interviewMarks !== null && c.interviewMarks !== undefined ? c.interviewMarks : ""));

                            const evalSheets = evalForm.sheets || {};
                            const mTotals = ["pm1", "pm2", "researchDirector", "associateDean", "hod", "director"].map(k => {
                              const v = evalSheets[k]?.total ?? evalForm[k];
                              return (v !== null && v !== undefined && v !== "") ? Number(v) : null;
                            });
                            const evaluatedCount = mTotals.filter(v => v !== null).length;
                            const isAll6 = evaluatedCount === 6;
                            const isCompleted = isAll6;



                            return (

                              <tr key={c._id}>

                                <td style={{ whiteSpace: "nowrap" }}>

                                  <span className="candidate-id-badge">{c.applicantId || c.applicant_id || c.candidateId}</span>

                                </td>

                                <td style={{ whiteSpace: "nowrap" }}>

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

                                    }}

                                  >

                                    {c.dept_id || c.applicationId || c.applicantId || "—"}

                                  </span>

                                </td>

                                <td style={{ fontWeight: 600, color: "var(--text-dark)" }}>

                                  {c.name}

                                  <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontWeight: 400 }}>

                                    {c.email || "—"}

                                  </div>

                                </td>

                                <td>

                                  <CasteBadge caste={c.category || c.caste || "GENERAL"} />

                                </td>

                                <td>

                                  <span className="score-value">{c.entranceExamScore !== null && c.entranceExamScore !== undefined ? c.entranceExamScore : (c.entranceScore || "—")}</span>

                                </td>

                                <td>

                                  <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>

                                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>

                                      <span
                                        style={{
                                          fontSize: "0.95rem",
                                          fontWeight: 800,
                                          color: isCompleted ? "#166534" : "#1D4ED8",
                                          fontFamily: "ui-monospace, monospace",
                                        }}
                                      >
                                        {currentMarks !== "" && currentMarks !== null && currentMarks !== undefined ? Number(currentMarks).toFixed(2) : "—"}
                                      </span>

                                      <span style={{ fontSize: "0.80rem", fontWeight: 600, color: "#64748B" }}>
                                        / 50
                                      </span>

                                    </div>

                                    {isCompleted && (
                                      <span style={{ fontSize: "0.70rem", color: "#16A34A", fontWeight: 700 }}>
                                        ✓ 6/6 Panel Consensus
                                      </span>
                                    )}

                                  </div>

                                </td>

                                <td>

                                  <span
                                    className={`badge ${isCompleted ? "badge-eligible" : "badge-pending"}`}
                                    style={{ whiteSpace: "nowrap", padding: "4px 10px" }}
                                  >
                                    ● {isCompleted ? "Completed (6/6 Evaluated)" : `Pending (${evaluatedCount}/6 Evaluated)`}
                                  </span>

                                </td>

                                <td>

                                  <button

                                    type="button"

                                    className="btn btn-outline"

                                    onClick={() => handleOpenPanelModal(c)}

                                    style={{
                                      fontSize: "0.80rem",
                                      padding: "6px 14px",
                                      whiteSpace: "nowrap",
                                      fontWeight: 700,
                                      borderColor: isCompleted ? "#86EFAC" : "#BFDBFE",
                                      background: isCompleted ? "#F0FDF4" : "#EFF6FF",
                                      color: isCompleted ? "#166534" : "#1D4ED8",
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: 6,
                                      cursor: "pointer",
                                    }}
                                    title="Open 6-panel evaluation sheet for this candidate"

                                  >

                                    {isCompleted ? "Review / Edit (6 Members) ➔" : "Evaluate 6 Members ➔"}

                                  </button>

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



            {/* ── Next Page Navigation ──────────────────────────────────── */}

            <div className="page-nav-footer">

              <button

                className="btn-next"

                disabled={filteredCandidates.length === 0}

                onClick={() => navigate("/rankings")}

                title="Proceed to Shortlisted Candidates"

              >

                Next

                <span className="btn-next-arrow">→</span>

              </button>

            </div>

          </>

        )}

      </div>

      {/* ── 6-PANEL DETAILED INTERVIEW EVALUATION MODAL ────────────────── */}
      {activePanelModalCandidate && (() => {
        const candId = activePanelModalCandidate._id;
        const evalData = evalFormState[candId] || {};
        const sheets = evalData.sheets || {};
        const activeSheet = sheets[activePanelMemberTab] || { crit1: "", crit2: "", crit3: "", crit4: "", total: "", remarks: "" };

        const memberStatusList = EVAL_MEMBERS.map((m) => {
          const s = sheets[m.key] || {};
          const tot = parseFloat(s.total);
          const hasCrit = [s.crit1, s.crit2, s.crit3, s.crit4].some(
            (v) => v !== "" && v !== null && v !== undefined && !isNaN(parseFloat(v))
          );
          const isDone = (!isNaN(tot) && tot > 0) || hasCrit;
          return { ...m, isDone, total: isDone ? tot : null };
        });

        const completedCount = memberStatusList.filter((m) => m.isDone).length;
        const all6Done = completedCount === 6;
        const mTotals = memberStatusList.map((m) => (m.total !== null ? m.total : 0));
        const combined = all6Done ? +(mTotals.reduce((a, b) => a + b, 0)).toFixed(2) : "";
        const average = all6Done ? +(combined / 6.0).toFixed(2) : "";
        const score50 = all6Done ? +(average * 0.5).toFixed(2) : "";

        return (
          <div
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(15, 23, 42, 0.65)",
              backdropFilter: "blur(4px)",
              zIndex: 99999,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "20px",
            }}
            onClick={handleClosePanelModal}
          >
            <div
              style={{
                background: "#ffffff",
                borderRadius: "14px",
                width: "100%",
                maxWidth: "960px",
                maxHeight: "92vh",
                display: "flex",
                flexDirection: "column",
                boxShadow: "0 20px 45px rgba(0, 0, 0, 0.25)",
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
                    Interview Evaluation & Consensus Scoring (All 6 Panel Members)
                  </div>
                  <h2 style={{ margin: 0, fontSize: "1.35rem", fontWeight: 800, color: "#ffffff" }}>
                    {activePanelModalCandidate.name}
                  </h2>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 6, flexWrap: "wrap", fontSize: "0.82rem", opacity: 0.95 }}>
                    <span><b>Applicant ID:</b> {activePanelModalCandidate.applicantId || activePanelModalCandidate.candidateId}</span>
                    &bull;
                    <span><b>Dept ID:</b> {activePanelModalCandidate.dept_id || "—"}</span>
                    &bull;
                    <span><b>Department:</b> {activePanelModalCandidate.department || "—"}</span>
                    &bull;
                    <span><b>Entrance Exam:</b> {activePanelModalCandidate.entranceExamScore ?? activePanelModalCandidate.entranceScore ?? "—"}</span>
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  {currentInterviewCandidateIndex >= 0 && currentDeptInterviewCandidates.length > 0 && (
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
                        Candidate {currentInterviewCandidateIndex + 1} of {currentDeptInterviewCandidates.length}
                      </span>
                      <button
                        type="button"
                        onClick={handlePrevInterviewCandidate}
                        disabled={currentInterviewCandidateIndex <= 0 || savingEvalId}
                        style={{
                          background: "rgba(255, 255, 255, 0.15)",
                          border: "none",
                          borderRadius: "6px",
                          color: "#ffffff",
                          fontSize: "0.80rem",
                          fontWeight: 700,
                          padding: "5px 10px",
                          cursor: currentInterviewCandidateIndex <= 0 || savingEvalId ? "not-allowed" : "pointer",
                          opacity: currentInterviewCandidateIndex <= 0 ? 0.4 : 1,
                        }}
                        title="Previous Candidate"
                      >
                        ← Prev
                      </button>
                      <button
                        type="button"
                        onClick={handleNextInterviewCandidate}
                        disabled={currentInterviewCandidateIndex >= currentDeptInterviewCandidates.length - 1 || savingEvalId}
                        style={{
                          background: "rgba(255, 255, 255, 0.15)",
                          border: "none",
                          borderRadius: "6px",
                          color: "#ffffff",
                          fontSize: "0.80rem",
                          fontWeight: 700,
                          padding: "5px 10px",
                          cursor: currentInterviewCandidateIndex >= currentDeptInterviewCandidates.length - 1 || savingEvalId ? "not-allowed" : "pointer",
                          opacity: currentInterviewCandidateIndex >= currentDeptInterviewCandidates.length - 1 ? 0.4 : 1,
                        }}
                        title="Next Candidate"
                      >
                        Next ➔
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleClosePanelModal}
                    disabled={savingEvalId}
                    style={{
                      background: "rgba(255, 255, 255, 0.15)",
                      border: "none",
                      borderRadius: "8px",
                      color: "#ffffff",
                      fontSize: "1.2rem",
                      width: 34,
                      height: 34,
                      cursor: savingEvalId ? "not-allowed" : "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      marginLeft: 4,
                    }}
                    title="Close Modal"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Panel Completion Tracker Bar */}
              <div
                style={{
                  padding: "12px 24px",
                  background: all6Done ? "#F0FDF4" : "#FEF3C7",
                  borderBottom: `1.5px solid ${all6Done ? "#86EFAC" : "#FCD34D"}`,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 12,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: "1rem" }}>{all6Done ? "✓" : "⏳"}</span>
                  <span style={{ fontSize: "0.86rem", fontWeight: 700, color: all6Done ? "#166534" : "#92400E" }}>
                    {all6Done
                      ? "All 6 Panel Member Evaluations Completed!"
                      : `Panel Progress: ${completedCount} of 6 Evaluations Completed (6 required before advancing)`}
                  </span>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  <div style={{ fontSize: "0.82rem", color: "#334155" }}>
                    Combined Total: <b>{combined !== "" ? `${combined}/600` : "— / 600"}</b>
                  </div>
                  <div style={{ fontSize: "0.82rem", color: "#334155" }}>
                    Average: <b>{average !== "" ? `${average}/100` : "— / 100"}</b>
                  </div>
                  <div
                    style={{
                      fontSize: "0.88rem",
                      fontWeight: 800,
                      color: all6Done ? "#15803D" : "#64748B",
                      background: all6Done ? "#DCFCE7" : "#F1F5F9",
                      padding: "4px 12px",
                      borderRadius: 14,
                      border: `1px solid ${all6Done ? "#86EFAC" : "#CBD5E1"}`,
                    }}
                  >
                    Score (Max 50): {score50 !== "" ? `${score50} / 50` : "Pending 6/6"}
                  </div>
                </div>
              </div>

              {/* Six Panel Member Navigation Tabs */}
              <div
                style={{
                  display: "flex",
                  background: "#F8FAFC",
                  borderBottom: "1px solid #E2E8F0",
                  padding: "8px 18px 0 18px",
                  overflowX: "auto",
                  gap: 6,
                }}
              >
                {EVAL_MEMBERS.map((m, idx) => {
                  const isActive = activePanelMemberTab === m.key;
                  const stat = memberStatusList[idx];
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => {
                        setActivePanelMemberTab(m.key);
                        setPanelValidationWarning(null);
                      }}
                      style={{
                        padding: "10px 16px",
                        borderTopLeftRadius: 8,
                        borderTopRightRadius: 8,
                        border: "1px solid",
                        borderColor: isActive ? "#CBD5E1 #CBD5E1 transparent #CBD5E1" : "transparent",
                        background: isActive ? "#FFFFFF" : "transparent",
                        color: isActive ? "#0A2F7A" : "#64748B",
                        fontWeight: isActive ? 800 : 600,
                        fontSize: "0.84rem",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        whiteSpace: "nowrap",
                        marginBottom: isActive ? -1 : 0,
                        position: "relative",
                        zIndex: isActive ? 2 : 1,
                      }}
                    >
                      <span>{m.icon}</span>
                      <span>{m.label}</span>
                      <span
                        style={{
                          fontSize: "0.72rem",
                          fontWeight: 700,
                          padding: "2px 7px",
                          borderRadius: 10,
                          background: stat.isDone ? "#DCFCE7" : "#F1F5F9",
                          color: stat.isDone ? "#15803D" : "#94A3B8",
                          border: `1px solid ${stat.isDone ? "#86EFAC" : "#E2E8F0"}`,
                        }}
                      >
                        {stat.isDone ? `${stat.total}/100` : "Pending"}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Validation Warning Alert */}
              {panelValidationWarning && (
                <div
                  style={{
                    margin: "12px 24px 0 24px",
                    padding: "10px 16px",
                    background: "#FEF2F2",
                    border: "1.5px solid #FCA5A5",
                    borderRadius: 8,
                    color: "#991B1B",
                    fontSize: "0.84rem",
                    fontWeight: 700,
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <span style={{ fontSize: "1.1rem" }}>⚠️</span>
                  <span>{panelValidationWarning}</span>
                </div>
              )}

              {/* Modal Body: Active Member 4 Criteria Rubric Table */}
              <div style={{ padding: "18px 24px", overflowY: "auto", flex: 1 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                  <div>
                    <h4 style={{ margin: 0, fontSize: "1rem", fontWeight: 800, color: "#0F172A" }}>
                      Evaluation by {EVAL_MEMBERS.find((m) => m.key === activePanelMemberTab)?.fullTitle}
                    </h4>
                    <p style={{ margin: "2px 0 0 0", fontSize: "0.78rem", color: "#64748B" }}>
                      Enter marks across the statutory 4 criteria (Max 25 marks each • Total: 100 marks)
                    </p>
                  </div>

                  <div
                    style={{
                      background: activeSheet.total ? "#EFF6FF" : "#F8FAFC",
                      padding: "6px 14px",
                      borderRadius: 8,
                      border: `1.5px solid ${activeSheet.total ? "#BFDBFE" : "#CBD5E1"}`,
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <span style={{ fontSize: "0.78rem", color: "#64748B", fontWeight: 600 }}>Member Total:</span>
                    <span style={{ fontSize: "1.1rem", fontWeight: 800, color: "#1D4ED8" }}>
                      {activeSheet.total !== "" && activeSheet.total !== null && activeSheet.total !== undefined
                        ? `${activeSheet.total}`
                        : "0.0"}
                      <span style={{ fontSize: "0.80rem", color: "#64748B", fontWeight: 500 }}> / 100</span>
                    </span>
                  </div>
                </div>

                {/* 4 Criteria Table */}
                <table style={{ width: "100%", borderCollapse: "collapse", border: "1.5px solid #CBD5E1", borderRadius: 8, overflow: "hidden" }}>
                  <thead>
                    <tr style={{ background: "#F1F5F9", borderBottom: "1.5px solid #CBD5E1" }}>
                      <th style={{ width: 45, padding: "10px 8px", textAlign: "center", fontSize: "0.78rem", fontWeight: 800, color: "#1E293B" }}>#</th>
                      <th style={{ padding: "10px 14px", textAlign: "left", fontSize: "0.78rem", fontWeight: 800, color: "#1E293B" }}>Evaluation Criteria</th>
                      <th style={{ width: 100, padding: "10px", textAlign: "center", fontSize: "0.78rem", fontWeight: 800, color: "#1E293B" }}>Max Marks</th>
                      <th style={{ width: 140, padding: "10px 14px", textAlign: "center", fontSize: "0.78rem", fontWeight: 800, color: "#1E293B" }}>Marks Awarded</th>
                    </tr>
                  </thead>
                  <tbody>
                    {CRITERIA_DEFINITIONS.map((cDef) => {
                      const curVal = activeSheet[cDef.key] !== undefined && activeSheet[cDef.key] !== null ? activeSheet[cDef.key] : "";
                      return (
                        <tr key={cDef.key} style={{ borderBottom: "1px solid #E2E8F0" }}>
                          <td style={{ textAlign: "center", padding: "10px 8px", fontWeight: 700, color: "#64748B", fontSize: "0.82rem" }}>
                            {cDef.num}
                          </td>
                          <td style={{ padding: "10px 14px" }}>
                            <div style={{ fontWeight: 700, fontSize: "0.86rem", color: "#0F172A" }}>{cDef.title}</div>
                            <div style={{ fontSize: "0.74rem", color: "#64748B", marginTop: 2 }}>{cDef.subtext}</div>
                          </td>
                          <td style={{ textAlign: "center", padding: "10px", fontWeight: 700, color: "#0F172A", fontSize: "0.86rem" }}>
                            {cDef.max}
                          </td>
                          <td style={{ textAlign: "center", padding: "8px 14px" }}>
                            <input
                              type="number"
                              min="0"
                              max={cDef.max}
                              step="0.5"
                              placeholder="0 - 25"
                              value={curVal}
                              onChange={(e) => {
                                handleMemberCritChange(candId, activePanelMemberTab, cDef.key, e.target.value);
                                setPanelValidationWarning(null);
                              }}
                              style={{
                                width: 90,
                                padding: "6px 10px",
                                textAlign: "center",
                                fontWeight: 800,
                                fontSize: "0.92rem",
                                borderRadius: 6,
                                border: "1.5px solid #94A3B8",
                                color: "#0A2F7A",
                              }}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {/* Member Remarks */}
                <div style={{ marginTop: 14 }}>
                  <label style={{ display: "block", fontSize: "0.80rem", fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                    Evaluator Remarks (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="Enter evaluator observations, strengths, or recommendations..."
                    value={activeSheet.remarks || ""}
                    onChange={(e) => handleMemberCritChange(candId, activePanelMemberTab, "remarks", e.target.value)}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: 6,
                      border: "1px solid #CBD5E1",
                      fontSize: "0.82rem",
                    }}
                  />
                </div>
              </div>

              {/* Modal Footer with Strict 6-Member Validation and Auto-Advance */}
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
                  onClick={handleClosePanelModal}
                  disabled={savingEvalId}
                  style={{ padding: "9px 20px" }}
                >
                  Cancel / Close
                </button>

                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  {/* Next Panel Member Tab Button */}
                  {(() => {
                    const curMemberIdx = EVAL_MEMBERS.findIndex((m) => m.key === activePanelMemberTab);
                    const hasNextMember = curMemberIdx < EVAL_MEMBERS.length - 1;
                    if (hasNextMember) {
                      const nextMem = EVAL_MEMBERS[curMemberIdx + 1];
                      return (
                        <button
                          type="button"
                          className="btn btn-outline"
                          onClick={() => {
                            setActivePanelMemberTab(nextMem.key);
                            setPanelValidationWarning(null);
                          }}
                          style={{
                            padding: "9px 18px",
                            fontWeight: 700,
                            fontSize: "0.86rem",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                          }}
                          title={`Switch to next panel member (${nextMem.label})`}
                        >
                          Next Member ({nextMem.label}) ➔
                        </button>
                      );
                    }
                    return null;
                  })()}

                  {/* Complete All 6 & Proceed to Next Candidate */}
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleSaveAndProceedNextCandidate}
                    disabled={savingEvalId}
                    style={{
                      padding: "9px 22px",
                      fontWeight: 700,
                      fontSize: "0.88rem",
                      background: all6Done
                        ? "linear-gradient(135deg, #16A34A 0%, #15803D 100%)"
                        : "linear-gradient(135deg, #D97706 0%, #B45309 100%)",
                      borderColor: all6Done ? "#15803D" : "#B45309",
                      boxShadow: all6Done ? "0 2px 8px rgba(22, 163, 74, 0.35)" : "none",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 8,
                      cursor: savingEvalId ? "not-allowed" : "pointer",
                    }}
                    title={
                      all6Done
                        ? "Save complete 6-member evaluation and proceed to next candidate"
                        : "All 6 panel members must be completed before proceeding"
                    }
                  >
                    {savingEvalId ? (
                      <>
                        <span className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} />
                        Saving Evaluation...
                      </>
                    ) : (
                      <>
                        ✓ Complete 6 Evaluations &{" "}
                        {currentInterviewCandidateIndex < currentDeptInterviewCandidates.length - 1
                          ? "Next Candidate ➔"
                          : "Finish"}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

    </>

  );

}

