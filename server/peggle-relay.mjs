/**
 * Zero-dependency WebSocket room relay for Jungle Bounce (/peggle).
 * Built purely with Node 22 built-ins (node:http, node:crypto, node:url).
 *
 * Usage on Tom's server:
 *   Option A (standalone behind Caddy):
 *     PEGGLE_PORT=8787 node server/peggle-relay.mjs
 *
 *   Option B (attach directly inside existing /opt/livesync/api/ Node HTTP server):
 *     import { attachPeggleRelay } from './peggle-relay.mjs';
 *     attachPeggleRelay(server);
 */
import crypto from 'node:crypto';
import http from 'node:http';
import { pathToFileURL } from 'node:url';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_PAYLOAD_BYTES = 64 * 1024;
const ROOM_EMPTY_TTL_MS = 15 * 60 * 1000;
const PING_INTERVAL_MS = 25_000;
const DEFAULT_ANIMALS = ['monkey', 'toucan', 'tortoise', 'frog'];

function randomCode(rooms) {
  for (let tries = 0; tries < 200; tries++) {
    let out = '';
    for (let i = 0; i < 4; i++) {
      out += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
    }
    if (!rooms.has(out)) return out;
  }
  return crypto.randomBytes(2).toString('hex').toUpperCase();
}

function randomToken() {
  return crypto.randomBytes(16).toString('hex');
}

