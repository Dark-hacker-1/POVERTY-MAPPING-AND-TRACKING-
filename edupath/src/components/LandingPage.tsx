import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  Compass,
  FileText,
  FlaskConical,
  FolderGit2,
  CalendarDays,
  ChevronDown,
  MessageSquare,
  CheckCircle2,
  Sun,
  Moon,
  Menu,
  X,
} from 'lucide-react';
import { EdupathLogo } from './Logo';
import { useTheme } from './ThemeProvider';

import HERO_IMG from '../assets/images/edupath_hero_workspace_1798811684304.jpg';
import AI_IMG from '../assets/images/edupath_ai_companion_1798811684175.jpg';
import ROADMAP_IMG from '../assets/images/edupath_roadmap_visual_1798811682875.jpg';
import PRACTICE_IMG from '../assets/images/edupath_practice_lab_1798811685121.jpg';

const STEPS = [
  {
    number: '01',
    title: 'Define your starting point',
    body: 'Share your current skills, interests, education, and weekly study time. Upload a resume or project write-up if you want structured evidence extracted before you review it.',
  },
  {
    number: '02',
    title: 'Identify real skill gaps',
    body: 'Compare your background against the skills required for your goal. Self-reported knowledge stays distinct from assessment-demonstrated proficiency.',
  },
  {
    number: '03',
    title: 'Follow a phased roadmap',
    body: 'Generate a personalized sequence of phases, prerequisites, exercises, mini-projects, and checkpoints sized to the hours you actually have each week.',
  },
  {
    number: '04',
    title: 'Practice, build, and measure',
    body: 'Use the Practice Lab, Project Workspace, and EDUPATH AI to turn study time into verified assessment results and documented project evidence.',
  },
];

const FAQS = [
  {
    q: 'Do I need to know my exact career path before starting?',
    a: 'No. In your profile you can leave your target role open and focus on broad areas of interest. EDUPATH AI can help you explore pathways before you commit to a formal roadmap.',
  },
  {
    q: 'How does EDUPATH distinguish claimed skills from verified skills?',
    a: 'Every skill in your profile carries an explicit classification: Demonstrated, Developing, Self-reported, Not yet assessed, or Missing. Uploading a resume extracts supporting evidence for your review, and skills only become Demonstrated after meaningful assessment evidence.',
  },
  {
    q: 'What is EDUPATH AI?',
    a: 'EDUPATH AI is a single unified learning companion built directly into your workspace. It returns immediate answers grounded in your profile, roadmap, and skill gaps—supporting concept explanations, debugging, study planning, interview prep, and document summaries.',
  },
  {
    q: 'Are the external resources real and up to date?',
    a: 'Yes. The Resource Center curates direct links to official documentation, open university courses, and established practice platforms without inventing course prices or platform integrations.',
  },
];

