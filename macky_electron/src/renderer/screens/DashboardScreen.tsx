import { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useConnectionStatus } from '../hooks/useConnectionStatus';
import { StatusCard } from '../components/StatusCard';
import { ConnectionLog } from '../components/ConnectionLog';
import { Button } from '../components/ui/Button';
import type { ConnectionLogEvent } from '../../shared/types';

export default function DashboardScreen() {
  const status = useConnectionStatus();
  const [hostCode, setHostCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [logEvents, setLogEvents] = useState<ConnectionLogEvent[]>([]);
  const prevStateRef = useRef<typeof status.state>('idle');

  useEffect(() => {
    window.electronAPI.getHostCode().then(setHostCode);
  }, []);

  useEffect(() => {
    if (status.state === 'connected' && status.deviceName && prevStateRef.current !== 'connected') {
      setLogEvents((prev) => [
        ...prev,
        {
          id: `conn-${Date.now()}`,
          type: 'connected',
          message: `Connected to ${status.deviceName}`,
          deviceName: status.deviceName,
          deviceId: status.deviceId ?? undefined,
          timestamp: Date.now(),
        },
      ]);
    } else if (status.state === 'idle' && prevStateRef.current === 'connected') {
      setLogEvents((prev) => [
        ...prev,
        {
          id: `disc-${Date.now()}`,
          type: 'disconnected',
          message: 'Device disconnected',
          timestamp: Date.now(),
        },
      ]);
    }
    prevStateRef.current = status.state;
  }, [status.state, status.deviceName, status.deviceId]);

  const formatted = hostCode
    ? `${hostCode.slice(0, 3)} ${hostCode.slice(3, 6)} ${hostCode.slice(6, 9)}`
    : '';

  const handleCopy = async () => {
    await navigator.clipboard.writeText(hostCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDisconnect = async () => {
    await window.electronAPI.disconnect();
  };

  return (
    <div className="min-h-screen bg-[#0D0D0D] p-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <header className="flex items-center justify-between">
          <h1 className="text-xl font-semibold text-accent">Dashboard</h1>
          <Link to="/settings">
            <Button variant="ghost" size="sm">Settings</Button>
          </Link>
        </header>

        <div className="rounded-xl bg-[#1A1A1A] border border-[#2A2A2A] p-8 text-center space-y-3">
          <p className="text-sm text-gray-400">Your Desktop Code</p>
          <div className="flex items-center justify-center gap-3">
            <p className="text-5xl font-mono font-bold tracking-widest text-accent">{formatted}</p>
            <button
              onClick={handleCopy}
              className="text-gray-400 hover:text-white transition p-2 rounded-lg hover:bg-white/10"
              title="Copy code"
            >
              {copied ? '✓' : '⧉'}
            </button>
          </div>
          <p className="text-xs text-gray-500">Enter this code in the mobile app to connect</p>
        </div>

        <StatusCard status={status} onDisconnect={handleDisconnect} />

        <ConnectionLog events={logEvents} maxItems={10} />
      </div>
    </div>
  );
}
