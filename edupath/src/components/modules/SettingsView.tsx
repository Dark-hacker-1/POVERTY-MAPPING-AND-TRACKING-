import { useState } from 'react';
import { Download, Trash2, Check, Loader2 } from 'lucide-react';
import { deleteConversation, resetWorkspaceData, saveUserSettings, updateUserProfile } from '../../lib/db';
import { useTheme } from '../ThemeProvider';
import type { DifficultyLevel, LearnerWorkspaceData, ThemePreference } from '../../types/edupath';

interface SettingsViewProps {
  uid: string;
  workspace: LearnerWorkspaceData;
  onRefresh: () => Promise<void>;
}

export function SettingsView({
  uid,
  workspace,
  onRefresh,
}: SettingsViewProps) {
  const { preference, setPreference } = useTheme();
  const s = workspace.settings;

  const [preferredDifficulty, setPreferredDifficulty] = useState<DifficultyLevel>(s?.preferredDifficulty ?? 'beginner');
  const [includeProfileInAI, setIncludeProfileInAI] = useState(s?.includeProfileInAI !== false);
  const [studyReminders, setStudyReminders] = useState(s?.studyReminders !== false);
  const [emailNotifications, setEmailNotifications] = useState(Boolean(s?.emailNotifications));
  const [platformNotifications, setPlatformNotifications] = useState(s?.platformNotifications !== false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const handleSavePrefs = async (nextTheme?: ThemePreference) => {
    setSaving(true);
    setNotice('');
    setError('');
    try {
      const themeToSave = nextTheme ?? preference;
      if (nextTheme) setPreference(nextTheme);
      await saveUserSettings(uid, {
        theme: themeToSave,
        preferredDifficulty,
        includeProfileInAI,
        studyReminders,
        emailNotifications,
        platformNotifications,
      });
      await onRefresh();
      setNotice('Preferences updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportData = () => {
    const blob = new Blob([JSON.stringify(workspace, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `edupath-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice('Exported your EDUPATH workspace data as JSON.');
  };

  const handleClearChats = async () => {
    setSaving(true);
    try {
      for (const conv of workspace.conversations) {
        await deleteConversation(uid, conv.id);
      }
      await onRefresh();
      setNotice('Cleared all EDUPATH AI conversation history.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetWorkspace = async () => {
    if (!window.confirm('Delete every EDUPATH record stored in this browser? Export your data first if you need it.')) return;
    setSaving(true);
    try {
      await resetWorkspaceData();
      window.location.reload();
    } finally {
      setSaving(false);
    }
  };

  const handleRestartOnboarding = async () => {
    setSaving(true);
    try {
      await updateUserProfile(uid, { onboardingCompleted: false });
      await onRefresh();
      setNotice('Onboarding will start again the next time this page loads. Reload to go through it now.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
        <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">Settings</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Manage appearance, learning defaults, notification preferences, and local workspace data.
        </p>
      </div>

      {notice && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-900 text-xs text-teal-800 dark:text-teal-300">
          <Check className="w-4 h-4" />
          {notice}
        </div>
      )}
      {error && <p className="text-xs text-rose-600">{error}</p>}

      {/* Appearance */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">Appearance</h2>
        <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          {(['light', 'dark', 'system'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => handleSavePrefs(t)}
              className={`px-4 py-1.5 text-xs font-medium capitalize rounded-md transition-colors ${
                preference === t ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </section>

      {/* Learning & Notifications */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Learning, Notifications & AI Context
        </h2>
        <div className="space-y-3 text-sm">
          <div className="flex items-center justify-between gap-4">
            <label className="text-slate-700 dark:text-slate-300">Default Practice difficulty</label>
            <select
              value={preferredDifficulty}
              onChange={(e) => setPreferredDifficulty(e.target.value as DifficultyLevel)}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </div>
          {[
            { label: 'Share profile context with EDUPATH AI', value: includeProfileInAI, set: setIncludeProfileInAI },
            { label: 'Enable study reminders', value: studyReminders, set: setStudyReminders },
            { label: 'Platform notifications', value: platformNotifications, set: setPlatformNotifications },
            { label: 'Email notification preferences', value: emailNotifications, set: setEmailNotifications },
          ].map((row) => (
            <label key={row.label} className="flex items-center justify-between gap-4 cursor-pointer">
              <span className="text-slate-700 dark:text-slate-300">{row.label}</span>
              <input
                type="checkbox"
                checked={row.value}
                onChange={(e) => row.set(e.target.checked)}
                className="w-4 h-4 accent-indigo-600"
              />
            </label>
          ))}
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => handleSavePrefs()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
        >
          {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          Save Preferences
        </button>
      </section>

      {/* Data & Privacy */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Workspace Data & Privacy
        </h2>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExportData}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
          >
            <Download className="w-3.5 h-3.5" />
            Export Workspace JSON
          </button>
          <button
            type="button"
            onClick={handleClearChats}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-medium"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear AI Conversations
          </button>
          <button
            type="button"
            onClick={handleRestartOnboarding}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
          >
            Restart onboarding
          </button>
          <button
            type="button"
            onClick={handleResetWorkspace}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-rose-300 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-medium"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete all local data
          </button>
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          EDUPATH stores everything in this browser only. Nothing is uploaded except the text you send to EDUPATH AI.
        </p>
      </section>
    </div>
  );
}
