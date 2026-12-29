import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase, supabaseSetupMessage } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { errorMessage } from '../lib/utils';
import type { Urgency } from '../types';

interface ReportForm {
  title: string;
  category: string;
  description: string;
  state: string;
  district: string;
  city: string;
  locality: string;
  address: string;
  latitude: string;
  longitude: string;
  urgency: Urgency;
}

const emptyForm: ReportForm = {
  title: '',
  category: 'Roads',
  description: '',
  state: 'Tamil Nadu',
  district: 'Coimbatore',
  city: 'Coimbatore',
  locality: '',
  address: '',
  latitude: '',
  longitude: '',
  urgency: 'MEDIUM',
};

const categories = ['Roads', 'Drainage', 'Garbage', 'Water supply', 'Streetlights', 'Sanitation', 'Public facilities', 'Public safety', 'Other'];
const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
const extensions: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const maxFileSize = 8 * 1024 * 1024;

const locationFields = [
  { key: 'state', label: 'State' },
  { key: 'district', label: 'District' },
  { key: 'city', label: 'City' },
  { key: 'locality', label: 'Locality' },
  { key: 'address', label: 'Address (optional)' },
  { key: 'latitude', label: 'GPS latitude' },
  { key: 'longitude', label: 'GPS longitude' },
] as const;

