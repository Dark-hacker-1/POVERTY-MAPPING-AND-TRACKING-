import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { computeStudyStreak } from '../../lib/db';
import type { LearnerWorkspaceData } from '../../types/edupath';

const SKILL_COLORS: Record<string, string> = {
  demonstrated: '#0D9488',
  developing: '#2563EB',
  self_reported: '#64748B',
  not_assessed: '#D97706',
  missing: '#E11D48',
};

export function AnalyticsView({ workspace }: { workspace: LearnerWorkspaceData }) {
  const [range, setRange] = useState<'week' | 'month'>('week');

  const daysCount = range === 'week' ? 7 : 30;
  const activitySeries = useMemo(() => {
    const out: Array<{ label: string; minutes: number }> = [];
    for (let i = daysCount - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const label =
        range === 'week'
          ? d.toLocaleDateString(undefined, { weekday: 'short' })
          : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      const minutes = workspace.activities
        .filter((a) => a.dateKey === key)
        .reduce((s, a) => s + a.minutes, 0);
      out.push({ label, minutes });
    }
    return out;
  }, [workspace.activities, daysCount, range]);

  const skillDistribution = useMemo(() => {
    const counts: Record<string, number> = {
      demonstrated: 0,
      developing: 0,
      self_reported: 0,
      not_assessed: 0,
      missing: 0,
    };
    workspace.skills.forEach((s) => {
      counts[s.status] = (counts[s.status] ?? 0) + 1;
    });
    return Object.entries(counts)
      .filter(([, v]) => v > 0)
      .map(([name, value]) => ({ name: name.replace('_', ' '), key: name, value }));
  }, [workspace.skills]);

  const assessmentTrend = useMemo(
    () =>
      [...workspace.assessments]
        .reverse()
        .slice(-12)
        .map((a, idx) => ({ name: `#${idx + 1}`, score: a.score, topic: a.topic })),
    [workspace.assessments],
  );

  const totalMinutes = activitySeries.reduce((s, x) => s + x.minutes, 0);
  const completedObjectives = workspace.objectives.filter((o) => o.completed).length;
  const submittedProjects = workspace.projects.filter((p) => p.status === 'submitted').length;
  const completedResources = workspace.savedResources.filter((r) => r.completed).length;
  const streak = computeStudyStreak(workspace.activities);
  const avgScore =
    workspace.assessments.length > 0
      ? Math.round(workspace.assessments.reduce((s, a) => s + a.score, 0) / workspace.assessments.length)
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Progress Analytics
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Learning activity is tracked separately from assessment-verified skill proficiency.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 self-start">
          <button
            type="button"
            onClick={() => setRange('week')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              range === 'week' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
            }`}
          >
            Weekly
          </button>
          <button
            type="button"
            onClick={() => setRange('month')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              range === 'month' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
            }`}
          >
            Monthly
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: range === 'week' ? '7-Day Minutes' : '30-Day Minutes', val: `${totalMinutes}m` },
          { label: 'Objectives Done', val: `${completedObjectives}/${workspace.objectives.length}` },
          { label: 'Avg Assessment', val: avgScore !== null ? `${avgScore}%` : '—' },
          { label: 'Projects Submitted', val: `${submittedProjects}` },
          { label: 'Resources Done', val: `${completedResources} · ${streak}d streak` },
        ].map((stat) => (
          <div
            key={stat.label}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4"
          >
            <p className="text-[11px] text-slate-500">{stat.label}</p>
            <p className="mt-1.5 font-mono text-xl font-semibold text-slate-900 dark:text-white tabular-nums">
              {stat.val}
            </p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-4">
            {range === 'week' ? 'Weekly' : 'Monthly'} Study Activity (Minutes)
          </h2>
          {totalMinutes === 0 ? (
            <p className="py-16 text-center text-xs text-slate-500">No study minutes recorded in this window yet.</p>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activitySeries}>
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} width={32} />
                  <Tooltip />
                  <Bar dataKey="minutes" fill="#4F46E5" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-4">
            Skill Classification Breakdown
          </h2>
          {skillDistribution.length === 0 ? (
            <p className="py-16 text-center text-xs text-slate-500">Add or analyze skills to view breakdown.</p>
          ) : (
            <div className="h-52 w-full flex flex-col sm:flex-row items-center gap-4">
              <div className="h-48 w-full sm:w-1/2">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={skillDistribution} dataKey="value" nameKey="name" innerRadius={40} outerRadius={70} paddingAngle={2}>
                      {skillDistribution.map((entry) => (
                        <Cell key={entry.key} fill={SKILL_COLORS[entry.key] || '#64748B'} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="space-y-1.5 text-xs">
                {skillDistribution.map((s) => (
                  <li key={s.key} className="flex items-center gap-2 capitalize">
                    <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: SKILL_COLORS[s.key] }} />
                    <span className="text-slate-600 dark:text-slate-300">{s.name}:</span>
                    <span className="font-mono tabular-nums font-medium">{s.value}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-4">
          Assessment Performance Trend
        </h2>
        {assessmentTrend.length === 0 ? (
          <p className="py-12 text-center text-xs text-slate-500">Complete Practice Lab sessions to chart assessment performance.</p>
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={assessmentTrend}>
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} width={32} />
                <Tooltip />
                <Line type="monotone" dataKey="score" stroke="#0D9488" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </div>
  );
}
