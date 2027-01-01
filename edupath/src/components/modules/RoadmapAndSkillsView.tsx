import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Compass,
  CheckCircle2,
  Circle,
  Loader2,
  Plus,
  Trash2,
  Upload,
  FileText,
  Sparkles,
  AlertCircle,
  Check,
  History,
} from 'lucide-react';
import { apiJson, apiUpload } from '../../lib/api';
import {
  createRoadmapWithObjectives,
  deleteDocumentRecord,
  deleteSkill,
  markDocumentReviewed,
  saveAnalyzedDocument,
  toggleRoadmapObjective,
  upsertSkill,
  formatTimestamp,
} from '../../lib/db';
import type {
  ExtractedSkillItem,
  LearnerWorkspaceData,
  SkillPriority,
  SkillStatus,
} from '../../types/edupath';

interface RoadmapAndSkillsViewProps {
  uid: string;
  workspace: LearnerWorkspaceData;
  onRefresh: () => Promise<void>;
}

const STATUS_LABELS: Record<SkillStatus, string> = {
  demonstrated: 'Demonstrated',
  developing: 'Developing',
  self_reported: 'Self-reported',
  not_assessed: 'Not yet assessed',
  missing: 'Missing',
};

const STATUS_COLORS: Record<SkillStatus, string> = {
  demonstrated: 'text-teal-700 dark:text-teal-300',
  developing: 'text-blue-700 dark:text-blue-300',
  self_reported: 'text-slate-600 dark:text-slate-400',
  not_assessed: 'text-amber-700 dark:text-amber-300',
  missing: 'text-rose-700 dark:text-rose-300',
};

type SubTab = 'roadmap' | 'skills' | 'documents';

interface DraftDocAnalysis {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  summary: string;
  education: string[];
  experience: string[];
  projects: string[];
  certifications: string[];
  extractedSkills: ExtractedSkillItem[];
  missingInformation: string[];
  suggestions: string[];
}

