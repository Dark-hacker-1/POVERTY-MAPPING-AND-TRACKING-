import { useMemo, useState, type FormEvent } from 'react';
import { Plus, Trash2, CheckCircle2, Circle, CalendarDays, Sparkles, Loader2 } from 'lucide-react';
import { apiJson } from '../../lib/api';
import {
  createWeeklyTask,
  deleteWeeklyTask,
  recordActivity,
  todayDateKey,
  updateWeeklyTask,
} from '../../lib/db';
import { MarkdownRenderer } from '../MarkdownRenderer';
import type { LearnerWorkspaceData, TaskPriority, TaskStatus } from '../../types/edupath';

interface SchedulePlannerViewProps {
  uid: string;
  workspace: LearnerWorkspaceData;
  onRefresh: () => Promise<void>;
}

export function SchedulePlannerView({ uid, workspace, onRefresh }: SchedulePlannerViewProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Study');
  const [dueDate, setDueDate] = useState(todayDateKey());
  const [estimatedMinutes, setEstimatedMinutes] = useState(45);
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [suggestion, setSuggestion] = useState('');
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [error, setError] = useState('');

  const today = todayDateKey();

  const missedTasks = useMemo(
    () =>
      workspace.tasks.filter(
        (t) => t.status === 'missed' || (t.status !== 'completed' && t.dueDate < today),
      ),
    [workspace.tasks, today],
  );

  const visibleTasks = useMemo(() => {
    const list = [...workspace.tasks].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    if (statusFilter === 'all') return list;
    return list.filter((t) => t.status === statusFilter);
  }, [workspace.tasks, statusFilter]);

  // 7-day calendar strip starting today
  const weekDays = useMemo(() => {
    const arr: Array<{ key: string; label: string; count: number; minutes: number }> = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date();
      d.setDate(d.getDate() + i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const label = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
      const dayTasks = workspace.tasks.filter((t) => t.dueDate === key && t.status !== 'completed');
      arr.push({
        key,
        label,
        count: dayTasks.length,
        minutes: dayTasks.reduce((s, t) => s + t.estimatedMinutes, 0),
      });
    }
    return arr;
  }, [workspace.tasks]);

  const completedMin = workspace.tasks
    .filter((t) => t.status === 'completed')
    .reduce((sum, t) => sum + t.estimatedMinutes, 0);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await createWeeklyTask(uid, {
      title: title.trim(),
      category,
      dueDate,
      estimatedMinutes: Math.max(5, Number(estimatedMinutes) || 30),
      status: 'pending',
      priority,
      reminderEnabled: true,
    });
    setTitle('');
    await onRefresh();
  };

  const handleToggleComplete = async (taskId: string, nextDone: boolean) => {
    const task = workspace.tasks.find((t) => t.id === taskId);
    if (!task) return;
    await updateWeeklyTask(uid, taskId, { status: nextDone ? 'completed' : 'pending' });
    if (nextDone) {
      await recordActivity(uid, {
        type: 'task_completed',
        title: `Completed scheduled task: ${task.title}`,
        category: task.category || 'Study',
        minutes: task.estimatedMinutes,
      });
    }
    await onRefresh();
  };

  const handleReschedule = async (taskId: string, nextDate: string) => {
    await updateWeeklyTask(uid, taskId, { dueDate: nextDate, status: 'pending' });
    await onRefresh();
  };

  const handleSuggestRevision = async () => {
    setError('');
    setSuggestLoading(true);
    try {
      const res = await apiJson<{ suggestion: string }>('/api/ai/schedule-suggest', {
        body: {
          missedTasks: missedTasks.map((t) => ({
            title: t.title,
            estimatedMinutes: t.estimatedMinutes,
            dueDate: t.dueDate,
          })),
          weeklyHours: workspace.profile?.weeklyHours ?? 8,
          todayDate: today,
        },
      });
      setSuggestion(res.suggestion);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate schedule suggestion.');
    } finally {
      setSuggestLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            My Schedule
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Plan daily sessions, track deadlines, and adjust calmly when life interrupts.
          </p>
        </div>
        <p className="text-xs font-mono text-slate-500 tabular-nums">
          {completedMin} min completed across {workspace.tasks.filter((t) => t.status === 'completed').length} tasks
        </p>
      </div>

      {/* 7-day calendar strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        {weekDays.map((day) => (
          <div
            key={day.key}
            className={`rounded-xl border p-3 ${
              day.key === today
                ? 'border-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/40 dark:border-indigo-700'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
            }`}
          >
            <p className="text-[11px] font-medium text-slate-600 dark:text-slate-400 truncate">{day.label}</p>
            <p className="mt-2 font-mono text-lg font-semibold text-slate-900 dark:text-white tabular-nums">
              {day.count}
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums">{day.minutes}m queued</p>
          </div>
        ))}
      </div>

      {/* Missed task recovery banner (never silently alters user plan!) */}
      {missedTasks.length > 0 && (
        <div className="bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-xl p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                {missedTasks.length} overdue {missedTasks.length === 1 ? 'task needs' : 'tasks need'} your decision
              </p>
              <p className="text-xs text-amber-800/80 dark:text-amber-300/80">
                EDUPATH never moves your schedule silently. Reschedule manually or ask for a suggested revised week.
              </p>
            </div>
            <button
              type="button"
              disabled={suggestLoading}
              onClick={handleSuggestRevision}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-900 text-amber-50 hover:bg-amber-800 text-xs font-medium shrink-0"
            >
              {suggestLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Suggest Revised Plan
            </button>
          </div>
          {error && <p className="text-xs text-rose-700 dark:text-rose-300">{error}</p>}
          {suggestion && (
            <div className="pt-3 border-t border-amber-200 dark:border-amber-900/50">
              <MarkdownRenderer content={suggestion} />
            </div>
          )}
        </div>
      )}

      {/* Add Task Form */}
      <form
        onSubmit={handleAdd}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
      >
        <div className="md:col-span-4">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Task title</label>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Read Python async docs & write 2 examples"
            className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs focus:outline-none"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Category</label>
          <input
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Due date</label>
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          />
        </div>
        <div className="md:col-span-1">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Min</label>
          <input
            type="number"
            min={5}
            max={480}
            value={estimatedMinutes}
            onChange={(e) => setEstimatedMinutes(Number(e.target.value))}
            className="w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Priority</label>
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
            className="w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          >
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>
        <button
          type="submit"
          className="md:col-span-1 h-9 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium inline-flex items-center justify-center gap-1"
        >
          <Plus className="w-4 h-4" />
        </button>
      </form>

      {/* Filter & List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-slate-400" />
            Scheduled Tasks
          </h2>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | TaskStatus)}
            className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          >
            <option value="all">All statuses</option>
            <option value="pending">Pending</option>
            <option value="in_progress">In progress</option>
            <option value="completed">Completed</option>
            <option value="missed">Missed</option>
          </select>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
          {visibleTasks.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500">
              No scheduled tasks yet. Add your first study session above.
            </p>
          ) : (
            visibleTasks.map((task) => {
              const done = task.status === 'completed';
              const overdue = !done && task.dueDate < today;
              return (
                <div key={task.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => handleToggleComplete(task.id, !done)}
                      aria-label={done ? 'Mark incomplete' : 'Mark completed'}
                      className="mt-0.5 shrink-0"
                    >
                      {done ? (
                        <CheckCircle2 className="w-4 h-4 text-teal-600" />
                      ) : (
                        <Circle className="w-4 h-4 text-slate-300 dark:text-slate-600 hover:text-indigo-500" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <p className={`text-sm font-medium ${done ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                        {task.title}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {task.category || 'Study'} · {task.estimatedMinutes} min · {task.priority} priority
                        {overdue ? ' · Overdue' : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 pl-7 sm:pl-0">
                    <input
                      type="date"
                      value={task.dueDate}
                      onChange={(e) => handleReschedule(task.id, e.target.value)}
                      className="h-8 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteWeeklyTask(uid, task.id);
                        await onRefresh();
                      }}
                      aria-label="Delete task"
                      className="p-1.5 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
