/**
 * Serverless 2-to-4-player online WebRTC P2P room for Roast & Bounce.
 * Host-centered Star Topology:
 *   - Host = slot 0, up to 3 Guests = slots 1, 2, 3.
 *   - Host relays aim, lock, act, fire, sync, pick, and rematch across all peers.
 *   - Supports automatic signaling over redundant public WebTorrent WebSocket
 *     trackers PLUS manual base64 SDP offer/answer fallback for restrictive networks.
 */
import type { GameMode, MasterId, PlayerCount, PlayerIndex, RelicId, SeatKind, ShotRhythm } from '../sim/types';

export const TRACKERS: readonly string[] = [
  'wss://tracker.openwebtorrent.com',
  'wss://tracker.btorrent.xyz',
  'wss://tracker.webtorrent.dev',
];

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

export type RoomStatus = 'idle' | 'searching' | 'connecting' | 'connected' | 'disconnected' | 'error';

export interface LobbySeatInfo {
  slot: PlayerIndex;
  occupied: boolean;
  isAi: boolean;
  master: MasterId;
  pingMs: number | null;
}

export type NetMessage =
  | {
      type: 'welcome';
      assignedSlot: PlayerIndex;
      roster: LobbySeatInfo[];
      mode: GameMode;
      rhythm: ShotRhythm;
      playerCount: PlayerCount;
    }
  | {
      type: 'roster';
      roster: LobbySeatInfo[];
      mode: GameMode;
      rhythm: ShotRhythm;
      playerCount: PlayerCount;
      start?: boolean;
      runSeed?: number;
      masters?: MasterId[];
      seats?: SeatKind[];
    }
  | { type: 'lobby'; master: MasterId; mode?: GameMode; rhythm?: ShotRhythm; ready?: boolean; start?: boolean; runSeed?: number }
  | { type: 'aim'; owner: PlayerIndex; angle: number }
  | { type: 'lock'; owner: PlayerIndex; angle: number; locked: boolean }
  | { type: 'fire'; angles: number[]; volleySeed: number; simTick: number }
  | { type: 'act'; owner: PlayerIndex; flip: boolean; phase: boolean }
  | { type: 'sync'; checksum: string; scores: number[] }
  | { type: 'pick'; kind: 'map' | 'relic' | 'shop-done'; owner: PlayerIndex; id: string | RelicId; index?: number }
  | { type: 'rematch' }
  | { type: 'ping'; t: number }
  | { type: 'pong'; t: number };

export interface RoomCallbacks {
  onStatus: (status: RoomStatus, detail?: string) => void;
  onMessage: (msg: NetMessage) => void;
  onRoster?: (roster: LobbySeatInfo[], assignedSlot: PlayerIndex) => void;
  onPing: (ms: number, slot?: PlayerIndex) => void;
}

interface RemotePeer {
  id: string;
  slot: PlayerIndex;
  pc: RTCPeerConnection;
  dc: RTCDataChannel | null;
  pingMs: number | null;
}

const DEFAULT_MASTERS: readonly MasterId[] = ['snoopy', 'theo', 'scout', 'barista'];

