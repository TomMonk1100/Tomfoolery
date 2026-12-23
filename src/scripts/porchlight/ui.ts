import { mountBreadBench } from './activities/breadBench';
import { mountJunkDrawer } from './activities/drawer';
import { mountWindowsillGarden } from './activities/garden';
import { mountTinRoof } from './activities/tinRoof';
import { button, bust, catIcon, el, propIcon, wholePerson, type Child } from './panels/kit';
import { mountCloset } from './panels/closet';
import { mountDecorate, type DecorTab } from './panels/decorate';
import { mountMemes } from './panels/memes';
import { mountMore } from './panels/more';
import { SHELL_DEFS, SHELL_ORDER } from './room/catalog';
import type { BlobUsage, StoredBlobRecord } from './save/blobs';
import type { SaveStatus } from './save/store';
import type { KeptSummary, TabCommand, TabRole } from './save/tabs';
import { ERRAND_DEF, FAVORITE_MEAL_DEF, WORK_ORDER_DEF } from './sim/actions';
import { CHARACTER_PRESETS, cloneAppearance, type AppearanceRecipe } from './sim/appearance';
import type { DrawerDesign, MotifId } from './sim/drawer';
import type { TinRoofTune, VesselKind } from './sim/life';
import type { ActivityMode, HomeShellId, PorchlightState, PresentationEvent, TradeId } from './sim/types';
import { WISHES } from './sim/wishes';

type Bare<T> = T extends unknown ? Omit<T, 'actionId' | 'now' | 'expectedRevision' | 'visibleElapsed'> : never;
/** A command without the bookkeeping. The page adds the id and the time. */
export type CommandBody = Bare<TabCommand>;
export interface SendResult { ok: boolean; message?: string; events?: readonly PresentationEvent[] }

export interface PorchlightUIViewState {
  /** The home an import or a damaged save set aside. */
  kept?: KeptSummary | null;
  state: PorchlightState;
  role: TabRole;
  status: SaveStatus;
  isGuest: boolean;
  now: number;
  blobUsage: BlobUsage;
  hidePersonalArt: boolean;
  imageLookup(sourceId: string): CanvasImageSource | null;
}

export interface PorchlightUIHooks {
  send(body: CommandBody): Promise<SendResult>;
  lookAround(): Promise<void>;
  /** Shows a look in the room without wearing it. Null puts the real one back. */
  tryLook(appearance: AppearanceRecipe | null): void;
  showMeme(id: MotifId): void;
  mark(at: { x: number; y: number; width: number; bad?: boolean } | null): void;
  deleteDesign(designId: string): Promise<void>;
  addPersonalImage(record: StoredBlobRecord, design: DrawerDesign): Promise<void>;
  hidePersonalArt(hide: boolean): void;
  exportArtwork(): Promise<{ byteLength: number; blobCount: number }>;
  restoreArtwork(jsonText: string): Promise<void>;
  exportSave(): void;
  importSave(jsonText: string): Promise<void>;
  swapKeptHome(): Promise<void>;
  tapVessel(vessel: VesselKind): void;
  playTune(beats: TinRoofTune['beats']): void;
  unlockSound(): void;
  /** Makes this tab the one that plays and saves. */
  takeOver(): Promise<void>;
  setPlaying(playing: boolean): void;
  desk(): void;
  say(message: string): void;
}

