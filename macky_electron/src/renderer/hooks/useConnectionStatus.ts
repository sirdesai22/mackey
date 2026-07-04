import { useEffect } from 'react';
import { useConnectionStore } from '../store';

export function useConnectionStatus() {
  const { status, setStatus } = useConnectionStore();

  useEffect(() => {
    const load = async () => {
      const s = await window.electronAPI.getStatus();
      setStatus(s);
    };
    load();
    const unsub = window.electronAPI.onStatusChange(setStatus);
    return unsub;
  }, [setStatus]);

  return status;
}
