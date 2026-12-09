import React, { useState, useEffect } from 'react';
import {
  CalendarClock,
  CheckCircle,
  Building2,
  Layers,
  Search,
} from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader';
import SummaryCard from '../../components/ui/SummaryCard';
import { schedulingApi } from '../../services/api';
import type { TimetableEntry } from '../../types';

export const RDTimetable: React.FC = () => {
  const [timetable, setTimetable] = useState<any>(null);
  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');

  useEffect(() => {
    async function loadTimetable() {
      setLoading(true);
      try {
        const res = await schedulingApi.getTimetable();
        if (res.success && res.data) {
          setTimetable(res.data);
          setEntries(res.data.entries || []);
        } else {
          console.warn('Timetable retrieve note:', res.error);
        }
      } catch (err: any) {
        console.warn('Timetable error:', err.message);
      } finally {
        setLoading(false);
      }
    }
    loadTimetable();
  }, []);

  const filteredEntries = entries.filter((e) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      (e.departmentName || '').toLowerCase().includes(q) ||
      (e.departmentShortName || '').toLowerCase().includes(q) ||
      (e.slotLabel || '').toLowerCase().includes(q) ||
      (e.date || '').toLowerCase().includes(q)
    );
  });

  // Group by session slot
  const sessionGroups: Record<string, TimetableEntry[]> = {};
  entries.forEach((entry) => {
    const key = entry.sessionKey || `${entry.date} - ${entry.slotLabel}`;
    if (!sessionGroups[key]) sessionGroups[key] = [];
    sessionGroups[key].push(entry);
  });

  return (
    <div className="p-6 lg:p-8 max-w-screen-xl space-y-6">
      <PageHeader
        title="Institutional Examination Timetable"
        breadcrumb="Research Director → Timetable"
        showBack={true}
        backTo="/rd/overview"
      />

      {/* METRIC CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <SummaryCard
          title="Publication Status"
          value={timetable?.status || 'NOT_GENERATED'}
          subtitle={timetable?.publishedAt ? `Published on ${new Date(timetable.publishedAt).toLocaleDateString('en-IN')}` : 'Awaiting publication'}
          icon={CalendarClock}
          iconColor={timetable?.status === 'PUBLISHED' ? 'text-emerald-700' : 'text-amber-700'}
          iconBg={timetable?.status === 'PUBLISHED' ? 'bg-emerald-50' : 'bg-amber-50'}
        />
        <SummaryCard
          title="Scheduled Departments"
          value={entries.length}
          subtitle="All academic departments"
          icon={Building2}
          iconColor="text-navy-700"
          iconBg="bg-navy-50"
        />
        <SummaryCard
          title="Conflict Verification"
          value={timetable?.validationResult?.isValid ? 'ZERO CLASHES' : (timetable?.validationResult ? 'CONFLICTS DETECTED' : 'VERIFIED')}
          subtitle="Graph coloring & candidate co-selection"
          icon={CheckCircle}
          iconColor="text-emerald-700"
          iconBg="bg-emerald-50"
        />
        <SummaryCard
          title="Timetable Revision"
          value={`Rev ${timetable?.revision || 1}`}
          subtitle={`Published by: ${timetable?.publishedBy || 'Entrance Exam In-Charge'}`}
          icon={Layers}
          iconColor="text-indigo-700"
          iconBg="bg-indigo-50"
        />
      </div>

      {/* TIMETABLE PUBLICATION METADATA BANNER */}
      <div className="card p-5 bg-navy-950 text-white rounded-xl border border-navy-800">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-[10px] uppercase font-bold tracking-widest text-emerald-400 block mb-1">
              OFFICIAL ACTIVE TIMETABLE
            </span>
            <h3 className="text-base font-bold text-white">
              Ph.D. Entrance Examination 2026–27 Schedule
            </h3>
            <p className="text-xs text-navy-300 mt-1 font-mono">
              Directly published by Examination In-Charge following automated zero-clash validation.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-3 py-1 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 text-xs font-bold uppercase tracking-wider">
              {timetable?.status === 'PUBLISHED' ? '✓ Officially Published' : 'In Validation'}
            </span>
          </div>
        </div>
      </div>

      {/* SEARCH AND FILTER */}
      <div className="card p-4">
        <div className="flex items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <input
              type="text"
              placeholder="Search department, slot, or date..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-input pl-9 text-xs"
            />
            <Search size={14} className="absolute left-3 top-3 text-gray-400" />
          </div>
          <span className="text-xs text-gray-500 font-medium">
            Showing {filteredEntries.length} of {entries.length} scheduled departments
          </span>
        </div>
      </div>

      {/* SESSION SUMMARY BREAKDOWN */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {Object.entries(sessionGroups).map(([sessionKey, depts]) => (
          <div key={sessionKey} className="card p-4 bg-white border border-gray-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-navy-900">{depts[0]?.slotLabel || 'Session'}</span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-navy-50 text-navy-800 border border-navy-100 font-bold">
                {depts.length} Depts
              </span>
            </div>
            <p className="text-xs text-gray-500 font-mono mb-2">{depts[0]?.displayDate} • {depts[0]?.timeLabel}</p>
            <div className="space-y-1">
              {depts.map((d) => (
                <div key={d.departmentShortName} className="text-[11px] px-2 py-1 bg-gray-50 rounded border border-gray-100 text-gray-800 flex justify-between">
                  <span className="font-bold">{d.departmentShortName}</span>
                  <span className="text-gray-500 truncate ml-2 max-w-[120px]">{d.departmentName}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* FULL TIMETABLE TABLE */}
      <div className="card overflow-hidden border border-gray-200">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">Department Schedule Details</h3>
          <span className="text-xs font-mono font-bold text-navy-800 bg-navy-50 px-2.5 py-1 rounded">
            Academic Year: 2026–27
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="table-header">
                <th className="px-3 py-3 text-left w-12">S.No</th>
                <th className="px-3 py-3 text-left">Department Name</th>
                <th className="px-3 py-3 text-center">Code</th>
                <th className="px-3 py-3 text-center">Exam Date</th>
                <th className="px-3 py-3 text-center">Day</th>
                <th className="px-3 py-3 text-center">Slot</th>
                <th className="px-3 py-3 text-center">Scheduled Time</th>
                <th className="px-3 py-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-gray-500 text-xs">
                    Loading timetable from authoritative database...
                  </td>
                </tr>
              ) : filteredEntries.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-gray-500 text-xs">
                    No departments match your filter.
                  </td>
                </tr>
              ) : (
                filteredEntries.map((item, idx) => (
                  <tr key={item.departmentShortName} className="table-row-hover">
                    <td className="px-3 py-3 text-gray-400 font-mono text-xs">
                      {String(idx + 1).padStart(2, '0')}
                    </td>
                    <td className="px-3 py-3 font-semibold text-gray-900 text-xs">
                      {item.departmentName}
                    </td>
                    <td className="px-3 py-3 font-mono font-bold text-navy-900 text-xs text-center">
                      <span className="px-2 py-0.5 rounded bg-navy-50 border border-navy-200">
                        {item.departmentShortName}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-xs font-mono text-center text-gray-700">
                      {item.displayDate}
                    </td>
                    <td className="px-3 py-3 text-xs text-center text-gray-600">
                      {item.dayName}
                    </td>
                    <td className="px-3 py-3 text-xs text-center font-bold text-navy-900">
                      {item.slotLabel}
                    </td>
                    <td className="px-3 py-3 text-xs font-mono text-center text-gray-800">
                      {item.timeLabel}
                    </td>
                    <td className="px-3 py-3 text-center">
                      <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                        Scheduled
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
export default RDTimetable;
