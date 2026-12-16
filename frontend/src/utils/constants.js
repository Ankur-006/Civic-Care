export const STATUS_META = {
  draft: { label: 'Draft', color: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  submitted: { label: 'Submitted', color: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200' },
  under_review: { label: 'Under Review', color: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-200' },
  acknowledged: { label: 'Acknowledged', color: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200' },
  assigned: { label: 'Assigned', color: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-200' },
  in_progress: { label: 'In Progress', color: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200' },
  awaiting_info: { label: 'Awaiting Info', color: 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-200' },
  resolved: { label: 'Resolved', color: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200' },
  citizen_verified: { label: 'Citizen Verified', color: 'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-200' },
  closed: { label: 'Closed', color: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200' },
  rejected: { label: 'Rejected', color: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200' },
  reopened: { label: 'Reopened', color: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-200' },
  escalated: { label: 'Escalated', color: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200' },
};

export const SEVERITY_META = {
  low: { label: 'Low', badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200', pinColor: '#10b981' },
  medium: { label: 'Medium', badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200', pinColor: '#f59e0b' },
  high: { label: 'High', badge: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-200', pinColor: '#f97316' },
  critical: { label: 'Critical', badge: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200', pinColor: '#ef4444' },
};

export const LIFECYCLE_STEPS = [
  'submitted',
  'under_review',
  'acknowledged',
  'assigned',
  'in_progress',
  'resolved',
  'citizen_verified',
  'closed',
];

