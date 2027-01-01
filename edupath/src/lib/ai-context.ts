/**
 * Builds the learner context that is sent to EDUPATH AI.
 *
 * Two rules shape this file:
 * 1. Budget: the context is capped (default 2500 characters). A profile dump
 *    pushes the real question out of the model's context window and makes
 *    answers less specific, not more.
 * 2. Signal over noise: only facts that should change the answer are included
 *    (level, goal, verified vs claimed skills, where the roadmap is stuck,
 *    what is due, how practice is trending).
 */
import type { LearnerWorkspaceData } from '../types/edupath';

const MAX_CONTEXT_CHARS = 2500;

function lines(items: Array<string | false | undefined>): string {
  return items.filter(Boolean).join('\n');
}

function daysBetween(a: Date, b: Date): number {
  return Math.round((a.getTime() - b.getTime()) / 86_400_000);
}

/** Consecutive days with at least one logged activity. */
export function activityStreak(activities: LearnerWorkspaceData['activities'], today = new Date()): number {
  const days = new Set(activities.map((a) => a.dateKey));
  let streak = 0;
  for (let offset = 0; offset < 365; offset++) {
    const day = new Date(today);
    day.setDate(day.getDate() - offset);
    const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
    if (days.has(key)) streak++;
    else if (offset > 0) break;
  }
  return streak;
}

export function buildLearnerContext(
  workspace: LearnerWorkspaceData,
  options: { includeProfile?: boolean; today?: Date } = {},
): string {
  if (options.includeProfile === false) return '';
  const today = options.today ?? new Date();
  const { profile } = workspace;
  const parts: string[] = [];

  if (profile) {
    parts.push(
      lines([
        `Name: ${profile.displayName || 'Learner'}`,
        profile.currentLevel && `Self-reported level: ${profile.currentLevel}`,
        profile.educationLevel && `Education: ${profile.educationLevel}${profile.institution ? ` (${profile.institution})` : ''}`,
        profile.targetRole && `Target role: ${profile.targetRole}`,
        profile.careerObjectives && `Stated objective: ${profile.careerObjectives.slice(0, 300)}`,
        profile.interests?.length ? `Interests: ${profile.interests.slice(0, 8).join(', ')}` : '',
        `Weekly study time: ${profile.weeklyHours ?? 8}h`,
        profile.preferredFormat && `Preferred format: ${profile.preferredFormat}`,
        profile.preferredLanguage && `Preferred language: ${profile.preferredLanguage}`,
      ]),
    );
  }

  if (workspace.skills.length) {
    const byStatus = (status: string) =>
      workspace.skills
        .filter((s) => s.status === status)
        .slice(0, 8)
        .map((s) => s.name);
    const demonstrated = byStatus('demonstrated');
    const developing = byStatus('developing');
    const claimed = byStatus('self_reported');
    parts.push(
      lines([
        'Skill evidence (do not upgrade a skill beyond this classification):',
        demonstrated.length ? `- Assessment-demonstrated: ${demonstrated.join(', ')}` : '- Assessment-demonstrated: none yet',
        developing.length ? `- Developing: ${developing.join(', ')}` : '',
        claimed.length ? `- Self-reported only: ${claimed.join(', ')}` : '',
      ]),
    );
  }

  const activeRoadmap = workspace.roadmaps.find((roadmap) => roadmap.isActive);
  if (activeRoadmap) {
    const objectives = workspace.objectives.filter((o) => o.roadmapId === activeRoadmap.id);
    const done = objectives.filter((o) => o.completed);
    const next = objectives.filter((o) => !o.completed).slice(0, 3).map((o) => o.title);
    const phase = activeRoadmap.phases[Math.min(
      activeRoadmap.phases.length - 1,
      Math.max(0, objectives.filter((o) => o.completed).reduce((max, o) => Math.max(max, o.phaseIndex), 0)),
    )];
    parts.push(
      lines([
        `Active roadmap: "${activeRoadmap.title}" (${done.length}/${objectives.length} objectives done)`,
        phase && `Current phase: ${phase.phaseTitle}`,
        next.length ? `Next objectives: ${next.join('; ')}` : '',
      ]),
    );
  }

  if (workspace.assessments.length) {
    const recent = workspace.assessments
      .slice(0, 5)
      .map((a) => `${a.topic} ${Math.round(a.score)}% (${a.difficulty}, ${a.passed ? 'passed' : 'not passed'})`);
    const average = Math.round(
      workspace.assessments.slice(0, 5).reduce((sum, a) => sum + a.score, 0) / Math.min(5, workspace.assessments.length),
    );
    parts.push(`Recent assessments (avg ${average}%): ${recent.join('; ')}`);
  }

  const openTasks = workspace.tasks.filter((t) => t.status !== 'completed' && t.status !== 'missed');
  if (openTasks.length) {
    const due = openTasks
      .slice()
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 4)
      .map((t) => {
        const overdue = daysBetween(today, new Date(`${t.dueDate}T00:00:00`)) < 0;
        return `${t.title} (${t.dueDate}${overdue ? ', overdue' : ''})`;
      });
    parts.push(`Open schedule items: ${due.join('; ')}`);
  }

  if (workspace.projects.length) {
    const projects = workspace.projects
      .slice(0, 4)
      .map((p) => {
        const done = p.milestones.filter((m) => m.completed).length;
        return `${p.title} [${p.status}, ${done}/${p.milestones.length} milestones]`;
      });
    parts.push(`Projects: ${projects.join('; ')}`);
  }

  const streak = activityStreak(workspace.activities, today);
  const minutesThisWeek = workspace.activities
    .filter((a) => daysBetween(today, new Date(`${a.dateKey}T00:00:00`)) <= 6)
    .reduce((sum, a) => sum + a.minutes, 0);
  if (workspace.activities.length) {
    parts.push(`Momentum: ${streak}-day streak, ${Math.round(minutesThisWeek / 60)}h logged in the last 7 days`);
  }

  const context = parts.filter(Boolean).join('\n');
  return context.length > MAX_CONTEXT_CHARS ? `${context.slice(0, MAX_CONTEXT_CHARS)}…` : context;
}
