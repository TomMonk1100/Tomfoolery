import { Container, Sprite, Texture, Ticker, WebGLRenderer } from 'pixi.js';
import { createPorchlightAudio } from './audio';
import { frame } from './composition';
import { resolveFixture, resolveLiveLight, type LightState, type Point, type PropOffsets } from './lighting';
import {
  CYCLE_SECONDS,
  REST_POSE,
  STILL_POSES,
  poseChanged,
  sampleMotion,
  type MotionPose,
  type StillPoseId,
} from './motion';
import { composeDesignCanvas, DesignTextureCache } from './art/motifs';
import { breadAlone } from './art/breadAndArms';
import { WALKER_BOX, outingLine, paintResidentAway, planLeaving, planOuting, sampleOuting, type Outing, type Whereabouts } from './art/outing';
import { EXTRA_PLATE_CENTER } from './art/table';
import { createIndexedDBBlobStore, createMemoryBlobStore, type BlobStore, type BlobUsage, type StoredBlobRecord } from './save/blobs';
import { createBrowserChannel, createBrowserLocks } from './save/bus';
import { parseArtworkBackup, parseSaveExport, serializeArtworkBackup, serializeSave } from './save/export';
import { createIndexedDBBackend, createMemoryBackend, type StorageBackend } from './save/idb';
import { MAX_PERSONAL_SOURCES, MAX_PERSONAL_TOTAL_BYTES } from './save/media';
import { STORAGE_LABEL_TEMP, type SaveStatus } from './save/store';
import { createTabCoordinator, isQuietMode, type TabCoordinator, type TabRole } from './save/tabs';
import { sampleUnit } from './sim/rng';
import { createSystemClock } from './sim/clock';
import { dressedFor, type AppearanceRecipe } from './sim/appearance';
import { detectCatReaction, type DrawerState } from './sim/drawer';
import type { PetState, RoutineKind } from './sim/life';
import type {
  ActivityMode,
  CardiganColor,
  ChairSpot,
  ExtraPlateState,
  HomeShellId,
  LoafRecipe,
  PorchlightState,
  PresetId,
  PresentationEvent,
  TradeId,
} from './sim/types';
import {
  buildPlanes,
  paintPlane,
  planes,
  repaintAnimated,
  repaintCardigan,
  repaintDecor,
  repaintLighting,
  repaintLoaf,
  repaintResident,
  repaintShellAndWork,
  repaintTable,
  settledPet,
  type PaintedLayer,
  type PlaneId,
  type SceneDecor,
  type SceneRoomContext,
} from './scene';
import { residentLine, returnLine } from './room/describe';
import { mountPorchlightUI, type PorchlightUIHandle } from './ui';

const FRAME_MS = 1000 / 15; // Throttled quiet study cadence (15 fps max, 0 during still holds)
const SIM_TICK_MS = 1000;
const CONTEXT_WAIT_MS = 2500;
const WALK_FRAME_MS = 1000 / 30;
const FIRST_ROUTINE_MS = 70_000;
const ROUTINE_GAP_MS = 5 * 60_000;
const ROUTINE_SPREAD_MS = 3 * 60_000;
const LOAF_BOX = { x: 425, y: 280, width: 475, height: 320 };
const LIGHT_STEP_MS = 10 * 60_000;
const CHANNEL_NAME = 'tomfoolery-porchlight';

