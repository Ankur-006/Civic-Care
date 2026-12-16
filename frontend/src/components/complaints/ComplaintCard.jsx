import React from 'react';
import { Link } from 'react-router-dom';
import { MapPin, ThumbsUp, Clock, ArrowRight } from 'lucide-react';
import { StatusBadge, SeverityBadge, DemoBadge } from '../ui/Badges';

export function ComplaintCard({ complaint, onEndorse }) {
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between gap-3">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <span className="font-mono text-xs font-bold text-civic-700 dark:text-civic-400">
            {complaint.tracking_id}
          </span>
          <div className="flex items-center gap-1.5">
            <DemoBadge isDemo={complaint.isDemo || complaint.is_demo} />
            <SeverityBadge severity={complaint.severity} />
            <StatusBadge status={complaint.status} />
          </div>
        </div>

        <h3 className="font-semibold text-base text-slate-900 dark:text-slate-100 line-clamp-2">
          {complaint.title}
        </h3>
        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">
          {complaint.description}
        </p>

        <div className="mt-3 space-y-1 text-xs text-slate-500 dark:text-slate-400">
          {complaint.address && (
            <div className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-tealcare-600 shrink-0" />
              <span className="truncate">{complaint.address}</span>
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>
              {complaint.department_name || 'Pending Department'} • Priority {complaint.priority_score || 50}/100
            </span>
          </div>
        </div>
      </div>

      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
        {onEndorse ? (
          <button
            type="button"
            onClick={() => onEndorse(complaint.id)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-civic-50 hover:text-civic-700 dark:bg-slate-800 dark:hover:bg-slate-700"
          >
            <ThumbsUp className="w-3.5 h-3.5" />
            <span>Endorse ({complaint.endorsement_count || 0})</span>
          </button>
        ) : (
          <span className="text-xs text-slate-500">{complaint.endorsement_count || 0} endorsements</span>
        )}

        <Link
          to={`/track/${encodeURIComponent(complaint.tracking_id || complaint.id || '')}`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-civic-700 dark:text-civic-400 hover:underline"
        >
          <span>View & Track</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}

