import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

export type ShellKind = 'zsh' | 'bash' | 'powershell' | 'cmd';

export interface DetectedShell {
  path: string;
  kind: ShellKind;
  args: string[];
}

export function detectShell(
  preference: 'auto' | 'bash' | 'zsh' | 'powershell' | 'custom',
  customPath?: string
): DetectedShell {
  const plat = process.platform;

  if (preference === 'custom' && customPath) {
    return {
      path: customPath,
      kind: plat === 'win32' ? 'powershell' : 'bash',
      args: [],
    };
  }

  if (plat === 'win32') {
    if (preference === 'powershell' || preference === 'auto') {
      const ps = process.env.SystemRoot
        ? path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
        : 'powershell.exe';
      return { path: ps, kind: 'powershell', args: ['-NoLogo', '-NoProfile'] };
    }
    const cmd = process.env.comspec || 'cmd.exe';
    return { path: cmd, kind: 'cmd', args: [] };
  }

  // macOS / Linux
  const home = os.homedir();
  if (preference === 'zsh') {
    return { path: '/bin/zsh', kind: 'zsh', args: [] };
  }
  if (preference === 'bash') {
    return { path: '/bin/bash', kind: 'bash', args: [] };
  }
  // auto: prefer zsh, fallback bash
  try {
    const zsh = '/bin/zsh';
    fs.accessSync(zsh);
    return { path: zsh, kind: 'zsh', args: [] };
  } catch {
    return { path: '/bin/bash', kind: 'bash', args: [] };
  }
}
