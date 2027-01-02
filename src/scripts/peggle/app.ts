/**
 * Main game loop, 1–4 player input controller, online WebRTC star-topology bridge,
 * Master Seat Bar + Active Relics HUD, audio/FX dispatch, and Astro ClientRouter
 * mount/teardown for Roast & Bounce.
 */
import { createSynth } from './audio/synth';
import { MASTERS } from './data/masters';
import { RELICS } from './data/relics';
import { PeggleRoom, type LobbySeatInfo, type NetMessage } from './net/room';
import { loadSave, persistSave, unlockTrophy } from './save';
import { chooseAiAngle } from './sim/ai';
import { generateBoard } from './sim/generator';
import {
  boardChecksum,
  createBoardState,
  fireSingleBall,
  fireVolley,
  getFeverMultiplier,
  stepBoard,
} from './sim/physics';
import { createRng, hashSeed, randomRoomCode, seedFromCode } from './sim/rng';
import {
  advanceAfterStageResult,
  buyShopItem,
  continueEndless,
  createRoguelikeRun,
  isDuelMode,
  isMultiplayerMode,
  leaveShopToMap,
  pickDraftRelic,
  recordStageClear,
  recordStageFail,
  selectBoardOption,
} from './sim/run';
import {
  BOARD_H,
  BOARD_W,
  DT,
  HURRY_DURATION,
  MAX_AIM_ANGLE,
  MAX_PLAYERS,
  MIN_AIM_ANGLE,
  PLAYER_COLORS,
  type BoardOption,
  type BoardState,
  type GameMode,
  type MasterId,
  type PlayerCount,
  type PlayerIndex,
  type RelicId,
  type RunState,
  type SeatKind,
  type ShotRhythm,
  type StepInput,
} from './sim/types';
import {
  renderDraftScreen,
  renderEndScreen,
  renderLobbyScreen,
  renderMapScreen,
  renderSetupScreen,
  renderShopScreen,
  renderStageResultScreen,
  renderTitleScreen,
  type OnlineLobbyState,
} from './ui/screens';
import { preloadPeggleAssets } from './view/assets';
import {
  createVisualEffects,
  renderBoard,
  spawnBurst,
  spawnPopup,
  stepVisualEffects,
} from './view/renderer';

const DEFAULT_MASTERS: MasterId[] = ['snoopy', 'theo', 'scout', 'barista'];

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function makeDefaultRoster(): LobbySeatInfo[] {
  return [0, 1, 2, 3].map((i) => ({
    slot: i as PlayerIndex,
    occupied: i === 0,
    isAi: false,
    master: DEFAULT_MASTERS[i],
    pingMs: null,
  }));
}

