import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  BadgeCheck,
  Home,
  LogIn,
  LogOut,
  Map,
  Menu,
  Plus,
  Users,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { RealtimeStatus } from './RealtimeStatus';

const links = [
  ['/', 'Home', Home],
  ['/issues', 'Explore Issues', Users],
  ['/map', 'India Map', Map],
  ['/volunteers', 'Group Volunteers', Users],
  ['/dashboard', 'My Dashboard', BarChart3],
  ['/verified', 'Verified Fixes', BadgeCheck],
] as const;

export function Layout() {
  const { user, profile } = useAuth();
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);

  async function signOut() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (!error) setOpen(false);
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">
        Skip to content
      </a>
      {open && (
        <button
          type="button"
          aria-label="Close navigation menu"
          className="fixed inset-0 z-30 bg-slate-950/30 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform ${
          open ? 'visible translate-x-0' : 'invisible -translate-x-full'
        } lg:visible lg:translate-x-0`}
      >
        <Link to="/" className="flex h-20 items-center gap-3 border-b px-6">
          <span className="rounded-xl bg-teal-700 p-2 text-white">
            <Activity size={25} />
          </span>
          <span>
            <b className="block text-lg text-teal-900">CarePulse 360</b>
            <small className="text-slate-500">Poverty Mapping & Tracking</small>
          </span>
        </Link>
        <nav className="flex-1 space-y-1 overflow-y-auto p-4" aria-label="Main navigation">
          {links.map(([to, label, Icon]) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium ${
                  isActive ? 'bg-teal-50 text-teal-800' : 'text-slate-600 hover:bg-slate-50'
                }`
              }
            >
              <Icon size={19} />
              {label}
            </NavLink>
          ))}
          <Link
            to="/report"
            className="mt-5 flex items-center justify-center gap-2 rounded-xl bg-teal-800 px-4 py-3 font-semibold text-white hover:bg-teal-900"
          >
            <Plus size={18} /> Report a Problem
          </Link>
        </nav>
        <div className="m-4 rounded-xl border bg-slate-50 p-4 text-xs text-slate-500">
          <b className="text-slate-700">Community powered.</b>
          <p className="mt-1">Real reports. Real volunteers. Verified outcomes.</p>
        </div>
        <div className="border-t p-4">
          {user ? (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <b className="block truncate text-sm">{profile?.full_name || user.email || 'Community member'}</b>
                <small className="capitalize text-slate-500">{profile?.role || 'Member'}</small>
              </div>
              <button type="button" title="Log out" aria-label="Log out" onClick={() => void signOut()} className="rounded-lg p-2 hover:bg-slate-100">
                <LogOut size={18} />
              </button>
            </div>
          ) : (
            <Link to="/login" className="flex items-center gap-2 text-sm font-semibold text-teal-800">
              <LogIn size={18} /> Login / Register
            </Link>
          )}
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b bg-white/95 px-4 backdrop-blur sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label={open ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={open}
              className="rounded-lg p-2 hover:bg-slate-100 lg:hidden"
              onClick={() => setOpen((value) => !value)}
            >
              {open ? <X /> : <Menu />}
            </button>
            <div className="truncate text-sm text-slate-500">
              Community issue tracking <span className="mx-2">/</span>
              <b className="text-slate-800">Tamil Nadu • India-wide</b>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <div className="hidden sm:block"><RealtimeStatus /></div>
            {user ? (
              <Link to="/dashboard" className="text-sm font-semibold text-teal-800">My account</Link>
            ) : (
              <>
                <Link to="/login" className="text-sm font-semibold">Login</Link>
                <Link to="/register" className="rounded-lg bg-teal-800 px-3 py-2 text-sm font-semibold text-white">Join community</Link>
              </>
            )}
          </div>
        </header>
        <main id="main-content" className="mx-auto max-w-[1500px] p-4 sm:p-7">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