function encodeWsFrame(opcode, payloadBuf) {
  const len = payloadBuf.length;
  let header;
  if (len < 126) {
    header = Buffer.allocUnsafe(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.allocUnsafe(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.allocUnsafe(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payloadBuf]);
}

function createWsConnection(socket, onMessage, onClose) {
  socket.setNoDelay(true);
  let buf = Buffer.alloc(0);
  let closed = false;
  let alive = true;
  let fragOpcode = 0;
  let fragChunks = [];

  const sendRaw = (opcode, data) => {
    if (closed || socket.destroyed || !socket.writable) return;
    try {
      socket.write(encodeWsFrame(opcode, data));
    } catch {
      cleanup();
    }
  };

  const cleanup = () => {
    if (closed) return;
    closed = true;
    try {
      socket.destroy();
    } catch {
      // ignore
    }
    onClose();
  };

  const closeWithCode = (code = 1000) => {
    if (closed) return;
    const body = Buffer.allocUnsafe(2);
    body.writeUInt16BE(code, 0);
    sendRaw(0x8, body);
    cleanup();
  };

  socket.on('data', (chunk) => {
    if (closed) return;
    buf = buf.length === 0 ? chunk : Buffer.concat([buf, chunk]);
    if (buf.length > MAX_PAYLOAD_BYTES * 2) {
      closeWithCode(1009);
      return;
    }

    while (buf.length >= 2) {
      const b0 = buf[0];
      const b1 = buf[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (!masked) {
        closeWithCode(1002);
        return;
      }

      if (payloadLen === 126) {
        if (buf.length < 4) return;
        payloadLen = buf.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (buf.length < 10) return;
        const bigLen = buf.readBigUInt64BE(2);
        if (bigLen > BigInt(MAX_PAYLOAD_BYTES)) {
          closeWithCode(1009);
          return;
        }
        payloadLen = Number(bigLen);
        offset = 10;
      }

      if (payloadLen > MAX_PAYLOAD_BYTES) {
        closeWithCode(1009);
        return;
      }
      if (buf.length < offset + 4 + payloadLen) return;

      const maskKey = buf.subarray(offset, offset + 4);
      const maskedBody = buf.subarray(offset + 4, offset + 4 + payloadLen);
      const payload = Buffer.allocUnsafe(payloadLen);
      for (let i = 0; i < payloadLen; i++) {
        payload[i] = maskedBody[i] ^ maskKey[i & 3];
      }
      buf = buf.subarray(offset + 4 + payloadLen);

      if (opcode === 0x8) {
        closeWithCode(1000);
        return;
      }
      if (opcode === 0x9) {
        alive = true;
        sendRaw(0xA, payload);
        continue;
      }
      if (opcode === 0xA) {
        alive = true;
        continue;
      }

      if (opcode === 0x1 || opcode === 0x0) {
        if (opcode === 0x1) {
          fragOpcode = 0x1;
          fragChunks = [payload];
        } else if (fragOpcode === 0x1) {
          fragChunks.push(payload);
        }
        if (fin && fragOpcode === 0x1) {
          const full = fragChunks.length === 1 ? fragChunks[0] : Buffer.concat(fragChunks);
          fragOpcode = 0;
          fragChunks = [];
          if (full.length > MAX_PAYLOAD_BYTES) {
            closeWithCode(1009);
            return;
          }
          onMessage(full.toString('utf8'));
        }
      }
    }
  });

  socket.on('error', cleanup);
  socket.on('close', cleanup);
  socket.on('end', cleanup);

  return {
    sendJson(obj) {
      sendRaw(0x1, Buffer.from(JSON.stringify(obj), 'utf8'));
    },
    ping() {
      if (!alive) {
        cleanup();
        return;
      }
      alive = false;
      sendRaw(0x9, Buffer.alloc(0));
    },
    isOpen() {
      return !closed && !socket.destroyed && socket.writable;
    },
    close() {
      closeWithCode(1000);
    },
  };
}

function clampAngle(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return Math.PI / 2;
  return Math.max(0.16, Math.min(Math.PI - 0.16, n));
}

function sanitizeName(raw) {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n\t<>]/g, '').trim().slice(0, 18);
}

/**
 * Attaches the Jungle Bounce WebSocket relay onto an existing Node http.Server.
 * Handles WebSocket upgrades on `wsPath` (default `/api/peggle`) and health
 * checks via `handleHttp(req, res)`.
 */
export function attachPeggleRelay(server, opts = {}) {
  const wsPath = opts.wsPath || '/api/peggle';
  const healthPath = opts.healthPath || '/api/peggle/health';
  const hurryMs = typeof opts.hurryMs === 'number' ? opts.hurryMs : 3000;
  const startedAt = Date.now();

  const rooms = new Map();
  const clients = new Set();

  function makeSeat(slot) {
    return {
      slot,
      occupied: false,
      connected: false,
      isAi: false,
      token: null,
      conn: null,
      master: DEFAULT_ANIMALS[slot] || 'monkey',
      name: '',
      pingMs: null,
      angle: Math.PI / 2,
      locked: false,
      ballsLeft: 10,
    };
  }

  function makeRoom(code) {
    return {
      code,
      hostSlot: 0,
      mode: 'online-duel',
      rhythm: 'sync',
      started: false,
      volleySeq: 0,
      hurryTimer: null,
      hurryEndsAt: 0,
      emptyAt: null,
      seats: [makeSeat(0), makeSeat(1), makeSeat(2), makeSeat(3)],
    };
  }

  function publicRoster(room) {
    return room.seats.map((s) => ({
      slot: s.slot,
      occupied: s.occupied,
      connected: s.connected,
      isAi: s.isAi,
      master: s.master,
      name: s.name || (s.isAi ? `CPU ${s.slot + 1}` : `Player ${s.slot + 1}`),
      pingMs: s.pingMs,
    }));
  }

  function broadcast(room, obj, exceptConn = null) {
    for (const s of room.seats) {
      if (s.conn && s.conn.isOpen() && s.conn !== exceptConn) {
        s.conn.sendJson(obj);
      }
    }
  }

  function sendRoster(room) {
    broadcast(room, {
      type: 'roster',
      code: room.code,
      hostSlot: room.hostSlot,
      roster: publicRoster(room),
      mode: room.mode,
      rhythm: room.rhythm,
    });
  }

  function clearHurry(room) {
    if (room.hurryTimer) {
      clearTimeout(room.hurryTimer);
      room.hurryTimer = null;
    }
    room.hurryEndsAt = 0;
  }

  function activeMatchSeats(room) {
    return room.seats.filter((s) => (s.occupied || s.isAi));
  }

  function triggerVolley(room) {
    clearHurry(room);
    const active = activeMatchSeats(room);
    if (active.length === 0) return;
    room.volleySeq += 1;
    const volleySeed = crypto.randomInt(1, 0x7fffffff);
    const angles = active.map((s) => s.angle);
    for (const s of active) {
      s.locked = false;
    }
    broadcast(room, {
      type: 'fire',
      angles,
      volleySeed,
      volleySeq: room.volleySeq,
    });
  }

  function maybeFireOrStartHurry(room) {
    if (!room.started || room.rhythm !== 'sync') return;
    const active = activeMatchSeats(room).filter((s) => s.ballsLeft > 0);
    if (active.length === 0) return;
    const lockedCount = active.filter((s) => s.locked).length;
    if (lockedCount === 0) {
      clearHurry(room);
      return;
    }
    if (lockedCount >= active.length) {
      triggerVolley(room);
      return;
    }
    if (!room.hurryTimer) {
      room.hurryEndsAt = Date.now() + hurryMs;
      room.hurryTimer = setTimeout(() => {
        room.hurryTimer = null;
        if (room.started && room.rhythm === 'sync') {
          triggerVolley(room);
        }
      }, hurryMs);
      if (typeof room.hurryTimer.unref === 'function') room.hurryTimer.unref();
    }
  }

  function detachFromRoom(client) {
    const { room } = client;
    if (!room) return;
    const seat = room.seats[client.slot];
    if (seat && seat.conn === client.conn) {
      seat.conn = null;
      seat.connected = false;
      seat.pingMs = null;
      if (!room.started) {
        seat.occupied = false;
        seat.token = null;
        seat.name = '';
        if (room.hostSlot === seat.slot) {
          const nextHost = room.seats.find((s) => s.connected);
          if (nextHost) room.hostSlot = nextHost.slot;
        }
      }
      sendRoster(room);
    }
    const anyConnected = room.seats.some((s) => s.connected);
    if (!anyConnected) {
      clearHurry(room);
      room.emptyAt = Date.now();
    }
    client.room = null;
    client.slot = -1;
  }

  function canControlOwner(room, client, owner) {
    if (owner === client.slot) return true;
    // Host may steer AI seats during online matches
    if (client.slot === room.hostSlot && room.seats[owner]?.isAi) return true;
    return false;
  }

  function handleMessage(client, raw) {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      client.conn.sendJson({ type: 'error', code: 'bad-json', message: 'Invalid message format.' });
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'ping') {
      client.conn.sendJson({ type: 'pong', t: msg.t });
      return;
    }

    if (msg.type === 'create') {
      detachFromRoom(client);
      const code = randomCode(rooms);
      const room = makeRoom(code);
      const seat = room.seats[0];
      seat.occupied = true;
      seat.connected = true;
      seat.isAi = false;
      seat.token = randomToken();
      seat.conn = client.conn;
      seat.master = typeof msg.master === 'string' ? msg.master : DEFAULT_ANIMALS[0];
      seat.name = sanitizeName(msg.name);
      room.hostSlot = 0;
      rooms.set(code, room);
      client.room = room;
      client.slot = 0;
      client.conn.sendJson({
        type: 'joined',
        code,
        token: seat.token,
        slot: 0,
        hostSlot: 0,
        roster: publicRoster(room),
        mode: room.mode,
        rhythm: room.rhythm,
        started: false,
      });
      return;
    }

    if (msg.type === 'join') {
      const code = String(msg.code || '').trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        client.conn.sendJson({ type: 'error', code: 'not-found', message: `Room ${code || '????'} was not found.` });
        return;
      }
      if (room.started) {
        client.conn.sendJson({ type: 'error', code: 'started', message: 'That match already started.' });
        return;
      }
      const open = room.seats.find((s) => !s.occupied && !s.isAi) || room.seats.find((s) => !s.occupied);
      if (!open) {
        client.conn.sendJson({ type: 'error', code: 'full', message: 'That room is full (4/4 players).' });
        return;
      }
      detachFromRoom(client);
      open.occupied = true;
      open.connected = true;
      open.isAi = false;
      open.token = randomToken();
      open.conn = client.conn;
      open.master = typeof msg.master === 'string' ? msg.master : DEFAULT_ANIMALS[open.slot];
      open.name = sanitizeName(msg.name);
      room.emptyAt = null;
      client.room = room;
      client.slot = open.slot;
      client.conn.sendJson({
        type: 'joined',
        code: room.code,
        token: open.token,
        slot: open.slot,
        hostSlot: room.hostSlot,
        roster: publicRoster(room),
        mode: room.mode,
        rhythm: room.rhythm,
        started: room.started,
      });
      sendRoster(room);
      return;
    }

    if (msg.type === 'rejoin') {
      const code = String(msg.code || '').trim().toUpperCase();
      const token = String(msg.token || '');
      const room = rooms.get(code);
      if (!room || !token) {
        client.conn.sendJson({ type: 'error', code: 'rejoin-failed', message: 'Could not rejoin that room.' });
        return;
      }
      const seat = room.seats.find((s) => s.token === token);
      if (!seat) {
        client.conn.sendJson({ type: 'error', code: 'rejoin-failed', message: 'Session expired.' });
        return;
      }
      detachFromRoom(client);
      if (seat.conn && seat.conn !== client.conn) {
        seat.conn.close();
      }
      seat.occupied = true;
      seat.connected = true;
      seat.conn = client.conn;
      room.emptyAt = null;
      client.room = room;
      client.slot = seat.slot;
      client.conn.sendJson({
        type: 'joined',
        code: room.code,
        token: seat.token,
        slot: seat.slot,
        hostSlot: room.hostSlot,
        roster: publicRoster(room),
        mode: room.mode,
        rhythm: room.rhythm,
        started: room.started,
      });
      sendRoster(room);
      return;
    }

    const room = client.room;
    if (!room) return;
    const seat = room.seats[client.slot];
    if (!seat) return;

    if (msg.type === 'set-master' && typeof msg.master === 'string') {
      seat.master = msg.master;
      sendRoster(room);
    } else if (msg.type === 'set-options' && client.slot === room.hostSlot) {
      if (msg.mode === 'online-duel' || msg.mode === 'online-coop') room.mode = msg.mode;
      if (msg.rhythm === 'sync' || msg.rhythm === 'free') room.rhythm = msg.rhythm;
      sendRoster(room);
    } else if (msg.type === 'toggle-ai' && client.slot === room.hostSlot && !room.started) {
      const target = room.seats[Number(msg.slot)];
      if (target && !target.occupied) {
        target.isAi = !target.isAi;
        sendRoster(room);
      }
    } else if (msg.type === 'start' && client.slot === room.hostSlot) {
      const active = room.seats.filter((s) => s.occupied || s.isAi);
      if (active.length < 2) {
        client.conn.sendJson({ type: 'error', code: 'need-two', message: 'Need at least 2 players or CPU seats to start.' });
        return;
      }
      // Compact active seats into contiguous slots 0..playerCount-1
      const newSeats = [makeSeat(0), makeSeat(1), makeSeat(2), makeSeat(3)];
      let newHostSlot = 0;
      active.forEach((old, idx) => {
        const dest = newSeats[idx];
        dest.occupied = old.occupied;
        dest.connected = old.connected;
        dest.isAi = old.isAi && !old.occupied;
        dest.token = old.token;
        dest.conn = old.conn;
        dest.master = old.master;
        dest.name = old.name;
        dest.pingMs = old.pingMs;
        dest.angle = Math.PI / 2;
        dest.locked = false;
        dest.ballsLeft = 10;
        if (old.slot === room.hostSlot) newHostSlot = idx;
        for (const c of clients) {
          if (c.room === room && c.slot === old.slot) c.slot = idx;
        }
      });
      room.seats = newSeats;
      room.hostSlot = newHostSlot;
      room.started = true;
      room.volleySeq = 0;
      clearHurry(room);

      const playerCount = active.length;
      const runSeed = crypto.randomInt(1, 0x7fffffff);
      const masters = active.map((s) => s.master);
      const seats = active.map((s) => (s.isAi && !s.occupied ? 'ai' : 'human'));

      for (const s of room.seats) {
        if (s.conn && s.conn.isOpen()) {
          s.conn.sendJson({
            type: 'match-start',
            runSeed,
            mode: room.mode,
            rhythm: room.rhythm,
            playerCount,
            masters,
            seats,
            yourSlot: s.slot,
          });
        }
      }
      sendRoster(room);
    } else if (msg.type === 'aim') {
      const owner = typeof msg.owner === 'number' ? msg.owner : client.slot;
      if (!canControlOwner(room, client, owner)) return;
      const angle = clampAngle(msg.angle);
      const target = room.seats[owner];
      if (!target) return;
      target.angle = angle;
      broadcast(room, { type: 'aim', owner, angle }, client.conn);
    } else if (msg.type === 'lock') {
      const owner = typeof msg.owner === 'number' ? msg.owner : client.slot;
      if (!canControlOwner(room, client, owner)) return;
      const target = room.seats[owner];
      if (!target) return;
      target.angle = clampAngle(msg.angle);
      target.locked = Boolean(msg.locked);
      maybeFireOrStartHurry(room);
      // If volley fired immediately, skip stale locked=true echo
      if (target.locked || !msg.locked) {
        broadcast(room, {
          type: 'lock',
          owner,
          angle: target.angle,
          locked: target.locked,
          hurryEndsAt: room.hurryEndsAt || undefined,
        });
      }
    } else if (msg.type === 'free-fire') {
      const owner = typeof msg.owner === 'number' ? msg.owner : client.slot;
      if (!canControlOwner(room, client, owner)) return;
      const angle = clampAngle(msg.angle);
      const shotSeed = crypto.randomInt(1, 0x7fffffff);
      broadcast(room, { type: 'free-fire', owner, angle, shotSeed });
    } else if (msg.type === 'act') {
      const owner = typeof msg.owner === 'number' ? msg.owner : client.slot;
      if (!canControlOwner(room, client, owner)) return;
      broadcast(room, { type: 'act', owner, flip: Boolean(msg.flip), phase: Boolean(msg.phase) }, client.conn);
    } else if (msg.type === 'sync') {
      if (Array.isArray(msg.ballsLeft)) {
        msg.ballsLeft.forEach((b, i) => {
          if (room.seats[i] && typeof b === 'number') room.seats[i].ballsLeft = b;
        });
      }
      if (client.slot === room.hostSlot) {
        broadcast(
          room,
          {
            type: 'sync',
            checksum: String(msg.checksum || ''),
            scores: Array.isArray(msg.scores) ? msg.scores : [],
            orangeLeft: typeof msg.orangeLeft === 'number' ? msg.orangeLeft : undefined,
          },
          client.conn,
        );
      }
    } else if (msg.type === 'pick') {
      broadcast(
        room,
        {
          type: 'pick',
          kind: msg.kind,
          owner: typeof msg.owner === 'number' ? msg.owner : client.slot,
          id: msg.id,
          index: msg.index,
        },
        client.conn,
      );
    } else if (msg.type === 'rematch') {
      const active = room.seats.filter((s) => s.occupied || s.isAi);
      for (const s of active) {
        s.locked = false;
        s.ballsLeft = 10;
      }
      clearHurry(room);
      const runSeed = crypto.randomInt(1, 0x7fffffff);
      broadcast(room, { type: 'rematch', runSeed });
    }
  }

  const cleanupInterval = setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      if (room.emptyAt && now - room.emptyAt > ROOM_EMPTY_TTL_MS) {
        clearHurry(room);
        rooms.delete(code);
      }
    }
    for (const c of clients) {
      c.conn.ping();
    }
  }, PING_INTERVAL_MS);
  if (typeof cleanupInterval.unref === 'function') cleanupInterval.unref();

  const onUpgrade = (req, socket, head) => {
    let pathname = '/';
    try {
      pathname = new URL(req.url || '/', 'http://localhost').pathname;
    } catch {
      socket.destroy();
      return;
    }
    if (pathname !== wsPath && pathname !== `${wsPath}/`) {
      return;
    }
    const key = req.headers['sec-websocket-key'];
    const version = req.headers['sec-websocket-version'];
    if (typeof key !== 'string' || version !== '13') {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }
    const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
    socket.write(
      [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${accept}`,
        '\r\n',
      ].join('\r\n'),
    );

    const client = { conn: null, room: null, slot: -1 };
    const conn = createWsConnection(
      socket,
      (text) => handleMessage(client, text),
      () => {
        detachFromRoom(client);
        clients.delete(client);
      },
    );
    client.conn = conn;
    clients.add(client);

    // Process any bytes that arrived right after upgrade headers
    if (head && head.length > 0) socket.emit('data', head);
  };

  server.on('upgrade', onUpgrade);

  function handleHttp(req, res) {
    let pathname = '/';
    try {
      pathname = new URL(req.url || '/', 'http://localhost').pathname;
    } catch {
      return false;
    }
    if (pathname === healthPath || pathname === `${healthPath}/`) {
      const body = JSON.stringify({
        ok: true,
        rooms: rooms.size,
        clients: clients.size,
        uptimeSec: Math.round((Date.now() - startedAt) / 1000),
      });
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store',
      });
      res.end(body);
      return true;
    }
    return false;
  }

  return {
    handleHttp,
    getStats() {
      return { rooms: rooms.size, clients: clients.size };
    },
    close() {
      clearInterval(cleanupInterval);
      for (const room of rooms.values()) clearHurry(room);
      for (const c of clients) c.conn.close();
      clients.clear();
      rooms.clear();
      server.off('upgrade', onUpgrade);
    },
  };
}

/** Standalone HTTP + WebSocket server for CLI, Docker, or Vitest integration tests. */
export function createPeggleRelayServer(opts = {}) {
  const server = http.createServer((req, res) => {
    if (relay.handleHttp(req, res)) return;
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'not-found' }));
  });
  const relay = attachPeggleRelay(server, opts);
  return { server, relay };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const port = Number(process.env.PEGGLE_PORT || process.env.PORT || 8787);
  const host = process.env.PEGGLE_HOST || '127.0.0.1';
  const { server } = createPeggleRelayServer();
  server.listen(port, host, () => {
    console.log(`Jungle Bounce relay listening on http://${host}:${port} (ws /api/peggle)`);
  });
}
