import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Loader2, TriangleAlert } from 'lucide-react';
import {
  completeOnboarding,
  createDefaultProfile,
  hasStoredProfile,
  loadLearnerWorkspace,
  storageHealthy,
  updateUserProfile,
} from './lib/db';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ThemeProvider, useTheme } from './components/ThemeProvider';
import { AppShell } from './components/AppShell';
import { LandingPage } from './components/LandingPage';
import { OnboardingWizard } from './components/OnboardingWizard';
import { DashboardView } from './components/modules/DashboardView';
import { EdupathAIChat } from './components/modules/EdupathAIChat';

// Views are code-split: the dashboard and AI chat ship in the first bundle, and
// the heavy charting / editing views load the first time they are opened.
const RoadmapAndSkillsView = lazy(() =>
  import('./components/modules/RoadmapAndSkillsView').then((m) => ({ default: m.RoadmapAndSkillsView })),
);
const ResourceCenterView = lazy(() =>
  import('./components/modules/ResourceCenterView').then((m) => ({ default: m.ResourceCenterView })),
);
const SchedulePlannerView = lazy(() =>
  import('./components/modules/SchedulePlannerView').then((m) => ({ default: m.SchedulePlannerView })),
);
const PracticeLabView = lazy(() =>
  import('./components/modules/PracticeLabView').then((m) => ({ default: m.PracticeLabView })),
);
const ProjectsWorkspaceView = lazy(() =>
  import('./components/modules/ProjectsWorkspaceView').then((m) => ({ default: m.ProjectsWorkspaceView })),
);
const AnalyticsView = lazy(() =>
  import('./components/modules/AnalyticsView').then((m) => ({ default: m.AnalyticsView })),
);
const LearningHistoryView = lazy(() =>
  import('./components/modules/LearningHistoryView').then((m) => ({ default: m.LearningHistoryView })),
);
const NotificationsView = lazy(() =>
  import('./components/modules/NotificationsView').then((m) => ({ default: m.NotificationsView })),
);
const HelpSupportView = lazy(() =>
  import('./components/modules/HelpSupportView').then((m) => ({ default: m.HelpSupportView })),
);
const ProfileView = lazy(() =>
  import('./components/modules/ProfileView').then((m) => ({ default: m.ProfileView })),
);
const SettingsView = lazy(() =>
  import('./components/modules/SettingsView').then((m) => ({ default: m.SettingsView })),
);

function ViewFallback() {
  return (
    <div className="flex items-center justify-center py-24 text-sm text-slate-500 dark:text-slate-400">
      <Loader2 className="w-4 h-4 animate-spin text-indigo-600 mr-2" />
      Loading view…
    </div>
  );
}
import type { LearnerWorkspaceData, NavSection, UserProfile } from './types/edupath';

const LOCAL_UID = 'local_learner';

const EMPTY_WORKSPACE: LearnerWorkspaceData = {
  profile: null,
  skills: [],
  documents: [],
  roadmaps: [],
  objectives: [],
  savedResources: [],
  tasks: [],
  activities: [],
  assessments: [],
  projects: [],
  achievements: [],
  notifications: [],
  conversations: [],
  settings: null,
};

/** landing -> onboarding -> workspace. Previously the first two were never shown. */
type Phase = 'loading' | 'landing' | 'onboarding' | 'app';

