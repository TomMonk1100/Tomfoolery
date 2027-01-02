/**
 * Clean WebSocket client for Jungle Bounce 2-to-4-player online rooms.
 * Connects straight to wss://<host>/api/peggle (zero P2P trackers, zero WebRTC,
 * zero manual SDP codes).
 */
import type { GameMode, MasterId, PlayerCount, PlayerIndex, RelicId, SeatKind, ShotRhythm } from '../sim/types';

export type RoomStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'disconnected' | 'error';

export interface LobbySeatInfo {
  slot: PlayerIndex;
  occupied: boolean;
  connected: boolean;
  isAi: boolean;
  master: MasterId;
  name: string;
  pingMs: number | null;
}

export type ServerMessage =
  | {
      type: 'joined';
      code: string;
      token: string;
      slot: PlayerIndex;
      hostSlot: PlayerIndex;
      roster: LobbySeatInfo[];
      mode: GameMode;
      rhythm: ShotRhythm;
      started: boolean;
    }
  | {
      type: 'roster';
      code: string;
      hostSlot: PlayerIndex;
      roster: LobbySeatInfo[];
      mode: GameMode;
      rhythm: ShotRhythm;
    }
  | {
      type: 'match-start';
      runSeed: number;
      mode: GameMode;
      rhythm: ShotRhythm;
      playerCount: PlayerCount;
      masters: MasterId[];
      seats: SeatKind[];
      yourSlot: PlayerIndex;
    }
  | { type: 'aim'; owner: PlayerIndex; angle: number }
  | { type: 'lock'; owner: PlayerIndex; angle: number; locked: boolean; hurryEndsAt?: number }
  | { type: 'fire'; angles: number[]; volleySeed: number; volleySeq: number }
  | { type: 'free-fire'; owner: PlayerIndex; angle: number; shotSeed: number }
  | { type: 'act'; owner: PlayerIndex; flip: boolean; phase: boolean }
  | { type: 'sync'; checksum: string; scores: number[]; orangeLeft?: number }
  | { type: 'pick'; kind: 'map' | 'relic' | 'shop-done' | 'advance' | 'buy' | 'resume'; owner: PlayerIndex; id: string | RelicId; index?: number }
  | { type: 'rematch'; runSeed: number }
  | { type: 'pong'; t: number }
  | { type: 'error'; code: string; message: string };

export interface RoomCallbacks {
  onStatus: (status: RoomStatus, detail?: string) => void;
  onRoster: (roster: LobbySeatInfo[], assignedSlot: PlayerIndex, hostSlot: PlayerIndex, code: string) => void;
  onMessage: (msg: ServerMessage) => void;
  onPing: (ms: number) => void;
}

