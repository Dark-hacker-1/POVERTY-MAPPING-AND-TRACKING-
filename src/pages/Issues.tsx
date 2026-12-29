import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Globe2, MapPin, Search, SlidersHorizontal } from 'lucide-react';
import { useIssues } from '../hooks/useIssues';
import { IssueCard, StatusPill } from '../components/IssueCard';
import { MapView } from '../components/MapView';
import { isSupabaseConfigured, supabase, supabaseSetupMessage } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useRealtime } from '../contexts/RealtimeContext';
import { dateLabel, errorMessage } from '../lib/utils';
import {
  DISTRICT_ALIASES,
  INDIAN_STATES,
  STATE_ALIASES,
  TAMIL_NADU_DISTRICTS,
  placeMatches,
  type MapRegion,
} from '../lib/geo';
import type { Issue, IssueComment, IssueEvidence, IssueStatus, IssueVolunteer } from '../types';

const statuses: IssueStatus[] = [
  'OPEN',
  'CLAIMED',
  'IN_PROGRESS',
  'AWAITING_CITIZEN_CONFIRMATION',
  'RESOLVED',
  'DISPUTED',
  'REOPENED',
];

const joinableStatuses: IssueStatus[] = ['OPEN', 'CLAIMED', 'IN_PROGRESS', 'REOPENED'];

function SetupMessage() {
  return <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{supabaseSetupMessage}</div>;
}

export function Feed() {
  const { issues, loading, error, refresh } = useIssues();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('ALL');

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return issues.filter((issue) => {
      const matchesStatus = status === 'ALL' || issue.status === status;
      const searchable = `${issue.title} ${issue.category} ${issue.locality} ${issue.city} ${issue.issue_code}`.toLowerCase();
      return matchesStatus && (!search || searchable.includes(search));
    });
  }, [issues, query, status]);

  return (
    <div>
      <div className="mb-6">
        <p className="text-xs font-bold uppercase tracking-widest text-teal-700">Public issue directory</p>
        <h1 className="mt-1 text-3xl font-bold">Community problems</h1>
        <p className="mt-1 text-sm text-slate-500">Public reports from citizens. View details without signing in.</p>
      </div>
      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_220px]">
        <div className="relative">
          <Search className="absolute left-3 top-3 text-slate-400" size={18} />
          <input aria-label="Search community issues" className="field pl-10" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search title, location, category or ID…" />
        </div>
        <select aria-label="Filter by status" className="field" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="ALL">All statuses</option>
          {statuses.map((value) => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}
        </select>
      </div>
      {!isSupabaseConfigured ? <SetupMessage /> : error ? (
        <div className="rounded-xl border bg-white p-8 text-center">
          <p className="text-sm text-slate-600">Unable to load reports. {error}</p>
          <button type="button" onClick={() => void refresh()} className="mt-4 rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white">Try again</button>
        </div>
      ) : loading ? <p className="p-10 text-center">Loading…</p> : filtered.length ? (
        <div className="grid gap-4 lg:grid-cols-2">{filtered.map((issue) => <IssueCard key={issue.id} issue={issue} />)}</div>
      ) : (
        <div className="rounded-2xl border border-dashed bg-white p-12 text-center text-slate-500">No matching reports found.</div>
      )}
    </div>
  );
}

