import { afterEach, describe, expect, it } from 'vitest';
import { createPeggleRelayServer } from '../../../../server/peggle-relay.mjs';

interface TestClient {
  ws: WebSocket;
  messages: Record<string, unknown>[];
  send(obj: Record<string, unknown>): void;
  waitFor(pred: (m: Record<string, unknown>) => boolean, timeoutMs?: number): Promise<Record<string, unknown>>;
  close(): void;
}

async function openClient(url: string): Promise<TestClient> {
  const ws = new WebSocket(url);
  const messages: Record<string, unknown>[] = [];
  const waiters: Array<{ pred: (m: Record<string, unknown>) => boolean; resolve: (m: Record<string, unknown>) => void }> = [];

  ws.onmessage = (ev) => {
    const m = JSON.parse(String(ev.data)) as Record<string, unknown>;
    messages.push(m);
    for (let i = waiters.length - 1; i >= 0; i--) {
      if (waiters[i].pred(m)) {
        const w = waiters.splice(i, 1)[0];
        w.resolve(m);
      }
    }
  };

  await new Promise<void>((res, rej) => {
    ws.onopen = () => res();
    ws.onerror = (e) => rej(e);
  });

  return {
    ws,
    messages,
    send(obj) {
      ws.send(JSON.stringify(obj));
    },
    waitFor(pred, timeoutMs = 2500) {
      const hit = messages.find(pred);
      if (hit) return Promise.resolve(hit);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Timed out waiting for WS message')), timeoutMs);
        waiters.push({
          pred,
          resolve: (m) => {
            clearTimeout(timer);
            resolve(m);
          },
        });
      });
    },
    close() {
      ws.close();
    },
  };
}

describe('Jungle Bounce WebSocket relay server', () => {
  let activeServer: ReturnType<typeof createPeggleRelayServer> | null = null;

  afterEach(async () => {
    if (activeServer) {
      activeServer.relay.close();
      await new Promise<void>((res) => activeServer!.server.close(() => res()));
      activeServer = null;
    }
  });

  it('coordinates 4-player rooms, simultaneous Sync Fire, hurry auto-fire, and token rejoin', async () => {
    activeServer = createPeggleRelayServer({ hurryMs: 120 });
    await new Promise<void>((res) => activeServer!.server.listen(0, '127.0.0.1', () => res()));
    const addr = activeServer.server.address();
    if (!addr || typeof addr === 'string') throw new Error('No port');
    const httpUrl = `http://127.0.0.1:${addr.port}/api/peggle/health`;
    const wsUrl = `ws://127.0.0.1:${addr.port}/api/peggle`;

    // 1. Health check endpoint
    const health = await fetch(httpUrl);
    expect(health.status).toBe(200);
    const hJson = (await health.json()) as { ok: boolean; rooms: number };
    expect(hJson.ok).toBe(true);
    expect(hJson.rooms).toBe(0);

    // 2. Host creates room, 3 guests join
    const clients = await Promise.all([
      openClient(wsUrl),
      openClient(wsUrl),
      openClient(wsUrl),
      openClient(wsUrl),
    ]);

    clients[0].send({ type: 'create', master: 'monkey', name: 'Host' });
    const hostJoined = await clients[0].waitFor((m) => m.type === 'joined');
    const code = String(hostJoined.code);
    expect(code).toMatch(/^[A-Z2-9]{4}$/);

    const tokens: string[] = [String(hostJoined.token)];
    for (let i = 1; i < 4; i++) {
      clients[i].send({ type: 'join', code, master: ['toucan', 'tortoise', 'frog'][i - 1], name: `Guest${i}` });
      const j = await clients[i].waitFor((m) => m.type === 'joined');
      expect(j.slot).toBe(i);
      tokens.push(String(j.token));
    }

    // 3. Host changes animal & options and launches 4-player match
    clients[0].send({ type: 'set-options', mode: 'online-duel', rhythm: 'sync' });
    clients[0].send({ type: 'start' });
    const starts = await Promise.all(clients.map((c) => c.waitFor((m) => m.type === 'match-start')));
    const seed0 = starts[0].runSeed;
    expect(starts.map((s) => s.yourSlot)).toEqual([0, 1, 2, 3]);
    expect(starts.every((s) => s.runSeed === seed0 && s.playerCount === 4)).toBe(true);

    // 4. All 4 lock in → server fires ONE authoritative volley simultaneously
    const angles = [1.1, 1.4, 1.7, 2.0];
    clients.forEach((c, i) => c.send({ type: 'lock', owner: i, angle: angles[i], locked: true }));
    const fires = await Promise.all(clients.map((c) => c.waitFor((m) => m.type === 'fire' && m.volleySeq === 1)));
    const vSeed = fires[0].volleySeed;
    expect(fires.every((f) => f.volleySeed === vSeed)).toBe(true);
    expect(fires[0].angles).toEqual(angles);

    // 5. Hurry-up timer auto-fires volleySeq 2 when only P1 locks
    clients[0].send({ type: 'lock', owner: 0, angle: 1.5, locked: true });
    const hurryFire = await clients[3].waitFor((m) => m.type === 'fire' && m.volleySeq === 2, 1500);
    expect(hurryFire.volleySeq).toBe(2);

    // 6. Disconnect guest 2 mid-match and rejoin seamlessly with saved token
    clients[2].close();
    const reconn = await openClient(wsUrl);
    reconn.send({ type: 'rejoin', code, token: tokens[2] });
    const rejoined = await reconn.waitFor((m) => m.type === 'joined');
    expect(rejoined.slot).toBe(2);
    expect(rejoined.started).toBe(true);

    reconn.close();
    clients.forEach((c) => c.close());
  });
});
