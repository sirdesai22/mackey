// eslint-disable-next-line @typescript-eslint/no-require-imports
const AutoLaunch = require('electron-auto-launch') as { new (opts: { name: string; isHidden?: boolean }): { enable: () => Promise<void>; disable: () => Promise<void>; isEnabled: () => Promise<boolean> } };
import type { ElectronStoreInstance } from './store/ElectronStore';

const appName = 'Macky Host';

function getLauncher() {
  return new AutoLaunch({ name: appName, isHidden: true });
}

export function enableLaunchAtLogin(store: ElectronStoreInstance): void {
  const launchAtLogin = store.get('settings.launchAtLogin', true);
  const launcher = getLauncher();
  launcher.isEnabled().then((enabled) => {
    if (launchAtLogin && !enabled) launcher.enable();
    if (!launchAtLogin && enabled) launcher.disable();
  });
}

export function setLaunchAtLogin(store: ElectronStoreInstance, enable: boolean): void {
  store.set('settings.launchAtLogin', enable);
  const launcher = getLauncher();
  if (enable) launcher.enable();
  else launcher.disable();
}
