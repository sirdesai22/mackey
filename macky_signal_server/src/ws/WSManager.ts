import type { WebSocket } from 'ws';
import { randomUUID } from 'node:crypto';
import { WSConnection } from './WSConnection.js';
import type { Room } from '../types/index.js';

export class WSManager {
  private static instance: WSManager | null = null;

  /** code → WSConnection */
  readonly hosts = new Map<string, WSConnection>();
  /** sessionId → WSConnection */
  readonly mobiles = new Map<string, WSConnection>();
  readonly pending = new Map<string, WSConnection>();
  readonly rooms = new Map<string, Room>();

  private constructor() {}

  static getInstance(): WSManager {
    if (!WSManager.instance) {
      WSManager.instance = new WSManager();
    }
    return WSManager.instance;
  }

  createConnection(ws: WebSocket): WSConnection {
    const socketId = randomUUID();
    const conn = new WSConnection(ws, socketId);
    this.pending.set(socketId, conn);
    return conn;
  }

  moveFromPendingToHost(conn: WSConnection, code: string): void {
    this.pending.delete(conn.socketId);
    conn.role = 'host';
    conn.hostCode = code;
    this.hosts.set(code, conn);
  }

  moveFromPendingToMobile(conn: WSConnection, sessionId: string): void {
    this.pending.delete(conn.socketId);
    conn.role = 'mobile';
    conn.sessionId = sessionId;
    this.mobiles.set(sessionId, conn);
  }

  removeConnection(conn: WSConnection): void {
    this.pending.delete(conn.socketId);
    if (conn.hostCode) {
      this.hosts.delete(conn.hostCode);
    }
    if (conn.sessionId) {
      this.mobiles.delete(conn.sessionId);
    }
    for (const [roomId, room] of this.rooms.entries()) {
      if (room.hostCode === conn.hostCode || room.mobileSessionId === conn.sessionId) {
        this.rooms.delete(roomId);
      }
    }
  }

  getRoomByHost(code: string): { roomId: string; room: Room } | null {
    for (const [roomId, room] of this.rooms.entries()) {
      if (room.hostCode === code) return { roomId, room };
    }
    return null;
  }

  getRoomByMobile(sessionId: string): { roomId: string; room: Room } | null {
    for (const [roomId, room] of this.rooms.entries()) {
      if (room.mobileSessionId === sessionId) return { roomId, room };
    }
    return null;
  }

  closeAllConnections(): void {
    const allConns = [
      ...this.hosts.values(),
      ...this.mobiles.values(),
      ...this.pending.values(),
    ];
    for (const conn of allConns) {
      conn.close(1000, 'Server shutting down');
    }
    this.hosts.clear();
    this.mobiles.clear();
    this.pending.clear();
    this.rooms.clear();
  }
}
