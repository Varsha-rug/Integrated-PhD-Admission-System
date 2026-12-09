import React, { useState, useCallback } from 'react';
import PageHeader from '../components/ui/PageHeader';
import ConfigurationCard from '../components/scheduling/ConfigurationCard';
import DepartmentTable from '../components/scheduling/DepartmentTable';
import ValidationPanel from '../components/scheduling/ValidationPanel';
import TimetablePreview from '../components/scheduling/TimetablePreview';
import EditModal from '../components/scheduling/EditModal';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import { ToastContainer } from '../components/ui/Toast';
import { useToast } from '../hooks/useToast';
import type { TimetableEntry, ScheduleStatus } from '../types';
import { Globe, ArrowRight, CheckCircle2, RotateCcw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useExam } from '../context/ExamContext';

import { generateTimetablePDF } from '../utils/pdfGenerator';
import { HallTicketManagementCard } from '../components/scheduling/HallTicketManagementCard';

const ExamScheduling: React.FC = () => {

  const navigate = useNavigate();
  const { toasts, showToast, removeToast } = useToast();

  const {
    config,
    setConfig,
    timetable,
    scheduleStatus,
    setScheduleStatus,
    timetableRevision,
    validationResult,
    generateNewTimetable,
    validateTimetable,
    publishTimetable,
    unpublishTimetable,
    updateTimetableEntry,
  } = useExam();

  const [isGenerating, setIsGenerating] = useState(false);
  const [isValidating, setIsValidating] = useState(false);

  // Edit modal
  const [editEntry, setEditEntry] = useState<TimetableEntry | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);

  // Publish modal
  const [isPublishOpen, setIsPublishOpen] = useState(false);

  // ── Generate ──────────────────────────────────────────────
  const handleGenerate = useCallback(async () => {
    setIsGenerating(true);
    try {
      const res = await generateNewTimetable();
      setIsGenerating(false);
      if (res.success) {
        showToast(res.message || 'Timetable generated successfully with zero discipline conflicts.', 'success');
      } else if (res.requiresApproval) {
        if (confirm(`${res.error}\n\nDo you want to request administrative approval to replace the published schedule?`)) {
          setIsGenerating(true);
          const replaceRes = await generateNewTimetable(true);
          setIsGenerating(false);
          if (replaceRes.success) {
            showToast(replaceRes.message || 'Timetable regenerated successfully.', 'success');
          } else {
            showToast(replaceRes.error || 'Failed to regenerate timetable.', 'error');
          }
        }
      } else {
        showToast(res.error || 'Failed to generate timetable.', 'error');
      }
    } catch (err: any) {
      setIsGenerating(false);
      showToast(err.message || 'Generation failed.', 'error');
    }
  }, [generateNewTimetable, showToast]);

  const handleRegenerate = useCallback(async () => {
    setIsGenerating(true);
    try {
      const res = await generateNewTimetable();
      setIsGenerating(false);
      if (res.success) {
        showToast(res.message || 'Timetable regenerated successfully.', 'success');
      } else if (res.requiresApproval) {
        if (confirm(`${res.error}\n\nDo you want to request administrative approval to replace the published schedule?`)) {
          setIsGenerating(true);
          const replaceRes = await generateNewTimetable(true);
          setIsGenerating(false);
          if (replaceRes.success) {
            showToast(replaceRes.message || 'Timetable regenerated successfully.', 'success');
          } else {
            showToast(replaceRes.error || 'Failed to regenerate timetable.', 'error');
          }
        }
      } else {
        showToast(res.error || 'Failed to regenerate timetable.', 'error');
      }
    } catch (err: any) {
      setIsGenerating(false);
      showToast(err.message || 'Regeneration failed.', 'error');
    }
  }, [generateNewTimetable, showToast]);

  // ── Validate ──────────────────────────────────────────────
  const handleValidate = useCallback(() => {
    setIsValidating(true);
    setScheduleStatus('VALIDATING');
    setTimeout(() => {
      const result = validateTimetable();
      setIsValidating(false);

      if (result.isValid) {
        showToast('Schedule validated successfully! Conflict-free.', 'success');
      } else {
        showToast(`Validation warning: ${result.clashDetails?.length || 0} conflict(s) detected.`, 'warning');
      }
    }, 900);
  }, [validateTimetable, setScheduleStatus, showToast]);

  // ── Edit ──────────────────────────────────────────────────
  const handleEdit = useCallback((entry: TimetableEntry) => {
    setEditEntry(entry);
    setIsEditOpen(true);
  }, []);

  const handleSaveEdit = useCallback((updated: TimetableEntry) => {
    updateTimetableEntry(updated);
    showToast('Department slot updated. Remember to re-validate schedule.', 'info');
  }, [updateTimetableEntry, showToast]);

  // ── Publish ───────────────────────────────────────────────
  const handlePublish = useCallback(() => {
    setIsPublishOpen(false);
    publishTimetable();
    showToast('🎉 Timetable officially published! Dashboard and all views updated.', 'success');
  }, [publishTimetable, showToast]);

  // ── Export PDF ────────────────────────────────────────────
  const handleExportPdf = useCallback(() => {
    if (!timetable || timetable.length === 0) {
      showToast('Unable to generate the PDF. Please try again.', 'error');
      return;
    }
    const success = generateTimetablePDF(
      timetable,
      config.examinationName || 'Ph.D. Entrance Examination',
      config.academicYear || '2026–27',
      config.examDuration || '3 Hours'
    );
    if (success) {
      showToast('✓ Timetable PDF generated and downloaded successfully.', 'success');
    } else {
      showToast('Unable to generate the PDF. Please try again.', 'error');
    }
  }, [timetable, config, showToast]);

  const isGenerated = scheduleStatus !== 'NOT_GENERATED';
  const isPublished = scheduleStatus === 'PUBLISHED';
  const canPublish = scheduleStatus === 'VALIDATED' || scheduleStatus === 'READY';

  return (
    <div className="p-6 lg:p-8 max-w-screen-xl">
      {/* Header */}
      <PageHeader
        title="Examination Timetable Scheduling"
        subtitle="Create, validate and publish the Ph.D. entrance examination timetable."
        breadcrumb="Exam Scheduling"
        showBack={true}
        backTo="/"
        actions={
          <>
            {isPublished && (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-navy-900 text-white shadow-sm">
                  <CheckCircle2 size={13} className="text-emerald-400" />
                  Officially Published
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={RotateCcw}
                  onClick={async () => {
                    const reason = window.prompt('Enter reason for revoking publish status to allow edits:', 'Administrative schedule revision');
                    if (reason !== null) {
                      const success = await unpublishTimetable(reason);
                      if (success) {
                        showToast('Publish revoked. Status returned to Validated for modifications.', 'info');
                      } else {
                        showToast('Failed to revoke publish status.', 'error');
                      }
                    }
                  }}
                >
                  Unpublish / Edit
                </Button>
              </div>
            )}
            {isGenerated && !isPublished && (
              <Button
                variant="secondary"
                size="sm"
                icon={ArrowRight}
                iconPosition="right"
                onClick={() => navigate('/timetable')}
              >
                Manage Timetable
              </Button>
            )}
            {canPublish && !isPublished && (
              <Button
                variant="success"
                icon={Globe}
                onClick={() => setIsPublishOpen(true)}
              >
                Publish Timetable
              </Button>
            )}
          </>
        }
      />

      {/* Published Notice Banner if status is PUBLISHED */}
      {isPublished && (
        <div className="mb-6 p-4 rounded-lg bg-navy-900 text-white border border-navy-800 flex items-center justify-between shadow-md">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-emerald-500/20 border border-emerald-400 flex items-center justify-center shrink-0">
              <CheckCircle2 size={18} className="text-emerald-400" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">
                The Ph.D. Entrance Examination Schedule is LIVE & PUBLISHED
              </p>
              <p className="text-xs text-navy-200 mt-0.5">
                The official examination timetable is published and active across the portal.
              </p>
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              const el = document.getElementById('timetable-preview-section');
              el?.scrollIntoView({ behavior: 'smooth' });
            }}
          >
            Jump to Final Timetable
          </Button>
        </div>
      )}

      {/* Status Pipeline */}
      <div className="card p-4 mb-6">
        <div className="flex items-center gap-0">
          {([
            { key: 'NOT_GENERATED', label: 'Not Generated' },
            { key: 'GENERATED',     label: 'Generated'     },
            { key: 'VALIDATING',    label: 'Validating'    },
            { key: 'VALIDATED',     label: 'Validated'     },
            { key: 'READY',         label: 'Ready'         },
            { key: 'PUBLISHED',     label: 'Published'     },
          ] as Array<{ key: ScheduleStatus; label: string }>).map((step, idx, arr) => {
            const statusOrder = ['NOT_GENERATED', 'GENERATED', 'VALIDATING', 'VALIDATED', 'READY', 'PUBLISHED'];
            const currentIdx = statusOrder.indexOf(scheduleStatus);
            const stepIdx = statusOrder.indexOf(step.key);
            const isActive = stepIdx === currentIdx;
            const isPast   = stepIdx < currentIdx;

            return (
              <React.Fragment key={step.key}>
                <div className={`flex flex-col items-center flex-1 py-2 px-1 rounded transition-colors ${isActive ? 'bg-navy-50' : ''}`}>
                  <div className={`w-2 h-2 rounded-full mb-1.5 ${
                    isActive ? 'bg-navy-700' : isPast ? 'bg-navy-300' : 'bg-gray-200'
                  }`} />
                  <p className={`text-xs font-medium text-center leading-tight ${
                    isActive ? 'text-navy-700' : isPast ? 'text-navy-400' : 'text-gray-400'
                  }`}>
                    {step.label}
                  </p>
                </div>
                {idx < arr.length - 1 && (
                  <div className={`h-px w-4 shrink-0 ${isPast || isActive ? 'bg-navy-300' : 'bg-gray-200'}`} />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Section 1 — Configuration */}
      <div className="page-section">
        <div className="flex items-center gap-3 mb-4">
          <span className="w-6 h-6 rounded-full bg-navy-800 text-white text-xs font-bold flex items-center justify-center shrink-0">1</span>
          <h3 className="section-title">Examination Configuration</h3>
        </div>
        <ConfigurationCard
          config={config}
          onChange={setConfig}
          onGenerate={handleGenerate}
          onRegenerate={handleRegenerate}
          isGenerated={isGenerated}
          loading={isGenerating}
        />
      </div>

      {/* Section 2 — Department Schedule */}
      <div className="page-section">
        <div className="flex items-center gap-3 mb-4">
          <span className="w-6 h-6 rounded-full bg-navy-800 text-white text-xs font-bold flex items-center justify-center shrink-0">2</span>
          <h3 className="section-title">Department Assignments</h3>
        </div>
        <DepartmentTable
          entries={timetable}
          scheduleStatus={scheduleStatus}
          onEdit={handleEdit}
        />
      </div>

      {/* Section 3 — Validation */}
      <div className="page-section">
        <div className="flex items-center gap-3 mb-4">
          <span className="w-6 h-6 rounded-full bg-navy-800 text-white text-xs font-bold flex items-center justify-center shrink-0">3</span>
          <h3 className="section-title">Schedule Validation</h3>
        </div>
        <ValidationPanel
          result={validationResult}
          onValidate={handleValidate}
          isValidating={isValidating}
          isGenerated={isGenerated}
          onEditDepartment={(deptId) => {
            const targetEntry = timetable.find((t) => t.departmentId === deptId);
            if (targetEntry) {
              setEditEntry(targetEntry);
              setIsEditOpen(true);
            }
          }}
        />
      </div>

      {/* Section 4 — Timetable Preview */}
      <div id="timetable-preview-section" className="page-section">
        <div className="flex items-center gap-3 mb-4">
          <span className="w-6 h-6 rounded-full bg-navy-800 text-white text-xs font-bold flex items-center justify-center shrink-0">4</span>
          <h3 className="section-title">Timetable Preview</h3>
        </div>
        <TimetablePreview
          entries={timetable}
          examinationName={config.examinationName}
          academicYear={config.academicYear}
          scheduleStatus={scheduleStatus}
          onExportPdf={handleExportPdf}
        />
      </div>

      {/* Section 5 — Hall Tickets & Candidate Notifications */}
      <div className="page-section">
        <div className="flex items-center gap-3 mb-4">
          <span className="w-6 h-6 rounded-full bg-navy-800 text-white text-xs font-bold flex items-center justify-center shrink-0">5</span>
          <h3 className="section-title">Hall Tickets & Candidate Notifications</h3>
        </div>
        <HallTicketManagementCard
          isTimetablePublished={scheduleStatus === 'PUBLISHED'}
          timetableRevision={timetableRevision}
        />
      </div>


      {/* Edit Modal */}
      <EditModal
        entry={editEntry}
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        onSave={handleSaveEdit}
        startDate={config.startDate}
      />

      {/* Publish Confirm Modal */}
      <Modal
        isOpen={isPublishOpen}
        onClose={() => setIsPublishOpen(false)}
        title="Publish Timetable"
        subtitle="This action will make the timetable officially available."
        width="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsPublishOpen(false)}>
              Cancel
            </Button>
            <Button variant="success" icon={Globe} onClick={handlePublish}>
              Confirm & Publish
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-md">
            <p className="text-sm text-amber-800 font-medium">Please confirm before proceeding</p>
            <p className="text-xs text-amber-700 mt-1">
              Once published, the timetable will be available to all stakeholders.
              Any further changes will require administrative approval.
            </p>
          </div>
          <div className="space-y-2 text-sm text-gray-700">
            <div className="flex justify-between">
              <span className="text-gray-500">Examination:</span>
              <span className="font-medium">{config.examinationName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Academic Year:</span>
              <span className="font-medium">{config.academicYear}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Departments:</span>
              <span className="font-medium">{timetable.length} assigned</span>
            </div>
          </div>
        </div>
      </Modal>

      {/* Toasts */}
      <ToastContainer toasts={toasts} onClose={removeToast} />
    </div>
  );
};

export default ExamScheduling;
