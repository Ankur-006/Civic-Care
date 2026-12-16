import React from 'react';
import { STATUS_META, SEVERITY_META } from '../../utils/constants';

export function StatusBadge({ status }) {
  const meta = STATUS_META[status] || { label: status, color: 'bg-slate-100 text-slate-800' };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${meta.color}`}>
      {meta.label}
    </span>
  );
}

export function SeverityBadge({ severity }) {
  const meta = SEVERITY_META[severity] || SEVERITY_META.medium;
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${meta.badge}`}>
      {meta.label}
    </span>
  );
}

export function DemoBadge({ isDemo }) {
  if (!isDemo) return null;
  return (
    <span
      title="Sample demonstration record"
      className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200 border border-amber-300/60"
    >
      Demo Data
    </span>
  );
}

