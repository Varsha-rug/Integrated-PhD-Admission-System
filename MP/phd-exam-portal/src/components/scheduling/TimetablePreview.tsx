import React from 'react';
import type { TimetableEntry, ScheduleStatus } from '../../types';
import StatusBadge from '../ui/StatusBadge';
import Button from '../ui/Button';
import { FileText, Users } from 'lucide-react';

interface TimetablePreviewProps {
  entries: TimetableEntry[];
  examinationName: string;
  academicYear: string;
  scheduleStatus: ScheduleStatus;
  onExportPdf: () => void;
}

interface DayGroup {
  date: string;
  displayDate: string;
  dayName: string;
  slot1: TimetableEntry[];
  slot2: TimetableEntry[];
}

const TimetablePreview: React.FC<TimetablePreviewProps> = ({
  entries,
  examinationName,
  academicYear,
  scheduleStatus,
  onExportPdf,
}) => {
  if (entries.length === 0) {
    return (
      <div className="card p-8 text-center">
        <FileText size={36} className="text-gray-200 mx-auto mb-3" />
        <p className="text-sm font-medium text-gray-500">Timetable preview will appear here</p>
        <p className="text-xs text-gray-400 mt-1">Generate a timetable to see the 4-session preview.</p>
      </div>
    );
  }

  // Group entries by date
  const grouped = entries.reduce<Record<string, DayGroup>>((acc, entry) => {
    if (!acc[entry.date]) {
      acc[entry.date] = {
        date: entry.date,
        displayDate: entry.displayDate,
        dayName: entry.dayName,
        slot1: [],
        slot2: [],
      };
    }
    const isMorning =
      entry.slotLabel?.includes('FN') ||
      entry.slotLabel === 'Slot 1' ||
      entry.sessionKey?.includes('FN') ||
      entry.sessionName === 'Forenoon';

    if (isMorning) {
      acc[entry.date].slot1.push(entry);
    } else {
      acc[entry.date].slot2.push(entry);
    }
    return acc;
  }, {});

  const dayGroups = Object.values(grouped).sort((a, b) => a.date.localeCompare(b.date));

  // Build flat rows for the official table (sequential numbering)
  const allRows: Array<{
    sNo: number;
    dept: string;
    shortName: string;
    session: string;
    time: string;
    date: string;
    day: string;
    candidateCount?: number;
  }> = [];

  let rowNum = 1;
  for (const day of dayGroups) {
    for (const e of day.slot1) {
      allRows.push({
        sNo: rowNum++,
        dept: e.departmentName,
        shortName: e.departmentShortName,
        session: e.slotLabel || `${day.dayName} FN`,
        time: e.timeLabel,
        date: e.displayDate,
        day: day.dayName,
        candidateCount: e.candidateCount,
      });
    }
    for (const e of day.slot2) {
      allRows.push({
        sNo: rowNum++,
        dept: e.departmentName,
        shortName: e.departmentShortName,
        session: e.slotLabel || `${day.dayName} AN`,
        time: e.timeLabel,
        date: e.displayDate,
        day: day.dayName,
        candidateCount: e.candidateCount,
      });
    }
  }

  return (
    <div className="card overflow-hidden">
      {/* Toolbar */}
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between no-print">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">Timetable Preview</h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Official examination timetable across scheduled sessions.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <StatusBadge status={scheduleStatus} />
          <Button
            variant="secondary"
            size="sm"
            icon={FileText}
            onClick={onExportPdf}
          >
            Export PDF
          </Button>
        </div>
      </div>

      {/* Document Preview */}
      <div className="p-6 lg:p-10 bg-white">
        {/* Official Header */}
        <div className="text-center mb-8 pb-6 border-b-2 border-navy-900">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gray-500 mb-1">
            Office of the Controller of Examinations
          </p>
          <h1 className="text-xl font-bold uppercase tracking-wider text-navy-900 mb-1">
            {examinationName}
          </h1>
          <h2 className="text-base font-semibold text-navy-800 mb-2">
            Examination Timetable
          </h2>
          <p className="text-sm text-gray-600">
            Academic Year: <strong>{academicYear}</strong>
          </p>
          <div className="mt-3 inline-flex items-center gap-2">
            <div className="h-px w-12 bg-navy-200" />
            <StatusBadge status={scheduleStatus} size="md" />
            <div className="h-px w-12 bg-navy-200" />
          </div>
        </div>

        {/* Date-wise sections */}
        <div className="space-y-8 mb-10">
          {dayGroups.map((day, dayIdx) => (
            <div key={day.date}>
              {/* Date Header */}
              <div className="bg-navy-900 text-white px-5 py-3 mb-0 flex items-center justify-between">
                <div>
                  <p className="text-base font-bold uppercase tracking-wide">{day.displayDate}</p>
                  <p className="text-navy-300 text-xs font-medium uppercase tracking-widest mt-0.5">
                    {day.dayName} — Day {dayIdx + 1}
                  </p>
                </div>
                <div className="text-navy-300 text-xs">
                  {day.slot1.length + day.slot2.length} Departments
                </div>
              </div>

              {/* Sessions container */}
              <div className="border border-t-0 border-gray-200">
                {/* Session 1: Forenoon */}
                {day.slot1.length > 0 && (
                  <div className="border-b border-gray-200 last:border-b-0">
                    <div className="bg-amber-50/70 px-5 py-2.5 border-b border-amber-100 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-amber-900">
                          {day.dayName} Forenoon (FN)
                        </span>
                        <span className="text-[11px] px-2 py-0.5 rounded bg-white font-semibold text-amber-800 border border-amber-200">
                          Session {dayIdx === 0 ? '1' : '3'}
                        </span>
                      </div>
                      <span className="text-xs font-mono font-semibold text-amber-900">
                        {day.slot1[0]?.timeLabel || '09:00 AM – 12:00 PM'}
                      </span>
                    </div>
                    <div className="divide-y divide-gray-100">
                      {day.slot1.map((entry) => (
                        <div key={entry.id} className="px-5 py-3.5 flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <span className="text-xs text-gray-400 font-mono w-6 shrink-0">{entry.sNo}</span>
                            <div>
                              <p className="text-sm font-semibold text-gray-900">{entry.departmentName}</p>
                              {entry.departmentShortName && (
                                <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-gray-100 text-gray-700">
                                  Code: {entry.departmentShortName}
                                </span>
                              )}
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 text-xs text-gray-500 font-medium">
                            <Users size={12} className="text-gray-400" />
                            {entry.candidateCount !== undefined ? `${entry.candidateCount} candidate(s)` : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Session 2: Afternoon */}
                {day.slot2.length > 0 && (
                  <div>
                    <div className="bg-blue-50/70 px-5 py-2.5 border-b border-blue-100 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-blue-900">
                          {day.dayName} Afternoon (AN)
                        </span>
                        <span className="text-[11px] px-2 py-0.5 rounded bg-white font-semibold text-blue-800 border border-blue-200">
                          Session {dayIdx === 0 ? '2' : '4'}
                        </span>
                      </div>
                      <span className="text-xs font-mono font-semibold text-blue-900">
                        {day.slot2[0]?.timeLabel || '02:00 PM – 05:00 PM'}
                      </span>
                    </div>
                    <div className="divide-y divide-gray-100">
                      {day.slot2.map((entry) => (
                        <div key={entry.id} className="px-5 py-3.5 flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <span className="text-xs text-gray-400 font-mono w-6 shrink-0">{entry.sNo}</span>
                            <div>
                              <p className="text-sm font-semibold text-gray-900">{entry.departmentName}</p>
                              {entry.departmentShortName && (
                                <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-gray-100 text-gray-700">
                                  Code: {entry.departmentShortName}
                                </span>
                              )}
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 text-xs text-gray-500 font-medium">
                            <Users size={12} className="text-gray-400" />
                            {entry.candidateCount !== undefined ? `${entry.candidateCount} candidate(s)` : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Official Summary Table */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-4">
            <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider">
              Complete 4-Session Schedule Summary
            </h3>
            <div className="h-px flex-1 bg-gray-200" />
          </div>

          <div className="overflow-x-auto border border-gray-200 rounded-sm">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-navy-900 text-white">
                  <th className="px-4 py-2.5 text-left font-semibold w-12">S.No</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Department / Programme</th>
                  <th className="px-4 py-2.5 text-center font-semibold w-20">Code</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Date</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Day</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Weekend Session</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Configured Timing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {allRows.map((row, idx) => (
                  <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                    <td className="px-4 py-2.5 text-gray-500 font-mono">{row.sNo}</td>
                    <td className="px-4 py-2.5 text-gray-900 font-medium">{row.dept}</td>
                    <td className="px-4 py-2.5 text-center">
                      <span className="px-1.5 py-0.5 rounded font-mono font-bold bg-navy-50 text-navy-800 border border-navy-100">
                        {row.shortName}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-gray-700 whitespace-nowrap">{row.date}</td>
                    <td className="px-4 py-2.5 text-gray-700">{row.day}</td>
                    <td className="px-4 py-2.5 text-gray-700 font-semibold">{row.session}</td>
                    <td className="px-4 py-2.5 text-gray-700 font-mono whitespace-nowrap">{row.time}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TimetablePreview;
