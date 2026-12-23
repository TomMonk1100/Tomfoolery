import { Container, Sprite, Texture, Ticker, WebGLRenderer } from 'pixi.js';
import { createPorchlightAudio } from './audio';
import { createCast, sizeAt, type SceneName } from './cast';
import { frame, ROOM } from './composition';
import { resolveFixture, resolveLiveLight, type LightState, type Point, type PropOffsets } from './lighting';
import { CYCLE_SECONDS, sampleMotion } from './motion';
import { composeDesignCanvas, DesignTextureCache } from './art/motifs';
import { floorPoint, gridPoint } from './art/furniture/place';
import { EXTRA_PLATE_CENTER } from './art/table';
import { createOverlay } from './overlay';
import { createIndexedDBBlobStore, createMemoryBlobStore, type BlobStore, type BlobUsage, type StoredBlobRecord } from './save/blobs';
import { createBrowserChannel, createBrowserLocks } from './save/bus';
import { parseArtworkBackup, parseSaveExport, serializeArtworkBackup, serializeSave } from './save/export';
import { createIndexedDBBackend, createMemoryBackend, type StorageBackend } from './save/idb';
import { MAX_PERSONAL_SOURCES, MAX_PERSONAL_TOTAL_BYTES } from './save/media';
import { STORAGE_LABEL_TEMP, type SaveStatus } from './save/store';
import { createTabCoordinator, isQuietMode, type TabCoordinator, type TabRole } from './save/tabs';
import { createSystemClock } from './sim/clock';
import { dressedFor, type AppearanceRecipe } from './sim/appearance';
import { MOTIF_CATALOG, type DrawerState } from './sim/drawer';
import { WISHES, type WishId } from './sim/wishes';
import type { ChairSpot, Command, PorchlightState, RejectionReason } from './sim/types';
import { buildPlanes, paintPlane, POSTER, repaint, type PaintedLayer, type PlaneId, type SceneContext } from './scene';
import { residentLine, returnLine } from './room/describe';
import { mountPorchlightUI, type CommandBody, type PorchlightUIHandle, type SendResult } from './ui';

const FRAME_MS = 1000 / 14;
const LIVELY_MS = 1000 / 30;
const SIM_TICK_MS = 1000;
const CONTEXT_WAIT_MS = 2500;
const LIGHT_STEP_MS = 10 * 60_000;
const CHANNEL_NAME = 'tomfoolery-porchlight';

const CHAIR_SPOT_OFFSETS: Record<ChairSpot, Point> = {
  window: { x: 0, y: 0 },
  hearth: { x: -168, y: 12 },
};

/** What each command does toward a wish. */
const WISH_FOR: Partial<Record<Command['type'], WishId>> = {
  eat_free_toast: 'toast', eat_favorite_meal: 'stew', play_together: 'dance', pet_companion: 'pat', update_appearance: 'look',
  buy_item: 'decorate', commit_room_layout: 'decorate', recolor_item: 'decorate', start_errand: 'work', start_work_order: 'work',
  start_practice: 'work', start_nap: 'nap', bake_loaf: 'bake', update_garden: 'water',
};
const SCENE_FOR: Partial<Record<Command['type'], SceneName>> = {
  eat_free_toast: 'toast', eat_favorite_meal: 'stew', play_together: 'play', pet_companion: 'pat', update_appearance: 'look',
  bake_loaf: 'baked', switch_shell: 'home', undo_activity: 'undo', update_garden: 'garden', save_tune: 'tune',
};
/** Commands that change nothing anyone should be told about. */
const QUIET = new Set<Command['type']>(['grant_wish', 'open_drawer', 'save_mirror_draft', 'discard_mirror_draft', 'switch_trade', 'commit_room_layout', 'step_routine']);
const REFUSED: Partial<Record<RejectionReason, string>> = {
  slot_busy: 'They’re busy with something. Let that finish first.',
  insufficient_coins: 'Not enough coins yet. A quick job or a wish will fix that.',
  insufficient_stamina: 'Too sleepy for that. Try a nap.',
  insufficient_fullness: 'Too hungry for that. Toast is free.',
  undo_expired: 'Too late to undo that one.',
};

function parseOffset(param: string | null): Point | undefined {
  if (!param) return undefined;
  const [x, y] = param.split(',').map(Number);
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : undefined;
}

