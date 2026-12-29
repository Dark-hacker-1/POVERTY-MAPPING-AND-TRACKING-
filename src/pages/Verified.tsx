import { useIssues } from '../hooks/useIssues';
import { IssueCard } from '../components/IssueCard';
import { isSupabaseConfigured, supabaseSetupMessage } from '../lib/supabase';

export function Verified() {
  const { issues, loading, error, refresh } = useIssues();
  const done = issues.filter((issue) => issue.status === 'RESOLVED');

  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-widest text-teal-700">Public accountability</p>
      <h1 className="mt-1 text-3xl font-bold">Verified fixes</h1>
      <p className="mt-2 text-sm text-slate-500">Only citizen-confirmed resolutions are included here.</p>
      {!isSupabaseConfigured ? <p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{supabaseSetupMessage}</p> : error ? <div className="mt-5 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}<button type="button" onClick={() => void refresh()} className="ml-3 font-semibold underline">Retry</button></div> : loading ? <p className="mt-5 text-sm text-slate-500">Loading verified fixes…</p> : done.length ? <div className="mt-5 grid gap-4 md:grid-cols-2">{done.map((issue) => <IssueCard key={issue.id} issue={issue} />)}</div> : <div className="mt-5 rounded-2xl border border-dashed bg-white p-12 text-center text-slate-500">Verified resolutions will appear here when citizens confirm completed work.</div>}
    </div>
  );
}
