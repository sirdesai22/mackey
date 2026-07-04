// ─── Connection status ─────────────────────────────────────────────────
export type ConnectionState = 'idle' | 'verifying' | 'connected' | 'error';

export interface ConnectionStatus {
  state: ConnectionState;
  deviceName: string | null;
  deviceId: string | null;
  connectedAt: number | null;
  bytesIn: number;
  bytesOut: number;
}

export interface StatusChangePayload extends ConnectionStatus {}

// ─── Settings ──────────────────────────────────────────────────────────
export type ShellPreference = 'auto' | 'bash' | 'zsh' | 'powershell' | 'custom';

export interface TURNServerConfig {
  url: string;
  username: string;
  credential: string;
}

export interface AppSettings {
  shell: ShellPreference;
  shellCustomPath?: string;
  launchAtLogin: boolean;
  turnServer: TURNServerConfig | null;
  theme: 'dark' | 'light';
}

export interface TestTURNResult {
  success: boolean;
  latencyMs?: number;
  error?: string;
}

// ─── Log events ─────────────────────────────────────────────────────────
export type LogEventType =
  | 'connected'
  | 'disconnected'
  | 'auth_failed'
  | 'error';

export interface ConnectionLogEvent {
  id: string;
  type: LogEventType;
  message: string;
  deviceName?: string;
  deviceId?: string;
  timestamp: number;
}

// ─── Exposed API (preload → renderer) ───────────────────────────────────
export interface ElectronAPI {
  onStatusChange: (callback: (status: StatusChangePayload) => void) => () => void;
  getStatus: () => Promise<ConnectionStatus>;

  getSettings: () => Promise<AppSettings>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  setMasterPassword: (password: string) => Promise<{ success: boolean }>;
  hasMasterPassword: () => Promise<boolean>;
  testTURNServer: (config: TURNServerConfig) => Promise<TestTURNResult>;

  getHostCode: () => Promise<string>;
  resetHostCode: () => Promise<string>;
  isSetupComplete: () => Promise<boolean>;
  completeSetup: (payload: { masterPassword: string; launchAtLogin: boolean }) => Promise<{ success: boolean }>;

  disconnect: () => Promise<void>;

  onNavigate: (callback: (path: string) => void) => () => void;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
