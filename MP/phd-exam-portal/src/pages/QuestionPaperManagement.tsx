import React, { useState, useMemo, useEffect, useCallback } from 'react';
import PageHeader from '../components/ui/PageHeader';
import StatusBadge from '../components/ui/StatusBadge';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import { ToastContainer } from '../components/ui/Toast';
import { useToast } from '../hooks/useToast';
import { DEPARTMENTS } from '../data/departments';
import {
  getDepartmentQuestionPapers,
  saveDepartmentQuestionPapers,
  getDepartmentQuestions,
  saveDepartmentQuestions,
  validateQuestionPaper,
  type DepartmentQuestionPaper,
  type QuestionItem,
} from '../data/mockConductionData';
import { questionPaperApi } from '../services/api';
import {
  CheckCircle2,
  Eye,
  Plus,
  Edit2,
  Trash2,
  AlertTriangle,
  FileCheck,
  Search,
  Building2,
  Sparkles,
  Calendar,
  Clock,
  RotateCcw,
  Lock,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface SessionOverviewItem {
  sessionKey: string;
  sessionLabel: string;
  slotLabel: string;
  dayName: string;
  sessionType: string;
  timeLabel: string;
  date: string;
  sessionSlotKey: string;
  paperTitle: string;
  isGenerated: boolean;
  totalQuestions: number;
  maxMarks: number;
  durationMinutes: number;
  isLocked: boolean;
  lockReason: string | null;
  departments: { departmentId: number; name: string; shortName: string; status: string }[];
  lastUpdated: string | null;
}

const DEFAULT_SESSIONS: SessionOverviewItem[] = [
  {
    sessionKey: 'SAT_FN',
    sessionLabel: 'Saturday Morning',
    slotLabel: 'Saturday FN',
    dayName: 'Saturday',
    sessionType: 'FN',
    timeLabel: '09:00 AM – 12:00 PM',
    date: '2026-09-26',
    sessionSlotKey: '2026-09-26_SaturdayFN',
    paperTitle: 'English & Analytical Assessment',
    isGenerated: true,
    totalQuestions: 50,
    maxMarks: 50,
    durationMinutes: 180,
    isLocked: false,
    lockReason: null,
    departments: [
      { departmentId: 3, name: 'Computer Science', shortName: 'CS', status: 'SCHEDULED' },
      { departmentId: 4, name: 'Electronics and Communication Engineering', shortName: 'ECE', status: 'SCHEDULED' },
      { departmentId: 7, name: 'Chemical Engineering', shortName: 'CHE', status: 'SCHEDULED' },
      { departmentId: 13, name: 'Electronics and Instrumentation Engineering', shortName: 'EIE', status: 'SCHEDULED' },
    ],
    lastUpdated: null,
  },
  {
    sessionKey: 'SAT_AN',
    sessionLabel: 'Saturday Afternoon',
    slotLabel: 'Saturday AN',
    dayName: 'Saturday',
    sessionType: 'AN',
    timeLabel: '02:00 PM – 05:00 PM',
    date: '2026-09-26',
    sessionSlotKey: '2026-09-26_SaturdayAN',
    paperTitle: 'English & Analytical Assessment',
    isGenerated: true,
    totalQuestions: 50,
    maxMarks: 50,
    durationMinutes: 180,
    isLocked: false,
    lockReason: null,
    departments: [
      { departmentId: 6, name: 'Mechanical Engineering', shortName: 'ME', status: 'SCHEDULED' },
      { departmentId: 8, name: 'Civil Engineering', shortName: 'CE', status: 'SCHEDULED' },
      { departmentId: 9, name: 'English', shortName: 'ENG', status: 'SCHEDULED' },
    ],
    lastUpdated: null,
  },
  {
    sessionKey: 'SUN_FN',
    sessionLabel: 'Sunday Morning',
    slotLabel: 'Sunday FN',
    dayName: 'Sunday',
    sessionType: 'FN',
    timeLabel: '09:00 AM – 12:00 PM',
    date: '2026-09-27',
    sessionSlotKey: '2026-09-27_SundayFN',
    paperTitle: 'English & Analytical Assessment',
    isGenerated: true,
    totalQuestions: 50,
    maxMarks: 50,
    durationMinutes: 180,
    isLocked: true,
    lockReason: 'Session examination has already commenced or concluded.',
    departments: [
      { departmentId: 2, name: 'Computer Science and Engineering', shortName: 'CSE', status: 'SCHEDULED' },
      { departmentId: 5, name: 'Electrical and Electronics Engineering', shortName: 'EEE', status: 'SCHEDULED' },
      { departmentId: 10, name: 'Mathematics', shortName: 'MATH', status: 'CONCLUDED' },
    ],
    lastUpdated: null,
  },
  {
    sessionKey: 'SUN_AN',
    sessionLabel: 'Sunday Afternoon',
    slotLabel: 'Sunday AN',
    dayName: 'Sunday',
    sessionType: 'AN',
    timeLabel: '02:00 PM – 05:00 PM',
    date: '2026-09-27',
    sessionSlotKey: '2026-09-27_SundayAN',
    paperTitle: 'English & Analytical Assessment',
    isGenerated: true,
    totalQuestions: 50,
    maxMarks: 50,
    durationMinutes: 180,
    isLocked: true,
    lockReason: 'Session examination has already commenced or concluded.',
    departments: [
      { departmentId: 1, name: 'Information Technology', shortName: 'IT', status: 'ACTIVE' },
      { departmentId: 11, name: 'Physics', shortName: 'PHY', status: 'CONCLUDED' },
      { departmentId: 12, name: 'Chemistry', shortName: 'CHEM', status: 'CONCLUDED' },
    ],
    lastUpdated: null,
  },
];

type SectionTab = 'ALL' | 'ENGLISH' | 'ANALYTICAL' | 'DISCIPLINE';

const QuestionPaperManagement: React.FC = () => {
  const { toasts, showToast, removeToast } = useToast();

  const validDepts = useMemo(() => DEPARTMENTS.filter((d) => !d.isPlaceholder), []);

  // ── Session Papers State ──────────────────────────────────────────────────
  const [sessions, setSessions] = useState<SessionOverviewItem[]>(DEFAULT_SESSIONS);
  const [viewingSession, setViewingSession] = useState<SessionOverviewItem | null>(null);
  const [sessionQuestions, setSessionQuestions] = useState<QuestionItem[]>([]);
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [sessionKeysVisible, setSessionKeysVisible] = useState(true);
  const [loadingSessionPaper, setLoadingSessionPaper] = useState(false);

  // Regeneration modal state
  const [regenerateTarget, setRegenerateTarget] = useState<SessionOverviewItem | null>(null);
  const [isRegenerating, setIsRegenerating] = useState(false);

  // Discipline Section Collapse state
  const [showDisciplineSection, setShowDisciplineSection] = useState(true);

  // Load backend session overview
  const loadSessionsOverview = useCallback(() => {
    questionPaperApi
      .getSessionsOverview()
      .then((res: any) => {
        if (res && res.success && Array.isArray(res.data) && res.data.length === 4) {
          setSessions(res.data);
        }
      })
      .catch(() => {
        // Fall back gracefully to DEFAULT_SESSIONS
      });
  }, []);

  useEffect(() => {
    loadSessionsOverview();
  }, [loadSessionsOverview]);

  // Handle viewing session paper
  const handleViewSessionPaper = async (session: SessionOverviewItem) => {
    setViewingSession(session);
    setLoadingSessionPaper(true);
    setSessionModalOpen(true);

    try {
      const res: any = await questionPaperApi.getSessionPaper(session.sessionSlotKey);
      if (res && res.success && res.data && Array.isArray(res.data.questions)) {
        setSessionQuestions(res.data.questions);
      } else {
        // Client fallback: load 50 questions (25 English + 25 Analytical)
        const baseQs = getDepartmentQuestions(1).slice(0, 50);
        setSessionQuestions(baseQs);
      }
    } catch {
      const baseQs = getDepartmentQuestions(1).slice(0, 50);
      setSessionQuestions(baseQs);
    } finally {
      setLoadingSessionPaper(false);
    }
  };

  // Handle generating session paper
  const handleGenerateSessionPaper = async (session: SessionOverviewItem) => {
    try {
      const res: any = await questionPaperApi.generateSessionPaper(session.sessionSlotKey);
      if (res && res.success) {
        showToast(`Question paper generated for ${session.sessionLabel}.`, 'success');
        loadSessionsOverview();
      } else {
        showToast(res?.error || 'Failed to generate question paper.', 'error');
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed to generate question paper.', 'error');
    }
  };

  // Handle confirmed regeneration
  const handleConfirmRegenerate = async () => {
    if (!regenerateTarget) return;
    setIsRegenerating(true);
    try {
      const res: any = await questionPaperApi.regenerateSessionPaper(regenerateTarget.sessionSlotKey);
      if (res && res.success) {
        showToast(
          `Question paper for ${regenerateTarget.sessionLabel} regenerated with randomized question order.`,
          'success'
        );
        setRegenerateTarget(null);
        loadSessionsOverview();
      } else {
        showToast(res?.error || 'Failed to regenerate question paper.', 'error');
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed to regenerate question paper.', 'error');
    } finally {
      setIsRegenerating(false);
    }
  };

  // ── Discipline Question Papers State ──────────────────────────────────────
  const [papers, setPapers] = useState<DepartmentQuestionPaper[]>(() =>
    getDepartmentQuestionPapers()
  );
  const [selectedDeptId, setSelectedDeptId] = useState<number>(1);
  const [activeSectionTab, setActiveSectionTab] = useState<SectionTab>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [questions, setQuestions] = useState<QuestionItem[]>(() =>
    getDepartmentQuestions(1)
  );

  const currentPaper = useMemo(
    () => papers.find((p) => p.departmentId === selectedDeptId) || papers[0],
    [papers, selectedDeptId]
  );

  const currentDeptInfo = useMemo(
    () => validDepts.find((d) => d.id === selectedDeptId) || validDepts[0],
    [validDepts, selectedDeptId]
  );

  // Discipline Modals state
  const [showAddEditModal, setShowAddEditModal] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<QuestionItem | null>(null);
  const [formData, setFormData] = useState<{
    questionText: string;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
    correctAnswer: 'A' | 'B' | 'C' | 'D';
    marks: number;
    subSection: 'ENGLISH' | 'ANALYTICAL' | 'DISCIPLINE';
  }>({
    questionText: '',
    optionA: '',
    optionB: '',
    optionC: '',
    optionD: '',
    correctAnswer: 'A',
    marks: 1,
    subSection: 'ENGLISH',
  });

  const [viewQuestion, setViewQuestion] = useState<QuestionItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<QuestionItem | null>(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [previewShowKeys, setPreviewShowKeys] = useState(true);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [showValidationErrorModal, setShowValidationErrorModal] = useState(false);
  const [draftWarningTargetAction, setDraftWarningTargetAction] = useState<(() => void) | null>(null);
  const [showDraftWarningModal, setShowDraftWarningModal] = useState(false);

  const sectionCounts = useMemo(() => {
    const english = questions.filter(
      (q) => q.subSection === 'ENGLISH' || (q.section === 'SECTION_A' && (q.questionNumber || 0) <= 25)
    ).length;
    const analytical = questions.filter(
      (q) =>
        q.subSection === 'ANALYTICAL' ||
        (q.section === 'SECTION_A' && (q.questionNumber || 0) > 25 && (q.questionNumber || 0) <= 50)
    ).length;
    const discipline = questions.filter(
      (q) => q.section === 'SECTION_B' || (q.questionNumber || 0) > 50
    ).length;
    return { english, analytical, discipline, total: questions.length };
  }, [questions]);

  const handleDepartmentChange = (deptId: number) => {
    setSelectedDeptId(deptId);
    setSearchQuery('');
    setValidationErrors([]);
    const qList = getDepartmentQuestions(deptId);
    setQuestions(qList);
  };

  const filteredQuestions = useMemo(() => {
    let result = questions;

    if (activeSectionTab === 'ENGLISH') {
      result = result.filter(
        (q) => q.subSection === 'ENGLISH' || (q.section === 'SECTION_A' && (q.questionNumber || 0) <= 25)
      );
    } else if (activeSectionTab === 'ANALYTICAL') {
      result = result.filter(
        (q) =>
          q.subSection === 'ANALYTICAL' ||
          (q.section === 'SECTION_A' && (q.questionNumber || 0) > 25 && (q.questionNumber || 0) <= 50)
      );
    } else if (activeSectionTab === 'DISCIPLINE') {
      result = result.filter((q) => q.section === 'SECTION_B' || (q.questionNumber || 0) > 50);
    }

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (q) =>
          q.questionText.toLowerCase().includes(query) ||
          q.optionA.toLowerCase().includes(query) ||
          q.optionB.toLowerCase().includes(query) ||
          q.optionC.toLowerCase().includes(query) ||
          q.optionD.toLowerCase().includes(query)
      );
    }

    return result;
  }, [questions, activeSectionTab, searchQuery]);

  const prepareModification = (action: () => void) => {
    if (currentPaper.status === 'Ready') {
      setDraftWarningTargetAction(() => action);
      setShowDraftWarningModal(true);
    } else {
      action();
    }
  };

  const confirmDraftConversionAndProceed = () => {
    setShowDraftWarningModal(false);
    const updatedPapers = papers.map((p) =>
      p.departmentId === selectedDeptId ? { ...p, status: 'Draft' as const } : p
    );
    setPapers(updatedPapers);
    saveDepartmentQuestionPapers(updatedPapers);
    if (draftWarningTargetAction) {
      draftWarningTargetAction();
      setDraftWarningTargetAction(null);
    }
  };

  const handleOpenAddModal = () => {
    prepareModification(() => {
      setEditingQuestion(null);
      const defaultSub =
        activeSectionTab === 'ENGLISH'
          ? 'ENGLISH'
          : activeSectionTab === 'ANALYTICAL'
          ? 'ANALYTICAL'
          : 'DISCIPLINE';
      setFormData({
        questionText: '',
        optionA: '',
        optionB: '',
        optionC: '',
        optionD: '',
        correctAnswer: 'A',
        marks: defaultSub === 'DISCIPLINE' ? 2 : 1,
        subSection: defaultSub,
      });
      setShowAddEditModal(true);
    });
  };

  const handleOpenEditModal = (q: QuestionItem) => {
    prepareModification(() => {
      setEditingQuestion(q);
      const inferredSub =
        q.subSection ||
        (q.section === 'SECTION_B' || (q.questionNumber || 0) > 50
          ? 'DISCIPLINE'
          : (q.questionNumber || 0) <= 25
          ? 'ENGLISH'
          : 'ANALYTICAL');
      setFormData({
        questionText: q.questionText,
        optionA: q.optionA,
        optionB: q.optionB,
        optionC: q.optionC,
        optionD: q.optionD,
        correctAnswer: q.correctAnswer,
        marks: q.marks,
        subSection: inferredSub,
      });
      setShowAddEditModal(true);
    });
  };

  const handleSaveQuestion = () => {
    if (
      !formData.questionText.trim() ||
      !formData.optionA.trim() ||
      !formData.optionB.trim() ||
      !formData.optionC.trim() ||
      !formData.optionD.trim()
    ) {
      showToast('Please fill in all question fields and options.', 'warning');
      return;
    }

    let updatedQuestions: QuestionItem[];
    const isSectionB = formData.subSection === 'DISCIPLINE' || Number(formData.marks) === 2;

    if (editingQuestion) {
      updatedQuestions = questions.map((q) =>
        q.id === editingQuestion.id
          ? {
              ...q,
              questionText: formData.questionText.trim(),
              optionA: formData.optionA.trim(),
              optionB: formData.optionB.trim(),
              optionC: formData.optionC.trim(),
              optionD: formData.optionD.trim(),
              correctAnswer: formData.correctAnswer,
              marks: Number(formData.marks) || (isSectionB ? 2 : 1),
              section: isSectionB ? 'SECTION_B' : 'SECTION_A',
              subSection: formData.subSection,
              sectionName: isSectionB ? 'Discipline-Specific' : 'English & Analytical Skills',
            }
          : q
      );
      showToast('Question updated successfully.', 'success');
    } else {
      const newQuestion: QuestionItem = {
        id: Date.now(),
        questionNumber: questions.length + 1,
        questionText: formData.questionText.trim(),
        optionA: formData.optionA.trim(),
        optionB: formData.optionB.trim(),
        optionC: formData.optionC.trim(),
        optionD: formData.optionD.trim(),
        correctAnswer: formData.correctAnswer,
        marks: Number(formData.marks) || (isSectionB ? 2 : 1),
        section: isSectionB ? 'SECTION_B' : 'SECTION_A',
        subSection: formData.subSection,
        sectionName: isSectionB ? 'Discipline-Specific' : 'English & Analytical Skills',
        status: 'Active',
      };
      updatedQuestions = [...questions, newQuestion];
      showToast('Question added successfully.', 'success');
    }

    setQuestions(updatedQuestions);
    saveDepartmentQuestions(selectedDeptId, updatedQuestions);
    setPapers(getDepartmentQuestionPapers());
    setShowAddEditModal(false);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;

    prepareModification(() => {
      const updatedQuestions = questions.filter((q) => q.id !== deleteTarget.id);
      setQuestions(updatedQuestions);
      saveDepartmentQuestions(selectedDeptId, updatedQuestions);
      setPapers(getDepartmentQuestionPapers());
      setDeleteTarget(null);
      showToast('Question deleted successfully.', 'info');
    });
  };

  const handleMarkAsReady = () => {
    const { isValid, errors } = validateQuestionPaper(selectedDeptId);

    if (!isValid) {
      setValidationErrors(errors);
      setShowValidationErrorModal(true);
      return;
    }

    const updatedPapers = papers.map((p) =>
      p.departmentId === selectedDeptId
        ? { ...p, status: 'Ready' as const, lastUpdated: new Date().toLocaleDateString('en-GB') }
        : p
    );
    setPapers(updatedPapers);
    saveDepartmentQuestionPapers(updatedPapers);
    showToast(`Question Paper for ${currentPaper.departmentName} marked as ready.`, 'success');
  };

  return (
    <div className="p-6 lg:p-8 max-w-screen-xl select-none space-y-7">
      <PageHeader
        title="Question Paper Management"
        subtitle="Institutional examination session papers and discipline-specific assessment sets."
        breadcrumb="Question Papers"
        showBack={true}
        backTo="/admin/dashboard"
      />

      {/* ── 1. FOUR EXAMINATION SESSIONS ───────────────────────────────────── */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-gray-900 tracking-tight flex items-center gap-2">
              <Calendar size={18} className="text-blue-600" />
              Examination Sessions
            </h2>
          </div>
        </div>

        {/* 2-column desktop, 1-column mobile grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sessions.map((session) => (
            <div
              key={session.sessionKey}
              className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm hover:shadow transition-shadow flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                {/* Header: Title and Assessment Type */}
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-navy-950 tracking-tight">
                      {session.sessionLabel}
                    </h3>
                    <p className="text-xs font-semibold text-blue-700 mt-0.5">
                      {session.paperTitle}
                    </p>
                  </div>
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border shrink-0 ${
                      session.isGenerated
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {session.isGenerated ? 'Paper Ready' : 'Pending Generation'}
                  </span>
                </div>

                {/* Session Details */}
                <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-gray-100">
                  <div className="flex items-center gap-1.5 text-gray-600">
                    <Clock size={14} className="text-gray-400 shrink-0" />
                    <span>{session.timeLabel}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-gray-600">
                    <Calendar size={14} className="text-gray-400 shrink-0" />
                    <span>{session.date}</span>
                  </div>
                </div>

                {/* Quota metadata */}
                <div className="p-2.5 bg-gray-50 rounded-lg border border-gray-100 flex items-center justify-between text-xs">
                  <span className="text-gray-600 font-medium">Session Quota:</span>
                  <span className="font-mono font-semibold text-navy-900">
                    {session.totalQuestions} MCQs · {session.maxMarks} Marks
                  </span>
                </div>

                {/* Assigned Disciplines */}
                {session.departments && session.departments.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 block">
                      Assigned Disciplines:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {session.departments.map((dept) => (
                        <span
                          key={dept.shortName}
                          className="text-[11px] font-mono font-semibold px-2 py-0.5 bg-navy-50 text-navy-800 rounded border border-navy-100"
                        >
                          {dept.shortName}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="pt-2 border-t border-gray-100 flex items-center justify-between gap-2 flex-wrap">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Eye}
                  onClick={() => handleViewSessionPaper(session)}
                >
                  View Question Paper
                </Button>

                {session.isGenerated ? (
                  session.isLocked ? (
                    <span
                      className="text-xs text-gray-500 flex items-center gap-1.5 font-medium px-2 py-1 bg-gray-100 rounded border border-gray-200"
                      title={session.lockReason || 'Session paper cannot be regenerated as the exam is active or concluded.'}
                    >
                      <Lock size={12} className="text-gray-400" />
                      In Use (Locked)
                    </span>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={RotateCcw}
                      onClick={() => setRegenerateTarget(session)}
                    >
                      Regenerate Paper
                    </Button>
                  )
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    icon={Plus}
                    onClick={() => handleGenerateSessionPaper(session)}
                  >
                    Generate Paper
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ── 2. DISCIPLINE-SPECIFIC QUESTION PAPERS SECTION ──────────────────── */}
      <section className="space-y-4 pt-2">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-gray-900 tracking-tight flex items-center gap-2">
              <Building2 size={18} className="text-indigo-600" />
              Discipline-Specific Question Papers (Section B)
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              50 subject-specific MCQs @ 2 Marks each (100 Marks) for each of the 13 Ph.D. departments.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowDisciplineSection(!showDisciplineSection)}
            className="text-xs text-gray-600 hover:text-navy-900 flex items-center gap-1 font-semibold px-2.5 py-1 rounded border border-gray-200 bg-white"
          >
            {showDisciplineSection ? (
              <>
                <ChevronUp size={14} /> Collapse
              </>
            ) : (
              <>
                <ChevronDown size={14} /> Expand
              </>
            )}
          </button>
        </div>

        {showDisciplineSection && (
          <div className="space-y-4">
            {/* Discipline Selector Header Card */}
            <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm space-y-4">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div>
                  <span className="text-[10px] font-mono text-gray-400 uppercase tracking-widest block mb-0.5">
                    Discipline Selection
                  </span>
                  <h3 className="text-base font-bold text-navy-950 tracking-tight">
                    {currentDeptInfo.name} ({currentDeptInfo.shortName})
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Ph.D. Entrance Examination — 100 MCQs | 150 Marks | 3 Hours
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 w-full md:w-auto">
                  <div className="w-full sm:w-72">
                    <label className="text-[11px] font-medium text-gray-600 uppercase tracking-wider block mb-1">
                      Select Discipline:
                    </label>
                    <select
                      value={selectedDeptId}
                      onChange={(e) => handleDepartmentChange(Number(e.target.value))}
                      className="w-full text-xs font-semibold bg-gray-50 text-gray-900 border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    >
                      {validDepts.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.shortName})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-2 pt-5 sm:pt-0 shrink-0">
                    <StatusBadge status={currentPaper.status === 'Ready' ? 'Ready' : 'Draft'} />
                    <span className="text-xs font-mono bg-gray-100 border border-gray-200 text-gray-700 px-3 py-1.5 rounded">
                      {questions.length} Questions | {currentPaper.maxMarks} Marks
                    </span>
                  </div>
                </div>
              </div>

              {/* Assessment Section Tabs */}
              <div className="flex items-center gap-2 pt-2 border-t border-gray-100 overflow-x-auto text-xs">
                <button
                  type="button"
                  onClick={() => setActiveSectionTab('ALL')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors shrink-0 ${
                    activeSectionTab === 'ALL'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-gray-100 text-gray-700 hover:text-gray-950'
                  }`}
                >
                  All Questions ({sectionCounts.total})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSectionTab('ENGLISH')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors shrink-0 ${
                    activeSectionTab === 'ENGLISH'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-gray-100 text-gray-700 hover:text-gray-950'
                  }`}
                >
                  Section A: English Assessment ({sectionCounts.english} MCQs · 1M)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSectionTab('ANALYTICAL')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors shrink-0 ${
                    activeSectionTab === 'ANALYTICAL'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-gray-100 text-gray-700 hover:text-gray-950'
                  }`}
                >
                  Section A: Analytical Assessment ({sectionCounts.analytical} MCQs · 1M)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSectionTab('DISCIPLINE')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors shrink-0 ${
                    activeSectionTab === 'DISCIPLINE'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-gray-100 text-gray-700 hover:text-gray-950'
                  }`}
                >
                  Section B: {currentDeptInfo.shortName} Discipline ({sectionCounts.discipline} MCQs · 2M)
                </button>
              </div>
            </div>

            {/* Questions Table */}
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
              <div className="p-4 border-b border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gray-50/50">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
                  <div className="relative flex-1 max-w-md">
                    <Search className="absolute left-3 top-2.5 text-gray-400" size={16} />
                    <input
                      type="text"
                      placeholder="Search question text or options..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="input-field pl-9 py-1.5 text-xs bg-white"
                    />
                  </div>
                  <span className="text-xs text-gray-500 font-mono">
                    Showing {filteredQuestions.length} of {questions.length} questions
                  </span>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={Eye}
                    onClick={() => setShowPreviewModal(true)}
                  >
                    Preview Question Paper
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    icon={Plus}
                    onClick={handleOpenAddModal}
                  >
                    Add Question
                  </Button>
                  {currentPaper.status !== 'Ready' ? (
                    <Button
                      variant="success"
                      size="sm"
                      icon={FileCheck}
                      onClick={handleMarkAsReady}
                    >
                      Mark as Ready
                    </Button>
                  ) : (
                    <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg flex items-center gap-1.5">
                      <CheckCircle2 size={16} className="text-emerald-600" />
                      Ready
                    </span>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="table-header border-b border-gray-200 bg-gray-50 text-gray-600">
                      <th className="px-3 py-3 text-left w-12">Q.No</th>
                      <th className="px-3 py-3 text-left w-24">Section</th>
                      <th className="px-4 py-3 text-left min-w-[280px]">Question Text</th>
                      <th className="px-3 py-3 text-left min-w-[130px]">Option A</th>
                      <th className="px-3 py-3 text-left min-w-[130px]">Option B</th>
                      <th className="px-3 py-3 text-left min-w-[130px]">Option C</th>
                      <th className="px-3 py-3 text-left min-w-[130px]">Option D</th>
                      <th className="px-3 py-3 text-center w-20">Key</th>
                      <th className="px-3 py-3 text-center w-16">Marks</th>
                      <th className="px-3 py-3 text-center w-[120px]">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredQuestions.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="px-6 py-12 text-center text-gray-500">
                          <p className="text-sm font-medium">No questions found matching your filter.</p>
                          <p className="text-xs text-gray-400 mt-1">
                            Click "+ Add Question" to add new questions to this section.
                          </p>
                        </td>
                      </tr>
                    ) : (
                      filteredQuestions.map((q) => {
                        const isEnglish =
                          q.subSection === 'ENGLISH' ||
                          (q.section === 'SECTION_A' && (q.questionNumber || 0) <= 25);
                        const isAnalytical =
                          q.subSection === 'ANALYTICAL' ||
                          (q.section === 'SECTION_A' && (q.questionNumber || 0) > 25 && (q.questionNumber || 0) <= 50);

                        const sectionBadgeClass = isEnglish
                          ? 'bg-blue-50 text-blue-800 border-blue-200'
                          : isAnalytical
                          ? 'bg-purple-50 text-purple-800 border-purple-200'
                          : 'bg-emerald-50 text-emerald-800 border-emerald-200';

                        const sectionLabel = isEnglish
                          ? 'English'
                          : isAnalytical
                          ? 'Analytical'
                          : 'Discipline';

                        return (
                          <tr key={q.id} className="hover:bg-gray-50/70 transition-colors">
                            <td className="px-3 py-3 font-mono font-bold text-navy-900 text-center">
                              Q{q.questionNumber}
                            </td>
                            <td className="px-3 py-3">
                              <span
                                className={`text-[10px] font-semibold px-2 py-0.5 rounded border inline-block ${sectionBadgeClass}`}
                              >
                                {sectionLabel}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-medium text-gray-900 leading-snug">
                              <p className="line-clamp-2">{q.questionText}</p>
                            </td>
                            <td className="px-3 py-3 text-gray-600 truncate max-w-[140px]">{q.optionA}</td>
                            <td className="px-3 py-3 text-gray-600 truncate max-w-[140px]">{q.optionB}</td>
                            <td className="px-3 py-3 text-gray-600 truncate max-w-[140px]">{q.optionC}</td>
                            <td className="px-3 py-3 text-gray-600 truncate max-w-[140px]">{q.optionD}</td>
                            <td className="px-3 py-3 text-center">
                              <span className="font-mono font-bold text-xs bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
                                {q.correctAnswer}
                              </span>
                            </td>
                            <td className="px-3 py-3 font-mono text-center font-bold text-navy-800">
                              {q.marks}M
                            </td>
                            <td className="px-3 py-3 text-center">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setViewQuestion(q)}
                                  className="p-1 text-gray-500 hover:text-navy-900 rounded hover:bg-gray-100"
                                  title="Inspect Question"
                                >
                                  <Eye size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditModal(q)}
                                  className="p-1 text-gray-500 hover:text-blue-700 rounded hover:bg-gray-100"
                                  title="Edit Question"
                                >
                                  <Edit2 size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(q)}
                                  className="p-1 text-gray-500 hover:text-red-700 rounded hover:bg-gray-100"
                                  title="Delete Question"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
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
        )}
      </section>

      {/* ── 3. SESSION QUESTION PAPER MODAL ─────────────────────────────────── */}
      {sessionModalOpen && viewingSession && (
        <Modal
          isOpen={sessionModalOpen}
          onClose={() => setSessionModalOpen(false)}
          title={`${viewingSession.sessionLabel} — ${viewingSession.paperTitle}`}
          width="xl"
        >
          <div className="space-y-4 max-h-[72vh] overflow-y-auto pr-2 text-xs">
            {/* Header info */}
            <div className="p-4 bg-gray-50 rounded-lg border border-gray-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-mono text-blue-700 uppercase tracking-wider block font-bold">
                  Shared Session Paper ({viewingSession.slotLabel})
                </span>
                <p className="text-xs text-gray-600 mt-0.5">
                  Reused for all candidates assigned to this session. Randomized question order sealed.
                </p>
              </div>
              <div className="flex items-center gap-4 font-mono text-gray-700 text-xs">
                <span>{sessionQuestions.length} Questions</span>
                <span>50 Marks</span>
                <span>180 Mins</span>
              </div>
            </div>

            {/* Answer key toggle */}
            <div className="flex items-center justify-between bg-white border border-gray-200 rounded-lg p-2.5">
              <span className="text-gray-600 font-medium">Administrative Key Inspection Mode:</span>
              <label className="flex items-center gap-2 cursor-pointer font-semibold text-navy-900">
                <input
                  type="checkbox"
                  checked={sessionKeysVisible}
                  onChange={(e) => setSessionKeysVisible(e.target.checked)}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <span>Highlight Answer Keys</span>
              </label>
            </div>

            {loadingSessionPaper ? (
              <div className="p-12 text-center text-gray-500">
                <p>Loading session question paper...</p>
              </div>
            ) : sessionQuestions.length === 0 ? (
              <div className="p-12 text-center text-gray-500">
                <p>No questions found for this session paper.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {sessionQuestions.map((q, idx) => {
                  const isEnglish =
                    q.subSection === 'ENGLISH' ||
                    (q.section === 'SECTION_A' && (q.questionNumber || 0) <= 25);

                  return (
                    <div
                      key={q.id || idx}
                      className="p-3.5 bg-gray-50/70 rounded-lg border border-gray-200 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-semibold text-navy-950 leading-relaxed">
                          Q{idx + 1}. {q.questionText}
                        </p>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                              isEnglish
                                ? 'bg-blue-50 text-blue-800 border-blue-200'
                                : 'bg-purple-50 text-purple-800 border-purple-200'
                            }`}
                          >
                            {isEnglish ? 'English' : 'Analytical'}
                          </span>
                          <span className="text-[10px] font-mono font-semibold text-navy-700 bg-navy-100 px-2 py-0.5 rounded">
                            {q.marks || 1}M
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 font-sans text-gray-700">
                        {(['A', 'B', 'C', 'D'] as const).map((letter) => {
                          const optKey = `option${letter}` as keyof QuestionItem;
                          const optVal = q[optKey] as string;
                          const isCorrect = q.correctAnswer === letter;
                          const highlight = sessionKeysVisible && isCorrect;

                          return (
                            <div
                              key={letter}
                              className={`p-2 rounded border text-xs flex items-center justify-between ${
                                highlight
                                  ? 'bg-emerald-50 border-emerald-300 font-semibold text-emerald-950'
                                  : 'bg-white border-gray-200'
                              }`}
                            >
                              <span>
                                <strong>({letter})</strong> {optVal}
                              </span>
                              {highlight && <span className="text-emerald-700 font-bold ml-1">✓</span>}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex justify-end pt-3 border-t border-gray-100">
              <Button variant="primary" size="sm" onClick={() => setSessionModalOpen(false)}>
                Close Preview
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* ── 4. REGENERATE CONFIRMATION MODAL ─────────────────────────────────── */}
      {regenerateTarget && (
        <Modal
          isOpen={!!regenerateTarget}
          onClose={() => setRegenerateTarget(null)}
          title="Regenerate Session Question Paper?"
          width="sm"
        >
          <div className="space-y-4 text-xs">
            <div className="flex items-start gap-3 p-3.5 bg-amber-50 text-amber-900 rounded-lg border border-amber-200">
              <AlertTriangle className="shrink-0 text-amber-600 mt-0.5" size={20} />
              <div>
                <p className="font-bold">
                  Regenerate paper for {regenerateTarget.sessionLabel}?
                </p>
                <p className="mt-1 text-amber-800 leading-relaxed">
                  This will sample a fresh randomized question set and sequence from the Section A bank. All candidates scheduled in this session will receive the newly generated set.
                </p>
              </div>
            </div>

            <div className="p-3 bg-gray-50 rounded border text-gray-600">
              <span>Session: <strong>{regenerateTarget.sessionLabel} ({regenerateTarget.slotLabel})</strong></span>
              <br />
              <span>Assessment: <strong>{regenerateTarget.paperTitle} (50 MCQs)</strong></span>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setRegenerateTarget(null)}
                disabled={isRegenerating}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleConfirmRegenerate}
                disabled={isRegenerating}
              >
                {isRegenerating ? 'Regenerating...' : 'Confirm & Regenerate'}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* ── 5. ADD / EDIT QUESTION MODAL ────────────────────────────────────── */}
      {showAddEditModal && (
        <Modal
          isOpen={showAddEditModal}
          onClose={() => setShowAddEditModal(false)}
          title={editingQuestion ? `Edit Question Q${editingQuestion.questionNumber}` : 'Add New Question'}
          width="md"
        >
          <div className="space-y-4 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-gray-700 uppercase tracking-wider mb-1">
                Assessment Category
              </label>
              <select
                value={formData.subSection}
                onChange={(e) => {
                  const sub = e.target.value as 'ENGLISH' | 'ANALYTICAL' | 'DISCIPLINE';
                  setFormData({
                    ...formData,
                    subSection: sub,
                    marks: sub === 'DISCIPLINE' ? 2 : 1,
                  });
                }}
                className="input-field text-xs"
              >
                <option value="ENGLISH">Section A: English Assessment (1 Mark)</option>
                <option value="ANALYTICAL">Section A: Analytical Assessment (1 Mark)</option>
                <option value="DISCIPLINE">
                  Section B: Discipline-Specific ({currentDeptInfo.shortName}) (2 Marks)
                </option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-gray-700 uppercase tracking-wider mb-1">
                Question Text *
              </label>
              <textarea
                value={formData.questionText}
                onChange={(e) => setFormData({ ...formData, questionText: e.target.value })}
                rows={3}
                placeholder="Enter complete academic question text..."
                className="input-field text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 uppercase tracking-wider mb-1">
                  Option (A) *
                </label>
                <input
                  type="text"
                  value={formData.optionA}
                  onChange={(e) => setFormData({ ...formData, optionA: e.target.value })}
                  placeholder="Option A statement"
                  className="input-field text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-700 uppercase tracking-wider mb-1">
                  Option (B) *
                </label>
                <input
                  type="text"
                  value={formData.optionB}
                  onChange={(e) => setFormData({ ...formData, optionB: e.target.value })}
                  placeholder="Option B statement"
                  className="input-field text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-700 uppercase tracking-wider mb-1">
                  Option (C) *
                </label>
                <input
                  type="text"
                  value={formData.optionC}
                  onChange={(e) => setFormData({ ...formData, optionC: e.target.value })}
                  placeholder="Option C statement"
                  className="input-field text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-700 uppercase tracking-wider mb-1">
                  Option (D) *
                </label>
                <input
                  type="text"
                  value={formData.optionD}
                  onChange={(e) => setFormData({ ...formData, optionD: e.target.value })}
                  placeholder="Option D statement"
                  className="input-field text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 uppercase tracking-wider mb-1">
                  Correct Answer Key *
                </label>
                <select
                  value={formData.correctAnswer}
                  onChange={(e) =>
                    setFormData({ ...formData, correctAnswer: e.target.value as 'A' | 'B' | 'C' | 'D' })
                  }
                  className="input-field text-xs font-mono font-bold"
                >
                  <option value="A">Option A</option>
                  <option value="B">Option B</option>
                  <option value="C">Option C</option>
                  <option value="D">Option D</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-700 uppercase tracking-wider mb-1">
                  Marks Allotment *
                </label>
                <select
                  value={formData.marks}
                  onChange={(e) => setFormData({ ...formData, marks: Number(e.target.value) })}
                  className="input-field text-xs font-mono font-bold"
                >
                  <option value={1}>1 Mark (Section A)</option>
                  <option value={2}>2 Marks (Section B)</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-4 border-t border-gray-100">
              <Button variant="ghost" size="sm" onClick={() => setShowAddEditModal(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={handleSaveQuestion}>
                {editingQuestion ? 'Update Question' : 'Save Question'}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* ── 6. VIEW QUESTION DETAILS MODAL ──────────────────────────────────── */}
      {viewQuestion && (
        <Modal
          isOpen={!!viewQuestion}
          onClose={() => setViewQuestion(null)}
          title={`Question Q${viewQuestion.questionNumber} Inspection`}
          width="md"
        >
          <div className="space-y-4">
            <div className="p-3.5 bg-gray-50 rounded-lg border border-gray-200">
              <span className="text-[10px] font-mono uppercase tracking-wider text-gray-500 block mb-1">
                Question Statement
              </span>
              <p className="text-sm font-semibold text-navy-950 leading-relaxed">
                {viewQuestion.questionText}
              </p>
            </div>

            <div className="space-y-2 text-xs">
              <div
                className={`p-2.5 rounded border ${
                  viewQuestion.correctAnswer === 'A'
                    ? 'bg-emerald-50 border-emerald-300 font-semibold text-emerald-950'
                    : 'bg-gray-50 border-gray-200 text-gray-700'
                }`}
              >
                <strong>(A)</strong> {viewQuestion.optionA} {viewQuestion.correctAnswer === 'A' && '✓ (Correct Key)'}
              </div>
              <div
                className={`p-2.5 rounded border ${
                  viewQuestion.correctAnswer === 'B'
                    ? 'bg-emerald-50 border-emerald-300 font-semibold text-emerald-950'
                    : 'bg-gray-50 border-gray-200 text-gray-700'
                }`}
              >
                <strong>(B)</strong> {viewQuestion.optionB} {viewQuestion.correctAnswer === 'B' && '✓ (Correct Key)'}
              </div>
              <div
                className={`p-2.5 rounded border ${
                  viewQuestion.correctAnswer === 'C'
                    ? 'bg-emerald-50 border-emerald-300 font-semibold text-emerald-950'
                    : 'bg-gray-50 border-gray-200 text-gray-700'
                }`}
              >
                <strong>(C)</strong> {viewQuestion.optionC} {viewQuestion.correctAnswer === 'C' && '✓ (Correct Key)'}
              </div>
              <div
                className={`p-2.5 rounded border ${
                  viewQuestion.correctAnswer === 'D'
                    ? 'bg-emerald-50 border-emerald-300 font-semibold text-emerald-950'
                    : 'bg-gray-50 border-gray-200 text-gray-700'
                }`}
              >
                <strong>(D)</strong> {viewQuestion.optionD} {viewQuestion.correctAnswer === 'D' && '✓ (Correct Key)'}
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-gray-100 text-xs font-mono">
              <span className="text-gray-500">
                Marks: <strong className="text-navy-900">{viewQuestion.marks} Mark{viewQuestion.marks > 1 ? 's' : ''}</strong>
              </span>
              <span className="text-gray-500">
                Category:{' '}
                <strong className="text-blue-700">
                  {viewQuestion.subSection || (viewQuestion.marks === 1 ? 'Section A' : 'Section B')}
                </strong>
              </span>
            </div>

            <div className="flex justify-end pt-2">
              <Button variant="primary" size="sm" onClick={() => setViewQuestion(null)}>
                Close
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* ── 7. CONFIRM DELETE MODAL ─────────────────────────────────────────── */}
      {deleteTarget && (
        <Modal
          isOpen={!!deleteTarget}
          onClose={() => setDeleteTarget(null)}
          title="Delete Question?"
          width="sm"
        >
          <div className="space-y-4">
            <div className="flex items-start gap-3 p-3.5 bg-red-50 text-red-900 rounded-lg border border-red-200">
              <AlertTriangle className="shrink-0 text-red-600 mt-0.5" size={20} />
              <div className="text-xs">
                <p className="font-bold">This question will be removed from the current paper.</p>
                <p className="mt-1 text-red-700">
                  Remaining questions will be automatically re-sequenced. Paper will return to Draft status until re-sealed.
                </p>
              </div>
            </div>

            <div className="p-3 bg-gray-50 rounded border text-xs italic text-gray-800 line-clamp-2">
              "{deleteTarget.questionText}"
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(null)}>
                Cancel
              </Button>
              <Button variant="danger" size="sm" onClick={handleConfirmDelete}>
                Delete Question
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* ── 8. DRAFT WARNING MODAL ──────────────────────────────────────────── */}
      <Modal
        isOpen={showDraftWarningModal}
        onClose={() => setShowDraftWarningModal(false)}
        title="Question Paper Status Change"
        width="sm"
      >
        <div className="space-y-4 text-xs">
          <div className="p-3.5 bg-amber-50 text-amber-900 rounded-lg border border-amber-200 flex items-start gap-3">
            <AlertTriangle size={20} className="text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Editing this paper will revert its status to Draft.</p>
              <p className="mt-1 text-amber-800 leading-relaxed">
                After saving your edits, you will need to re-validate and click "Mark as Ready" before exam conduction sessions can open.
              </p>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" size="sm" onClick={() => setShowDraftWarningModal(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={confirmDraftConversionAndProceed}>
              Continue Editing
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── 9. VALIDATION ERROR MODAL ───────────────────────────────────────── */}
      <Modal
        isOpen={showValidationErrorModal}
        onClose={() => setShowValidationErrorModal(false)}
        title="Question Paper Validation Requirements"
        width="md"
      >
        <div className="space-y-4">
          <div className="p-3.5 bg-red-50 text-red-950 rounded-lg border border-red-200 flex items-start gap-3">
            <AlertTriangle size={20} className="text-red-600 shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-bold text-red-900">
                The question paper does not satisfy quota requirements for {currentPaper.departmentName}.
              </p>
              <p className="mt-0.5 text-red-800">
                Please resolve the following before marking the paper as Ready:
              </p>
            </div>
          </div>

          <ul className="space-y-1.5 p-3.5 bg-gray-50 rounded-lg border border-gray-200 text-xs font-mono text-red-700 max-h-48 overflow-y-auto">
            {validationErrors.map((err, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="text-red-500 font-bold">•</span>
                <span>{err}</span>
              </li>
            ))}
          </ul>

          <div className="flex justify-end pt-2">
            <Button variant="primary" size="sm" onClick={() => setShowValidationErrorModal(false)}>
              Review Issues
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── 10. ACADEMIC QUESTION PAPER PREVIEW MODAL ───────────────────────── */}
      <Modal
        isOpen={showPreviewModal}
        onClose={() => setShowPreviewModal(false)}
        title={`Academic Question Paper — ${currentDeptInfo.name}`}
        width="xl"
      >
        <div className="space-y-5 max-h-[72vh] overflow-y-auto pr-2">
          {/* Institutional Academic Header */}
          <div className="p-5 bg-white text-navy-950 rounded-lg border border-gray-200 text-center space-y-2 shadow-sm">
            <div className="flex items-center justify-center gap-2 text-blue-700 text-xs uppercase tracking-widest font-mono font-semibold">
              <Sparkles size={14} className="text-amber-500" />
              Puducherry Technological University (PTU)
            </div>
            <h3 className="text-base font-bold uppercase tracking-wide text-navy-950">
              Ph.D. Entrance Examination — Academic Year 2026–27
            </h3>
            <p className="text-xs text-gray-600">
              Department of {currentDeptInfo.name} ({currentDeptInfo.shortName})
            </p>
            <div className="flex items-center justify-center gap-6 text-xs font-mono text-gray-600 border-t border-gray-100 pt-2.5">
              <span>Total Questions: <strong className="text-navy-950">{questions.length} MCQs</strong></span>
              <span>Total Marks: <strong className="text-navy-950">{currentPaper.maxMarks} Marks</strong></span>
              <span>Duration: <strong className="text-navy-950">3 Hours (180 Minutes)</strong></span>
            </div>
          </div>

          {/* Answer Key Toggle Control */}
          <div className="flex items-center justify-between bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-xs">
            <span className="text-gray-600 font-medium">Administrative Key Inspection Mode:</span>
            <label className="flex items-center gap-2 cursor-pointer font-semibold text-navy-900">
              <input
                type="checkbox"
                checked={previewShowKeys}
                onChange={(e) => setPreviewShowKeys(e.target.checked)}
                className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              <span>Highlight Answer Keys</span>
            </label>
          </div>

          {/* Distinct Section Headers & Questions */}
          <div className="space-y-6">
            {/* SECTION A — PART 1: ENGLISH ASSESSMENT */}
            <div className="space-y-3">
              <div className="bg-blue-800 text-white px-4 py-2 rounded-lg flex items-center justify-between text-xs font-bold uppercase tracking-wide">
                <span>SECTION A — PART 1: ENGLISH ASSESSMENT (Q1–Q25)</span>
                <span className="font-mono font-semibold text-blue-100">25 MCQs · 1 Mark Each (25 Marks)</span>
              </div>

              <div className="space-y-3">
                {questions.slice(0, 25).map((q, idx) => (
                  <div key={q.id || idx} className="p-3.5 bg-gray-50 rounded-lg border border-gray-200 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-semibold text-navy-950 leading-relaxed">
                        Q{idx + 1}. {q.questionText}
                      </p>
                      <span className="text-[10px] font-mono font-semibold text-navy-700 bg-navy-100 px-2 py-0.5 rounded shrink-0">
                        1 Mark
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 font-sans text-gray-700">
                      {(['A', 'B', 'C', 'D'] as const).map((letter) => {
                        const optKey = `option${letter}` as keyof QuestionItem;
                        const optVal = q[optKey] as string;
                        const isCorrect = q.correctAnswer === letter;
                        const highlight = previewShowKeys && isCorrect;

                        return (
                          <div
                            key={letter}
                            className={`p-2 rounded border text-xs flex items-center justify-between ${
                              highlight
                                ? 'bg-emerald-50 border-emerald-300 font-semibold text-emerald-950'
                                : 'bg-white border-gray-200'
                            }`}
                          >
                            <span>
                              <strong>({letter})</strong> {optVal}
                            </span>
                            {highlight && <span className="text-emerald-700 font-bold ml-1">✓</span>}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* SECTION A — PART 2: ANALYTICAL ASSESSMENT */}
            <div className="space-y-3">
              <div className="bg-purple-800 text-white px-4 py-2 rounded-lg flex items-center justify-between text-xs font-bold uppercase tracking-wide">
                <span>SECTION A — PART 2: ANALYTICAL ASSESSMENT (Q26–Q50)</span>
                <span className="font-mono font-semibold text-purple-100">25 MCQs · 1 Mark Each (25 Marks)</span>
              </div>

              <div className="space-y-3">
                {questions.slice(25, 50).map((q, idx) => (
                  <div key={q.id || idx} className="p-3.5 bg-gray-50 rounded-lg border border-gray-200 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-semibold text-navy-950 leading-relaxed">
                        Q{25 + idx + 1}. {q.questionText}
                      </p>
                      <span className="text-[10px] font-mono font-semibold text-navy-700 bg-navy-100 px-2 py-0.5 rounded shrink-0">
                        1 Mark
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 font-sans text-gray-700">
                      {(['A', 'B', 'C', 'D'] as const).map((letter) => {
                        const optKey = `option${letter}` as keyof QuestionItem;
                        const optVal = q[optKey] as string;
                        const isCorrect = q.correctAnswer === letter;
                        const highlight = previewShowKeys && isCorrect;

                        return (
                          <div
                            key={letter}
                            className={`p-2 rounded border text-xs flex items-center justify-between ${
                              highlight
                                ? 'bg-emerald-50 border-emerald-300 font-semibold text-emerald-950'
                                : 'bg-white border-gray-200'
                            }`}
                          >
                            <span>
                              <strong>({letter})</strong> {optVal}
                            </span>
                            {highlight && <span className="text-emerald-700 font-bold ml-1">✓</span>}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* SECTION B: DISCIPLINE-SPECIFIC ASSESSMENT */}
            <div className="space-y-3">
              <div className="bg-emerald-800 text-white px-4 py-2 rounded-lg flex items-center justify-between text-xs font-bold uppercase tracking-wide">
                <span>SECTION B: {currentDeptInfo.shortName} DISCIPLINE ASSESSMENT (Q51–Q100)</span>
                <span className="font-mono font-semibold text-emerald-100">50 MCQs · 2 Marks Each (100 Marks)</span>
              </div>

              <div className="space-y-3">
                {questions.slice(50, 100).map((q, idx) => (
                  <div key={q.id || idx} className="p-3.5 bg-gray-50 rounded-lg border border-gray-200 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-semibold text-navy-950 leading-relaxed">
                        Q{50 + idx + 1}. {q.questionText}
                      </p>
                      <span className="text-[10px] font-mono font-semibold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded shrink-0">
                        2 Marks
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 font-sans text-gray-700">
                      {(['A', 'B', 'C', 'D'] as const).map((letter) => {
                        const optKey = `option${letter}` as keyof QuestionItem;
                        const optVal = q[optKey] as string;
                        const isCorrect = q.correctAnswer === letter;
                        const highlight = previewShowKeys && isCorrect;

                        return (
                          <div
                            key={letter}
                            className={`p-2 rounded border text-xs flex items-center justify-between ${
                              highlight
                                ? 'bg-emerald-50 border-emerald-300 font-semibold text-emerald-950'
                                : 'bg-white border-gray-200'
                            }`}
                          >
                            <span>
                              <strong>({letter})</strong> {optVal}
                            </span>
                            {highlight && <span className="text-emerald-700 font-bold ml-1">✓</span>}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-4 border-t border-gray-100">
          <Button variant="primary" size="sm" onClick={() => setShowPreviewModal(false)}>
            Close Preview
          </Button>
        </div>
      </Modal>

      <ToastContainer toasts={toasts} onClose={removeToast} />
    </div>
  );
};

export default QuestionPaperManagement;