export function RoadmapAndSkillsView({ uid, workspace, onRefresh }: RoadmapAndSkillsViewProps) {
  const [tab, setTab] = useState<SubTab>('roadmap');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Roadmap state
  const [objectiveInput, setObjectiveInput] = useState(workspace.profile?.careerObjectives || '');
  const [targetRoleInput, setTargetRoleInput] = useState(workspace.profile?.targetRole || '');
  const [weeklyHoursInput, setWeeklyHoursInput] = useState(workspace.profile?.weeklyHours ?? 8);
  const [generatingRoadmap, setGeneratingRoadmap] = useState(false);
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);
  const [selectedRoadmapId, setSelectedRoadmapId] = useState<string | null>(
    workspace.roadmaps.find((r) => r.isActive)?.id ?? workspace.roadmaps[0]?.id ?? null,
  );

  // Skill Gap state
  const [gapRole, setGapRole] = useState(workspace.profile?.targetRole || '');
  const [analyzingGaps, setAnalyzingGaps] = useState(false);
  const [gapOverview, setGapOverview] = useState('');
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillCategory, setNewSkillCategory] = useState('Programming');
  const [newSkillStatus, setNewSkillStatus] = useState<SkillStatus>('self_reported');
  const [newSkillPriority, setNewSkillPriority] = useState<SkillPriority>('medium');

  // Document Intelligence state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [draftDoc, setDraftDoc] = useState<DraftDocAnalysis | null>(null);
  const [selectedExtracted, setSelectedExtracted] = useState<Record<string, boolean>>({});
  const [savingDoc, setSavingDoc] = useState(false);

  const activeRoadmap = useMemo(() => {
    if (selectedRoadmapId) {
      return workspace.roadmaps.find((r) => r.id === selectedRoadmapId) ?? workspace.roadmaps[0] ?? null;
    }
    return workspace.roadmaps.find((r) => r.isActive) ?? workspace.roadmaps[0] ?? null;
  }, [selectedRoadmapId, workspace.roadmaps]);

  const roadmapObjectives = useMemo(
    () => (activeRoadmap ? workspace.objectives.filter((o) => o.roadmapId === activeRoadmap.id) : []),
    [activeRoadmap, workspace.objectives],
  );

  const completedCount = roadmapObjectives.filter((o) => o.completed).length;
  const progressPct =
    roadmapObjectives.length > 0 ? Math.round((completedCount / roadmapObjectives.length) * 100) : 0;

  const handleGenerateRoadmap = async (e?: FormEvent) => {
    e?.preventDefault();
    setError('');
    setNotice('');
    const obj = objectiveInput.trim() || targetRoleInput.trim();
    if (!obj) {
      setError('Enter a learning objective or target role first.');
      return;
    }
    if (workspace.roadmaps.length > 0 && !confirmRegenerate) {
      setConfirmRegenerate(true);
      return;
    }

    setGeneratingRoadmap(true);
    setConfirmRegenerate(false);
    try {
      const gapNames = workspace.skills
        .filter((s) => s.status === 'missing' || s.status === 'developing')
        .map((s) => s.name);
      const existingNames = workspace.skills
        .filter((s) => s.status === 'demonstrated' || s.status === 'self_reported')
        .map((s) => s.name);

      const generated = await apiJson<{
        title: string;
        summary: string;
        estimatedWeeks: number;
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
      }>('/api/ai/generate-roadmap', {
        body: {
          objective: obj,
          targetRole: targetRoleInput.trim() || undefined,
          currentLevel: workspace.profile?.currentLevel || 'Beginner',
          weeklyHours: Number(weeklyHoursInput) || 8,
          existingSkills: existingNames,
          skillGaps: gapNames,
        },
      });

      const nextVersion =
        workspace.roadmaps.reduce((max, r) => Math.max(max, r.version || 1), 0) + 1;
      const oldActiveIds = workspace.roadmaps.filter((r) => r.isActive).map((r) => r.id);

      const newId = await createRoadmapWithObjectives(
        uid,
        {
          title: generated.title,
          objective: obj,
          targetRole: targetRoleInput.trim(),
          summary: generated.summary,
          estimatedWeeks: generated.estimatedWeeks,
          version: nextVersion,
          phases: generated.phases,
        },
        oldActiveIds,
      );
      setSelectedRoadmapId(newId);
      setNotice(`Saved roadmap version ${nextVersion}. Previous versions remain preserved in history.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate roadmap.');
    } finally {
      setGeneratingRoadmap(false);
    }
  };

  const handleToggleObjective = async (objId: string, nextCompleted: boolean) => {
    const obj = workspace.objectives.find((o) => o.id === objId);
    if (!obj) return;
    await toggleRoadmapObjective(uid, obj, nextCompleted);
    await onRefresh();
  };

  const handleAnalyzeSkillGaps = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!gapRole.trim()) {
      setError('Enter a target role or objective to analyze skill gaps.');
      return;
    }
    setAnalyzingGaps(true);
    try {
      const assessmentSummary = workspace.assessments
        .slice(0, 10)
        .map((a) => `${a.skillTag} (${a.topic}): ${a.score}% [${a.difficulty}]`)
        .join('; ');
      const res = await apiJson<{
        overview: string;
        skills: Array<{
          name: string;
          category: string;
          status: SkillStatus;
          priority: SkillPriority;
          evidence: string;
          scoringRationale: string;
          recommendedAction: string;
        }>;
      }>('/api/ai/skill-gap', {
        body: {
          targetRole: gapRole.trim(),
          objective: workspace.profile?.careerObjectives || '',
          currentSkills: workspace.skills.map((s) => ({
            name: s.name,
            status: s.status,
            evidence: s.evidence,
          })),
          assessmentSummary,
        },
      });
      setGapOverview(res.overview);
      for (const sk of res.skills) {
        const existing = workspace.skills.find(
          (w) => w.name.toLowerCase() === sk.name.toLowerCase(),
        );
        await upsertSkill(
          uid,
          {
            name: sk.name,
            category: sk.category,
            status: existing?.status === 'demonstrated' ? 'demonstrated' : sk.status,
            priority: sk.priority,
            targetRole: gapRole.trim(),
            evidence: sk.evidence,
            scoringRationale: sk.scoringRationale,
            recommendedAction: sk.recommendedAction,
            source: 'skill_gap_analysis',
          },
          existing?.id,
        );
      }
      setNotice(`Updated ${res.skills.length} skill records for ${gapRole.trim()}.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Skill gap analysis failed.');
    } finally {
      setAnalyzingGaps(false);
    }
  };

  const handleAddManualSkill = async (e: FormEvent) => {
    e.preventDefault();
    if (!newSkillName.trim()) return;
    await upsertSkill(uid, {
      name: newSkillName.trim(),
      category: newSkillCategory,
      status: newSkillStatus === 'demonstrated' ? 'self_reported' : newSkillStatus,
      priority: newSkillPriority,
      evidence: 'Added manually by learner.',
      scoringRationale: 'Manual entries start unverified until confirmed by a Practice Lab assessment.',
      source: 'manual',
    });
    setNewSkillName('');
    await onRefresh();
  };

  const handleUploadDoc = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setNotice('');
    setUploadingDoc(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiUpload<{
        fileName: string;
        mimeType: string;
        sizeBytes: number;
        analysis: Omit<DraftDocAnalysis, 'fileName' | 'mimeType' | 'sizeBytes'>;
      }>('/api/ai/analyze-document', fd);

      const draft: DraftDocAnalysis = {
        fileName: res.fileName,
        mimeType: res.mimeType,
        sizeBytes: res.sizeBytes,
        ...res.analysis,
      };
      setDraftDoc(draft);
      const defaults: Record<string, boolean> = {};
      draft.extractedSkills.forEach((s) => {
        defaults[s.name] = true;
      });
      setSelectedExtracted(defaults);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to analyze document.');
    } finally {
      setUploadingDoc(false);
      e.target.value = '';
    }
  };

  const handleConfirmSaveDocument = async () => {
    if (!draftDoc) return;
    setSavingDoc(true);
    setError('');
    try {
      const keptSkills = draftDoc.extractedSkills.filter((s) => selectedExtracted[s.name]);
      await saveAnalyzedDocument(uid, {
        ...draftDoc,
        extractedSkills: keptSkills,
        reviewed: true,
      });

      for (const sk of keptSkills) {
        const existing = workspace.skills.find(
          (w) => w.name.toLowerCase() === sk.name.toLowerCase(),
        );
        if (!existing) {
          await upsertSkill(uid, {
            name: sk.name,
            category: sk.category || 'General',
            status: 'self_reported',
            priority: 'medium',
            evidence: `Extracted from ${draftDoc.fileName}: "${sk.evidence}"`,
            scoringRationale: 'Document mentions do not prove proficiency; verify with an assessment.',
            source: 'document_review',
          });
        }
      }
      setDraftDoc(null);
      setNotice(`Reviewed and saved ${draftDoc.fileName} (${keptSkills.length} skills kept as self-reported).`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save reviewed document.');
    } finally {
      setSavingDoc(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Roadmap, Skill Gaps & Documents
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Analyze evidence, identify prioritized gaps, and follow versioned learning phases.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 shrink-0 self-start">
          {(
            [
              { id: 'roadmap', label: 'Roadmap' },
              { id: 'skills', label: 'Skill Gaps' },
              { id: 'documents', label: 'Documents' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setError('');
                setNotice('');
              }}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-900 text-xs text-teal-800 dark:text-teal-300">
          <Check className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {/* TAB 1: LEARNING ROADMAP */}
      {tab === 'roadmap' && (
        <div className="space-y-6">
          <form
            onSubmit={handleGenerateRoadmap}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-6">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Learning objective
                </label>
                <input
                  value={objectiveInput}
                  onChange={(e) => setObjectiveInput(e.target.value)}
                  placeholder="e.g. Build full-stack TypeScript and FastAPI web applications"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Target role <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <input
                  value={targetRoleInput}
                  onChange={(e) => setTargetRoleInput(e.target.value)}
                  placeholder="e.g. Backend Engineer"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Hours / week
                </label>
                <input
                  type="number"
                  min={1}
                  max={80}
                  value={weeklyHoursInput}
                  onChange={(e) => setWeeklyHoursInput(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
              </div>
            </div>

            {confirmRegenerate ? (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Save a new roadmap version? Your previous roadmap will stay accessible in version history.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmRegenerate(false)}
                    className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleGenerateRoadmap()}
                    disabled={generatingRoadmap}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white"
                  >
                    {generatingRoadmap ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    Confirm & Generate New Version
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={generatingRoadmap}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white transition-colors disabled:opacity-60"
                >
                  {generatingRoadmap ? <Loader2 className="w-4 h-4 animate-spin" /> : <Compass className="w-4 h-4" />}
                  {workspace.roadmaps.length > 0 ? 'Regenerate Roadmap' : 'Generate Roadmap'}
                </button>
              </div>
            )}
          </form>

          {workspace.roadmaps.length > 1 && (
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <History className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-slate-500">Versions:</span>
              {workspace.roadmaps.map((rm) => (
                <button
                  key={rm.id}
                  type="button"
                  onClick={() => setSelectedRoadmapId(rm.id)}
                  className={`px-2.5 py-1 rounded-md border transition-colors ${
                    activeRoadmap?.id === rm.id
                      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-medium'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  v{rm.version} {rm.isActive ? '(active)' : ''}
                </button>
              ))}
            </div>
          )}

          {activeRoadmap ? (
            <div className="space-y-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                      Version {activeRoadmap.version} · ~{activeRoadmap.estimatedWeeks} weeks · {activeRoadmap.phases.length} phases
                    </p>
                    <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                      {activeRoadmap.title}
                    </h2>
                    {activeRoadmap.summary && (
                      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-3xl">
                        {activeRoadmap.summary}
                      </p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
                      {progressPct}%
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {completedCount}/{roadmapObjectives.length} completed
                    </p>
                  </div>
                </div>
                <div className="mt-4 h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div className="h-full bg-teal-600 transition-all duration-300" style={{ width: `${progressPct}%` }} />
                </div>
              </div>

              <div className="space-y-5">
                {activeRoadmap.phases.map((phase, phaseIndex) => {
                  const phaseObjectives = roadmapObjectives.filter((o) => o.phaseIndex === phaseIndex);
                  const phaseDone = phaseObjectives.filter((o) => o.completed).length;
                  return (
                    <section
                      key={phase.phaseTitle}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
                        <div>
                          <span className="font-mono text-xs text-indigo-600 dark:text-indigo-400">
                            Phase 0{phaseIndex + 1} · {phase.durationWeeks} weeks
                          </span>
                          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                            {phase.phaseTitle}
                          </h3>
                        </div>
                        <span className="font-mono text-xs text-slate-500 tabular-nums">
                          {phaseDone}/{phaseObjectives.length} objectives done
                        </span>
                      </div>

                      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {phase.description}
                      </p>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                        <div>
                          <p className="font-semibold text-slate-800 dark:text-slate-200 mb-2">Topics</p>
                          <ul className="space-y-1 text-slate-600 dark:text-slate-400 list-disc pl-4">
                            {phase.topics.map((t) => <li key={t}>{t}</li>)}
                          </ul>
                        </div>
                        <div>
                          <p className="font-semibold text-slate-800 dark:text-slate-200 mb-2">Practical Exercises & Prerequisites</p>
                          <ul className="space-y-1 text-slate-600 dark:text-slate-400 list-disc pl-4">
                            {phase.exercises.map((ex) => <li key={ex}>{ex}</li>)}
                          </ul>
                          {phase.prerequisites.length > 0 && (
                            <p className="mt-3 text-slate-500">
                              Prerequisites: {phase.prerequisites.join(' · ')}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                        <div>
                          <p className="font-semibold text-slate-700 dark:text-slate-300 mb-1">Mini-Project</p>
                          <p className="text-slate-600 dark:text-slate-400">{phase.miniProject}</p>
                        </div>
                        <div>
                          <p className="font-semibold text-slate-700 dark:text-slate-300 mb-1">Major Project</p>
                          <p className="text-slate-600 dark:text-slate-400">{phase.majorProject}</p>
                        </div>
                        <div>
                          <p className="font-semibold text-slate-700 dark:text-slate-300 mb-1">Assessment Check</p>
                          <p className="text-slate-600 dark:text-slate-400">{phase.assessment}</p>
                        </div>
                      </div>

                      {phaseObjectives.length > 0 && (
                        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
                          <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                            Trackable Objectives
                          </p>
                          {phaseObjectives.map((obj) => (
                            <button
                              key={obj.id}
                              type="button"
                              onClick={() => handleToggleObjective(obj.id, !obj.completed)}
                              className="w-full flex items-start gap-3 p-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 text-left transition-colors"
                            >
                              {obj.completed ? (
                                <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                              ) : (
                                <Circle className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0 mt-0.5" />
                              )}
                              <div className="flex-1 min-w-0">
                                <p className={`text-sm ${obj.completed ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200'}`}>
                                  {obj.title}
                                </p>
                                {obj.description && (
                                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    {obj.description}
                                  </p>
                                )}
                              </div>
                              <span className="font-mono text-xs text-slate-400 tabular-nums shrink-0">
                                {obj.estimatedMinutes ?? 60}m
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-12 text-center">
              <Compass className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">No learning roadmap created yet</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Enter your goal above to generate a personalized multi-phase roadmap complete with exercises, projects, and trackable checkpoints.
              </p>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SKILL GAP ANALYSIS */}
      {tab === 'skills' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAnalyzeSkillGaps}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col sm:flex-row gap-3 items-end"
          >
            <div className="flex-1 w-full">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Target role or learning objective
              </label>
              <input
                value={gapRole}
                onChange={(e) => setGapRole(e.target.value)}
                placeholder="e.g. Cybersecurity Analyst, Full-Stack Developer, Data Engineer"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>
            <button
              type="submit"
              disabled={analyzingGaps}
              className="h-10 px-5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-60"
            >
              {analyzingGaps ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              Run Skill Gap Analysis
            </button>
          </form>

          {gapOverview && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {gapOverview}
            </div>
          )}

          {/* Add manual skill */}
          <form
            onSubmit={handleAddManualSkill}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-4">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Add skill</label>
              <input
                value={newSkillName}
                onChange={(e) => setNewSkillName(e.target.value)}
                placeholder="Skill name (e.g. Docker)"
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs focus:outline-none"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Category</label>
              <input
                value={newSkillCategory}
                onChange={(e) => setNewSkillCategory(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Status</label>
              <select
                value={newSkillStatus}
                onChange={(e) => setNewSkillStatus(e.target.value as SkillStatus)}
                className="w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              >
                <option value="self_reported">Self-reported</option>
                <option value="developing">Developing</option>
                <option value="not_assessed">Not assessed</option>
                <option value="missing">Missing</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Priority</label>
              <select
                value={newSkillPriority}
                onChange={(e) => setNewSkillPriority(e.target.value as SkillPriority)}
                className="w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <button
              type="submit"
              className="sm:col-span-1 h-9 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium inline-flex items-center justify-center"
              aria-label="Add skill"
            >
              <Plus className="w-4 h-4" />
            </button>
          </form>

          {/* Skill Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4 font-medium">Skill</th>
                    <th className="py-3 px-4 font-medium">Category</th>
                    <th className="py-3 px-4 font-medium">Classification</th>
                    <th className="py-3 px-4 font-medium">Priority</th>
                    <th className="py-3 px-4 font-medium">Evidence & Next Action</th>
                    <th className="py-3 px-4 font-medium text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {workspace.skills.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 px-4 text-center text-slate-500">
                        No skills recorded yet. Run a Skill Gap Analysis or add your current skills above.
                      </td>
                    </tr>
                  ) : (
                    workspace.skills.map((sk) => (
                      <tr key={sk.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">{sk.name}</td>
                        <td className="py-3 px-4 text-slate-500">{sk.category}</td>
                        <td className={`py-3 px-4 font-medium whitespace-nowrap ${STATUS_COLORS[sk.status]}`}>
                          {STATUS_LABELS[sk.status]}
                        </td>
                        <td className="py-3 px-4 capitalize text-slate-600 dark:text-slate-400">{sk.priority}</td>
                        <td className="py-3 px-4 max-w-md text-slate-600 dark:text-slate-400">
                          <p>{sk.evidence || 'No evidence recorded yet.'}</p>
                          {sk.recommendedAction && (
                            <p className="mt-1 text-indigo-600 dark:text-indigo-400">{sk.recommendedAction}</p>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteSkill(uid, sk.id);
                              await onRefresh();
                            }}
                            aria-label={`Delete ${sk.name}`}
                            className="p-1.5 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DOCUMENT INTELLIGENCE */}
      {tab === 'documents' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt,.md"
              onChange={handleUploadDoc}
              className="hidden"
            />
            <div className="mx-auto w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-3">
              {uploadingDoc ? <Loader2 className="w-5 h-5 animate-spin" /> : <Upload className="w-5 h-5" />}
            </div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Analyze a resume, certificate, or project write-up
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Supported formats: PDF, DOCX, TXT, and Markdown (max 5 MB). You review all extracted details before anything is saved to your skill profile.
            </p>
            <button
              type="button"
              disabled={uploadingDoc}
              onClick={() => fileInputRef.current?.click()}
              className="mt-5 px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors disabled:opacity-60"
            >
              {uploadingDoc ? 'Extracting insights…' : 'Upload Document'}
            </button>
          </div>

          {draftDoc && (
            <div className="bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 rounded-xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <p className="text-xs text-indigo-600 dark:text-indigo-400 font-medium">Review Before Saving</p>
                  <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">{draftDoc.fileName}</h3>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDraftDoc(null)}
                    className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700"
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    disabled={savingDoc}
                    onClick={handleConfirmSaveDocument}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white"
                  >
                    {savingDoc ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    Save Reviewed Insights
                  </button>
                </div>
              </div>

              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{draftDoc.summary}</p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                <div>
                  <p className="font-semibold text-slate-800 dark:text-slate-200 mb-2">
                    Extracted Skills (saved as Self-reported only)
                  </p>
                  <div className="space-y-2">
                    {draftDoc.extractedSkills.map((sk) => (
                      <label
                        key={sk.name}
                        className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(selectedExtracted[sk.name])}
                          onChange={(e) =>
                            setSelectedExtracted((prev) => ({ ...prev, [sk.name]: e.target.checked }))
                          }
                          className="mt-0.5 accent-indigo-600"
                        />
                        <div>
                          <p className="font-medium text-slate-800 dark:text-slate-200">
                            {sk.name} <span className="font-normal text-slate-400">· {sk.category}</span>
                          </p>
                          <p className="text-slate-500 mt-0.5">{sk.evidence}</p>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="space-y-4">
                  {draftDoc.education.length > 0 && (
                    <div>
                      <p className="font-semibold text-slate-800 dark:text-slate-200 mb-1">Education</p>
                      <ul className="list-disc pl-4 text-slate-600 dark:text-slate-400 space-y-1">
                        {draftDoc.education.map((x) => <li key={x}>{x}</li>)}
                      </ul>
                    </div>
                  )}
                  {draftDoc.projects.length > 0 && (
                    <div>
                      <p className="font-semibold text-slate-800 dark:text-slate-200 mb-1">Projects</p>
                      <ul className="list-disc pl-4 text-slate-600 dark:text-slate-400 space-y-1">
                        {draftDoc.projects.map((x) => <li key={x}>{x}</li>)}
                      </ul>
                    </div>
                  )}
                  {draftDoc.missingInformation.length > 0 && (
                    <div>
                      <p className="font-semibold text-slate-800 dark:text-slate-200 mb-1">Missing Information</p>
                      <ul className="list-disc pl-4 text-slate-600 dark:text-slate-400 space-y-1">
                        {draftDoc.missingInformation.map((x) => <li key={x}>{x}</li>)}
                      </ul>
                    </div>
                  )}
                  {draftDoc.suggestions.length > 0 && (
                    <div>
                      <p className="font-semibold text-slate-800 dark:text-slate-200 mb-1">Improvement Suggestions</p>
                      <ul className="list-disc pl-4 text-slate-600 dark:text-slate-400 space-y-1">
                        {draftDoc.suggestions.map((x) => <li key={x}>{x}</li>)}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Saved documents */}
          <div className="space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Saved Analyzed Documents
            </h3>
            {workspace.documents.length === 0 ? (
              <p className="text-xs text-slate-500">No saved document analyses yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {workspace.documents.map((d) => (
                  <div
                    key={d.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{d.fileName}</p>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteDocumentRecord(uid, d.id);
                            await onRefresh();
                          }}
                          aria-label={`Delete ${d.fileName}`}
                          className="text-slate-400 hover:text-rose-600 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">
                        {formatTimestamp(d.createdAt)} · {(d.sizeBytes / 1024).toFixed(1)} KB · {d.reviewed ? 'Reviewed' : 'Pending review'}
                      </p>
                      <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-400 line-clamp-3 leading-relaxed">
                        {d.summary}
                      </p>
                    </div>
                    {!d.reviewed && (
                      <button
                        type="button"
                        onClick={async () => {
                          await markDocumentReviewed(uid, d.id);
                          await onRefresh();
                        }}
                        className="self-start text-xs font-medium text-indigo-600 hover:underline"
                      >
                        Mark reviewed
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
