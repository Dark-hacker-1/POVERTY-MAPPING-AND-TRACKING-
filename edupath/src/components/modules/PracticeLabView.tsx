import { useState, type FormEvent } from 'react';
import { FlaskConical, Loader2, Lightbulb, CheckCircle2, XCircle, AlertCircle } from 'lucide-react';
import { apiJson } from '../../lib/api';
import { saveAssessmentResult, upsertSkill, formatDateTime } from '../../lib/db';
import type { DifficultyLevel, LearnerWorkspaceData } from '../../types/edupath';

interface GeneratedQuestion {
  id: string;
  question: string;
  type: 'mcq' | 'open';
  options?: string[];
  correctIndex?: number;
  hint: string;
  explanation: string;
  skillTag: string;
}

interface EvalResult {
  isCorrect: boolean;
  score: number;
  feedback: string;
  strengths: string[];
  improvements: string[];
  nextStep: string;
}

interface PracticeLabViewProps {
  uid: string;
  workspace: LearnerWorkspaceData;
  onRefresh: () => Promise<void>;
}

export function PracticeLabView({ uid, workspace, onRefresh }: PracticeLabViewProps) {
  const [topic, setTopic] = useState(workspace.skills[0]?.name || 'Python fundamentals');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('beginner');
  const [mode, setMode] = useState<'quiz' | 'coding' | 'concept' | 'interview'>('quiz');
  const [count, setCount] = useState(4);

  const [generating, setGenerating] = useState(false);
  const [sessionTitle, setSessionTitle] = useState('');
  const [questions, setQuestions] = useState<GeneratedQuestion[]>([]);
  const [mcqAnswers, setMcqAnswers] = useState<Record<string, number>>({});
  const [openAnswers, setOpenAnswers] = useState<Record<string, string>>({});
  const [openEvals, setOpenEvals] = useState<Record<string, EvalResult>>({});
  const [hintsShown, setHintsShown] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [summaryScore, setSummaryScore] = useState<{ score: number; correct: number; total: number } | null>(null);
  const [error, setError] = useState('');

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    setError('');
    setGenerating(true);
    setSubmitted(false);
    setSummaryScore(null);
    setMcqAnswers({});
    setOpenAnswers({});
    setOpenEvals({});
    setHintsShown({});

    try {
      const res = await apiJson<{ title: string; questions: GeneratedQuestion[] }>(
        '/api/ai/practice-generate',
        { body: { topic: topic.trim(), difficulty, mode, count } },
      );
      setSessionTitle(res.title);
      setQuestions(res.questions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate practice questions.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmitSession = async () => {
    if (questions.length === 0) return;
    setEvaluating(true);
    setError('');
    try {
      let correctCount = 0;
      let scoreSum = 0;
      const evalMap: Record<string, EvalResult> = {};

      for (const q of questions) {
        if (q.type === 'mcq') {
          const picked = mcqAnswers[q.id];
          const isRight = picked !== undefined && picked === q.correctIndex;
          if (isRight) {
            correctCount++;
            scoreSum += 100;
          }
        } else {
          const ans = (openAnswers[q.id] ?? '').trim();
          if (!ans) {
            evalMap[q.id] = {
              isCorrect: false,
              score: 0,
              feedback: 'No answer provided.',
              strengths: [],
              improvements: ['Write an explanation or solution attempt before submitting.'],
              nextStep: q.hint,
            };
          } else {
            const ev = await apiJson<EvalResult>('/api/ai/evaluate-answer', {
              body: {
                question: q.question,
                userAnswer: ans,
                expectedConcept: q.explanation,
                difficulty,
              },
            });
            evalMap[q.id] = ev;
            scoreSum += ev.score;
            if (ev.isCorrect) correctCount++;
          }
        }
      }

      setOpenEvals(evalMap);
      const finalScore = Math.round(scoreSum / questions.length);
      const passed = finalScore >= 70;
      setSummaryScore({ score: finalScore, correct: correctCount, total: questions.length });
      setSubmitted(true);

      const skillTag = questions[0]?.skillTag || topic.trim();
      await saveAssessmentResult(uid, {
        topic: topic.trim(),
        skillTag,
        difficulty,
        mode,
        score: finalScore,
        totalQuestions: questions.length,
        correctCount,
        passed,
        feedback: passed
          ? `Demonstrated solid understanding (${finalScore}%) in ${mode} assessment.`
          : `Needs further review (${finalScore}%). Revisit hints and explanations before re-testing.`,
      });

      // Only promote skill to 'demonstrated' when backed by passing assessment evidence!
      if (passed) {
        const matchSkill = workspace.skills.find(
          (s) =>
            s.name.toLowerCase() === topic.trim().toLowerCase() ||
            s.name.toLowerCase() === skillTag.toLowerCase(),
        );
        await upsertSkill(
          uid,
          {
            name: matchSkill?.name || topic.trim(),
            category: matchSkill?.category || 'Practice Lab',
            status: 'demonstrated',
            priority: matchSkill?.priority || 'medium',
            evidence: `Passed Practice Lab (${mode}, ${difficulty}) with ${finalScore}% (${correctCount}/${questions.length}).`,
            scoringRationale: 'Promoted to Demonstrated based on real assessment evidence (>= 70%).',
            source: 'practice_assessment',
          },
          matchSkill?.id,
        );
      }

      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to evaluate session.');
    } finally {
      setEvaluating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
        <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
          Practice Lab
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Passing assessments (70% or higher) records evidence and advances a skill to Demonstrated.
        </p>
      </div>

      {/* Generator Form */}
      <form
        onSubmit={handleGenerate}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
      >
        <div className="md:col-span-5">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Topic or skill</label>
          <input
            required
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g. SQL Joins, React Hooks, HTTP Security"
            className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Format</label>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as 'quiz' | 'coding' | 'concept' | 'interview')}
            className="w-full h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          >
            <option value="quiz">Multiple choice</option>
            <option value="coding">Coding exercise</option>
            <option value="concept">Concept check</option>
            <option value="interview">Interview prompt</option>
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Difficulty</label>
          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
            className="w-full h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          >
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </select>
        </div>
        <div className="md:col-span-1">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Count</label>
          <input
            type="number"
            min={1}
            max={6}
            value={count}
            onChange={(e) => setCount(Math.max(1, Math.min(6, Number(e.target.value) || 4)))}
            className="w-full h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
          />
        </div>
        <button
          type="submit"
          disabled={generating}
          className="md:col-span-2 h-10 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <FlaskConical className="w-4 h-4" />}
          Start
        </button>
      </form>

      {error && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Active Session */}
      {questions.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {sessionTitle || `${topic} Practice`}
            </h2>
            {summaryScore && (
              <span
                className={`font-mono text-sm font-semibold tabular-nums ${
                  summaryScore.score >= 70 ? 'text-teal-600 dark:text-teal-400' : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {summaryScore.score}% ({summaryScore.correct}/{summaryScore.total})
              </span>
            )}
          </div>

          {questions.map((q, idx) => {
            const evalRes = openEvals[q.id];
            const picked = mcqAnswers[q.id];
            const mcqRight = submitted && q.type === 'mcq' && picked === q.correctIndex;
            return (
              <article
                key={q.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-mono text-slate-400 mb-1">
                      Question {idx + 1} · {q.skillTag}
                    </p>
                    <p className="text-sm font-medium text-slate-900 dark:text-white whitespace-pre-wrap">
                      {q.question}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setHintsShown((prev) => ({ ...prev, [q.id]: !prev[q.id] }))}
                    className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-indigo-600 shrink-0"
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    Hint
                  </button>
                </div>

                {hintsShown[q.id] && (
                  <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 p-3 rounded-lg">
                    {q.hint}
                  </p>
                )}

                {q.type === 'mcq' && q.options ? (
                  <div className="space-y-2">
                    {q.options.map((opt, oi) => {
                      const selected = picked === oi;
                      const isCorrectOpt = submitted && oi === q.correctIndex;
                      const isWrongPicked = submitted && selected && oi !== q.correctIndex;
                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={submitted}
                          onClick={() => setMcqAnswers((prev) => ({ ...prev, [q.id]: oi }))}
                          className={`w-full text-left px-4 py-2.5 rounded-lg border text-sm transition-colors ${
                            isCorrectOpt
                              ? 'border-teal-500 bg-teal-50 dark:bg-teal-950/50 text-teal-900 dark:text-teal-200'
                              : isWrongPicked
                                ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-200'
                                : selected
                                  ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200'
                                  : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <textarea
                    rows={4}
                    disabled={submitted}
                    value={openAnswers[q.id] ?? ''}
                    onChange={(e) => setOpenAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    placeholder="Write your solution or explanation…"
                    className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                )}

                {submitted && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs space-y-2">
                    {q.type === 'mcq' ? (
                      <p className={`inline-flex items-center gap-1.5 font-medium ${mcqRight ? 'text-teal-600' : 'text-rose-600'}`}>
                        {mcqRight ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                        {mcqRight ? 'Correct' : 'Needs review'}
                      </p>
                    ) : evalRes ? (
                      <div className="space-y-1.5">
                        <p className={`font-semibold ${evalRes.isCorrect ? 'text-teal-600' : 'text-amber-600'}`}>
                          Score: {evalRes.score}% — {evalRes.feedback}
                        </p>
                        {evalRes.improvements.length > 0 && (
                          <p className="text-slate-600 dark:text-slate-400">
                            Improve: {evalRes.improvements.join(' · ')}
                          </p>
                        )}
                      </div>
                    ) : null}
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">Explanation: </span>
                      {q.explanation}
                    </p>
                  </div>
                )}
              </article>
            );
          })}

          {!submitted && (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={evaluating}
                onClick={handleSubmitSession}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium disabled:opacity-60"
              >
                {evaluating && <Loader2 className="w-4 h-4 animate-spin" />}
                Submit & Evaluate
              </button>
            </div>
          )}
        </div>
      )}

      {/* Assessment History */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Stored Assessment Results
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-4 font-medium">Topic</th>
                <th className="py-2.5 px-4 font-medium">Format</th>
                <th className="py-2.5 px-4 font-medium">Difficulty</th>
                <th className="py-2.5 px-4 font-medium text-right">Score</th>
                <th className="py-2.5 px-4 font-medium">Outcome</th>
                <th className="py-2.5 px-4 font-medium">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {workspace.assessments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 px-4 text-center text-slate-500">
                    No completed assessments recorded yet.
                  </td>
                </tr>
              ) : (
                workspace.assessments.map((a) => (
                  <tr key={a.id}>
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">{a.topic}</td>
                    <td className="py-2.5 px-4 capitalize text-slate-500">{a.mode || 'quiz'}</td>
                    <td className="py-2.5 px-4 capitalize text-slate-500">{a.difficulty}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium">{a.score}%</td>
                    <td className={`py-2.5 px-4 font-medium ${a.passed ? 'text-teal-600' : 'text-amber-600'}`}>
                      {a.passed ? 'Passed' : 'Review'}
                    </td>
                    <td className="py-2.5 px-4 text-slate-400">{formatDateTime(a.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
