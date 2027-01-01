import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activityStreak, buildLearnerContext } from '../src/lib/ai-context.ts';
import type { LearnerWorkspaceData } from '../src/types/edupath.ts';

function workspace(overrides: Partial<LearnerWorkspaceData> = {}): LearnerWorkspaceData {
  return {
    profile: {
      ownerId: 'local',
      displayName: 'Aswin',
      currentLevel: 'Beginner',
      targetRole: 'Cloud Engineer',
      weeklyHours: 10,
      interests: ['networking', 'security'],
      onboardingCompleted: true,
    },
    skills: [
      { id: 's1', ownerId: 'local', name: 'Python', category: 'Language', status: 'demonstrated', priority: 'high' },
      { id: 's2', ownerId: 'local', name: 'Terraform', category: 'Cloud', status: 'self_reported', priority: 'high' },
    ],
    documents: [],
    roadmaps: [
      {
        id: 'r1',
        ownerId: 'local',
        title: 'Cloud path',
        objective: 'Become a cloud engineer',
        version: 1,
        isActive: true,
        phases: [{ phaseTitle: 'Foundations', description: '', durationWeeks: 4, prerequisites: [], topics: [], exercises: [], miniProject: '', majorProject: '', assessment: '' }],
      },
    ],
    objectives: [
      { id: 'o1', ownerId: 'local', roadmapId: 'r1', phaseIndex: 0, phaseTitle: 'Foundations', title: 'Networking basics', completed: false },
      { id: 'o2', ownerId: 'local', roadmapId: 'r1', phaseIndex: 0, phaseTitle: 'Foundations', title: 'Linux shell', completed: false },
    ],
    savedResources: [],
    tasks: [],
    activities: [],
    assessments: [
      { id: 'a1', ownerId: 'local', topic: 'Linux', skillTag: 'linux', difficulty: 'beginner', score: 80, totalQuestions: 5, correctCount: 4, passed: true },
    ],
    projects: [],
    achievements: [],
    notifications: [],
    conversations: [],
    settings: { ownerId: 'local', theme: 'system', includeProfileInAI: true },
    ...overrides,
  };
}

test('context summarises profile, verified skills and roadmap progress', () => {
  const context = buildLearnerContext(workspace(), { today: new Date('2027-01-01T10:00:00') });
  assert.match(context, /Target role: Cloud Engineer/);
  assert.match(context, /Assessment-demonstrated: Python/);
  assert.match(context, /Self-reported only: Terraform/);
  assert.match(context, /0\/2 objectives done/);
  assert.match(context, /Next objectives: Networking basics/);
  assert.match(context, /avg 80%/);
});

test('context is omitted when the learner paused profile context', () => {
  assert.equal(buildLearnerContext(workspace(), { includeProfile: false }), '');
});

test('context never exceeds the prompt budget', () => {
  const big = workspace({
    skills: Array.from({ length: 60 }, (_, index) => ({
      id: `s${index}`,
      ownerId: 'local',
      name: `Skill ${index} with a deliberately long descriptive name for padding`,
      category: 'General',
      status: 'developing' as const,
      priority: 'medium' as const,
    })),
  });
  assert.ok(buildLearnerContext(big).length <= 2501);
});

test('activity streak counts consecutive days backwards from today', () => {
  const today = new Date('2027-01-01T09:00:00');
  const activities = [
    { id: '1', ownerId: 'local', type: 'x', title: 't', minutes: 30, dateKey: '2027-01-01' },
    { id: '2', ownerId: 'local', type: 'x', title: 't', minutes: 30, dateKey: '2026-12-31' },
    { id: '3', ownerId: 'local', type: 'x', title: 't', minutes: 30, dateKey: '2026-12-30' },
    { id: '4', ownerId: 'local', type: 'x', title: 't', minutes: 30, dateKey: '2026-12-27' },
  ];
  assert.equal(activityStreak(activities, today), 3);
  assert.equal(activityStreak([], today), 0);
});