export function ProblemMap() {
  const { issues, loading, error, refresh } = useIssues();
  const [region, setRegion] = useState<MapRegion>('tamil-nadu');
  const [stateFilter, setStateFilter] = useState('Tamil Nadu');
  const [districtFilter, setDistrictFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const districtOptions = useMemo(() => {
    if (region === 'tamil-nadu') return [...TAMIL_NADU_DISTRICTS];
    return Array.from(new Set(issues.map((issue) => issue.district).filter(Boolean))).sort((a, b) => a.localeCompare(b));
  }, [issues, region]);

  const filteredIssues = useMemo(() => issues.filter((issue) => {
    const matchesState = region === 'tamil-nadu'
      ? placeMatches(issue.state, 'Tamil Nadu', STATE_ALIASES['Tamil Nadu'])
      : stateFilter === 'ALL' || placeMatches(issue.state, stateFilter, STATE_ALIASES[stateFilter] || []);
    const matchesDistrict = districtFilter === 'ALL' || placeMatches(
      issue.district,
      districtFilter,
      DISTRICT_ALIASES[districtFilter] || [],
    );
    const matchesStatus = statusFilter === 'ALL' || issue.status === statusFilter;
    return matchesState && matchesDistrict && matchesStatus;
  }), [issues, region, stateFilter, districtFilter, statusFilter]);

  function changeRegion(nextRegion: MapRegion) {
    setRegion(nextRegion);
    setStateFilter(nextRegion === 'tamil-nadu' ? 'Tamil Nadu' : 'ALL');
    setDistrictFilter('ALL');
  }

  function clearFilters() {
    setStateFilter(region === 'tamil-nadu' ? 'Tamil Nadu' : 'ALL');
    setDistrictFilter('ALL');
    setStatusFilter('ALL');
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-teal-700">India + Tamil Nadu coverage</p>
          <h1 className="mt-1 text-3xl font-bold sm:text-4xl">Find problems. Mobilize help.</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Explore community reports across Tamil Nadu or all of India. Select an outline or use the filters to find where help is needed.</p>
        </div>
        <Link to="/report" className="rounded-xl bg-teal-800 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-teal-900">Report a problem</Link>
      </div>

      {!isSupabaseConfigured && <div className="mb-5"><SetupMessage /></div>}
      {error && (
        <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <p>Reports could not be loaded. {error}</p>
          <button type="button" onClick={() => void refresh()} className="mt-2 font-semibold underline">Try again</button>
          <span className="ml-2 text-xs">The boundary map is still available.</span>
        </div>
      )}
      {loading ? <div className="rounded-xl bg-white p-10">Loading map…</div> : (
        <>
          <div className="mb-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex rounded-xl bg-slate-100 p-1" aria-label="Choose map region">
                <button type="button" onClick={() => changeRegion('tamil-nadu')} className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition ${region === 'tamil-nadu' ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
                  <MapPin size={16} /> Tamil Nadu
                </button>
                <button type="button" onClick={() => changeRegion('india')} className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition ${region === 'india' ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
                  <Globe2 size={16} /> India
                </button>
              </div>
              <span className="text-xs font-semibold text-slate-500">{filteredIssues.length} of {issues.length} reports in this view</span>
            </div>
            <div className={`mt-4 grid gap-3 ${region === 'india' ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
              {region === 'india' && (
                <label className="field-label">State / union territory
                  <select className="field" value={stateFilter} onChange={(event) => { setStateFilter(event.target.value); setDistrictFilter('ALL'); }}>
                    <option value="ALL">All India</option>
                    {INDIAN_STATES.map((state) => <option key={state} value={state}>{state}</option>)}
                  </select>
                </label>
              )}
              <label className="field-label">District
                <select className="field" value={districtFilter} onChange={(event) => setDistrictFilter(event.target.value)}>
                  <option value="ALL">All districts</option>
                  {districtOptions.map((district) => <option key={district} value={district}>{district}</option>)}
                </select>
              </label>
              <label className="field-label">Issue status
                <select className="field" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                  <option value="ALL">All statuses</option>
                  {statuses.map((status) => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}
                </select>
              </label>
            </div>
            <p className="mt-3 flex items-center gap-2 text-xs text-slate-400"><SlidersHorizontal size={14} /> Tip: select a state or district outline on the map to filter reports.</p>
          </div>

          <MapView
            issues={filteredIssues}
            region={region}
            selectedState={region === 'india' && stateFilter !== 'ALL' ? stateFilter : undefined}
            selectedDistrict={region === 'tamil-nadu' && districtFilter !== 'ALL' ? districtFilter : undefined}
            onStateSelect={(state) => { setRegion('india'); setStateFilter(state); setDistrictFilter('ALL'); }}
            onDistrictSelect={(district) => { setRegion('tamil-nadu'); setStateFilter('Tamil Nadu'); setDistrictFilter(district); }}
          />

          <div className="mt-7">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-teal-700">In this view</p>
                <h2 className="mt-1 text-2xl font-bold">Community reports</h2>
              </div>
              <Link to="/issues" className="text-sm font-semibold text-teal-800">Open full directory →</Link>
            </div>
            {filteredIssues.length ? (
              <div className="grid gap-4 lg:grid-cols-2">{filteredIssues.slice(0, 6).map((issue) => <IssueCard key={issue.id} issue={issue} />)}</div>
            ) : (
              <div className="rounded-2xl border border-dashed bg-white p-10 text-center">
                <MapPin className="mx-auto mb-3 text-teal-700" size={30} />
                <h3 className="font-bold">{issues.length ? 'No reports match these filters.' : 'The map is ready for the first report.'}</h3>
                <p className="mt-2 text-sm text-slate-500">{issues.length ? 'Try another district, state, or status.' : 'Explore the full map now, or help your community by submitting a report.'}</p>
                <div className="mt-4 flex flex-wrap justify-center gap-3">
                  {issues.length > 0 && <button type="button" onClick={clearFilters} className="rounded-lg border px-4 py-2 text-sm font-semibold text-teal-800">Clear filters</button>}
                  <Link to="/report" className="rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white">Report a problem</Link>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export function IssueDetail() {
  const { id } = useParams<{ id: string }>();
  const { user, profile, loading: authLoading } = useAuth();
  const { revision: realtimeRevision, status: realtimeStatus } = useRealtime();
  const [issue, setIssue] = useState<Issue | null>(null);
  const [evidence, setEvidence] = useState<IssueEvidence[]>([]);
  const [volunteers, setVolunteers] = useState<IssueVolunteer[]>([]);
  const [comments, setComments] = useState<IssueComment[]>([]);
  const [comment, setComment] = useState('');
  const [notice, setNotice] = useState('');
  const [noticeIsError, setNoticeIsError] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<'join' | 'comment' | 'verify' | null>(null);
  const [joined, setJoined] = useState(false);
  const [canReview, setCanReview] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const refresh = () => setReloadKey((value) => value + 1);

  useEffect(() => setNotice(''), [id]);

  useEffect(() => {
    let cancelled = false;

    async function loadIssue() {
      if (!id) {
        setLoadError('No issue was specified.');
        setLoading(false);
        return;
      }
      if (!supabase) {
        setLoadError(supabaseSetupMessage);
        setLoading(false);
        return;
      }

      setLoading(true);
      setLoadError('');
      setJoined(false);
      setCanReview(false);

      try {
        const { data: issueData, error: issueError } = await supabase
          .from('public_issues')
          .select('*')
          .eq('issue_code', id)
          .maybeSingle();

        if (issueError) throw issueError;
        if (cancelled) return;
        if (!issueData) {
          setIssue(null);
          setLoadError('This report was not found or is not publicly available.');
          return;
        }

        const publicIssue = issueData as Issue;
        const [evidenceResult, volunteerResult, commentResult] = await Promise.all([
          supabase.from('issue_evidence').select('id, issue_id, file_url, evidence_type, created_at').eq('issue_id', publicIssue.id).order('created_at'),
          supabase.from('issue_volunteers').select('id, joined_at').eq('issue_id', publicIssue.id).is('left_at', null),
          supabase.from('issue_comments').select('id, body, created_at').eq('issue_id', publicIssue.id).order('created_at', { ascending: false }),
        ]);

        if (cancelled) return;
        setIssue(publicIssue);
        setEvidence(evidenceResult.error ? [] : (evidenceResult.data || []) as IssueEvidence[]);
        setVolunteers(volunteerResult.error ? [] : (volunteerResult.data || []) as IssueVolunteer[]);
        setComments(commentResult.error ? [] : (commentResult.data || []) as IssueComment[]);

        let relatedError = Boolean(evidenceResult.error || volunteerResult.error || commentResult.error);
        if (user) {
          const [assignmentResult, reviewResult] = await Promise.all([
            supabase
              .from('issue_volunteers')
              .select('id')
              .eq('issue_id', publicIssue.id)
              .eq('volunteer_id', user.id)
              .is('left_at', null)
              .maybeSingle(),
            supabase
              .from('issues')
              .select('id')
              .eq('id', publicIssue.id)
              .eq('reporter_id', user.id)
              .maybeSingle(),
          ]);
          if (cancelled) return;
          relatedError = relatedError || Boolean(assignmentResult.error || reviewResult.error);
          setJoined(Boolean(assignmentResult.data));
          setCanReview(Boolean(reviewResult.data));
        }

        if (relatedError) {
          setNotice('Some participation details could not be loaded. You can retry by reloading this page.');
          setNoticeIsError(true);
        }
      } catch (error) {
        if (!cancelled) {
          setIssue(null);
          setLoadError(errorMessage(error, 'Unable to load this report.'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadIssue();
    return () => {
      cancelled = true;
    };
  }, [id, user?.id, reloadKey, realtimeRevision, realtimeStatus]);

  function showNotice(text: string, isError = true) {
    setNotice(text);
    setNoticeIsError(isError);
  }

  async function join() {
    if (!supabase || !issue) return;
    if (!user) {
      showNotice('Please log in as a volunteer to join.');
      return;
    }
    if (profile?.role !== 'volunteer') {
      showNotice('Only volunteer accounts can join an issue.');
      return;
    }

    setBusyAction('join');
    showNotice('');
    try {
      const { error } = await supabase.rpc('join_issue', { p_issue_id: issue.id });
      if (error) throw error;
      showNotice('You joined this issue. Thank you for helping.', false);
      refresh();
    } catch (error) {
      showNotice(errorMessage(error, 'Unable to join this issue.'));
    } finally {
      setBusyAction(null);
    }
  }

  async function addComment(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !issue) return;
    if (!user) {
      showNotice('Please log in to comment.');
      return;
    }
    if (!comment.trim()) {
      showNotice('Write a comment before posting.');
      return;
    }

    setBusyAction('comment');
    showNotice('');
    try {
      const { error } = await supabase.from('issue_comments').insert({
        issue_id: issue.id,
        user_id: user.id,
        body: comment.trim(),
      });
      if (error) throw error;
      setComment('');
      showNotice('Comment submitted.', false);
      refresh();
    } catch (error) {
      showNotice(errorMessage(error, 'Unable to post your comment.'));
    } finally {
      setBusyAction(null);
    }
  }

  async function verify(approved: boolean) {
    if (!supabase || !issue) return;
    if (!canReview) {
      showNotice('Only the reporting citizen can review this resolution.');
      return;
    }

    setBusyAction('verify');
    showNotice('');
    try {
      const { error } = await supabase.rpc('citizen_review_resolution', {
        p_issue_id: issue.id,
        p_approved: approved,
      });
      if (error) throw error;
      showNotice(approved ? 'Resolution confirmed.' : 'Resolution disputed.', false);
      refresh();
    } catch (error) {
      showNotice(errorMessage(error, 'Unable to review this resolution.'));
    } finally {
      setBusyAction(null);
    }
  }

  if (loading || authLoading) {
    return <div className="rounded-xl bg-white p-10 text-center">Loading issue details…</div>;
  }

  if (loadError || !issue) {
    return (
      <div className="rounded-xl bg-white p-10 text-center">
        <p className="text-sm text-slate-600">{loadError || 'This report is not available.'}</p>
        <p className="mt-4"><Link className="text-teal-800" to="/issues">Back to community feed</Link></p>
      </div>
    );
  }

  const canJoin = Boolean(user && profile?.role === 'volunteer' && !joined && joinableStatuses.includes(issue.status));

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Link to="/issues" className="text-sm font-semibold text-teal-800">← Back to community feed</Link>
      <div className="rounded-2xl border bg-white p-6">
        <div className="flex flex-wrap justify-between gap-3">
          <span className="font-mono text-xs text-slate-400">{issue.issue_code}</span>
          <StatusPill status={issue.status} />
        </div>
        <h1 className="mt-3 text-3xl font-bold">{issue.title}</h1>
        <p className="mt-3 leading-7 text-slate-600">{issue.description}</p>
        <div className="mt-4 flex flex-wrap gap-4 text-sm text-slate-500">
          <span><MapPin className="mr-1 inline" size={15} />{[issue.locality, issue.city, issue.district].filter(Boolean).join(', ')}</span>
          <span>{dateLabel(issue.created_at)}</span>
          <span>{issue.category}</span>
        </div>
        {issue.original_photo_url && <img src={issue.original_photo_url} alt="Original problem evidence" className="mt-5 max-h-[440px] w-full rounded-xl object-cover" />}
      </div>

      <section className="rounded-2xl border bg-white p-6">
        <h2 className="text-lg font-bold">Volunteer participation ({volunteers.length || issue.volunteer_count || 0})</h2>
        <p className="mt-1 text-sm text-slate-500">Only registered volunteers can join. Personal contact details are not shown.</p>
        {joined ? <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">You are an active volunteer on this issue.</p> : !user ? (
          <Link to="/login" className="mt-4 inline-flex rounded-xl bg-teal-800 px-4 py-2.5 text-sm font-bold text-white">Log in to join</Link>
        ) : profile?.role !== 'volunteer' ? (
          <p className="mt-4 text-sm text-slate-500">Switch to a volunteer account to join this issue.</p>
        ) : !joinableStatuses.includes(issue.status) ? (
          <p className="mt-4 text-sm text-slate-500">This issue is not currently accepting volunteers.</p>
        ) : (
          <button type="button" onClick={() => void join()} disabled={!canJoin || busyAction !== null} className="mt-4 rounded-xl bg-teal-800 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
            {busyAction === 'join' ? 'Joining…' : 'Join this problem'}
          </button>
        )}
      </section>

      <section className="rounded-2xl border bg-white p-6">
        <h2 className="text-lg font-bold">Completion evidence</h2>
        {evidence.length === 0 ? <p className="mt-2 text-sm text-slate-500">No completion evidence has been submitted yet.</p> : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {evidence.map((item) => (
              <div key={item.id}>
                <img src={item.file_url} alt="Volunteer completion evidence" loading="lazy" className="h-48 w-full rounded-xl object-cover" />
                <p className="mt-1 text-xs text-slate-500">{dateLabel(item.created_at)} · {item.evidence_type}</p>
              </div>
            ))}
          </div>
        )}
        {canReview && issue.status === 'AWAITING_CITIZEN_CONFIRMATION' && (
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" disabled={busyAction !== null} onClick={() => void verify(true)} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Confirm resolution</button>
            <button type="button" disabled={busyAction !== null} onClick={() => void verify(false)} className="rounded-lg bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 disabled:opacity-50">Report incomplete work</button>
          </div>
        )}
      </section>

      <section className="rounded-2xl border bg-white p-6">
        <h2 className="text-lg font-bold">Public comments ({comments.length})</h2>
        {comments.length > 0 && <div className="mt-4 space-y-3">{comments.map((item) => <p key={item.id} className="rounded-lg bg-slate-50 p-3 text-sm leading-6 text-slate-700">{item.body}<small className="mt-1 block text-xs text-slate-400">{dateLabel(item.created_at)}</small></p>)}</div>}
        <form onSubmit={addComment} className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input aria-label="Write a public comment" className="field" value={comment} maxLength={2000} onChange={(event) => setComment(event.target.value)} required placeholder="Write a public comment…" />
          <button disabled={busyAction !== null} className="rounded-xl bg-teal-800 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busyAction === 'comment' ? 'Posting…' : 'Post'}</button>
        </form>
      </section>

      {notice && <p role={noticeIsError ? 'alert' : 'status'} className={`rounded-lg p-3 text-sm ${noticeIsError ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-800'}`}>{notice}</p>}
    </div>
  );
}
