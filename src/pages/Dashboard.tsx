import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Award, BadgeCheck, Coins, Lock, Trophy } from 'lucide-react';
import { supabase, supabaseSetupMessage } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useRealtime } from '../contexts/RealtimeContext';
import { useIssues } from '../hooks/useIssues';
import { IssueCard } from '../components/IssueCard';
import { dateLabel, errorMessage } from '../lib/utils';
import type { Issue, IssueStatus, VolunteerBadge, VolunteerCreditTransaction, VolunteerTask } from '../types';

const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
const extensions: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const maxFileSize = 8 * 1024 * 1024;
const evidenceStatuses: IssueStatus[] = ['CLAIMED', 'IN_PROGRESS', 'DISPUTED', 'REOPENED'];

const badgeDefinitions = [
  { code: 'FIRST_FIX', title: 'First Fix', description: 'Complete 1 citizen-approved task', Icon: BadgeCheck },
  { code: 'HELPING_HAND', title: 'Helping Hand', description: 'Complete 5 citizen-approved tasks', Icon: Award },
  { code: 'COMMUNITY_CHAMPION', title: 'Community Champion', description: 'Complete 10 citizen-approved tasks', Icon: Trophy },
] as const;

function newFileId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function getTaskIssue(task: VolunteerTask) {
  return Array.isArray(task.issues) ? task.issues[0] || null : task.issues || null;
}