const CHAIR_SPOT_OFFSETS: Record<ChairSpot, Point> = {
  window: { x: 0, y: 0 },
  hearth: { x: -168, y: 12 },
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

  const poseParam = params?.get('pose')?.toLowerCase() as StillPoseId | undefined;
  const initialStill: StillPoseId | null = poseParam && poseParam in STILL_POSES ? poseParam : null;
  const prefersReduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const startPaused = Boolean(params?.has('paused')) || Boolean(initialStill) || prefersReduced;

  let activeStill: StillPoseId | null = initialStill ?? (startPaused ? 'rest' : null);
  let playing = !startPaused;
  let studyTime = activeStill ? STILL_POSES[activeStill].time : 0;
  let currentPose: MotionPose = activeStill ? { ...STILL_POSES[activeStill].pose } : { ...REST_POSE };
  let activeCardigan: CardiganColor = 'mesquite';
  let activeChairSpot: ChairSpot = 'window';
  let activeLoafKey = '';
  let activeLoaf: LoafRecipe | null = null;
  let activePlateKey = '';
  let activeExtraPlate: ExtraPlateState | null = null;
  let activeAppearanceKey = '';
  let activeAppearance: AppearanceRecipe | null = null;
  let activeDecorKey = '';
  let activeDecor: SceneDecor | null = null;
  let activeShellKey = 'mesquite_cottage::';
  let activeShellId: HomeShellId = 'mesquite_cottage';
  let activePet: PetState | null = null;
  let activeRainEnabled = false;
  let activeReducedMotion = false;
  let rainTime = 0;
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
  let lastPaint = 0;
  let lastSimTickAt = 0;
  let disposed = false;
  let isGuest = false;
  let storageFallbackStatus: SaveStatus | null = null;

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

  function buildSceneDecor(state: PorchlightState): SceneDecor | null {
    const drawer: DrawerState = state.home.drawer;
    if (drawer.placements.length === 0) return null;
    const loafLookup = (id: string) =>
      state.history.savedLoaves.find((l) => l.id === id) ??
      (state.home.latestLoaf?.id === id ? state.home.latestLoaf : null);
    const imageLookup = (id: string) => decodedImages.get(id) ?? null;

    let wallArt: CanvasImageSource | null = null;
    let fridgeArt: CanvasImageSource | null = null;
    let wearableArt: CanvasImageSource | null = null;
    for (const p of drawer.placements) {
      const design = drawer.designs.find((d) => d.id === p.designId);
      if (!design) continue;
      const canvas = composeDesignCanvas(design, {
        width: p.slot === 'wall_frame' ? 105 : 64,
        height: p.slot === 'wall_frame' ? 98 : 64,
        placement: p,
        hidePersonalArt,
        loafLookup,
        imageLookup,
      });
      if (p.slot === 'wall_frame') wallArt = canvas;
      else if (p.slot === 'fridge_magnet') fridgeArt = canvas;
      else if (p.slot === 'wearable_shirt') wearableArt = canvas;
    }
    const catReaction = detectCatReaction(drawer);
    if (!wallArt && !fridgeArt && !wearableArt && !catReaction) return null;
    return { wallArt, fridgeArt, wearableArt, catReaction };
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
    layers = buildPlanes(
      light,
      props,
      currentPose,
      activeCardigan,
      activeLoaf,
      activeExtraPlate,
      activeAppearance,
      activeDecor,
    ).map(paintPlane);
  } catch (error) {
    console.warn('Porchlight picture', error);
    pictureLost = true;
  }
  let lostTimer = 0;
  const spriteById = new Map<PlaneId, Sprite>();
  // The resident away from the table: one small plane that walks between the others.
  let outing: Outing | null = null;
  let outingMs = 0;
  let who: Whereabouts | null = null;
  let gone = false;
  let walker: { surface: HTMLCanvasElement; loaf: HTMLCanvasElement; sprite: Sprite | null; loafSprite: Sprite | null } | null = null;
  let relightFrame = 0;
  let outingBank = 0;
  let activeAway = false;
  let synced = false;
  let movedKey = '';
  let idleMs = 0;
  let nextRoutineMs = Number(params?.get('routineAfter')) || FIRST_ROUTINE_MS;
  const forcedRoutine = (params?.get('routine') ?? undefined) as RoutineKind | undefined;
  let sceneLine = '';
  let steppingRoutine = false;

  function away() {
    return who !== null || gone;
  }

  function paintWalker() {
    if (pictureLost || !away()) return;
    if (!walker) {
      const surface = document.createElement('canvas');
      surface.width = WALKER_BOX.width;
      surface.height = WALKER_BOX.height;
      const loaf = document.createElement('canvas');
      loaf.width = LOAF_BOX.width;
      loaf.height = LOAF_BOX.height;
      walker = { surface, loaf, sprite: null, loafSprite: null };
    }
    const w = walker;
    const loafCtx = w.loaf.getContext('2d')!;
    if (w.loaf.dataset.key !== activeLoafKey) {
      w.loaf.dataset.key = activeLoafKey;
      loafCtx.setTransform(1, 0, 0, 1, 0, 0);
      loafCtx.clearRect(0, 0, LOAF_BOX.width, LOAF_BOX.height);
      loafCtx.translate(-LOAF_BOX.x, -LOAF_BOX.y);
      breadAlone(loafCtx, activeLoaf);
      w.loafSprite?.texture.source.update();
    }
    if (who) {
      const st = activeCoordinator().getState();
      const ctx = w.surface.getContext('2d')!;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, WALKER_BOX.width, WALKER_BOX.height);
      paintResidentAway(ctx, who, dressedFor(st.resident.appearance, st.activity?.kind), light, {
        layout: st.home.layouts[activeShellId],
        inventory: st.home.inventory,
      });
      w.sprite?.texture.source.update();
    }
    if (renderer && !w.sprite) {
      w.sprite = new Sprite(Texture.from(w.surface, true));
      w.loafSprite = new Sprite(Texture.from(w.loaf, true));
      stage.addChild(w.sprite, w.loafSprite);
    }
  }

  /** Stacking order for this frame, back to front. */
  function order(): (PlaneId | 'walker' | 'loaf')[] {
    const ids: (PlaneId | 'walker' | 'loaf')[] = layers.map((l) => l.id);
    if (!away()) return ids;
    ids.splice(ids.indexOf('armsAndBread'), 1, 'loaf');
    ids.splice(ids.indexOf('robin'), 1);
    if (who) {
      const after = who.depth === 'front' ? 'furnitureFront' : who.depth === 'middle' ? 'cat' : 'furnitureBack';
      ids.splice(ids.indexOf(after) + 1, 0, 'walker');
    }
    return ids;
  }

  function setWhereabouts(next: Whereabouts | null, isGone = false) {
    const moved = !who || !next || next.x !== who.x || next.y !== who.y || next.pose !== who.pose || next.walkPhase !== who.walkPhase;
    if (!moved && gone === isGone) return;
    if (!next && !who && gone === isGone) return;
    who = next;
    gone = isGone;
    paintWalker();
    draw();
  }

  function endOuting() {
    outing = null;
    outingMs = 0;
    root.setAttribute('aria-label', residentLine(activeCoordinator().getState()));
    setWhereabouts(null, isAwayJob(activeCoordinator().getState()));
  }

  function advanceOuting(ms: number, still = false) {
    if (!outing) return;
    outingMs += ms;
    const next = sampleOuting(outing, outingMs, still);
    if (!next) endOuting();
    else if (outing.itemId === 'door' && next.arrived) {
      outing = null;
      setWhereabouts(null, true);
    } else setWhereabouts(next);
  }

  const isAwayJob = (st: PorchlightState) =>
    Boolean(st.activity) && (st.activity!.kind === 'nap' || (st.activity!.mode ?? 'away') === 'away');

  /** Lets the resident decide something for themself, a few minutes apart. */
  async function maybeRoutine(visibleMs: number) {
    const coord = activeCoordinator();
    const st = coord.getState();
    const still = !playing && (activeReducedMotion || prefersReduced);
    if (outing && still) advanceOuting(visibleMs, true);
    if ((!playing && !still) || st.activity || outing || steppingRoutine || !(st.home.movedIn || isGuest) || coord.getRole() !== 'writer') return;
    idleMs += visibleMs;
    if (idleMs < nextRoutineMs) return;
    idleMs = 0;
    steppingRoutine = true;
    try {
      const res = await coord.commit({ type: 'step_routine', actionId: makeActionId('routine'), now: clock.now(), lightKey: light.key, forcedKind: forcedRoutine });
      if (disposed || !res.ok) return;
      const routine = res.state.home.life.currentRoutine;
      if (!routine) return;
      const spread = sampleUnit(res.state.header.seed, res.state.header.revision).value;
      nextRoutineMs = ROUTINE_GAP_MS + spread * ROUTINE_SPREAD_MS;
      const pet = activePet;
      const taken = pet && pet.status !== 'just_us' && pet.favoriteSpot === 'window_chair' ? pet.name : null;
      const layout = res.state.home.layouts[res.state.home.shellId];
      const stayMs = 40_000 + spread * 35_000;
      outing = planOuting(layout, res.state.home.inventory, routine, Boolean(taken), stayMs, CHAIR_SPOT_OFFSETS[activeChairSpot]);
      outingMs = 0;
      const at = layout.placements.find((p) => p.itemId === outing?.itemId);
      sceneLine = outingLine(res.state.resident.name, routine, at, taken);
      ui?.announce(sceneLine);
      root.setAttribute('aria-label', sceneLine);
      if (outing && still) advanceOuting(0, true);
      else if (!outing && playing) studyTime = routine.kind === 'check_loaf' || routine.kind === 'use_table' ? 20.3 : 8.3;
    } finally {
      steppingRoutine = false;
    }
  }

  const observer = new ResizeObserver(() => {
    if (!disposed && !signal.aborted) {
      requestAnimationFrame(draw);
    }
  });

  // Wire optional DOM controls inside #porchlight-controls (no error if absent).
  const controlsRoot = document.getElementById('porchlight-controls');
  const hudRoot = document.getElementById('porchlight-hud');
  const toggleBtn = controlsRoot?.querySelector<HTMLButtonElement>('[data-porchlight-toggle]') ?? null;
  const deskBtn = controlsRoot?.querySelector<HTMLButtonElement>('[data-porchlight-desk]') ?? null;
  const poseBtns = controlsRoot
    ? Array.from(controlsRoot.querySelectorAll<HTMLButtonElement>('[data-porchlight-pose]'))
    : [];

  // Opt in during route checks. Count listeners, never stop a sitewide ticker.
  const checking = Boolean(params?.has('porchlightCheck'));
  function report(phase: string) {
    if (checking) {
      console.info(
        `Porchlight ${phase} | canvases ${root.querySelectorAll('canvas').length} | system ${Ticker.system.count} | shared ${Ticker.shared.count}`,
      );
    }
  }

  function syncSceneFromState(nextState: PorchlightState) {
    let needsDraw = false;
    const nextLoaf = nextState.home.latestLoaf;
    const nextLoafKey = nextLoaf
      ? `${nextLoaf.id}:${nextLoaf.bakedAt}:${nextLoaf.shape}:${nextLoaf.doughColor}:${nextLoaf.bakeColor}:${nextLoaf.strokes.length}`
      : '';
    const nextPlate = nextState.home.extraPlate;
    const nextPlateKey = nextPlate
      ? `${nextPlate.loafId}:${nextPlate.outcome}:${nextPlate.resolvedAt}`
      : '';
    const sceneLabel = outing && sceneLine ? sceneLine : residentLine(nextState);
    if (root.getAttribute('aria-label') !== sceneLabel) root.setAttribute('aria-label', sceneLabel);
    if (pictureLost) return;
    const nextAppearance = dressedFor(nextState.resident.appearance, nextState.activity?.kind);
    const nextAppearanceKey = nextAppearance.customized
      ? JSON.stringify(nextAppearance)
      : '';
    const nextDecorKey = `${hidePersonalArt ? 1 : 0}:${JSON.stringify(nextState.home.drawer.placements)}:${nextState.home.drawer.designs.map((d) => `${d.id}:${d.revision}`).join(',')}`;

    // Sync audio setting strictly (starts muted, unlocked only on explicit toggle)
    const canAudio = activeCoordinator().canPlaySound() && nextState.settings.soundEnabled;
    if (audio.isEnabled() !== canAudio) {
      audio.setEnabled(canAudio);
    }
    audio.setRain(canAudio && nextState.home.life.rainEnabled);
    activeRainEnabled = nextState.home.life.rainEnabled;
    if (nextState.settings.reducedMotion !== activeReducedMotion) {
      activeReducedMotion = nextState.settings.reducedMotion;
      if (activeReducedMotion && playing) hold('rest');
      else if (!activeReducedMotion && !playing && activeStill === 'rest' && !prefersReduced) onToggle();
    }

    // Live / held lighting without moving camera
    const nextOverride = nextState.settings.lightOverride;
    const nextLightKey = lightKeyFor(nextOverride);
    // Something changed while the light was still crossing the room: repaint it whole.
    if (relightFrame) activeLightKey = '';
    const nextActiveWork =
      nextState.activity && nextState.activity.kind !== 'nap'
        ? { trade: nextState.activity.trade, mode: nextState.activity.mode ?? 'away' }
        : null;
    const nextLayout = nextState.home.layouts[nextState.home.shellId];
    const activeBloom = nextState.home.life.garden.vaseBloomId
      ? nextState.home.life.garden.blooms.find(
          (b) => b.id === nextState.home.life.garden.vaseBloomId,
        ) ?? null
      : null;
    const roomCtx: SceneRoomContext = {
      shellId: nextState.home.shellId,
      layout: nextLayout,
      inventory: nextState.home.inventory,
      activeWork: nextActiveWork,
      life: {
        pet: nextState.home.life.pet,
        vaseBloom: activeBloom,
        porchLight: nextState.home.life.porchLight,
        rainEnabled: nextState.home.life.rainEnabled,
        rainTime,
        reducedMotion: nextState.settings.reducedMotion,
      },
    };

    if (nextDecorKey !== activeDecorKey) {
      activeDecorKey = nextDecorKey;
      activeDecor = buildSceneDecor(nextState);
      const decorAppearance = nextAppearance.customized ? nextAppearance : null;
      const dirty = repaintDecor(
        layers,
        light,
        currentPose,
        nextState.resident.cardiganColor,
        nextLoaf,
        decorAppearance,
        activeDecor,
        roomCtx,
      );
      if (renderer) {
        for (const id of dirty) {
          spriteById.get(id)?.texture.source.update();
        }
      }
      needsDraw = true;
    }

    if (nextLightKey !== activeLightKey) {
      const drifting = synced && activeLightKey.startsWith('auto:') && nextLightKey.startsWith('auto:');
      activeLightKey = nextLightKey;
      light = lightFor(nextOverride);
      const relight = (batch: PaintedLayer[]) => {
        const dirty = repaintLighting(
          batch,
          light,
          props,
          currentPose,
          nextState.resident.cardiganColor,
          nextLoaf,
          nextPlate,
          nextAppearance.customized ? nextAppearance : null,
          activeDecor,
          roomCtx,
        );
        if (renderer) {
          for (const id of dirty) spriteById.get(id)?.texture.source.update();
        }
      };
      cancelAnimationFrame(relightFrame);
      relightFrame = 0;
      if (drifting) {
        // Ten minutes of sun is a small change, so let it cross the room a plane at a time.
        const waiting = [...layers];
        const step = () => {
          relightFrame = 0;
          if (disposed) return;
          relight(waiting.splice(0, 1));
          draw();
          if (waiting.length) relightFrame = requestAnimationFrame(step);
        };
        relightFrame = requestAnimationFrame(step);
      } else {
        relight(layers);
        needsDraw = true;
      }
    }

    const itemColors = new Map(nextState.home.inventory.map((i) => [i.id, i.color]));
    const extrasKey = nextLayout.placements
      .map((p) => `${p.itemId}:${itemColors.get(p.itemId) ?? ''}:${p.x},${p.y},${p.rotation},${p.parentId ?? ''}`)
      .join('|');
    const lifeKey = `${nextState.home.life.pet.status}:${nextState.home.life.pet.species}:${nextState.home.life.pet.coat}:${nextState.home.life.pet.collarColor}:${nextState.home.life.pet.temperament}:${nextState.home.life.pet.favoriteSpot}|${activeBloom?.id ?? ''}|${nextState.home.life.porchLight.unlocked ? 1 : 0}:${nextState.home.life.porchLight.projectedMotifId ?? ''}|${nextState.home.life.rainEnabled ? 1 : 0}:${nextState.settings.reducedMotion ? 1 : 0}`;
    const nextShellKey = `${nextState.home.shellId}:${nextActiveWork ? `${nextActiveWork.trade}/${nextActiveWork.mode}` : ''}:${extrasKey}:${lifeKey}`;
    if (nextShellKey !== activeShellKey) {
      activeShellKey = nextShellKey;
      activeShellId = nextState.home.shellId;
      activePet = settledPet(roomCtx);
      const dirty = repaintShellAndWork(layers, light, activeDecor, roomCtx, currentPose);
      if (renderer) {
        for (const id of dirty) {
          spriteById.get(id)?.texture.source.update();
        }
      }
      needsDraw = true;
    }

    const nextCardigan = nextState.resident.cardiganColor;
    if (nextAppearanceKey !== activeAppearanceKey) {
      activeAppearance = nextAppearance.customized ? nextAppearance : null;
      activeAppearanceKey = nextAppearanceKey;
      activeCardigan = nextCardigan;
      activeLoaf = nextLoaf;
      activeLoafKey = nextLoafKey;
      const dirty = repaintResident(
        layers,
        currentPose,
        activeCardigan,
        activeLoaf,
        activeAppearance,
        light,
        activeDecor?.wearableArt,
      );
      if (renderer) {
        for (const id of dirty) {
          spriteById.get(id)?.texture.source.update();
        }
      }
      needsDraw = true;
    } else if (nextCardigan !== activeCardigan) {
      activeCardigan = nextCardigan;
      activeLoaf = nextLoaf;
      activeLoafKey = nextLoafKey;
      const dirty = repaintCardigan(
        layers,
        currentPose,
        activeCardigan,
        activeLoaf,
        activeAppearance,
        light,
        activeDecor?.wearableArt,
      );
      if (renderer) {
        for (const id of dirty) {
          spriteById.get(id)?.texture.source.update();
        }
      }
      needsDraw = true;
    } else if (nextLoafKey !== activeLoafKey) {
      activeLoaf = nextLoaf;
      activeLoafKey = nextLoafKey;
      const dirty = repaintLoaf(
        layers,
        currentPose,
        activeCardigan,
        activeLoaf,
        activeAppearance,
        light,
      );
      if (renderer) {
        for (const id of dirty) {
          spriteById.get(id)?.texture.source.update();
        }
      }
      needsDraw = true;
    }

    if (nextPlateKey !== activePlateKey) {
      activeExtraPlate = nextPlate;
      activePlateKey = nextPlateKey;
      const dirty = repaintTable(layers, light, props, activeExtraPlate);
      if (renderer) {
        for (const id of dirty) {
          spriteById.get(id)?.texture.source.update();
        }
      }
      needsDraw = true;
    }

    const nextSpot = nextState.home.chairSpot;
    if (nextSpot !== activeChairSpot) {
      activeChairSpot = nextSpot;
      needsDraw = true;
    }
    // Gone while they are out, and home again the moment the job is done.
    const nowAway = isAwayJob(nextState);
    const wasAway = activeAway;
    activeAway = nowAway;
    if (nowAway !== wasAway) {
      outing = nowAway && playing && synced ? planLeaving() : null;
      outingMs = 0;
      if (!outing) setWhereabouts(null, nowAway);
    } else if (outing && outing.itemId !== 'door' && movedKey !== `${nextState.home.shellId}|${extrasKey}`) {
      endOuting();
    }
    movedKey = `${nextState.home.shellId}|${extrasKey}`;
    synced = true;
    if (away()) paintWalker();
    if (needsDraw) {
      draw();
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
    });
  }

  function handleCoordinatorState(nextState: PorchlightState, role: TabRole) {
    if (disposed || signal.aborted) return;
    syncSceneFromState(nextState);
    pushUI(nextState, role);
  }

  function syncControls() {
    if (toggleBtn) {
      toggleBtn.textContent = playing ? 'Pause' : 'Play';
      toggleBtn.setAttribute('aria-pressed', String(!playing));
    }
    if (deskBtn) {
      deskBtn.textContent = deskQuiet ? 'Show controls' : 'Desk';
      deskBtn.setAttribute('aria-pressed', String(deskQuiet));
    }
    for (const btn of poseBtns) {
      const id = btn.dataset.porchlightPose as StillPoseId;
      btn.setAttribute('aria-pressed', String(!playing && activeStill === id));
    }
  }

  function onDeskToggle() {
    deskQuiet = !deskQuiet;
    if (deskQuiet) {
      document.documentElement.dataset.porchlightQuiet = '1';
    } else {
      delete document.documentElement.dataset.porchlightQuiet;
    }
    syncControls();
    draw();
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function applyPose(next: MotionPose) {
    if (pictureLost) return;
    if (!poseChanged(currentPose, next)) return;
    const dirty = repaintAnimated(
      layers,
      light,
      next,
      currentPose,
      activeCardigan,
      activeLoaf,
      activeAppearance,
      activeDecor,
      activePet,
      activeShellId,
    );
    currentPose = next;
    if (!dirty.length) return;
    if (renderer) {
      for (const id of dirty) {
        spriteById.get(id)?.texture.source.update();
      }
      renderer.render(stage);
    } else {
      draw();
    }
  }

  function step(now: number) {
    rafId = 0;
    if (disposed || signal.aborted || !playing || document.hidden) return;
    if (!lastTick) {
      lastTick = now;
      lastPaint = now;
    }
    const elapsed = (now - lastTick) / 1000;
    lastTick = now;
    studyTime = (studyTime + Math.min(elapsed, 0.25)) % CYCLE_SECONDS;

    if (outing) {
      outingBank += Math.min(elapsed, 0.25) * 1000;
      if (outingBank >= WALK_FRAME_MS - 1) {
        const ms = outingBank;
        outingBank = 0;
        advanceOuting(ms);
      }
    }
    if (now - lastPaint >= FRAME_MS) {
      lastPaint = now;
      applyPose(sampleMotion(studyTime));
      if (activeRainEnabled && !activeReducedMotion) {
        rainTime += FRAME_MS / 1000;
        const st = activeCoordinator().getState();
        const activeBloom = st.home.life.garden.vaseBloomId
          ? st.home.life.garden.blooms.find((b) => b.id === st.home.life.garden.vaseBloomId) ?? null
          : null;
        const dirty = repaintShellAndWork(
          layers,
          light,
          activeDecor,
          {
            shellId: activeShellId,
            layout: st.home.layouts[activeShellId],
            inventory: st.home.inventory,
            activeWork:
              st.activity && st.activity.kind !== 'nap'
                ? { trade: st.activity.trade, mode: st.activity.mode ?? 'away' }
                : null,
            life: {
              pet: st.home.life.pet,
              vaseBloom: activeBloom,
              porchLight: st.home.life.porchLight,
              rainEnabled: true,
              rainTime,
              reducedMotion: false,
            },
          },
          currentPose,
          ['atmosphere'],
        );
        if (renderer) {
          for (const id of dirty) spriteById.get(id)?.texture.source.update();
          renderer.render(stage);
        } else {
          draw();
        }
      }
    }
    rafId = requestAnimationFrame(step);
  }

  function startLoop() {
    if (disposed || signal.aborted || !playing || document.hidden || rafId) return;
    lastTick = 0;
    rafId = requestAnimationFrame(step);
  }

  function startSimTimer() {
    if (simTimerId || disposed || signal.aborted) return;
    lastSimTickAt = clock.monotonic();
    simTimerId = window.setInterval(() => {
      if (disposed || signal.aborted || document.hidden) {
        lastSimTickAt = clock.monotonic();
        return;
      }
      const monoNow = clock.monotonic();
      const delta = Math.max(0, Math.min(monoNow - lastSimTickAt, 10_000));
      lastSimTickAt = monoNow;
      void maybeRoutine(delta);
      const coord = activeCoordinator();
      void coord.tickVisible(delta).then(({ state, changed }) => {
        if (disposed) return;
        if (changed || lightKeyFor(state.settings.lightOverride) !== activeLightKey) {
          syncSceneFromState(state);
          pushUI(state);
        } else if (state.activity || coord.getState().activity || state.history.pendingInvitation) {
          pushUI(state);
        }
      });
    }, SIM_TICK_MS);
  }

  function stopSimTimer() {
    if (simTimerId) {
      clearInterval(simTimerId);
      simTimerId = 0;
    }
  }

  async function enterGuestMode() {
    if (isGuest && guestCoordinator) return;
    const mem = createMemoryBackend();
    guestCoordinator = createTabCoordinator({
      backend: mem,
      clock,
      viewId: makeActionId('guest'),
      locks: null,
      channel: null,
      quiet,
      visible: !document.hidden,
      onStateChange: (nextState, role) => {
        if (isGuest) handleCoordinatorState(nextState, role);
      },
    });
    isGuest = true;
    await guestCoordinator.start();
    handleCoordinatorState(guestCoordinator.getState(), guestCoordinator.getRole());
    ui?.announce('Looking around as a guest. Nothing is saved.');
  }

  function announceEvents(events: readonly PresentationEvent[]) {
    for (const ev of events) {
      if (ev.type === 'milestone_unlocked') {
        ui?.announce(`Milestone unlocked: ${ev.label} (${ev.trade} ${ev.xp} XP)!`);
      } else if (ev.type === 'nap_woken') {
        ui?.announce(
          ev.early
            ? `Woke early (+${ev.staminaGained} stamina).`
            : `Refreshed from nap (+${ev.staminaGained} stamina).`,
        );
      }
    }
  }

  async function exitGuestModeForMoveIn(
    name: string,
    cardiganColor: CardiganColor,
    presetId: PresetId,
    shellId: HomeShellId = 'mesquite_cottage',
  ) {
    if (guestCoordinator) {
      const oldGuest = guestCoordinator;
      guestCoordinator = null;
      isGuest = false;
      await oldGuest.close();
    }
    if (ownerCoordinator.getRole() !== 'writer') {
      await ownerCoordinator.requestControl();
    }
    const res = await ownerCoordinator.commit({
      type: 'move_in',
      actionId: makeActionId('move-in'),
      now: clock.now(),
      name,
      presetId,
      cardiganColor,
      shellId,
    });
    if (res.ok) {
      handleCoordinatorState(res.state, ownerCoordinator.getRole());
      ui?.announce(`${res.state.resident.name} moved in. The bread table is under Play.`);
    } else {
      pushUI();
      ui?.announce(`Could not move in (${res.reason ?? 'error'}).`);
    }
  }

  function mountUI() {
    if (!hudRoot || quiet) return;
    ui = mountPorchlightUI(hudRoot, {
      onMoveIn: async ({ name, cardiganColor, presetId, shellId }) => {
        await exitGuestModeForMoveIn(name, cardiganColor, presetId, shellId);
      },
      onLookAround: async () => {
        await enterGuestMode();
      },
      onEatToast: async () => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'eat_free_toast',
          actionId: makeActionId('toast'),
          now: clock.now(),
        });
        if (res.ok) {
          ui?.announce('Had some warm toast.');
        } else {
          ui?.announce(`Toast unavailable (${res.reason ?? 'read-only'}).`);
        }
        pushUI();
      },
      onEatFavoriteMeal: async () => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'eat_favorite_meal',
          actionId: makeActionId('fav-meal'),
          now: clock.now(),
        });
        if (res.ok) {
          ui?.announce('Enjoyed a favorite meal.');
        } else {
          ui?.announce(`Favorite meal unavailable (${res.reason ?? 'error'}).`);
        }
        pushUI();
      },
      onStartNap: async () => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'start_nap',
          actionId: makeActionId('nap'),
          now: clock.now(),
        });
        if (res.ok) {
          ui?.announce('Settled in for a 10-minute nap.');
        } else {
          ui?.announce(`Cannot nap right now (${res.reason ?? 'busy'}).`);
        }
        pushUI();
      },
      onPlayTogether: async () => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'play_together',
          actionId: makeActionId('play'),
          now: clock.now(),
        });
        if (res.ok) {
          ui?.announce('Played together for a bit.');
        } else {
          ui?.announce(`Play unavailable (${res.reason ?? 'read-only'}).`);
        }
        pushUI();
      },
      onStartErrand: async () => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'start_errand',
          actionId: makeActionId('errand'),
          now: clock.now(),
        });
        if (res.ok) {
          ui?.announce('Quick errand started.');
        } else {
          ui?.announce(`Errand blocked (${res.reason ?? 'read-only'}).`);
        }
        pushUI();
      },
      onStartWorkActivity: async (kind, trade, mode) => {
        const coord = activeCoordinator();
        const type =
          kind === 'work_order'
            ? 'start_work_order'
            : kind === 'practice'
              ? 'start_practice'
              : 'start_errand';
        const res = await coord.commit({
          type,
          actionId: makeActionId(kind),
          now: clock.now(),
          trade,
          mode,
        });
        if (res.ok) {
          syncSceneFromState(res.state);
          const label =
            kind === 'work_order' ? 'Work order' : kind === 'practice' ? 'Practice' : 'Quick errand';
          ui?.announce(`${label} (${trade}, ${mode === 'home' ? 'working here' : 'out'}) started.`);
        } else {
          ui?.announce(`Work blocked (${res.reason ?? 'read-only'}).`);
        }
        pushUI();
      },
      onSwitchTrade: async (trade: TradeId) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'switch_trade',
          actionId: makeActionId('trade'),
          now: clock.now(),
          trade,
        });
        if (res.ok) {
          ui?.announce(`Switched trade to ${trade}.`);
        }
        pushUI();
      },
      onUndoActivity: async () => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'undo_activity',
          actionId: makeActionId('undo'),
          now: clock.now(),
        });
        if (res.ok) {
          syncSceneFromState(res.state);
          ui?.announce('Activity undone and refunded.');
        } else {
          ui?.announce(`Could not undo (${res.reason ?? 'expired'}).`);
        }
        pushUI();
      },
      onRecallActivity: async () => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'recall_activity',
          actionId: makeActionId('recall'),
          now: clock.now(),
        });
        if (res.ok) {
          syncSceneFromState(res.state);
          const napEv = res.events.find((e) => e.type === 'nap_woken');
          if (napEv) {
            announceEvents([napEv]);
          } else {
            ui?.announce('Recalled with partial refund.');
          }
        } else {
          ui?.announce(`Could not recall (${res.reason ?? 'error'}).`);
        }
        pushUI();
      },
      onSwapChair: async (spot) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'swap_chair_spot',
          actionId: makeActionId('chair'),
          now: clock.now(),
          spot,
        });
        if (res.ok) {
          ui?.announce(spot === 'window' ? 'Armchair moved by the window.' : 'Armchair moved by the rug.');
        } else {
          ui?.announce(`Could not move chair (${res.reason ?? 'read-only'}).`);
        }
        pushUI();
      },
      onCommitLayout: async (shellId, placements) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'commit_room_layout',
          actionId: makeActionId('layout'),
          now: clock.now(),
          shellId,
          placements,
        });
        if (res.ok) {
          activeShellKey = '';
          syncSceneFromState(res.state);
          ui?.announce('Room layout saved.');
          pushUI();
          return '';
        }
        const msg = res.detail || `Layout invalid (${res.reason ?? 'error'}).`;
        ui?.announce(msg);
        pushUI();
        return msg;
      },
      onSwitchShell: async (shellId) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'switch_shell',
          actionId: makeActionId('shell'),
          now: clock.now(),
          shellId,
        });
        if (res.ok) {
          activeShellKey = '';
          syncSceneFromState(res.state);
          const swEv = res.events.find((e) => e.type === 'shell_switched');
          const returned =
            swEv && swEv.type === 'shell_switched' ? swEv.returnedItemIds.length : 0;
          ui?.announce(
            returned > 0
              ? `Switched home (${returned} incompatible item${returned === 1 ? '' : 's'} returned to storage).`
              : 'Switched home.',
          );
        } else {
          ui?.announce(`Could not switch home (${res.reason ?? 'error'}).`);
        }
        pushUI();
      },
      onBuyItem: async (catalogId) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'buy_item',
          actionId: makeActionId('buy'),
          now: clock.now(),
          catalogId,
        });
        if (res.ok) {
          const ev = res.events.find((e) => e.type === 'item_purchased');
          const itemLabel = ev && ev.type === 'item_purchased' ? ev.item.label : catalogId;
          ui?.announce(`Bought ${itemLabel}.`);
        } else {
          ui?.announce(`Could not buy (${res.detail || res.reason || 'error'}).`);
        }
        pushUI();
      },
      onRecolorItem: async (itemId, color) => {
        const res = await activeCoordinator().commit({
          type: 'recolor_item',
          actionId: makeActionId('recolor'),
          now: clock.now(),
          itemId,
          color,
        });
        if (res.ok) syncSceneFromState(res.state);
        ui?.announce(res.ok ? 'New color on. It’s always free.' : 'Could not change that color.');
        pushUI();
      },
      onUpdateLook: async ({ name, cardiganColor }) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'update_look',
          actionId: makeActionId('look'),
          now: clock.now(),
          name,
          cardiganColor,
        });
        if (res.ok) {
          ui?.announce(
            cardiganColor ? `Cardigan changed to ${cardiganColor}.` : `Name updated to ${res.state.resident.name}.`,
          );
        } else {
          ui?.announce(`Could not update look (${res.reason ?? 'read-only'}).`);
        }
        pushUI();
      },
      onBakeLoaf: async (recipe, eatNow) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'bake_loaf',
          actionId: makeActionId('bake'),
          now: clock.now(),
          loafId: recipe.id,
          shape: recipe.shape,
          doughColor: recipe.doughColor,
          bakeColor: recipe.bakeColor,
          strokes: recipe.strokes,
          eatNow,
        });
        if (res.ok) {
          syncSceneFromState(res.state);
          ui?.announce(eatNow ? 'Fresh loaf baked. Enjoyed a warm slice.' : 'Fresh loaf baked and saved.');
        } else {
          ui?.announce(`Could not bake loaf (${res.reason ?? 'read-only'}).`);
        }
        pushUI();
      },
      onLeaveItOut: async (loafId) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'leave_it_out',
          actionId: makeActionId('invite'),
          now: clock.now(),
          loafId,
        });
        if (res.ok) {
          ui?.announce('Left a marked slice on the table.');
        } else {
          ui?.announce(`Could not leave slice out (${res.reason ?? 'read-only'}).`);
        }
        pushUI();
      },
      onPickUpInvitation: async (reason) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'pick_up_invitation',
          actionId: makeActionId('pickup'),
          now: clock.now(),
          reason,
        });
        if (res.ok) {
          ui?.announce(
            reason === 'target_removed'
              ? 'Cleared the table. Your slice was safely returned.'
              : 'Picked the slice back up.',
          );
        } else {
          ui?.announce(`Could not pick up slice (${res.reason ?? 'error'}).`);
        }
        pushUI();
      },
      onDeleteNotebookEntry: async (entryId) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'delete_notebook_entry',
          actionId: makeActionId('del-note'),
          now: clock.now(),
          entryId,
        });
        if (res.ok) {
          ui?.announce('Note removed. Your saved loaf stays.');
        }
        pushUI();
      },
      onTogglePinNotebookEntry: async (entryId) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'toggle_pin_notebook_entry',
          actionId: makeActionId('pin-note'),
          now: clock.now(),
          entryId,
        });
        if (res.ok) {
          ui?.announce('Updated keepsake pin.');
        }
        pushUI();
      },
      onReplayNotebookEntry: async (entryId) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'replay_notebook_entry',
          actionId: makeActionId('replay-note'),
          now: clock.now(),
          entryId,
        });
        if (res.ok) {
          const ev = res.events.find((e) => e.type === 'invitation_replayed');
          ui?.announce(ev && ev.type === 'invitation_replayed' ? ev.entry.line : 'Replayed note.');
        }
        pushUI();
      },
      onApplyAppearance: async (appearance) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'update_appearance',
          actionId: makeActionId('appearance'),
          now: clock.now(),
          appearance,
        });
        if (res.ok) {
          syncSceneFromState(res.state);
          ui?.announce('Updated look saved.');
        } else {
          ui?.announce(`Could not save look (${res.reason ?? 'read-only'}).`);
        }
        pushUI();
      },
      onSaveMirrorDraft: async (draft) => {
        const coord = activeCoordinator();
        await coord.commit({
          type: 'save_mirror_draft',
          actionId: makeActionId('draft'),
          now: clock.now(),
          draft,
        });
      },
      onDiscardMirrorDraft: async () => {
        const coord = activeCoordinator();
        await coord.commit({
          type: 'discard_mirror_draft',
          actionId: makeActionId('discard-draft'),
          now: clock.now(),
        });
        ui?.announce('Mirror draft discarded.');
        pushUI();
      },
      onSaveLook: async (label, appearance) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'save_look',
          actionId: makeActionId('save-look'),
          now: clock.now(),
          label,
          appearance,
        });
        if (res.ok) {
          ui?.announce(`Saved look "${label}".`);
        } else {
          ui?.announce(`Could not save look (${res.reason ?? 'error'}).`);
        }
        pushUI();
      },
      onDeleteLook: async (lookId) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'delete_saved_look',
          actionId: makeActionId('del-look'),
          now: clock.now(),
          lookId,
        });
        if (res.ok) {
          ui?.announce('Removed saved look.');
        }
        pushUI();
      },
      onOpenDrawer: async () => {
        const coord = activeCoordinator();
        await coord.commit({
          type: 'open_drawer',
          actionId: makeActionId('drawer-open'),
          now: clock.now(),
        });
        pushUI();
      },
      onUnlockAllMotifs: async () => {
        const coord = activeCoordinator();
        await coord.commit({
          type: 'unlock_all_motifs',
          actionId: makeActionId('drawer-all'),
          now: clock.now(),
        });
        ui?.announce('All six drawer motifs unlocked.');
        pushUI();
      },
      onSaveDesign: async (design) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'upsert_design',
          actionId: makeActionId('design-save'),
          now: clock.now(),
          design,
        });
        if (res.ok) {
          designCache.invalidateDesign(design.id);
          activeDecorKey = '';
          syncSceneFromState(res.state);
          ui?.announce('Design saved.');
        }
        pushUI();
      },
      onCloneDesign: async (designId) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'clone_design',
          actionId: makeActionId('design-clone'),
          now: clock.now(),
          designId,
        });
        if (res.ok) ui?.announce('Cloned an independent copy.');
        pushUI();
      },
      onPlaceOrUpdate: async (placement) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'place_design',
          actionId: makeActionId('place'),
          now: clock.now(),
          placement,
        });
        if (res.ok) {
          activeDecorKey = '';
          syncSceneFromState(res.state);
          ui?.announce('Placed in the kitchen.');
        }
        pushUI();
      },
      onRemovePlacement: async (placementId) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'remove_placement',
          actionId: makeActionId('unplace'),
          now: clock.now(),
          placementId,
        });
        if (res.ok) {
          activeDecorKey = '';
          syncSceneFromState(res.state);
          ui?.announce('Removed from surface. Original stays in drawer.');
        }
        pushUI();
      },
      onDeleteEverywhere: async (designId) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'delete_design_everywhere',
          actionId: makeActionId('del-design'),
          now: clock.now(),
          designId,
        });
        if (res.ok) {
          const ev = res.events.find((e) => e.type === 'design_deleted');
          const removedSourceId =
            ev && ev.type === 'design_deleted' ? ev.removedSourceId : null;
          await coord.purgeDesignFromPrevious(designId, removedSourceId);
          if (removedSourceId) {
            decodedImages.delete(removedSourceId);
            blobUsage = await blobStore.remove(removedSourceId);
          }
          designCache.invalidateDesign(designId);
          activeDecorKey = '';
          syncSceneFromState(res.state);
          ui?.announce('Deleted everywhere.');
        }
        pushUI();
      },
      onAddPersonalImage: async (record, design) => {
        const stored = await blobStore.put(record);
        if (!stored.ok) {
          ui?.announce(stored.reason);
          return;
        }
        blobUsage = stored.usage;
        await decodeBlobImage(record);
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'upsert_design',
          actionId: makeActionId('personal-add'),
          now: clock.now(),
          design,
        });
        if (res.ok) {
          activeDecorKey = '';
          syncSceneFromState(res.state);
          ui?.announce('Added personal image locally on this browser.');
        }
        pushUI();
      },
      onToggleHidePersonalArt: (hide) => {
        hidePersonalArt = hide;
        designCache.clear();
        activeDecorKey = '';
        syncSceneFromState(activeCoordinator().getState());
        ui?.announce(hide ? 'Personal art hidden in this window.' : 'Personal art visible.');
        pushUI();
      },
      onExportArtworkBackup: async () => {
        const blobs = await blobStore.list();
        const backup = serializeArtworkBackup(
          activeCoordinator().getState(),
          blobs,
          clock.now(),
        );
        triggerJsonDownload('porchlight-backup-with-art.json', backup.json);
        ui?.announce(
          `Downloaded artwork backup (${Math.round(backup.byteLength / 1024)} KB, ${backup.blobCount} images).`,
        );
        return { byteLength: backup.byteLength, blobCount: backup.blobCount };
      },
      onRestoreArtworkBackup: async (jsonText) => {
        const parsed = parseArtworkBackup(jsonText);
        if (!parsed.ok) {
          ui?.announce(`Backup rejected: ${parsed.reason}`);
          return;
        }
        // Pictures are swapped first, so make sure the home itself will be accepted.
        const saver = isGuest && !ownerCoordinator.getState().home.movedIn ? ownerCoordinator : activeCoordinator();
        if (saver.getRole() !== 'writer' || saver.getStatus().mode === 'recovery_future_schema') {
          ui?.announce('This tab is only watching. Restore the backup in the tab that has control.');
          return;
        }
        const replaced = await blobStore.replaceAll(parsed.blobs);
        if (!replaced.ok) {
          ui?.announce(`Backup rejected: ${replaced.reason}`);
          return;
        }
        // A restored home belongs in the empty save, not in an unsaved look around.
        if (isGuest && guestCoordinator && !ownerCoordinator.getState().home.movedIn) {
          const visit = guestCoordinator;
          guestCoordinator = null;
          isGuest = false;
          await visit.close();
        }
        const coord = activeCoordinator();
        const res = await coord.importState(parsed.state);
        if (res.ok) {
          await syncBlobsFromStore();
          activeDecorKey = '';
          syncSceneFromState(res.state);
          ui?.announce(`Restored backup for ${res.state.resident.name}.`);
        } else {
          ui?.announce(`Backup restore failed (${res.reason ?? 'error'}).`);
        }
        pushUI();
      },
      onExportSave: () => {
        const json = serializeSave(activeCoordinator().getState(), clock.now());
        triggerJsonDownload('porchlight-save.json', json);
        ui?.announce('Save exported as JSON.');
      },
      onKeptHome: async () => {
        const coord = activeCoordinator();
        const kept = coord.getKept();
        if (!kept) return;
        if (kept.name === null) {
          triggerJsonDownload('porchlight-unreadable-home.json', JSON.stringify(kept.raw));
          ui?.announce('Saved the unreadable home as a file.');
          return;
        }
        const res = await coord.restoreKept();
        if (res.ok) {
          activeDecorKey = '';
          syncSceneFromState(res.state);
          ui?.announce(`Back in ${res.state.resident.name}’s home. The other one is kept in its place.`);
        } else ui?.announce(`Could not swap homes (${res.reason ?? 'error'}).`);
        pushUI();
      },
      onImportSave: async (jsonText) => {
        const parsed = parseSaveExport(jsonText);
        if (!parsed.ok) {
          ui?.announce(`Import rejected: ${parsed.reason}`);
          return;
        }
        // A restored home belongs in the empty save, not in an unsaved look around.
        if (isGuest && guestCoordinator && !ownerCoordinator.getState().home.movedIn) {
          const visit = guestCoordinator;
          guestCoordinator = null;
          isGuest = false;
          await visit.close();
        }
        const coord = activeCoordinator();
        const res = await coord.importState(parsed.state);
        if (res.ok) {
          syncSceneFromState(res.state);
          ui?.announce(`Imported home for ${res.state.resident.name}.${coord.getKept()?.name ? ' Your earlier home is kept under Home.' : ''}`);
        } else {
          ui?.announce(`Import failed (${res.reason ?? 'error'}).`);
        }
        pushUI();
      },
      onSaveTune: async (tune) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'save_tune',
          actionId: makeActionId('tune'),
          now: clock.now(),
          tune,
        });
        if (res.ok) {
          activeShellKey = '';
          syncSceneFromState(res.state);
          ui?.announce(`Saved tune "${tune.label}".`);
        }
        pushUI();
      },
      onLeaveTune: async (tune) => {
        const coord = activeCoordinator();
        await coord.commit({
          type: 'save_tune',
          actionId: makeActionId('tune'),
          now: clock.now(),
          tune,
        });
        const res = await coord.commit({
          type: 'leave_invitation',
          actionId: makeActionId('inv-chime'),
          now: clock.now(),
          kind: 'music_chime',
          payloadLabel: tune.label,
          tuneId: tune.id,
        });
        if (res.ok) {
          ui?.announce(`Left "${tune.label}" on the porch chime.`);
        }
        pushUI();
      },
      onVesselTap: (vessel) => {
        if (activeCoordinator().canPlaySound() && audio.isEnabled()) {
          audio.playVesselTap(vessel);
        }
      },
      onPlayTune: (beats) => {
        if (activeCoordinator().canPlaySound() && audio.isEnabled()) {
          audio.playTune(beats);
        }
      },
      onSaveGarden: async (pots, waterSlots) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'update_garden',
          actionId: makeActionId('garden'),
          now: clock.now(),
          pots,
          waterSlots,
        });
        if (res.ok) ui?.announce('Windowsill box saved.');
        pushUI();
      },
      onHarvestGarden: async (pots, waterSlots, bloomLabel) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'update_garden',
          actionId: makeActionId('harvest'),
          now: clock.now(),
          pots,
          waterSlots,
          harvest: true,
          bloomLabel,
        });
        if (res.ok) {
          activeShellKey = '';
          syncSceneFromState(res.state);
          const ev = res.events.find((e) => e.type === 'porch_light_unlocked');
          ui?.announce(
            ev
              ? 'Harvested fresh herbs & flowers! Glass pear porch light unlocked.'
              : 'Harvested fresh herbs & arranged flowers in the vase.',
          );
        }
        pushUI();
      },
      onConfigurePet: async (input) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'configure_pet',
          actionId: makeActionId('pet-cfg'),
          now: clock.now(),
          ...input,
        });
        if (res.ok) {
          activeShellKey = '';
          syncSceneFromState(res.state);
          ui?.announce(`Companion updated (${res.state.home.life.pet.status}).`);
        }
        pushUI();
      },
      onPetCompanion: async () => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'pet_companion',
          actionId: makeActionId('pet-pat'),
          now: clock.now(),
        });
        if (res.ok) {
          if (coord.canPlaySound() && audio.isEnabled()) audio.playPurr();
          ui?.announce(`Gave ${res.state.home.life.pet.name} a pat (+6 joy).`);
        }
        pushUI();
      },
      onLeaveInvitation: async (kind, label) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'leave_invitation',
          actionId: makeActionId(`inv-${kind}`),
          now: clock.now(),
          kind,
          payloadLabel: label,
        });
        if (res.ok) {
          activeShellKey = '';
          syncSceneFromState(res.state);
          ui?.announce(`Left ${kind.replace('_', ' ')} out.`);
        } else {
          ui?.announce(`Cannot leave invitation (${res.reason ?? 'busy'}).`);
        }
        pushUI();
      },
      onRespondSuggestion: async (accept) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'respond_preference_suggestion',
          actionId: makeActionId('pref'),
          now: clock.now(),
          accept,
        });
        if (res.ok) {
          ui?.announce(accept ? 'Added to usual routines.' : 'Suggestion cleared.');
        }
        pushUI();
      },
      onSetPorchLightMotif: async (motifId) => {
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'set_porch_light_motif',
          actionId: makeActionId('pl-motif'),
          now: clock.now(),
          motifId,
        });
        if (res.ok) {
          activeShellKey = '';
          syncSceneFromState(res.state);
          ui?.announce('Updated porch light projection.');
        }
        pushUI();
      },
      onUpdateSettings: async (input) => {
        if (input.soundEnabled) audio.unlock();
        const coord = activeCoordinator();
        const res = await coord.commit({
          type: 'update_settings',
          actionId: makeActionId('settings'),
          now: clock.now(),
          ...input,
        });
        if (res.ok) {
          activeShellKey = '';
          syncSceneFromState(res.state);
        }
        pushUI();
      },
      onToggleDeskMode: () => {
        deskQuiet = !deskQuiet;
        if (deskQuiet) {
          document.documentElement.dataset.porchlightQuiet = '1';
        } else {
          delete document.documentElement.dataset.porchlightQuiet;
        }
        syncControls();
        draw();
      },
    });
    pushUI();
    const home = ownerCoordinator.getState();
    if (home.home.movedIn) ui.announce(returnLine(home));
  }

  function onToggle() {
    playing = !playing;
    if (playing) {
      activeStill = null;
      startLoop();
    } else {
      stopLoop();
    }
    syncControls();
  }

  function hold(id: StillPoseId) {
    playing = false;
    activeStill = id;
    studyTime = STILL_POSES[id].time;
    stopLoop();
    applyPose({ ...STILL_POSES[id].pose });
    syncControls();
  }

  function onPoseClick(event: Event) {
    const btn = event.currentTarget as HTMLButtonElement;
    const id = btn.dataset.porchlightPose as StillPoseId;
    if (!(id in STILL_POSES)) return;
    hold(id);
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
      if (playing) startLoop();
    }
  }

  function onFocus() {
    if (!isGuest) {
      void ownerCoordinator.onFocus();
    }
  }

  function onCanvasClick(event: MouseEvent) {
    if (disposed || quiet || !activeExtraPlate) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const camera = frame(rect.width, rect.height);
    const roomX = (event.clientX - rect.left - camera.x) / camera.scale;
    const roomY = (event.clientY - rect.top - camera.y) / camera.scale;
    if (
      Math.hypot(roomX - EXTRA_PLATE_CENTER.x, roomY - EXTRA_PLATE_CENTER.y) <=
      EXTRA_PLATE_CENTER.hitRadius
    ) {
      ui?.revealExtraPlate();
    }
  }

  function dispose() {
    disposed = true;
    cancelAnimationFrame(relightFrame);
    stopLoop();
    stopSimTimer();
    ui?.dispose();
    ui = null;
    delete document.documentElement.dataset.porchlightQuiet;
    observer.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('focus', onFocus);
    canvas.removeEventListener('click', onCanvasClick);
    toggleBtn?.removeEventListener('click', onToggle);
    deskBtn?.removeEventListener('click', onDeskToggle);
    for (const btn of poseBtns) btn.removeEventListener('click', onPoseClick);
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
    canvas.removeEventListener('click', onCanvasClick);
    const next = document.createElement('canvas');
    next.dataset.renderer = 'canvas';
    next.addEventListener('click', onCanvasClick);
    canvas.replaceWith(next);
    canvas = next;
    draw();
  }

  function walkerPosition(chairOffset: number): [number, number] {
    return [who!.x - WALKER_BOX.footX + chairOffset * who!.withChair, who!.y - WALKER_BOX.footY];
  }

  function draw() {
    const { clientWidth: width, clientHeight: height } = root;
    if (pictureLost || disposed || signal.aborted || !width || !height || width > 8192 || height > 8192) return;
    const resolution = Math.min(window.devicePixelRatio || 1, 1.5);
    const camera = frame(width, height);
    const spotOffset = CHAIR_SPOT_OFFSETS[activeChairSpot];
    if (renderer) {
      renderer.resize(width, height, resolution);
      stage.scale.set(camera.scale);
      stage.position.set(camera.x, camera.y);
      for (const { x, y, id } of layers) {
        const isChairGroup = id === 'chair' || id === 'cat';
        const shiftX = isChairGroup ? camera.chairOffset + spotOffset.x : 0;
        const shiftY = isChairGroup ? spotOffset.y : 0;
        const sprite = spriteById.get(id)!;
        sprite.position.set(x + shiftX, y + shiftY);
        sprite.visible = false;
      }
      if (walker?.sprite) walker.sprite.visible = walker.loafSprite!.visible = false;
      order().forEach((id, index) => {
        const sprite = id === 'walker' ? walker!.sprite! : id === 'loaf' ? walker!.loafSprite! : spriteById.get(id)!;
        sprite.visible = true;
        if (id === 'walker') sprite.position.set(...walkerPosition(camera.chairOffset));
        if (id === 'loaf') sprite.position.set(LOAF_BOX.x, LOAF_BOX.y);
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
        if (id === 'walker') {
          ctx.drawImage(walker!.surface, ...walkerPosition(camera.chairOffset));
          continue;
        }
        if (id === 'loaf') {
          ctx.drawImage(walker!.loaf, LOAF_BOX.x, LOAF_BOX.y);
          continue;
        }
        const { surface, x, y } = byId.get(id)!;
        const isChairGroup = id === 'chair' || id === 'cat';
        const shiftX = isChairGroup ? camera.chairOffset + spotOffset.x : 0;
        const shiftY = isChairGroup ? spotOffset.y : 0;
        ctx.drawImage(surface, x + shiftX, y + shiftY);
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
      root.append(canvas);
    }
    draw();
    observer.observe(root);
    toggleBtn?.addEventListener('click', onToggle);
    deskBtn?.addEventListener('click', onDeskToggle);
    for (const btn of poseBtns) btn.addEventListener('click', onPoseClick);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    canvas.addEventListener('click', onCanvasClick);
    syncControls();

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
    syncSceneFromState(ownerCoordinator.getState());
    mountUI();
    startSimTimer();
    if (playing) startLoop();
    report('mounted');
    return dispose;
  } catch (error) {
    dispose();
    throw error;
  }
}

export { buildPlanes, frame, paintPlane, planes };
