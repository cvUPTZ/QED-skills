import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { WebSocket } from 'ws';
import { createApiApp } from '../server/app.ts';
import { defaultPhonePadHub } from '../server/phonePadHub.ts';
import {
  applyPadEventToSnapshot,
  validateAndNormalizePadEvent,
  type PadRoomSnapshot,
  type PadServerMessage,
} from '../src/lib/phonePadProtocol.ts';

function waitForMessage(
  ws: WebSocket,
  predicate: (msg: PadServerMessage) => boolean,
  timeoutMs = 3000
): Promise<PadServerMessage> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', onMsg);
      reject(new Error('Timed out waiting for WebSocket message.'));
    }, timeoutMs);

    const onMsg = (raw: WebSocket.RawData) => {
      try {
        const msg = JSON.parse(raw.toString('utf8')) as PadServerMessage;
        if (predicate(msg)) {
          clearTimeout(timer);
          ws.off('message', onMsg);
          resolve(msg);
        }
      } catch {
        // ignore
      }
    };
    ws.on('message', onMsg);
  });
}

test('protocol validation clamps coordinates, rejects malformed events, and reducer is idempotent', () => {
  const base: PadRoomSnapshot = {
    roomId: 'room_1234567890abcdef',
    seq: 0,
    paperStyle: 'ruled',
    aspectRatio: 0.75,
    strokes: [],
    phoneConnected: false,
    desktopConnected: false,
    updatedAt: 1000,
    expiresAt: 100000,
  };

  assert.equal(validateAndNormalizePadEvent({ type: 'unknown' }), null);
  assert.equal(
    validateAndNormalizePadEvent({
      type: 'stroke:upsert',
      stroke: { id: 'bad id with spaces', tool: 'pen', color: '#14201A', width: 3, points: [{ x: 0.5, y: 0.5 }] },
    }),
    null
  );

  const normalized = validateAndNormalizePadEvent({
    type: 'stroke:upsert',
    stroke: {
      id: 'stk_abc12345',
      tool: 'pen',
      color: '#14201A',
      width: 4,
      points: [
        { x: -0.5, y: 1.8 },
        { x: 0.5, y: 0.5 },
      ],
    },
  });
  assert.ok(normalized && normalized.type === 'stroke:upsert');
  assert.equal(normalized.stroke.points[0].x, 0);
  assert.equal(normalized.stroke.points[0].y, 1);

  // Applying same upsert twice MUST NOT duplicate the stroke
  const s1 = applyPadEventToSnapshot(base, normalized, 1, 2000);
  const s2 = applyPadEventToSnapshot(s1, normalized, 2, 2100);
  assert.equal(s2.strokes.length, 1);

  // Appending points extends existing stroke cleanly
  const s3 = applyPadEventToSnapshot(
    s2,
    {
      type: 'stroke:append_points',
      strokeId: 'stk_abc12345',
      tool: 'pen',
      color: '#14201A',
      width: 4,
      points: [{ x: 0.7, y: 0.6 }],
    },
    3,
    2200
  );
  assert.equal(s3.strokes[0].points.length, 3);

  // Deleting twice is an idempotent no-op
  const s4 = applyPadEventToSnapshot(s3, { type: 'stroke:delete', strokeId: 'stk_abc12345' }, 4, 2300);
  const s5 = applyPadEventToSnapshot(s4, { type: 'stroke:delete', strokeId: 'stk_abc12345' }, 5, 2400);
  assert.equal(s5.strokes.length, 0);
});

