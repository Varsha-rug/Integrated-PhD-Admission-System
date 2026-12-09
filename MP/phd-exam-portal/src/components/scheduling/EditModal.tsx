import React, { useState, useEffect } from 'react';
import type { TimetableEntry } from '../../types';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import { DEPARTMENTS } from '../../data/departments';
import { format, addDays } from 'date-fns';

interface EditModalProps {
  entry: TimetableEntry | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updated: TimetableEntry) => void;
  startDate: string;
}

// Generate Saturday and Sunday for the weekend
function getExamDates(startDate: string) {
  const start = new Date(startDate || '2026-09-12');
  const dayOfWeek = start.getDay();
  let firstSaturday = new Date(start);
  if (dayOfWeek === 0) firstSaturday = addDays(start, -1);
  else if (dayOfWeek !== 6) firstSaturday = addDays(start, 6 - dayOfWeek);

  return [firstSaturday, addDays(firstSaturday, 1)];
}

const EditModal: React.FC<EditModalProps> = ({
  entry,
  isOpen,
  onClose,
  onSave,
  startDate,
}) => {
  const [selectedDeptId, setSelectedDeptId] = useState<number>(1);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedSessionType, setSelectedSessionType] = useState<'FN' | 'AN'>('FN');

  const examDates = getExamDates(startDate);

  useEffect(() => {
    if (entry) {
      setSelectedDeptId(entry.departmentId);
      setSelectedDate(entry.date);
      const isMorning =
        entry.slotLabel?.includes('FN') ||
        entry.slotLabel === 'Slot 1' ||
        entry.sessionKey?.includes('FN') ||
        entry.sessionName === 'Forenoon';
      setSelectedSessionType(isMorning ? 'FN' : 'AN');
    }
  }, [entry]);

  if (!entry) return null;

  const handleSave = () => {
    const dept = DEPARTMENTS.find((d) => d.id === selectedDeptId)!;
    const date = new Date(selectedDate);
    const dayName = format(date, 'EEEE') as TimetableEntry['dayName'];
    const displayDate = format(date, 'd MMMM yyyy');

    const isMorning = selectedSessionType === 'FN';
    const slotLabel = `${dayName} ${selectedSessionType}`;
    const startTime = isMorning ? '09:00 AM' : '02:00 PM';
    const endTime = isMorning ? '12:00 PM' : '05:00 PM';
    const timeLabel = isMorning ? '09:00 AM – 12:00 PM' : '02:00 PM – 05:00 PM';
    const sessionKey = `${dayName === 'Saturday' ? 'SAT' : 'SUN'}_${selectedSessionType}`;

    const updated: TimetableEntry = {
      ...entry,
      departmentId: dept.id,
      departmentName: dept.isPlaceholder ? `To Be Added (Dept. ${dept.id})` : dept.name,
      departmentShortName: dept.shortName,
      date: selectedDate,
      displayDate,
      dayName,
      sessionKey,
      sessionName: isMorning ? 'Forenoon' : 'Afternoon',
      slotLabel,
      startTime,
      endTime,
      timeLabel,
      id: `${selectedDate}-${sessionKey}-${dept.id}`,
    };

    onSave(updated);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Edit Department Session Assignment"
      subtitle="Update the department, date, and weekend session for this examination."
      width="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={handleSave}>Save Changes</Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Current assignment info */}
        <div className="p-3 bg-gray-50 rounded-md border border-gray-200">
          <p className="text-xs text-gray-500 font-medium mb-1">Current Assignment</p>
          <p className="text-sm font-semibold text-gray-800">{entry.departmentName} ({entry.departmentShortName})</p>
          <p className="text-xs text-gray-500 mt-0.5">{entry.displayDate} · {entry.dayName} · {entry.slotLabel} · {entry.timeLabel}</p>
        </div>

        {/* Department */}
        <div>
          <label className="form-label">Department / Programme</label>
          <select
            className="form-select"
            value={selectedDeptId}
            onChange={(e) => setSelectedDeptId(parseInt(e.target.value))}
          >
            {DEPARTMENTS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.shortName})
              </option>
            ))}
          </select>
        </div>

        {/* Date */}
        <div>
          <label className="form-label">Weekend Examination Date</label>
          <select
            className="form-select"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
          >
            {examDates.map((d) => {
              const iso = d.toISOString().split('T')[0];
              const label = format(d, 'EEEE, d MMMM yyyy');
              return (
                <option key={iso} value={iso}>{label}</option>
              );
            })}
          </select>
        </div>

        {/* Session Slot */}
        <div>
          <label className="form-label">Weekend Session Slot</label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setSelectedSessionType('FN')}
              className={`p-3 rounded-md border text-left transition-colors ${
                selectedSessionType === 'FN'
                  ? 'border-navy-700 bg-amber-50/60'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <p className={`text-xs font-bold ${selectedSessionType === 'FN' ? 'text-amber-900' : 'text-gray-700'}`}>
                Forenoon (FN)
              </p>
              <p className={`text-xs mt-0.5 font-mono ${selectedSessionType === 'FN' ? 'text-amber-800' : 'text-gray-500'}`}>
                09:00 AM – 12:00 PM
              </p>
            </button>
            <button
              type="button"
              onClick={() => setSelectedSessionType('AN')}
              className={`p-3 rounded-md border text-left transition-colors ${
                selectedSessionType === 'AN'
                  ? 'border-navy-700 bg-blue-50/60'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <p className={`text-xs font-bold ${selectedSessionType === 'AN' ? 'text-blue-900' : 'text-gray-700'}`}>
                Afternoon (AN)
              </p>
              <p className={`text-xs mt-0.5 font-mono ${selectedSessionType === 'AN' ? 'text-blue-800' : 'text-gray-500'}`}>
                02:00 PM – 05:00 PM
              </p>
            </button>
          </div>
        </div>

        <p className="text-xs text-gray-400">
          Note: System re-validates candidate and department conflict rules automatically after saving.
        </p>
      </div>
    </Modal>
  );
};

export default EditModal;
