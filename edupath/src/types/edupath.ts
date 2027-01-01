export type SkillStatus = 'demonstrated' | 'developing' | 'self_reported' | 'not_assessed' | 'missing';
export type SkillPriority = 'critical' | 'high' | 'medium' | 'low';
export type DifficultyLevel = 'beginner' | 'intermediate' | 'advanced';
export type ThemePreference = 'light' | 'dark' | 'system';

export type NavSection =
  | 'dashboard'
  | 'ai'
  | 'roadmap'
  | 'resources'
  | 'practice'
  | 'projects'
  | 'schedule'
  | 'analytics'
  | 'history'
  | 'notifications'
  | 'help'
  | 'profile'
  | 'settings';

export interface UserProfile {
  ownerId: string;
  email?: string;
  displayName: string;
  photoURL?: string;
  educationLevel?: string;
  institution?: string;
  currentLevel?: string;
  existingSkills?: string[];
  programmingLanguages?: string[];
  interests?: string[];
  careerObjectives?: string;
  targetRole?: string;
  previousProjects?: string;
  certifications?: string;
  weeklyHours?: number;
  preferredFormat?: string;
  preferredLanguage?: string;
  onboardingCompleted: boolean;
  role?: 'learner';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserSkill {
  id: string;
  ownerId: string;
  name: string;
  category: string;
  status: SkillStatus;
  priority: SkillPriority;
  targetRole?: string;
  evidence?: string;
  scoringRationale?: string;
  recommendedAction?: string;
  source?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExtractedSkillItem {
  name: string;
  category: string;
  evidence: string;
}

export interface UploadedDocument {
  id: string;
  ownerId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  summary: string;
  education?: string[];
  experience?: string[];
  projects?: string[];
  certifications?: string[];
  extractedSkills?: ExtractedSkillItem[];
  missingInformation?: string[];
  suggestions?: string[];
  reviewed: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoadmapPhase {
  phaseTitle: string;
  description: string;
  durationWeeks: number;
  prerequisites: string[];
  topics: string[];
  exercises: string[];
  miniProject: string;
  majorProject: string;
  assessment: string;
}

export interface LearningRoadmap {
  id: string;
  ownerId: string;
  title: string;
  objective: string;
  targetRole?: string;
  summary?: string;
  estimatedWeeks?: number;
  version: number;
  isActive: boolean;
  phases: RoadmapPhase[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoadmapObjective {
  id: string;
  ownerId: string;
  roadmapId: string;
  phaseIndex: number;
  phaseTitle: string;
  title: string;
  description?: string;
  estimatedMinutes?: number;
  completed: boolean;
  completedAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CatalogResource {
  id: string;
  title: string;
  url: string;
  provider: string;
  category: string;
  resourceType: string;
  difficulty: DifficultyLevel;
  description: string;
}

export interface SavedResource {
  id: string;
  ownerId: string;
  resourceId: string;
  title: string;
  url: string;
  category?: string;
  resourceType?: string;
  saved: boolean;
  completed: boolean;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'missed';
export type TaskPriority = 'high' | 'medium' | 'low';

export interface WeeklyTask {
  id: string;
  ownerId: string;
  title: string;
  description?: string;
  category?: string;
  dueDate: string;
  estimatedMinutes: number;
  status: TaskStatus;
  priority: TaskPriority;
  reminderEnabled?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LearningActivity {
  id: string;
  ownerId: string;
  type: string;
  title: string;
  category?: string;
  minutes: number;
  dateKey: string;
  detail?: string;
  createdAt?: unknown;
}

export interface AssessmentResult {
  id: string;
  ownerId: string;
  topic: string;
  skillTag: string;
  difficulty: DifficultyLevel;
  mode?: string;
  score: number;
  totalQuestions: number;
  correctCount: number;
  passed: boolean;
  feedback?: string;
  createdAt?: unknown;
}

export interface ProjectMilestone {
  id: string;
  title: string;
  completed: boolean;
}

export interface ProjectItem {
  id: string;
  ownerId: string;
  title: string;
  description?: string;
  difficulty: DifficultyLevel;
  requiredSkills?: string[];
  learningObjectives?: string[];
  milestones: ProjectMilestone[];
  notes?: string;
  status: 'planning' | 'in_progress' | 'submitted';
  submissionUrl?: string;
  submissionNotes?: string;
  submittedAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Achievement {
  id: string;
  ownerId: string;
  key: string;
  name: string;
  description: string;
  relatedActivity?: string;
  earnedAt?: unknown;
}

export interface AppNotification {
  id: string;
  ownerId: string;
  type: string;
  title: string;
  message: string;
  read: boolean;
  createdAt?: unknown;
}

export interface AIConversation {
  id: string;
  ownerId: string;
  title: string;
  lastMessagePreview?: string;
  messageCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AIMessage {
  id: string;
  ownerId: string;
  role: 'user' | 'assistant';
  content: string;
  attachmentName?: string;
  createdAt?: unknown;
}

export interface UserSettings {
  ownerId: string;
  theme: ThemePreference;
  preferredDifficulty?: DifficultyLevel;
  emailNotifications?: boolean;
  studyReminders?: boolean;
  platformNotifications?: boolean;
  includeProfileInAI: boolean;
  updatedAt?: unknown;
}

export interface FeedbackItem {
  id: string;
  ownerId: string;
  email?: string;
  type: 'support' | 'bug' | 'feature' | 'feedback';
  subject: string;
  message: string;
  status: 'open' | 'reviewing' | 'resolved';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLog {
  id: string;
  actorId: string;
  action: string;
  target: string;
  createdAt?: unknown;
}

export interface LearnerWorkspaceData {
  profile: UserProfile | null;
  skills: UserSkill[];
  documents: UploadedDocument[];
  roadmaps: LearningRoadmap[];
  objectives: RoadmapObjective[];
  savedResources: SavedResource[];
  tasks: WeeklyTask[];
  activities: LearningActivity[];
  assessments: AssessmentResult[];
  projects: ProjectItem[];
  achievements: Achievement[];
  notifications: AppNotification[];
  conversations: AIConversation[];
  settings: UserSettings | null;
}

export interface IntegrationAvailability {
  edupathAi: { configured: boolean };
  youtube: { configured: boolean };
  github: { configured: boolean };
  googleCalendar: { configured: boolean };
  googleDrive: { configured: boolean };
}
