import { EventEmitter } from 'events';
import type { IPty } from 'node-pty';
// @ts-expect-error no types
import * as pty from 'node-pty';
import * as os from 'os';
import * as path from 'path';
import { detectShell, type DetectedShell } from './ShellDetector';

export interface PTYServiceOptions {
  shellPreference: 'auto' | 'bash' | 'zsh' | 'powershell' | 'custom';
  shellCustomPath?: string;
}

export interface PTYServiceEvents {
  data: (chunk: string) => void;
  exit: (code: number | null, signal?: number) => void;
}

export class PTYService extends EventEmitter {
  private pty: IPty | null = null;
  private options: PTYServiceOptions;

  constructor(options: PTYServiceOptions) {
    super();
    this.options = options;
  }

  spawn(cols: number, rows: number): void {
    if (this.pty) {
      this.pty.kill();
      this.pty = null;
    }
    const shell = detectShell(this.options.shellPreference, this.options.shellCustomPath);
    const cwd = os.homedir();
    const env = { ...process.env, TERM: 'xterm-256color', COLORTERM: 'truecolor' };

    this.pty = pty.spawn(shell.path, shell.args, {
      name: 'xterm-256color',
      cols,
      rows,
      cwd,
      env,
    });

    this.pty.onData((data: string) => this.emit('data', data));
    this.pty.onExit(({ exitCode, signal }) => this.emit('exit', exitCode, signal));
  }

  write(data: string): void {
    if (this.pty) this.pty.write(data);
  }

  resize(cols: number, rows: number): void {
    if (this.pty) this.pty.resize(cols, rows);
  }

  kill(): void {
    if (this.pty) {
      this.pty.kill();
      this.pty = null;
    }
  }

  get isActive(): boolean {
    return this.pty != null;
  }
}
