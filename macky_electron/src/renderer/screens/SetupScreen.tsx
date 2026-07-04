import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { useAppStore } from '../store';

export default function SetupScreen() {
  const navigate = useNavigate();
  const checkSetup = useAppStore((s) => s.checkSetup);
  const [hostCode, setHostCode] = useState('');
  const [masterPassword, setMasterPassword] = useState('');
  const [launchAtLogin, setLaunchAtLogin] = useState(true);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    window.electronAPI.getHostCode().then((code) => {
      setHostCode(code);
    });
  }, []);

  const formatted = hostCode
    ? `${hostCode.slice(0, 3)} ${hostCode.slice(3, 6)} ${hostCode.slice(6, 9)}`
    : '';

  const passwordStrength = masterPassword.length >= 8
    ? masterPassword.length >= 12 ? 'strong' : 'medium'
    : 'weak';

  const handleComplete = async () => {
    if (masterPassword.length < 6) {
      setError('Master password must be at least 6 characters');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const result = await window.electronAPI.completeSetup({
        masterPassword,
        launchAtLogin,
      });
      if (result.success) {
        await checkSetup();
        navigate('/');
      } else {
        setError('Setup failed');
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0D0D0D] flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md space-y-8">
        <h1 className="text-2xl font-semibold text-center text-accent">Macky Host Setup</h1>

        <div className="rounded-xl bg-[#1A1A1A] border border-[#2A2A2A] p-6 text-center space-y-2">
          <p className="text-sm text-gray-400">Your Desktop Code</p>
          <p className="text-4xl font-mono font-bold tracking-widest text-accent">{formatted}</p>
          <p className="text-xs text-gray-500">Enter this code in the mobile app to connect</p>
        </div>

        <div className="space-y-4">
          <p className="text-gray-400 text-center text-sm">Set a master password (required for mobile devices to connect)</p>
          <Input
            label="Master password"
            type="password"
            value={masterPassword}
            onChange={(e) => setMasterPassword(e.target.value)}
            placeholder="At least 6 characters"
          />
          <div className="flex gap-2">
            <span className="text-xs text-gray-500">Strength:</span>
            <span className={`text-xs ${
              passwordStrength === 'strong' ? 'text-accent'
              : passwordStrength === 'medium' ? 'text-amber-400'
              : 'text-gray-500'
            }`}>
              {passwordStrength}
            </span>
          </div>
        </div>

        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={launchAtLogin}
            onChange={(e) => setLaunchAtLogin(e.target.checked)}
            className="rounded border-[#2A2A2A] bg-[#1A1A1A] text-accent focus:ring-accent"
          />
          <span className="text-sm">Start Macky Host when I log in</span>
        </label>

        {error && <p className="text-sm text-danger text-center">{error}</p>}

        <Button className="w-full" onClick={handleComplete} disabled={loading || masterPassword.length < 6}>
          {loading ? 'Setting up…' : 'Done'}
        </Button>
      </div>
    </div>
  );
}
