// PTY resize/kill are handled inside WebRTCService (resize via DataChannel messages).
// This file can hold any direct PTY IPC if needed (e.g. force kill from renderer).
export function registerPtyIPC(): void {
  // No direct PTY IPC required; resize/kill go through WebRTC/DataChannel.
}