export function LandingPage({ onEnterApp }: { onEnterApp: () => void }) {
  const { resolved, setPreference } = useTheme();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSent, setContactSent] = useState(false);
  const [contactError, setContactError] = useState('');

  const handleContact = (e: FormEvent) => {
    e.preventDefault();
    setContactError('');
    if (!contactName.trim() || !contactEmail.includes('@') || contactMessage.trim().length < 10) {
      setContactError('Please enter your name, a valid email address, and a brief message (at least 10 characters).');
      return;
    }
    setContactSent(true);
    setContactName('');
    setContactEmail('');
    setContactMessage('');
  };

  return (
    <div id="home" className="min-h-screen bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      {/* Top Bar Contract: 3 zones */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-[#0B1120]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a href="#home" className="whitespace-nowrap shrink-0">
            <EdupathLogo size={28} />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#home" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">Home</a>
            <a href="#features" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">Features</a>
            <a href="#how-it-works" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">How It Works</a>
            <a href="#about" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">About</a>
            <a href="#contact" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">Contact</a>
          </nav>

          <div className="hidden md:flex items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={onEnterApp}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white transition-colors whitespace-nowrap shrink-0"
            >
              Open Workspace
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((o) => !o)}
            aria-label="Toggle navigation menu"
            className="md:hidden p-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1120] px-6 py-4 space-y-3">
            <div className="flex flex-col gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
              <a href="#features" onClick={() => setMobileMenuOpen(false)} className="py-1.5">Features</a>
              <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)} className="py-1.5">How It Works</a>
              <a href="#about" onClick={() => setMobileMenuOpen(false)} className="py-1.5">About</a>
              <a href="#contact" onClick={() => setMobileMenuOpen(false)} className="py-1.5">Contact</a>
            </div>
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-3">
              <button
                type="button"
                onClick={() => { setMobileMenuOpen(false); onEnterApp(); }}
                className="flex-1 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white"
              >
                Open Workspace
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-6 pt-16 pb-20 lg:pt-24 lg:pb-28">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400 mb-4 tracking-wide">
              Learn Smarter · Build Skills · Reach Your Goals
            </p>
            <h1 className="font-display font-bold tracking-tight text-slate-900 dark:text-white text-balance leading-[1.08] text-[clamp(2.25rem,4vw,3.6rem)]">
              Your Learning Journey, Powered by Intelligence.
            </h1>
            <p className="mt-6 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Discover your skills, identify what you need to learn, and follow a personalized roadmap to achieve your goals with EDUPATH AI.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onEnterApp}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
              >
                <span>Start Learning</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#features"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
              >
                Explore Features
              </a>
            </div>
            <div className="mt-10 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Unified AI Companion</span>
              <span aria-hidden="true">·</span>
              <span>Transparent Skill Evidence</span>
              <span aria-hidden="true">·</span>
              <span>Verified External Resources</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[320px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
              <img
                src={HERO_IMG}
                alt="Calm modern study workspace beside tall sunlit windows"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-transparent p-6">
                <p className="text-xs font-medium text-teal-300 mb-1">Workspace Preview</p>
                <p className="text-sm text-white/95 max-w-md leading-relaxed">
                  One calm workspace connecting your profile, skill gaps, phased roadmap, Practice Lab, and EDUPATH AI.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Platform Introduction */}
      <section id="about" className="border-y border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40">
        <div className="max-w-7xl mx-auto px-6 py-20 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">Why EDUPATH</p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white text-balance">
              Clarity before effort. Structure for every hour you study.
            </h2>
          </div>
          <div className="lg:col-span-7 space-y-5 text-slate-600 dark:text-slate-300 text-base leading-relaxed">
            <p>
              Self-directed learning breaks down when resources pile up without a map. Learners jump between tutorials, lose track of what they genuinely understand, and struggle to turn reading into practical work.
            </p>
            <p>
              EDUPATH organizes the full cycle in one place. Every roadmap adapts to your real weekly availability, every progress indicator reflects actual completed records in your account, and every assessment keeps self-reported familiarity clearly separate from demonstrated understanding.
            </p>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="max-w-7xl mx-auto px-6 py-20 lg:py-28">
        <div className="max-w-2xl mb-14">
          <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400 mb-3">How It Works</p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white text-balance">
            Four deliberate stages from curiosity to documented capability.
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {STEPS.map((step) => (
            <div
              key={step.number}
              className="pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-col"
            >
              <span className="font-mono text-xs text-indigo-600 dark:text-indigo-400 tabular-nums mb-3">
                {step.number}.
              </span>
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white mb-2.5">
                {step.title}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {step.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Core Features (Asymmetric Bento) */}
      <section id="features" className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40">
        <div className="max-w-7xl mx-auto px-6 py-20 lg:py-28">
          <div className="max-w-2xl mb-14">
            <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400 mb-3">Core Modules</p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white text-balance">
              Everything required to plan, practice, build, and track real progress.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <article className="md:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 flex flex-col justify-between gap-6">
              <div>
                <MessageSquare className="w-5 h-5 text-indigo-600 dark:text-indigo-400 mb-4" />
                <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white mb-2">
                  EDUPATH AI — Your Personal AI Learning Companion
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
                  One unified assistant aware of your goals, roadmap, assessments, and identified gaps. Explain technical concepts, debug code, rehearse interviews, summarize documents, or generate focused study plans without switching tools.
                </p>
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500 dark:text-slate-400 pt-4 border-t border-slate-100 dark:border-slate-800">
                <span>Immediate responses</span>
                <span aria-hidden="true">·</span>
                <span>Markdown & code copy</span>
                <span aria-hidden="true">·</span>
                <span>Searchable conversation history</span>
              </div>
            </article>

            <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8">
              <FileText className="w-5 h-5 text-teal-600 dark:text-teal-400 mb-4" />
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white mb-2">
                Document Intelligence
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Upload PDF, DOCX, TXT, or Markdown resumes and project notes. Extract education, projects, certifications, and supporting evidence to review before saving.
              </p>
            </article>

            <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8">
              <Compass className="w-5 h-5 text-blue-600 dark:text-blue-400 mb-4" />
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white mb-2">
                Skill-Gap Analysis & Roadmaps
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Transparent gap priorities mapped into versioned learning phases with prerequisites, exercises, mini-projects, and trackable objectives.
              </p>
            </article>

            <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8">
              <FlaskConical className="w-5 h-5 text-indigo-600 dark:text-indigo-400 mb-4" />
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white mb-2">
                Interactive Practice Lab
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Generate tailored multiple-choice quizzes, coding exercises, and interview prompts with hints, rubric feedback, and stored assessment history.
              </p>
            </article>

            <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8">
              <FolderGit2 className="w-5 h-5 text-teal-600 dark:text-teal-400 mb-4" />
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white mb-2">
                Project Workspace
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Turn concepts into portfolio pieces with milestone tracking, project notes, and documented submission evidence before marking work complete.
              </p>
            </article>

            <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 md:col-span-2 flex flex-col sm:flex-row sm:items-center gap-6 justify-between">
              <div className="max-w-lg">
                <CalendarDays className="w-5 h-5 text-blue-600 dark:text-blue-400 mb-4" />
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white mb-2">
                  Weekly Learning Planner & Recovery Suggestions
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Plan daily tasks with time estimates and priorities. If a session slips, EDUPATH suggests a realistic revised schedule—never changing your calendar silently.
                </p>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1.5 shrink-0">
                <div className="flex items-center gap-2"><BookOpen className="w-4 h-4 text-slate-400" /> Verified Resource Center</div>
                <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-slate-400" /> Weekly & Monthly Analytics</div>
              </div>
            </article>

            <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white mb-2">
                Light & Deep Navy Themes
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-4">
                Built for long focused reading sessions in daylight or evening study environments.
              </p>
              <button
                type="button"
                onClick={() => setPreference(resolved === 'dark' ? 'light' : 'dark')}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {resolved === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                <span>Switch to {resolved === 'dark' ? 'Light' : 'Dark'} theme</span>
              </button>
            </article>
          </div>
        </div>
      </section>

      {/* Visual Spotlights: EDUPATH AI, Roadmap, Progress */}
      <section className="max-w-7xl mx-auto px-6 py-20 lg:py-28 space-y-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 aspect-[4/3]">
            <img
              src={AI_IMG}
              alt="Abstract architectural diagram representing interconnected learning concepts"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="lg:col-span-6 space-y-4">
            <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">EDUPATH AI</p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white text-balance">
              Context-aware guidance, without model clutter.
            </h2>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Instead of juggling separate chatbot interfaces, EDUPATH AI keeps one continuous learning companion connected to your roadmap, assessment history, and project goals. Launch quick actions to explain a concept, review your roadmap, generate interview questions, or analyze your skill gaps in one click.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 order-2 lg:order-1 space-y-4">
            <p className="text-xs font-medium text-teal-600 dark:text-teal-400">Roadmap Preview</p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white text-balance">
              Structured learning phases that evolve with your work.
            </h2>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Every roadmap breaks a broad goal into clear phases with prerequisites, exercises, mini-projects, major milestones, and estimated duration. Regenerate when your goals shift while keeping earlier versions saved for reference.
            </p>
          </div>
          <div className="lg:col-span-6 order-1 lg:order-2 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 aspect-[4/3]">
            <img
              src={ROADMAP_IMG}
              alt="Ascending isometric blocks symbolizing phased skill progression"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 aspect-[4/3]">
            <img
              src={PRACTICE_IMG}
              alt="Minimalist engineering notebook and keyboard on clean stone desk"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="lg:col-span-6 space-y-4">
            <p className="text-xs font-medium text-blue-600 dark:text-blue-400">Progress Tracking</p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white text-balance">
              Metrics drawn strictly from real work you complete.
            </h2>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Your dashboard, weekly activity charts, and analytics reports never rely on placeholder numbers. Every completed objective, practice assessment, resource note, and project submission updates your record in real time.
            </p>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40">
        <div className="max-w-3xl mx-auto px-6 py-20 lg:py-24">
          <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400 mb-3">Frequently Asked Questions</p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white mb-10">
            Clear answers before you begin.
          </h2>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full py-5 flex items-center justify-between gap-4 text-left"
                  >
                    <span className="font-medium text-slate-900 dark:text-white text-sm sm:text-base">{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {isOpen && (
                    <p className="pb-5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Contact & Final Registration CTA */}
      <section id="contact" className="max-w-7xl mx-auto px-6 py-20 lg:py-28">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-5 flex flex-col justify-center">
            <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400 mb-3">Start With Purpose</p>
            <h2 className="font-display text-2xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-white text-balance">
              Build a learning system that fits your real schedule.
            </h2>
            <p className="mt-4 text-slate-600 dark:text-slate-300 leading-relaxed">
              Open your workspace to update your profile, analyze your skills, and start chatting with EDUPATH AI.
            </p>
            <div className="mt-7">
              <button
                type="button"
                onClick={onEnterApp}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors"
              >
                <span>Open Workspace</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white mb-1">
              Have a question? Send a note.
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
              For workspace guidance or bug reports, open the Help & Support center inside EDUPATH.
            </p>

            {contactSent ? (
              <div className="p-4 rounded-lg bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-900 text-sm text-teal-800 dark:text-teal-300 flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Thank you for reaching out. Your note has been recorded locally for this session.</span>
              </div>
            ) : (
              <form onSubmit={handleContact} className="space-y-4">
                {contactError && (
                  <p className="text-xs text-rose-600 dark:text-rose-400">{contactError}</p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input
                    type="text"
                    placeholder="Your name"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                  <input
                    type="email"
                    placeholder="Your email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                </div>
                <textarea
                  rows={3}
                  placeholder="How can we help?"
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white text-sm font-medium transition-colors"
                >
                  Send Message
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 py-10">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <EdupathLogo size={22} />
            <span aria-hidden="true">·</span>
            <span>Learn Smarter. Build Skills. Reach Your Goals.</span>
          </div>
          <div className="flex items-center gap-5">
            <a href="#features" className="hover:text-slate-900 dark:hover:text-white transition-colors">Features</a>
            <a href="#how-it-works" className="hover:text-slate-900 dark:hover:text-white transition-colors">How It Works</a>
            <button type="button" onClick={onEnterApp} className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Open Workspace
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
