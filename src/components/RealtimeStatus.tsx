import { useRealtime } from '../contexts/RealtimeContext';

const labels = {
  connected: 'Live updates',
  connecting: 'Connecting…',
  error: 'Reconnecting…',
  unconfigured: 'Offline',
} as const;

export function RealtimeStatus() {
  const { status, error } = useRealtime();
  const dotColor = status === 'connected'
    ? 'bg-emerald-500'
    : status === 'error'
      ? 'bg-rose-500'
      : status === 'connecting'
        ? 'bg-amber-400'
        : 'bg-slate-300';

  return (
    <span
      title={error || (status === 'connected' ? 'Report and completion updates are connected' : 'Realtime connection status')}
      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500"
      role="status"
    >
      <span className={`h-2 w-2 rounded-full ${dotColor} ${status === 'connected' ? 'animate-pulse' : ''}`} />
      {labels[status]}
    </span>
  );
}
