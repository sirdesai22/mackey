import type { ConnectionStatus } from '../../shared/types';
import { Badge } from './ui/Badge';

interface StatusCardProps {
  status: ConnectionStatus;
  onDisconnect?: () => void;
}

export function StatusCard({ status, onDisconnect }: StatusCardProps) {
  const isConnected = status.state === 'connected';
  const isVerifying = status.state === 'verifying';

  const statusLabel =
    status.state === 'connected' && status.deviceName
      ? `${status.deviceName} connected`
      : status.state === 'verifying'
      ? 'Verifying identity...'
      : 'Waiting for connection';

  const duration =
    status.connectedAt && status.state === 'connected'
      ? formatDuration(Date.now() - status.connectedAt)
      : null;

  return (
    <div
      className={`
        relative rounded-xl border-2 p-6 transition-all duration-200
        ${isConnected ? 'border-accent bg-accent/5 animate-pulse-ring' : ''}
        ${isVerifying ? 'border-amber-500/50 bg-amber-500/5' : ''}
        ${status.state === 'idle' ? 'border-[#2A2A2A] bg-[#1A1A1A]' : ''}
      `}
    >
      {isConnected && (
        <div className="absolute inset-0 rounded-xl ring-2 ring-accent/30 animate-ping opacity-20 pointer-events-none" />
      )}
      <div className="flex items-center gap-3 mb-2">
        <div
          className={`
            w-3 h-3 rounded-full
            ${isConnected ? 'bg-accent' : isVerifying ? 'bg-amber-400' : 'bg-gray-500'}
          `}
        />
        <span className="text-lg font-medium">{statusLabel}</span>
        {status.state === 'connected' && <Badge variant="success">Connected</Badge>}
        {status.state === 'verifying' && <Badge variant="warning">Verifying</Badge>}
      </div>
      {duration && (
        <p className="text-sm text-gray-400 mb-2">Connected for {duration}</p>
      )}
      {status.state === 'connected' && (
        <p className="text-xs text-gray-500 font-mono mb-4">
          ↑ {formatBytes(status.bytesOut)} ↓ {formatBytes(status.bytesIn)}
        </p>
      )}
      {isConnected && onDisconnect && (
        <button
          type="button"
          onClick={onDisconnect}
          className="text-sm text-danger hover:text-red-300 transition"
        >
          Disconnect
        </button>
      )}
    </div>
  );
}

function formatDuration(ms: number): string {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  if (h > 0) return `${h}h ${m % 60}m`;
  if (m > 0) return `${m}m ${s % 60}s`;
  return `${s}s`;
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