function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const earthRadius = 6371;
  const toRadians = (value: number) => (value * Math.PI) / 180;
  const deltaLat = toRadians(lat2 - lat1);
  const deltaLng = toRadians(lng2 - lng1);
  const a = Math.sin(deltaLat / 2) ** 2 + Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(deltaLng / 2) ** 2;
  return earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function Dashboard() {
  const { user, profile, loading: authLoading, authError, refreshProfile } = useAuth();
  const { revision: realtimeRevision, status: realtimeStatus } = useRealtime();
  const { issues, loading: issuesLoading, error: issuesError, refresh: refreshIssues } = useIssues();
  const [mine, setMine] = useState<Issue[]>([]);
  const [tasks, setTasks] = useState<VolunteerTask[]>([]);
  const [personalLoading, setPersonalLoading] = useState(true);
  const [personalError, setPersonalError] = useState('');
  const [personalReloadKey, setPersonalReloadKey] = useState(0);
  const [badges, setBadges] = useState<VolunteerBadge[]>([]);
  const [creditTransactions, setCreditTransactions] = useState<VolunteerCreditTransaction[]>([]);
  const [rewardsLoading, setRewardsLoading] = useState(false);
  const [rewardsError, setRewardsError] = useState('');
  const [rewardsReloadKey, setRewardsReloadKey] = useState(0);
  const [radius, setRadius] = useState(5);
  const [preferredLat, setPreferredLat] = useState('');
  const [preferredLng, setPreferredLng] = useState('');
  const [savingLocation, setSavingLocation] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
  const [locationMessageIsError, setLocationMessageIsError] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [task, setTask] = useState<VolunteerTask | null>(null);
  const [message, setMessage] = useState('');
  const [messageIsError, setMessageIsError] = useState(true);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setRadius(profile?.preferred_radius_km ?? 5);
    setPreferredLat(profile?.preferred_lat == null ? '' : String(profile.preferred_lat));
    setPreferredLng(profile?.preferred_lng == null ? '' : String(profile.preferred_lng));
  }, [profile]);

  useEffect(() => {
    let cancelled = false;

    if (!supabase || !user) {
      setMine([]);
      setTasks([]);
      setPersonalLoading(false);
      setPersonalError('');
      return () => { cancelled = true; };
    }

    setPersonalLoading(true);
    setPersonalError('');

    async function loadPersonalData() {
      try {
        const [reportsResult, tasksResult] = await Promise.all([
          supabase!.from('issues').select('*').eq('reporter_id', user!.id).order('created_at', { ascending: false }),
          supabase!
            .from('issue_volunteers')
            .select('*, issues(*)')
            .eq('volunteer_id', user!.id)
            .is('left_at', null)
            .order('joined_at', { ascending: false }),
        ]);
        if (cancelled) return;

        setMine((reportsResult.data || []) as Issue[]);
        setTasks((tasksResult.data || []) as unknown as VolunteerTask[]);
        if (reportsResult.error || tasksResult.error) {
          setPersonalError(reportsResult.error?.message || tasksResult.error?.message || 'Unable to load your personal data.');
        }
      } catch (error) {
        if (!cancelled) setPersonalError(errorMessage(error, 'Unable to load your personal data.'));
      } finally {
        if (!cancelled) setPersonalLoading(false);
      }
    }

    void loadPersonalData();
    return () => { cancelled = true; };
  }, [user?.id, personalReloadKey, realtimeRevision, realtimeStatus]);

  useEffect(() => {
    let cancelled = false;

    if (!supabase || !user || profile?.role !== 'volunteer') {
      setBadges([]);
      setCreditTransactions([]);
      setRewardsLoading(false);
      setRewardsError('');
      return () => { cancelled = true; };
    }

    const client = supabase;
    const volunteerId = user.id;
    setRewardsLoading(true);
    setRewardsError('');

    async function loadRewards() {
      try {
        const [badgeResult, transactionResult] = await Promise.all([
          client.from('volunteer_badges').select('*').eq('volunteer_id', volunteerId).order('awarded_at', { ascending: false }),
          client.from('volunteer_credit_transactions').select('*').eq('volunteer_id', volunteerId).order('created_at', { ascending: false }),
        ]);
        if (cancelled) return;
        if (badgeResult.error) throw badgeResult.error;
        if (transactionResult.error) throw transactionResult.error;
        setBadges((badgeResult.data || []) as VolunteerBadge[]);
        setCreditTransactions((transactionResult.data || []) as VolunteerCreditTransaction[]);
      } catch (error) {
        if (!cancelled) setRewardsError(errorMessage(error, 'Unable to load volunteer rewards.'));
      } finally {
        if (!cancelled) setRewardsLoading(false);
      }
    }

    void loadRewards();
    return () => { cancelled = true; };
  }, [user?.id, profile?.role, issues, rewardsReloadKey, realtimeRevision, realtimeStatus]);

  const openIssues = issues.filter((issue) => issue.status === 'OPEN' || issue.status === 'REOPENED');
  const savedLatitude = profile?.preferred_lat;
  const savedLongitude = profile?.preferred_lng;
  const hasSavedLocation = typeof savedLatitude === 'number' && Number.isFinite(savedLatitude) && typeof savedLongitude === 'number' && Number.isFinite(savedLongitude);
  const nearbyIssues = hasSavedLocation
    ? openIssues
        .map((issue) => ({ issue, distance: distanceKm(savedLatitude, savedLongitude, Number(issue.latitude), Number(issue.longitude)) }))
        .filter(({ distance }) => distance <= radius)
        .sort((a, b) => a.distance - b.distance)
        .map(({ issue }) => issue)
    : openIssues;

  const creditBalance = creditTransactions.reduce((total, transaction) => total + transaction.credits, 0);
  const completedTaskCount = new Set(creditTransactions.map((transaction) => transaction.issue_id)).size;

  function refreshPersonal() {
    setPersonalReloadKey((value) => value + 1);
  }

  function refreshRewards() {
    setRewardsReloadKey((value) => value + 1);
  }

  function showLocationMessage(text: string, isError = true) {
    setLocationMessage(text);
    setLocationMessageIsError(isError);
  }

  function showMessage(text: string, isError = true) {
    setMessage(text);
    setMessageIsError(isError);
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      showLocationMessage('Geolocation is not available in this browser. Enter coordinates manually.');
      return;
    }
    setLocating(true);
    showLocationMessage('');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setPreferredLat(String(position.coords.latitude));
        setPreferredLng(String(position.coords.longitude));
        setLocating(false);
        showLocationMessage('Location filled in. Save your discovery settings to apply it.', false);
      },
      () => {
        setLocating(false);
        showLocationMessage('Location permission was not granted. Enter coordinates manually.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  async function saveLocation() {
    if (!supabase || !user) return;
    const hasLat = preferredLat.trim() !== '';
    const hasLng = preferredLng.trim() !== '';
    const latitude = hasLat ? Number(preferredLat) : null;
    const longitude = hasLng ? Number(preferredLng) : null;

    if (hasLat !== hasLng) {
      showLocationMessage('Enter both latitude and longitude, or leave both blank.');
      return;
    }
    if (latitude !== null && longitude !== null && (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180)) {
      showLocationMessage('Enter valid latitude and longitude values.');
      return;
    }

    setSavingLocation(true);
    showLocationMessage('');
    try {
      const { error } = await supabase.from('profiles').update({
        preferred_radius_km: radius,
        preferred_lat: latitude,
        preferred_lng: longitude,
      }).eq('id', user.id);
      if (error) throw error;
      await refreshProfile();
      showLocationMessage('Discovery settings saved.', false);
    } catch (error) {
      showLocationMessage(errorMessage(error, 'Unable to save discovery settings.'));
    } finally {
      setSavingLocation(false);
    }
  }

  function chooseTask(nextTask: VolunteerTask) {
    setTask(nextTask);
    setFile(null);
    showMessage('');
    if (fileInput.current) fileInput.current.value = '';
  }

  async function uploadEvidence(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !user || !task) return;
    if (!file) {
      showMessage('Choose a completion photograph first.');
      return;
    }
    if (!allowedTypes.includes(file.type) || file.size > maxFileSize) {
      showMessage('Choose a JPEG, PNG, or WebP photograph no larger than 8 MB.');
      return;
    }

    const issue = getTaskIssue(task);
    if (!issue || !evidenceStatuses.includes(issue.status)) {
      showMessage('This issue is not currently accepting completion evidence.');
      return;
    }

    setUploading(true);
    showMessage('');
    const path = `${user.id}/${newFileId()}.${extensions[file.type] || 'jpg'}`;
    let uploaded = false;

    try {
      const { error: uploadError } = await supabase.storage.from('resolution-evidence').upload(path, file, {
        upsert: false,
        contentType: file.type,
      });
      if (uploadError) throw uploadError;
      uploaded = true;
      const publicUrl = supabase.storage.from('resolution-evidence').getPublicUrl(path).data.publicUrl;
      const { error: rpcError } = await supabase.rpc('submit_resolution_evidence', {
        p_issue_id: task.issue_id,
        p_file_path: path,
        p_file_url: publicUrl,
      });
      if (rpcError) throw rpcError;

      showMessage('Evidence submitted for citizen review.', false);
      setTask(null);
      setFile(null);
      if (fileInput.current) fileInput.current.value = '';
      refreshPersonal();
      void refreshIssues();
    } catch (error) {
      showMessage(errorMessage(error, 'Unable to submit completion evidence.'));
      if (uploaded) {
        try {
          await supabase.storage.from('resolution-evidence').remove([path]);
        } catch {
          // Keep the original upload/RPC error if cleanup is unavailable too.
        }
      }
    } finally {
      setUploading(false);
    }
  }

  if (authLoading) return <div className="rounded-xl bg-white p-8">Loading your dashboard…</div>;
  if (!supabase) return <div className="rounded-xl border bg-white p-8"><h1 className="text-2xl font-bold">Backend not configured</h1><p className="mt-3 text-sm text-slate-600">{supabaseSetupMessage}</p></div>;
  if (!user) return <div className="rounded-xl bg-white p-8">Please <Link className="text-teal-800" to="/login">log in</Link> to view your dashboard.</div>;
  if (!profile) return <div className="rounded-xl border bg-white p-8"><h1 className="text-2xl font-bold">Profile unavailable</h1><p className="mt-2 text-sm text-slate-500">{authError || 'We could not load your profile. Please try again.'}</p><button type="button" onClick={() => void refreshProfile()} className="mt-4 rounded-xl bg-teal-800 px-4 py-2 text-white">Try again</button></div>;

  const stats: ReadonlyArray<readonly [string, string | number]> = profile.role === 'volunteer'
    ? [
        ['Credit balance', creditBalance],
        ['Completed tasks', completedTaskCount],
        ['Active volunteer tasks', tasks.length],
        ['Open issues', openIssues.length],
      ]
    : [
        ['My reports', mine.length],
        ['Volunteer tasks', tasks.length],
        ['Open issues', openIssues.length],
        ['Volunteer radius', `${radius} km`],
      ];

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-teal-700">Personal workspace</p>
        <h1 className="mt-1 text-3xl font-bold">Welcome, {profile.full_name || 'community member'}</h1>
        <p className="text-sm text-slate-500">Your reports, assignments and contribution history.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map(([label, value]) => <div key={label} className="rounded-xl border bg-white p-5"><b className="text-2xl text-teal-800">{value}</b><p className="text-sm text-slate-500">{label}</p></div>)}
      </div>

      {personalError && <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{personalError}<button type="button" onClick={refreshPersonal} className="ml-3 font-semibold underline">Retry</button></div>}

      {profile.role === 'volunteer' ? (
        <>
          <section className="rounded-2xl border bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-teal-700">Volunteer rewards</p>
                <h2 className="mt-1 text-xl font-bold">Your badges & credits</h2>
                <p className="mt-1 text-sm text-slate-500">Earn 10 credits for each task approved by the reporting citizen.</p>
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-teal-50 px-4 py-3 text-teal-900">
                <Coins size={20} />
                <b className="text-xl">{creditBalance}</b>
                <span className="text-sm">credits</span>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button type="button" onClick={refreshRewards} className="text-sm font-semibold text-teal-800 underline">Refresh rewards</button>
              <span className="text-xs text-slate-500">{completedTaskCount} approved {completedTaskCount === 1 ? 'task' : 'tasks'}</span>
            </div>
            {rewardsError ? (
              <div className="mt-4 rounded-lg bg-rose-50 p-4 text-sm text-rose-700">
                {rewardsError}
                <button type="button" onClick={refreshRewards} className="ml-3 font-semibold underline">Retry</button>
              </div>
            ) : rewardsLoading ? (
              <p className="mt-4 text-sm text-slate-500">Loading badges and credits…</p>
            ) : (
              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                {badgeDefinitions.map(({ code, title, description, Icon }) => {
                  const awardedBadge = badges.find((badge) => badge.badge_code === code);
                  return (
                    <div key={code} className={`rounded-xl border p-4 ${awardedBadge ? 'border-teal-200 bg-teal-50' : 'bg-slate-50'}`}>
                      <div className="flex items-center justify-between">
                        <span className={awardedBadge ? 'text-teal-700' : 'text-slate-400'}>{awardedBadge ? <Icon size={22} /> : <Lock size={20} />}</span>
                        <span className={`text-xs font-bold uppercase ${awardedBadge ? 'text-teal-700' : 'text-slate-400'}`}>{awardedBadge ? 'Earned' : 'Locked'}</span>
                      </div>
                      <h3 className="mt-3 font-bold">{title}</h3>
                      <p className="mt-1 text-xs leading-5 text-slate-500">{description}</p>
                      {awardedBadge && <p className="mt-2 text-xs font-semibold text-teal-700">Earned {dateLabel(awardedBadge.awarded_at)}</p>}
                    </div>
                  );
                })}
              </div>
            )}
            {creditTransactions.length > 0 && (
              <div className="mt-5 border-t pt-4">
                <h3 className="text-sm font-bold">Recent credit activity</h3>
                <div className="mt-2 space-y-2">
                  {creditTransactions.slice(0, 5).map((transaction) => (
                    <div key={transaction.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span>{transaction.reason}<small className="ml-2 text-xs text-slate-400">{dateLabel(transaction.created_at)}</small></span>
                      <b className="text-emerald-700">+{transaction.credits} credits</b>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="rounded-2xl border bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h2 className="text-xl font-bold">Nearby problems</h2><p className="text-sm text-slate-500">Set a preferred location and discovery radius.</p></div>
              <select aria-label="Volunteer discovery radius" className="field max-w-36" value={radius} onChange={(event) => setRadius(Number(event.target.value))}>{[1, 3, 5, 10, 20].map((value) => <option key={value} value={value}>{value} km</option>)}</select>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="field-label">Preferred latitude<input type="number" step="any" min={-90} max={90} className="field" value={preferredLat} onChange={(event) => setPreferredLat(event.target.value)} placeholder="e.g. 11.0168" /></label>
              <label className="field-label">Preferred longitude<input type="number" step="any" min={-180} max={180} className="field" value={preferredLng} onChange={(event) => setPreferredLng(event.target.value)} placeholder="e.g. 76.9558" /></label>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => void saveLocation()} disabled={savingLocation || locating} className="rounded-lg bg-teal-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{savingLocation ? 'Saving…' : 'Save discovery settings'}</button>
              <button type="button" onClick={useMyLocation} disabled={locating || savingLocation} className="rounded-lg border px-3 py-2 text-sm font-semibold text-teal-800 disabled:opacity-50">{locating ? 'Finding location…' : 'Use my location'}</button>
            </div>
            {!hasSavedLocation && <p className="mt-3 text-xs text-slate-500">No saved location yet, so all open issues are shown. Save a location to filter by distance.</p>}
            {locationMessage && <p role={locationMessageIsError ? 'alert' : 'status'} className={`mt-3 rounded-lg p-3 text-sm ${locationMessageIsError ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-800'}`}>{locationMessage}</p>}
            <div className="mt-4">
              {issuesError ? <div className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">{issuesError}<button type="button" onClick={() => void refreshIssues()} className="ml-3 font-semibold underline">Retry</button></div> : issuesLoading ? <p className="text-sm text-slate-500">Loading nearby issues…</p> : nearbyIssues.length ? <div className="grid gap-3 md:grid-cols-2">{nearbyIssues.slice(0, 8).map((issue) => <IssueCard key={issue.id} issue={issue} />)}</div> : <p className="rounded-xl border border-dashed p-6 text-center text-sm text-slate-500">No open issues match your saved location and radius.</p>}
            </div>
          </section>

          <section className="rounded-2xl border bg-white p-6">
            <h2 className="text-xl font-bold">My volunteer tasks</h2>
            {personalLoading ? (
              <p className="mt-2 text-sm text-slate-500">Loading tasks…</p>
            ) : tasks.length ? (
              tasks.map((item) => {
                const issue = getTaskIssue(item);
                const acceptsEvidence = issue ? evidenceStatuses.includes(issue.status) : false;
                return (
                  <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 border-b py-3 last:border-0">
                    <div>
                      <b>{issue?.title || 'Issue unavailable'}</b>
                      <p className="text-xs text-slate-500">{issue ? `${issue.locality}, ${issue.city}` : 'The related issue could not be loaded'}</p>
                      {issue && <p className="mt-1 text-xs text-slate-400">{issue.status.replaceAll('_', ' ')}</p>}
                    </div>
                    <button type="button" disabled={!acceptsEvidence} onClick={() => chooseTask(item)} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-50">Upload completion evidence</button>
                  </div>
                );
              })
            ) : <p className="mt-2 text-sm text-slate-500">You have not joined an issue yet.</p>}
            {task && (
              <form className="mt-4 space-y-3 border-t pt-4" onSubmit={uploadEvidence}>
                <p className="text-sm font-semibold">Upload genuine completion photograph for {getTaskIssue(task)?.title || 'this issue'}</p>
                <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" required onChange={(event) => setFile(event.target.files?.[0] || null)} />
                <small className="block text-xs text-slate-500">JPEG, PNG, or WebP. Maximum 8 MB.</small>
                <button disabled={uploading} className="rounded-lg bg-teal-800 px-4 py-2 text-sm text-white disabled:opacity-50">{uploading ? 'Submitting…' : 'Submit evidence'}</button>
              </form>
            )}
            {message && <p role={messageIsError ? 'alert' : 'status'} className={`mt-3 rounded-lg p-3 text-sm ${messageIsError ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-800'}`}>{message}</p>}
          </section>
        </>
      ) : (
        <section>
          <h2 className="mb-3 text-xl font-bold">My submitted reports</h2>
          {personalLoading ? <p className="text-sm text-slate-500">Loading your reports…</p> : mine.length ? <div className="grid gap-3 md:grid-cols-2">{mine.map((issue) => <IssueCard key={issue.id} issue={{ ...issue, volunteer_count: issues.find((publicIssue) => publicIssue.id === issue.id)?.volunteer_count ?? issue.volunteer_count }} />)}</div> : <div className="rounded-xl border border-dashed bg-white p-8 text-center text-sm text-slate-500">You have not submitted a report yet. <Link className="font-semibold text-teal-800" to="/report">Report an issue</Link>.</div>}
        </section>
      )}
    </div>
  );
}
