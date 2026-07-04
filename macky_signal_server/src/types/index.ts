import { z } from 'zod';

// ─── Redis Stored Data ───────────────────────────────────────────────────────
export interface HostCodeData {
  deviceId: string;
  hostname: string;
  os: string;
  connectedAt: string;
}

// ─── WS Message Schemas (Zod) ─────────────────────────────────────────────────

// Host messages (desktop → server)
export const RegisterHostSchema = z.object({
  type: z.literal('register-host'),
  code: z.string().regex(/^\d{9}$/, 'Code must be exactly 9 digits'),
  deviceId: z.string().min(1),
  hostname: z.string().min(1),
  os: z.string().min(1),
});

export const HeartbeatSchema = z.object({
  type: z.literal('heartbeat'),
});

export const AnswerSchema = z.object({
  type: z.literal('answer'),
  sdp: z.unknown(),
  toSessionId: z.string().min(1),
});

export const IceToSessionSchema = z.object({
  type: z.literal('ice'),
  candidate: z.unknown(),
  toSessionId: z.string().min(1),
});

// Mobile messages (mobile → server)
export const ConnectRequestSchema = z.object({
  type: z.literal('connect-request'),
  code: z.string().regex(/^\d{9}$/, 'Code must be exactly 9 digits'),
  sessionId: z.string().min(1),
});

export const OfferSchema = z.object({
  type: z.literal('offer'),
  sdp: z.unknown(),
  targetCode: z.string().regex(/^\d{9}$/),
  sessionId: z.string().min(1),
});

export const IceToHostSchema = z.object({
  type: z.literal('ice'),
  candidate: z.unknown(),
  targetCode: z.string().regex(/^\d{9}$/),
});

// Union of all incoming message types
export const HostMessageSchema = z.discriminatedUnion('type', [
  RegisterHostSchema,
  HeartbeatSchema,
  AnswerSchema,
  IceToSessionSchema,
]);

export const MobileMessageSchema = z.discriminatedUnion('type', [
  ConnectRequestSchema,
  OfferSchema,
  IceToHostSchema,
]);

// ─── Room Types ──────────────────────────────────────────────────────────────
export interface Room {
  hostCode: string;
  mobileSessionId: string;
}

export type ConnectionRole = 'host' | 'mobile' | 'pending';