type Tray = 'eat' | 'play' | 'work';
type Sheet = 'clothes' | 'decorate' | 'memes' | 'more' | 'bench' | 'tin' | 'garden' | 'drawer';
export type OpenTarget = 'plate' | 'bread' | 'memes' | 'garden';
const TITLES: Record<Sheet, string> = {
  clothes: 'Closet', decorate: 'Decorate the house', memes: 'Cat memes', more: 'More', bench: 'Bake a loaf', tin: 'Make a tune', garden: 'Window box', drawer: 'Make your own',
};
const WISH_GOES: Record<keyof typeof WISHES, Tray | Sheet | 'nap'> = {
  toast: 'eat', stew: 'eat', bake: 'bench', dance: 'play', pat: 'play', water: 'garden', look: 'clothes', decorate: 'decorate', meme: 'memes', work: 'work', nap: 'nap',
};
const TRADES: Record<TradeId, string> = { baker: 'Baker', stitcher: 'Tailor', gardener: 'Gardener' };
/** Someone to be, until you type a better name. */
const NAMES = ['Robin', 'Otis', 'Pearl', 'Zuri', 'Cricket', 'Biscuit', 'Linus', 'Theo', 'Gus', 'Nova', 'Juniper', 'Marge'];
const clockText = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s}s`; };

export function mountPorchlightUI(root: HTMLElement, hooks: PorchlightUIHooks) {
  let view: PorchlightUIViewState | null = null;
  let tray: Tray | null = null, sheet: Sheet | null = null, disposed = false;
  let panel: { update?(): void; dispose?(): void; drag?: ReturnType<typeof mountDecorate>['drag'] } | null = null;
  let mode: ActivityMode = 'home', opener: HTMLElement | null = null;
  let faceKey = '', still = false, movingIn = false;
  let look = cloneAppearance(CHARACTER_PRESETS[0].appearance), shell: HomeShellId = 'mesquite_cottage', typed = false;

  const live = el('p', { className: 'sr-only', role: 'status', aria: { live: 'polite' } });
  const face = button('', 'pl-face', () => open('clothes'), 'Clothes and looks');
  const coins = el('span', { className: 'pl-coins' });
  const bar = (label: string, kind: string) => {
    const fill = el('i');
    const node = el('div', { className: `pl-bar pl-bar-${kind}`, role: 'meter', aria: { label, valuemin: '0', valuemax: '100' } }, el('span', {}, label), el('b', {}, fill));
    return { node, set(v: number) { fill.style.width = `${v}%`; node.setAttribute('aria-valuenow', String(Math.round(v))); node.classList.toggle('pl-low', v < 30); } };
  };
  const bars = { fullness: bar('Food', 'food'), stamina: bar('Energy', 'energy'), joy: bar('Joy', 'joy') };
  const name = el('strong', { className: 'pl-name' });
  const stats = el('div', { className: 'pl-stats' }, face, el('div', {}, el('div', { className: 'pl-name-row' }, name, coins), el('div', { className: 'pl-bars' }, bars.fullness.node, bars.stamina.node, bars.joy.node)));
  const more = button('More', 'pl-btn pl-more', () => open('more'));
  const sound = button('', 'pl-btn pl-more', () => { const on = !state().settings.soundEnabled; if (on) hooks.unlockSound(); void send({ type: 'update_settings', soundEnabled: on }); });
  const wishText = el('span'), wishPay = el('b');
  const wish = el('button', { type: 'button', className: 'pl-wish', onclick: () => followWish() }, el('small', {}, 'Wish'), wishText, wishPay);
  const banner = el('div', { className: 'pl-banner', hidden: true });
  const jobText = el('span'), jobFill = el('i'), jobStop = button('', 'pl-btn pl-btn-small', () => stopJob());
  const jobBar = el('div', { className: 'pl-job', hidden: true }, jobText, el('b', {}, jobFill), jobStop);
  const trayEl = el('div', { className: 'pl-tray', hidden: true });

  const dockKeys = {
    eat: ['Eat', () => propIcon('toast')], play: ['Play', () => catIcon('dance')], nap: ['Nap', () => catIcon('sleep')], work: ['Work', () => propIcon('coin')],
    clothes: ['Clothes', () => propIcon('shirt')], decorate: ['House', () => propIcon('present')], memes: ['Memes', () => catIcon('blep')],
  } as const;
  type Key = keyof typeof dockKeys;
  const dockButtons = {} as Record<Key, HTMLButtonElement>;
  const dock = el('div', { className: 'pl-dock', role: 'toolbar', aria: { label: 'Things to do' } }, ...(Object.keys(dockKeys) as Key[]).map((key) => {
    const [label, icon] = dockKeys[key];
    const b = button(icon(), 'pl-key', () => press(key));
    b.append(el('span', {}, label));
    b.dataset.key = key;
    return dockButtons[key] = b;
  }));
  const bottom = el('div', { className: 'pl-bottom' }, trayEl, dock);
  const hud = el('div', { className: 'pl-hud' }, el('div', { className: 'pl-top' }, stats, el('div', { className: 'pl-row pl-corner' }, sound, more)), wish, banner, jobBar, bottom);
  const welcome = el('div', { className: 'pl-welcome', hidden: true });

  const sheetTitle = el('h2', { tabIndex: -1 }), sheetBody = el('div', { className: 'pl-sheet-body' });
  const sheetEl = el('section', { className: 'pl-sheet', hidden: true, aria: { label: 'Panel' } },
    el('header', {}, sheetTitle, button('✕', 'pl-close', () => close(), 'Close')), sheetBody);
  root.replaceChildren(hud, welcome, sheetEl, live);

  const frameEl = root.closest<HTMLElement>('.porchlight-frame');
  const state = () => view!.state;
  const send = (body: CommandBody) => hooks.send(body);

  function press(key: Key) {
    if (key === 'nap') { setTray(null); void send({ type: 'start_nap' }); }
    else if (key === 'eat' || key === 'play' || key === 'work') { if (sheet) close(false); setTray(tray === key ? null : key); }
    else if (sheet === key) close();
    else open(key);
  }

  function followWish() {
    if (!view) return;
    const to = WISH_GOES[state().home.life.wish.id];
    if (to === 'nap') press('nap');
    else if (to === 'eat' || to === 'play' || to === 'work') { if (sheet) close(false); setTray(to); }
    else open(to);
  }

  function setTray(next: Tray | null) {
    tray = next;
    trayEl.hidden = !next;
    renderTray();
    renderKeys();
  }

  const choice = (icon: Child, label: string, note: string, go: () => void) => {
    const b = button(icon || '', 'pl-pick', () => { const from = tray; setTray(null); if (from) dockButtons[from].focus({ preventScroll: true }); go(); });
    b.append(el('span', {}, label), el('small', {}, note));
    return b;
  };

  function renderTray() {
    if (!tray || !view) return trayEl.replaceChildren();
    const trade = state().home.activeTrade;
    if (tray === 'eat') trayEl.replaceChildren(
      choice(propIcon('toast', 48), 'Toast', 'Free', () => void send({ type: 'eat_free_toast' })),
      choice(propIcon('stew', 48), 'Stew', `${FAVORITE_MEAL_DEF.coinCost} coins`, () => void send({ type: 'eat_favorite_meal' })),
      choice(propIcon('loaf', 48), 'Bake', 'Draw on it', () => open('bench')));
    else if (tray === 'play') trayEl.replaceChildren(
      choice(catIcon('dance', 48), 'Dance', 'With the cat', () => void send({ type: 'play_together' })),
      choice(catIcon('pet', 48), 'Pat', 'Purrs likely', () => void send({ type: 'pet_companion' })),
      choice(propIcon('mug', 48), 'Tune', 'On the pots', () => open('tin')),
      choice(propIcon('can', 48), 'Garden', 'Window box', () => open('garden')));
    else {
      const seg = (label: string, on: boolean, go: () => void) => { const b = button(label, 'pl-btn pl-btn-small', () => { go(); renderTray(); }); b.setAttribute('aria-pressed', String(on)); return b; };
      trayEl.replaceChildren(
        el('div', { className: 'pl-tray-row', role: 'group', aria: { label: 'Kind of job' } }, ...(Object.keys(TRADES) as TradeId[]).map((id) => seg(TRADES[id], trade === id, () => void send({ type: 'switch_trade', trade: id })))),
        el('div', { className: 'pl-tray-row', role: 'group', aria: { label: 'Where' } }, seg('At home', mode === 'home', () => { mode = 'home'; }), seg('Out in town', mode === 'away', () => { mode = 'away'; })),
        choice(propIcon('coin', 48), 'Quick job', `${ERRAND_DEF.durationMs / 1000}s · +${ERRAND_DEF.coinReward}`, () => void send({ type: 'start_errand', mode })),
        choice(propIcon('present', 48), 'Big job', `${WORK_ORDER_DEF.durationMs / 60_000} min · +${WORK_ORDER_DEF.coinReward}`, () => void send({ type: 'start_work_order', mode })),
        choice(propIcon('book', 48), 'Practice', 'Earn raises', () => void send({ type: 'start_practice', mode })));
    }
  }

  function renderKeys() {
    for (const key of Object.keys(dockButtons) as Key[]) dockButtons[key].setAttribute('aria-pressed', String(key === tray || key === sheet));
  }

  function stopJob() {
    if (!view?.state.activity) return;
    void send({ type: view.now < view.state.activity.undoUntil ? 'undo_activity' : 'recall_activity' });
  }

  function open(which: Sheet, extra?: DecorTab) {
    if (!view || disposed) return;
    if (!sheet) opener = document.activeElement as HTMLElement | null;
    panel?.dispose?.();
    panel = null;
    setTray(null);
    sheet = which;
    sheetTitle.textContent = TITLES[which];
    const host = el('div', { className: `pl-panel pl-panel-${which}` });
    sheetBody.replaceChildren(host);
    sheetBody.scrollTop = 0;
    sheetEl.hidden = false;
    frameEl?.classList.add('pl-has-sheet');
    const s = state();
    if (which === 'clothes') {
      const closet = mountCloset(host, s.resident.appearance, s.resident.savedLooks, s.header.seed, {
        apply: (appearance) => void send({ type: 'update_appearance', appearance }),
        saveLook: (label, appearance) => void send({ type: 'save_look', label, appearance }),
        deleteLook: (lookId) => void send({ type: 'delete_saved_look', lookId }),
      });
      panel = { update: () => closet.update(state().resident.appearance, state().resident.savedLooks) };
    } else if (which === 'decorate') {
      const decorate = mountDecorate(host, s, { send, mark: hooks.mark, say: hooks.say }, extra);
      panel = { update: () => decorate.update(state()), dispose: decorate.dispose, drag: decorate.drag };
    } else if (which === 'memes') {
      // Homes from before the memes moved in still get the first few.
      if (!s.home.drawer.unlockedMotifs.length) void send({ type: 'open_drawer' });
      const memes = mountMemes(host, s, { send, show: hooks.showMeme, makeYourOwn: () => open('drawer') });
      panel = { update: () => memes.update(state()) };
    } else if (which === 'more') {
      const m = mountMore(host, view, hooks, () => still);
      panel = { update: () => m.update(view!) };
    } else if (which === 'bench') {
      panel = mountBreadBench(host, {
        reducedMotion: s.settings.reducedMotion, initialRecipe: s.home.latestLoaf,
        onBake: async (recipe, eatNow) => {
          close();
          await send({ type: 'bake_loaf', loafId: recipe.id, shape: recipe.shape, doughColor: recipe.doughColor, bakeColor: recipe.bakeColor, strokes: recipe.strokes, eatNow });
        },
        onClose: () => close(),
      });
    } else if (which === 'tin') {
      const tin = mountTinRoof(host, { seed: s.header.seed, rainEnabled: s.home.life.rainEnabled, initialTunes: s.home.life.tunes }, {
        onSaveTune: (tune) => void send({ type: 'save_tune', tune }),
        onLeaveOnChime: async (tune) => {
          if ((await send({ type: 'save_tune', tune })).ok) await send({ type: 'leave_invitation', kind: 'music_chime', payloadLabel: tune.label, tuneId: tune.id });
        },
        onVesselTap: hooks.tapVessel, onPlayTune: hooks.playTune, onClose: () => close(),
      });
      panel = { update: () => tin.update(state().home.life.tunes), dispose: tin.dispose };
    } else if (which === 'garden') {
      const garden = mountWindowsillGarden(host, s.home.life.garden, {
        onSaveArrangement: (pots, waterSlots) => void send({ type: 'update_garden', pots, waterSlots }),
        onHarvest: (pots, waterSlots, bloomLabel) => void send({ type: 'update_garden', pots, waterSlots, harvest: true, bloomLabel }),
        onClose: () => close(),
      });
      panel = { update: () => garden.update(state().home.life.garden), dispose: garden.dispose };
    } else {
      const facts = () => ({ drawer: state().home.drawer, savedLoaves: state().history.savedLoaves, blobUsage: view!.blobUsage, hidePersonalArt: view!.hidePersonalArt });
      const drawer = mountJunkDrawer(host, {
        ...facts(), imageLookup: (id) => view?.imageLookup(id) ?? null,
        onUnlockAll: () => void send({ type: 'unlock_all_motifs' }),
        onSaveDesign: (design) => void send({ type: 'upsert_design', design }),
        onCloneDesign: (designId) => void send({ type: 'clone_design', designId }),
        onPlaceOrUpdate: (placement) => void send({ type: state().home.drawer.placements.some((p) => p.id === placement.id) ? 'update_placement' : 'place_design', placement }),
        onRemovePlacement: (placementId) => void send({ type: 'remove_placement', placementId }),
        onDeleteEverywhere: hooks.deleteDesign, onAddPersonalImage: hooks.addPersonalImage, onToggleHidePersonalArt: hooks.hidePersonalArt,
        onExportStandard: hooks.exportSave, onExportArtworkBackup: hooks.exportArtwork, onRestoreArtworkBackup: hooks.restoreArtwork, onClose: () => open('memes'),
      });
      panel = { update: () => drawer.update(facts()), dispose: drawer.dispose };
    }
    renderKeys();
    sheetTitle.focus({ preventScroll: true });
  }

  function close(giveBack = true) {
    if (!sheet) return;
    panel?.dispose?.();
    panel = null;
    const key = sheet;
    sheet = null;
    sheetEl.hidden = true;
    sheetBody.replaceChildren();
    frameEl?.classList.remove('pl-has-sheet');
    renderKeys();
    if (giveBack) (opener?.isConnected && opener !== document.body ? opener : dockButtons[key as Key])?.focus({ preventScroll: true });
  }

  function buildWelcome() {
    const input = el('input', { className: 'pl-input', id: 'pl-name', value: NAMES[0], maxLength: 24, required: true, autocomplete: 'off' });
    input.addEventListener('input', () => { typed = true; });
    const people = CHARACTER_PRESETS.map((p, i) => {
      const b = button(wholePerson(p.appearance, 64, 78), 'pl-card', () => {
        look = cloneAppearance(p.appearance);
        if (!typed) input.value = NAMES[i];
        people.forEach((q) => q.setAttribute('aria-pressed', String(q === b)));
        hooks.tryLook(look);
      }, p.label);
      b.setAttribute('aria-pressed', String(i === 0));
      return b;
    });
    const homes = SHELL_ORDER.map((id) => {
      const b = button(SHELL_DEFS[id].label, 'pl-btn pl-btn-small', () => { shell = id; homes.forEach((h) => h.setAttribute('aria-pressed', String(h === b))); });
      b.setAttribute('aria-pressed', String(id === shell));
      return b;
    });
    const bring = el('input', { type: 'file', accept: 'application/json,.json', className: 'pl-file' });
    bring.addEventListener('change', async () => { const f = bring.files?.[0]; if (f) await hooks.importSave(await f.text()); bring.value = ''; });
    welcome.replaceChildren(el('form', {
      className: 'pl-welcome-card',
      onsubmit: (e: Event) => {
        e.preventDefault();
        if (input.value.trim()) void send({ type: 'move_in', name: input.value.trim(), appearance: look, presetId: look.presetId, cardiganColor: 'mesquite', shellId: shell });
      },
    },
    el('h2', {}, 'Who lives here?'),
    el('div', { className: 'pl-cards pl-people', role: 'group', aria: { label: 'Pick someone' } }, ...people),
    el('div', { className: 'pl-row' }, el('label', { htmlFor: 'pl-name' }, 'Name'), input),
    el('div', { className: 'pl-row pl-pick-home', role: 'group', aria: { label: 'Home' } }, ...homes),
    el('button', { type: 'submit', className: 'pl-btn pl-btn-primary pl-go' }, 'Move in'),
    el('div', { className: 'pl-row pl-quiet' }, button('Just look around', 'pl-link', () => { movingIn = false; void hooks.lookAround(); }), el('label', { className: 'pl-link' }, 'Bring a home back', bring))));
  }

  function render() {
    if (!view || disposed) return;
    const { state: s, isGuest, status, role, now } = view;
    const inside = s.home.movedIn || (isGuest && !movingIn);
    if (s.home.movedIn) movingIn = false;
    if (!inside && welcome.hidden) {
      if (sheet) close(false);
      buildWelcome();
      hooks.tryLook(look);
    }
    welcome.hidden = inside;
    hud.classList.toggle('pl-outside', !inside);
    frameEl?.classList.toggle('pl-has-welcome', !inside);
    if (!inside) return;
    name.textContent = s.resident.name;
    const money = String(Math.floor(s.coins));
    if (coins.textContent !== money) {
      coins.textContent = money;
      coins.setAttribute('aria-label', `${money} coins`);
      coins.classList.remove('pl-bump');
      void coins.offsetWidth;
      coins.classList.add('pl-bump');
    }
    for (const key of ['fullness', 'stamina', 'joy'] as const) bars[key].set(s.resident.meters[key]);
    const nextFace = JSON.stringify(s.resident.appearance);
    if (nextFace !== faceKey) {
      faceKey = nextFace;
      face.replaceChildren(bust(s.resident.appearance, 52, 52));
    }
    sound.textContent = s.settings.soundEnabled ? 'Sound on' : 'Sound off';
    sound.setAttribute('aria-pressed', String(s.settings.soundEnabled));
    const want = WISHES[s.home.life.wish.id];
    wishText.textContent = want.ask;
    wishPay.textContent = `+${want.coins}`;
    for (const key of Object.keys(dockButtons) as Key[]) dockButtons[key].classList.toggle('pl-wanted', key === want.button);

    const job = s.activity;
    jobBar.hidden = !job;
    if (job) {
      const whole = Math.max(1, job.finishesAt - job.startedAt), left = job.finishesAt - now;
      jobText.textContent = `${job.kind === 'nap' ? 'Napping' : job.kind === 'practice' ? 'Practicing' : job.mode === 'home' ? 'Working' : 'Out in town'} · ${clockText(left)}`;
      jobFill.style.width = `${Math.min(100, Math.max(0, (1 - left / whole) * 100))}%`;
      const label = now < job.undoUntil ? 'Undo' : job.kind === 'nap' ? 'Wake up' : 'Come back';
      if (jobStop.textContent !== label) jobStop.textContent = label;
    }
    dockButtons.nap.disabled = dockButtons.work.disabled = Boolean(job);

    const notice = isGuest ? 'guest' : role !== 'writer' ? 'watch' : status.notice ? status.notice : '';
    if (banner.dataset.kind !== notice) {
      banner.dataset.kind = notice;
      banner.hidden = !notice;
      if (notice === 'guest') banner.replaceChildren('Just looking. ', button('Move in', 'pl-btn pl-btn-small pl-btn-primary', () => { movingIn = true; render(); }));
      else if (notice === 'watch') banner.replaceChildren('Open in another tab. ', button('Play here', 'pl-btn pl-btn-small pl-btn-primary', () => void hooks.takeOver()));
      else banner.replaceChildren(notice);
    }
    panel?.update?.();
  }

  function onKey(event: KeyboardEvent) {
    if (event.key !== 'Escape') return;
    if (tray) { const was = tray; setTray(null); dockButtons[was].focus(); }
    else if (sheet) close();
  }
  root.addEventListener('keydown', onKey);

  return {
    update(next: PorchlightUIViewState, isStill = false) { view = next; still = isStill; render(); },
    announce(message: string) { live.textContent = message; },
    /** True while touching the room should move furniture. */
    arranging: () => sheet === 'decorate',
    drag: (phase: 'start' | 'move' | 'end', at: { x: number; y: number }) => panel?.drag?.(phase, at) ?? false,
    open(what: OpenTarget) {
      if (what === 'plate') { open('more'); hooks.say(`${state().resident.name} left this for you.`); }
      else open(what === 'bread' ? 'bench' : what);
    },
    dispose() {
      disposed = true;
      panel?.dispose?.();
      root.removeEventListener('keydown', onKey);
      frameEl?.classList.remove('pl-has-sheet', 'pl-has-welcome');
      root.replaceChildren();
    },
  };
}
export type PorchlightUIHandle = ReturnType<typeof mountPorchlightUI>;
