import { app, Tray, Menu, nativeImage, BrowserWindow } from 'electron';
import * as path from 'path';

let tray: Tray | null = null;
let lastLaunchAtLogin = true;
let menuBuilder: ((label: string, launchAtLogin: boolean) => void) | null = null;

export type TrayStatus = 'idle' | 'connected' | 'waiting';

const TRAY_ICONS: Record<TrayStatus, string> = {
  idle: 'tray-icon.png',
  connected: 'tray-icon-connected.png',
  waiting: 'tray-icon-waiting.png',
};

function getIconPath(name: string): string {
  const isDev = !app.isPackaged;
  const base = isDev ? path.join(app.getAppPath(), 'resources') : path.join(process.resourcesPath, 'resources');
  return path.join(base, name);
}

export interface TrayOptions {
  onLaunchAtLoginToggle?: (checked: boolean) => void;
}

export function createTray(mainWindow: BrowserWindow | null, options: TrayOptions = {}): Tray {
  const { onLaunchAtLoginToggle } = options;
  const iconPath = getIconPath(TRAY_ICONS.idle);
  const image = nativeImage.createFromPath(iconPath);
  if (image.isEmpty()) {
    // Fallback: create a small empty image so tray still works
    tray = new Tray(nativeImage.createEmpty());
  } else {
    tray = new Tray(image.resize({ width: 16, height: 16 }));
  }

  tray.setToolTip('Macky Host');

  const buildMenu = (statusLabel: string, launchAtLogin: boolean) => {
    const menu = Menu.buildFromTemplate([
      { label: statusLabel, enabled: false },
      { type: 'separator' },
      {
        label: 'Open Dashboard',
        click: () => {
          mainWindow?.show();
          mainWindow?.focus();
        },
      },
      { label: 'Manage Devices', click: () => { mainWindow?.show(); mainWindow?.webContents.send('navigate', '/devices'); } },
      { label: 'Settings', click: () => { mainWindow?.show(); mainWindow?.webContents.send('navigate', '/settings'); } },
      { type: 'separator' },
      {
        label: 'Launch at Login',
        type: 'checkbox',
        checked: launchAtLogin,
        click: (item) => {
          onLaunchAtLoginToggle?.(item.checked);
          mainWindow?.webContents.send('toggle-launch-at-login', item.checked);
        },
      },
      { type: 'separator' },
      { label: 'Quit', role: 'quit' },
    ]);
    tray?.setContextMenu(menu);
  };

  buildMenu('Idle — Waiting for connection', true);

  tray.on('click', () => {
    if (mainWindow) {
      if (mainWindow.isVisible()) mainWindow.hide();
      else mainWindow.show();
    }
  });

  menuBuilder = buildMenu;
  return tray;
}

export function updateTrayStatus(
  status: TrayStatus,
  statusLabel: string,
  launchAtLogin?: boolean
): void {
  if (!tray) return;
  if (launchAtLogin !== undefined) lastLaunchAtLogin = launchAtLogin;
  const iconPath = getIconPath(TRAY_ICONS[status]);
  const img = nativeImage.createFromPath(iconPath);
  if (!img.isEmpty()) tray.setImage(img.resize({ width: 16, height: 16 }));
  tray.setToolTip(statusLabel);
  menuBuilder?.(statusLabel, lastLaunchAtLogin);
}

export function getTray(): Tray | null {
  return tray;
}

export function destroyTray(): void {
  if (tray) {
    tray.destroy();
    tray = null;
  }
}