function EdupathApp() {
  const { setPreference } = useTheme();
  const [workspace, setWorkspace] = useState<LearnerWorkspaceData>(EMPTY_WORKSPACE);
  const [phase, setPhase] = useState<Phase>('loading');
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [pendingAiPrompt, setPendingAiPrompt] = useState<string | null>(null);

  const refreshWorkspace = useCallback(async () => {
    const ws = await loadLearnerWorkspace(LOCAL_UID);
    setWorkspace(ws);
    if (ws.settings?.theme) setPreference(ws.settings.theme);
  }, [setPreference]);

  useEffect(() => {
    let mounted = true;
    loadLearnerWorkspace(LOCAL_UID)
      .then((ws) => {
        if (!mounted) return;
        setWorkspace(ws);
        if (ws.settings?.theme) setPreference(ws.settings.theme);
        if (!hasStoredProfile()) setPhase('landing');
        else if (ws.profile?.onboardingCompleted === false) setPhase('onboarding');
        else setPhase('app');
      })
      .finally(() => {
        if (mounted) setPhase((current) => (current === 'loading' ? 'app' : current));
      });
    return () => {
      mounted = false;
    };
  }, [setPreference]);

  const handleEnterApp = useCallback(() => {
    setPhase(workspace.profile?.onboardingCompleted ? 'app' : 'onboarding');
  }, [workspace.profile?.onboardingCompleted]);

  const handleOnboardingComplete = useCallback(
    async (updates: Partial<UserProfile>, seedSkills: string[]) => {
      await completeOnboarding(LOCAL_UID, updates, seedSkills);
      await refreshWorkspace();
      setPhase('app');
      setActiveSection('dashboard');
    },
    [refreshWorkspace],
  );

  const handleOnboardingSkip = useCallback(async () => {
    await updateUserProfile(LOCAL_UID, { onboardingCompleted: true });
    await refreshWorkspace();
    setPhase('app');
  }, [refreshWorkspace]);

  const handleNavigate = (section: NavSection, aiPrompt?: string) => {
    setActiveSection(section);
    if (aiPrompt) setPendingAiPrompt(aiPrompt);
  };

  if (phase === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0B1120] text-slate-500">
        <div className="flex items-center gap-2.5 text-sm">
          <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
          <span>Loading EDUPATH…</span>
        </div>
      </div>
    );
  }

  if (phase === 'landing') return <LandingPage onEnterApp={handleEnterApp} />;

  if (phase === 'onboarding') {
    return (
      <OnboardingWizard
        profile={workspace.profile ?? createDefaultProfile(LOCAL_UID)}
        onComplete={handleOnboardingComplete}
        onSkip={handleOnboardingSkip}
      />
    );
  }

  const unreadNotifications = workspace.notifications.filter((n) => !n.read).length;

  return (
    <>
      {!storageHealthy() && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-start gap-2 max-w-md rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 shadow-lg dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
          <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            This browser is blocking local storage, so changes may not be saved. Free up space or leave private
            browsing, then export your data from Settings.
          </span>
        </div>
      )}
      <AppShell
        active={activeSection}
        onSelect={setActiveSection}
        profile={workspace.profile}
        unreadNotifications={unreadNotifications}
      >
        <Suspense fallback={<ViewFallback />}>
        {activeSection === 'dashboard' && (
          <DashboardView data={workspace} onNavigate={handleNavigate} />
        )}
        {activeSection === 'ai' && (
          <EdupathAIChat
            uid={LOCAL_UID}
            workspace={workspace}
            initialPrompt={pendingAiPrompt}
            onClearInitialPrompt={() => setPendingAiPrompt(null)}
            onRefreshWorkspace={refreshWorkspace}
          />
        )}
        {activeSection === 'roadmap' && (
          <RoadmapAndSkillsView
            uid={LOCAL_UID}
            workspace={workspace}
            onRefresh={refreshWorkspace}
          />
        )}
        {activeSection === 'resources' && (
          <ResourceCenterView
            uid={LOCAL_UID}
            workspace={workspace}
            customResources={[]}
            onRefresh={refreshWorkspace}
          />
        )}
        {activeSection === 'practice' && (
          <PracticeLabView
            uid={LOCAL_UID}
            workspace={workspace}
            onRefresh={refreshWorkspace}
          />
        )}
        {activeSection === 'projects' && (
          <ProjectsWorkspaceView
            uid={LOCAL_UID}
            workspace={workspace}
            onRefresh={refreshWorkspace}
          />
        )}
        {activeSection === 'schedule' && (
          <SchedulePlannerView
            uid={LOCAL_UID}
            workspace={workspace}
            onRefresh={refreshWorkspace}
          />
        )}
        {activeSection === 'analytics' && <AnalyticsView workspace={workspace} />}
        {activeSection === 'history' && <LearningHistoryView workspace={workspace} />}
        {activeSection === 'notifications' && (
          <NotificationsView
            uid={LOCAL_UID}
            workspace={workspace}
            onRefresh={refreshWorkspace}
          />
        )}
        {activeSection === 'help' && <HelpSupportView uid={LOCAL_UID} />}
        {activeSection === 'profile' && (
          <ProfileView
            uid={LOCAL_UID}
            workspace={workspace}
            onRefresh={refreshWorkspace}
          />
        )}
        {activeSection === 'settings' && (
          <SettingsView
            uid={LOCAL_UID}
            workspace={workspace}
            onRefresh={refreshWorkspace}
          />
        )}
        </Suspense>
      </AppShell>
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <EdupathApp />
      </ThemeProvider>
    </ErrorBoundary>
  );
}
