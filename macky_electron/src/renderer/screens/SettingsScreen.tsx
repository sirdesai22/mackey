import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { useSettingsStore } from '../store';
import type { AppSettings, TURNServerConfig } from '../../shared/types';

const SHELL_OPTIONS = [
  { value: 'auto', label: 'Auto (zsh/bash/PowerShell)' },
  { value: 'bash', label: 'Bash' },
  { value: 'zsh', label: 'Zsh' },
  { value: 'powershell', label: 'PowerShell' },
  { value: 'custom', label: 'Custom path' },
];

export default function SettingsScreen() {
  const { settings, load } = useSettingsStore();
  const [local, setLocal] = useState<Partial<AppSettings>>({});
  const [turnUrl, setTurnUrl] = useState('');
  const [turnUser, setTurnUser] = useState('');
  const [turnCred, setTurnCred] = useState('');
  const [turnTestResult, setTurnTestResult] = useState<string | null>(null);
  const [masterPasswordNew, setMasterPasswordNew] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [resetConfirm, setResetConfirm] = useState(false);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (settings) {
      setLocal(settings);
      if (settings.turnServer) {
        setTurnUrl(settings.turnServer.url);
        setTurnUser(settings.turnServer.username);
        setTurnCred(settings.turnServer.credential);
      }
    }
  }, [settings]);

  const updateSettings = async (partial: Partial<AppSettings>) => {
    await window.electronAPI.updateSettings(partial);
    setLocal((prev) => ({ ...prev, ...partial }));
    load();
  };

  const handleTestTurn = async () => {
    setTurnTestResult(null);
    const config: TURNServerConfig = { url: turnUrl, username: turnUser, credential: turnCred };
    const result = await window.electronAPI.testTURNServer(config);
    setTurnTestResult(result.success ? `OK (${result.latencyMs}ms)` : (result.error ?? 'Failed'));
  };

  const handleSetMasterPassword = async () => {
    if (!masterPasswordNew.trim()) return;
    setChangingPassword(true);
    const result = await window.electronAPI.setMasterPassword(masterPasswordNew);
    setChangingPassword(false);
    if (result.success) setMasterPasswordNew('');
  };

  const handleResetCode = async () => {
    if (!resetConfirm) {
      setResetConfirm(true);
      return;
    }
    await window.electronAPI.resetHostCode();
    setResetConfirm(false);
    window.location.reload();
  };

  return (
    <div className="min-h-screen bg-[#0D0D0D] p-6">
      <div className="max-w-2xl mx-auto space-y-8">
        <header className="flex items-center gap-2">
          <Link to="/" className="text-gray-400 hover:text-white transition">← Back</Link>
          <h1 className="text-xl font-semibold text-accent">Settings</h1>
        </header>

        <section className="space-y-4">
          <h2 className="text-sm font-medium text-gray-400">Shell</h2>
          <select
            className="w-full px-4 py-2.5 rounded-lg bg-[#1A1A1A] border border-[#2A2A2A] text-white focus:ring-2 focus:ring-accent/50"
            value={local.shell ?? 'auto'}
            onChange={(e) => updateSettings({ shell: e.target.value as AppSettings['shell'] })}
          >
            {SHELL_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </section>

        <section className="space-y-4">
          <h2 className="text-sm font-medium text-gray-400">Master password</h2>
          <div className="flex gap-2">
            <Input
              type="password"
              placeholder="New master password"
              value={masterPasswordNew}
              onChange={(e) => setMasterPasswordNew(e.target.value)}
              className="flex-1"
            />
            <Button variant="secondary" onClick={handleSetMasterPassword} disabled={!masterPasswordNew || changingPassword}>
              {changingPassword ? 'Setting…' : 'Change'}
            </Button>
          </div>
        </section>

        <section className="space-y-4">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={local.launchAtLogin ?? true}
              onChange={(e) => updateSettings({ launchAtLogin: e.target.checked })}
              className="rounded border-[#2A2A2A] bg-[#1A1A1A] text-accent focus:ring-accent"
            />
            <span className="text-sm">Launch at login</span>
          </label>
        </section>

        <section className="space-y-4">
          <h2 className="text-sm font-medium text-gray-400">TURN server (optional)</h2>
          <Input placeholder="turn:example.com:3478" value={turnUrl} onChange={(e) => setTurnUrl(e.target.value)} />
          <Input placeholder="Username" value={turnUser} onChange={(e) => setTurnUser(e.target.value)} />
          <Input type="password" placeholder="Credential" value={turnCred} onChange={(e) => setTurnCred(e.target.value)} />
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={handleTestTurn}>Test</Button>
            {turnTestResult && (
              <span className={`text-sm ${turnTestResult.startsWith('OK') ? 'text-accent' : 'text-danger'}`}>{turnTestResult}</span>
            )}
          </div>
          <Button variant="secondary" size="sm" onClick={() => updateSettings({ turnServer: turnUrl ? { url: turnUrl, username: turnUser, credential: turnCred } : null })}>
            Save TURN config
          </Button>
        </section>

        <section className="pt-4 border-t border-[#2A2A2A] space-y-3">
          <p className="text-xs text-gray-500">Danger zone</p>
          <Button variant="danger" size="sm" onClick={handleResetCode}>
            {resetConfirm ? 'Click again to confirm reset' : 'Reset Desktop Code'}
          </Button>
          {resetConfirm && <p className="text-xs text-amber-400">This will generate a new code. All mobile devices will need to reconnect.</p>}
        </section>
      </div>
    </div>
  );
}
