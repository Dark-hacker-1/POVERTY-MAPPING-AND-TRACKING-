import { useState, type FormEvent } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { updateUserProfile } from '../../lib/db';
import type { LearnerWorkspaceData } from '../../types/edupath';

interface ProfileViewProps {
  uid: string;
  workspace: LearnerWorkspaceData;
  onRefresh: () => Promise<void>;
}

export function ProfileView({ uid, workspace, onRefresh }: ProfileViewProps) {
  const p = workspace.profile;
  const [displayName, setDisplayName] = useState(p?.displayName || '');
  const [educationLevel, setEducationLevel] = useState(p?.educationLevel || '');
  const [institution, setInstitution] = useState(p?.institution || '');
  const [currentLevel, setCurrentLevel] = useState(p?.currentLevel || 'Beginner');
  const [targetRole, setTargetRole] = useState(p?.targetRole || '');
  const [careerObjectives, setCareerObjectives] = useState(p?.careerObjectives || '');
  const [interests, setInterests] = useState((p?.interests ?? []).join(', '));
  const [programmingLanguages, setProgrammingLanguages] = useState((p?.programmingLanguages ?? []).join(', '));
  const [existingSkills, setExistingSkills] = useState((p?.existingSkills ?? []).join(', '));
  const [previousProjects, setPreviousProjects] = useState(p?.previousProjects || '');
  const [certifications, setCertifications] = useState(p?.certifications || '');
  const [weeklyHours, setWeeklyHours] = useState(p?.weeklyHours ?? 8);
  const [preferredLanguage, setPreferredLanguage] = useState(p?.preferredLanguage || 'English');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await updateUserProfile(uid, {
        displayName: displayName.trim() || 'Learner',
        educationLevel: educationLevel.trim(),
        institution: institution.trim(),
        currentLevel,
        targetRole: targetRole.trim(),
        careerObjectives: careerObjectives.trim(),
        interests: interests.split(',').map((s) => s.trim()).filter(Boolean),
        programmingLanguages: programmingLanguages.split(',').map((s) => s.trim()).filter(Boolean),
        existingSkills: existingSkills.split(',').map((s) => s.trim()).filter(Boolean),
        previousProjects: previousProjects.trim(),
        certifications: certifications.trim(),
        weeklyHours: Math.max(1, Math.min(80, Number(weeklyHours) || 8)),
        preferredLanguage: preferredLanguage.trim() || 'English',
      });
      await onRefresh();
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-4 flex items-center gap-4">
        {p?.photoURL ? (
          <img
            src={p.photoURL}
            alt={p.displayName}
            referrerPolicy="no-referrer"
            className="w-14 h-14 rounded-full object-cover border border-slate-200 dark:border-slate-700"
          />
        ) : (
          <div className="w-14 h-14 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-display font-semibold text-lg flex items-center justify-center">
            {(p?.displayName || 'L').slice(0, 1).toUpperCase()}
          </div>
        )}
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            {p?.displayName || 'My Profile'}
          </h1>
          <p className="text-xs text-slate-500">
            {workspace.skills.length} skills recorded
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
      >
        {savedNotice && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-900 text-xs text-teal-800 dark:text-teal-300">
            <Check className="w-4 h-4" />
            Profile saved successfully.
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Full name</label>
            <input required value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Education level</label>
            <input value={educationLevel} onChange={(e) => setEducationLevel(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Institution</label>
            <input value={institution} onChange={(e) => setInstitution(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Current learning level</label>
            <select value={currentLevel} onChange={(e) => setCurrentLevel(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm">
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Target role (optional)</label>
            <input value={targetRole} onChange={(e) => setTargetRole(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Weekly hours</label>
              <input type="number" min={1} max={80} value={weeklyHours} onChange={(e) => setWeeklyHours(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Language</label>
              <input value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Career & learning objectives</label>
          <textarea rows={3} value={careerObjectives} onChange={(e) => setCareerObjectives(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Programming languages</label>
            <input value={programmingLanguages} onChange={(e) => setProgrammingLanguages(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Areas of interest</label>
            <input value={interests} onChange={(e) => setInterests(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Self-reported skills</label>
          <input value={existingSkills} onChange={(e) => setExistingSkills(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Previous projects</label>
            <textarea rows={2} value={previousProjects} onChange={(e) => setPreviousProjects(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Certifications</label>
            <textarea rows={2} value={certifications} onChange={(e) => setCertifications(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium disabled:opacity-60"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            Save Profile
          </button>
        </div>
      </form>
    </div>
  );
}
