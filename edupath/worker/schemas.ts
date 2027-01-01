/**
 * Zod schemas for every structured AI reply.
 *
 * Zod is the single source of truth: the same schema validates the model's JSON
 * in the Worker and is converted into the JSON Schema we send as
 * `response_format`, so the prompt, the validator and the UI can never drift
 * apart.
 *
 * `.default(...)` / `.catch(...)` are deliberate: a missing list becomes `[]`
 * and an out-of-range number is clamped instead of failing the whole request,
 * because a partly complete answer is far more useful to a learner than an
 * error dialog.
 */
import { z } from 'zod';

const text = (max = 2000) => z.string().trim().max(max).catch('').describe(`Plain text, up to ${max} characters.`);
const shortText = (max = 160) => text(max);
const list = <T extends z.ZodType>(item: T, max = 12) => z.array(item).max(max).default([]);

const difficulty = z.enum(['beginner', 'intermediate', 'advanced']).catch('beginner');

/* ------------------------------------------------------------------ */
/* Document analysis                                                    */
/* ------------------------------------------------------------------ */

export const documentSchema = z.object({
  summary: text(1200).describe('Concise factual summary of the document.'),
  education: list(text(240), 10),
  experience: list(text(240), 10),
  projects: list(text(240), 10),
  certifications: list(text(240), 10),
  extractedSkills: list(
    z.object({
      name: shortText(80),
      category: shortText(60),
      evidence: text(300).describe('Phrase copied from the document that supports this skill.'),
    }),
    30,
  ),
  missingInformation: list(text(240), 10),
  suggestions: list(text(240), 8),
});

export type DocumentAnalysis = z.infer<typeof documentSchema>;

/* ------------------------------------------------------------------ */
/* Skill gap analysis                                                   */
/* ------------------------------------------------------------------ */

export const skillGapSchema = z.object({
  overview: text(900),
  skills: list(
    z.object({
      name: shortText(80),
      category: shortText(60),
      status: z
        .enum(['demonstrated', 'developing', 'self_reported', 'not_assessed', 'missing'])
        .catch('not_assessed'),
      priority: z.enum(['critical', 'high', 'medium', 'low']).catch('medium'),
      evidence: text(400),
      scoringRationale: text(400),
      recommendedAction: text(400),
    }),
    16,
  ),
});

export type SkillGapAnalysis = z.infer<typeof skillGapSchema>;

/* ------------------------------------------------------------------ */
/* Roadmap                                                              */
/* ------------------------------------------------------------------ */

export const roadmapObjectiveSchema = z.object({
  title: shortText(140),
  description: text(400),
  estimatedMinutes: z.coerce.number().min(5).max(1200).catch(60),
});

export const roadmapPhaseSchema = z.object({
  phaseTitle: shortText(120),
  description: text(800),
  durationWeeks: z.coerce.number().min(1).max(52).catch(2),
  prerequisites: list(shortText(140), 8),
  topics: list(shortText(140), 12),
  exercises: list(text(240), 8),
  miniProject: text(400),
  majorProject: text(400),
  assessment: text(400),
  objectives: list(roadmapObjectiveSchema, 6),
});

export const roadmapSchema = z.object({
  title: shortText(140),
  summary: text(900),
  estimatedWeeks: z.coerce.number().min(1).max(200).catch(12),
  phases: list(roadmapPhaseSchema, 6),
});

export type RoadmapResponse = z.infer<typeof roadmapSchema>;

/* ------------------------------------------------------------------ */
/* Practice                                                             */
/* ------------------------------------------------------------------ */

export const practiceQuestionSchema = z.object({
  id: shortText(24),
  question: text(1200),
  type: z.enum(['mcq', 'open']).catch('open'),
  options: list(text(300), 6),
  correctIndex: z.coerce.number().int().min(0).max(5).catch(0),
  hint: text(400),
  explanation: text(1200),
  skillTag: shortText(80),
});

export const practiceSchema = z.object({
  title: shortText(140),
  questions: list(practiceQuestionSchema, 8),
});

export type PracticeResponse = z.infer<typeof practiceSchema>;

/* ------------------------------------------------------------------ */
/* Answer evaluation                                                    */
/* ------------------------------------------------------------------ */

export const evaluationSchema = z.object({
  score: z.coerce.number().min(0).max(100).catch(0),
  feedback: text(1200),
  strengths: list(text(300), 6),
  improvements: list(text(300), 6),
  nextStep: text(400),
});

export type EvaluationResponse = z.infer<typeof evaluationSchema>;

/* ------------------------------------------------------------------ */
/* Project ideas                                                        */
/* ------------------------------------------------------------------ */

export const projectSchema = z.object({
  title: shortText(140),
  description: text(700),
  difficulty,
  requiredSkills: list(shortText(80), 10),
  learningObjectives: list(text(240), 8),
  milestones: list(text(240), 8),
});

export const projectsSchema = z.object({
  projects: list(projectSchema, 5),
});

export type ProjectsResponse = z.infer<typeof projectsSchema>;

/* ------------------------------------------------------------------ */
/* JSON Schema views (for response_format)                              */
/* ------------------------------------------------------------------ */

function toJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const { $schema: _ignored, ...rest } = z.toJSONSchema(schema, { io: 'output' }) as Record<string, unknown>;
  return rest;
}

export const DOCUMENT_SCHEMA = toJsonSchema(documentSchema);
export const SKILL_GAP_SCHEMA = toJsonSchema(skillGapSchema);
export const ROADMAP_SCHEMA = toJsonSchema(roadmapSchema);
export const PRACTICE_SCHEMA = toJsonSchema(practiceSchema);
export const EVALUATION_SCHEMA = toJsonSchema(evaluationSchema);
export const PROJECTS_SCHEMA = toJsonSchema(projectsSchema);