function newFileId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function Report() {
  const { user, profile, loading, authError, refreshProfile } = useAuth();
  const [form, setForm] = useState<ReportForm>({ ...emptyForm });
  const [file, setFile] = useState<File | null>(null);
  const [publicConsent, setPublicConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState('');
  const [messageIsError, setMessageIsError] = useState(true);
  const fileInput = useRef<HTMLInputElement>(null);

  function showMessage(text: string, isError = true) {
    setMessage(text);
    setMessageIsError(isError);
  }

  function update(key: keyof ReportForm, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function locate() {
    if (!navigator.geolocation) {
      showMessage('Geolocation is not available in this browser. Enter the coordinates manually.');
      return;
    }

    setLocating(true);
    showMessage('');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setForm((current) => ({
          ...current,
          latitude: String(position.coords.latitude),
          longitude: String(position.coords.longitude),
        }));
        setLocating(false);
        showMessage('Current location added. Review it before submitting.', false);
      },
      () => {
        setLocating(false);
        showMessage('Location permission was not granted. Enter coordinates manually.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  function validateFile(selected: File) {
    if (!allowedTypes.includes(selected.type)) throw new Error('Choose a JPEG, PNG, or WebP photograph.');
    if (selected.size > maxFileSize) throw new Error('The photograph must be 8 MB or smaller.');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) {
      showMessage(supabaseSetupMessage);
      return;
    }
    if (!user) {
      showMessage('Please log in before submitting a report.');
      return;
    }
    if (profile?.role !== 'citizen') {
      showMessage('Only citizen accounts can create reports.');
      return;
    }
    if (!file) {
      showMessage('Please attach an actual problem photograph.');
      return;
    }

    try {
      validateFile(file);
      if (form.title.trim().length < 5 || form.title.trim().length > 140) throw new Error('The title must contain between 5 and 140 characters.');
      if (form.description.trim().length < 15 || form.description.trim().length > 5000) throw new Error('The description must contain between 15 and 5000 characters.');
      if (!publicConsent) throw new Error('Confirm that this photograph may be shown publicly.');

      const latitude = Number(form.latitude);
      const longitude = Number(form.longitude);
      if (!form.latitude.trim() || !form.longitude.trim() || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        throw new Error('Enter valid location coordinates.');
      }
      if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
        throw new Error('Latitude must be between -90 and 90, and longitude between -180 and 180.');
      }
      for (const key of ['state', 'district', 'city', 'locality'] as const) {
        if (!form[key].trim()) throw new Error(`Enter the problem ${key}.`);
      }
    } catch (error) {
      showMessage(errorMessage(error));
      return;
    }

    setBusy(true);
    showMessage('');
    let uploadedPath = '';
    let uploaded = false;

    try {
      const extension = extensions[file.type] || 'jpg';
      uploadedPath = `${user.id}/${newFileId()}.${extension}`;
      const { error: uploadError } = await supabase.storage.from('problem-evidence').upload(uploadedPath, file, {
        upsert: false,
        contentType: file.type,
      });
      if (uploadError) throw uploadError;
      uploaded = true;

      const { data: { publicUrl } } = supabase.storage.from('problem-evidence').getPublicUrl(uploadedPath);
      const { error: insertError } = await supabase.from('issues').insert({
        ...form,
        title: form.title.trim(),
        description: form.description.trim(),
        locality: form.locality.trim(),
        address: form.address.trim() || null,
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        reporter_id: user.id,
        original_photo_path: uploadedPath,
        original_photo_url: publicUrl,
        public_consent: true,
      });
      if (insertError) throw insertError;

      showMessage('Your report has been submitted and is now available in the public feed.', false);
      setForm({ ...emptyForm });
      setFile(null);
      setPublicConsent(false);
      if (fileInput.current) fileInput.current.value = '';
    } catch (error) {
      showMessage(errorMessage(error, 'Unable to submit your report.'));
      if (uploaded && uploadedPath) {
        // Do not leave a public orphaned photograph when the database insert fails.
        try {
          await supabase.storage.from('problem-evidence').remove([uploadedPath]);
        } catch {
          // Preserve the original submission error if cleanup is also unavailable.
        }
      }
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="rounded-xl bg-white p-8">Loading your account…</div>;
  if (!supabase) return <div className="mx-auto max-w-xl rounded-2xl border bg-white p-8"><h1 className="text-2xl font-bold">Backend not configured</h1><p className="mt-3 text-sm text-slate-600">{supabaseSetupMessage}</p></div>;
  if (!user) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border bg-white p-8 text-center">
        <h1 className="text-2xl font-bold">Login required</h1>
        <p className="mt-2 text-slate-500">Sign in as a citizen to report a community problem.</p>
        <Link to="/login" className="mt-4 inline-block rounded-xl bg-teal-800 px-4 py-2 text-white">Login</Link>
      </div>
    );
  }
  if (!profile) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border bg-white p-8 text-center">
        <h1 className="text-2xl font-bold">Profile unavailable</h1>
        <p className="mt-2 text-sm text-slate-500">{authError || 'We could not load your citizen profile. Please try again.'}</p>
        <button type="button" onClick={() => void refreshProfile()} className="mt-4 rounded-xl bg-teal-800 px-4 py-2 text-white">Try again</button>
      </div>
    );
  }
  if (profile.role !== 'citizen') {
    return <div className="rounded-xl border bg-white p-8">Only citizen accounts can create reports.</div>;
  }

  return (
    <div className="mx-auto max-w-3xl rounded-2xl border bg-white p-6 shadow-soft sm:p-8">
      <p className="text-xs font-bold uppercase tracking-widest text-teal-700">Citizen report</p>
      <h1 className="mt-1 text-3xl font-bold">Report a community problem</h1>
      <p className="mt-2 text-sm text-slate-500">Share accurate details and a real photograph so volunteers can understand the issue.</p>
      <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className="field-label sm:col-span-2">Problem title
          <input required minLength={5} maxLength={140} className="field" value={form.title} onChange={(event) => update('title', event.target.value)} placeholder="e.g. Damaged footpath near bus stop" />
        </label>
        <label className="field-label">Category
          <select className="field" value={form.category} onChange={(event) => update('category', event.target.value)}>{categories.map((value) => <option key={value}>{value}</option>)}</select>
        </label>
        <label className="field-label">Urgency
          <select className="field" value={form.urgency} onChange={(event) => update('urgency', event.target.value as Urgency)}>{['LOW', 'MEDIUM', 'HIGH', 'URGENT'].map((value) => <option key={value}>{value}</option>)}</select>
        </label>
        <label className="field-label sm:col-span-2">Detailed description
          <textarea required minLength={15} maxLength={5000} rows={4} className="field" value={form.description} onChange={(event) => update('description', event.target.value)} placeholder="Explain the issue and how it affects the community…" />
        </label>
        <label className="field-label sm:col-span-2">Problem photograph
          <input ref={fileInput} required type="file" accept="image/jpeg,image/png,image/webp" className="field" onChange={(event) => setFile(event.target.files?.[0] || null)} />
          <small className="font-normal text-slate-500">JPEG, PNG, or WebP. Maximum 8 MB.</small>
        </label>
        <label className="flex items-start gap-2 text-sm text-slate-600 sm:col-span-2">
          <input type="checkbox" required checked={publicConsent} onChange={(event) => setPublicConsent(event.target.checked)} className="mt-1" />
          <span>I confirm that this photograph and the issue location may be shown publicly.</span>
        </label>
        <div className="sm:col-span-2">
          <h2 className="font-bold">Problem location</h2>
          <button type="button" onClick={locate} disabled={locating} className="mt-2 rounded-lg border px-3 py-2 text-sm font-semibold text-teal-800 disabled:opacity-50">{locating ? 'Finding location…' : 'Use my current location'}</button>
        </div>
        {locationFields.map((field) => {
          const coordinate = field.key === 'latitude' || field.key === 'longitude';
          return (
            <label key={field.key} className="field-label">{field.label}
              <input
                required={field.key !== 'address'}
                type={coordinate ? 'number' : 'text'}
                step={coordinate ? 'any' : undefined}
                min={field.key === 'latitude' ? -90 : field.key === 'longitude' ? -180 : undefined}
                max={field.key === 'latitude' ? 90 : field.key === 'longitude' ? 180 : undefined}
                className="field"
                value={form[field.key]}
                onChange={(event) => update(field.key, event.target.value)}
                placeholder={field.label}
              />
            </label>
          );
        })}
        <p className="text-xs text-slate-500 sm:col-span-2">The public map displays the problem location, not your personal home location. Do not include private residential details.</p>
        {message && <p role={messageIsError ? 'alert' : 'status'} className={`rounded-lg p-3 text-sm sm:col-span-2 ${messageIsError ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-800'}`}>{message}</p>}
        <button disabled={busy || locating} className="rounded-xl bg-teal-800 px-5 py-3 font-bold text-white disabled:opacity-50 sm:col-span-2">{busy ? 'Submitting…' : 'Submit problem report'}</button>
      </form>
    </div>
  );
}
