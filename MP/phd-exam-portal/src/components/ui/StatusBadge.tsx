import React from 'react';
import type { ScheduleStatus, SubmissionStatus, EvaluationStatus, ResultProcessingStatus } from '../../types';

interface StatusBadgeProps {
  status: ScheduleStatus | SubmissionStatus | EvaluationStatus | ResultProcessingStatus | string;
  size?: 'sm' | 'md';
}

const statusConfig: Record<string, { label: string; classes: string }> = {
  NOT_GENERATED:           { label: 'Not Generated',         classes: 'bg-gray-100 text-gray-600 border-gray-200' },
  GENERATED:               { label: 'Generated',             classes: 'bg-blue-50 text-blue-700 border-blue-200' },
  VALIDATING:              { label: 'Validating…',           classes: 'bg-amber-50 text-amber-700 border-amber-200' },
  VALIDATED:               { label: 'Validated',              classes: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  READY:                   { label: 'Ready for Publishing',   classes: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  PUBLISHED:               { label: 'Published',              classes: 'bg-navy-900 text-white border-navy-900' },
  'Not Published':         { label: 'Not Published',         classes: 'bg-gray-100 text-gray-600 border-gray-200' },
  Scheduled:               { label: 'Scheduled',             classes: 'bg-amber-50 text-amber-800 border-amber-200 font-medium' },
  Upcoming:                { label: 'Upcoming',               classes: 'bg-amber-50 text-amber-700 border-amber-200' },
  'In Progress':           { label: 'In Progress',           classes: 'bg-emerald-50 text-emerald-800 border-emerald-300 font-semibold' },
  Completed:               { label: 'Completed',              classes: 'bg-gray-100 text-gray-700 border-gray-200' },
  Closed:                  { label: 'Closed',                 classes: 'bg-slate-100 text-slate-700 border-slate-300 font-medium' },
  'Evaluation Pending':    { label: 'Evaluation Pending',    classes: 'bg-amber-50 text-amber-700 border-amber-200' },
  'Evaluation Completed':   { label: 'Evaluation Completed',  classes: 'bg-blue-50 text-blue-700 border-blue-200' },
  'Ready to Publish':      { label: 'Ready to Publish',      classes: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  Published:               { label: 'Published',              classes: 'bg-navy-900 text-white border-navy-900' },
  Pending:                 { label: 'Pending',                classes: 'bg-amber-50 text-amber-700 border-amber-200' },
  Processing:              { label: 'Processing',             classes: 'bg-purple-50 text-purple-700 border-purple-200' },
  Ready:                   { label: 'Ready',                  classes: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  Draft:                   { label: 'Draft',                  classes: 'bg-amber-50 text-amber-800 border-amber-200 font-semibold' },
  'Not Started':           { label: 'Not Started',           classes: 'bg-slate-100 text-slate-600 border-slate-200' },
  Submitted:               { label: 'Submitted',             classes: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  'Auto-Submitted':        { label: 'Auto-Submitted',        classes: 'bg-purple-50 text-purple-700 border-purple-200' },
  Evaluated:               { label: 'Evaluated',             classes: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  Verified:                { label: 'Verified',              classes: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  'Awaiting Verification': { label: 'Awaiting Verification', classes: 'bg-amber-50 text-amber-800 border-amber-200 font-medium' },
  'Pending Processing':    { label: 'Pending Processing',    classes: 'bg-blue-50 text-blue-800 border-blue-200 font-semibold' },
  'Pending Evaluation':    { label: 'Pending Evaluation',    classes: 'bg-amber-50 text-amber-800 border-amber-200 font-medium' },
  'Pending Verification':  { label: 'Pending Verification',  classes: 'bg-blue-50 text-blue-800 border-blue-200 font-medium' },
  Processed:               { label: 'Processed',              classes: 'bg-indigo-50 text-indigo-800 border-indigo-200 font-semibold' },
  'Ready for Publishing':  { label: 'Ready for Publishing',  classes: 'bg-emerald-100 text-emerald-900 border-emerald-300 font-bold' },
  'Open for Examination':  { label: 'Open for Exam',          classes: 'bg-emerald-100 text-emerald-900 border-emerald-300 font-bold' },
  Absent:                  { label: 'Absent',                 classes: 'bg-rose-50 text-rose-700 border-rose-200 font-medium' },
  Unpublished:             { label: 'Unpublished',            classes: 'bg-slate-100 text-slate-700 border-slate-300 font-medium' },
};

const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'sm' }) => {
  const config = statusConfig[status] ?? { label: status, classes: 'bg-gray-100 text-gray-600 border-gray-200' };
  const sizeClass = size === 'md' ? 'px-3 py-1 text-xs' : 'px-2.5 py-0.5 text-xs';

  return (
    <span className={`inline-flex items-center font-medium rounded border ${sizeClass} ${config.classes}`}>
      {config.label}
    </span>
  );
};

export default StatusBadge;
