/**
 * Request validation. Client input is trimmed and clamped instead of rejected,
 * unless the field is genuinely required (an empty message, for example).
 *
 * These schemas bound cost as well as safety: history length, attachment text
 * and question counts all feed directly into the size of the AI prompt.
 */
import { z } from 'zod';

const text = (max: number) => z.string().transform((value) => value.slice(0, max));
const required = (min: number, max: number) => z.string().trim().min(min).transform((v) => v.slice(0, max));
const list = <T extends z.ZodType>(item: T, max: number) => z.array(item).transform((items) => items.slice(0, max));

const difficulty = z.enum(['beginner', 'intermediate', 'advanced']);

export const chatSchema = z.object({
  message: required(1, 8000),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: text(8000) }))
    // 20 recent turns is plenty of context and keeps the prompt inside budget.
    .transform((items) => items.slice(-20))
    .optional(),
  userContext: text(4000).optional(),
  attachmentText: text(12000).optional(),
  attachmentName: text(200).optional(),
  mode: z.enum(['balanced', 'socratic', 'interview', 'debug']).default('balanced'),
});

export const skillGapSchema = z.object({
  targetRole: required(2, 160),
  objective: text(800).optional(),
  currentSkills: list(
    z.object({ name: text(120), status: text(40), evidence: text(500).optional() }),
    50,
  ),
  assessmentSummary: text(1500).optional(),
});

export const roadmapSchema = z.object({
  objective: required(3, 800),
  targetRole: text(160).optional(),
  currentLevel: text(60).optional(),
  weeklyHours: z.number().transform((n) => Math.min(80, Math.max(1, n))).optional(),
  existingSkills: list(text(120), 40).optional(),
  skillGaps: list(text(120), 30).optional(),
});

export const practiceSchema = z.object({
  topic: required(2, 160),
  difficulty,
  mode: z.enum(['quiz', 'coding', 'concept', 'interview']),
  count: z.number().int().min(1).max(6).default(4),
});

export const evaluationSchema = z.object({
  question: required(3, 1500),
  userAnswer: required(1, 5000),
  expectedConcept: text(1500).optional(),
  difficulty: difficulty.default('intermediate'),
});

export const projectsSchema = z.object({
  targetRole: text(160).optional(),
  skills: list(text(100), 25).optional(),
  difficulty: difficulty.default('beginner'),
});

export const scheduleSchema = z.object({
  missedTasks: list(
    z.object({ title: text(200), estimatedMinutes: z.number(), dueDate: text(20) }),
    20,
  ),
  weeklyHours: z.number().transform((n) => Math.min(80, Math.max(1, n))).default(8),
  todayDate: text(20),
});

export type ChatRequest = z.output<typeof chatSchema>;
