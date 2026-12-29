import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { supabase, supabaseSetupMessage } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { errorMessage } from '../lib/utils';

export function LegalPage({ page }: { page: 'privacy' | 'terms' }) {
  const privacy = page === 'privacy';

  return (
    <article className="mx-auto max-w-3xl rounded-2xl border bg-white p-6 shadow-soft sm:p-8">
      <p className="text-xs font-bold uppercase tracking-widest text-teal-700">Community guidelines</p>
      <h1 className="mt-2 text-3xl font-bold">{privacy ? 'Privacy' : 'Terms of use'}</h1>
      <div className="mt-5 space-y-4 text-sm leading-7 text-slate-600">
        {privacy ? (
          <>
            <p>Only report information that is appropriate to make public. Issue locations and photographs are visible to community members when a report is published.</p>
            <p>Do not include private residential addresses, personal contact details, or sensitive information about other people in reports or comments.</p>
            <p>Account and profile information is used to authenticate contributions and coordinate volunteers. Contact details are not displayed on public issue pages.</p>
          </>
        ) : (
          <>
            <p>Use this platform to report genuine community problems and to coordinate good-faith volunteer assistance.</p>
            <p>Reports, photographs, comments, and completion evidence must be accurate and lawful. Do not harass people, impersonate others, or publish private information.</p>
            <p>A resolution is considered verified only after the reporting citizen confirms the completion evidence.</p>
          </>
        )}
      </div>
      <Link to="/" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-teal-800">
        <ArrowLeft size={16} /> Back to community feed
      </Link>
    </article>
  );
}

export function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="max-w-md rounded-2xl border bg-white p-8 text-center shadow-soft">
        <p className="text-5xl font-extrabold text-teal-800">404</p>
        <h1 className="mt-3 text-2xl font-bold">This page could not be found</h1>
        <p className="mt-2 text-sm text-slate-500">The link may be old, or the address may be incorrect.</p>
        <Link to="/" className="mt-5 inline-flex rounded-xl bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white">Return home</Link>
      </div>
    </main>
  );
}

export function ResetPassword() {
  const { user, loading } = useAuth();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [complete, setComplete] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setMessage('');

    if (!supabase) {
      setMessage(supabaseSetupMessage);
      return;
    }
    if (password.length < 8) {
      setMessage('Use a password with at least 8 characters.');
      return;
    }
    if (password !== confirmation) {
      setMessage('The passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setComplete(true);
      setPassword('');
      setConfirmation('');
    } catch (error) {
      setMessage(errorMessage(error, 'Unable to update your password.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-md rounded-2xl border bg-white p-7 shadow-soft">
        <p className="text-xs font-bold uppercase tracking-widest text-teal-700">Account recovery</p>
        <h1 className="mt-2 text-2xl font-bold">Choose a new password</h1>
        {loading ? (
          <p className="mt-5 text-sm text-slate-500">Checking your recovery link…</p>
        ) : complete ? (
          <div className="mt-5 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">
            <CheckCircle2 className="mb-2" size={22} />
            Your password has been updated. You can now log in with it.
            <Link to="/login" className="mt-3 block font-semibold underline">Go to login</Link>
          </div>
        ) : !user ? (
          <div className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
            <p>Open this page from the password-reset email link so we can verify your recovery session.</p>
            <Link to="/login" className="mt-3 block font-semibold underline">Back to login</Link>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <label className="field-label">New password
              <input type="password" required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} className="field" autoComplete="new-password" />
            </label>
            <label className="field-label">Confirm new password
              <input type="password" required minLength={8} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="field" autoComplete="new-password" />
            </label>
            {message && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{message}</p>}
            <button disabled={busy} className="w-full rounded-xl bg-teal-800 px-4 py-3 font-bold text-white disabled:opacity-50">
              {busy ? 'Updating…' : 'Update password'}
            </button>
          </form>
        )}
        {!loading && !complete && user && <Link to="/dashboard" className="mt-5 block text-sm font-semibold text-teal-800">Back to dashboard</Link>}
      </div>
    </main>
  );
}
