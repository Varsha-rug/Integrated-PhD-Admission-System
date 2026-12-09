import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../components/ui/PageHeader';
import StatusBadge from '../components/ui/StatusBadge';
import Button from '../components/ui/Button';
import EditModal from '../components/scheduling/EditModal';
import { ToastContainer } from '../components/ui/Toast';
import { useToast } from '../hooks/useToast';
import { useExam } from '../context/ExamContext';
import type { TimetableEntry } from '../types';
import {
  CalendarDays,
  Building2,
  LayoutGrid,
  Clock,
  ArrowLeft,
  FileText,
  CalendarCheck,
} from 'lucide-react';

const TimetableDetails: React.FC = () => {
  const navigate = useNavigate();
  const { toasts, showToast, removeToast } = useToast();

  const {
    config,
    timetable,
    scheduleStatus,
    updateTimetableEntry,
  } = useExam();

  const [editEntry, setEditEntry] = useState<TimetableEntry | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const handleEdit = (entry: TimetableEntry) => {
    setEditEntry(entry);
    setIsEditOpen(true);
  };

  const handleSave = (updated: TimetableEntry) => {
    updateTimetableEntry(updated);
    setSaveSuccess(true);
    showToast('Department slot updated. Return to Exam Scheduling to re-validate.', 'success');
    setTimeout(() => setSaveSuccess(false), 4000);
  };

  const uniqueDates = [...new Set(timetable.map((e) => e.date))].sort();
  const totalSlots = timetable.length;

  return (
    <div className="p-6 lg:p-8 max-w-screen-xl">
      <PageHeader
        title="Timetable Management"
        subtitle="View and manage the Ph.D. entrance examination schedule."
        breadcrumb="Exam Scheduling → Timetable"
        showBack={true}
        backTo="/scheduling"
        actions={
          <Button
            variant="ghost"
            icon={ArrowLeft}
            size="sm"
            onClick={() => navigate('/scheduling')}
          >
            Back to Scheduling
          </Button>
        }
      />

      {/* Meta Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-7">
        <div className="card p-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-navy-50 flex items-center justify-center">
              <FileText size={16} className="text-navy-700" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Exam Name</p>
              <p className="text-xs font-semibold text-gray-900 leading-tight mt-0.5">Ph.D. Entrance</p>
            </div>
          </div>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-50 flex items-center justify-center">
              <CalendarDays size={16} className="text-blue-700" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Academic Year</p>
              <p className="text-xs font-semibold text-gray-900 leading-tight mt-0.5">2026–27</p>
            </div>
          </div>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-50 flex items-center justify-center">
              <Building2 size={16} className="text-indigo-700" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Departments</p>
              <p className="text-sm font-bold text-gray-900 leading-tight mt-0.5">{timetable.length}</p>
            </div>
          </div>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 flex items-center justify-center">
              <LayoutGrid size={16} className="text-emerald-700" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Total Slots Used</p>
              <p className="text-sm font-bold text-gray-900 leading-tight mt-0.5">{totalSlots}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Status Banner */}
      <div className="card mb-6 p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Clock size={15} className="text-gray-500" />
          <div>
            <p className="text-sm font-medium text-gray-800">Schedule Status</p>
            <p className="text-xs text-gray-500">
              {scheduleStatus === 'PUBLISHED'
                ? 'Official schedule is published & final.'
                : scheduleStatus === 'VALIDATED'
                ? 'Schedule is validated and conflict-free.'
                : scheduleStatus === 'GENERATED'
                ? 'Draft timetable active. Validate in Exam Scheduling.'
                : 'No timetable generated yet.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <StatusBadge status={scheduleStatus} size="md" />
          {saveSuccess && (
            <span className="text-xs text-emerald-600 font-medium animate-pulse">✓ Schedule Updated</span>
          )}
        </div>
      </div>

      {/* Full Timetable Table */}
      <div className="card overflow-hidden mb-6">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Complete Examination Timetable</h3>
            <p className="text-xs text-gray-500 mt-0.5">
              {timetable.length > 0
                ? `${timetable.length} department assignments across ${uniqueDates.length} examination days.`
                : 'No department timetable has been generated yet.'}
            </p>
          </div>
          {timetable.length === 0 && (
            <Button
              variant="primary"
              size="sm"
              icon={CalendarCheck}
              onClick={() => navigate('/scheduling')}
            >
              Generate Timetable
            </Button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="table-header">
                <th className="px-4 py-3 text-left w-12">S.No</th>
                <th className="px-4 py-3 text-left">Department / Programme</th>
                <th className="px-4 py-3 text-left">Date</th>
                <th className="px-4 py-3 text-left">Day</th>
                <th className="px-4 py-3 text-left">Slot</th>
                <th className="px-4 py-3 text-left">Time</th>
                {scheduleStatus !== 'PUBLISHED' && (
                  <th className="px-4 py-3 text-center w-20">Action</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {timetable.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-gray-400">
                    <p className="text-sm font-medium text-gray-600">No timetable generated</p>
                    <p className="text-xs text-gray-400 mt-1">Please visit Exam Scheduling to configure and generate the timetable.</p>
                  </td>
                </tr>
              ) : (
                timetable.map((entry) => (
                  <tr key={entry.id} className="table-row-hover">
                    <td className="px-4 py-3 text-gray-400 font-mono text-xs">{entry.sNo}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-900 text-sm">{entry.departmentName}</p>
                      <p className="text-xs text-gray-400 mt-0.5">{entry.departmentShortName}</p>
                    </td>
                    <td className="px-4 py-3 text-gray-700 text-xs whitespace-nowrap">{entry.displayDate}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs font-medium ${
                        entry.dayName === 'Saturday' ? 'text-navy-700' : 'text-navy-600'
                      }`}>
                        {entry.dayName}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-700 text-xs">{entry.slotLabel}</td>
                    <td className="px-4 py-3 text-gray-700 text-xs font-mono whitespace-nowrap">{entry.timeLabel}</td>
                    {scheduleStatus !== 'PUBLISHED' && (
                      <td className="px-4 py-3 text-center">
                        <button
                          onClick={() => handleEdit(entry)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-navy-700
                            border border-navy-200 rounded-md hover:bg-navy-50 transition-colors"
                        >
                          Edit
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <EditModal
        entry={editEntry}
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        onSave={handleSave}
        startDate={config.startDate}
      />

      <ToastContainer toasts={toasts} onClose={removeToast} />
    </div>
  );
};

export default TimetableDetails;
