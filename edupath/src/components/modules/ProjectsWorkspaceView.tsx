import { useState, type FormEvent } from 'react';
import {
  FolderGit2,
  Plus,
  Sparkles,
  Loader2,
  CheckCircle2,
  Circle,
  Trash2,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';
import { apiJson } from '../../lib/api';
import { createProject, deleteProject, makeId, updateProject } from '../../lib/db';
import type { DifficultyLevel, LearnerWorkspaceData, ProjectItem } from '../../types/edupath';

interface SuggestedProject {
  title: string;
  description: string;
  difficulty: DifficultyLevel;
  requiredSkills: string[];
  learningObjectives: string[];
  milestones: string[];
}

interface ProjectsWorkspaceViewProps {
  uid: string;
  workspace: LearnerWorkspaceData;
  onRefresh: () => Promise<void>;
}

export function ProjectsWorkspaceView({ uid, workspace, onRefresh }: ProjectsWorkspaceViewProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('beginner');
  const [skillsText, setSkillsText] = useState('');
  const [suggesting, setSuggesting] = useState(false);
  const [suggestions, setSuggestions] = useState<SuggestedProject[]>([]);
  const [submitDrafts, setSubmitDrafts] = useState<Record<string, { url: string; notes: string }>>({});
  const [error, setError] = useState('');

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await createProject(uid, {
      title: title.trim(),
      description: description.trim(),
      difficulty,
      requiredSkills: skillsText.split(',').map((s) => s.trim()).filter(Boolean),
      learningObjectives: [],
      milestones: [
        { id: makeId('ms'), title: 'Define scope and requirements', completed: false },
        { id: makeId('ms'), title: 'Build core working implementation', completed: false },
        { id: makeId('ms'), title: 'Test edge cases & write README', completed: false },
        { id: makeId('ms'), title: 'Submit completion evidence link', completed: false },
      ],
      notes: '',
      status: 'planning',
      submissionUrl: '',
      submissionNotes: '',
    });
    setTitle('');
    setDescription('');
    setSkillsText('');
    await onRefresh();
  };

  const handleSuggest = async () => {
    setError('');
    setSuggesting(true);
    try {
      const res = await apiJson<{ projects: SuggestedProject[] }>('/api/ai/project-ideas', {
        body: {
          targetRole: workspace.profile?.targetRole || undefined,
          skills: workspace.skills.slice(0, 10).map((s) => s.name),
          difficulty,
        },
      });
      setSuggestions(res.projects);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate project suggestions.');
    } finally {
      setSuggesting(false);
    }
  };

  const handleAdoptSuggestion = async (sp: SuggestedProject) => {
    await createProject(uid, {
      title: sp.title,
      description: sp.description,
      difficulty: sp.difficulty,
      requiredSkills: sp.requiredSkills,
      learningObjectives: sp.learningObjectives,
      milestones: sp.milestones.map((m) => ({ id: makeId('ms'), title: m, completed: false })),
      notes: '',
      status: 'in_progress',
      submissionUrl: '',
      submissionNotes: '',
    });
    setSuggestions((prev) => prev.filter((item) => item.title !== sp.title));
    await onRefresh();
  };

  const handleToggleMilestone = async (project: ProjectItem, msId: string) => {
    const nextMilestones = project.milestones.map((m) =>
      m.id === msId ? { ...m, completed: !m.completed } : m,
    );
    const nextStatus =
      project.status === 'submitted'
        ? 'submitted'
        : nextMilestones.some((m) => m.completed)
          ? 'in_progress'
          : 'planning';
    await updateProject(uid, project.id, { milestones: nextMilestones, status: nextStatus });
    await onRefresh();
  };

  const handleSubmitEvidence = async (project: ProjectItem) => {
    const draft = submitDrafts[project.id] ?? { url: '', notes: '' };
    if (!draft.url.trim() && draft.notes.trim().length < 15) {
      setError('Provide a valid repository/demo URL or a concise summary (15+ characters) of completion evidence before marking a project submitted.');
      return;
    }
    if (draft.url.trim() && !/^https?:\/\//i.test(draft.url.trim())) {
      setError('Submission URL must start with https:// or http://');
      return;
    }
    setError('');
    await updateProject(uid, project.id, {
      title: project.title,
      status: 'submitted',
      submissionUrl: draft.url.trim(),
      submissionNotes: draft.notes.trim(),
      submittedAt: new Date().toISOString(),
    });
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Projects Workspace
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Track practical builds with milestones and documented submission evidence.
          </p>
        </div>
        <button
          type="button"
          disabled={suggesting}
          onClick={handleSuggest}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-indigo-50/70 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-xs font-medium self-start"
        >
          {suggesting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          Suggest Projects for My Level
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {suggestions.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {suggestions.map((sp) => (
            <div
              key={sp.title}
              className="bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-900/60 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <p className="text-[11px] capitalize text-indigo-600 dark:text-indigo-400 font-medium mb-1">
                  Suggested · {sp.difficulty}
                </p>
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">{sp.title}</h3>
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{sp.description}</p>
                <p className="mt-2 text-[11px] text-slate-500">
                  Skills: {sp.requiredSkills.join(', ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleAdoptSuggestion(sp)}
                className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
              >
                Add to Workspace
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Manual Project Form */}
      <form
        onSubmit={handleCreate}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Project title"
            className="md:col-span-5 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          />
          <input
            value={skillsText}
            onChange={(e) => setSkillsText(e.target.value)}
            placeholder="Required skills (comma-separated)"
            className="md:col-span-4 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          />
          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
            className="md:col-span-2 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          >
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </select>
          <button
            type="submit"
            className="md:col-span-1 h-9 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium inline-flex items-center justify-center"
            aria-label="Create project"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Short project description and goal"
          className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
        />
      </form>

      {/* Active Projects */}
      {workspace.projects.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-12 text-center">
          <FolderGit2 className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">No projects in your workspace yet</p>
          <p className="mt-1 text-xs text-slate-500">Create a project above or request AI suggestions matched to your current skills.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {workspace.projects.map((proj) => {
            const doneCount = proj.milestones.filter((m) => m.completed).length;
            const draft = submitDrafts[proj.id] ?? { url: proj.submissionUrl ?? '', notes: proj.submissionNotes ?? '' };
            return (
              <article
                key={proj.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] text-slate-500 capitalize">
                      {proj.difficulty} · {proj.status.replace('_', ' ')} · {doneCount}/{proj.milestones.length} milestones
                    </p>
                    <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                      {proj.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteProject(uid, proj.id);
                      await onRefresh();
                    }}
                    aria-label="Delete project"
                    className="p-1.5 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {proj.description && (
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{proj.description}</p>
                )}

                <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {proj.milestones.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleToggleMilestone(proj, m.id)}
                      className="w-full flex items-center gap-2.5 py-1 text-left text-xs"
                    >
                      {m.completed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      ) : (
                        <Circle className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0" />
                      )}
                      <span className={m.completed ? 'line-through text-slate-400' : 'text-slate-700 dark:text-slate-300'}>
                        {m.title}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  {proj.status === 'submitted' ? (
                    <div className="text-xs text-teal-700 dark:text-teal-300 space-y-1">
                      <p className="font-medium">Evidence submitted</p>
                      {proj.submissionUrl && (
                        <a
                          href={proj.submissionUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 underline"
                        >
                          {proj.submissionUrl}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {proj.submissionNotes && <p className="text-slate-500">{proj.submissionNotes}</p>}
                    </div>
                  ) : (
                    <>
                      <input
                        placeholder="Repository or live demo URL (https://...)"
                        value={draft.url}
                        onChange={(e) =>
                          setSubmitDrafts((prev) => ({
                            ...prev,
                            [proj.id]: { ...draft, url: e.target.value },
                          }))
                        }
                        className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                      />
                      <div className="flex gap-2">
                        <input
                          placeholder="Completion summary / evidence notes"
                          value={draft.notes}
                          onChange={(e) =>
                            setSubmitDrafts((prev) => ({
                              ...prev,
                              [proj.id]: { ...draft, notes: e.target.value },
                            }))
                          }
                          className="flex-1 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleSubmitEvidence(proj)}
                          className="px-3 h-8 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium whitespace-nowrap"
                        >
                          Submit
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
