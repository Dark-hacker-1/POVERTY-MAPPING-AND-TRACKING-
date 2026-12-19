
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import type { Role } from '../types';

export function Auth({ mode }: { mode: 'login' | 'register' }) {
  const [params] = useSearchParams();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>(
    params.get('role') === 'volunteer' ? 'volunteer' : 'citizen'
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const navigate = useNavigate();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage('');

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

        if (!data.user) {
          throw new Error('Account creation did not return a user. Please try again.');
        }

        if (!data.session) {
          setMessage(
            'Account created, but Supabase has not provided a login session. Email confirmation may still be enabled. Check your Supabase Email authentication settings.'
          );
          return;
        }

        const { error: profileError } = await supabase
          .from('profiles')
          .upsert({
            id: data.user.id,
            full_name: name.trim(),
            role,
          });

        if (profileError) throw profileError;

        navigate('/dashboard');
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) throw error;

        if (!data.session) {
          throw new Error('Login succeeded but no session was returned. Please try again.');
        }

        navigate('/dashboard');
      }
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Something went wrong. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md rounded-2xl border bg-white p-7 shadow-soft">
      <p className="text-xs font-bold uppercase tracking-widest text-teal-700">
        Community account
      </p>

      <h1 className="mt-2 text-2xl font-bold">
        {mode === 'login' ? 'Welcome back' : 'Join the community'}
      </h1>

      <p className="mt-1 text-sm text-slate-500">
        {mode === 'login'
          ? 'Sign in to manage your reports and volunteer work.'
          : 'Create a citizen or volunteer account.'}
      </p>

      <form onSubmit={submit} className="mt-6 space-y-4">
        {mode === 'register' && (
          <>
            <label className="block text-sm font-semibold">
              Full name
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="field mt-1"
                placeholder="Your name"
              />
            </label>

            <label className="block text-sm font-semibold">
              Account type
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
                className="field mt-1"
              >
                <option value="citizen">Citizen</option>
                <option value="volunteer">Volunteer</option>
              </select>
            </label>
          </>
        )}

        <label className="block text-sm font-semibold">
          Email address
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="field mt-1"
            placeholder="you@example.com"
          />
        </label>

        <label className="block text-sm font-semibold">
          Password
          <input
            type="password"
            minLength={8}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="field mt-1"
            placeholder="At least 8 characters"
          />
        </label>

        {message && (
          <p className="rounded-lg bg-slate-100 p-3 text-sm text-slate-700">
            {message}
          </p>
        )}

        <button
          disabled={busy}
          className="w-full rounded-xl bg-teal-800 px-4 py-3 font-bold text-white disabled:opacity-50"
        >
          {busy
            ? 'Please wait…'
            : mode === 'login'
              ? 'Login'
              : 'Create account'}
        </button>
      </form>

      <div className="mt-5 text-sm text-slate-500">
        {mode === 'login' ? (
          <>
            New here?{' '}
            <Link className="font-semibold text-teal-800" to="/register">
              Create an account
            </Link>

            <button
              onClick={async () => {
                if (!email) {
                  setMessage('Enter your email first.');
                  return;
                }

                const { error } = await supabase.auth.resetPasswordForEmail(
                  email.trim()
                );

                setMessage(
                  error
                    ? error.message
                    : 'Password reset email requested.'
                );
              }}
              className="mt-3 block text-teal-800"
            >
              Forgot password?
            </button>
          </>
        ) : (
          <>
            Already registered?{' '}
            <Link className="font-semibold text-teal-800" to="/login">
              Login
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