function makeActionId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function triggerJsonDownload(filename: string, contents: string) {
  const blob = new Blob([contents], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function mount(root: HTMLElement, signal: AbortSignal) {
  const params = import.meta.env.DEV ? new URLSearchParams(location.search) : null;
  let deskQuiet = isQuietMode(location.search);
  const quiet = deskQuiet;
  const fixtureParam = params?.get('light') ?? null;
  // Live light follows the clock in small steps. A held light stays put.
  const lightKeyFor = (override: string) =>
    fixtureParam ?? (override === 'auto' ? `auto:${Math.floor(Date.now() / LIGHT_STEP_MS)}` : override);
  const lightFor = (override: PorchlightState['settings']['lightOverride']) =>
    fixtureParam ? resolveFixture(fixtureParam) : resolveLiveLight(new Date(), override);
  let light: LightState = lightFor('auto');
  let activeLightKey = lightKeyFor('auto');
  const audio = createPorchlightAudio();
  const props: PropOffsets = {
    stool: parseOffset(params?.get('moveStool') ?? null),
    mug: parseOffset(params?.get('moveMug') ?? null),
  };

  const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  let playing = !params?.has('paused') && !prefersReduced;
  let activeReducedMotion = false;
  let studyTime = 0;
  let sway = 0;
  let activeChairSpot: ChairSpot = 'window';
  let activeRoomKey = '';
  let activeDecorKey = '';
  let activeLookKey = '';
  let activeLoafKey = '';
  let activePlateKey = '';
  let decor: { wallArt: CanvasImageSource | null; fridgeArt: CanvasImageSource | null; shirtArt: CanvasImageSource | null } = { wallArt: null, fridgeArt: null, shirtArt: null };
  let rainTime = 0;
  let lookAt = 968;
  let manualLookAt: number | null = null;
  let trying: AppearanceRecipe | null = null;
  let hidePersonalArt = Boolean(params?.has('hideArt'));
  let blobUsage: BlobUsage = {
    count: 0,
    maxCount: MAX_PERSONAL_SOURCES,
    bytes: 0,
    maxBytes: MAX_PERSONAL_TOTAL_BYTES,
  };
  const decodedImages = new Map<string, HTMLImageElement>();
  const designCache = new DesignTextureCache(48);
  let rafId = 0;
  let simTimerId = 0;
  let lastTick = 0;
  let bank = 0;
  let lastSimTickAt = 0;
  let disposed = false;
  let isGuest = false;
  let storageFallbackStatus: SaveStatus | null = null;
  let seen: PorchlightState | null = null;
  let granting = 0;

  const clock = createSystemClock();
  const viewId = makeActionId('view');
  let idbBackend: StorageBackend | null = null;
  let backend: StorageBackend;
  let blobStore: BlobStore;
  try {
    blobStore = createIndexedDBBlobStore();
  } catch {
    blobStore = createMemoryBlobStore();
  }
  try {
    idbBackend = createIndexedDBBackend();
    backend = idbBackend;
  } catch {
    backend = createMemoryBackend();
    storageFallbackStatus = {
      mode: 'temporary_play',
      storageLabel: STORAGE_LABEL_TEMP,
      notice: 'IndexedDB unavailable. Temporary visit. Export before closing.',
      persistedRevision: null,
    };
  }

  function decodeBlobImage(record: StoredBlobRecord): Promise<void> {
    return new Promise((resolve) => {
      const copy = new Uint8Array(record.imageBytes.byteLength);
      copy.set(record.imageBytes);
      const url = URL.createObjectURL(new Blob([copy], { type: 'image/png' }));
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        if (!disposed) {
          decodedImages.set(record.sourceId, img);
        }
        resolve();
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve();
      };
      img.src = url;
    });
  }

  async function syncBlobsFromStore() {
    try {
      const records = await blobStore.list();
      blobUsage = await blobStore.getUsage();
      const aliveIds = new Set(records.map((r) => r.sourceId));
      for (const key of Array.from(decodedImages.keys())) {
        if (!aliveIds.has(key)) decodedImages.delete(key);
      }
      await Promise.all(
        records.filter((r) => !decodedImages.has(r.sourceId)).map(decodeBlobImage),
      );
      designCache.clear();
    } catch {
      // Leave usage as-is when blob DB is unavailable in private contexts.
    }
  }

  function hangArt(drawer: DrawerState, state: PorchlightState) {
    const loafLookup = (id: string) =>
      state.history.savedLoaves.find((l) => l.id === id) ??
      (state.home.latestLoaf?.id === id ? state.home.latestLoaf : null);
    const next: typeof decor = { wallArt: null, fridgeArt: null, shirtArt: null };
    for (const p of drawer.placements) {
      const design = drawer.designs.find((d) => d.id === p.designId);
      if (!design) continue;
      const wall = p.slot === 'wall_frame';
      const art = composeDesignCanvas(design, {
        width: wall ? 236 : 160,
        height: wall ? 268 : 160,
        placement: p,
        hidePersonalArt,
        loafLookup,
        imageLookup: (id) => decodedImages.get(id) ?? null,
      });
      next[wall ? 'wallArt' : p.slot === 'fridge_magnet' ? 'fridgeArt' : 'shirtArt'] = art;
    }
    return next;
  }

  let channel = createBrowserChannel(CHANNEL_NAME);
  let locks = createBrowserLocks();
  let ownerCoordinator: TabCoordinator = createTabCoordinator({
    backend,
    clock,
    viewId,
    locks,
    channel,
    quiet,
    visible: !document.hidden,
    onStateChange: (nextState, role) => {
      if (!isGuest) handleCoordinatorState(nextState, role);
    },
    onBlobDeleted: (sourceId) => {
      decodedImages.delete(sourceId);
      designCache.clear();
      void blobStore.remove(sourceId).then((usage) => {
        blobUsage = usage;
        if (!disposed) {
          syncSceneFromState(activeCoordinator().getState());
          pushUI();
        }
      });
    },
  });
  let guestCoordinator: TabCoordinator | null = null;
  let ui: PorchlightUIHandle | null = null;

  function activeCoordinator(): TabCoordinator {
    return isGuest && guestCoordinator ? guestCoordinator : ownerCoordinator;
  }

  function effectiveStatus(coord: TabCoordinator): SaveStatus {
    if (!isGuest && storageFallbackStatus) return storageFallbackStatus;
    return coord.getStatus();
  }

  let canvas = document.createElement('canvas');
  const options: WebGLContextAttributes = { stencil: true, alpha: false };
  const gl = canvas.getContext('webgl2', options);
  let renderer = gl ? new WebGLRenderer() : null;
  const stage = new Container();
  // Without any drawing surface the home still opens, in words.
  let pictureLost = false;
  let layers: PaintedLayer[] = [];
  try {
    layers = buildPlanes({ light, props, shellId: 'mesquite_cottage' }).map(paintPlane);
  } catch (error) {
    console.warn('Porchlight picture', error);
    pictureLost = true;
  }
  let lostTimer = 0;
  let relightFrame = 0;
  let synced = false;
  const spriteById = new Map<PlaneId, Sprite>();
  const actorSprites: { me: Sprite | null; cat: Sprite | null } = { me: null, cat: null };

  const overlay = createOverlay(root);
  const cast = createCast({ say: (...args) => overlay.say(...args), pop: (...args) => overlay.pop(...args) });
  const still = () => !playing;

  const observer = new ResizeObserver(() => {
    if (!disposed && !signal.aborted) requestAnimationFrame(draw);
  });
  const hudRoot = document.getElementById('porchlight-hud');
  const quietBtn = document.querySelector<HTMLButtonElement>('[data-porchlight-desk]');

  // Opt in during route checks. Count listeners, never stop a sitewide ticker.
  const checking = Boolean(params?.has('porchlightCheck'));
  function report(phase: string) {
    if (checking) {
      console.info(
        `Porchlight ${phase} | canvases ${root.querySelectorAll('canvas').length} | system ${Ticker.system.count} | shared ${Ticker.shared.count}`,
      );
    }
  }

  function contextFor(state: PorchlightState): SceneContext {
    const { home } = state, { life } = home;
    return {
      light, props, shellId: home.shellId, layout: home.layouts[home.shellId], inventory: home.inventory,
      loaf: home.latestLoaf, extraPlate: home.extraPlate, wallArt: decor.wallArt, fridgeArt: decor.fridgeArt,
      vaseBloom: life.garden.blooms.find((b) => b.id === life.garden.vaseBloomId) ?? null,
      porchLight: life.porchLight, rain: life.rainEnabled, rainTime, sway, still: still(),
    };
  }

  function refresh(state: PorchlightState, ids?: readonly PlaneId[], only: readonly PaintedLayer[] = layers) {
    if (pictureLost) return;
    for (const id of repaint(only, contextFor(state), ids)) spriteById.get(id)?.texture.source.update();
  }

  function dress(state: PorchlightState) {
    cast.setLook(trying ?? dressedFor(state.resident.appearance, state.activity?.kind), decor.shirtArt);
  }

  function syncSceneFromState(state: PorchlightState) {
    const { home, settings } = state, { life } = home;
    root.setAttribute('aria-label', residentLine(state));

    // Sound starts muted, and only an explicit choice turns it on.
    const canAudio = activeCoordinator().canPlaySound() && settings.soundEnabled;
    if (audio.isEnabled() !== canAudio) audio.setEnabled(canAudio);
    audio.setRain(canAudio && life.rainEnabled);
    if (settings.reducedMotion !== activeReducedMotion) {
      activeReducedMotion = settings.reducedMotion;
      setPlaying(!activeReducedMotion && !prefersReduced);
    }
    cast.setPet(life.pet);
    cast.setJob(state.activity, synced);
    if (pictureLost) return;

    const dirty = new Set<PlaneId>();
    const decorKey = `${hidePersonalArt ? 1 : 0}:${JSON.stringify(home.drawer.placements)}:${home.drawer.designs.map((d) => `${d.id}:${d.revision}`).join(',')}`;
    if (decorKey !== activeDecorKey) {
      activeDecorKey = decorKey;
      decor = hangArt(home.drawer, state);
      activeLookKey = '';
      dirty.add('furnitureBack').add('cupboard');
    }
    const lookKey = JSON.stringify([state.resident.appearance, state.activity?.kind, trying]);
    if (lookKey !== activeLookKey) {
      activeLookKey = lookKey;
      dress(state);
    }
    const layout = home.layouts[home.shellId];
    const roomKey = JSON.stringify([home.shellId, layout.placements, home.inventory.map((i) => i.color), life.garden.vaseBloomId, life.porchLight, life.rainEnabled]);
    if (roomKey !== activeRoomKey) {
      activeRoomKey = roomKey;
      for (const id of ['room', 'furnitureBack', 'chair', 'furnitureFront', 'atmosphere'] as const) dirty.add(id);
    }
    const loafKey = home.latestLoaf ? `${home.latestLoaf.id}:${home.latestLoaf.bakedAt}` : '';
    if (loafKey !== activeLoafKey) {
      activeLoafKey = loafKey;
      dirty.add('loaf');
    }
    const plateKey = home.extraPlate ? `${home.extraPlate.loafId}:${home.extraPlate.resolvedAt}` : '';
    if (plateKey !== activePlateKey) {
      activePlateKey = plateKey;
      dirty.add('table');
    }
    activeChairSpot = home.chairSpot;

    // Something changed while the light was still crossing the room: repaint it whole.
    if (relightFrame) activeLightKey = '';
    const nextLightKey = lightKeyFor(settings.lightOverride);
    if (nextLightKey !== activeLightKey) {
      const drifting = synced && activeLightKey.startsWith('auto:') && nextLightKey.startsWith('auto:');
      activeLightKey = nextLightKey;
      light = lightFor(settings.lightOverride);
      cancelAnimationFrame(relightFrame);
      relightFrame = 0;
      if (drifting) {
        // Ten minutes of sun is a small change, so let it cross the room a plane at a time.
        const waiting = [...layers];
        const step = () => {
          relightFrame = 0;
          if (disposed) return;
          refresh(activeCoordinator().getState(), undefined, waiting.splice(0, 1));
          draw();
          if (waiting.length) relightFrame = requestAnimationFrame(step);
        };
        relightFrame = requestAnimationFrame(step);
      } else {
        refresh(state);
        dirty.clear();
      }
    }
    synced = true;
    if (dirty.size) refresh(state, [...dirty]);
    cast.setLight(light.key);
    cast.paint();
    draw();
  }

  /** Whatever a change was worth floats up from the person it happened to. */
  function feedback(next: PorchlightState) {
    const prev = seen;
    seen = next;
    if (!prev || !next.home.movedIn && !isGuest || prev.home.movedIn !== next.home.movedIn) return;
    const gains: string[] = [];
    const coins = next.coins - prev.coins, a = prev.resident.meters, b = next.resident.meters;
    if (coins) gains.push(coins > 0 ? `+${coins} coins` : `−${-coins} coins`);
    if (b.fullness - a.fullness >= 3) gains.push(`+${Math.round(b.fullness - a.fullness)} food`);
    if (b.stamina - a.stamina >= 3) gains.push(`+${Math.round(b.stamina - a.stamina)} energy`);
    if (b.joy - a.joy >= 3) gains.push(`+${Math.round(b.joy - a.joy)} joy`);
    if (gains.length) overlay.gain(gains);
    if (coins > 0 && audio.isEnabled()) audio.playTune(['saucer', null, 'saucer', null, null, null, null, null]);
    const was = prev.activity;
    if (was && !next.activity && next.history.settledActionIds.includes(was.id)) {
      if (was.kind === 'nap') cast.play('wake');
      else cast.play('payday', was.kind === 'practice' ? { text: 'I feel smarter. Is that allowed?' } : {});
      const met = next.home.drawer.unlockedMotifs.find((m) => !prev.home.drawer.unlockedMotifs.includes(m));
      if (met) setTimeout(() => { if (!disposed) overlay.poster(met, 'New print'); }, 2400);
    }
  }

  function pushUI(nextState?: PorchlightState, nextRole?: TabRole) {
    if (!ui || disposed) return;
    const coord = activeCoordinator();
    ui.update({
      state: nextState ?? coord.getState(),
      role: nextRole ?? coord.getRole(),
      status: effectiveStatus(coord),
      isGuest,
      now: clock.now(),
      blobUsage,
      hidePersonalArt,
      kept: coord.getKept(),
      imageLookup: (sourceId) => decodedImages.get(sourceId) ?? null,
    }, !playing);
  }

  function handleCoordinatorState(nextState: PorchlightState, role: TabRole) {
    if (disposed || signal.aborted) return;
    syncSceneFromState(nextState);
    feedback(nextState);
    pushUI(nextState, role);
  }

  function setPlaying(next: boolean) {
    playing = next;
    cast.setStill(!next);
    overlay.setStill(!next);
    startLoop();
    pushUI();
  }

  function setDesk(next: boolean) {
    deskQuiet = next;
    if (next) document.documentElement.dataset.porchlightQuiet = '1';
    else delete document.documentElement.dataset.porchlightQuiet;
    overlay.mark(null);
    draw();
    if (next) quietBtn?.focus();
  }
  const leaveDesk = () => setDesk(false);

  function stopLoop() {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function step(now: number) {
    rafId = 0;
    if (disposed || signal.aborted || document.hidden) return;
    const elapsed = lastTick ? Math.min(now - lastTick, 250) : 0;
    lastTick = now;
    bank += elapsed;
    // Held still, each step of a scene still shows. It just doesn’t move.
    const due = still() ? 400 : cast.lively() ? LIVELY_MS : FRAME_MS;
    if (bank >= due - 1) {
      const ms = bank;
      bank = 0;
      if (playing || cast.acting()) {
        cast.step(ms);
        if (!pictureLost) cast.paint();
        const { me, cat } = cast;
        const autoTo = !me.visible ? cat.x - 80 : cat.visible && Math.abs(cat.x - me.x) < 285 ? (me.x + cat.x) / 2 : me.x + 40;
        const to = manualLookAt !== null && root.clientWidth < 900 ? manualLookAt : autoTo;
        lookAt += (to - lookAt) * (still() ? 1 : Math.min(1, ms / 380));
      }
      if (playing && !pictureLost) {
        studyTime = (studyTime + ms / 1000) % CYCLE_SECONDS;
        const state = activeCoordinator().getState();
        const next = sampleMotion(studyTime).curtainSway;
        if (Math.abs(next - sway) > 0.03) {
          sway = next;
          refresh(state, ['curtain']);
        }
        if (state.home.life.rainEnabled) {
          rainTime += ms / 1000;
          refresh(state, ['atmosphere']);
        }
      }
      draw();
    }
    rafId = requestAnimationFrame(step);
  }

  function startLoop() {
    if (disposed || signal.aborted || document.hidden || rafId) return;
    lastTick = 0;
    rafId = requestAnimationFrame(step);
  }

  function startSimTimer() {
    if (simTimerId || disposed || signal.aborted) return;
    lastSimTickAt = clock.monotonic();
    simTimerId = window.setInterval(() => {
      const monoNow = clock.monotonic();
      const delta = Math.max(0, Math.min(monoNow - lastSimTickAt, 10_000));
      lastSimTickAt = monoNow;
      if (disposed || signal.aborted || document.hidden) return;
      void activeCoordinator().tickVisible(delta).then(({ state, changed }) => {
        if (disposed) return;
        if (changed || lightKeyFor(state.settings.lightOverride) !== activeLightKey) handleCoordinatorState(state, activeCoordinator().getRole());
        else if (state.activity || state.history.pendingInvitation) pushUI(state);
      });
    }, SIM_TICK_MS);
  }

  function stopSimTimer() {
    clearInterval(simTimerId);
    simTimerId = 0;
  }

  async function enterGuestMode() {
    if (isGuest && guestCoordinator) return;
    guestCoordinator = createTabCoordinator({
      backend: createMemoryBackend(), clock, viewId: makeActionId('guest'), locks: null, channel: null, quiet, visible: !document.hidden,
      onStateChange: (nextState, role) => {
        if (isGuest) handleCoordinatorState(nextState, role);
      },
    });
    isGuest = true;
    await guestCoordinator.start();
    trying = null;
    await guestCoordinator.commit({ type: 'open_drawer', actionId: makeActionId('drawer'), now: clock.now() });
    handleCoordinatorState(guestCoordinator.getState(), guestCoordinator.getRole());
    say('Looking around. Nothing is saved until you move in.');
    cast.play('hello', { text: 'Come in, come in! Mind the cat.' });
  }

  /** Said aloud to screen readers, and shown for a moment over the room. */
  function say(message: string) {
    ui?.announce(message);
    overlay.toast(message);
  }

  async function leaveGuest() {
    if (!guestCoordinator) return;
    const visit = guestCoordinator;
    guestCoordinator = null;
    isGuest = false;
    await visit.close();
  }

  /** Every button ends up here: change the home, then show it happening. */
  async function send(body: CommandBody): Promise<SendResult> {
    if (body.type === 'move_in') {
      await leaveGuest();
      if (ownerCoordinator.getRole() !== 'writer') await ownerCoordinator.requestControl();
    }
    const res = await activeCoordinator().commit({ ...body, actionId: makeActionId(body.type), now: clock.now() } as Command);
    if (disposed) return { ok: false };
    if (!res.ok) {
      const text = (body.type === 'commit_room_layout' && res.detail) || REFUSED[res.reason as RejectionReason] || 'This tab is only watching. The other one has the keys.';
      if (!QUIET.has(body.type)) {
        if (res.reason === 'insufficient_coins') cast.play('broke');
        else if (res.reason === 'insufficient_stamina') cast.play('tired');
        else if (res.reason === 'insufficient_fullness') cast.play('hungry');
        say(text);
      }
      pushUI();
      return { ok: false, message: text };
    }
    if (body.type === 'move_in') {
      trying = null;
      activeLookKey = '';
    }
    handleCoordinatorState(res.state, activeCoordinator().getRole());
    const scene = SCENE_FOR[body.type];
    if (body.type === 'move_in') {
      cast.play('hello', { text: 'Home! It smells like bread and possibility.' });
      say(`${res.state.resident.name} moved in.`);
    } else if (body.type === 'buy_item') {
      const bought = res.events.find((e) => e.type === 'item_purchased');
      const label = bought?.type === 'item_purchased' ? bought.item.label : 'something new';
      cast.play('buy', { text: `A ${label.toLowerCase()}! That fits right in.` });
      say(`Bought: ${label}.`);
    } else if (body.type === 'claim_goal') {
      const done = res.events.find((e) => e.type === 'goal_completed');
      const leveled = res.events.find((e) => e.type === 'level_up');
      if (audio.isEnabled()) audio.playTune(['saucer', 'saucer', null, 'saucer', null, null, null, null]);
      if (done?.type === 'goal_completed') {
        cast.play('wish', { text: `Checked that off. +${done.coins} coins.` });
        say(leveled?.type === 'level_up'
          ? `Goal complete! +${done.coins} coins · Level up: Lv ${leveled.level} ${leveled.rank}!`
          : `Goal complete! +${done.coins} coins · +${done.xp} XP.`);
      }
    } else if (body.type === 'recall_activity') {
      if (res.events.some((e) => e.type === 'nap_woken')) cast.play('wake');
      else cast.play('payday', { text: 'Back early! I missed you.' });
    } else if (body.type === 'place_design') {
      cast.play('home', { text: 'Looks right at home on the wall.' });
    } else if (scene) cast.play(scene);
    if (body.type === 'play_together' && audio.isEnabled()) audio.playTune(['mug', 'mug', 'saucer', 'mug', 'bucket', 'mug', 'saucer', 'saucer']);
    if (body.type === 'pet_companion' && audio.isEnabled()) audio.playPurr();
    const readyEv = res.events.find((e) => e.type === 'goal_ready');
    if (readyEv?.type === 'goal_ready') {
      say('Goal ready — open Goals to claim your reward.');
    }
    const levelEv = body.type !== 'claim_goal' ? res.events.find((e) => e.type === 'level_up') : undefined;
    if (levelEv?.type === 'level_up') {
      if (audio.isEnabled()) audio.playTune(['saucer', 'mug', 'saucer', null, 'saucer', null, null, null]);
      say(`Level up! Lv ${levelEv.level} · ${levelEv.rank}`);
    }
    return { ok: true, events: res.events };
  }

  function grant(id: WishId) {
    if (activeCoordinator().getState().home.life.wish.id !== id) return;
    clearTimeout(granting);
    granting = window.setTimeout(async () => {
      if (disposed) return;
      const res = await activeCoordinator().commit({ type: 'grant_wish', wish: id, actionId: makeActionId('wish'), now: clock.now() });
      if (!res.ok || disposed) return;
      handleCoordinatorState(res.state, activeCoordinator().getRole());
      if (audio.isEnabled()) audio.playTune(['saucer', 'saucer', null, 'saucer', null, null, null, null]);
      say(`Wish granted! +${WISHES[id].coins} coins.`);
      const event = res.events.find((e) => e.type === 'wish_granted');
      if (event?.type === 'wish_granted' && event.motifId) {
        overlay.poster(event.motifId, 'New print');
        ui?.announce(`New print unlocked: ${MOTIF_CATALOG[event.motifId].title}.`);
      }
    }, 3200);
  }

  async function openHome(state: PorchlightState): Promise<boolean> {
    // A restored home belongs in the empty save, not in an unsaved look around.
    if (isGuest && !ownerCoordinator.getState().home.movedIn) await leaveGuest();
    const res = await activeCoordinator().importState(state);
    if (!res.ok) return false;
    trying = null;
    activeDecorKey = activeLookKey = '';
    seen = null;
    handleCoordinatorState(res.state, activeCoordinator().getRole());
    return true;
  }

  function mountUI() {
    if (!hudRoot || quiet) return;
    ui = mountPorchlightUI(hudRoot, {
      send,
      lookAround: enterGuestMode,
      tryLook(appearance) {
        const first = !trying;
        trying = appearance;
        syncSceneFromState(activeCoordinator().getState());
        if (appearance) cast.play(first ? 'hello' : 'look', first ? { text: 'Hi! Is this my house? Pick me!' } : {});
      },
      showMeme(id) {
        cast.play('meme', { meme: id });
        overlay.poster(id);
        grant('meme');
      },
      mark(at) {
        if (!at) return overlay.mark(null);
        const p = floorPoint(at.x, at.y), camera = frame(root.clientWidth, root.clientHeight, lookAt);
        overlay.mark({ x: p.x * camera.scale + camera.x, y: p.y * camera.scale + camera.y, width: at.width * 108 * p.scale * camera.scale, bad: at.bad });
      },
      async deleteDesign(designId) {
        const res = await send({ type: 'delete_design_everywhere', designId });
        if (!res.ok) return;
        const gone = res.events?.find((e) => e.type === 'design_deleted');
        const sourceId = gone?.type === 'design_deleted' ? gone.removedSourceId : null;
        await activeCoordinator().purgeDesignFromPrevious(designId, sourceId);
        if (sourceId) {
          decodedImages.delete(sourceId);
          blobUsage = await blobStore.remove(sourceId);
        }
        designCache.invalidateDesign(designId);
        say('Deleted everywhere.');
        pushUI();
      },
      async addPersonalImage(record, design) {
        const stored = await blobStore.put(record);
        if (!stored.ok) return say(stored.reason);
        blobUsage = stored.usage;
        await decodeBlobImage(record);
        await send({ type: 'upsert_design', design });
        say('Added your picture. It stays in this browser.');
      },
      hidePersonalArt(hide) {
        hidePersonalArt = hide;
        designCache.clear();
        activeDecorKey = '';
        syncSceneFromState(activeCoordinator().getState());
        say(hide ? 'Your own pictures are hidden in this window.' : 'Your own pictures are showing.');
        pushUI();
      },
      async exportArtwork() {
        const backup = serializeArtworkBackup(activeCoordinator().getState(), await blobStore.list(), clock.now());
        triggerJsonDownload('porchlight-backup-with-art.json', backup.json);
        say(`Downloaded a copy with ${backup.blobCount} pictures.`);
        return { byteLength: backup.byteLength, blobCount: backup.blobCount };
      },
      async restoreArtwork(jsonText) {
        const parsed = parseArtworkBackup(jsonText);
        if (!parsed.ok) return say(`Couldn’t use that file: ${parsed.reason}`);
        // Pictures are swapped first, so make sure the home itself will be accepted.
        const saver = isGuest && !ownerCoordinator.getState().home.movedIn ? ownerCoordinator : activeCoordinator();
        if (saver.getRole() !== 'writer' || saver.getStatus().mode === 'recovery_future_schema') {
          return say('This tab is only watching. Restore the backup in the tab that has control.');
        }
        const replaced = await blobStore.replaceAll(parsed.blobs);
        if (!replaced.ok) return say(`Couldn’t use that file: ${replaced.reason}`);
        await syncBlobsFromStore();
        say((await openHome(parsed.state)) ? `${parsed.state.resident.name} is back home.` : 'That backup couldn’t be opened here.');
      },
      exportSave() {
        triggerJsonDownload('porchlight-save.json', serializeSave(activeCoordinator().getState(), clock.now()));
        say('Saved a copy to your downloads.');
      },
      async importSave(jsonText) {
        const parsed = parseSaveExport(jsonText);
        if (!parsed.ok) return say(`Couldn’t use that file: ${parsed.reason}`);
        const ok = await openHome(parsed.state);
        say(ok ? `${parsed.state.resident.name} is back home.${activeCoordinator().getKept()?.name ? ' Your earlier home is kept under More.' : ''}` : 'That home couldn’t be opened here.');
      },
      async swapKeptHome() {
        const coord = activeCoordinator(), kept = coord.getKept();
        if (!kept) return;
        if (kept.name === null) {
          triggerJsonDownload('porchlight-unreadable-home.json', JSON.stringify(kept.raw));
          return say('Saved the unreadable home as a file.');
        }
        const res = await coord.restoreKept();
        if (!res.ok) return say('Couldn’t swap homes just now.');
        activeDecorKey = activeLookKey = '';
        seen = null;
        handleCoordinatorState(res.state, coord.getRole());
        say(`Back in ${res.state.resident.name}’s home. The other one is kept in its place.`);
      },
      tapVessel: (vessel) => { if (audio.isEnabled()) audio.playVesselTap(vessel); },
      playTune(beats) {
        if (audio.isEnabled()) audio.playTune(beats);
        cast.play('tune');
      },
      unlockSound: () => audio.unlock(),
      setPlaying,
      focusRoom(next) {
        manualLookAt = next;
        if (next !== null) lookAt = next;
        draw();
      },
      async takeOver() {
        await ownerCoordinator.requestControl();
        handleCoordinatorState(ownerCoordinator.getState(), ownerCoordinator.getRole());
      },
      desk: () => setDesk(true),
      say,
    });
    pushUI();
    const home = ownerCoordinator.getState();
    if (home.home.movedIn) {
      ui.announce(returnLine(home));
      cast.play('hello', { text: 'You’re back! The cat pretended not to care.' });
    }
  }

  function onVisibility() {
    lastSimTickAt = clock.monotonic();
    if (document.hidden) {
      stopLoop();
      audio.suspend();
      void activeCoordinator().setVisible(false);
    } else {
      audio.resume();
      void activeCoordinator().setVisible(true);
      startLoop();
    }
  }

  function onFocus() {
    if (!isGuest) void ownerCoordinator.onFocus();
  }

  const roomPoint = (event: PointerEvent | MouseEvent): Point => {
    const rect = canvas.getBoundingClientRect(), camera = frame(rect.width, rect.height, lookAt);
    return { x: (event.clientX - rect.left - camera.x) / camera.scale, y: (event.clientY - rect.top - camera.y) / camera.scale };
  };

  /** What is under the pointer, nearest first. */
  function under(p: Point): 'me' | 'cat' | 'plate' | 'bread' | 'memes' | 'garden' | 'toast' | null {
    const on = (a: typeof cast.me, w: number) => a.visible && Math.abs(p.x - a.x) < w && p.y < a.y + 12 && p.y > a.y - a.tall * sizeAt(a.y);
    const state = activeCoordinator().getState();
    if (on(cast.cat, 78)) return 'cat';
    if (on(cast.me, 92)) return 'me';
    if (state.home.extraPlate && Math.hypot(p.x - EXTRA_PLATE_CENTER.x, p.y - EXTRA_PLATE_CENTER.y) <= EXTRA_PLATE_CENTER.hitRadius) return 'plate';
    if (Math.abs(p.x - POSTER.x - POSTER.w / 2) < POSTER.w / 2 + 6 && p.y > POSTER.y && p.y < POSTER.y + POSTER.h) return 'memes';
    if (p.x > 440 && p.x < 800 && p.y > 380 && p.y < 610) return 'bread';
    if (p.x > 861 && p.x < 1470 && p.y < 420) return 'garden';
    return p.x < 640 && p.y < 440 ? 'toast' : null;
  }

  function onPointer(event: PointerEvent) {
    if (disposed || quiet || !ui) return;
    const p = roomPoint(event);
    if (ui.arranging()) {
      const g = gridPoint(p.x, p.y);
      if (event.type === 'pointerdown') {
        if (ui.drag('start', g)) canvas.setPointerCapture(event.pointerId);
      } else if (canvas.hasPointerCapture(event.pointerId)) ui.drag(event.type === 'pointerup' ? 'end' : 'move', g);
      canvas.style.cursor = 'grab';
      return;
    }
    if (event.type === 'pointermove') canvas.style.cursor = under(p) ? 'pointer' : '';
  }

  function onCanvasClick(event: MouseEvent) {
    if (disposed || quiet || !ui || ui.arranging()) return;
    const state = activeCoordinator().getState();
    const what = under(roomPoint(event));
    if (!what) return;
    if (!state.home.movedIn && !isGuest) {
      cast.play(what === 'cat' ? 'pat' : 'poke');
      return;
    }
    if (what === 'cat') void send({ type: 'pet_companion' });
    else if (what === 'me') cast.play('poke');
    else if (what === 'toast') void send({ type: 'eat_free_toast' });
    else ui.open(what);
  }

  const POINTER = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'] as const;
  function listenTo(el: HTMLCanvasElement) {
    el.addEventListener('click', onCanvasClick);
    for (const type of POINTER) el.addEventListener(type, onPointer);
  }

  function dispose() {
    disposed = true;
    cancelAnimationFrame(relightFrame);
    stopLoop();
    stopSimTimer();
    clearTimeout(granting);
    ui?.dispose();
    ui = null;
    overlay.dispose();
    delete document.documentElement.dataset.porchlightQuiet;
    observer.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('focus', onFocus);
    quietBtn?.removeEventListener('click', leaveDesk);
    audio.dispose();
    clearTimeout(lostTimer);
    root.querySelector('.porchlight-nopicture')?.remove();
    canvas.removeEventListener('webglcontextlost', onContextLost);
    canvas.removeEventListener('webglcontextrestored', onContextRestored);
    canvas.remove();
    stage.destroy({ children: true, texture: true, textureSource: true });
    renderer?.destroy({ removeView: true });
    void guestCoordinator?.close();
    guestCoordinator = null;
    void ownerCoordinator.close();
    idbBackend?.close?.();
    blobStore.close?.();
    decodedImages.clear();
    designCache.clear();
    report('disposed');
  }

  function onContextLost() {
    clearTimeout(lostTimer);
    lostTimer = window.setTimeout(paintWithoutWebGL, CONTEXT_WAIT_MS);
  }

  function onContextRestored() {
    clearTimeout(lostTimer);
    draw();
  }

  /** Same picture, plain canvas. Used when the graphics context never comes back. */
  function paintWithoutWebGL() {
    if (disposed || !renderer) return;
    renderer = null;
    spriteById.clear();
    actorSprites.me = actorSprites.cat = null;
    const next = document.createElement('canvas');
    next.dataset.renderer = 'canvas';
    listenTo(next);
    canvas.replaceWith(next);
    canvas = next;
    draw();
  }

  /** Stacking order for this frame, back to front. */
  function order(): (PlaneId | 'me' | 'cat')[] {
    const ids: (PlaneId | 'me' | 'cat')[] = layers.map((l) => l.id);
    const slot = (a: typeof cast.me): PlaneId => (a.y > 752 ? 'furnitureFront' : 'loaf');
    const both = (['me', 'cat'] as const).filter((id) => cast[id].visible).sort((a, b) => cast[b].y - cast[a].y);
    // Later inserts land lower in the pile, so the nearest one goes in first.
    for (const id of both) ids.splice(ids.indexOf(slot(cast[id])) + 1, 0, id);
    return ids;
  }

  function draw() {
    const { clientWidth: width, clientHeight: height } = root;
    if (pictureLost || disposed || signal.aborted || !width || !height || width > 8192 || height > 8192) return;
    const resolution = Math.min(window.devicePixelRatio || 1, 1.5);
    const camera = frame(width, height, lookAt);
    const spot = CHAIR_SPOT_OFFSETS[activeChairSpot];
    const shift = (id: PlaneId) => (id === 'chair' ? [camera.chairOffset + spot.x, spot.y] : [0, 0]);
    const head = (a: typeof cast.me) => ({ x: a.x * camera.scale + camera.x, y: (a.y - a.tall * sizeAt(a.y)) * camera.scale + camera.y });
    overlay.follow(head(cast.me), head(cast.cat));
    if (renderer) {
      renderer.resize(width, height, resolution);
      stage.scale.set(camera.scale);
      stage.position.set(camera.x, camera.y);
      for (const id of ['me', 'cat'] as const) {
        const a = cast[id];
        let sprite = actorSprites[id];
        if (!sprite) {
          sprite = actorSprites[id] = new Sprite(Texture.from(a.surface, true));
          stage.addChild(sprite);
        } else if (a.visible) sprite.texture.source.update();
        sprite.visible = a.visible;
        sprite.scale.set(a.scale);
        sprite.position.set(a.x - a.footX * a.scale * 2, a.y - a.footY * a.scale * 2);
      }
      for (const { x, y, id } of layers) {
        const [dx, dy] = shift(id);
        spriteById.get(id)!.position.set(x + dx, y + dy);
      }
      order().forEach((id, index) => {
        const sprite = id === 'me' || id === 'cat' ? actorSprites[id]! : spriteById.get(id)!;
        if (stage.children[index] !== sprite) stage.setChildIndex(sprite, index);
      });
      renderer.render(stage);
    } else {
      // Keep the same scene available without a WebGL context.
      canvas.width = Math.round(width * resolution);
      canvas.height = Math.round(height * resolution);
      const ctx = canvas.getContext('2d')!;
      ctx.scale(resolution, resolution);
      ctx.translate(camera.x, camera.y);
      ctx.scale(camera.scale, camera.scale);
      const byId = new Map(layers.map((l) => [l.id, l]));
      for (const id of order()) {
        if (id === 'me' || id === 'cat') {
          const a = cast[id];
          ctx.drawImage(a.surface, a.x - a.footX * a.scale * 2, a.y - a.footY * a.scale * 2, a.surface.width * a.scale, a.surface.height * a.scale);
          continue;
        }
        const { surface, x, y } = byId.get(id)!, [dx, dy] = shift(id);
        ctx.drawImage(surface, x + dx, y + dy);
      }
    }
  }

  try {
    if (renderer && gl && !pictureLost) {
      // Render on demand + throttled 15fps motion rAF. Zero Pixi tickers or interaction plugins.
      const ready = await renderer
        .init({ canvas, context: gl, skipExtensionImports: true })
        .then(() => true, () => false);
      if (signal.aborted) return dispose;
      if (!ready) {
        renderer = null;
        canvas = document.createElement('canvas');
      }
    }
    if (renderer && !pictureLost) {
      for (const { surface, x, y, id } of layers) {
        const sprite = new Sprite(Texture.from(surface, true));
        sprite.position.set(x, y);
        stage.addChild(sprite);
        spriteById.set(id, sprite);
      }
      canvas.addEventListener('webglcontextlost', onContextLost);
      canvas.addEventListener('webglcontextrestored', onContextRestored);
    }
    canvas.dataset.renderer = renderer ? 'webgl' : 'canvas';
    if (quiet) document.documentElement.dataset.porchlightQuiet = '1';
    if (pictureLost) {
      const note = document.createElement('p');
      note.className = 'porchlight-nopicture';
      note.textContent = 'The picture can’t open in this browser. Everything else works, and Around the room says what’s here.';
      root.removeAttribute('role');
      root.append(note);
    } else {
      root.prepend(canvas);
    }
    draw();
    observer.observe(root);
    quietBtn?.addEventListener('click', leaveDesk);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    listenTo(canvas);
    cast.setStill(!playing);
    overlay.setStill(!playing);

    // Start persistence + tab coordination. Fall back safely to memory if IndexedDB fails.
    try {
      await ownerCoordinator.start();
    } catch {
      await ownerCoordinator.close();
      idbBackend?.close?.();
      idbBackend = null;
      backend = createMemoryBackend();
      channel = createBrowserChannel(CHANNEL_NAME);
      locks = createBrowserLocks();
      storageFallbackStatus = {
        mode: 'temporary_play',
        storageLabel: STORAGE_LABEL_TEMP,
        notice: 'Storage unavailable. Temporary visit. Export before closing.',
        persistedRevision: null,
      };
      ownerCoordinator = createTabCoordinator({
        backend,
        clock,
        viewId,
        locks,
        channel,
        quiet,
        visible: !document.hidden,
        onStateChange: (nextState, role) => {
          if (!isGuest) handleCoordinatorState(nextState, role);
        },
      });
      await ownerCoordinator.start();
    }
    if (disposed || signal.aborted) return dispose;

    await syncBlobsFromStore();
    if (disposed || signal.aborted) return dispose;
    seen = ownerCoordinator.getState();
    syncSceneFromState(seen);
    mountUI();
    startSimTimer();
    startLoop();
    report('mounted');
    return dispose;
  } catch (error) {
    dispose();
    throw error;
  }
}

export { buildPlanes, frame, paintPlane, ROOM };
