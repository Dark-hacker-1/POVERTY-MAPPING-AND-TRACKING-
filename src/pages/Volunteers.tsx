import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export function Volunteers() {
  const { user, profile } = useAuth();
  const isVolunteer = user && profile?.role === 'volunteer';

  return (
    <div className="rounded-2xl border bg-white p-8">
      <p className="text-xs font-bold uppercase tracking-widest text-teal-700">Community action</p>
      <h1 className="mt-1 text-3xl font-bold">Group volunteers</h1>
      <p className="mt-3 max-w-2xl text-slate-500">Volunteer participation is linked to real issue assignments. Register as a volunteer, then join an open problem to contribute.</p>
      {isVolunteer ? <Link to="/dashboard" className="mt-5 inline-flex rounded-xl bg-teal-800 px-4 py-3 font-semibold text-white">Open my volunteer dashboard</Link> : <Link to="/register?role=volunteer" className="mt-5 inline-flex rounded-xl bg-teal-800 px-4 py-3 font-semibold text-white">Register as a volunteer</Link>}
    </div>
  );
}
