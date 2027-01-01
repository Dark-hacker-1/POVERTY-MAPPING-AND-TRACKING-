import { useMemo } from 'react';
import {
  ArrowRight,
  Compass,
  MessageSquare,
  CheckCircle2,
  CalendarDays,
  BookOpen,
  FolderGit2,
} from 'lucide-react';
import { computeStudyStreak, formatDateTime } from '../../lib/db';
import { VERIFIED_RESOURCES_CATALOG } from '../../lib/resources-catalog';
import type { LearnerWorkspaceData, NavSection } from '../../types/edupath';

interface DashboardViewProps {
  data: LearnerWorkspaceData;
  onNavigate: (section: NavSection, aiPrompt?: string) => void;
}

export function DashboardView({ data, onNavigate }: DashboardViewProps) {
  const { profile, skills, roadmaps, objectives, tasks, activities, projects, conversations } = data;

  const activeRoadmap = roadmaps.find((r) => r.isActive) ?? roadmaps[0] ?? null;
  const activeObjectives = useMemo(
    () => (activeRoadmap ? objectives.filter((o) => o.roadmapId === activeRoadmap.id) : []),
    [activeRoadmap, objectives],
  );
  const completedObjectives = activeObjectives.filter((o) => o.completed).length;
  const roadmapProgress =
    activeObjectives.length > 0 ? Math.round((completedObjectives / activeObjectives.length) * 100) : 0;

  const demonstratedSkills = skills.filter((s) => s.status === 'demonstrated');
  const developingSkills = skills.filter((s) => s.status === 'developing');
  const gapSkills = skills.filter((s) => s.status === 'missing' || s.status === 'not_assessed');

  const pendingTasks = tasks.filter((t) => t.status === 'pending' || t.status === 'in_progress');
  const completedTasks = tasks.filter((t) => t.status === 'completed');

  const streakDays = useMemo(() => computeStudyStreak(activities), [activities]);

  // Real 7-day study minutes chart
  const weeklyChartData = useMemo(() => {
    const days: Array<{ label: string; key: string; minutes: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const label = d.toLocaleDateString(undefined, { weekday: 'short' });
      const minutes = activities
        .filter((a) => a.dateKey === key)
        .reduce((sum, a) => sum + (a.minutes || 0), 0);
      days.push({ label, key, minutes });
    }
    return days;
  }, [activities]);

  const weeklyMinutesTotal = weeklyChartData.reduce((sum, d) => sum + d.minutes, 0);
  const peakMinutes = Math.max(...weeklyChartData.map((d) => d.minutes), 0);

  // Recommend real resources aligned to user interests / skill gaps
  const recommendedResources = useMemo(() => {
    const terms = [
      ...(profile?.interests ?? []),
      ...(gapSkills.map((g) => g.category)),
      ...(gapSkills.map((g) => g.name)),
    ].map((t) => t.toLowerCase());

    if (terms.length === 0) {
      return VERIFIED_RESOURCES_CATALOG.slice(0, 4);
    }

    const scored = VERIFIED_RESOURCES_CATALOG.map((r) => {
      const hay = `${r.title} ${r.category} ${r.description}`.toLowerCase();
      const score = terms.reduce((acc, term) => (term && hay.includes(term) ? acc + 1 : acc), 0);
      return { r, score };
    });
    return scored
      .sort((a, b) => b.score - a.score)
      .slice(0, 4)
      .map((item) => item.r);
  }, [profile?.interests, gapSkills]);

  const greetingName = profile?.displayName?.split(' ')[0] || 'Learner';

  return (
    <div className="space-y-8">
      {/* Header Welcome */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            {profile?.targetRole ? `Target role: ${profile.targetRole}` : 'Exploring learning pathways'}
            {profile?.weeklyHours ? ` · ${profile.weeklyHours} hrs/week available` : ''}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Welcome back, {greetingName}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            {profile?.careerObjectives ||
              'Set a learning objective or ask EDUPATH AI to map your skills into a personalized study roadmap.'}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('roadmap')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Compass className="w-4 h-4" />
            Roadmap
          </button>
          <button
            type="button"
            onClick={() => onNavigate('ai')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white transition-colors whitespace-nowrap"
          >
            <MessageSquare className="w-4 h-4" />
            Ask EDUPATH AI
          </button>
        </div>
      </div>

      {/* Real Computed Metrics Strip (Zero Hardcoded Data) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">Roadmap Progress</p>
          <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
            {roadmapProgress}%
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {completedObjectives} of {activeObjectives.length} objectives
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">Skills Demonstrated</p>
          <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
            {demonstratedSkills.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {developingSkills.length} developing · {gapSkills.length} gaps
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">Tasks Completed</p>
          <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
            {completedTasks.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {pendingTasks.length} pending
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">7-Day Activity</p>
          <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
            {weeklyMinutesTotal}m
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {streakDays}-day consistency streak
          </p>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Weekly Learning Activity Chart */}
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Weekly Learning Activity
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Recorded minutes from completed objectives, assessments, and project work.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
            >
              View analytics
            </button>
          </div>
          {weeklyMinutesTotal === 0 ? (
            <div className="h-52 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg p-6">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">No study activity logged yet</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                Complete a roadmap objective, Practice Lab quiz, or project submission to start populating your real activity chart.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('practice')}
                className="mt-4 px-3.5 py-2 text-xs font-medium rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white transition-colors"
              >
                Open Practice Lab
              </button>
            </div>
          ) : (
            <div className="h-56 w-full flex items-end gap-1.5 sm:gap-2.5 pt-2" role="img" aria-label="Study minutes per day for the last seven days">
              {weeklyChartData.map((day) => {
                const height = Math.max(3, Math.round((day.minutes / Math.max(1, peakMinutes)) * 100));
                return (
                  <div key={day.key} className="flex-1 h-full flex flex-col items-center justify-end gap-1.5">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {day.minutes > 0 ? day.minutes : ''}
                    </span>
                    <div
                      className="w-full rounded-t bg-indigo-600/90 hover:bg-indigo-500 transition-colors"
                      style={{ height: `${day.minutes > 0 ? height : 3}%` }}
                      title={`${day.label}: ${day.minutes} minutes`}
                    />
                    <span className="text-[11px] text-slate-400">{day.label}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Current Roadmap Snapshot */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Current Roadmap
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('roadmap')}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
            >
              Manage
            </button>
          </div>
          {activeRoadmap ? (
            <div className="flex-1 flex flex-col justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {activeRoadmap.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Version {activeRoadmap.version} · {activeRoadmap.phases.length} phases
                  {activeRoadmap.estimatedWeeks ? ` · ~${activeRoadmap.estimatedWeeks} weeks` : ''}
                </p>
                <div className="mt-4 h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-teal-600 transition-all duration-300"
                    style={{ width: `${roadmapProgress}%` }}
                  />
                </div>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {completedObjectives} of {activeObjectives.length} objectives completed
                </p>

                <div className="mt-5 space-y-2.5">
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300">Upcoming objectives</p>
                  {activeObjectives
                    .filter((o) => !o.completed)
                    .slice(0, 3)
                    .map((obj) => (
                      <div
                        key={obj.id}
                        className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 mt-0.5 shrink-0" />
                        <span className="truncate">{obj.title}</span>
                      </div>
                    ))}
                  {activeObjectives.filter((o) => !o.completed).length === 0 && (
                    <p className="text-xs text-teal-600 dark:text-teal-400">
                      All objectives on this roadmap are marked complete.
                    </p>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg px-4">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">No active roadmap yet</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Run a skill-gap check or generate a phased roadmap tailored to your goal.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('roadmap')}
                className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                Create roadmap
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Bottom 3-Column Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Skill Gaps & Status */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Priority Skill Gaps
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('roadmap')}
              className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Analyze
            </button>
          </div>
          {gapSkills.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-6">
              {skills.length === 0
                ? 'No skills recorded yet. Complete onboarding or run a Skill Gap Analysis.'
                : 'No missing or unassessed skills flagged right now.'}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {gapSkills.slice(0, 5).map((s) => (
                <li key={s.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{s.name}</span>
                  <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                    {s.priority} · {s.status.replace('_', ' ')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Recent AI Conversations & Projects */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Recent Activity & Chats
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('ai')}
              className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Open AI
            </button>
          </div>
          {conversations.length === 0 && projects.length === 0 ? (
            <div className="py-4 space-y-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Start a conversation with EDUPATH AI or add a practical project to track progress.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('ai', 'Analyze my skills and suggest where I should focus first.')}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-1 hover:underline"
              >
                Ask EDUPATH AI where to start <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {conversations.slice(0, 3).map((c) => (
                <li key={c.id} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => onNavigate('ai')}
                    className="text-left min-w-0 hover:text-indigo-600 dark:hover:text-indigo-400"
                  >
                    <p className="font-medium text-slate-800 dark:text-slate-200 truncate">{c.title}</p>
                    <p className="text-slate-400 truncate mt-0.5">{formatDateTime(c.updatedAt)}</p>
                  </button>
                  <MessageSquare className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                </li>
              ))}
              {projects.slice(0, 2).map((p) => (
                <li key={p.id} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => onNavigate('projects')}
                    className="text-left min-w-0 hover:text-indigo-600 dark:hover:text-indigo-400"
                  >
                    <p className="font-medium text-slate-800 dark:text-slate-200 truncate">{p.title}</p>
                    <p className="text-slate-400 mt-0.5 capitalize">{p.status.replace('_', ' ')}</p>
                  </button>
                  <FolderGit2 className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Recommended Verified Resources */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Recommended Resources
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('resources')}
              className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Browse all
            </button>
          </div>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {recommendedResources.map((res) => (
              <li key={res.id} className="py-2.5">
                <a
                  href={res.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group block text-xs"
                >
                  <p className="font-medium text-slate-800 dark:text-slate-200 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{res.title}</span>
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 mt-0.5 pl-5">
                    {res.provider} · {res.difficulty}
                  </p>
                </a>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => onNavigate('schedule')}
            className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 w-full flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
          >
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="w-3.5 h-3.5" />
              {pendingTasks.length} scheduled pending {pendingTasks.length === 1 ? 'task' : 'tasks'}
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>
      </div>
    </div>
  );
}
