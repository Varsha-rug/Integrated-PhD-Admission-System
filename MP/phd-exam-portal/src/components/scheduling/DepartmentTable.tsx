import React from 'react';
import type { TimetableEntry, ScheduleStatus } from '../../types';
import StatusBadge from '../ui/StatusBadge';
import { Edit2, Users } from 'lucide-react';

interface DepartmentTableProps {
  entries: TimetableEntry[];
  scheduleStatus: ScheduleStatus;
  onEdit: (entry: TimetableEntry) => void;
}

const DepartmentTable: React.FC<DepartmentTableProps> = ({
  entries,
  scheduleStatus,
  onEdit,
}) => {
  const isEmpty = entries.length === 0;

  return (
    <div className="card overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">Department Schedule</h3>
          <p className="text-xs text-gray-500 mt-0.5">
            {isEmpty
              ? 'Generate a timetable to view department assignments.'
              : `${entries.length} departments allocated across conflict-free sessions.`}
          </p>
        </div>
        <StatusBadge status={scheduleStatus} />
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="table-header">
              <th className="px-4 py-3 text-left w-12">S.No</th>
              <th className="px-4 py-3 text-left">Department / Programme</th>
              <th className="px-4 py-3 text-center w-28">Eligible Candidates</th>
              <th className="px-4 py-3 text-left">Date</th>
              <th className="px-4 py-3 text-left">Day</th>
              <th className="px-4 py-3 text-left">Weekend Session</th>
              <th className="px-4 py-3 text-left">Configured Timing</th>
              <th className="px-4 py-3 text-left">Status</th>
              {scheduleStatus !== 'NOT_GENERATED' && scheduleStatus !== 'PUBLISHED' && (
                <th className="px-4 py-3 text-center w-20">Action</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {isEmpty ? (
              <tr>
                <td colSpan={9} className="px-4 py-12 text-center">
                  <div className="flex flex-col items-center gap-2">
                    <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center">
                      <span className="text-gray-400 text-lg">—</span>
                    </div>
                    <p className="text-sm font-medium text-gray-500">No timetable generated</p>
                    <p className="text-xs text-gray-400">
                      Configure the examination and click "Generate Timetable" to proceed.
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              entries.map((entry) => (
                <tr
                  key={entry.id}
                  id={`dept-row-${entry.departmentId}`}
                  className="table-row-hover transition-colors duration-200"
                >
                  <td className="px-4 py-3 text-gray-500 font-mono text-xs">{entry.sNo}</td>
                  <td className="px-4 py-3">
                    <div>
                      <p className="font-semibold text-gray-900">{entry.departmentName}</p>
                      {entry.departmentShortName && (
                        <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-navy-50 text-navy-800 border border-navy-100">
                          {entry.departmentShortName}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-gray-100 text-gray-700">
                      <Users size={11} className="text-gray-400" />
                      {entry.candidateCount !== undefined ? entry.candidateCount : '—'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-700 text-xs whitespace-nowrap">{entry.displayDate}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs font-semibold ${
                      entry.dayName === 'Saturday' ? 'text-indigo-700' : 'text-navy-700'
                    }`}>
                      {entry.dayName}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-block px-2 py-0.5 rounded text-xs font-bold ${
                      entry.slotLabel?.includes('FN') || entry.slotLabel === 'Slot 1'
                        ? 'bg-amber-50 text-amber-800 border border-amber-200'
                        : 'bg-blue-50 text-blue-800 border border-blue-200'
                    }`}>
                      {entry.slotLabel}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-700 text-xs font-mono whitespace-nowrap">{entry.timeLabel}</td>
                  <td className="px-4 py-3">
                    {scheduleStatus === 'PUBLISHED' ? (
                      <StatusBadge status="PUBLISHED" />
                    ) : scheduleStatus === 'VALIDATED' || scheduleStatus === 'READY' ? (
                      <StatusBadge status="VALIDATED" />
                    ) : (
                      <StatusBadge status="GENERATED" />
                    )}
                  </td>
                  {scheduleStatus !== 'NOT_GENERATED' && scheduleStatus !== 'PUBLISHED' && (
                    <td className="px-4 py-3 text-center">
                      <button
                        onClick={() => onEdit(entry)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-navy-700
                          border border-navy-200 rounded-md hover:bg-navy-50 transition-colors"
                      >
                        <Edit2 size={11} />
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
  );
};

export default DepartmentTable;