function makeRoomHash(roomCode: string): string {
  const clean = `tomfoolery-peggle-4p:${roomCode.toUpperCase()}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i * 17), 0x85ebca6b) >>> 0;
  }
  let out = '';
  for (let i = 0; i < 20; i++) {
    h1 = Math.imul(h1 ^ (h2 >>> (i % 16)), 0x27d4eb2d) >>> 0;
    h2 = Math.imul(h2 + 0x165667b1, 0x9e3779b1) >>> 0;
    const byte = (h1 ^ h2) & 0x7f;
    out += String.fromCharCode(byte < 33 ? byte + 48 : byte);
  }
  return out;
}

function makePeerId(): string {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz';
  let id = '-RB0200-';
  while (id.length < 20) {
    id += chars[Math.floor(Math.random() * chars.length)];
  }
  return id;
}

function encodeSdp(desc: RTCSessionDescriptionInit): string {
  const json = JSON.stringify({ t: desc.type, s: desc.sdp });
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeSdp(code: string): RTCSessionDescriptionInit {
  const padded = code.trim().replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const parsed = JSON.parse(new TextDecoder().decode(bytes)) as { t: RTCSdpType; s: string };
  if (!parsed.t || !parsed.s) throw new Error('Invalid invite code');
  return { type: parsed.t, sdp: parsed.s };
}

function waitForIceGathering(pc: RTCPeerConnection, timeoutMs = 3600): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      pc.removeEventListener('icegatheringstatechange', onState);
      resolve();
    }, timeoutMs);
    const onState = () => {
      if (pc.iceGatheringState === 'complete') {
        window.clearTimeout(timer);
        pc.removeEventListener('icegatheringstatechange', onState);
        resolve();
      }
    };
    pc.addEventListener('icegatheringstatechange', onState);
  });
}

export class PeggleRoom {
  readonly roomCode: string;
  readonly isHost: boolean;
  localOwner: PlayerIndex;
  private readonly callbacks: RoomCallbacks;
  private readonly peerId = makePeerId();
  private readonly infoHash: string;
  private readonly sockets: WebSocket[] = [];
  private readonly peers = new Map<string, RemotePeer>();
  private readonly pendingOffers = new Map<string, { pc: RTCPeerConnection; dc: RTCDataChannel }>();
  private hostMode: GameMode = 'online-duel';
  private hostRhythm: ShotRhythm = 'sync';
  private roster: LobbySeatInfo[];
  private status: RoomStatus = 'idle';
  private destroyed = false;
  private pingTimer = 0;
  private manualPeer: RemotePeer | null = null;
  private guestPc: RTCPeerConnection | null = null;
  private guestDc: RTCDataChannel | null = null;

  constructor(roomCode: string, isHost: boolean, callbacks: RoomCallbacks) {
    this.roomCode = roomCode.trim().toUpperCase();
    this.isHost = isHost;
    this.localOwner = isHost ? 0 : 1;
    this.callbacks = callbacks;
    this.infoHash = makeRoomHash(this.roomCode);
    this.roster = [0, 1, 2, 3].map((i) => ({
      slot: i as PlayerIndex,
      occupied: i === 0,
      isAi: false,
      master: DEFAULT_MASTERS[i],
      pingMs: null,
    }));
  }

  getRoster(): LobbySeatInfo[] {
    return this.roster.map((s) => ({ ...s }));
  }

  getPlayerCount(): PlayerCount {
    const active = this.roster.filter((s) => s.occupied || s.isAi).length;
    return Math.min(4, Math.max(2, active)) as PlayerCount;
  }

  setHostOptions(opts: { master?: MasterId; mode?: GameMode; rhythm?: ShotRhythm }): void {
    if (!this.isHost) return;
    if (opts.master) this.roster[0].master = opts.master;
    if (opts.mode) this.hostMode = opts.mode;
    if (opts.rhythm) this.hostRhythm = opts.rhythm;
    this.broadcastRoster();
  }

  toggleAiSeat(slot: PlayerIndex): void {
    if (!this.isHost || slot === 0) return;
    if (this.roster[slot].occupied) return;
    this.roster[slot].isAi = !this.roster[slot].isAi;
    this.broadcastRoster();
  }

  private setStatus(status: RoomStatus, detail?: string): void {
    if (this.destroyed) return;
    this.status = status;
    this.callbacks.onStatus(status, detail);
  }

  private findOpenSlot(): PlayerIndex | null {
    for (let i = 1; i <= 3; i++) {
      const slot = i as PlayerIndex;
      if (!this.roster[slot].occupied) return slot;
    }
    return null;
  }

  private broadcastRoster(startPayload?: { runSeed: number }): void {
    const count = this.getPlayerCount();
    const masters = this.roster.map((s) => s.master);
    const seats: SeatKind[] = this.roster.map((s) => (s.isAi && !s.occupied ? 'ai' : 'human'));
    const msg: NetMessage = {
      type: 'roster',
      roster: this.getRoster(),
      mode: this.hostMode,
      rhythm: this.hostRhythm,
      playerCount: count,
      ...(startPayload
        ? {
            start: true,
            runSeed: startPayload.runSeed,
            masters,
            seats,
          }
        : {}),
    };
    this.broadcastToGuests(msg);
    this.callbacks.onRoster?.(this.getRoster(), this.localOwner);
  }

  private broadcastToGuests(msg: NetMessage, excludeId?: string): void {
    const encoded = JSON.stringify(msg);
    for (const peer of this.peers.values()) {
      if (excludeId && peer.id === excludeId) continue;
      if (peer.dc?.readyState === 'open') {
        try {
          peer.dc.send(encoded);
        } catch {
          // ignore
        }
      }
    }
  }

  private attachHostPeer(remoteId: string, pc: RTCPeerConnection, dc: RTCDataChannel, slot: PlayerIndex): void {
    const peer: RemotePeer = { id: remoteId, slot, pc, dc, pingMs: null };
    this.peers.set(remoteId, peer);
    this.roster[slot].occupied = true;
    this.roster[slot].isAi = false;

    const sendWelcome = () => {
      if (this.destroyed || dc.readyState !== 'open') return;
      const welcome: NetMessage = {
        type: 'welcome',
        assignedSlot: slot,
        roster: this.getRoster(),
        mode: this.hostMode,
        rhythm: this.hostRhythm,
        playerCount: this.getPlayerCount(),
      };
      dc.send(JSON.stringify(welcome));
      this.broadcastRoster();
      this.setStatus('connected', `${this.connectedHumanCount()} / 4 players in room ${this.roomCode}`);
      this.startPinging();
    };

    dc.onopen = sendWelcome;
    if (dc.readyState === 'open') sendWelcome();

    dc.onclose = () => {
      this.handlePeerGone(remoteId);
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed' || pc.connectionState === 'disconnected') {
        this.handlePeerGone(remoteId);
      }
    };
    dc.onmessage = (ev) => {
      if (this.destroyed) return;
      try {
        const msg = JSON.parse(String(ev.data)) as NetMessage;
        if (msg.type === 'ping') {
          dc.send(JSON.stringify({ type: 'pong', t: msg.t }));
          return;
        }
        if (msg.type === 'pong') {
          const rtt = Math.max(1, Math.round(performance.now() - msg.t));
          peer.pingMs = rtt;
          this.roster[slot].pingMs = rtt;
          this.callbacks.onPing(rtt, slot);
          this.broadcastRoster();
          return;
        }
        if (msg.type === 'lobby') {
          this.roster[slot].master = msg.master;
          this.broadcastRoster();
          return;
        }
        // Relay real-time gameplay events from one guest to all other guests
        if (msg.type === 'aim' || msg.type === 'lock' || msg.type === 'act' || msg.type === 'pick' || msg.type === 'rematch') {
          this.broadcastToGuests(msg, remoteId);
        }
        this.callbacks.onMessage(msg);
      } catch {
        // ignore malformed packets
      }
    };
  }

  private handlePeerGone(remoteId: string): void {
    const peer = this.peers.get(remoteId);
    if (!peer) return;
    this.peers.delete(remoteId);
    try {
      peer.dc?.close();
      peer.pc.close();
    } catch {
      // ignore
    }
    this.roster[peer.slot].occupied = false;
    this.roster[peer.slot].pingMs = null;
    this.broadcastRoster();
    if (!this.destroyed) {
      const count = this.connectedHumanCount();
      if (count <= 1) {
        this.setStatus('searching', `Waiting for players on ${this.roomCode}…`);
      } else {
        this.setStatus('connected', `${count} / 4 players in room ${this.roomCode}`);
      }
    }
  }

  private wireGuestChannel(channel: RTCDataChannel): void {
    this.guestDc = channel;
    channel.onopen = () => {
      if (this.destroyed) return;
      this.closeSockets();
      this.setStatus('connected', `Joined room ${this.roomCode}`);
      this.startPinging();
    };
    channel.onclose = () => {
      if (!this.destroyed && this.status === 'connected') {
        this.setStatus('disconnected', 'Host disconnected');
      }
    };
    channel.onmessage = (ev) => {
      if (this.destroyed) return;
      try {
        const msg = JSON.parse(String(ev.data)) as NetMessage;
        if (msg.type === 'ping') {
          channel.send(JSON.stringify({ type: 'pong', t: msg.t }));
          return;
        }
        if (msg.type === 'pong') {
          this.callbacks.onPing(Math.max(1, Math.round(performance.now() - msg.t)), this.localOwner);
          return;
        }
        if (msg.type === 'welcome') {
          this.localOwner = msg.assignedSlot;
          this.roster = msg.roster;
          this.callbacks.onRoster?.(this.getRoster(), this.localOwner);
          this.callbacks.onMessage(msg);
          return;
        }
        if (msg.type === 'roster') {
          this.roster = msg.roster;
          this.callbacks.onRoster?.(this.getRoster(), this.localOwner);
          this.callbacks.onMessage(msg);
          return;
        }
        this.callbacks.onMessage(msg);
      } catch {
        // ignore
      }
    };
  }

  private startPinging(): void {
    window.clearInterval(this.pingTimer);
    this.pingTimer = window.setInterval(() => {
      const now = performance.now();
      if (this.isHost) {
        this.broadcastToGuests({ type: 'ping', t: now });
      } else if (this.guestDc?.readyState === 'open') {
        this.guestDc.send(JSON.stringify({ type: 'ping', t: now }));
      }
    }, 2500);
  }

  connectedHumanCount(): number {
    if (!this.isHost) return this.guestDc?.readyState === 'open' ? 2 : 1;
    let count = 1;
    for (const p of this.peers.values()) {
      if (p.dc?.readyState === 'open') count++;
    }
    return count;
  }

  /** Connects via redundant public WebTorrent WebSocket trackers. */
  async connectViaTrackers(): Promise<void> {
    if (this.destroyed || typeof WebSocket === 'undefined' || typeof RTCPeerConnection === 'undefined') {
      this.setStatus('error', 'WebRTC not available here. Use Manual Direct Connect.');
      return;
    }

    this.setStatus('searching', `Looking for room ${this.roomCode}…`);
    const offerPayloads: { offer_id: string; offer: { type: RTCSdpType; sdp: string } }[] = [];

    if (this.isHost) {
      // Pre-prepare 3 offer slots so up to 3 guests can join simultaneously
      for (let i = 0; i < 3; i++) {
        const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
        const dc = pc.createDataChannel('peggle', { ordered: true });
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await waitForIceGathering(pc, 2000);
        const offerId = makePeerId();
        this.pendingOffers.set(offerId, { pc, dc });
        if (pc.localDescription?.sdp) {
          offerPayloads.push({
            offer_id: offerId,
            offer: { type: 'offer', sdp: pc.localDescription.sdp },
          });
        }
      }
    } else {
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      this.guestPc = pc;
      pc.ondatachannel = (ev) => this.wireGuestChannel(ev.channel);
      pc.onconnectionstatechange = () => {
        if (!this.destroyed && (pc.connectionState === 'failed' || pc.connectionState === 'disconnected')) {
          if (this.status === 'connected') this.setStatus('disconnected', 'Host disconnected');
        }
      };
    }

    let openCount = 0;
    let errorCount = 0;

    for (const url of TRACKERS) {
      try {
        const ws = new WebSocket(url);
        this.sockets.push(ws);

        ws.onopen = () => {
          if (this.destroyed || (!this.isHost && this.status === 'connected')) {
            ws.close();
            return;
          }
          openCount += 1;
          this.setStatus(
            'searching',
            this.isHost ? `Hosting ${this.roomCode} (1/4 players). Waiting for friends…` : `Joining ${this.roomCode}…`,
          );
          const msg: Record<string, unknown> = {
            action: 'announce',
            info_hash: this.infoHash,
            peer_id: this.peerId,
            uploaded: 0,
            downloaded: 0,
            left: 1,
            numwant: 5,
            event: 'started',
          };
          if (offerPayloads.length > 0) msg.offers = offerPayloads;
          ws.send(JSON.stringify(msg));
        };

        ws.onmessage = async (ev) => {
          if (this.destroyed) return;
          try {
            const data = JSON.parse(String(ev.data)) as Record<string, unknown>;
            if (this.isHost && data.answer && typeof data.offer_id === 'string' && typeof data.peer_id === 'string') {
              const pending = this.pendingOffers.get(data.offer_id);
              if (!pending || this.peers.has(data.peer_id)) return;
              const slot = this.findOpenSlot();
              if (slot === null) return;
              this.pendingOffers.delete(data.offer_id);
              if (pending.pc.signalingState === 'have-local-offer') {
                await pending.pc.setRemoteDescription(data.answer as RTCSessionDescriptionInit);
                this.attachHostPeer(data.peer_id, pending.pc, pending.dc, slot);
              }
            } else if (!this.isHost && data.offer && data.peer_id && data.peer_id !== this.peerId && this.guestPc) {
              if (this.guestPc.signalingState === 'stable') {
                this.setStatus('connecting', 'Host found, linking…');
                await this.guestPc.setRemoteDescription(data.offer as RTCSessionDescriptionInit);
                const answer = await this.guestPc.createAnswer();
                await this.guestPc.setLocalDescription(answer);
                await waitForIceGathering(this.guestPc, 2400);
                ws.send(
                  JSON.stringify({
                    action: 'announce',
                    info_hash: this.infoHash,
                    peer_id: this.peerId,
                    to_peer_id: data.peer_id,
                    offer_id: data.offer_id,
                    answer: { type: 'answer', sdp: this.guestPc.localDescription?.sdp ?? answer.sdp },
                  }),
                );
              }
            }
          } catch {
            // ignore unrelated messages
          }
        };

        ws.onerror = () => {
          errorCount += 1;
          if (!this.destroyed && openCount === 0 && errorCount >= TRACKERS.length) {
            this.setStatus('error', 'Public trackers blocked. Use Manual Direct Connect below.');
          }
        };
      } catch {
        errorCount += 1;
      }
    }
  }

  /** Host starts match across all connected peers + AI seats. */
  startMatch(runSeed: number): void {
    if (!this.isHost) return;
    this.broadcastRoster({ runSeed });
  }

  /** Manual fallback step 1 (Host): create a compact base64 Offer code for one open seat. */
  async createManualOffer(): Promise<string> {
    const slot = this.findOpenSlot();
    if (slot === null) throw new Error('Room is full (4/4)');
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const dc = pc.createDataChannel('peggle', { ordered: true });
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitForIceGathering(pc, 4000);
    if (!pc.localDescription) throw new Error('Could not build offer');
    this.manualPeer = { id: `manual-${slot}`, slot, pc, dc, pingMs: null };
    this.setStatus('searching', `Share Offer code for Seat P${slot + 1}, then paste Answer.`);
    return encodeSdp(pc.localDescription);
  }

  /** Manual fallback step 2 (Guest): accept Offer code and return Answer code. */
  async acceptManualOfferAndCreateAnswer(offerCode: string): Promise<string> {
    this.closeSockets();
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    this.guestPc = pc;
    pc.ondatachannel = (ev) => this.wireGuestChannel(ev.channel);
    await pc.setRemoteDescription(decodeSdp(offerCode));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await waitForIceGathering(pc, 4000);
    if (!pc.localDescription) throw new Error('Could not build answer');
    this.setStatus('connecting', 'Send Answer code back to Host.');
    return encodeSdp(pc.localDescription);
  }

  /** Manual fallback step 3 (Host): accept Guest's Answer code. */
  async acceptManualAnswer(answerCode: string): Promise<void> {
    if (!this.manualPeer) throw new Error('Create an Offer first');
    await this.manualPeer.pc.setRemoteDescription(decodeSdp(answerCode));
    if (this.manualPeer.dc) {
      this.attachHostPeer(this.manualPeer.id, this.manualPeer.pc, this.manualPeer.dc, this.manualPeer.slot);
    }
    this.manualPeer = null;
  }

  send(msg: NetMessage): void {
    if (this.isHost) {
      this.broadcastToGuests(msg);
    } else if (this.guestDc?.readyState === 'open') {
      try {
        this.guestDc.send(JSON.stringify(msg));
      } catch {
        // ignore
      }
    }
  }

  isConnected(): boolean {
    if (this.isHost) {
      for (const p of this.peers.values()) {
        if (p.dc?.readyState === 'open') return true;
      }
      return false;
    }
    return this.guestDc?.readyState === 'open';
  }

  private closeSockets(): void {
    for (const ws of this.sockets) {
      try {
        ws.close();
      } catch {
        // ignore
      }
    }
    this.sockets.length = 0;
  }

  destroy(): void {
    this.destroyed = true;
    window.clearInterval(this.pingTimer);
    this.closeSockets();
    for (const p of this.pendingOffers.values()) {
      try {
        p.dc.close();
        p.pc.close();
      } catch {
        // ignore
      }
    }
    this.pendingOffers.clear();
    for (const p of this.peers.values()) {
      try {
        p.dc?.close();
        p.pc.close();
      } catch {
        // ignore
      }
    }
    this.peers.clear();
    if (this.guestDc) {
      try {
        this.guestDc.close();
      } catch {
        // ignore
      }
    }
    if (this.guestPc) {
      try {
        this.guestPc.close();
      } catch {
        // ignore
      }
    }
  }
}
