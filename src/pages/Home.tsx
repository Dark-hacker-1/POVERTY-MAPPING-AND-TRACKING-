import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Globe2,
  HeartHandshake,
  MapPinned,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useIssues } from '../hooks/useIssues';
import { IssueCard } from '../components/IssueCard';
import { isSupabaseConfigured, supabaseSetupMessage } from '../lib/supabase';

const steps = [
  { icon: MapPinned, title: 'Report with evidence', description: 'Citizens share a photo, location, and the story behind a local problem.' },
  { icon: Users, title: 'Volunteers take action', description: 'Nearby volunteers discover issues, join forces, and document completed work.' },
  { icon: CheckCircle2, title: 'Verify the outcome', description: 'Reporting citizens review evidence before a resolution is marked verified.' },
] as const;

export function Home() {
  const { issues, loading, error, refresh } = useIssues();
  const count = (status: string) => issues.filter((issue) => issue.status === status).length;
  const stats = [
    { label: 'Reported problems', value: issues.length, icon: MapPinned },
    { label: 'Open problems', value: count('OPEN') + count('REOPENED'), icon: HeartHandshake },
    { label: 'In progress', value: count('IN_PROGRESS') + count('CLAIMED'), icon: Users },
    { label: 'Verified resolutions', value: count('RESOLVED'), icon: CheckCircle2 },
  ];

  return (
    <div className="space-y-12 pb-4">
      <section className="relative isolate overflow-hidden rounded-[2rem] bg-gradient-to-br from-teal-950 via-teal-900 to-emerald-800 px-6 py-10 text-white shadow-2xl shadow-teal-950/10 sm:px-10 lg:px-14 lg:py-16">
        <div className="hero-grid absolute inset-0 -z-10 opacity-30" />
        <div className="absolute -right-24 -top-24 -z-10 h-80 w-80 rounded-full border-[45px] border-white/5" />
        <div className="absolute -bottom-32 left-1/3 -z-10 h-72 w-72 rounded-full bg-emerald-400/10 blur-3xl" />
        <div className="relative grid items-center gap-10 lg:grid-cols-[1.15fr_.85fr]">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-teal-50">
              <ShieldCheck size={15} /> Tamil Nadu → India · Community powered
            </span>
            <h1 className="mt-6 max-w-2xl text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              Small reports.<br /><span className="text-teal-300">Real change.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-teal-50/90 sm:text-lg">
              Connect citizens and volunteers to identify local problems, coordinate action, and make every solution visible.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/report" className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-teal-950 shadow-lg shadow-teal-950/20 transition hover:-translate-y-0.5 hover:bg-teal-50">
                Report a problem <ArrowRight size={17} />
              </Link>
              <Link to="/register?role=volunteer" className="rounded-xl border border-white/30 bg-white/5 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/15">
                Become a volunteer
              </Link>
            </div>
            <div className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-xs text-teal-100/80">
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={14} /> Free to join</span>
              <span className="inline-flex items-center gap-1.5"><ShieldCheck size={14} /> Public transparency</span>
              <span className="inline-flex items-center gap-1.5"><Award size={14} /> Volunteer rewards</span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-sm lg:mx-0">
            <div className="rounded-3xl border border-white/15 bg-white/10 p-5 shadow-2xl backdrop-blur sm:p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-300 text-teal-950"><Globe2 size={23} /></span>
                <div>
                  <p className="text-sm font-bold">Coverage that goes further</p>
                  <p className="mt-0.5 text-xs text-teal-100/70">From your district to the whole country</p>
                </div>
              </div>
              <div className="mt-6 grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-white/10 p-4">
                  <p className="text-3xl font-extrabold">36</p>
                  <p className="mt-1 text-xs text-teal-100/70">States & union territories</p>
                </div>
                <div className="rounded-2xl bg-white/10 p-4">
                  <p className="text-3xl font-extrabold">38</p>
                  <p className="mt-1 text-xs text-teal-100/70">Tamil Nadu districts</p>
                </div>
              </div>
              <Link to="/map" className="mt-5 flex items-center justify-between rounded-xl bg-white px-4 py-3 text-sm font-bold text-teal-900 transition hover:bg-teal-50">
                Explore the live map <ArrowRight size={17} />
              </Link>
            </div>
            <div className="absolute -bottom-5 -left-4 hidden items-center gap-2 rounded-2xl border border-white/20 bg-teal-900 px-4 py-3 text-xs font-semibold shadow-xl sm:flex">
              <Users size={16} className="text-teal-300" /> Citizens + volunteers, together
            </div>
          </div>
        </div>
      </section>

      {!isSupabaseConfigured && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {supabaseSetupMessage}
        </div>
      )}

      <section>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-teal-700">Live community impact</p>
            <h2 className="mt-1 text-2xl font-bold sm:text-3xl">Transparency at a glance</h2>
          </div>
          <span className="text-xs text-slate-400">Live database totals</span>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map(({ label, value, icon: Icon }) => (
            <div key={label} className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-soft transition hover:-translate-y-0.5 hover:border-teal-200">
              <div className="flex items-start justify-between gap-2">
                <p className="text-3xl font-extrabold text-teal-800">{loading ? '—' : value}</p>
                <span className="rounded-xl bg-teal-50 p-2 text-teal-700"><Icon size={18} /></span>
              </div>
              <p className="mt-2 text-sm text-slate-500">{label}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft sm:p-8">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-widest text-teal-700">How it works</p>
          <h2 className="mt-1 text-2xl font-bold sm:text-3xl">From noticing to resolving</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">A simple, accountable path for every community report.</p>
        </div>
        <div className="mt-7 grid gap-4 md:grid-cols-3">
          {steps.map(({ icon: Icon, title, description }, index) => (
            <div key={title} className="relative rounded-2xl border border-slate-100 bg-slate-50/70 p-5">
              <div className="flex items-center justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-100 text-teal-800"><Icon size={22} /></span>
                <span className="font-mono text-xs font-bold text-teal-400">0{index + 1}</span>
              </div>
              <h3 className="mt-5 font-bold">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-3xl border border-teal-100 bg-teal-50 p-6 sm:p-8">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-700 text-white"><Users size={22} /></span>
          <h2 className="mt-5 text-2xl font-bold">Bring your neighborhood together</h2>
          <p className="mt-2 max-w-lg text-sm leading-6 text-slate-600">Join as a volunteer, discover problems near you, and earn credits and badges for citizen-approved work.</p>
          <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold text-teal-800">
            <span className="rounded-full bg-white px-3 py-1.5">10 credits per approved task</span>
            <span className="rounded-full bg-white px-3 py-1.5">3 achievement badges</span>
          </div>
          <Link to="/register?role=volunteer" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-teal-800 px-5 py-3 text-sm font-bold text-white hover:bg-teal-900">Join the volunteer network <ArrowRight size={16} /></Link>
        </div>
        <div className="rounded-3xl border border-amber-100 bg-amber-50 p-6 sm:p-8">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500 text-white"><Globe2 size={22} /></span>
          <h2 className="mt-5 text-2xl font-bold">See what needs attention</h2>
          <p className="mt-2 max-w-lg text-sm leading-6 text-slate-600">Explore a full Tamil Nadu district map or zoom out to India. Filter by place and status to find reports that match your skills.</p>
          <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold text-amber-900">
            <span className="rounded-full bg-white px-3 py-1.5">Tamil Nadu districts</span>
            <span className="rounded-full bg-white px-3 py-1.5">India-wide view</span>
          </div>
          <Link to="/map" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-sm font-bold text-white hover:bg-amber-600">Explore the problem map <ArrowRight size={16} /></Link>
        </div>
      </section>

      <section>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-teal-700">Public transparency</p>
            <h2 className="mt-1 text-2xl font-bold sm:text-3xl">Community problems</h2>
            <p className="mt-1 text-sm text-slate-500">Browse reports and follow their progress. No login required.</p>
          </div>
          <Link to="/issues" className="inline-flex items-center gap-2 text-sm font-semibold text-teal-800">View all reports <ArrowRight size={16} /></Link>
        </div>
        {error ? (
          <div className="rounded-2xl border bg-white p-8 text-center">
            <p className="text-sm text-slate-600">Unable to load reports. {error}</p>
            <button type="button" onClick={() => void refresh()} className="mt-4 rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white">Try again</button>
          </div>
        ) : loading ? (
          <p className="rounded-2xl border bg-white p-8 text-center text-sm text-slate-500">Loading community reports…</p>
        ) : issues.length === 0 ? (
          <div className="rounded-2xl border border-dashed bg-white px-6 py-12 text-center">
            <HeartHandshake className="mx-auto text-teal-700" size={34} />
            <h3 className="mt-3 font-bold">No community problems have been reported yet.</h3>
            <p className="mt-1 text-sm text-slate-500">Be the first to report an issue and help your community.</p>
            <Link to="/report" className="mt-4 inline-flex rounded-xl bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white">Report a problem</Link>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">{issues.slice(0, 6).map((issue) => <IssueCard key={issue.id} issue={issue} />)}</div>
        )}
      </section>

      <section className="relative overflow-hidden rounded-3xl bg-slate-900 px-6 py-8 text-white sm:px-10 sm:py-10">
        <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-teal-400/10 blur-2xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-6">
          <div className="max-w-xl">
            <p className="text-xs font-bold uppercase tracking-widest text-teal-300">Ready when you are</p>
            <h2 className="mt-2 text-2xl font-bold sm:text-3xl">Ready to make a difference?</h2>
            <p className="mt-2 text-sm leading-6 text-slate-300">Report a local problem or lend your time to a community that needs it.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/report" className="rounded-xl bg-white px-5 py-3 text-sm font-bold text-slate-900">Report a problem</Link>
            <Link to="/register" className="rounded-xl border border-white/25 px-5 py-3 text-sm font-bold text-white hover:bg-white/10">Create an account</Link>
          </div>
        </div>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t pt-6 text-xs text-slate-500">
        <span>© {new Date().getFullYear()} Poverty Mapping & Tracking</span>
        <div className="flex gap-4"><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link><Link to="/login">Login</Link></div>
      </footer>
    </div>
  );
}
