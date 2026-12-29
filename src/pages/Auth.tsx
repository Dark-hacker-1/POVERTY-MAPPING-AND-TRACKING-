import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { supabase, supabaseSetupMessage } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import type { Role } from '../types';
import { errorMessage } from '../lib/utils';

export function Auth({ mode = 'login' }: { mode?: 'login' | 'register' }) {
  const [params] = useSearchParams();
  const requestedRole = params.get('role');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>(requestedRole === 'volunteer' ? 'volunteer' : 'citizen');
  const [busy, setBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [messageIsError, setMessageIsError] = useState(false);
  const navigate = useNavigate();
  const { authError } = useAuth();

  useEffect(() => {
    setRole(requestedRole === 'volunteer' ? 'volunteer' : 'citizen');
    setMessage('');
    setMessageIsError(false);
  }, [mode, requestedRole]);

  function showMessage(text: string, isError = true) {
    setMessage(text);
    setMessageIsError(isError);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!supabase) {
      showMessage(supabaseSetupMessage);
      return;
    }
    if (mode === 'register' && !name.trim()) {
      showMessage('Enter your full name.');
      return;
    }
    if (password.length < 8) {
      showMessage('Your password must contain at least 8 characters.');
      return;
    }

    setBusy(true);
    showMessage('');

    try {
      if (mode === 'register') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: name.trim(),
              role,
            },
          },
        });

        if (error) throw error;
        if (!data.user) throw new Error('Account creation did not return a user. Please try again.');

        if (!data.session) {
          showMessage(
            'Account created. If email confirmation is enabled, check your inbox and confirm your email before logging in.',
            false,
          );
          return;
        }

        // The handle_new_user database trigger creates the profile and role.
        navigate('/dashboard');
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) throw error;
        if (!data.session) throw new Error('Login succeeded but no session was returned. Please try again.');
        navigate('/dashboard');
      }
    } catch (error) {
      showMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword() {
    if (!supabase) {
      showMessage(supabaseSetupMessage);
      return;
    }
    if (!email.trim()) {
      showMessage('Enter your email first.');
      return;
    }

    setResetBusy(true);
    showMessage('');
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      showMessage('Password reset email requested. Check your inbox for the next step.', false);
    } catch (error) {
      showMessage(errorMessage(error, 'Unable to request a password reset.'));
    } finally {
      setResetBusy(false);
    }
  }

  const displayedMessage = message || authError;
  const displayedMessageIsError = message ? messageIsError : Boolean(authError);

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-md rounded-2xl border bg-white p-7 shadow-soft">
        <Link to="/" className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-teal-800">
          <ArrowLeft size={16} /> Back to community feed
        </Link>
        <p className="text-xs font-bold uppercase tracking-widest text-teal-700">Community account</p>
        <h1 className="mt-2 text-2xl font-bold">{mode === 'login' ? 'Welcome back' : 'Join the community'}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {mode === 'login' ? 'Sign in to manage your reports and volunteer work.' : 'Create a citizen or volunteer account.'}
        </p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          {mode === 'register' && (
            <>
              <label className="field-label">Full name
                <input required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} className="field" placeholder="Your name" autoComplete="name" />
              </label>
              <label className="field-label">Account type
                <select value={role} onChange={(event) => setRole(event.target.value as Role)} className="field">
                  <option value="citizen">Citizen</option>
                  <option value="volunteer">Volunteer</option>
                </select>
              </label>
            </>
          )}

          <label className="field-label">Email address
            <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="field" placeholder="you@example.com" autoComplete="email" />
          </label>
          <label className="field-label">Password
            <input type="password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} className="field" placeholder="At least 8 characters" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
          </label>

          {displayedMessage && (
            <p role={displayedMessageIsError ? 'alert' : 'status'} className={`rounded-lg p-3 text-sm ${displayedMessageIsError ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-800'}`}>
              {displayedMessage}
            </p>
          )}

          <button disabled={busy} className="w-full rounded-xl bg-teal-800 px-4 py-3 font-bold text-white disabled:opacity-50">
            {busy ? 'Please wait…' : mode === 'login' ? 'Login' : 'Create account'}
          </button>
        </form>

        <div className="mt-5 text-sm text-slate-500">
          {mode === 'login' ? (
            <>
              New here? <Link className="font-semibold text-teal-800" to="/register">Create an account</Link>
              <button type="button" disabled={resetBusy} onClick={() => void resetPassword()} className="mt-3 block text-teal-800 disabled:opacity-50">
                {resetBusy ? 'Requesting reset…' : 'Forgot password?'}
              </button>
            </>
          ) : (
            <>Already registered? <Link className="font-semibold text-teal-800" to="/login">Login</Link></>
          )}
        </div>
      </div>
    </main>
  );
}
