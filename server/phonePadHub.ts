import crypto from 'node:crypto';
import type { IncomingMessage, Server as HttpServer } from 'node:http';
import type { Response as ExpressResponse } from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import {
  applyPadEventToSnapshot,
  isValidPadRoomId,
  isValidPadSecret,
  validateAndNormalizePadEvent,
  type PadClientEvent,
  type PadRoomSnapshot,
  type PadServerMessage,
} from '../src/lib/phonePadProtocol.js';

const ROOM_TTL_MS = 45 * 60 * 1000; // 45 minutes
const MAX_ACTIVE_ROOMS = 500;
const MAX_EVENTS_HISTORY = 800;

interface StoredPadEvent {
  seq: number;
  event: PadClientEvent;
  updatedAt: number;
}

interface InternalPadRoom {
  roomId: string;
  writeSecret: string;
  snapshot: PadRoomSnapshot;
  eventLog: StoredPadEvent[];
  wsDesktop: Set<WebSocket>;
  wsPhone: Set<WebSocket>;
  sseClients: Set<ExpressResponse>;
  lastPhonePollAt: number;
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export class PhonePadHub {
  private readonly rooms = new Map<string, InternalPadRoom>();

  private pruneExpired(now = Date.now()): void {
    for (const [id, room] of this.rooms.entries()) {
      if (now > room.snapshot.expiresAt) {
        this.closeRoomSockets(room);
        this.rooms.delete(id);
      }
    }
    if (this.rooms.size > MAX_ACTIVE_ROOMS) {
      const oldest = Array.from(this.rooms.values()).sort(
        (a, b) => a.snapshot.updatedAt - b.snapshot.updatedAt
      );
      const excess = this.rooms.size - MAX_ACTIVE_ROOMS;
      for (let i = 0; i < excess; i++) {
        this.closeRoomSockets(oldest[i]);
        this.rooms.delete(oldest[i].roomId);
      }
    }
  }

  private closeRoomSockets(room: InternalPadRoom): void {
    for (const ws of room.wsDesktop) {
      try {
        ws.close(1000, 'room_expired');
      } catch {
        // ignore
      }
    }
    for (const ws of room.wsPhone) {
      try {
        ws.close(1000, 'room_expired');
      } catch {
        // ignore
      }
    }
    for (const res of room.sseClients) {
      try {
        res.end();
      } catch {
        // ignore
      }
    }
  }

  private getAuthorizedRoom(roomId: string, secret: string): InternalPadRoom | null {
    if (!isValidPadRoomId(roomId) || !isValidPadSecret(secret)) return null;
    this.pruneExpired();
    const room = this.rooms.get(roomId);
    if (!room) return null;
    if (!timingSafeEqualStr(room.writeSecret, secret)) return null;
    return room;
  }

  private refreshPresence(room: InternalPadRoom, now = Date.now()): boolean {
    const phoneViaWs = room.wsPhone.size > 0;
    const phoneViaHttp = now - room.lastPhonePollAt < 12_000;
    const nextPhone = phoneViaWs || phoneViaHttp;
    const nextDesktop = room.wsDesktop.size > 0 || room.sseClients.size > 0;
    const changed =
      room.snapshot.phoneConnected !== nextPhone ||
      room.snapshot.desktopConnected !== nextDesktop;
    room.snapshot = {
      ...room.snapshot,
      phoneConnected: nextPhone,
      desktopConnected: nextDesktop,
    };
    return changed;
  }

  private broadcast(room: InternalPadRoom, message: PadServerMessage, excludeWs?: WebSocket): void {
    const raw = JSON.stringify(message);
    for (const ws of room.wsDesktop) {
      if (ws === excludeWs) continue;
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(raw);
        } catch {
          // ignore closed socket
        }
      }
    }
    for (const ws of room.wsPhone) {
      if (ws === excludeWs) continue;
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(raw);
        } catch {
          // ignore closed socket
        }
      }
    }
    const sseFrame = `data: ${raw}\n\n`;
    for (const res of room.sseClients) {
      try {
        res.write(sseFrame);
      } catch {
        room.sseClients.delete(res);
      }
    }
  }

  public createRoom(params?: {
    questionLabel?: string;
    paperStyle?: 'ruled' | 'grid' | 'blank';
  }): { roomId: string; writeSecret: string; state: PadRoomSnapshot } {
    this.pruneExpired();
    const now = Date.now();
    const roomId = crypto.randomBytes(16).toString('base64url');
    const writeSecret = crypto.randomBytes(18).toString('base64url');
    const cleanLabel =
      typeof params?.questionLabel === 'string'
        ? params.questionLabel.trim().slice(0, 140)
        : undefined;
    const paperStyle =
      params?.paperStyle === 'grid' || params?.paperStyle === 'blank' ? params.paperStyle : 'ruled';

    const snapshot: PadRoomSnapshot = {
      roomId,
      seq: 0,
      ...(cleanLabel ? { questionLabel: cleanLabel } : {}),
      paperStyle,
      aspectRatio: 0.75,
      strokes: [],
      phoneConnected: false,
      desktopConnected: false,
      updatedAt: now,
      expiresAt: now + ROOM_TTL_MS,
    };

    this.rooms.set(roomId, {
      roomId,
      writeSecret,
      snapshot,
      eventLog: [],
      wsDesktop: new Set(),
      wsPhone: new Set(),
      sseClients: new Set(),
      lastPhonePollAt: 0,
    });

    return { roomId, writeSecret, state: snapshot };
  }

  public getRoomSnapshot(
    roomId: string,
    secret: string,
    opts?: { role?: 'phone' | 'desktop'; sinceSeq?: number }
  ): { state: PadRoomSnapshot; events?: StoredPadEvent[] } | null {
    const room = this.getAuthorizedRoom(roomId, secret);
    if (!room) return null;
    const now = Date.now();
    room.snapshot.expiresAt = now + ROOM_TTL_MS;
    if (opts?.role === 'phone') {
      room.lastPhonePollAt = now;
      if (this.refreshPresence(room, now)) {
        this.broadcast(room, {
          type: 'presence',
          phoneConnected: room.snapshot.phoneConnected,
          desktopConnected: room.snapshot.desktopConnected,
        });
      }
    } else {
      this.refreshPresence(room, now);
    }

    if (typeof opts?.sinceSeq === 'number' && Number.isFinite(opts.sinceSeq)) {
      const delta = room.eventLog.filter((e) => e.seq > opts.sinceSeq!);
      return { state: room.snapshot, events: delta };
    }
    return { state: room.snapshot };
  }

  public applyEvent(
    roomId: string,
    secret: string,
    rawEvent: unknown,
    opts?: { role?: 'phone' | 'desktop'; excludeWs?: WebSocket }
  ): { ok: true; seq: number; state: PadRoomSnapshot } | { ok: false; status: number; error: string } {
    const room = this.getAuthorizedRoom(roomId, secret);
    if (!room) {
      return { ok: false, status: 404, error: 'غرفة الكتابة غير موجودة أو انتهت صلاحيتها.' };
    }
    const event = validateAndNormalizePadEvent(rawEvent);
    if (!event) {
      return { ok: false, status: 400, error: 'بيانات الرسم غير صالحة.' };
    }

    const now = Date.now();
    if (opts?.role === 'phone') {
      room.lastPhonePollAt = now;
    }

    const nextSeq = room.snapshot.seq + 1;
    room.snapshot = applyPadEventToSnapshot(room.snapshot, event, nextSeq, now);
    room.snapshot.expiresAt = now + ROOM_TTL_MS;
    const presenceChanged = this.refreshPresence(room, now);

    room.eventLog.push({ seq: nextSeq, event, updatedAt: now });
    if (room.eventLog.length > MAX_EVENTS_HISTORY) {
      room.eventLog.splice(0, room.eventLog.length - MAX_EVENTS_HISTORY);
    }

    this.broadcast(
      room,
      { type: 'event', seq: nextSeq, event, updatedAt: now },
      opts?.excludeWs
    );
    if (presenceChanged) {
      this.broadcast(room, {
        type: 'presence',
        phoneConnected: room.snapshot.phoneConnected,
        desktopConnected: room.snapshot.desktopConnected,
      });
    }

    return { ok: true, seq: nextSeq, state: room.snapshot };
  }

  public subscribeSse(roomId: string, secret: string, res: ExpressResponse): boolean {
    const room = this.getAuthorizedRoom(roomId, secret);
    if (!room) return false;

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    room.sseClients.add(res);
    this.refreshPresence(room);

    const initMsg: PadServerMessage = { type: 'init', state: room.snapshot };
    res.write(`data: ${JSON.stringify(initMsg)}\n\n`);

    const keepalive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepalive);
        room.sseClients.delete(res);
      }
    }, 20_000);

    res.on('close', () => {
      clearInterval(keepalive);
      room.sseClients.delete(res);
      if (this.refreshPresence(room)) {
        this.broadcast(room, {
          type: 'presence',
          phoneConnected: room.snapshot.phoneConnected,
          desktopConnected: room.snapshot.desktopConnected,
        });
      }
    });

    return true;
  }

  public attachWebSocketServer(httpServer: HttpServer): WebSocketServer {
    const wss = new WebSocketServer({ noServer: true, maxPayload: 128 * 1024 });

    httpServer.on('upgrade', (req: IncomingMessage, socket, head) => {
      try {
        const parsed = new URL(req.url || '/', 'http://localhost');
        if (parsed.pathname !== '/ws/pad') {
          return;
        }
        const roomId = parsed.searchParams.get('room') || '';
        const secret = parsed.searchParams.get('k') || '';
        const role = parsed.searchParams.get('role') === 'phone' ? 'phone' : 'desktop';

        const room = this.getAuthorizedRoom(roomId, secret);
        if (!room) {
          socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
          socket.destroy();
          return;
        }

        wss.handleUpgrade(req, socket, head, (ws) => {
          this.handleSocketConnection(room, role, ws);
        });
      } catch {
        socket.destroy();
      }
    });

    return wss;
  }

  private handleSocketConnection(
    room: InternalPadRoom,
    role: 'phone' | 'desktop',
    ws: WebSocket
  ): void {
    const bucket = role === 'phone' ? room.wsPhone : room.wsDesktop;
    bucket.add(ws);
    if (role === 'phone') {
      room.lastPhonePollAt = Date.now();
    }
    this.refreshPresence(room);

    // Send authoritative init snapshot immediately
    const initMsg: PadServerMessage = { type: 'init', state: room.snapshot };
    ws.send(JSON.stringify(initMsg));

    // Notify peer about live presence
    this.broadcast(
      room,
      {
        type: 'presence',
        phoneConnected: room.snapshot.phoneConnected,
        desktopConnected: room.snapshot.desktopConnected,
      },
      ws
    );

    ws.on('message', (rawBuf) => {
      try {
        const text = typeof rawBuf === 'string' ? rawBuf : rawBuf.toString('utf8');
        const parsed = JSON.parse(text) as { event?: unknown; type?: string };
        if (parsed?.type === 'ping') {
          if (role === 'phone') room.lastPhonePollAt = Date.now();
          ws.send(JSON.stringify({ type: 'pong' }));
          return;
        }
        const eventPayload = parsed && 'event' in parsed ? parsed.event : parsed;
        const result = this.applyEvent(room.roomId, room.writeSecret, eventPayload, {
          role,
          excludeWs: ws,
        });
        if (!result.ok) {
          ws.send(JSON.stringify({ type: 'error', error: result.error }));
        }
      } catch {
        ws.send(JSON.stringify({ type: 'error', error: 'صيغة الرسالة غير صالحة.' }));
      }
    });

    ws.on('close', () => {
      bucket.delete(ws);
      if (role === 'phone' && room.wsPhone.size === 0) {
        room.lastPhonePollAt = 0;
      }
      if (this.refreshPresence(room)) {
        this.broadcast(room, {
          type: 'presence',
          phoneConnected: room.snapshot.phoneConnected,
          desktopConnected: room.snapshot.desktopConnected,
        });
      }
    });
  }
}

export const defaultPhonePadHub = new PhonePadHub();
