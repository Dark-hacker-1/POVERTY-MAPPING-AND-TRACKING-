import { useMemo, useState } from 'react';
import { Search, Bookmark, CheckCircle2, ExternalLink, StickyNote } from 'lucide-react';
import {
  RESOURCE_CATEGORIES,
  RESOURCE_TYPES,
  VERIFIED_RESOURCES_CATALOG,
} from '../../lib/resources-catalog';
import { upsertSavedResource } from '../../lib/db';
import type { CatalogResource, DifficultyLevel, LearnerWorkspaceData } from '../../types/edupath';

interface ResourceCenterViewProps {
  uid: string;
  workspace: LearnerWorkspaceData;
  customResources: CatalogResource[];
  onRefresh: () => Promise<void>;
}

export function ResourceCenterView({
  uid,
  workspace,
  customResources,
  onRefresh,
}: ResourceCenterViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [category, setCategory] = useState('All');
  const [resourceType, setResourceType] = useState('All');
  const [difficulty, setDifficulty] = useState<'all' | DifficultyLevel>('all');
  const [onlySaved, setOnlySaved] = useState(false);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const allResources = useMemo(
    () => [...customResources, ...VERIFIED_RESOURCES_CATALOG],
    [customResources],
  );

  const savedMap = useMemo(() => {
    const map = new Map<string, (typeof workspace.savedResources)[number]>();
    workspace.savedResources.forEach((sr) => map.set(sr.resourceId, sr));
    return map;
  }, [workspace.savedResources]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allResources.filter((r) => {
      if (category !== 'All' && r.category !== category) return false;
      if (resourceType !== 'All' && r.resourceType !== resourceType) return false;
      if (difficulty !== 'all' && r.difficulty !== difficulty) return false;
      if (onlySaved && !savedMap.get(r.id)?.saved) return false;
      if (q) {
        const hay = `${r.title} ${r.provider} ${r.category} ${r.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allResources, category, resourceType, difficulty, onlySaved, searchTerm, savedMap]);

  const handleToggle = async (res: CatalogResource, field: 'saved' | 'completed') => {
    const existing = savedMap.get(res.id);
    await upsertSavedResource(
      uid,
      {
        resourceId: res.id,
        title: res.title,
        url: res.url,
        category: res.category,
        resourceType: res.resourceType,
        saved: field === 'saved' ? !existing?.saved : Boolean(existing?.saved),
        completed: field === 'completed' ? !existing?.completed : Boolean(existing?.completed),
        notes: existing?.notes ?? '',
      },
      !existing,
    );
    await onRefresh();
  };

  const handleSaveNote = async (res: CatalogResource) => {
    const existing = savedMap.get(res.id);
    await upsertSavedResource(
      uid,
      {
        resourceId: res.id,
        title: res.title,
        url: res.url,
        category: res.category,
        resourceType: res.resourceType,
        saved: true,
        completed: Boolean(existing?.completed),
        notes: noteDraft,
      },
      !existing,
    );
    setActiveNoteId(null);
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
        <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
          Explore Resources
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Curated links to official documentation, open university courses, and practice platforms.
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
        <div className="md:col-span-4 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search topics, providers, or guides"
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="md:col-span-3 h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
        >
          {RESOURCE_CATEGORIES.map((c) => <option key={c} value={c}>{c === 'All' ? 'All categories' : c}</option>)}
        </select>
        <select
          value={resourceType}
          onChange={(e) => setResourceType(e.target.value)}
          className="md:col-span-2 h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
        >
          {RESOURCE_TYPES.map((t) => <option key={t} value={t}>{t === 'All' ? 'All types' : t}</option>)}
        </select>
        <select
          value={difficulty}
          onChange={(e) => setDifficulty(e.target.value as 'all' | DifficultyLevel)}
          className="md:col-span-2 h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
        >
          <option value="all">All levels</option>
          <option value="beginner">Beginner</option>
          <option value="intermediate">Intermediate</option>
          <option value="advanced">Advanced</option>
        </select>
        <button
          type="button"
          onClick={() => setOnlySaved((v) => !v)}
          className={`md:col-span-1 h-9 px-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
            onlySaved
              ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
          }`}
        >
          Saved
        </button>
      </div>

      {/* Resource Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-10 text-center text-sm text-slate-500">
          No resources match your current filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((res) => {
            const state = savedMap.get(res.id);
            const isNoteOpen = activeNoteId === res.id;
            return (
              <article
                key={res.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
                    {res.category} · {res.resourceType} · {res.difficulty}
                  </p>
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                    {res.title}
                  </h2>
                  <p className="text-[11px] text-indigo-600 dark:text-indigo-400 mt-0.5">{res.provider}</p>
                  <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {res.description}
                  </p>
                </div>

                {isNoteOpen ? (
                  <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <textarea
                      rows={2}
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="Write personal study notes…"
                      className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveNoteId(null)}
                        className="text-xs text-slate-500 hover:text-slate-800"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveNote(res)}
                        className="px-3 py-1 rounded-md bg-indigo-600 text-white text-xs font-medium"
                      >
                        Save note
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleToggle(res, 'saved')}
                        className={`inline-flex items-center gap-1 transition-colors ${
                          state?.saved ? 'text-indigo-600 dark:text-indigo-400 font-medium' : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        <Bookmark className="w-3.5 h-3.5" />
                        {state?.saved ? 'Saved' : 'Save'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggle(res, 'completed')}
                        className={`inline-flex items-center gap-1 transition-colors ${
                          state?.completed ? 'text-teal-600 dark:text-teal-400 font-medium' : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {state?.completed ? 'Done' : 'Mark done'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveNoteId(res.id);
                          setNoteDraft(state?.notes ?? '');
                        }}
                        aria-label="Personal notes"
                        className="text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
                      >
                        <StickyNote className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <a
                      href={res.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
                    >
                      Open
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
