/**
 * Main game loop, input controller, online WebRTC sync bridge, audio/FX dispatch,
 * and Astro ClientRouter-safe mount/teardown for Roast & Bounce.
 */
import { createSynth } from './audio/synth';
import { MASTERS } from './data/masters';
import { PeggleRoom, type NetMessage } from './net/room';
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
  isTwoPlayerMode,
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
  MIN_AIM_ANGLE,
  type BoardOption,
  type BoardState,
  type GameMode,
  type MasterId,
  type PlayerIndex,
  type RelicId,
  type RunState,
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

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function startPeggle(root: HTMLElement): () => void {
  const find = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel);
  const canvas = find<HTMLCanvasElement>('[data-pg-canvas]');
  const overlay = find<HTMLElement>('[data-pg-overlay]');
  const overlayBody = find<HTMLElement>('[data-pg-overlay-body]');
  const hud = find<HTMLElement>('[data-pg-hud]');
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
  let setupMasters: [MasterId, MasterId] = ['snoopy', 'theo'];
  let setupRhythm: ShotRhythm = 'sync';
  let setupSeedText = '';
  let fastForward = false;
  let rightClickFast = false;
  let rerollCount = 1;
  let boardEndDelay = 0;

  // Input tracking
  const keys = new Set<string>();
  const touchFlip: [boolean, boolean] = [false, false];
  const activePointers = new Map<number, PlayerIndex>();

  // AI simultaneous aiming state
  let aiTargetAngle = Math.PI / 2;
  let aiThinkTimer = 0;
  let aiReadyToLock = false;
  const aiRng = createRng(Date.now() & 0xffffffff);

  // Online WebRTC room
  let room: PeggleRoom | null = null;
  let lastAimSend = 0;
  let lobbyState: OnlineLobbyState = {
    roomCode: randomRoomCode(),
    isHost: true,
    status: 'idle',
    detail: 'Host a room or enter a friend’s code.',
    mode: 'online-duel',
    rhythm: 'sync',
    localMaster: 'snoopy',
    remoteMaster: 'scout',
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

  function showOverlay(show: boolean): void {
    overlay?.classList.toggle('is-hidden', !show);
    if (!show && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (touchBar) {
      touchBar.classList.toggle('is-hidden', show || !board);
      touchBar.classList.toggle('is-duo', Boolean(board?.isTwoPlayer));
    }
    if (hud) hud.classList.toggle('is-dim', show);
  }

  function setStatus(text: string): void {
    if (statusEl) statusEl.textContent = text;
  }

  function isOnline(): boolean {
    return Boolean(room && room.isConnected() && run && run.mode.startsWith('online'));
  }

  function getLocalOwner(): PlayerIndex {
    return isOnline() && room ? room.localOwner : 0;
  }

  function updateHud(): void {
    if (!hud || !board || !run) return;
    const c0 = board.cannons[0];
    const c1 = board.cannons[1];
    const fever = getFeverMultiplier(board);

    const setTxt = (attr: string, val: string) => {
      const node = hud.querySelector<HTMLElement>(`[data-pg-h="${attr}"]`);
      if (node) node.textContent = val;
    };

    setTxt('stage', `${run.stage}${run.endless ? '∞' : `/${run.maxStages}`}`);
    setTxt('orange', String(board.orangeLeft));
    setTxt('fever', fever.label);
    setTxt('p1-score', c0.score.toLocaleString('en-US'));
    setTxt('p1-balls', String(c0.ballsLeft));
    setTxt('p1-name', MASTERS[c0.masterId].name);

    const p2Box = hud.querySelector<HTMLElement>('[data-pg-h="p2-box"]');
    if (p2Box) p2Box.hidden = !board.isTwoPlayer;
    if (c1) {
      setTxt('p2-score', c1.score.toLocaleString('en-US'));
      setTxt('p2-balls', String(c1.ballsLeft));
      setTxt('p2-name', MASTERS[c1.masterId].name);
    }

    if (seedBadge) {
      seedBadge.hidden = false;
      seedBadge.textContent = `Seed ${board.spec.seedCode}`;
    }

    // Helpful phase cue
    if (board.phase === 'aiming') {
      if (board.isTwoPlayer && board.shotRhythm === 'sync') {
        const l0 = c0.locked ? 'ready' : 'aiming';
        const l1 = c1?.locked ? 'ready' : 'aiming';
        setStatus(`P1 ${l0} · P2 ${l1}`);
      } else if (board.isTwoPlayer) {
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

    if (screenMode === 'title') {
      renderTitleScreen(overlayBody, save, {
        onMode: (mode) => {
          synth.unlock();
          setupMode = mode;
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
      renderSetupScreen(overlayBody, setupMode, setupMasters, setupRhythm, setupSeedText, {
        onBack: () => {
          screenMode = 'title';
          renderCurrentScreen();
        },
        onChangeMode: (m) => {
          setupMode = m;
          renderCurrentScreen();
        },
        onChangeMaster: (owner, id) => {
          setupMasters = owner === 0 ? [id, setupMasters[1]] : [setupMasters[0], id];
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
          startNewRun(seed, setupMode, setupMasters, setupRhythm);
        },
      });
    } else if (screenMode === 'lobby') {
      renderLobbyScreen(overlayBody, lobbyState, {
        onBack: () => {
          room?.destroy();
          room = null;
          lobbyState.status = 'idle';
          lobbyState.detail = 'Host a room or enter a friend’s code.';
          screenMode = 'title';
          renderCurrentScreen();
        },
        onHostRoom: () => {
          const code = randomRoomCode();
          lobbyState.roomCode = code;
          lobbyState.isHost = true;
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
          room?.send({ type: 'lobby', master: m });
          renderCurrentScreen();
        },
        onSelectMode: (m) => {
          lobbyState.mode = m;
          room?.send({ type: 'lobby', master: lobbyState.localMaster, mode: m });
          renderCurrentScreen();
        },
        onStartMatch: () => {
          if (!room || !lobbyState.isHost) return;
          const runSeed = (Date.now() ^ 0x51a7b3) >>> 0;
          const masters: [MasterId, MasterId] = [lobbyState.localMaster, lobbyState.remoteMaster];
          room.send({
            type: 'lobby',
            master: lobbyState.localMaster,
            mode: lobbyState.mode,
            rhythm: lobbyState.rhythm,
            runSeed,
            start: true,
          });
          startNewRun(runSeed, lobbyState.mode, masters, lobbyState.rhythm);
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
          startNewRun(freshSeed, run.mode, run.masters, run.shotRhythm);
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
        if (status === 'connected') {
          room?.send({ type: 'lobby', master: lobbyState.localMaster });
        }
        if (screenMode === 'lobby') renderCurrentScreen();
      },
      onPing: (ms: number) => {
        lobbyState.pingMs = ms;
        if (screenMode === 'lobby') renderCurrentScreen();
      },
      onMessage: (msg: NetMessage) => handleNetMessage(msg),
    };
  }

  function connectOnlineRoom(code: string, isHost: boolean): void {
    room?.destroy();
    room = new PeggleRoom(code, isHost, makeRoomCallbacks());
    void room.connectViaTrackers();
    renderCurrentScreen();
  }

  function handleNetMessage(msg: NetMessage): void {
    if (msg.type === 'lobby') {
      lobbyState.remoteMaster = msg.master;
      if (msg.mode) lobbyState.mode = msg.mode;
      if (msg.rhythm) lobbyState.rhythm = msg.rhythm;
      if (msg.start && msg.runSeed) {
        const masters: [MasterId, MasterId] = lobbyState.isHost
          ? [lobbyState.localMaster, msg.master]
          : [msg.master, lobbyState.localMaster];
        startNewRun(msg.runSeed, lobbyState.mode, masters, lobbyState.rhythm);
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
        const other = board.cannons[msg.owner === 0 ? 1 : 0];
        if (msg.locked && other && !other.locked && other.hurryTimer <= 0) {
          other.hurryTimer = HURRY_DURATION;
        }
      }
    } else if (msg.type === 'fire') {
      board.rngSeed = msg.volleySeed;
      fireVolley(board, [msg.p1Angle, msg.p2Angle]);
    } else if (msg.type === 'act') {
      touchFlip[msg.owner] = msg.flip;
      if (msg.phase) keys.add(msg.owner === 0 ? 'ShiftLeft' : 'ShiftRight');
      else keys.delete(msg.owner === 0 ? 'ShiftLeft' : 'ShiftRight');
    } else if (msg.type === 'sync') {
      const localCheck = boardChecksum(board);
      if (localCheck !== msg.checksum) {
        board.cannons[0].score = msg.scores[0];
        if (board.cannons[1]) board.cannons[1].score = msg.scores[1];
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
      startNewRun((Date.now() ^ 0x424242) >>> 0, run.mode, run.masters, run.shotRhythm);
    }
  }

  function startNewRun(seed: number, mode: GameMode, masters: [MasterId, MasterId], rhythm: ShotRhythm): void {
    run = createRoguelikeRun(seed, mode, masters, rhythm);
    rerollCount = 1;
    // Duel jumps straight onto the first generated board for instant action
    if (isDuelMode(mode) && run.mapChoices[0]) {
      launchBoardFromOption(run.mapChoices[0]);
    } else {
      // Launch straight into Stage 1 choice or map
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
    const isTwo = isTwoPlayerMode(run.mode);
    const spec = generateBoard({
      seed: opt.seed,
      stage: run.stage,
      archetype: opt.archetype,
      isDuel,
      isTwoPlayer: isTwo,
      relics: [...run.relics[0], ...run.relics[1]],
      forcedTwists: opt.twists.map((t) => t.id),
    });
    board = createBoardState(
      spec,
      run.mode,
      run.masters,
      run.relics,
      run.shotRhythm,
      run.stage,
      run.carryBalls[0],
    );
    fx.particles.length = 0;
    fx.popups.length = 0;
    fx.shockwaves.length = 0;
    fx.shake = 0;
    fx.flash = 0;
    boardEndDelay = 0;
    aiReadyToLock = false;
    aiThinkTimer = 0.5;
    screenMode = 'playing';
    renderCurrentScreen();
  }

  function goTitle(): void {
    board = null;
    run = null;
    if (seedBadge) seedBadge.hidden = true;
    screenMode = 'title';
    renderCurrentScreen();
  }

  function lockOrFire(owner: PlayerIndex): void {
    if (!board || screenMode !== 'playing') return;
    synth.unlock();
    const cannon = board.cannons[owner];
    if (!cannon || cannon.ballsLeft <= 0) return;

    if (!board.isTwoPlayer) {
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

    // Sync Fire mode: lock in until both cannons are locked, then fire at exact same tick
    if (board.phase !== 'aiming') return;
    if (cannon.locked) return;

    cannon.locked = true;
    cannon.lockedAngle = cannon.angle;
    const other = board.cannons[owner === 0 ? 1 : 0];
    if (other && !other.locked && other.hurryTimer <= 0) {
      other.hurryTimer = HURRY_DURATION;
    }
    if (isOnline()) {
      room?.send({ type: 'lock', owner, angle: cannon.angle, locked: true });
      if (room?.isHost && board.cannons.every((c) => c.locked || c.ballsLeft <= 0)) {
        const volleySeed = hashSeed(board.rngSeed, board.volleyCount + 1);
        board.rngSeed = volleySeed;
        const a0 = board.cannons[0].lockedAngle;
        const a1 = board.cannons[1]?.lockedAngle ?? a0;
        room.send({ type: 'fire', p1Angle: a0, p2Angle: a1, volleySeed, simTick: board.simTick });
        fireVolley(board, [a0, a1]);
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
        spawnBurst(fx, ev.x, ev.y, col, ev.kind === 'orange' ? 9 : 5, 160, reduced);
        if (ev.points >= 200) {
          spawnPopup(fx, ev.x, ev.y - 8, `+${ev.points}`, '#FFFDF5');
        }
      } else if (ev.type === 'armor-crack') {
        synth.playArmorCrack();
        spawnBurst(fx, ev.x, ev.y, '#E2E8F0', 7, 130, reduced);
      } else if (ev.type === 'bomb') {
        synth.playBomb();
        fx.shake = Math.max(fx.shake, reduced ? 2 : 11);
        fx.flash = Math.max(fx.flash, 0.7);
        fx.shockwaves.push({ x: ev.x, y: ev.y, r: 8, maxR: ev.radius, color: '#FF8A1F', life: 0.35, maxLife: 0.35 });
        spawnBurst(fx, ev.x, ev.y, '#FFC61A', 18, 260, reduced);
      } else if (ev.type === 'portal') {
        synth.playPortal();
        spawnBurst(fx, ev.x1, ev.y1, ev.color, 8, 130, reduced);
        spawnBurst(fx, ev.x2, ev.y2, ev.color, 8, 130, reduced);
      } else if (ev.type === 'bumper') {
        synth.playBumper();
        fx.shake = Math.max(fx.shake, reduced ? 1 : 4.5);
        spawnBurst(fx, ev.x, ev.y, '#FDE68A', 8, 170, reduced);
      } else if (ev.type === 'ball-clink') {
        synth.playBallClink();
        save.totalClinks += 1;
        unlockTrophy(save, 'mid-air-clink');
        fx.shake = Math.max(fx.shake, reduced ? 1 : 7);
        fx.shockwaves.push({ x: ev.x, y: ev.y, r: 6, maxR: 54, color: '#FFC61A', life: 0.32, maxLife: 0.32 });
        spawnBurst(fx, ev.x, ev.y, '#FFF8E6', 14, 240, reduced);
        spawnPopup(
          fx,
          ev.x,
          ev.y - 18,
          ev.bonusSpawned ? 'Clink + bonus ball!' : 'Mid-Air Clink!',
          '#14161F',
          true,
          '+15,000',
          '#FFC61A',
        );
      } else if (ev.type === 'power') {
        synth.playPower();
        fx.flash = Math.max(fx.flash, 0.4);
        spawnPopup(fx, BOARD_W / 2, 134, ev.label, '#FFFFFF', true, ev.detail, '#00684A');
      } else if (ev.type === 'mug-catch') {
        synth.playMugCatch();
        spawnBurst(fx, ev.x, ev.y, '#1FA864', 12, 190, reduced);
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
        for (let i = 0; i < 4; i++) {
          spawnBurst(fx, 160 + i * 160, 180 + (i % 2) * 80, ['#FFC61A', '#FF7A1F', '#1FA864', '#38BDF8'][i], 18, 280, reduced);
        }
      } else if (ev.type === 'fever-cup') {
        synth.playMugCatch();
        spawnPopup(fx, ev.x, ev.y - 16, `+${ev.points.toLocaleString('en-US')}`, '#14161F', true, undefined, '#FFC61A');
      } else if (ev.type === 'shot-end' && isOnline() && room?.isHost) {
        room.send({
          type: 'sync',
          checksum: boardChecksum(board),
          scores: [board.cannons[0].score, board.cannons[1]?.score ?? 0],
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
      if (run.totalScore[0] > save.bestSoloScore && !isDuelMode(run.mode)) {
        save.bestSoloScore = run.totalScore[0];
      }
      if (run.totalScore[0] >= 250000) unlockTrophy(save, 'high-caffeine');
      save.highestStage = Math.max(save.highestStage, run.stage);
      persistSave(save);
    } else if (board.phase === 'stage-fail') {
      run = recordStageFail(run, board);
      if (run.totalScore[0] > save.bestSoloScore && !isDuelMode(run.mode)) {
        save.bestSoloScore = run.totalScore[0];
      }
      persistSave(save);
    }
    screenMode = run.phase;
    renderCurrentScreen();
  }

  function pollInput(dt: number): StepInput {
    const flip: [boolean, boolean] = [touchFlip[0], touchFlip[1]];
    const phase: [boolean, boolean] = [false, false];
    if (!board || screenMode !== 'playing') return { flip, phase };

    const aimSpeed = 1.65;
    const localOwner = getLocalOwner();

    // Online mode: local keyboard controls only localOwner's cannon
    if (isOnline()) {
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
    } else {
      // Local Player 1 (A / D + W flip + Shift phase)
      const c0 = board.cannons[0];
      if (!c0.locked) {
        if (keys.has('KeyA') || (!board.isTwoPlayer && keys.has('ArrowLeft'))) {
          c0.angle = clamp(c0.angle + aimSpeed * dt, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
        }
        if (keys.has('KeyD') || (!board.isTwoPlayer && keys.has('ArrowRight'))) {
          c0.angle = clamp(c0.angle - aimSpeed * dt, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
        }
      }
      flip[0] = flip[0] || keys.has('KeyW') || (!board.isTwoPlayer && keys.has('ArrowUp'));
      phase[0] = keys.has('ShiftLeft') || (!board.isTwoPlayer && keys.has('Space'));

      // Local Player 2 (Arrow keys + Up flip) or AI
      const c1 = board.cannons[1];
      if (c1) {
        if (board.mode === 'ai-duel') {
          if (board.phase === 'aiming' && !c1.locked && c1.ballsLeft > 0) {
            if (!aiReadyToLock) {
              aiTargetAngle = chooseAiAngle(board, 1, aiRng);
              aiReadyToLock = true;
              aiThinkTimer = 0.6 + aiRng.float(0, 0.7);
            }
            const diff = aiTargetAngle - c1.angle;
            c1.angle += clamp(diff, -2.1 * dt, 2.1 * dt);
            aiThinkTimer -= dt;
            if (Math.abs(diff) < 0.03 && aiThinkTimer <= 0) {
              lockOrFire(1);
              aiReadyToLock = false;
            }
          } else if (board.phase === 'flying') {
            // AI opportunistically flips flippers
            flip[1] = board.balls.some((b) => b.active && b.y > BOARD_H - 135 && b.vy > 0);
          }
        } else {
          if (!c1.locked) {
            if (keys.has('ArrowLeft')) c1.angle = clamp(c1.angle + aimSpeed * dt, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
            if (keys.has('ArrowRight')) c1.angle = clamp(c1.angle - aimSpeed * dt, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
          }
          flip[1] = flip[1] || keys.has('ArrowUp');
          phase[1] = keys.has('ShiftRight');
        }
      }
    }

    // Optional Gamepad API polling (1–2 controllers)
    const pads = navigator.getGamepads?.() ?? [];
    for (let i = 0; i < Math.min(2, pads.length); i++) {
      const gp = pads[i];
      if (!gp) continue;
      const target = board.cannons[isOnline() ? localOwner : (i as PlayerIndex)];
      if (target && !target.locked && Math.abs(gp.axes[0] ?? 0) > 0.16) {
        target.angle = clamp(target.angle - gp.axes[0] * aimSpeed * dt, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
      }
      if (gp.buttons[0]?.pressed && board.phase === 'aiming' && target && !target.locked) {
        lockOrFire(target.owner);
      }
      if (gp.buttons[1]?.pressed && target) {
        flip[target.owner] = true;
      }
    }

    return { flip, phase };
  }

  // Keyboard listeners (capture phase stops Space/Arrow keys from scrolling page)
  window.addEventListener(
    'keydown',
    (e) => {
      if (screenMode !== 'playing' || !board) return;
      if (
        ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code) ||
        e.key === ' '
      ) {
        e.preventDefault();
      }
      keys.add(e.code);

      if (e.code === 'KeyF') {
        fastForward = true;
        fastBtn?.setAttribute('aria-pressed', 'true');
      } else if (e.code === 'Space' || e.key === ' ') {
        if (board.phase === 'aiming' || (board.isTwoPlayer && board.shotRhythm === 'free')) {
          lockOrFire(getLocalOwner());
        } else {
          touchFlip[getLocalOwner()] = true;
        }
      } else if (e.code === 'Enter' && board.isTwoPlayer && !isOnline() && board.mode !== 'ai-duel') {
        if (board.phase === 'aiming' || board.shotRhythm === 'free') {
          lockOrFire(1);
        } else {
          touchFlip[1] = true;
        }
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
      if (e.code === 'KeyF') {
        fastForward = false;
        fastBtn?.setAttribute('aria-pressed', 'false');
      } else if (e.code === 'Space') {
        touchFlip[getLocalOwner()] = false;
      } else if (e.code === 'Enter') {
        touchFlip[1] = false;
      }
    },
    { signal },
  );

  // Pointer aiming & split-screen multi-touch on canvas
  function canvasCoords(e: PointerEvent): { x: number; y: number } {
    const rect = canvas!.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * BOARD_W,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * BOARD_H,
    };
  }

  function aimAtPoint(owner: PlayerIndex, x: number, y: number): void {
    if (!board) return;
    const c = board.cannons[owner];
    if (!c || c.locked) return;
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
      const owner: PlayerIndex =
        board.isTwoPlayer && !isOnline() && board.mode !== 'ai-duel'
          ? pt.x < BOARD_W / 2
            ? 0
            : 1
          : getLocalOwner();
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
        const owner: PlayerIndex =
          board.isTwoPlayer && !isOnline() && board.mode !== 'ai-duel'
            ? pt.x < BOARD_W / 2
              ? 0
              : 1
            : getLocalOwner();
        aimAtPoint(owner, pt.x, pt.y);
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

  // Touch Fire/Flip buttons below canvas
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
      // Draw a subtle warm preview board behind the Title/Setup overlay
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
