import React, { useState, useEffect } from 'react';
import { Clock, RefreshCw } from 'lucide-react';
import { reminderApi } from '../../services/api';

interface ReminderItem {
  action: string;
  actionLabel: string;
  dueAt: string;
  dueAtFormatted?: string;
  status: 'PENDING' | 'DUE' | 'OVERDUE' | 'COMPLETED';
  completed: boolean;
  message: string;
  sessionId?: string;
  sessionDate?: string;
  sessionStartTime?: string;
}

interface SessionReminderGroup {
  sessionId: string;
  sessionDate: string;
  sessionStartTime: string;
  sessionStartFormatted?: string;
  paperWorkflowState: string;
  sessionStatus: string;
  reminders: ReminderItem[];
}

export const ReminderBanner: React.FC<{ roleName?: string }> = ({ roleName }) => {
  const [sessionGroups, setSessionGroups] = useState<SessionReminderGroup[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const fetchReminders = async () => {
    setIsLoading(true);
    try {
      const res = await reminderApi.getAllReminders();
      if (res.success && Array.isArray(res.sessions)) {
        setSessionGroups(res.sessions);
      }
    } catch {
      // Quiet fail if network/endpoint unavailable
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchReminders();
    const timer = setInterval(fetchReminders, 60000);
    return () => clearInterval(timer);
  }, []);

  const allReminders = sessionGroups.flatMap((g) => g.reminders);
  const activeReminders = allReminders.filter((r) => r.status === 'DUE' || r.status === 'OVERDUE');

  // Do not show banner if there are no active/due tasks
  if (activeReminders.length === 0) {
    return null;
  }

  return (
    <div className="bg-white rounded-lg border border-slate-200 shadow-xs overflow-hidden mb-6">
      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
        <div className="flex items-center gap-2 text-slate-800 font-semibold text-xs tracking-wide">
          <Clock size={15} className="text-navy-700" />
          <span>Scheduled Action Due {roleName ? `(${roleName})` : ''}</span>
          <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-navy-800 text-white">
            {activeReminders.length} Pending Action{activeReminders.length > 1 ? 's' : ''}
          </span>
        </div>
        <button
          onClick={fetchReminders}
          disabled={isLoading}
          className="text-xs text-slate-600 hover:text-slate-900 flex items-center gap-1 font-medium cursor-pointer"
        >
          <RefreshCw size={12} className={isLoading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      <div className="p-3.5 space-y-2.5">
        {activeReminders.map((rem, idx) => (
          <div
            key={idx}
            className="p-3 rounded border border-slate-200 bg-slate-50/50 flex items-start justify-between gap-3 text-slate-800"
          >
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-bold text-xs text-slate-900">{rem.actionLabel}</span>
                <span
                  className={`px-1.5 py-0.5 text-[10px] font-semibold rounded uppercase ${
                    rem.status === 'OVERDUE'
                      ? 'bg-rose-100 text-rose-800 border border-rose-200'
                      : 'bg-amber-100 text-amber-800 border border-amber-200'
                  }`}
                >
                  {rem.status}
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{rem.message}</p>
            </div>
            {rem.dueAtFormatted && (
              <div className="text-right shrink-0">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 block font-mono">Scheduled</span>
                <span className="text-xs font-mono font-medium text-slate-700">{rem.dueAtFormatted}</span>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
