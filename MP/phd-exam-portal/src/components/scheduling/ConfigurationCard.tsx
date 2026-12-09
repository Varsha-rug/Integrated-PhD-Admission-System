import React from 'react';
import type { ExamConfiguration } from '../../types';
import Button from '../ui/Button';
import { Zap, RefreshCw, AlertTriangle } from 'lucide-react';

interface ConfigurationCardProps {
  config: ExamConfiguration;
  onChange: (config: ExamConfiguration) => void;
  onGenerate: () => void;
  onRegenerate: () => void;
  isGenerated: boolean;
  loading?: boolean;
}

// Convert "09:00 AM" or "09:00" to "09:00" for <input type="time">
function to24h(timeStr: string | undefined, defaultVal: string): string {
  if (!timeStr) return defaultVal;
  const match = timeStr.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) return defaultVal;
  let h = parseInt(match[1], 10);
  const m = match[2];
  const meridiem = match[3]?.toUpperCase();
  if (meridiem === 'PM' && h < 12) h += 12;
  if (meridiem === 'AM' && h === 12) h = 0;
  return `${String(h).padStart(2, '0')}:${m}`;
}

// Convert "14:00" to "02:00 PM"
function to12h(time24: string): string {
  if (!time24) return '';
  const [hStr, mStr] = time24.split(':');
  let h = parseInt(hStr, 10);
  const meridiem = h >= 12 ? 'PM' : 'AM';
  if (h > 12) h -= 12;
  if (h === 0) h = 12;
  return `${String(h).padStart(2, '0')}:${mStr} ${meridiem}`;
}

