import React from 'react';
import type { ValidationResult } from '../../types';
import { CheckCircle2, AlertOctagon, ShieldCheck, ShieldAlert, RefreshCw, AlertTriangle } from 'lucide-react';
import Button from '../ui/Button';

interface ValidationPanelProps {
  result: ValidationResult | null;
  onValidate: () => void;
  isValidating: boolean;
  isGenerated: boolean;
  onEditDepartment?: (departmentId: number) => void;
}

const ValidationPanel: React.FC<ValidationPanelProps> = ({
  result,
  onValidate,
  isValidating,
  isGenerated,
  onEditDepartment,
}) => {
  const unscheduled = result?.unscheduledDepartments || [];

  return (
    <div className="card overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">Schedule Validation</h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Automated conflict verification across department assignments and session slots.
          </p>
        </div>
        {result && (
          <span className={`text-xs font-semibold px-2.5 py-1 rounded border ${
            result.isValid
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-red-50 text-red-800 border-red-200'
          }`}>
            {result.isValid ? 'Validation Passed' : 'Action Required'}
          </span>
        )}
      </div>

      <div className="p-5">
        {!isGenerated && !result && (
          <div className="py-8 text-center bg-gray-50/50 rounded-lg border border-dashed border-gray-200">
            <ShieldCheck size={32} className="text-gray-300 mx-auto mb-2" />
            <p className="text-sm font-medium text-gray-600">Verification Pending Timetable Generation</p>
            <p className="text-xs text-gray-400 mt-1 max-w-md mx-auto">
              Please generate the examination timetable in Section 1 to enable schedule validation.
            </p>
          </div>
        )}

        {isGenerated && !result && (
          <div className="p-4 bg-navy-50/60 border border-navy-100 rounded-lg flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-md bg-navy-100 flex items-center justify-center text-navy-800 shrink-0">
                <ShieldCheck size={18} />
              </div>
              <div>
                <p className="text-sm font-medium text-navy-950">Timetable Ready for Validation</p>
                <p className="text-xs text-navy-600 mt-0.5">
                  Execute verification to ensure conflict-free department session assignments.
                </p>
              </div>
            </div>
            <Button
              variant="primary"
              icon={ShieldCheck}
              loading={isValidating}
              onClick={onValidate}
            >
              Validate Schedule
            </Button>
          </div>
        )}

        {result && (
          <div className="space-y-5">
            {/* Simple Clean Status Header */}
            <div className={`rounded-lg border p-4 transition-all ${
              result.isValid
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                    result.isValid ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                  }`}>
                    {result.isValid ? <CheckCircle2 size={20} /> : <AlertOctagon size={20} />}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-bold">
                        {result.isValid ? 'Timetable Validated: Conflict-Free' : 'Scheduling Conflict Detected'}
                      </h4>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider ${
                        result.isValid
                          ? 'bg-emerald-200/80 text-emerald-800'
                          : 'bg-rose-200/80 text-rose-800'
                      }`}>
                        {result.isValid ? 'Validated' : 'Action Required'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {result.isValid
                        ? `All ${result.totalDepartments} departments conflict-free across 4 sessions.`
                        : 'Overlapping department examinations or unscheduled departments detected.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center sm:flex-col sm:items-end justify-between text-xs shrink-0 font-medium">
                  <span className="text-slate-500">Scheduled:</span>
                  <span className="font-bold font-mono text-emerald-800">
                    {result.departmentsScheduled} / {result.totalDepartments} Departments
                  </span>
                </div>
              </div>

              {/* Unscheduled Departments Banner */}
              {unscheduled.length > 0 && (
                <div className="mt-4 pt-4 border-t border-red-100/80">
                  <div className="flex items-center gap-3 bg-red-50/70 p-3.5 rounded-md border border-red-200/90 text-red-900">
                    <AlertTriangle size={18} className="text-red-600 shrink-0" />
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide">
                        Unscheduled Departments ({unscheduled.length}):
                      </p>
                      <p className="text-xs text-red-800 mt-0.5">
                        {unscheduled.join(', ')} — Must be assigned to complete timetable.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Prominent Conflicting Departments Summary Banner */}
              {!result.isValid && result.conflicts && result.conflicts.length > 0 && (
                <div className="mt-4 pt-4 border-t border-red-100/80">
                  <div className="flex items-center gap-3 bg-red-50/70 p-3.5 rounded-md border border-red-200/90">
                    <span className="text-xs font-bold text-red-900 uppercase tracking-wide shrink-0">
                      Conflicting Departments:
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {Array.from(new Set(result.conflicts.flatMap(c => c.conflictingDepts || []).map(d => JSON.stringify(d))))
                        .map(str => JSON.parse(str) as { id: number; name: string; shortName: string })
                        .map((dept) => (
                          <span
                            key={dept.id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white text-red-950 font-semibold text-xs border border-red-200 shadow-2xs"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-red-600" />
                            <strong className="text-red-900">{dept.shortName}</strong> — {dept.name}
                          </span>
                        ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Formal Discrepancy Register (Shown only when conflicts exist) */}
            {result.conflicts && result.conflicts.length > 0 && (
              <div className="border border-red-200 rounded-lg overflow-hidden">
                <div className="bg-red-800 text-white px-4 py-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldAlert size={15} className="text-red-200" />
                    <span className="text-xs font-semibold uppercase tracking-wider">
                      Schedule Discrepancy Report ({result.conflicts.length} Conflict{result.conflicts.length > 1 ? 's' : ''})
                    </span>
                  </div>
                  <span className="text-xs text-red-200">Mandatory Resolution</span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-red-50/60 border-b border-red-100 text-red-900 font-semibold">
                        <th className="px-4 py-2.5 text-left">Examination Window</th>
                        <th className="px-4 py-2.5 text-left">Constraint Description</th>
                        <th className="px-4 py-2.5 text-left">Conflicting Departments</th>
                        <th className="px-4 py-2.5 text-left">Resolution Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-red-100/70 bg-white">
                      {result.conflicts.map((conflict, idx) => (
                        <tr key={idx} className="hover:bg-red-50/30">
                          <td className="px-4 py-3 font-medium text-gray-900 whitespace-nowrap align-top">
                            <div className="font-semibold text-gray-900">{conflict.date}</div>
                            <div className="text-gray-500 font-mono text-[11px] mt-0.5">{conflict.slotLabel} · {conflict.time}</div>
                          </td>
                          <td className="px-4 py-3 text-gray-700 font-medium align-top">
                            {conflict.disciplineGroup || conflict.description}
                          </td>
                          <td className="px-4 py-3 align-top">
                            <div className="space-y-1.5">
                              {(conflict.conflictingDepts || []).map((dept) => (
                                <div
                                  key={dept.id}
                                  className="flex items-center justify-between gap-2 p-1.5 px-2 rounded bg-red-50/70 border border-red-200/80"
                                >
                                  <div className="flex items-center gap-2">
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-white text-red-900 border border-red-200">
                                      {dept.shortName}
                                    </span>
                                    <span className="font-medium text-gray-900 text-xs">
                                      {dept.name}
                                    </span>
                                  </div>
                                  {onEditDepartment && (
                                    <button
                                      type="button"
                                      onClick={() => onEditDepartment(dept.id)}
                                      className="px-2.5 py-1 rounded bg-white hover:bg-navy-900 hover:text-white text-navy-800 text-xs font-semibold border border-gray-300 transition-colors shrink-0 shadow-2xs"
                                    >
                                      Edit Slot
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-gray-600 leading-relaxed align-top">
                            Reassign one of the departments to another session to clear this conflict.
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Action Bar */}
            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-gray-500">
                {result.isValid
                  ? 'All departments scheduled with zero conflicts.'
                  : 'Publication is locked until all scheduling discrepancies are resolved.'}
              </span>
              <Button
                variant="secondary"
                icon={RefreshCw}
                size="sm"
                loading={isValidating}
                onClick={onValidate}
              >
                Re-validate Schedule
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ValidationPanel;
