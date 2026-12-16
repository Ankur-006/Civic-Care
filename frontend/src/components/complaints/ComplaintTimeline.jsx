import React from 'react';
import { CheckCircle2, Clock, AlertTriangle, RotateCcw } from 'lucide-react';
import { LIFECYCLE_STEPS, STATUS_META } from '../../utils/constants';

function safeFormatDate(val) {
  if (!val) return 'Timestamp unavailable';
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleString();
}

export function ComplaintTimeline({ currentStatus = 'submitted', history }) {
  const safeHistory = Array.isArray(history) ? history : [];
  const visitedStatuses = new Set(safeHistory.map((h) => h.to_status).filter(Boolean));
  if (currentStatus) visitedStatuses.add(currentStatus);

  const activeIdx = LIFECYCLE_STEPS.indexOf(currentStatus);
  const isBranchStatus = ['reopened', 'escalated', 'awaiting_info', 'rejected'].includes(currentStatus);

  return (
    <div className="space-y-6">
      {isBranchStatus && (
        <div
          className={`p-3 rounded-xl border text-xs font-medium flex items-center gap-2 ${
            currentStatus === 'reopened'
              ? 'bg-orange-50 border-orange-200 text-orange-800 dark:bg-orange-950/30 dark:border-orange-800 dark:text-orange-200'
              : currentStatus === 'rejected'
              ? 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/30 dark:border-rose-800 dark:text-rose-200'
              : 'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-200'
          }`}
        >
          {currentStatus === 'reopened' ? <RotateCcw className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span>
            Current State: <strong>{STATUS_META[currentStatus]?.label || currentStatus}</strong>
          </span>
        </div>
      )}

      {/* Lifecycle Progress Stepper */}
      <div className="overflow-x-auto pb-2">
        <div className="flex items-center min-w-[600px] justify-between">
          {LIFECYCLE_STEPS.map((step, idx) => {
            const done = (activeIdx >= idx && activeIdx !== -1) || visitedStatuses.has(step);
            const label = STATUS_META[step]?.label || step;
            return (
              <div key={step} className="flex-1 flex flex-col items-center relative">
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold z-10 ${
                    done
                      ? 'bg-tealcare-600 text-white'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                  }`}
                >
                  {done ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
                </div>
                <span className="text-[11px] font-medium mt-1.5 text-center">{label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Immutable Audit History */}
      <div className="space-y-3">
        <h4 className="text-sm font-semibold">Complete Status History & Timestamps</h4>
        {safeHistory.length === 0 ? (
          <p className="text-xs text-slate-500">No status transitions recorded yet.</p>
        ) : (
          <ol className="border-l-2 border-civic-200 dark:border-civic-900 ml-2.5 space-y-4 pl-4">
            {safeHistory.map((h, idx) => (
              <li key={h.id || idx} className="relative">
                <span className="absolute -left-[23px] top-1 w-3 h-3 rounded-full bg-civic-600 ring-4 ring-white dark:ring-slate-950" />
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {STATUS_META[h.to_status]?.label || h.to_status || 'Update'}
                  </span>
                  <span className="text-slate-400 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {safeFormatDate(h.created_at)}
                  </span>
                  {h.changed_by_name && (
                    <span className="text-civic-600 dark:text-civic-400 font-medium">
                      • {h.changed_by_name}
                      {h.changed_by_role ? ` (${h.changed_by_role.replace(/_/g, ' ')})` : ''}
                    </span>
                  )}
                </div>
                {h.remarks && <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{h.remarks}</p>}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
