import type {
  UserProfile,
  UserSkill,
  UploadedDocument,
  LearningRoadmap,
  RoadmapObjective,
  SavedResource,
  WeeklyTask,
  LearningActivity,
  AssessmentResult,
  ProjectItem,
  AppNotification,
  AIConversation,
  AIMessage,
  UserSettings,
  FeedbackItem,
  LearnerWorkspaceData,
} from '../types/edupath';

const STORAGE_PREFIX = 'edupath_ws_v1_';

function storageKey(key: string): string {
  return `${STORAGE_PREFIX}${key}`;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(storageKey(key));
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/**
 * Writing can fail (private browsing, quota). We surface that once instead of
 * silently losing the learner's work, which used to look like data vanishing
 * after a reload.
 */
let storageFailed = false;

export function storageHealthy(): boolean {
  return !storageFailed;
}

function writeJson<T>(key: string, value: T): boolean {
  try {
    localStorage.setItem(storageKey(key), JSON.stringify(value));
    storageFailed = false;
    return true;
  } catch {
    storageFailed = true;
    return false;
  }
}

/** True when this browser already holds a learner profile (i.e. a returning visitor). */
export function hasStoredProfile(): boolean {
  try {
    const raw = localStorage.getItem(storageKey('profile'));
    return Boolean(raw && raw !== 'null');
  } catch {
    return false;
  }
}

/** Wipes every EDUPATH key in this browser. Used by Settings -> Reset workspace. */
export async function resetWorkspaceData(): Promise<void> {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(STORAGE_PREFIX)) keys.push(key);
    }
    keys.forEach((key) => localStorage.removeItem(key));
  } catch {
    // Nothing else to do: the next load will fall back to defaults.
  }
}

export function makeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function todayDateKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatTimestamp(ts: unknown): string {
  if (!ts) return '';
  if (typeof ts === 'string') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime())
      ? ts
      : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }
  return '';
}

