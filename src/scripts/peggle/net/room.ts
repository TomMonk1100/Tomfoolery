/**
 * Serverless 2-player online WebRTC P2P room for Roast & Bounce.
 * Uses native RTCPeerConnection + RTCDataChannel with:
 *  1) Automatic signaling over redundant public WebTorrent WebSocket trackers.
 *  2) Manual base64 SDP offer/answer fallback for restrictive networks.
 * Zero server changes required on tommuncie.com.
 */
import type { GameMode, MasterId, PlayerIndex, RelicId, ShotRhythm } from '../sim/types';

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

export type NetMessage =
  | {
      type: 'lobby';
      master: MasterId;
      mode?: GameMode;
      rhythm?: ShotRhythm;
      runSeed?: number;
      ready?: boolean;
      start?: boolean;
    }
  | { type: 'aim'; owner: PlayerIndex; angle: number }
  | { type: 'lock'; owner: PlayerIndex; angle: number; locked: boolean }
  | { type: 'fire'; p1Angle: number; p2Angle: number; volleySeed: number; simTick: number }
  | { type: 'act'; owner: PlayerIndex; flip: boolean; phase: boolean }
  | { type: 'sync'; checksum: string; scores: [number, number] }
  | { type: 'pick'; kind: 'map' | 'relic' | 'shop-done'; owner: PlayerIndex; id: string | RelicId; index?: number }
  | { type: 'rematch' }
  | { type: 'ping'; t: number }
  | { type: 'pong'; t: number };

export interface RoomCallbacks {
  onStatus: (status: RoomStatus, detail?: string) => void;
  onMessage: (msg: NetMessage) => void;
  onPing: (ms: number) => void;
}

