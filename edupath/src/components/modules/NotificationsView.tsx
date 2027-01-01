import { Bell, Check, Trash2 } from 'lucide-react';
import { deleteNotification, formatDateTime, markNotificationRead } from '../../lib/db';
import type { LearnerWorkspaceData } from '../../types/edupath';

interface NotificationsViewProps {
  uid: string;
  workspace: LearnerWorkspaceData;
  onRefresh: () => Promise<void>;
}

export function NotificationsView({ uid, workspace, onRefresh }: NotificationsViewProps) {
  const unreadCount = workspace.notifications.filter((n) => !n.read).length;

  const handleMarkAllRead = async () => {
    await Promise.all(
      workspace.notifications.filter((n) => !n.read).map((n) => markNotificationRead(uid, n.id)),
    );
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Notifications
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Updates from assessments, roadmaps, and study reminders.
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={handleMarkAllRead}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium self-start"
          >
            <Check className="w-3.5 h-3.5" />
            Mark all read ({unreadCount})
          </button>
        )}
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
        {workspace.notifications.length === 0 ? (
          <div className="p-12 text-center">
            <Bell className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
            <p className="text-xs text-slate-500">You are all caught up. No notifications yet.</p>
          </div>
        ) : (
          workspace.notifications.map((n) => (
            <div
              key={n.id}
              className={`p-4 flex items-start justify-between gap-4 ${n.read ? 'opacity-70' : ''}`}
            >
              <div className="min-w-0">
                <p className="text-[11px] text-slate-400 capitalize">
                  {n.type} · {formatDateTime(n.createdAt)} {n.read ? '· Read' : '· Unread'}
                </p>
                <p className="text-sm font-medium text-slate-900 dark:text-white mt-0.5">{n.title}</p>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{n.message}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {!n.read && (
                  <button
                    type="button"
                    onClick={async () => {
                      await markNotificationRead(uid, n.id);
                      await onRefresh();
                    }}
                    aria-label="Mark as read"
                    className="p-1.5 text-slate-400 hover:text-teal-600"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    await deleteNotification(uid, n.id);
                    await onRefresh();
                  }}
                  aria-label="Delete notification"
                  className="p-1.5 text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
