# Macky

Macky is a secure remote terminal: a desktop host (Electron) and mobile client (React Native / Expo) that connect over WebRTC via a lightweight signaling server. No accounts—connect using a 9-digit code and master password.

## Prerequisites

- **Node.js** 20+
- **Redis** (for the signaling server)
- **Python** 3.x (for building native addons in the Electron app: `node-pty`, `@roamhq/wrtc`)
- **macOS** 13+ or **Windows** 11 for the desktop app
- **Android Studio** or **Xcode** for running the mobile app (Expo dev client with WebRTC)

## Quick start (local)

1. Start **Redis** (e.g. `redis-server` or Docker).
2. Start the **signaling server**.
3. Start the **desktop (Electron)** app and complete setup to get your 9-digit code.
4. Start the **mobile** app, enter the code and master password, and connect.

---

## 1. Signaling server (`macky_signal_server`)

WebSocket server that relays connection setup (codes, SDP, ICE) between desktop and mobile. No terminal data passes through it.

### Setup

```bash
cd macky_signal_server
npm install
```

### Environment

Copy the example env and set at least `REDIS_URL`:

```bash
cp .env.example .env
```

| Variable    | Default              | Description              |
|------------|----------------------|--------------------------|
| `PORT`     | `3000`               | HTTP/WebSocket port      |
| `REDIS_URL`| `redis://localhost:6379` | Redis connection URL |
| `LOG_LEVEL`| `info`               | Log level                |
| `NODE_ENV` | `development`        | Environment              |

### Run

```bash
npm run dev
```

Server listens on `http://0.0.0.0:3000`. WebSocket path is `/ws` (e.g. `ws://localhost:3000/ws`).

---

## 2. Desktop app (`macky_electron`)

Electron host that shows a 9-digit code and accepts one mobile connection at a time. Exposes a local PTY over a WebRTC DataChannel after master-password verification.

### Setup

```bash
cd macky_electron
npm install
```

If install fails on `@roamhq/wrtc` (e.g. patch-package), run:

```bash
npm install --ignore-scripts
```

Rebuild native modules if needed: `npm rebuild node-pty @roamhq/wrtc`.

### Environment

Optional. Defaults point to `ws://localhost:3000` (with `/ws` added by the app).

| Variable              | Default              | Description                    |
|-----------------------|----------------------|--------------------------------|
| `MACKY_SIGNALING_URL` or `SIGNALING_URL` | `ws://localhost:3000` | Signaling WebSocket base URL |

Example `.env`:

```bash
# .env (optional)
MACKY_SIGNALING_URL=ws://localhost:3000
```

### Run

```bash
npm run dev
```

First run: complete setup (set master password). The dashboard then shows your 9-digit code; use it on the mobile app to connect.

---

## 3. Mobile app (`macky_android`)

Expo app with React Native WebRTC. **Expo Go is not supported**; use a dev or production build.

### Setup

```bash
cd macky_android
npm install
```

### Environment

Create `.env` from the example:

```bash
cp .env.example .env
```

| Variable                     | Description |
|-----------------------------|-------------|
| `EXPO_PUBLIC_SIGNALING_URL` | Signaling WebSocket URL. Use `ws://10.0.2.2:3000` for Android emulator (so it reaches host’s `localhost`). Use `ws://YOUR_MACHINE_IP:3000` or a tunnel URL for a physical device. |

Example for **Android emulator** (signaling on host):

```bash
EXPO_PUBLIC_SIGNALING_URL=ws://10.0.2.2:3000
```

Example for **physical device** (same Wi‑Fi; replace with your machine’s IP):

```bash
EXPO_PUBLIC_SIGNALING_URL=ws://192.168.1.100:3000
```

### Run

**Development build (required for WebRTC):**

```bash
# Android
npx expo run:android

# iOS
npx expo run:ios
```

**Metro (after a dev build exists):**

```bash
npm start
```

Then open the app on the device/emulator. Enter the 9-digit code from the desktop, then the master password when prompted.

---

## Running everything locally

**Terminal 1 – Redis (if not already running):**

```bash
redis-server
```

**Terminal 2 – Signaling server:**

```bash
cd macky_signal_server
cp .env.example .env   # set REDIS_URL if needed
npm run dev
```

**Terminal 3 – Desktop:**

```bash
cd macky_electron
npm run dev
```

Complete setup in the app to get your 9-digit code.

**Terminal 4 – Mobile:**

```bash
cd macky_android
cp .env.example .env
# Set EXPO_PUBLIC_SIGNALING_URL (e.g. ws://10.0.2.2:3000 for Android emulator)
npx expo run:android
```

In the mobile app: enter the code → enter master password → connect.

---

## Project layout

| Directory           | Role |
|--------------------|------|
| `macky_signal_server` | WebSocket signaling (codes, SDP/ICE relay). Requires Redis. |
| `macky_electron`   | Desktop host: 9-digit code, master password, PTY over WebRTC. |
| `macky_android`    | Mobile client: code + master password, terminal UI over WebRTC. |

Connection flow: **Mobile** → signaling server → **Desktop**. After the handshake, the terminal stream is peer-to-peer (WebRTC DataChannel).
