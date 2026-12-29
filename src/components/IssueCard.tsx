import { Link } from 'react-router-dom';
import { CalendarDays, MapPin, Users } from 'lucide-react';
import type { Issue } from '../types';
import { dateLabel, issuePath, statusLabel } from '../lib/utils';

const statusColors: Record<string, string> = {
  RESOLVED: 'bg-emerald-50 text-emerald-700',
  IN_PROGRESS: 'bg-amber-50 text-amber-700',
  CLAIMED: 'bg-amber-50 text-amber-700',
  AWAITING_CITIZEN_CONFIRMATION: 'bg-sky-50 text-sky-700',
  DISPUTED: 'bg-rose-50 text-rose-700',
  OPEN: 'bg-red-50 text-red-700',
  REOPENED: 'bg-red-50 text-red-700',
};

export function StatusPill({ status }: { status: string }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${statusColors[status] || 'bg-slate-100 text-slate-700'}`}>
      {statusLabel(status)}
    </span>
  );
}

export function IssueCard({ issue }: { issue: Issue }) {
  const path = issuePath(issue);
  const location = [issue.locality, issue.city, issue.district].filter(Boolean).join(', ');

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-soft">
      <div className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-teal-700">{issue.category}</span>
          <StatusPill status={issue.status} />
        </div>
        <Link to={path} className="mt-3 block text-lg font-bold text-slate-900 hover:text-teal-800">
          {issue.title}
        </Link>
        <p className="mt-2 line-clamp-2 text-sm leading-6 text-slate-600">{issue.description}</p>
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-500">
          <span className="flex items-center gap-1"><MapPin size={14} />{location || 'Location unavailable'}</span>
          <span className="flex items-center gap-1"><CalendarDays size={14} />{dateLabel(issue.created_at)}</span>
          <span className="flex items-center gap-1"><Users size={14} />{issue.volunteer_count ?? 0} volunteers</span>
        </div>
        <div className="mt-4 flex items-center justify-between gap-3 border-t pt-3">
          <span className="font-mono text-xs text-slate-400">{issue.issue_code}</span>
          <Link to={path} className="text-sm font-semibold text-teal-800">View details →</Link>
        </div>
      </div>
    </article>
  );
}
