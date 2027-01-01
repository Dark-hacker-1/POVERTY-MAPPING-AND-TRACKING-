import { useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, Loader2 } from 'lucide-react';
import { EdupathLogo } from './Logo';
import type { UserProfile } from '../types/edupath';

interface OnboardingWizardProps {
  profile: UserProfile;
  onComplete: (updates: Partial<UserProfile>, seedSkills: string[]) => Promise<void>;
  onSkip: () => Promise<void>;
}

const LEARNING_FORMATS = [
  'Mixed (reading, projects, practice)',
  'Hands-on projects first',
  'Structured reading & documentation',
  'Interactive quizzes & problem sets',
  'Video tutorials & guided labs',
];

const EDUCATION_LEVELS = [
  'High School Student',
  'Undergraduate Student',
  'Graduate Student',
  'Self-Taught Learner',
  'Working Professional',
  'Career Changer',
];

function splitCommaList(val: string): string[] {
  return val
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 30);
}

export function OnboardingWizard({ profile, onComplete, onSkip }: OnboardingWizardProps) {
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);

  const [displayName, setDisplayName] = useState(profile.displayName || '');
  const [educationLevel, setEducationLevel] = useState(profile.educationLevel || 'Undergraduate Student');
  const [institution, setInstitution] = useState(profile.institution || '');
  const [currentLevel, setCurrentLevel] = useState(profile.currentLevel || 'Beginner');

  const [existingSkills, setExistingSkills] = useState((profile.existingSkills ?? []).join(', '));
  const [programmingLanguages, setProgrammingLanguages] = useState((profile.programmingLanguages ?? []).join(', '));
  const [interests, setInterests] = useState((profile.interests ?? []).join(', '));
  const [previousProjects, setPreviousProjects] = useState(profile.previousProjects || '');
  const [certifications, setCertifications] = useState(profile.certifications || '');

  const [careerObjectives, setCareerObjectives] = useState(profile.careerObjectives || '');
  const [targetRole, setTargetRole] = useState(profile.targetRole || '');
  const [weeklyHours, setWeeklyHours] = useState(profile.weeklyHours ?? 8);
  const [preferredFormat, setPreferredFormat] = useState(profile.preferredFormat || LEARNING_FORMATS[0]);
  const [preferredLanguage, setPreferredLanguage] = useState(profile.preferredLanguage || 'English');

  const totalSteps = 3;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (step < totalSteps - 1) {
      setStep((s) => s + 1);
      return;
    }
    setSaving(true);
    try {
      const skillsArr = splitCommaList(existingSkills);
      const langsArr = splitCommaList(programmingLanguages);
      const mergedUnique = Array.from(new Set([...skillsArr, ...langsArr]));
      await onComplete(
        {
          displayName: displayName.trim() || profile.displayName || 'Learner',
          educationLevel,
          institution: institution.trim(),
          currentLevel,
          existingSkills: skillsArr,
          programmingLanguages: langsArr,
          interests: splitCommaList(interests),
          previousProjects: previousProjects.trim(),
          certifications: certifications.trim(),
          careerObjectives: careerObjectives.trim(),
          targetRole: targetRole.trim(),
          weeklyHours: Math.max(1, Math.min(80, Number(weeklyHours) || 8)),
          preferredFormat,
          preferredLanguage: preferredLanguage.trim() || 'English',
          onboardingCompleted: true,
        },
        mergedUnique,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B1120] flex flex-col items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-10">
        <div className="flex items-center justify-between mb-8">
          <EdupathLogo size={26} />
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            Step {step + 1} of {totalSteps}
          </span>
        </div>

        <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mb-8">
          <div
            className="h-full bg-indigo-600 transition-all duration-300"
            style={{ width: `${((step + 1) / totalSteps) * 100}%` }}
          />
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {step === 0 && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
                  Let's personalize your learning space
                </h1>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                  Tell us where you are starting from. You can edit any of these answers later in your profile.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Full name</label>
                  <input
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Education level</label>
                  <select
                    value={educationLevel}
                    onChange={(e) => setEducationLevel(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  >
                    {EDUCATION_LEVELS.map((lv) => (
                      <option key={lv} value={lv}>{lv}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Institution or company <span className="text-slate-400 font-normal">(optional)</span>
                  </label>
                  <input
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    placeholder="University, school, or organization"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Current learning level</label>
                  <select
                    value={currentLevel}
                    onChange={(e) => setCurrentLevel(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
                  Current skills & background
                </h1>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                  Skills added here are recorded as self-reported until supported by Practice Lab assessments.
                </p>
              </div>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Existing technical skills <span className="text-slate-400 font-normal">(comma-separated)</span>
                  </label>
                  <input
                    value={existingSkills}
                    onChange={(e) => setExistingSkills(e.target.value)}
                    placeholder="HTML, Git, SQL, Linux basics"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Programming languages known <span className="text-slate-400 font-normal">(comma-separated)</span>
                  </label>
                  <input
                    value={programmingLanguages}
                    onChange={(e) => setProgrammingLanguages(e.target.value)}
                    placeholder="Python, JavaScript, TypeScript"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Areas of interest <span className="text-slate-400 font-normal">(comma-separated)</span>
                  </label>
                  <input
                    value={interests}
                    onChange={(e) => setInterests(e.target.value)}
                    placeholder="Web Development, Cybersecurity, Cloud Computing, AI"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Previous projects <span className="text-slate-400 font-normal">(optional)</span>
                  </label>
                  <textarea
                    rows={2}
                    value={previousProjects}
                    onChange={(e) => setPreviousProjects(e.target.value)}
                    placeholder="Briefly list any projects you have worked on"
                    className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Certifications <span className="text-slate-400 font-normal">(optional)</span>
                  </label>
                  <input
                    value={certifications}
                    onChange={(e) => setCertifications(e.target.value)}
                    placeholder="Any certificates earned or in progress"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
                  Goals & study rhythm
                </h1>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                  Leave target role blank if you are still exploring options—EDUPATH AI can help you decide later.
                </p>
              </div>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Learning or career objectives
                  </label>
                  <textarea
                    rows={3}
                    value={careerObjectives}
                    onChange={(e) => setCareerObjectives(e.target.value)}
                    placeholder="What do you want to understand, build, or become ready for over the next 6 months?"
                    className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Target role <span className="text-slate-400 font-normal">(optional)</span>
                    </label>
                    <input
                      value={targetRole}
                      onChange={(e) => setTargetRole(e.target.value)}
                      placeholder="Exploring — leave blank if unsure"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Available weekly learning time (hours)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={80}
                      value={weeklyHours}
                      onChange={(e) => setWeeklyHours(Number(e.target.value))}
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Preferred learning format
                    </label>
                    <select
                      value={preferredFormat}
                      onChange={(e) => setPreferredFormat(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                    >
                      {LEARNING_FORMATS.map((f) => (
                        <option key={f} value={f}>{f}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Preferred learning language
                    </label>
                    <input
                      value={preferredLanguage}
                      onChange={(e) => setPreferredLanguage(e.target.value)}
                      placeholder="English"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="pt-6 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {step > 0 && (
                <button
                  type="button"
                  onClick={() => setStep((s) => s - 1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
              )}
              <button
                type="button"
                onClick={onSkip}
                disabled={saving}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
              >
                Skip for now
              </button>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white transition-colors disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : step === totalSteps - 1 ? (
                <>
                  <Check className="w-4 h-4" />
                  Finish setup
                </>
              ) : (
                <>
                  Continue
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
