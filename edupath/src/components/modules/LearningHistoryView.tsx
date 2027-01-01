import { useMemo, useState } from 'react';
import { History } from 'lucide-react';
import { formatDateTime } from '../../lib/db';
import type { LearnerWorkspaceData } from '../../types/edupath';

export function LearningHistoryView({ workspace }: { workspace: LearnerWorkspaceData }) {
  const [filterType, setFilterType] = useState('all');

  const types = useMemo(
    () => Array.from(new Set(workspace.activities.map((a) => a.type))),
    [workspace.activities],
  );

  const items = useMemo(
    () =>
      filterType === 'all'
        ? workspace.activities
        : workspace.activities.filter((a) => a.type === filterType),
    [workspace.activities, filterType],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Learning History
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Chronological log of completed objectives, assessments, scheduled tasks, and submissions.
          </p>
        </div>
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs self-start"
        >
          <option value="all">All activity types</option>
          {types.map((t) => (
            <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
          ))}
        </select>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
        {items.length === 0 ? (
          <div className="p-12 text-center">
            <History className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
            <p className="text-xs text-slate-500">No learning activity recorded yet.</p>
          </div>
        ) : (
          items.map((act) => (
            <div key={act.id} className="p-4 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{act.title}</p>
                <p className="text-xs text-slate-500 mt-0.5 capitalize">
                  {act.type.replace(/_/g, ' ')} · {act.category || 'General'} · {formatDateTime(act.createdAt)}
                </p>
              </div>
              <span className="font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
                {act.minutes}m
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
