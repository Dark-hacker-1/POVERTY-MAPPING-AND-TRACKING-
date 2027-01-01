import { useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { submitFeedback } from '../../lib/db';

const DOCS = [
  { title: 'Getting started with Skill Gap Analysis', body: 'Open Learning Roadmap, switch to Skill Gaps, enter a target role, and run the analysis. Existing assessment evidence stays preserved while missing areas are prioritized.' },
  { title: 'Uploading resumes securely', body: 'Under Documents, upload PDF, DOCX, TXT, or Markdown files up to 5 MB. Review every extracted skill before saving; mentions never count as verified expertise.' },
  { title: 'How Demonstrated skills are earned', body: 'Complete a Practice Lab quiz, coding prompt, or concept check and score 70% or above to promote that skill to Demonstrated with stored assessment evidence.' },
  { title: 'Privacy & AI context', body: 'Toggle whether your learning profile is included in EDUPATH AI prompts anytime inside Settings > Workspace Data & Privacy.' },
];

export function HelpSupportView({ uid, userEmail = '' }: { uid: string; userEmail?: string }) {
  const [type, setType] = useState<'support' | 'bug' | 'feature' | 'feedback'>('support');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) return;
    setError('');
    setSubmitting(true);
    try {
      await submitFeedback(uid, userEmail, {
        type,
        subject: subject.trim(),
        message: message.trim(),
      });
      setSubject('');
      setMessage('');
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
        <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
          Help & Support
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Documentation, answers to common workflows, bug reporting, and feature requests.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Quick Documentation
          </h2>
          {DOCS.map((d) => (
            <article
              key={d.title}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5"
            >
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1.5">{d.title}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{d.body}</p>
            </article>
          ))}
        </div>

        <div className="lg:col-span-6">
          <form
            onSubmit={handleSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Contact Support or Send Feedback
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Submissions are saved locally in your workspace.
              </p>
            </div>

            {submitted && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-900 text-xs text-teal-800 dark:text-teal-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Your submission has been recorded. Thank you for helping improve EDUPATH.</span>
              </div>
            )}
            {error && <p className="text-xs text-rose-600">{error}</p>}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as 'support' | 'bug' | 'feature' | 'feedback')}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                <option value="support">Contact Support</option>
                <option value="bug">Report a Bug</option>
                <option value="feature">Feature Request</option>
                <option value="feedback">General Feedback</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Subject</label>
              <input
                required
                maxLength={180}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Details</label>
              <textarea
                required
                maxLength={3000}
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe your question, issue, or suggestion…"
                className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Submit Request
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
