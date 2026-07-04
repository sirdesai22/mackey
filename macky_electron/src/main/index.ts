import { app, BrowserWindow, Notification } from 'electron';
import * as path from 'path';
import * as os from 'os';
import * as crypto from 'crypto';
import { createElectronStore } from './store/ElectronStore';
import { getOrCreateDeviceID } from './services/device/DeviceID';
import { getOrCreateHostCode } from './services/code/CodeService';
import { SignalingClient } from './services/signaling/SignalingClient';
import { WebRTCService } from './services/webrtc/WebRTCService';
import { createTray, updateTrayStatus, destroyTray, type TrayStatus } from './tray';
import { enableLaunchAtLogin, setLaunchAtLogin } from './autoLaunch';
import { registerAllIPC } from './ipc';
import type { ConnectionStatus } from '../shared/types';
import { DEFAULT_SIGNALING_URL } from '../shared/constants';

const isDev = !app.isPackaged;
let isQuitting = false;

function getEncryptionKey(): string {
  const seed = os.hostname() + os.platform() + os.arch();
  return crypto.createHash('sha256').update(seed).digest('hex').slice(0, 32);
}

function getSignalingURL(): string {
  return process.env.MACKY_SIGNALING_URL || process.env.SIGNALING_URL || DEFAULT_SIGNALING_URL;
}

let mainWindow: BrowserWindow | null = null;
let store: ReturnType<typeof createElectronStore>;
let signaling: SignalingClient;
let webrtc: WebRTCService;
let connectionStatus: ConnectionStatus = {
  state: 'idle',
  deviceName: null,
  deviceId: null,
  connectedAt: null,
  bytesIn: 0,
  bytesOut: 0,
};

function getConnectionStatus(): ConnectionStatus {
  return connectionStatus;
}

function setConnectionStatus(update: ConnectionStatus | ((prev: ConnectionStatus) => ConnectionStatus)): void {
  const next = typeof update === 'function' ? update(connectionStatus) : update;
  connectionStatus = next;
  const win = BrowserWindow.getAllWindows()[0];
  if (win && !win.isDestroyed()) win.webContents.send('status-change', next);
  const trayStatus: TrayStatus = next.state === 'connected' ? 'connected' : next.state === 'verifying' ? 'waiting' : 'idle';
  const label = next.state === 'connected' && next.deviceName
    ? `Connected to ${next.deviceName}`
    : next.state === 'verifying'
    ? 'Verifying identity...'
    : 'Waiting for connection';
  updateTrayStatus(trayStatus, label, store?.get('settings.launchAtLogin', true));
}

function onDisconnect(): void {
  webrtc.disconnect();
  setConnectionStatus({
    state: 'idle',
    deviceName: null,
    deviceId: null,
    connectedAt: null,
    bytesIn: connectionStatus.bytesIn,
    bytesOut: connectionStatus.bytesOut,
  });
}

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 900,
    height: 620,
    minWidth: 800,
    minHeight: 560,
    show: false,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
      sandbox: false,
    },
    backgroundColor: '#0D0D0D',
  });

  const rendererPath = path.join(__dirname, '..', 'dist-renderer', 'index.html');
  const useViteDev = isDev && process.env.ELECTRON_VITE_DEV === '1';
  if (useViteDev) {
    win.loadURL('http://localhost:5173').catch(() => win.loadFile(rendererPath));
  } else {
    win.loadFile(rendererPath);
  }

  win.once('ready-to-show', () => win.show());
  win.on('closed', () => { mainWindow = null; });
  win.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      win.hide();
    }
  });

  return win;
}

function initServices(): void {
  const deviceId = getOrCreateDeviceID(store);
  const hostCode = getOrCreateHostCode(store);
  const signalingUrl = getSignalingURL();

  signaling = new SignalingClient(signalingUrl);

  signaling.on('connected', () => {});
  signaling.on('disconnected', () => {});

  signaling.on('offer', async (sdp: string | RTCSessionDescriptionInit, fromSessionId: string) => {
    try {
      const answerSdp = await webrtc.handleOffer(sdp, fromSessionId, undefined, fromSessionId);
      if (answerSdp) {
        signaling.sendAnswer(answerSdp, fromSessionId);
      }
    } catch (err) {
      console.error('WebRTC handleOffer failed:', err);
    }
  });

  signaling.on('ice', (candidate: string) => {
    webrtc.addICECandidate(candidate);
  });

  signaling.on('incomingConnection', (sessionId: string) => {
    setConnectionStatus((prev) => ({
      ...prev,
      state: 'verifying',
    }));
  });

  signaling.on('mobileDisconnected', () => {
    onDisconnect();
  });

  webrtc.on('ice', (candidate: unknown) => {
    const remoteSessionId = webrtc.getRemoteSessionId();
    if (remoteSessionId) signaling.sendICE(JSON.stringify(candidate), remoteSessionId);
  });

  webrtc.on('connectionState', (state: string) => {
    if (state === 'connected') {
      const { deviceId: id, deviceName: name } = webrtc.getRemoteDevice();
      setConnectionStatus({
        state: 'connected',
        deviceName: name,
        deviceId: id,
        connectedAt: Date.now(),
        bytesIn: 0,
        bytesOut: 0,
      });
      if (Notification.isSupported()) {
        new Notification({ title: 'Device Connected', body: name ? `${name} connected` : 'Device connected' }).show();
      }
    } else if (state === 'closed') {
      setConnectionStatus((prev) => ({
        ...prev,
        state: 'idle',
        deviceName: null,
        deviceId: null,
        connectedAt: null,
      }));
    }
  });

  webrtc.on('bytesUpdate', (bytesIn: number, bytesOut: number) => {
    setConnectionStatus((prev) => ({ ...prev, bytesIn, bytesOut }));
  });

  signaling.connect(hostCode, deviceId);
}

app.whenReady().then(() => {
  if (process.platform === 'darwin') {
    app.dock?.hide();
  }
  const encryptionKey = getEncryptionKey();
  store = createElectronStore(encryptionKey);
  getOrCreateDeviceID(store);
  const settings = store.get('settings', {} as any);
  const ptyOptions = {
    shellPreference: settings.shell ?? 'auto',
    shellCustomPath: settings.shellCustomPath,
  };
  webrtc = new WebRTCService(store, ptyOptions, settings.turnServer ?? null);

  mainWindow = createWindow();
  createTray(mainWindow, {
    onLaunchAtLoginToggle: (checked) => {
      setLaunchAtLogin(store, checked);
    },
  });
  enableLaunchAtLogin(store);

  registerAllIPC({
    store,
    webrtc,
    getConnectionStatus,
    onDisconnect,
  });

  initServices();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (mainWindow) mainWindow.show();
});

app.on('before-quit', () => {
  isQuitting = true;
  destroyTray();
  signaling?.disconnect();
});