test('real-time Phone Writing Pad streams strokes from phone to desktop over WebSocket + HTTP fallback with secret isolation', async () => {
  const app = createApiApp();
  const server = http.createServer(app);
  const wss = defaultPhonePadHub.attachWebSocketServer(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));

  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const httpBase = `http://127.0.0.1:${addr.port}`;
  const wsBase = `ws://127.0.0.1:${addr.port}`;

  let desktopWs: WebSocket | null = null;
  let phoneWs: WebSocket | null = null;

  try {
    // 1. Desktop creates ephemeral pairing room
    const createRes = await fetch(`${httpBase}/api/pad/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ questionLabel: '4AM · الجذور التربيعية', paperStyle: 'ruled' }),
    });
    assert.equal(createRes.status, 201);
    const { roomId, writeSecret } = (await createRes.json()) as {
      roomId: string;
      writeSecret: string;
    };
    assert.ok(roomId.length >= 16);
    assert.ok(writeSecret.length >= 16);

    // 2. Unauthorized read / write with wrong secret MUST fail with 404
    const badRead = await fetch(`${httpBase}/api/pad/rooms/${roomId}?k=wrong_secret_1234567890`);
    assert.equal(badRead.status, 404);

    // 3. Desktop opens live WebSocket
    desktopWs = new WebSocket(`${wsBase}/ws/pad?room=${roomId}&k=${writeSecret}&role=desktop`);
    const desktopInit = await waitForMessage(desktopWs, (m) => m.type === 'init');
    assert.equal(desktopInit.type, 'init');
    assert.equal(desktopInit.state.questionLabel, '4AM · الجذور التربيعية');
    assert.equal(desktopInit.state.phoneConnected, false);

    // 4. Phone opens WebSocket (zero login) -> Desktop receives live presence update
    const presencePromise = waitForMessage(
      desktopWs,
      (m) => m.type === 'presence' && m.phoneConnected === true
    );
    phoneWs = new WebSocket(`${wsBase}/ws/pad?room=${roomId}&k=${writeSecret}&role=phone`);
    await waitForMessage(phoneWs, (m) => m.type === 'init');
    const presenceMsg = await presencePromise;
    assert.equal(presenceMsg.type, 'presence');
    assert.equal(presenceMsg.phoneConnected, true);

    // 5. Phone streams a live stroke -> Desktop receives it in real time
    const strokeEvtPromise = waitForMessage(
      desktopWs,
      (m) => m.type === 'event' && m.event.type === 'stroke:upsert'
    );
    phoneWs.send(
      JSON.stringify({
        event: {
          type: 'stroke:upsert',
          stroke: {
            id: 'stk_live0001',
            tool: 'pen',
            color: '#164E9F',
            width: 4.2,
            points: [
              { x: 0.2, y: 0.3 },
              { x: 0.4, y: 0.35 },
              { x: 0.6, y: 0.3 },
            ],
          },
        },
      })
    );
    const strokeMsg = await strokeEvtPromise;
    assert.equal(strokeMsg.type, 'event');
    assert.equal(strokeMsg.event.type, 'stroke:upsert');
    assert.equal(strokeMsg.event.stroke.id, 'stk_live0001');

    // 6. HTTP fallback event push ALSO broadcasts to desktop live
    const paperEvtPromise = waitForMessage(
      desktopWs,
      (m) => m.type === 'event' && m.event.type === 'pad:paper'
    );
    const httpPush = await fetch(`${httpBase}/api/pad/rooms/${roomId}/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-pad-key': writeSecret,
      },
      body: JSON.stringify({
        role: 'phone',
        event: { type: 'pad:paper', paperStyle: 'grid' },
      }),
    });
    assert.equal(httpPush.status, 200);
    const paperMsg = await paperEvtPromise;
    assert.equal(paperMsg.type, 'event');
    assert.equal(paperMsg.event.type, 'pad:paper');
    assert.equal(paperMsg.event.paperStyle, 'grid');

    // 7. Snapshot endpoint reflects authoritative state
    const snapRes = await fetch(`${httpBase}/api/pad/rooms/${roomId}?k=${writeSecret}`);
    assert.equal(snapRes.status, 200);
    const snapData = (await snapRes.json()) as { state: PadRoomSnapshot };
    assert.equal(snapData.state.strokes.length, 1);
    assert.equal(snapData.state.paperStyle, 'grid');
  } finally {
    desktopWs?.close();
    phoneWs?.close();
    wss.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