function makeRoomHash(roomCode: string): string {
  const clean = `tomfoolery-peggle:${roomCode.toUpperCase()}`;
  // Deterministic 20-byte ASCII/binary string for WebTorrent info_hash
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
  let id = '-RB0100-';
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

function waitForIceGathering(pc: RTCPeerConnection, timeoutMs = 4500): Promise<void> {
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
  readonly localOwner: PlayerIndex;
  private readonly callbacks: RoomCallbacks;
  private readonly peerId = makePeerId();
  private readonly infoHash: string;
  private readonly sockets: WebSocket[] = [];
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private status: RoomStatus = 'idle';
  private destroyed = false;
  private pingTimer = 0;
  private activeOfferId = '';

  constructor(roomCode: string, isHost: boolean, callbacks: RoomCallbacks) {
    this.roomCode = roomCode.trim().toUpperCase();
    this.isHost = isHost;
    this.localOwner = isHost ? 0 : 1;
    this.callbacks = callbacks;
    this.infoHash = makeRoomHash(this.roomCode);
  }

  private setStatus(status: RoomStatus, detail?: string): void {
    if (this.destroyed) return;
    this.status = status;
    this.callbacks.onStatus(status, detail);
  }

  private createPeerConnection(): RTCPeerConnection {
    this.closePeer();
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    this.pc = pc;
    pc.onconnectionstatechange = () => {
      if (this.destroyed) return;
      const st = pc.connectionState;
      if (st === 'connected') {
        this.setStatus('connected', 'Peer connected');
        this.startPinging();
      } else if (st === 'disconnected' || st === 'failed' || st === 'closed') {
        if (this.status === 'connected') {
          this.setStatus('disconnected', 'Friend left the room');
        }
      }
    };
    return pc;
  }

  private wireChannel(channel: RTCDataChannel): void {
    this.dc = channel;
    channel.onopen = () => {
      if (this.destroyed) return;
      this.closeSockets();
      this.setStatus('connected', 'Connected!');
      this.startPinging();
    };
    channel.onclose = () => {
      if (!this.destroyed && this.status === 'connected') {
        this.setStatus('disconnected', 'Connection closed');
      }
    };
    channel.onmessage = (ev) => {
      if (this.destroyed) return;
      try {
        const msg = JSON.parse(String(ev.data)) as NetMessage;
        if (msg.type === 'ping') {
          this.send({ type: 'pong', t: msg.t });
        } else if (msg.type === 'pong') {
          this.callbacks.onPing(Math.max(1, Math.round(performance.now() - msg.t)));
        } else {
          this.callbacks.onMessage(msg);
        }
      } catch {
        // Ignore malformed packets
      }
    };
  }

  private startPinging(): void {
    window.clearInterval(this.pingTimer);
    this.pingTimer = window.setInterval(() => {
      if (this.dc?.readyState === 'open') {
        this.send({ type: 'ping', t: performance.now() });
      }
    }, 2500);
  }

  /** Connects automatically via public WebTorrent WebSocket trackers. */
  async connectViaTrackers(): Promise<void> {
    if (this.destroyed || typeof WebSocket === 'undefined' || typeof RTCPeerConnection === 'undefined') {
      this.setStatus('error', 'WebRTC not available here. Use Manual Direct Connect.');
      return;
    }

    this.setStatus('searching', `Looking for room ${this.roomCode}…`);
    const pc = this.createPeerConnection();

    let offerPayload: { offer_id: string; offer: { type: RTCSdpType; sdp: string } }[] = [];
    if (this.isHost) {
      const ch = pc.createDataChannel('peggle', { ordered: true });
      this.wireChannel(ch);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitForIceGathering(pc, 2600);
      this.activeOfferId = makePeerId();
      if (pc.localDescription?.sdp) {
        offerPayload = [
          {
            offer_id: this.activeOfferId,
            offer: { type: 'offer', sdp: pc.localDescription.sdp },
          },
        ];
      }
    } else {
      pc.ondatachannel = (ev) => this.wireChannel(ev.channel);
    }

    let openCount = 0;
    let errorCount = 0;

    for (const url of TRACKERS) {
      try {
        const ws = new WebSocket(url);
        this.sockets.push(ws);

        ws.onopen = () => {
          if (this.destroyed || this.status === 'connected') {
            ws.close();
            return;
          }
          openCount += 1;
          this.setStatus('searching', this.isHost ? `Waiting for friend on ${this.roomCode}…` : `Joining ${this.roomCode}…`);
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
          if (offerPayload.length > 0) {
            msg.offers = offerPayload;
          }
          ws.send(JSON.stringify(msg));
        };

        ws.onmessage = async (ev) => {
          if (this.destroyed || this.status === 'connected') return;
          try {
            const data = JSON.parse(String(ev.data)) as Record<string, unknown>;
            if (this.isHost && data.answer && data.offer_id === this.activeOfferId && this.pc) {
              const ans = data.answer as RTCSessionDescriptionInit;
              if (this.pc.signalingState === 'have-local-offer') {
                this.setStatus('connecting', 'Friend found, linking…');
                await this.pc.setRemoteDescription(ans);
              }
            } else if (!this.isHost && data.offer && data.peer_id && data.peer_id !== this.peerId && this.pc) {
              if (this.pc.signalingState === 'stable') {
                this.setStatus('connecting', 'Host found, linking…');
                await this.pc.setRemoteDescription(data.offer as RTCSessionDescriptionInit);
                const answer = await this.pc.createAnswer();
                await this.pc.setLocalDescription(answer);
                await waitForIceGathering(this.pc, 2600);
                ws.send(
                  JSON.stringify({
                    action: 'announce',
                    info_hash: this.infoHash,
                    peer_id: this.peerId,
                    to_peer_id: data.peer_id,
                    offer_id: data.offer_id,
                    answer: { type: 'answer', sdp: this.pc.localDescription?.sdp ?? answer.sdp },
                  }),
                );
              }
            }
          } catch {
            // Ignore unrelated tracker messages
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

  /** Manual fallback step 1 (Host): create a compact base64 Offer code. */
  async createManualOffer(): Promise<string> {
    this.closeSockets();
    const pc = this.createPeerConnection();
    const ch = pc.createDataChannel('peggle', { ordered: true });
    this.wireChannel(ch);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitForIceGathering(pc, 4000);
    if (!pc.localDescription) throw new Error('Could not build offer');
    this.setStatus('searching', 'Send Offer code to your friend, then paste their Answer.');
    return encodeSdp(pc.localDescription);
  }

  /** Manual fallback step 2 (Guest): accept Offer code and return Answer code. */
  async acceptManualOfferAndCreateAnswer(offerCode: string): Promise<string> {
    this.closeSockets();
    const pc = this.createPeerConnection();
    pc.ondatachannel = (ev) => this.wireChannel(ev.channel);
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
    if (!this.pc) throw new Error('Create an Offer first');
    await this.pc.setRemoteDescription(decodeSdp(answerCode));
    this.setStatus('connecting', 'Finishing handshake…');
  }

  send(msg: NetMessage): void {
    if (this.dc?.readyState === 'open') {
      try {
        this.dc.send(JSON.stringify(msg));
      } catch {
        // Ignore send errors right as channel closes
      }
    }
  }

  isConnected(): boolean {
    return this.dc?.readyState === 'open';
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

  private closePeer(): void {
    if (this.dc) {
      try {
        this.dc.close();
      } catch {
        // ignore
      }
      this.dc = null;
    }
    if (this.pc) {
      try {
        this.pc.close();
      } catch {
        // ignore
      }
      this.pc = null;
    }
  }

  destroy(): void {
    this.destroyed = true;
    window.clearInterval(this.pingTimer);
    this.closeSockets();
    this.closePeer();
  }
}
