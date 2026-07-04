# Macky Host

Macky Clone Host is the host-side Electron desktop app that accepts secure WebRTC connections from a paired mobile app and exposes a local terminal (PTY) over an end-to-end encrypted DataChannel. Terminal data never passes through any server.

## Prerequisites

- **Node.js** 20+
- **Python** 3.x (for building native addons: `node-pty`, `@roamhq/wrtc`)
- **macOS** 13+ or **Windows** 11 for running the app

## Install

```bash
npm install
```

If the install fails on `@roamhq/wrtc` (e.g. `patch-package: command not found`), run:

```bash
npm install --ignore-scripts
```

Then run the app or build as usual. You may need to rebuild native modules for your OS (e.g. `npm rebuild node-pty @roamhq/wrtc`) if you see runtime errors.

## Development

```bash
npm run dev
```

**Offline / no backend:** To run setup and the app without a real signaling server, use:

```bash
MACKY_OFFLINE_DEV=1 npm start
```

This skips the registration API and uses a placeholder token. The app will show the dashboard but won't connect to any server.

This builds main and renderer once, then runs Electron with watch mode for both. The main window loads the built renderer from `dist-renderer/index.html`. For renderer hot-reload you can run the Vite dev server separately and point the app at `http://localhost:5173` when in development (see `src/main/index.ts`).

## Build

```bash
npm run build
```

Builds the main process to `dist-main/` and the renderer to `dist-renderer/`.

## Package (installers)

```bash
npm run dist        # All platforms
npm run dist:mac    # macOS (DMG + zip)
npm run dist:win    # Windows (NSIS + portable)
```

Output goes to the `release/` directory.

## Signaling server URL

By default the app connects to `wss://signaling.yourapp.com`. To override:

- Set the environment variable **`MACKY_SIGNALING_URL`** before starting (e.g. `MACKY_SIGNALING_URL=wss://your-server.com electron .`), or
- Change `DEFAULT_SIGNALING_URL` in `src/shared/constants.ts`.

The backend must expose:

- **WebSocket** at the signaling URL (JWT in `Authorization: Bearer <token>`).
- **HTTP** auth endpoints (same host): `POST /auth/login`, `POST /auth/register` returning `{ token }` or `{ accessToken }` / `{ jwt }`.

## Resources (icons)

Add these under `resources/` for the app and tray:

- `icon.png` – app icon (e.g. 512×512 or 1024×1024)
- `icon.ico` – Windows app icon
- `tray-icon.png` – 16×16, grey (idle)
- `tray-icon-connected.png` – 16×16, green (connected)
- `tray-icon-waiting.png` – 16×16, yellow (pairing request)

If icons are missing, the app still runs; the tray may show an empty or fallback icon.

## Architecture

- **Main process** (Node): PTY (node-pty), WebRTC (@roamhq/wrtc), signaling (ws), auth/store (electron-store), tray, auto-launch.
- **Renderer** (React): Dashboard, pairing, devices, settings; talks to main via `contextBridge` only (`window.electronAPI`).
- **Preload**: Exposes a typed API over IPC; no `nodeIntegration`, `contextIsolation: true`.

Security: JWT and master password hash are stored with electron-store encryption key derived from the machine. PTY runs with the current user; no privilege escalation. Connection requires: valid JWT, device on the allowlist, and correct master password.