export function startPeggle(root: HTMLElement): () => void {
  const find = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel);
  const canvas = find<HTMLCanvasElement>('[data-pg-canvas]');
  const overlay = find<HTMLElement>('[data-pg-overlay]');
  const overlayBody = find<HTMLElement>('[data-pg-overlay-body]');
  const hud = find<HTMLElement>('[data-pg-hud]');
  const seatsBar = find<HTMLElement>('[data-pg-seats]');
  const relicsBar = find<HTMLElement>('[data-pg-relics]');
  const seedBadge = find<HTMLElement>('[data-pg-seed]');
  const statusEl = find<HTMLElement>('[data-pg-status]');
  const soundBtn = find<HTMLButtonElement>('[data-pg-sound]');
  const fastBtn = find<HTMLButtonElement>('[data-pg-fast]');
  const menuBtn = find<HTMLButtonElement>('[data-pg-menu]');
  const touchBar = find<HTMLElement>('[data-pg-touch]');

  if (!canvas || !overlay || !overlayBody) return () => {};
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  const abort = new AbortController();
  const { signal } = abort;
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const save = loadSave();
  const synth = createSynth(save.settings.muted, save.settings.volume);
  const fx = createVisualEffects();
  preloadPeggleAssets();

  let run: RunState | null = null;
  let board: BoardState | null = null;
  let screenMode: 'title' | 'setup' | 'lobby' | 'playing' | 'map' | 'draft' | 'shop' | 'stage-result' | 'match-result' | 'run-over' = 'title';
  let setupMode: GameMode = 'roguelike';
  let setupPlayerCount: PlayerCount = 2;
  let setupSeats: SeatKind[] = ['human', 'human', 'human', 'human'];
  let setupMasters: MasterId[] = [...DEFAULT_MASTERS];
  let setupRhythm: ShotRhythm = 'sync';
  let setupSeedText = '';
  let fastForward = false;
  let rightClickFast = false;
  let rerollCount = 1;
  let boardEndDelay = 0;

  // Input tracking across up to 4 seats
  const keys = new Set<string>();
  const touchFlip: boolean[] = [false, false, false, false];
  const remotePhase: boolean[] = [false, false, false, false];
  const lastActSent: string[] = ['', '', '', ''];
  const activePointers = new Map<number, PlayerIndex>();

  // Per-seat AI simultaneous aiming state
  const aiTargetAngle: number[] = [Math.PI / 2, Math.PI / 2, Math.PI / 2, Math.PI / 2];
  const aiThinkTimer: number[] = [0, 0, 0, 0];
  const aiReadyToLock: boolean[] = [false, false, false, false];
  const aiRng = createRng(Date.now() & 0xffffffff);

  // Cached DOM keys so HUD updates don't churn images every frame
  let lastSeatsKey = '';
  let lastRelicsKey = '';

  // Online WebRTC star-topology room
  let room: PeggleRoom | null = null;
  let lastAimSend = 0;
  let lobbyState: OnlineLobbyState = {
    roomCode: randomRoomCode(),
    isHost: true,
    assignedSlot: 0,
    status: 'idle',
    detail: 'Host a room or enter a friend’s code.',
    mode: 'online-duel',
    rhythm: 'sync',
    localMaster: 'snoopy',
    roster: makeDefaultRoster(),
    pingMs: null,
    manualOffer: '',
    manualAnswer: '',
    manualOpen: false,
    inviteCopied: false,
  };

  // HiDPI canvas sizing (logical 800×620)
  function resizeCanvas(): void {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = BOARD_W * dpr;
    canvas.height = BOARD_H * dpr;
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeCanvas();

  function updateSoundBtn(): void {
    if (!soundBtn) return;
    soundBtn.textContent = save.settings.muted ? 'Sound: off' : 'Sound: on';
    soundBtn.setAttribute('aria-pressed', save.settings.muted ? 'false' : 'true');
  }
  updateSoundBtn();

  function isOnline(): boolean {
    return Boolean(room && room.isConnected() && run && run.mode.startsWith('online'));
  }

  function getLocalOwner(): PlayerIndex {
    return isOnline() && room ? room.localOwner : 0;
  }

  function syncTouchButtons(): void {
    if (!touchBar) return;
    const show = Boolean(board && screenMode === 'playing');
    touchBar.classList.toggle('is-hidden', !show);
    if (!board) return;
    const online = isOnline();
    const localOwner = getLocalOwner();
    let visibleCount = 0;
    touchBar.querySelectorAll<HTMLButtonElement>('[data-pg-fire]').forEach((b) => {
      const owner = Number(b.dataset.pgFire) as PlayerIndex;
      const cannon = board!.cannons[owner];
      const active = Boolean(cannon) && (online ? owner === localOwner : cannon.seat === 'human');
      b.hidden = !active;
      if (active) {
        visibleCount++;
        const m = MASTERS[cannon.masterId];
        b.textContent = `P${owner + 1} ${m.name} · fire / flip`;
      }
    });
    touchBar.dataset.count = String(visibleCount);
  }

  function showOverlay(show: boolean): void {
    overlay?.classList.toggle('is-hidden', !show);
    if (!show && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    syncTouchButtons();
    if (hud) {
      hud.hidden = show;
      hud.classList.remove('is-dim');
    }
    if (relicsBar) {
      if (show) {
        relicsBar.hidden = true;
      } else {
        lastRelicsKey = '';
        updateRelicsBar();
      }
    }
  }

  function setStatus(text: string): void {
    if (statusEl) statusEl.textContent = text;
  }

  function rebuildSeatsBar(): void {
    if (!seatsBar || !board) return;
    const frag = document.createDocumentFragment();
    for (const c of board.cannons) {
      const m = MASTERS[c.masterId];
      const plate = document.createElement('div');
      plate.className = 'pg-seat-plate';
      plate.dataset.seat = String(c.owner);
      plate.title = `Player ${c.owner + 1} - ${m.name}`;
      plate.style.setProperty('--pg-seat-color', PLAYER_COLORS[c.owner]);

      const img = document.createElement('img');
      img.className = 'pg-seat-avatar';
      img.src = m.portrait;
      img.alt = m.name;
      img.width = 34;
      img.height = 34;
      img.dataset.role = 'avatar';

      const info = document.createElement('div');
      info.className = 'pg-seat-info';

      const top = document.createElement('div');
      top.className = 'pg-seat-top';
      const label = document.createElement('span');
      label.className = 'pg-seat-label';
      label.textContent = m.name;
      top.append(label);

      if (c.seat === 'ai') {
        const cpu = document.createElement('span');
        cpu.className = 'pg-cpu-tag';
        cpu.textContent = 'CPU';
        top.append(cpu);
      }

      const ready = document.createElement('span');
      ready.className = 'pg-seat-ready';
      ready.dataset.role = 'ready';
      ready.setAttribute('aria-hidden', 'true');
      top.append(ready);

      const nums = document.createElement('div');
      nums.className = 'pg-seat-nums';
      const score = document.createElement('b');
      score.dataset.role = 'score';
      score.textContent = '0';
      const balls = document.createElement('span');
      balls.className = 'pg-seat-balls';
      balls.dataset.role = 'balls';
      balls.textContent = `${c.ballsLeft}●`;
      nums.append(score, balls);

      info.append(top, nums);
      plate.append(img, info);
      frag.append(plate);
    }
    seatsBar.replaceChildren(frag);
    seatsBar.dataset.count = String(board.playerCount);
  }

  function updateRelicsBar(): void {
    if (!relicsBar || !board) return;
    const parts: { owner: PlayerIndex; id: RelicId }[] = [];
    for (let i = 0; i < board.relics.length; i++) {
      for (const id of board.relics[i] ?? []) {
        parts.push({ owner: i as PlayerIndex, id });
      }
    }
    const key = parts.map((p) => `${p.owner}:${p.id}`).join(',');
    if (key === lastRelicsKey) return;
    lastRelicsKey = key;

    if (parts.length === 0) {
      relicsBar.hidden = true;
      relicsBar.replaceChildren();
      return;
    }
    relicsBar.hidden = false;
    const frag = document.createDocumentFragment();
    for (const p of parts) {
      const def = RELICS[p.id];
      if (!def) continue;
      const chip = document.createElement('span');
      chip.className = 'pg-relic-chip';
      chip.title = def.short;
      if (board.isMultiplayer) {
        const dot = document.createElement('span');
        dot.className = 'pg-seat-dot';
        dot.style.background = PLAYER_COLORS[p.owner];
        chip.append(dot);
      }
      chip.append(document.createTextNode(def.name));
      frag.append(chip);
    }
    relicsBar.replaceChildren(frag);
  }

  function updateHud(): void {
    if (!hud || !board || !run) return;
    const fever = getFeverMultiplier(board);

    const setTxt = (attr: string, val: string) => {
      const node = hud.querySelector<HTMLElement>(`[data-pg-h="${attr}"]`);
      if (node) node.textContent = val;
    };

    setTxt('stage', `${run.stage}${run.endless ? '∞' : `/${run.maxStages}`}`);
    setTxt('orange', String(board.orangeLeft));
    setTxt('fever', fever.label);

    if (seatsBar) {
      const seatsKey = board.cannons.map((c) => `${c.owner}:${c.masterId}:${c.seat}`).join('|');
      if (seatsKey !== lastSeatsKey) {
        lastSeatsKey = seatsKey;
        rebuildSeatsBar();
      }
      for (const c of board.cannons) {
        const plate = seatsBar.querySelector<HTMLElement>(`[data-seat="${c.owner}"]`);
        if (!plate) continue;
        plate.classList.toggle('is-locked', c.locked && board.phase === 'aiming');
        plate.classList.toggle('is-hurry', c.hurryTimer > 0 && !c.locked && board.phase === 'aiming');
        plate.classList.toggle('is-bounce', c.mood === 'happy' || c.mood === 'zoom');
        plate.classList.toggle('is-out', c.ballsLeft <= 0 && !board.balls.some((b) => b.active && b.owner === c.owner));

        const scoreEl = plate.querySelector<HTMLElement>('[data-role="score"]');
        if (scoreEl) {
          const pending =
            board.phase === 'flying' || board.phase === 'fever'
              ? Math.round(c.shotPegSum * Math.max(1, c.shotPegsHit) + c.styleBonusThisShot)
              : 0;
          scoreEl.textContent = (c.score + pending).toLocaleString('en-US');
        }
        const ballsEl = plate.querySelector<HTMLElement>('[data-role="balls"]');
        if (ballsEl) ballsEl.textContent = `${c.ballsLeft}●`;
        const readyEl = plate.querySelector<HTMLElement>('[data-role="ready"]');
        if (readyEl) {
          readyEl.textContent = board.isMultiplayer && board.shotRhythm === 'sync' && board.phase === 'aiming'
            ? c.locked
              ? '✓'
              : c.hurryTimer > 0
                ? `${Math.ceil(c.hurryTimer)}`
                : ''
            : '';
        }
        const avatar = plate.querySelector<HTMLImageElement>('[data-role="avatar"]');
        const m = MASTERS[c.masterId];
        if (avatar && m.moodSprites) {
          const wanted = m.moodSprites[c.mood] ?? m.portrait;
          if (!avatar.src.endsWith(wanted)) avatar.src = wanted;
        }
      }
    }

    updateRelicsBar();

    if (seedBadge) {
      seedBadge.hidden = false;
      seedBadge.textContent = `Seed ${board.spec.seedCode}`;
    }

    if (board.phase === 'aiming') {
      if (board.isMultiplayer && board.shotRhythm === 'sync') {
        const readyCount = board.cannons.filter((c) => c.locked || c.ballsLeft <= 0).length;
        setStatus(`Sync lock: ${readyCount}/${board.playerCount} ready`);
      } else if (board.isMultiplayer) {
        setStatus('Free fire: shoot whenever loaded!');
      } else {
        setStatus('Aim and fire');
      }
    } else if (board.phase === 'fever') {
      setStatus(board.feverUltra ? 'Ultra Extreme Fever!' : 'Extreme Fever!');
    } else {
      setStatus(fastForward || rightClickFast ? 'Fast forward' : 'In flight');
    }
  }

  function renderCurrentScreen(): void {
    if (!overlayBody) return;
    if (screenMode === 'playing') {
      showOverlay(false);
      updateHud();
      return;
    }
    showOverlay(true);
    if (seedBadge) seedBadge.hidden = true;
    if (screenMode === 'title') setStatus('Pick a table to start.');
    else if (screenMode === 'setup') setStatus('Choose Masters and players.');
    else if (screenMode === 'lobby') setStatus('Online room ready.');

    if (screenMode === 'title') {
      renderTitleScreen(overlayBody, save, {
        onMode: (mode) => {
          synth.unlock();
          setupMode = mode;
          if (mode === 'roguelike') {
            setupPlayerCount = 1;
            setupSeats = ['human', 'human', 'human', 'human'];
          } else if (mode === 'ai-duel') {
            setupPlayerCount = 4;
            setupSeats = ['human', 'ai', 'ai', 'ai'];
          } else {
            setupPlayerCount = Math.max(2, setupPlayerCount) as PlayerCount;
            setupSeats = ['human', 'human', 'human', 'human'];
          }
          screenMode = 'setup';
          renderCurrentScreen();
        },
        onOpenOnline: () => {
          synth.unlock();
          screenMode = 'lobby';
          renderCurrentScreen();
        },
      });
    } else if (screenMode === 'setup') {
      renderSetupScreen(
        overlayBody,
        setupMode,
        setupPlayerCount,
        setupSeats,
        setupMasters,
        setupRhythm,
        setupSeedText,
        {
          onBack: () => {
            screenMode = 'title';
            renderCurrentScreen();
          },
          onChangeMode: (m) => {
            setupMode = m;
            renderCurrentScreen();
          },
          onChangePlayerCount: (count) => {
            setupPlayerCount = count;
            renderCurrentScreen();
          },
          onChangeSeat: (owner, seat) => {
            setupSeats = setupSeats.slice();
            setupSeats[owner] = seat;
            renderCurrentScreen();
          },
          onChangeMaster: (owner, id) => {
            setupMasters = setupMasters.slice();
            setupMasters[owner] = id;
            renderCurrentScreen();
          },
          onChangeRhythm: (r) => {
            setupRhythm = r;
            renderCurrentScreen();
          },
          onChangeSeed: (s) => {
            setupSeedText = s;
          },
          onStart: () => {
            synth.unlock();
            const seed = setupSeedText.trim()
              ? seedFromCode(setupSeedText)
              : (Date.now() ^ Math.floor(Math.random() * 0xffffff)) >>> 0;
            const count: PlayerCount = setupMode === 'roguelike' ? 1 : setupPlayerCount;
            const masters = setupMasters.slice(0, count);
            const seats = setupSeats.slice(0, count);
            startNewRun(seed, setupMode, masters, setupRhythm, count, seats);
          },
        },
      );
    } else if (screenMode === 'lobby') {
      renderLobbyScreen(overlayBody, lobbyState, {
        onBack: () => {
          room?.destroy();
          room = null;
          lobbyState.status = 'idle';
          lobbyState.assignedSlot = 0;
          lobbyState.roster = makeDefaultRoster();
          lobbyState.detail = 'Host a room or enter a friend’s code.';
          screenMode = 'title';
          renderCurrentScreen();
        },
        onHostRoom: () => {
          const code = randomRoomCode();
          lobbyState.roomCode = code;
          lobbyState.isHost = true;
          lobbyState.assignedSlot = 0;
          lobbyState.roster = makeDefaultRoster();
          lobbyState.roster[0].master = lobbyState.localMaster;
          connectOnlineRoom(code, true);
        },
        onJoinRoom: (raw) => {
          const code = raw.trim().toUpperCase();
          if (!code) return;
          lobbyState.roomCode = code;
          lobbyState.isHost = false;
          connectOnlineRoom(code, false);
        },
        onCopyInvite: () => {
          const url = new URL(window.location.href);
          url.searchParams.set('room', lobbyState.roomCode);
          navigator.clipboard?.writeText(url.toString()).catch(() => {});
          lobbyState.inviteCopied = true;
          renderCurrentScreen();
          window.setTimeout(() => {
            lobbyState.inviteCopied = false;
            if (screenMode === 'lobby') renderCurrentScreen();
          }, 1800);
        },
        onSelectMaster: (m) => {
          lobbyState.localMaster = m;
          if (room?.isHost) {
            room.setHostOptions({ master: m });
          } else if (lobbyState.roster[lobbyState.assignedSlot]) {
            lobbyState.roster[lobbyState.assignedSlot].master = m;
            room?.send({ type: 'lobby', master: m });
          }
          renderCurrentScreen();
        },
        onSelectMode: (m) => {
          lobbyState.mode = m;
          room?.setHostOptions({ mode: m });
          renderCurrentScreen();
        },
        onSelectRhythm: (r) => {
          lobbyState.rhythm = r;
          room?.setHostOptions({ rhythm: r });
          renderCurrentScreen();
        },
        onToggleAiSeat: (slot) => {
          room?.toggleAiSeat(slot);
          if (room) lobbyState.roster = room.getRoster();
          renderCurrentScreen();
        },
        onStartMatch: () => {
          if (!room || !lobbyState.isHost) return;
          const roster = room.getRoster();
          const count = room.getPlayerCount();
          const masters = roster.slice(0, count).map((s) => s.master);
          const seats: SeatKind[] = roster.slice(0, count).map((s) => (s.isAi && !s.occupied ? 'ai' : 'human'));
          const runSeed = (Date.now() ^ 0x51a7b3) >>> 0;
          room.startMatch(runSeed);
          startNewRun(runSeed, lobbyState.mode, masters, lobbyState.rhythm, count, seats);
        },
        onToggleManual: () => {
          lobbyState.manualOpen = !lobbyState.manualOpen;
          renderCurrentScreen();
        },
        onCreateOffer: async () => {
          if (!room) {
            room = new PeggleRoom(lobbyState.roomCode, true, makeRoomCallbacks());
            lobbyState.isHost = true;
          }
          try {
            lobbyState.manualOffer = await room.createManualOffer();
            renderCurrentScreen();
          } catch (err) {
            lobbyState.detail = `Offer failed: ${String(err)}`;
            renderCurrentScreen();
          }
        },
        onAcceptOffer: async (offerCode) => {
          if (!room) {
            room = new PeggleRoom(lobbyState.roomCode, false, makeRoomCallbacks());
            lobbyState.isHost = false;
          }
          try {
            lobbyState.manualAnswer = await room.acceptManualOfferAndCreateAnswer(offerCode);
            renderCurrentScreen();
          } catch {
            lobbyState.detail = 'Invalid Offer code.';
            renderCurrentScreen();
          }
        },
        onAcceptAnswer: async (answerCode) => {
          try {
            await room?.acceptManualAnswer(answerCode);
          } catch {
            lobbyState.detail = 'Invalid Answer code.';
            renderCurrentScreen();
          }
        },
      });
    } else if (screenMode === 'map' && run) {
      renderMapScreen(overlayBody, run, (opt) => {
        pickMapBoard(opt, true);
      });
    } else if (screenMode === 'draft' && run) {
      renderDraftScreen(overlayBody, run, (owner, relicId) => {
        handleDraftPick(owner, relicId, true);
      });
    } else if (screenMode === 'shop' && run) {
      renderShopScreen(overlayBody, run, {
        onBuy: (itemId) => {
          if (!run) return;
          run = buyShopItem(run, itemId, rerollCount++);
          renderCurrentScreen();
        },
        onContinue: () => {
          if (!run) return;
          run = leaveShopToMap(run);
          if (isOnline()) room?.send({ type: 'pick', kind: 'shop-done', owner: getLocalOwner(), id: '' });
          screenMode = run.phase;
          renderCurrentScreen();
        },
      });
    } else if (screenMode === 'stage-result' && run) {
      renderStageResultScreen(
        overlayBody,
        run,
        () => {
          if (!run) return;
          run = advanceAfterStageResult(run);
          if (run.phase === 'playing' && run.currentBoardOption) {
            launchBoardFromOption(run.currentBoardOption);
          } else {
            screenMode = run.phase;
            renderCurrentScreen();
          }
        },
        () => goTitle(),
      );
    } else if ((screenMode === 'match-result' || screenMode === 'run-over') && run) {
      const victory = screenMode === 'run-over' && run.stage >= run.maxStages && Boolean(run.lastStageClear?.beansEarned);
      renderEndScreen(overlayBody, run, victory, screenMode === 'match-result', {
        onContinueEndless: () => {
          if (!run) return;
          run = continueEndless(run);
          screenMode = run.phase;
          renderCurrentScreen();
        },
        onRematch: () => {
          if (!run) return;
          if (isOnline()) room?.send({ type: 'rematch' });
          const freshSeed = (Date.now() ^ 0xabc123) >>> 0;
          startNewRun(freshSeed, run.mode, run.masters, run.shotRhythm, run.playerCount, run.seats);
        },
        onMenu: () => goTitle(),
      });
    }
  }

  function makeRoomCallbacks() {
    return {
      onStatus: (status: OnlineLobbyState['status'], detail?: string) => {
        lobbyState.status = status;
        if (detail) lobbyState.detail = detail;
        if (status === 'connected' && room && !room.isHost) {
          room.send({ type: 'lobby', master: lobbyState.localMaster });
        }
        if (screenMode === 'lobby') renderCurrentScreen();
      },
      onRoster: (roster: LobbySeatInfo[], assignedSlot: PlayerIndex) => {
        lobbyState.roster = roster;
        lobbyState.assignedSlot = assignedSlot;
        if (screenMode === 'lobby') renderCurrentScreen();
      },
      onPing: (ms: number, slot?: PlayerIndex) => {
        if (slot === undefined || slot === lobbyState.assignedSlot) {
          lobbyState.pingMs = ms;
        }
        if (screenMode === 'lobby') renderCurrentScreen();
      },
      onMessage: (msg: NetMessage) => handleNetMessage(msg),
    };
  }

  function connectOnlineRoom(code: string, isHost: boolean): void {
    room?.destroy();
    room = new PeggleRoom(code, isHost, makeRoomCallbacks());
    if (isHost) room.setHostOptions({ master: lobbyState.localMaster, mode: lobbyState.mode, rhythm: lobbyState.rhythm });
    void room.connectViaTrackers();
    renderCurrentScreen();
  }

  function handleNetMessage(msg: NetMessage): void {
    if (msg.type === 'welcome') {
      lobbyState.assignedSlot = msg.assignedSlot;
      lobbyState.roster = msg.roster;
      lobbyState.mode = msg.mode;
      lobbyState.rhythm = msg.rhythm;
      if (screenMode === 'lobby') renderCurrentScreen();
      return;
    }

    if (msg.type === 'roster') {
      lobbyState.roster = msg.roster;
      lobbyState.mode = msg.mode;
      lobbyState.rhythm = msg.rhythm;
      if (msg.start && msg.runSeed && msg.masters && msg.seats) {
        const count = msg.playerCount;
        startNewRun(
          msg.runSeed,
          msg.mode,
          msg.masters.slice(0, count),
          msg.rhythm,
          count,
          msg.seats.slice(0, count),
        );
      } else if (screenMode === 'lobby') {
        renderCurrentScreen();
      }
      return;
    }

    if (!board || !run) return;

    if (msg.type === 'aim') {
      const c = board.cannons[msg.owner];
      if (c && !c.locked) c.angle = msg.angle;
    } else if (msg.type === 'lock') {
      const c = board.cannons[msg.owner];
      if (c) {
        c.locked = msg.locked;
        c.lockedAngle = msg.angle;
        c.angle = msg.angle;
        if (msg.locked) {
          for (const other of board.cannons) {
            if (other.owner !== msg.owner && !other.locked && other.ballsLeft > 0 && other.hurryTimer <= 0) {
              other.hurryTimer = HURRY_DURATION;
            }
          }
        }
        if (room?.isHost && board.cannons.every((cn) => cn.locked || cn.ballsLeft <= 0)) {
          const volleySeed = hashSeed(board.rngSeed, board.volleyCount + 1);
          board.rngSeed = volleySeed;
          const angles = board.cannons.map((cn) => cn.lockedAngle);
          room.send({ type: 'fire', angles, volleySeed, simTick: board.simTick });
          fireVolley(board, angles);
          save.totalShots += 1;
        }
      }
    } else if (msg.type === 'fire') {
      board.rngSeed = msg.volleySeed;
      fireVolley(board, msg.angles);
    } else if (msg.type === 'act') {
      if (msg.owner >= 0 && msg.owner < MAX_PLAYERS) {
        touchFlip[msg.owner] = msg.flip;
        remotePhase[msg.owner] = msg.phase;
      }
    } else if (msg.type === 'sync') {
      const localCheck = boardChecksum(board);
      if (localCheck !== msg.checksum) {
        msg.scores.forEach((sc, i) => {
          if (board?.cannons[i]) board.cannons[i].score = sc;
        });
      }
    } else if (msg.type === 'pick') {
      if (msg.kind === 'map' && typeof msg.index === 'number') {
        const opt = run.mapChoices[msg.index];
        if (opt) pickMapBoard(opt, false);
      } else if (msg.kind === 'relic') {
        handleDraftPick(msg.owner, msg.id as RelicId, false);
      } else if (msg.kind === 'shop-done') {
        run = leaveShopToMap(run);
        screenMode = run.phase;
        renderCurrentScreen();
      }
    } else if (msg.type === 'rematch') {
      startNewRun((Date.now() ^ 0x424242) >>> 0, run.mode, run.masters, run.shotRhythm, run.playerCount, run.seats);
    }
  }

  function startNewRun(
    seed: number,
    mode: GameMode,
    masters: readonly MasterId[],
    rhythm: ShotRhythm,
    playerCount?: PlayerCount,
    seats?: readonly SeatKind[],
  ): void {
    run = createRoguelikeRun(seed, mode, masters, rhythm, playerCount, seats);
    rerollCount = 1;
    // Party Duel jumps straight onto the first generated board for instant action
    if (isDuelMode(mode) && run.mapChoices[0]) {
      launchBoardFromOption(run.mapChoices[0]);
    } else {
      screenMode = 'map';
      renderCurrentScreen();
    }
  }

  function pickMapBoard(opt: BoardOption, broadcast: boolean): void {
    if (!run) return;
    if (broadcast && isOnline()) {
      const index = run.mapChoices.findIndex((c) => c.seed === opt.seed);
      room?.send({ type: 'pick', kind: 'map', owner: getLocalOwner(), id: opt.archetype, index: Math.max(0, index) });
    }
    run = selectBoardOption(run, opt);
    launchBoardFromOption(opt);
  }

  function handleDraftPick(owner: PlayerIndex, relicId: RelicId, broadcast: boolean): void {
    if (!run) return;
    if (broadcast && isOnline()) {
      room?.send({ type: 'pick', kind: 'relic', owner, id: relicId });
    }
    run = pickDraftRelic(run, owner, relicId);
    if (run.phase === 'playing' && run.currentBoardOption) {
      launchBoardFromOption(run.currentBoardOption);
    } else {
      screenMode = run.phase;
      renderCurrentScreen();
    }
  }

  function launchBoardFromOption(opt: BoardOption): void {
    if (!run) return;
    const isDuel = isDuelMode(run.mode);
    const isMulti = isMultiplayerMode(run.mode);
    const flatRelics = run.relics.reduce<RelicId[]>((acc, list) => acc.concat(list), []);
    const spec = generateBoard({
      seed: opt.seed,
      stage: run.stage,
      archetype: opt.archetype,
      isDuel,
      isTwoPlayer: isMulti,
      playerCount: run.playerCount,
      relics: flatRelics,
      forcedTwists: opt.twists.map((t) => t.id),
    });
    board = createBoardState(
      spec,
      run.mode,
      run.masters,
      run.relics,
      run.shotRhythm,
      run.stage,
      run.carryBalls[0] ?? 10,
      run.playerCount,
      run.seats,
    );
    fx.particles.length = 0;
    fx.popups.length = 0;
    fx.shockwaves.length = 0;
    fx.shake = 0;
    fx.flash = 0;
    boardEndDelay = 0;
    lastSeatsKey = '';
    lastRelicsKey = '';
    for (let i = 0; i < MAX_PLAYERS; i++) {
      aiReadyToLock[i] = false;
      aiThinkTimer[i] = 0.35 + i * 0.16;
      touchFlip[i] = false;
      remotePhase[i] = false;
    }
    screenMode = 'playing';
    renderCurrentScreen();
  }

  function goTitle(): void {
    board = null;
    run = null;
    lastSeatsKey = '';
    lastRelicsKey = '';
    if (seedBadge) seedBadge.hidden = true;
    if (relicsBar) relicsBar.hidden = true;
    screenMode = 'title';
    renderCurrentScreen();
  }

  function lockOrFire(owner: PlayerIndex): void {
    if (!board || screenMode !== 'playing') return;
    synth.unlock();
    const cannon = board.cannons[owner];
    if (!cannon || cannon.ballsLeft <= 0) return;

    if (!board.isMultiplayer) {
      if (board.phase === 'aiming') {
        fireVolley(board, [cannon.angle]);
        save.totalShots += 1;
        persistSave(save);
      }
      return;
    }

    if (board.shotRhythm === 'free') {
      fireSingleBall(board, owner, cannon.angle);
      save.totalShots += 1;
      return;
    }

    // Sync Fire mode: lock in until every active cannon locks, then fire on exact same tick
    if (board.phase !== 'aiming' || cannon.locked) return;

    cannon.locked = true;
    cannon.lockedAngle = cannon.angle;
    for (const other of board.cannons) {
      if (other.owner !== owner && !other.locked && other.ballsLeft > 0 && other.hurryTimer <= 0) {
        other.hurryTimer = HURRY_DURATION;
      }
    }

    if (isOnline()) {
      room?.send({ type: 'lock', owner, angle: cannon.angle, locked: true });
      if (room?.isHost && board.cannons.every((c) => c.locked || c.ballsLeft <= 0)) {
        const volleySeed = hashSeed(board.rngSeed, board.volleyCount + 1);
        board.rngSeed = volleySeed;
        const angles = board.cannons.map((c) => c.lockedAngle);
        room.send({ type: 'fire', angles, volleySeed, simTick: board.simTick });
        fireVolley(board, angles);
        save.totalShots += 1;
      }
      return;
    }

    if (board.cannons.every((c) => c.locked || c.ballsLeft <= 0)) {
      fireVolley(board, board.cannons.map((c) => c.lockedAngle));
      save.totalShots += 1;
    }
  }

  function processSimEvents(): void {
    if (!board || board.events.length === 0) return;
    const reduced = reducedMotionQuery.matches || save.settings.reducedShake;
    const events = board.events.splice(0, board.events.length);

    for (const ev of events) {
      if (ev.type === 'fire') {
        synth.playFire(ev.heavy, ev.fireball);
      } else if (ev.type === 'peg-hit') {
        synth.playPeg(ev.kind, ev.comboIndex);
        const col =
          ev.kind === 'orange'
            ? '#FF8A1F'
            : ev.kind === 'green'
              ? '#1FA864'
              : ev.kind === 'purple'
                ? '#C084FC'
                : ev.kind === 'star'
                  ? '#FFC61A'
                  : '#60A5FA';
        const shape = ev.kind === 'star' || ev.kind === 'purple' ? 'spark' : 'dot';
        spawnBurst(fx, ev.x, ev.y, col, ev.kind === 'orange' ? 10 : 5, 165, reduced, shape);
        if (ev.points >= 200) {
          spawnPopup(fx, ev.x, ev.y - 8, `+${ev.points}`, '#FFFDF5');
        }
      } else if (ev.type === 'armor-crack') {
        synth.playArmorCrack();
        spawnBurst(fx, ev.x, ev.y, '#E2E8F0', 9, 145, reduced, 'shard');
      } else if (ev.type === 'bomb') {
        synth.playBomb();
        fx.shake = Math.max(fx.shake, reduced ? 2 : 11);
        fx.flash = Math.max(fx.flash, 0.72);
        fx.shockwaves.push({ x: ev.x, y: ev.y, r: 8, maxR: ev.radius, color: '#FF8A1F', life: 0.36, maxLife: 0.36 });
        spawnBurst(fx, ev.x, ev.y, '#FFC61A', 18, 260, reduced, 'spark');
      } else if (ev.type === 'portal') {
        synth.playPortal();
        spawnBurst(fx, ev.x1, ev.y1, ev.color, 8, 130, reduced, 'spark');
        spawnBurst(fx, ev.x2, ev.y2, ev.color, 8, 130, reduced, 'spark');
      } else if (ev.type === 'bumper') {
        synth.playBumper();
        fx.shake = Math.max(fx.shake, reduced ? 1 : 4.5);
        spawnBurst(fx, ev.x, ev.y, '#FDE68A', 8, 170, reduced, 'spark');
      } else if (ev.type === 'ball-clink') {
        synth.playBallClink();
        save.totalClinks += 1;
        unlockTrophy(save, 'mid-air-clink');
        const chainLabel =
          ev.chain >= 3
            ? 'Quad Chaos!'
            : ev.chain === 2
              ? 'Triple Clink!'
              : ev.bonusSpawned
                ? 'Clink + bonus ball!'
                : 'Mid-Air Clink!';
        const chainPts = ev.chain >= 3 ? '+50,000' : ev.chain === 2 ? '+30,000' : '+15,000';
        fx.shake = Math.max(fx.shake, reduced ? 1 : Math.min(12, 6 + ev.chain * 2));
        fx.shockwaves.push({
          x: ev.x,
          y: ev.y,
          r: 6,
          maxR: 54 + ev.chain * 14,
          color: '#FFC61A',
          life: 0.34,
          maxLife: 0.34,
        });
        spawnBurst(fx, ev.x, ev.y, '#FFF8E6', 16, 250, reduced, 'spark');
        spawnPopup(fx, ev.x, ev.y - 18, chainLabel, '#14161F', true, chainPts, '#FFC61A');
      } else if (ev.type === 'power') {
        synth.playPower();
        fx.flash = Math.max(fx.flash, 0.4);
        spawnPopup(fx, BOARD_W / 2, 134, ev.label, '#FFFFFF', true, ev.detail, '#00684A');
      } else if (ev.type === 'mug-catch') {
        synth.playMugCatch();
        spawnBurst(fx, ev.x, ev.y, '#1FA864', 12, 190, reduced, 'dot');
        spawnPopup(
          fx,
          ev.x,
          ev.y - 24,
          'Free ball!',
          '#FFFFFF',
          true,
          ev.bonus > 0 ? `+${ev.bonus} Good Boy!` : undefined,
          '#00684A',
        );
      } else if (ev.type === 'style-shot') {
        synth.playStyleShot();
        spawnPopup(fx, ev.x, ev.y - 18, ev.label, '#FFFFFF', true, `+${ev.points.toLocaleString('en-US')}`, '#14508F');
      } else if (ev.type === 'coin-flip') {
        synth.playCoinFlip(ev.won);
        spawnPopup(
          fx,
          board.cannons[ev.owner]?.x ?? BOARD_W / 2,
          170,
          ev.won ? 'Coin flip: Free ball!' : 'Coin flip: Miss',
          '#FFFFFF',
          true,
          undefined,
          ev.won ? '#00684A' : '#6A4023',
        );
      } else if (ev.type === 'slowmo' && ev.active) {
        synth.playSlowMoPulse();
      } else if (ev.type === 'star-bonus') {
        synth.playStarBonus();
        fx.flash = Math.max(fx.flash, 0.6);
      } else if (ev.type === 'fever') {
        synth.playFanfare(ev.fanfare);
        fx.flash = 1;
        fx.shake = reduced ? 2 : 12;
        const colors = ['#FFC61A', '#FF7A1F', '#1FA864', '#38BDF8', '#FB7185', '#A78BFA'];
        for (let i = 0; i < 6; i++) {
          spawnBurst(fx, 110 + i * 116, 175 + (i % 2) * 85, colors[i], 16, 285, reduced, 'confetti');
        }
      } else if (ev.type === 'fever-cup') {
        synth.playMugCatch();
        spawnPopup(fx, ev.x, ev.y - 16, `+${ev.points.toLocaleString('en-US')}`, '#14161F', true, undefined, '#FFC61A');
      } else if (ev.type === 'shot-end' && isOnline() && room?.isHost) {
        room.send({
          type: 'sync',
          checksum: boardChecksum(board),
          scores: board.cannons.map((c) => c.score),
        });
      }
    }
  }

  function handleBoardEnded(): void {
    if (!board || !run) return;
    if (board.phase === 'stage-clear') {
      run = recordStageClear(run, board);
      unlockTrophy(save, 'first-pour');
      if (board.clearStats?.ace) {
        save.aceClears += 1;
        unlockTrophy(save, 'ace-roaster');
      }
      if (board.clearStats?.fullClear) {
        save.fullClears += 1;
        unlockTrophy(save, 'spotless-cup');
      }
      if (!run.endless && run.stage >= run.maxStages && !isDuelMode(run.mode)) {
        save.runsWon += 1;
        unlockTrophy(save, 'morning-champ');
      }
      const p0Total = run.totalScore[0] ?? 0;
      if (p0Total > save.bestSoloScore && !isDuelMode(run.mode)) {
        save.bestSoloScore = p0Total;
      }
      if (p0Total >= 250000) unlockTrophy(save, 'high-caffeine');
      save.highestStage = Math.max(save.highestStage, run.stage);
      persistSave(save);
    } else if (board.phase === 'stage-fail') {
      run = recordStageFail(run, board);
      const p0Total = run.totalScore[0] ?? 0;
      if (p0Total > save.bestSoloScore && !isDuelMode(run.mode)) {
        save.bestSoloScore = p0Total;
      }
      persistSave(save);
    }
    screenMode = run.phase;
    renderCurrentScreen();
  }

  function pollInput(dt: number): StepInput {
    const flip = [touchFlip[0], touchFlip[1], touchFlip[2], touchFlip[3]];
    const phase = [remotePhase[0], remotePhase[1], remotePhase[2], remotePhase[3]];
    if (!board || screenMode !== 'playing') return { flip, phase };

    const aimSpeed = 1.65;
    const online = isOnline();
    const localOwner = getLocalOwner();

    if (online) {
      const c = board.cannons[localOwner];
      if (c && !c.locked) {
        let dir = 0;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) dir += 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) dir -= 1;
        if (dir !== 0) {
          c.angle = clamp(c.angle + dir * aimSpeed * dt, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
          const now = performance.now();
          if (now - lastAimSend > 50) {
            lastAimSend = now;
            room?.send({ type: 'aim', owner: localOwner, angle: c.angle });
          }
        }
      }
      flip[localOwner] = flip[localOwner] || keys.has('KeyW') || keys.has('ArrowUp');
      phase[localOwner] = keys.has('ShiftLeft') || keys.has('ShiftRight');

      const actSig = `${flip[localOwner] ? 1 : 0}:${phase[localOwner] ? 1 : 0}`;
      if (actSig !== lastActSent[localOwner]) {
        lastActSent[localOwner] = actSig;
        room?.send({ type: 'act', owner: localOwner, flip: flip[localOwner], phase: phase[localOwner] });
      }

      // Host also drives any AI seats online
      if (room?.isHost) {
        for (const cn of board.cannons) {
          if (cn.seat === 'ai') stepAiSeat(cn.owner, dt, flip);
        }
      }
    } else {
      for (const c of board.cannons) {
        const i = c.owner;
        if (c.seat === 'ai') {
          stepAiSeat(i, dt, flip);
          continue;
        }
        if (i === 0) {
          if (!c.locked) {
            if (keys.has('KeyA') || (!board.isMultiplayer && keys.has('ArrowLeft'))) {
              c.angle = clamp(c.angle + aimSpeed * dt, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
            }
            if (keys.has('KeyD') || (!board.isMultiplayer && keys.has('ArrowRight'))) {
              c.angle = clamp(c.angle - aimSpeed * dt, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
            }
          }
          flip[0] = flip[0] || keys.has('KeyW') || (!board.isMultiplayer && keys.has('ArrowUp'));
          phase[0] = keys.has('ShiftLeft') || (!board.isMultiplayer && keys.has('Space'));
        } else if (i === 1) {
          if (!c.locked) {
            if (keys.has('ArrowLeft')) c.angle = clamp(c.angle + aimSpeed * dt, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
            if (keys.has('ArrowRight')) c.angle = clamp(c.angle - aimSpeed * dt, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
          }
          flip[1] = flip[1] || keys.has('ArrowUp');
          phase[1] = keys.has('ShiftRight');
        } else if (i === 2) {
          if (!c.locked) {
            if (keys.has('KeyJ')) c.angle = clamp(c.angle + aimSpeed * dt, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
            if (keys.has('KeyL')) c.angle = clamp(c.angle - aimSpeed * dt, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
          }
          flip[2] = flip[2] || keys.has('KeyI');
          phase[2] = keys.has('KeyU');
        } else if (i === 3) {
          if (!c.locked) {
            if (keys.has('KeyV') || keys.has('Numpad4')) c.angle = clamp(c.angle + aimSpeed * dt, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
            if (keys.has('KeyN') || keys.has('Numpad6')) c.angle = clamp(c.angle - aimSpeed * dt, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
          }
          flip[3] = flip[3] || keys.has('KeyG') || keys.has('Numpad8');
          phase[3] = keys.has('KeyH');
        }
      }
    }

    // Optional Gamepad API polling (up to 4 controllers)
    const pads = navigator.getGamepads?.() ?? [];
    for (let i = 0; i < Math.min(4, pads.length); i++) {
      const gp = pads[i];
      if (!gp) continue;
      const target = board.cannons[online ? localOwner : (i as PlayerIndex)];
      if (!target || target.seat === 'ai') continue;
      if (!target.locked && Math.abs(gp.axes[0] ?? 0) > 0.16) {
        target.angle = clamp(target.angle - gp.axes[0] * aimSpeed * dt, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
      }
      if (gp.buttons[0]?.pressed && (board.phase === 'aiming' || board.shotRhythm === 'free') && !target.locked) {
        lockOrFire(target.owner);
      }
      if (gp.buttons[1]?.pressed) {
        flip[target.owner] = true;
      }
    }

    return { flip, phase };
  }

  function stepAiSeat(owner: PlayerIndex, dt: number, flip: boolean[]): void {
    if (!board) return;
    const c = board.cannons[owner];
    if (!c) return;
    if ((board.phase === 'aiming' || (board.isMultiplayer && board.shotRhythm === 'free')) && !c.locked && c.ballsLeft > 0) {
      if (!aiReadyToLock[owner]) {
        aiTargetAngle[owner] = chooseAiAngle(board, owner, aiRng);
        aiReadyToLock[owner] = true;
        aiThinkTimer[owner] = 0.45 + aiRng.float(0, 0.75);
      }
      const diff = aiTargetAngle[owner] - c.angle;
      c.angle += clamp(diff, -2.2 * dt, 2.2 * dt);
      aiThinkTimer[owner] -= dt;
      if (Math.abs(diff) < 0.03 && aiThinkTimer[owner] <= 0) {
        lockOrFire(owner);
        aiReadyToLock[owner] = false;
      }
    } else if (board.phase === 'flying') {
      flip[owner] = board.balls.some((b) => b.active && b.y > BOARD_H - 135 && b.vy > 0);
    }
  }

  // Keyboard listeners (capture phase stops Space/Arrow keys from scrolling page)
  window.addEventListener(
    'keydown',
    (e) => {
      if (screenMode !== 'playing' || !board) return;
      if (
        ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Backquote'].includes(e.code) ||
        e.key === ' '
      ) {
        e.preventDefault();
      }
      keys.add(e.code);

      if (e.code === 'KeyF' || e.code === 'Backquote') {
        fastForward = true;
        fastBtn?.setAttribute('aria-pressed', 'true');
      } else if (e.code === 'Space' || e.key === ' ') {
        const owner = getLocalOwner();
        if (board.phase === 'aiming' || (board.isMultiplayer && board.shotRhythm === 'free')) {
          lockOrFire(owner);
        } else {
          touchFlip[owner] = true;
        }
      } else if (e.code === 'Enter' && !isOnline() && board.cannons[1]?.seat === 'human') {
        if (board.phase === 'aiming' || board.shotRhythm === 'free') lockOrFire(1);
        else touchFlip[1] = true;
      } else if (e.code === 'KeyK' && !isOnline() && board.cannons[2]?.seat === 'human') {
        if (board.phase === 'aiming' || board.shotRhythm === 'free') lockOrFire(2);
        else touchFlip[2] = true;
      } else if (
        (e.code === 'KeyB' || e.code === 'Numpad5' || e.code === 'Numpad0') &&
        !isOnline() &&
        board.cannons[3]?.seat === 'human'
      ) {
        if (board.phase === 'aiming' || board.shotRhythm === 'free') lockOrFire(3);
        else touchFlip[3] = true;
      } else if (e.code === 'Escape') {
        screenMode = 'title';
        renderCurrentScreen();
      }
    },
    { signal, capture: true },
  );

  window.addEventListener(
    'keyup',
    (e) => {
      keys.delete(e.code);
      if (e.code === 'KeyF' || e.code === 'Backquote') {
        fastForward = false;
        fastBtn?.setAttribute('aria-pressed', 'false');
      } else if (e.code === 'Space') {
        touchFlip[getLocalOwner()] = false;
      } else if (e.code === 'Enter') {
        touchFlip[1] = false;
      } else if (e.code === 'KeyK') {
        touchFlip[2] = false;
      } else if (e.code === 'KeyB' || e.code === 'Numpad5' || e.code === 'Numpad0') {
        touchFlip[3] = false;
      }
    },
    { signal },
  );

  // Pointer aiming & 1–4 zone split-screen multi-touch on canvas
  function canvasCoords(e: PointerEvent): { x: number; y: number } {
    const rect = canvas!.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * BOARD_W,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * BOARD_H,
    };
  }

  function pointerOwner(x: number): PlayerIndex {
    if (!board || !board.isMultiplayer || isOnline()) return getLocalOwner();
    const humans = board.cannons.filter((c) => c.seat === 'human');
    if (humans.length <= 1) return humans[0]?.owner ?? 0;
    const zone = Math.min(board.playerCount - 1, Math.max(0, Math.floor((x / BOARD_W) * board.playerCount))) as PlayerIndex;
    if (board.cannons[zone]?.seat === 'human') return zone;
    let best = humans[0];
    let bestDist = Infinity;
    for (const h of humans) {
      const d = Math.abs(h.x - x);
      if (d < bestDist) {
        bestDist = d;
        best = h;
      }
    }
    return best.owner;
  }

  function aimAtPoint(owner: PlayerIndex, x: number, y: number): void {
    if (!board) return;
    const c = board.cannons[owner];
    if (!c || c.locked || c.seat === 'ai') return;
    const ang = Math.atan2(Math.max(12, y - c.y), x - c.x);
    c.angle = clamp(ang, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
    if (isOnline()) {
      const now = performance.now();
      if (now - lastAimSend > 50) {
        lastAimSend = now;
        room?.send({ type: 'aim', owner, angle: c.angle });
      }
    }
  }

  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!board || screenMode !== 'playing') return;
      synth.unlock();
      if (e.button === 2) {
        rightClickFast = true;
        return;
      }
      const pt = canvasCoords(e);
      const owner = pointerOwner(pt.x);
      activePointers.set(e.pointerId, owner);
      aimAtPoint(owner, pt.x, pt.y);
      if (e.pointerType === 'mouse' && (board.phase === 'aiming' || board.shotRhythm === 'free')) {
        lockOrFire(owner);
      }
    },
    { signal },
  );

  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (!board || screenMode !== 'playing') return;
      const pt = canvasCoords(e);
      const tracked = activePointers.get(e.pointerId);
      if (tracked !== undefined) {
        aimAtPoint(tracked, pt.x, pt.y);
      } else if (e.pointerType === 'mouse') {
        aimAtPoint(pointerOwner(pt.x), pt.x, pt.y);
      }
    },
    { signal },
  );

  window.addEventListener(
    'pointerup',
    (e) => {
      if (e.button === 2) rightClickFast = false;
      activePointers.delete(e.pointerId);
    },
    { signal },
  );

  canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });

  // Touch Fire/Flip buttons below canvas (P1..P4)
  if (touchBar) {
    touchBar.querySelectorAll<HTMLButtonElement>('[data-pg-fire]').forEach((b) => {
      const owner = Number(b.dataset.pgFire) as PlayerIndex;
      b.addEventListener(
        'pointerdown',
        (e) => {
          e.preventDefault();
          if (!board) return;
          if (board.phase === 'aiming' || board.shotRhythm === 'free') lockOrFire(owner);
          else touchFlip[owner] = true;
        },
        { signal },
      );
      b.addEventListener('pointerup', () => { touchFlip[owner] = false; }, { signal });
      b.addEventListener('pointercancel', () => { touchFlip[owner] = false; }, { signal });
    });
  }

  // Command bar controls
  soundBtn?.addEventListener(
    'click',
    () => {
      save.settings.muted = !save.settings.muted;
      synth.setMuted(save.settings.muted);
      persistSave(save);
      updateSoundBtn();
    },
    { signal },
  );

  fastBtn?.addEventListener(
    'click',
    () => {
      fastForward = !fastForward;
      fastBtn.setAttribute('aria-pressed', fastForward ? 'true' : 'false');
    },
    { signal },
  );

  menuBtn?.addEventListener(
    'click',
    () => {
      if (screenMode === 'playing') {
        screenMode = 'title';
        renderCurrentScreen();
      } else {
        goTitle();
      }
    },
    { signal },
  );

  window.addEventListener('resize', resizeCanvas, { signal });

  // Check URL ?room=CODE deep link
  const params = new URLSearchParams(window.location.search);
  const urlRoom = params.get('room');
  if (urlRoom && /^[a-z0-9]{4,8}$/i.test(urlRoom)) {
    lobbyState.roomCode = urlRoom.toUpperCase();
    lobbyState.isHost = false;
    screenMode = 'lobby';
    connectOnlineRoom(lobbyState.roomCode, false);
  } else {
    renderCurrentScreen();
  }

  // Fixed-timestep animation loop
  let rafId = 0;
  let lastTime = performance.now();
  let accumulator = 0;

  function frame(now: number): void {
    const rawElapsed = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    if (board && screenMode === 'playing') {
      const inputs = pollInput(rawElapsed);
      const speedMult = fastForward || rightClickFast ? 2.8 : 1;
      accumulator += rawElapsed * speedMult;

      let steps = 0;
      while (accumulator >= DT && steps < 10) {
        stepBoard(board, DT, inputs);
        accumulator -= DT;
        steps++;
      }

      processSimEvents();
      stepVisualEffects(fx, rawElapsed, reducedMotionQuery.matches || save.settings.reducedShake);
      updateHud();

      if (board.phase === 'stage-clear' || board.phase === 'stage-fail') {
        boardEndDelay += rawElapsed;
        if (boardEndDelay > 1.25) {
          boardEndDelay = 0;
          handleBoardEnded();
        }
      }

      renderBoard(ctx!, board, fx, reducedMotionQuery.matches || save.settings.reducedShake);
    } else if (ctx) {
      ctx.fillStyle = '#261812';
      ctx.fillRect(0, 0, BOARD_W, BOARD_H);
      ctx.strokeStyle = 'rgba(241, 177, 43, 0.25)';
      ctx.lineWidth = 3;
      ctx.strokeRect(8, 8, BOARD_W - 16, BOARD_H - 16);
    }

    rafId = requestAnimationFrame(frame);
  }
  rafId = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(rafId);
    abort.abort();
    room?.destroy();
    synth.destroy();
  };
}