const ConfigurationCard: React.FC<ConfigurationCardProps> = ({
  config,
  onChange,
  onGenerate,
  onRegenerate,
  isGenerated,
  loading = false,
}) => {
  const handleChange = (field: keyof ExamConfiguration, value: string | number) => {
    onChange({ ...config, [field]: value });
  };

  const morningStart24 = to24h(config.morningSlotStart, '09:00');
  const morningEnd24   = to24h(config.morningSlotEnd, '12:00');
  const afternoonStart24 = to24h(config.afternoonSlotStart, '14:00');
  const afternoonEnd24   = to24h(config.afternoonSlotEnd, '17:00');

  // Compute break duration
  const mEndMin = parseInt(morningEnd24.split(':')[0], 10) * 60 + parseInt(morningEnd24.split(':')[1], 10);
  const aStartMin = parseInt(afternoonStart24.split(':')[0], 10) * 60 + parseInt(afternoonStart24.split(':')[1], 10);
  const breakMinutes = aStartMin - mEndMin;
  const hasTimingOverlap = breakMinutes < 0;

  return (
    <div className="card">
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">Examination Configuration</h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Configure examination timetable parameters and configurable slot timings.
          </p>
        </div>
      </div>

      <div className="p-5">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {/* Examination Name */}
          <div className="lg:col-span-2">
            <label className="form-label">Examination Name</label>
            <input
              type="text"
              className="form-input"
              value={config.examinationName}
              onChange={(e) => handleChange('examinationName', e.target.value)}
            />
          </div>

          {/* Academic Year */}
          <div>
            <label className="form-label">Academic Year</label>
            <input
              type="text"
              className="form-input"
              value={config.academicYear}
              onChange={(e) => handleChange('academicYear', e.target.value)}
            />
          </div>

          {/* Timetable Format */}
          <div>
            <label className="form-label">Timetable Structure</label>
            <select
              className="form-select bg-gray-50"
              value={1}
              disabled
            >
              <option value={1}>1 Weekend (4 Sessions: Sat/Sun FN & AN)</option>
            </select>
            <p className="text-[11px] text-gray-500 mt-1">Saturday FN, Saturday AN, Sunday FN, Sunday AN</p>
          </div>

          {/* Start Date (Saturday) */}
          <div>
            <label className="form-label">Saturday Exam Date</label>
            <input
              type="date"
              className="form-input"
              value={config.startDate}
              onChange={(e) => {
                const satVal = e.target.value;
                const satDate = new Date(satVal);
                const sunDate = new Date(satDate.getTime() + 86400000);
                const sunVal = sunDate.toISOString().split('T')[0];
                onChange({ ...config, startDate: satVal, endDate: sunVal });
              }}
            />
            <p className="text-[11px] text-gray-500 mt-1">Forenoon & Afternoon Session 1 & 2</p>
          </div>

          {/* End Date (Sunday) */}
          <div>
            <label className="form-label">Sunday Exam Date</label>
            <input
              type="date"
              className="form-input"
              value={config.endDate}
              onChange={(e) => handleChange('endDate', e.target.value)}
            />
            <p className="text-[11px] text-gray-500 mt-1">Forenoon & Afternoon Session 3 & 4</p>
          </div>

          {/* Exam Duration */}
          <div>
            <label className="form-label">Exam Duration</label>
            <select
              className="form-select"
              value={config.examDuration}
              onChange={(e) => handleChange('examDuration', e.target.value)}
            >
              <option>3 Hours</option>
              <option>2.5 Hours</option>
              <option>2 Hours</option>
            </select>
          </div>

          {/* Morning Slot (FN) */}
          <div>
            <label className="form-label">Forenoon Slot (FN) — Configurable</label>
            <div className="flex items-center gap-2">
              <input
                type="time"
                className="form-input font-mono text-xs"
                value={morningStart24}
                onChange={(e) => handleChange('morningSlotStart', to12h(e.target.value))}
              />
              <span className="text-gray-400 text-sm shrink-0">to</span>
              <input
                type="time"
                className="form-input font-mono text-xs"
                value={morningEnd24}
                onChange={(e) => handleChange('morningSlotEnd', to12h(e.target.value))}
              />
            </div>
            <p className="text-xs text-navy-700 font-semibold mt-1">
              {config.morningSlotStart || '09:00 AM'} – {config.morningSlotEnd || '12:00 PM'}
            </p>
          </div>

          {/* Afternoon Slot (AN) */}
          <div>
            <label className="form-label">Afternoon Slot (AN) — Configurable</label>
            <div className="flex items-center gap-2">
              <input
                type="time"
                className="form-input font-mono text-xs"
                value={afternoonStart24}
                onChange={(e) => handleChange('afternoonSlotStart', to12h(e.target.value))}
              />
              <span className="text-gray-400 text-sm shrink-0">to</span>
              <input
                type="time"
                className="form-input font-mono text-xs"
                value={afternoonEnd24}
                onChange={(e) => handleChange('afternoonSlotEnd', to12h(e.target.value))}
              />
            </div>
            <p className="text-xs text-navy-700 font-semibold mt-1">
              {config.afternoonSlotStart || '02:00 PM'} – {config.afternoonSlotEnd || '05:00 PM'}
            </p>
          </div>
        </div>

        {/* Timing Overlap Error (if any) */}
        {hasTimingOverlap && (
          <div className="mt-4 p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700 font-semibold flex items-center gap-2">
            <AlertTriangle size={14} className="text-red-600 shrink-0" />
            <span>Timing overlap detected: Afternoon session starts before morning session ends.</span>
          </div>
        )}

        {/* Actions */}
        <div className="mt-5 flex items-center gap-3">
          {!isGenerated ? (
            <Button
              variant="primary"
              icon={Zap}
              loading={loading}
              disabled={hasTimingOverlap}
              onClick={onGenerate}
            >
              Generate Timetable
            </Button>
          ) : (
            <Button
              variant="secondary"
              icon={RefreshCw}
              loading={loading}
              disabled={hasTimingOverlap}
              onClick={onRegenerate}
            >
              Regenerate Timetable
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ConfigurationCard;
