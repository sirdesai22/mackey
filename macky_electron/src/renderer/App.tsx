import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { useAppStore } from './store';
import DashboardScreen from './screens/DashboardScreen';
import SetupScreen from './screens/SetupScreen';
import SettingsScreen from './screens/SettingsScreen';

function NavigateListener() {
  const navigate = useNavigate();
  useEffect(() => {
    if (!window.electronAPI?.onNavigate) return;
    const unsub = window.electronAPI.onNavigate((path) => navigate(path));
    return unsub;
  }, [navigate]);
  return null;
}

function AppRoutes() {
  const { setupComplete, isLoading, checkSetup } = useAppStore();

  useEffect(() => {
    checkSetup();
  }, [checkSetup]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0D0D0D]">
        <div className="animate-pulse text-accent font-mono">Loading…</div>
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/setup" element={!setupComplete ? <SetupScreen /> : <Navigate to="/" replace />} />
      <Route path="/" element={setupComplete ? <DashboardScreen /> : <Navigate to="/setup" replace />} />
      <Route path="/settings" element={setupComplete ? <SettingsScreen /> : <Navigate to="/setup" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <NavigateListener />
      <AppRoutes />
    </BrowserRouter>
  );
}