export function resolveRelayUrl(): string {
  if (typeof window === 'undefined') return 'ws://127.0.0.1:8787/api/peggle';
  const params = new URLSearchParams(window.location.search);
  const override = params.get('ws');
  if (override && /^wss?:\/\//i.test(override)) return override;
  if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
    const custom = window.localStorage?.getItem('jungle-bounce:ws-url');
    if (custom && /^wss?:\/\//i.test(custom)) return custom;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/api/peggle`;
}

export class PeggleRoom {
  roomCode = '';
  localOwner: PlayerIndex = 0;
  hostSlot: PlayerIndex = 0;
  private token = '';
  private ws: WebSocket | null = null;
  private readonly callbacks: RoomCallbacks;
  private status: RoomStatus = 'idle';
  private destroyed = false;
  private pingTimer = 0;
  private reconnectTimer = 0;
  private reconnectAttempts = 0;
  private pendingAction: Record<string, unknown> | null = null;
  private roster: LobbySeatInfo[] = [];

  constructor(callbacks: RoomCallbacks) {
    this.callbacks = callbacks;
  }

  get isHost(): boolean {
    return this.localOwner === this.hostSlot;
  }

  getRoster(): LobbySeatInfo[] {
    return this.roster.map((s) => ({ ...s }));
  }

  isConnected(): boolean {
    return Boolean(this.ws && this.ws.readyState === WebSocket.OPEN && this.roomCode);
  }

  private setStatus(status: RoomStatus, detail?: string): void {
    if (this.destroyed) return;
    this.status = status;
    this.callbacks.onStatus(status, detail);
  }

  private openAndSend(action: Record<string, unknown>): void {
    if (this.destroyed) return;
    this.pendingAction = action;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(action));
      this.pendingAction = null;
      return;
    }
    this.cleanupSocket();
    const url = resolveRelayUrl();
    this.setStatus(this.token ? 'reconnecting' : 'connecting', 'Connecting to game server…');

    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.setStatus('error', 'Game server address could not be opened.');
      return;
    }
    this.ws = ws;

    const openTimeout = window.setTimeout(() => {
      if (ws.readyState !== WebSocket.OPEN) {
        try {
          ws.close();
        } catch {
          // ignore
        }
        this.setStatus(
          'error',
          'Could not reach the multiplayer server yet. Tom needs to enable server/peggle-relay.mjs on tommuncie.com.',
        );
      }
    }, 6000);

    ws.onopen = () => {
      window.clearTimeout(openTimeout);
      if (this.destroyed) {
        ws.close();
        return;
      }
      const payload = this.pendingAction;
      this.pendingAction = null;
      if (payload) ws.send(JSON.stringify(payload));
      this.startPinging();
    };

    ws.onmessage = (ev) => {
      if (this.destroyed) return;
      let msg: ServerMessage;
      try {
        msg = JSON.parse(String(ev.data)) as ServerMessage;
      } catch {
        return;
      }
      if (msg.type === 'pong') {
        this.callbacks.onPing(Math.max(1, Math.round(performance.now() - msg.t)));
        return;
      }
      if (msg.type === 'joined') {
        this.reconnectAttempts = 0;
        this.roomCode = msg.code;
        this.token = msg.token;
        this.localOwner = msg.slot;
        this.hostSlot = msg.hostSlot;
        this.roster = msg.roster;
        this.setStatus('connected', `Room ${msg.code} connected`);
        this.callbacks.onRoster(this.getRoster(), this.localOwner, this.hostSlot, this.roomCode);
        this.callbacks.onMessage(msg);
        return;
      }
      if (msg.type === 'roster') {
        this.hostSlot = msg.hostSlot;
        this.roster = msg.roster;
        this.callbacks.onRoster(this.getRoster(), this.localOwner, this.hostSlot, msg.code);
        this.callbacks.onMessage(msg);
        return;
      }
      if (msg.type === 'match-start') {
        this.localOwner = msg.yourSlot;
        this.callbacks.onMessage(msg);
        return;
      }
      if (msg.type === 'error') {
        this.setStatus('error', msg.message);
        this.callbacks.onMessage(msg);
        return;
      }
      this.callbacks.onMessage(msg);
    };

    ws.onerror = () => {
      window.clearTimeout(openTimeout);
      if (this.status !== 'connected') {
        this.setStatus(
          'error',
          'Multiplayer server is offline right now. Ask Tom to start peggle-relay.mjs on tommuncie.com.',
        );
      }
    };

    ws.onclose = () => {
      window.clearTimeout(openTimeout);
      window.clearInterval(this.pingTimer);
      if (this.destroyed) return;
      if (this.token && this.roomCode && this.reconnectAttempts < 4) {
        this.reconnectAttempts += 1;
        this.setStatus('reconnecting', `Reconnecting to room ${this.roomCode}…`);
        this.reconnectTimer = window.setTimeout(() => {
          this.openAndSend({ type: 'rejoin', code: this.roomCode, token: this.token });
        }, 900 * this.reconnectAttempts);
      } else if (this.status === 'connected' || this.status === 'reconnecting') {
        this.setStatus('disconnected', 'Disconnected from room.');
      }
    };
  }

  createRoom(master: MasterId, name = ''): void {
    this.token = '';
    this.roomCode = '';
    this.openAndSend({ type: 'create', master, name });
  }

  joinRoom(code: string, master: MasterId, name = ''): void {
    this.token = '';
    this.roomCode = code.trim().toUpperCase();
    this.openAndSend({ type: 'join', code: this.roomCode, master, name });
  }

  setMaster(master: MasterId): void {
    this.send({ type: 'set-master', master });
  }

  setHostOptions(opts: { mode?: GameMode; rhythm?: ShotRhythm }): void {
    this.send({ type: 'set-options', ...opts });
  }

  toggleAiSeat(slot: PlayerIndex): void {
    this.send({ type: 'toggle-ai', slot });
  }

  startMatch(): void {
    this.send({ type: 'start' });
  }

  send(msg: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(msg));
      } catch {
        // ignore transient send error
      }
    }
  }

  private startPinging(): void {
    window.clearInterval(this.pingTimer);
    this.pingTimer = window.setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping', t: performance.now() }));
      }
    }, 3000);
  }

  private cleanupSocket(): void {
    window.clearInterval(this.pingTimer);
    window.clearTimeout(this.reconnectTimer);
    if (this.ws) {
      const old = this.ws;
      this.ws = null;
      old.onopen = null;
      old.onmessage = null;
      old.onerror = null;
      old.onclose = null;
      try {
        old.close();
      } catch {
        // ignore
      }
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.token = '';
    this.cleanupSocket();
  }
}
