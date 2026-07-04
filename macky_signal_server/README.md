# Macky Signaling Server

Production-ready WebSocket signaling server for a secure P2P terminal app. This server **only** brokers WebRTC handshakes between a mobile app and a desktop host. Terminal data never passes through—it relays SDP offers/answers, ICE candidates, and auth/pairing messages.

## Tech Stack

- **Runtime:** Node.js 20+ (LTS)
- **Language:** TypeScript (strict mode)
- **HTTP Server:** Fastify 4
- **WebSocket:** @fastify/websocket (ws)
- **Database:** Redis (ioredis)
- **Auth:** JWT (jose) — HS256
- **Password Hashing:** argon2
- **Logging:** pino (built into Fastify)
- **Validation:** zod

---

## Local Development

### Prerequisites

- Node.js 20+
- Redis (local or Docker)

### Setup

```bash
# Install dependencies
npm install

# Copy environment template
cp .env.example .env

# Edit .env with your values (JWT_SECRET must be 32+ chars)
```

### Run

```bash
# Start Redis (if not running)
redis-server

# Development with hot reload
npm run dev
```

Server runs at `http://localhost:3000`.

---

## Docker Compose

```bash
# Build and run
docker compose up --build

# Or in background
docker compose up -d
```

The app listens on port 3000. Redis runs internally on the `redis` service.

---

## Fly.io Deployment

### Prerequisites

- [Fly CLI](https://fly.io/docs/hands-on/install-flyctl/) installed
- Fly.io account

### Deploy

```bash
# Login
fly auth login

# Create app (first time)
fly apps create macky-signaling

# Set secrets
fly secrets set JWT_SECRET="your-32-char-minimum-secret"
fly secrets set REDIS_URL="redis://your-redis-url"

# Deploy
fly deploy
```

### Redis on Fly.io

Use [Upstash Redis](https://upstash.com/) or Fly's [Redis](https://fly.io/docs/reference/redis/) for production. Set `REDIS_URL` in secrets.

---

## HTTP Routes

| Method | Path | Description |
|--------|------|-------------|
| POST | `/auth/signup` | Register new user |
| POST | `/auth/login` | Login, returns JWT |
| GET | `/health` | Health check + connection counts |

### POST /auth/signup

**Body:** `{ email: string, password: string }`

- Password min 8 chars
- Returns `201`: `{ token, userId, email }`

### POST /auth/login

**Body:** `{ email: string, password: string }`

- Returns `200`: `{ token, userId, email }`
- Returns `401`: `{ error: 'invalid-credentials' }`

### GET /health

**Response:**
```json
{
  "status": "ok",
  "uptime": 123.45,
  "connectedHosts": 5,
  "connectedMobiles": 12
}
```

---

## WebSocket Protocol

**Endpoint:** `GET /ws?token=JWT`

Client must pass a valid JWT in the `token` query parameter. Invalid/expired tokens result in close code `4001` with reason `unauthorized`.

### Connection Lifecycle

1. Connect with JWT → added to `pending`
2. Send `register-host` or `register-mobile` within 30s
3. On timeout without register → close `4002` `registration-timeout`
4. On close → cleanup rooms, notify peer if in active session

---

## WebSocket Message Reference

### Host Messages (Electron app → server)

| Type | Payload | Description |
|------|---------|-------------|
| `register-host` | `{ hostId, deviceId, hostname, os }` | Register as host. `hostId` must match JWT `userId`. |
| `heartbeat` | `{}` | Refresh Redis presence TTL. Reply: `heartbeat-ack`. |
| `answer` | `{ sdp, toSessionId }` | Forward SDP answer to mobile. |
| `ice` | `{ candidate, toSessionId }` | Forward ICE candidate to mobile. |
| `pairing-approved` | `{ deviceId, deviceName }` | Approve pairing request. |
| `pairing-denied` | `{ deviceId }` | Deny pairing request. |
| `device-rejected` | `{}` | Reject device that sent last offer. |

### Mobile Messages (React Native app → server)

| Type | Payload | Description |
|------|---------|-------------|
| `register-mobile` | `{ sessionId }` | Register as mobile client. |
| `request-pairing-code` | `{}` | Generate 6-digit code. Reply: `pairing-code` with `code`, `expiresAt`. |
| `submit-pairing-code` | `{ code, deviceId, deviceName }` | Submit code, forward to host. Reply: `pairing-pending` or error. |
| `offer` | `{ sdp, hostId, sessionId }` | Forward SDP offer to host. |
| `ice` | `{ candidate, hostId }` | Forward ICE candidate to host. |
| `check-host-online` | `{ hostId }` | Check if host is online. Reply: `host-status`. |

### Server → Client Messages

| Type | Payload | Recipient |
|------|---------|-----------|
| `registered` | `{ hostId }` or `{ sessionId }` | Sender |
| `heartbeat-ack` | `{}` | Host |
| `pairing-code` | `{ code, expiresAt }` | Mobile |
| `pairing-pending` | `{}` | Mobile |
| `pairing-request` | `{ deviceId, deviceName, fromUserId }` | Host |
| `pairing-approved` | `{ deviceName }` | Mobile |
| `pairing-denied` | `{}` | Mobile |
| `offer` | `{ sdp, fromSessionId, fromUserId }` | Host |
| `answer` | `{ sdp }` | Mobile |
| `ice` | `{ candidate }` | Peer |
| `host-status` | `{ hostId, online, hostname?, os? }` | Mobile |
| `host-disconnected` | `{}` | Mobile |
| `mobile-disconnected` | `{}` | Host |
| `device-rejected` | `{}` | Mobile |
| `error` | `{ code }` | Sender |

### Error Codes

| Code | Description |
|------|-------------|
| `invalid-message` | Malformed or invalid message |
| `unauthorized` | JWT invalid/expired (close) |
| `peer-not-found` | Target session not found |
| `host-offline` | Host not connected |
| `invalid-or-expired-code` | Pairing code invalid/expired |
| `rate-limited` | Too many requests |

---

## Redis Key Schema

| Key | Value | TTL | Description |
|-----|-------|-----|-------------|
| `macky:user:email:{email}` | `{ userId, passwordHash }` | — | User by email |
| `macky:user:id:{userId}` | `{ email }` | — | User by ID |
| `macky:host:online:{hostId}` | `{ hostname, os, connectedAt }` | 86400 | Host presence |
| `macky:pairing:{code}` | `{ userId }` | 300 | Pairing code (5 min) |

---

## Rate Limiting

| Endpoint | Limit |
|----------|-------|
| POST /auth/signup | 5 per IP per hour |
| POST /auth/login | 10 per IP per 15 min |
| WS `offer` | 10 per connection per min |
| WS `submit-pairing-code` | 5 per connection per 5 min |

---

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `PORT` | Yes | Server port (default: 3000) |
| `JWT_SECRET` | Yes | Min 32 chars for HS256 |
| `REDIS_URL` | Yes | Redis connection URL |
| `LOG_LEVEL` | No | trace, debug, info, warn, error |
| `NODE_ENV` | No | development, production |

---

## Graceful Shutdown

On `SIGTERM` or `SIGINT`:

1. Close all WebSocket connections
2. Disconnect Redis
3. `process.exit(0)`

---

## License

MIT