export function formatDateTime(ts: unknown): string {
  if (!ts) return '';
  const d = typeof ts === 'string' ? new Date(ts) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function createDefaultProfile(uid: string): UserProfile {
  const now = new Date().toISOString();
  return {
    ownerId: uid,
    email: '',
    displayName: 'Learner',
    photoURL: '',
    existingSkills: [],
    programmingLanguages: [],
    interests: [],
    weeklyHours: 8,
    preferredLanguage: 'English',
    preferredFormat: 'Mixed (reading, projects, practice)',
    onboardingCompleted: false,
    role: 'learner',
    createdAt: now,
    updatedAt: now,
  };
}

export async function loadLearnerWorkspace(uid: string): Promise<LearnerWorkspaceData> {
  const profile = readJson<UserProfile | null>('profile', null) ?? createDefaultProfile(uid);
  return {
    profile,
    skills: readJson<UserSkill[]>('skills', []),
    documents: readJson<UploadedDocument[]>('documents', []),
    roadmaps: readJson<LearningRoadmap[]>('roadmaps', []),
    objectives: readJson<RoadmapObjective[]>('objectives', []),
    savedResources: readJson<SavedResource[]>('savedResources', []),
    tasks: readJson<WeeklyTask[]>('tasks', []),
    activities: readJson<LearningActivity[]>('activities', []),
    assessments: readJson<AssessmentResult[]>('assessments', []),
    projects: readJson<ProjectItem[]>('projects', []),
    achievements: [],
    notifications: readJson<AppNotification[]>('notifications', []),
    conversations: readJson<AIConversation[]>('conversations', []),
    settings: readJson<UserSettings | null>('settings', {
      ownerId: uid,
      theme: 'light',
      preferredDifficulty: 'beginner',
      emailNotifications: false,
      studyReminders: true,
      platformNotifications: true,
      includeProfileInAI: true,
      updatedAt: new Date().toISOString(),
    }),
  };
}

/** Applies the onboarding answers and seeds the skills the learner listed. */
export async function completeOnboarding(
  uid: string,
  updates: Partial<UserProfile>,
  seedSkills: string[],
): Promise<void> {
  await updateUserProfile(uid, { ...updates, onboardingCompleted: true });
  const existing = readJson<UserSkill[]>('skills', []);
  const known = new Set(existing.map((skill) => skill.name.toLowerCase()));
  for (const name of seedSkills.slice(0, 20)) {
    const trimmed = name.trim();
    if (!trimmed || known.has(trimmed.toLowerCase())) continue;
    known.add(trimmed.toLowerCase());
    await upsertSkill(uid, {
      name: trimmed,
      category: 'General',
      status: 'self_reported',
      priority: 'medium',
      evidence: 'Listed by the learner during onboarding; not yet assessed.',
      source: 'onboarding',
    });
  }
}

export async function updateUserProfile(uid: string, updates: Partial<UserProfile>): Promise<void> {
  const current = readJson<UserProfile>('profile', createDefaultProfile(uid));
  writeJson('profile', { ...current, ...updates, updatedAt: new Date().toISOString() });
}

export async function saveUserSettings(
  uid: string,
  settings: Omit<UserSettings, 'ownerId' | 'updatedAt'>,
): Promise<void> {
  writeJson('settings', {
    ownerId: uid,
    ...settings,
    updatedAt: new Date().toISOString(),
  });
}

// Skills
export async function upsertSkill(
  uid: string,
  skill: Omit<UserSkill, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<string> {
  const list = readJson<UserSkill[]>('skills', []);
  const now = new Date().toISOString();
  const id = existingId || makeId('skill');
  const record: UserSkill = {
    id,
    ownerId: uid,
    name: skill.name.slice(0, 120),
    category: skill.category.slice(0, 80),
    status: skill.status,
    priority: skill.priority,
    targetRole: (skill.targetRole ?? '').slice(0, 140),
    evidence: (skill.evidence ?? '').slice(0, 1000),
    scoringRationale: (skill.scoringRationale ?? '').slice(0, 600),
    recommendedAction: (skill.recommendedAction ?? '').slice(0, 600),
    source: (skill.source ?? 'manual').slice(0, 60),
    createdAt: existingId ? list.find((s) => s.id === existingId)?.createdAt ?? now : now,
    updatedAt: now,
  };
  const next = existingId ? list.map((s) => (s.id === existingId ? record : s)) : [record, ...list];
  writeJson('skills', next);
  return id;
}

export async function deleteSkill(_uid: string, skillId: string): Promise<void> {
  writeJson(
    'skills',
    readJson<UserSkill[]>('skills', []).filter((s) => s.id !== skillId),
  );
}

// Documents
export async function saveAnalyzedDocument(
  uid: string,
  payload: Omit<UploadedDocument, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = makeId('doc');
  const now = new Date().toISOString();
  const list = readJson<UploadedDocument[]>('documents', []);
  const record: UploadedDocument = {
    id,
    ownerId: uid,
    ...payload,
    createdAt: now,
    updatedAt: now,
  };
  writeJson('documents', [record, ...list]);
  return id;
}

export async function markDocumentReviewed(_uid: string, docId: string): Promise<void> {
  const list = readJson<UploadedDocument[]>('documents', []);
  writeJson(
    'documents',
    list.map((d) => (d.id === docId ? { ...d, reviewed: true, updatedAt: new Date().toISOString() } : d)),
  );
}

export async function deleteDocumentRecord(_uid: string, docId: string): Promise<void> {
  writeJson(
    'documents',
    readJson<UploadedDocument[]>('documents', []).filter((d) => d.id !== docId),
  );
}

// Roadmaps & Objectives
export async function createRoadmapWithObjectives(
  uid: string,
  payload: {
    title: string;
    objective: string;
    targetRole?: string;
    summary?: string;
    estimatedWeeks?: number;
    version: number;
    phases: Array<{
      phaseTitle: string;
      description: string;
      durationWeeks: number;
      prerequisites: string[];
      topics: string[];
      exercises: string[];
      miniProject: string;
      majorProject: string;
      assessment: string;
      objectives: Array<{ title: string; description: string; estimatedMinutes: number }>;
    }>;
  },
  _existingActiveIds: string[],
): Promise<string> {
  const roadmapId = makeId('roadmap');
  const now = new Date().toISOString();
  const existing = readJson<LearningRoadmap[]>('roadmaps', []).map((r) => ({ ...r, isActive: false }));
  const newRoadmap: LearningRoadmap = {
    id: roadmapId,
    ownerId: uid,
    title: payload.title.slice(0, 180),
    objective: payload.objective.slice(0, 800),
    targetRole: (payload.targetRole ?? '').slice(0, 140),
    summary: (payload.summary ?? '').slice(0, 2000),
    estimatedWeeks: Math.max(1, Math.min(200, payload.estimatedWeeks ?? 12)),
    version: payload.version,
    isActive: true,
    phases: payload.phases.map((p) => ({
      phaseTitle: p.phaseTitle,
      description: p.description,
      durationWeeks: p.durationWeeks,
      prerequisites: p.prerequisites,
      topics: p.topics,
      exercises: p.exercises,
      miniProject: p.miniProject,
      majorProject: p.majorProject,
      assessment: p.assessment,
    })),
    createdAt: now,
    updatedAt: now,
  };
  writeJson('roadmaps', [newRoadmap, ...existing]);

  const existingObjs = readJson<RoadmapObjective[]>('objectives', []);
  const newObjs: RoadmapObjective[] = [];
  payload.phases.forEach((phase, phaseIndex) => {
    phase.objectives.forEach((obj) => {
      newObjs.push({
        id: makeId('obj'),
        ownerId: uid,
        roadmapId,
        phaseIndex,
        phaseTitle: phase.phaseTitle,
        title: obj.title,
        description: obj.description,
        estimatedMinutes: Math.max(10, obj.estimatedMinutes || 60),
        completed: false,
        completedAt: '',
        createdAt: now,
        updatedAt: now,
      });
    });
  });
  writeJson('objectives', [...existingObjs, ...newObjs]);
  return roadmapId;
}

export async function toggleRoadmapObjective(
  uid: string,
  objective: RoadmapObjective,
  completed: boolean,
): Promise<void> {
  const list = readJson<RoadmapObjective[]>('objectives', []);
  const now = new Date().toISOString();
  writeJson(
    'objectives',
    list.map((o) =>
      o.id === objective.id
        ? { ...o, completed, completedAt: completed ? now : '', updatedAt: now }
        : o,
    ),
  );
  if (completed) {
    await recordActivity(uid, {
      type: 'objective_completed',
      title: `Completed objective: ${objective.title}`,
      category: objective.phaseTitle,
      minutes: objective.estimatedMinutes ?? 30,
      detail: `Roadmap phase: ${objective.phaseTitle}`,
    });
  }
}

// Saved Resources
export async function upsertSavedResource(
  uid: string,
  resource: {
    resourceId: string;
    title: string;
    url: string;
    category?: string;
    resourceType?: string;
    saved: boolean;
    completed: boolean;
    notes?: string;
  },
  _isNew: boolean,
): Promise<void> {
  const list = readJson<SavedResource[]>('savedResources', []);
  const now = new Date().toISOString();
  const idx = list.findIndex((r) => r.resourceId === resource.resourceId);
  const record: SavedResource = {
    id: resource.resourceId,
    ownerId: uid,
    ...resource,
    createdAt: idx >= 0 ? list[idx].createdAt : now,
    updatedAt: now,
  };
  if (idx >= 0) {
    list[idx] = record;
    writeJson('savedResources', list);
  } else {
    writeJson('savedResources', [record, ...list]);
  }
}

// Weekly Tasks
export async function createWeeklyTask(
  uid: string,
  task: Omit<WeeklyTask, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = makeId('task');
  const now = new Date().toISOString();
  const list = readJson<WeeklyTask[]>('tasks', []);
  writeJson('tasks', [{ id, ownerId: uid, ...task, createdAt: now, updatedAt: now }, ...list]);
  return id;
}

export async function updateWeeklyTask(
  _uid: string,
  taskId: string,
  updates: Partial<Omit<WeeklyTask, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>,
): Promise<void> {
  const list = readJson<WeeklyTask[]>('tasks', []);
  writeJson(
    'tasks',
    list.map((t) => (t.id === taskId ? { ...t, ...updates, updatedAt: new Date().toISOString() } : t)),
  );
}

export async function deleteWeeklyTask(_uid: string, taskId: string): Promise<void> {
  writeJson(
    'tasks',
    readJson<WeeklyTask[]>('tasks', []).filter((t) => t.id !== taskId),
  );
}

// Activities
export async function recordActivity(
  uid: string,
  activity: { type: string; title: string; category?: string; minutes: number; detail?: string },
): Promise<void> {
  const list = readJson<LearningActivity[]>('activities', []);
  const record: LearningActivity = {
    id: makeId('act'),
    ownerId: uid,
    type: activity.type,
    title: activity.title,
    category: activity.category ?? 'General',
    minutes: Math.max(0, activity.minutes),
    dateKey: todayDateKey(),
    detail: activity.detail ?? '',
    createdAt: new Date().toISOString(),
  };
  writeJson('activities', [record, ...list].slice(0, 300));
}

// Assessments
export async function saveAssessmentResult(
  uid: string,
  result: Omit<AssessmentResult, 'id' | 'ownerId' | 'createdAt'>,
): Promise<string> {
  const id = makeId('assess');
  const list = readJson<AssessmentResult[]>('assessments', []);
  writeJson('assessments', [
    { id, ownerId: uid, ...result, score: Math.round(result.score), createdAt: new Date().toISOString() },
    ...list,
  ]);
  await recordActivity(uid, {
    type: 'assessment_completed',
    title: `Practice assessment: ${result.topic} (${Math.round(result.score)}%)`,
    category: result.skillTag,
    minutes: Math.max(10, result.totalQuestions * 4),
    detail: `${result.correctCount}/${result.totalQuestions} correct`,
  });
  return id;
}

// Projects
export async function createProject(
  uid: string,
  project: Omit<ProjectItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = makeId('proj');
  const now = new Date().toISOString();
  const list = readJson<ProjectItem[]>('projects', []);
  writeJson('projects', [{ id, ownerId: uid, ...project, createdAt: now, updatedAt: now }, ...list]);
  return id;
}

export async function updateProject(
  uid: string,
  projectId: string,
  updates: Partial<Omit<ProjectItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>,
): Promise<void> {
  const list = readJson<ProjectItem[]>('projects', []);
  writeJson(
    'projects',
    list.map((p) => (p.id === projectId ? { ...p, ...updates, updatedAt: new Date().toISOString() } : p)),
  );
  if (updates.status === 'submitted') {
    await recordActivity(uid, {
      type: 'project_submitted',
      title: `Submitted project evidence`,
      category: 'Projects',
      minutes: 60,
      detail: updates.submissionUrl || updates.title || '',
    });
  }
}

export async function deleteProject(_uid: string, projectId: string): Promise<void> {
  writeJson(
    'projects',
    readJson<ProjectItem[]>('projects', []).filter((p) => p.id !== projectId),
  );
}

// Notifications
export async function createNotification(
  uid: string,
  n: { type: string; title: string; message: string },
): Promise<void> {
  const list = readJson<AppNotification[]>('notifications', []);
  writeJson('notifications', [
    { id: makeId('notif'), ownerId: uid, ...n, read: false, createdAt: new Date().toISOString() },
    ...list,
  ]);
}

export async function markNotificationRead(_uid: string, notificationId: string): Promise<void> {
  const list = readJson<AppNotification[]>('notifications', []);
  writeJson(
    'notifications',
    list.map((n) => (n.id === notificationId ? { ...n, read: true } : n)),
  );
}

export async function deleteNotification(_uid: string, notificationId: string): Promise<void> {
  writeJson(
    'notifications',
    readJson<AppNotification[]>('notifications', []).filter((n) => n.id !== notificationId),
  );
}

// Conversations & Messages
export async function createConversation(uid: string, title = 'New conversation'): Promise<string> {
  const id = makeId('conv');
  const now = new Date().toISOString();
  const list = readJson<AIConversation[]>('conversations', []);
  writeJson('conversations', [
    { id, ownerId: uid, title, lastMessagePreview: '', messageCount: 0, createdAt: now, updatedAt: now },
    ...list,
  ]);
  return id;
}

export async function renameConversation(_uid: string, convId: string, title: string): Promise<void> {
  const list = readJson<AIConversation[]>('conversations', []);
  writeJson(
    'conversations',
    list.map((c) =>
      c.id === convId
        ? { ...c, title: title.trim() || 'Untitled conversation', updatedAt: new Date().toISOString() }
        : c,
    ),
  );
}

export async function deleteConversation(_uid: string, convId: string): Promise<void> {
  writeJson(
    'conversations',
    readJson<AIConversation[]>('conversations', []).filter((c) => c.id !== convId),
  );
  try {
    localStorage.removeItem(storageKey(`msgs_${convId}`));
  } catch {
    // Ignore
  }
}

export async function loadMessages(_uid: string, convId: string): Promise<AIMessage[]> {
  return readJson<AIMessage[]>(`msgs_${convId}`, []);
}

/** Replaces a conversation transcript (used by Regenerate, so answers are not duplicated). */
export async function overwriteMessages(uid: string, convId: string, messages: AIMessage[]): Promise<void> {
  const trimmed = messages.slice(-200);
  writeJson(`msgs_${convId}`, trimmed);
  const last = [...trimmed].reverse().find((message) => message.role === 'assistant') ?? trimmed[trimmed.length - 1];
  const now = new Date().toISOString();
  const convs = readJson<AIConversation[]>('conversations', []);
  writeJson(
    'conversations',
    convs.map((c) =>
      c.id === convId
        ? {
            ...c,
            messageCount: trimmed.length,
            lastMessagePreview: (last?.content ?? '').replace(/\s+/g, ' ').slice(0, 180),
            updatedAt: now,
          }
        : c,
    ),
  );
  void uid;
}

export async function saveChatMessage(
  uid: string,
  convId: string,
  role: 'user' | 'assistant',
  content: string,
  nextCount: number,
  attachmentName?: string,
  newTitle?: string,
): Promise<string> {
  const msgId = makeId('msg');
  const now = new Date().toISOString();
  const msgs = readJson<AIMessage[]>(`msgs_${convId}`, []);
  writeJson(`msgs_${convId}`, [
    ...msgs,
    { id: msgId, ownerId: uid, role, content, attachmentName, createdAt: now },
  ]);

  const convs = readJson<AIConversation[]>('conversations', []);
  writeJson(
    'conversations',
    convs
      .map((c) =>
        c.id === convId
          ? {
              ...c,
              title: newTitle || c.title,
              lastMessagePreview: content.replace(/\s+/g, ' ').slice(0, 180),
              messageCount: nextCount,
              updatedAt: now,
            }
          : c,
      )
      .sort((a, b) => String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? ''))),
  );
  return msgId;
}

// Feedback & Support (local record)
export async function submitFeedback(
  uid: string,
  email: string,
  payload: { type: 'support' | 'bug' | 'feature' | 'feedback'; subject: string; message: string },
): Promise<void> {
  const list = readJson<FeedbackItem[]>('feedback', []);
  const now = new Date().toISOString();
  writeJson('feedback', [
    {
      id: makeId('fb'),
      ownerId: uid,
      email,
      ...payload,
      status: 'open',
      createdAt: now,
      updatedAt: now,
    },
    ...list,
  ]);
}

// Compute real streak / consistency from activity dateKeys
export function computeStudyStreak(activities: LearningActivity[]): number {
  const keys = new Set(activities.map((a) => a.dateKey));
  if (keys.size === 0) return 0;
  let streak = 0;
  const d = new Date();
  while (true) {
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (keys.has(key)) {
      streak++;
      d.setDate(d.getDate() - 1);
    } else if (streak === 0) {
      d.setDate(d.getDate() - 1);
      const yKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (keys.has(yKey)) {
        streak++;
        d.setDate(d.getDate() - 1);
      } else {
        break;
      }
    } else {
      break;
    }
  }
  return streak;
}
