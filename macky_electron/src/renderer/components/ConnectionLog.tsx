import type { ConnectionLogEvent } from '../../shared/types';

interface ConnectionLogProps {
  events: ConnectionLogEvent[];
  maxItems?: number;
}

export function ConnectionLog({ events, maxItems = 10 }: ConnectionLogProps) {
  const display = events.slice(-maxItems).reverse();

  return (
    <div className="rounded-lg bg-[#1A1A1A] border border-[#2A2A2A] overflow-hidden">
      <div className="px-4 py-2 border-b border-[#2A2A2A] text-sm font-medium text-gray-400">
        Recent activity
      </div>
      <ul className="divide-y divide-[#2A2A2A] max-h-48 overflow-y-auto">
        {display.length === 0 ? (
          <li className="px-4 py-3 text-sm text-gray-500">No events yet</li>
        ) : (
          display.map((ev) => (
            <li key={ev.id} className="px-4 py-2 text-sm flex items-center gap-2">
              <span className="text-gray-500 font-mono shrink-0">
                {new Date(ev.timestamp).toLocaleTimeString()}
              </span>
              <span className={getEventColor(ev.type)}>{ev.message}</span>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}

function getEventColor(type: ConnectionLogEvent['type']): string {
  switch (type) {
    case 'connected':
      return 'text-accent';
    case 'disconnected':
      return 'text-gray-400';
    case 'auth_failed':
    case 'device_rejected':
    case 'error':
      return 'text-danger';
    default:
      return 'text-gray-300';
  }
}
