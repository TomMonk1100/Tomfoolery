import type {
  ActiveBuff,
  ChaosStage,
  ComputedStats,
  GoldenEventType,
  MetaBranch,
  MetaState,
  RunState,
  SpellId,
  StationId
} from './types';
import {
  banishPerk,
  buyMarketShares,
  buyMetaNode,
  buyStation,
  buyUpgrade,
  canBuyMetaNode,
  castSpell,
  claimGoldenEvent,
  computeStats,
  createInitialMeta,
  createNewRun,
  draftPerk,
  endRunAndAwardScales,
  evaluateAchievements,
  getAvailableUpgrades,
  getMaxAffordable,
  getMetaEffect,
  getMetaRank,
  getStationCost,
  handleCraftClick,
  previewScales,
  recordLizardTell,
  rerollDraft,
  sellMarketShares,
  servePatronOrder,
  summonHorse,
  tapBasker,
  tapHorse,
  tickRun
} from './engine/simulation';
import { formatInt, formatMoney, formatRate, formatTime } from './engine/format';
import {
  clearSave,
  computeOfflineEarnings,
  exportSave,
  importSave,
  loadGame,
  saveGame
} from './engine/persistence';
import { CafeAudio } from './audio/lofiAudio';
import { CafeCanvas } from './render/cafeCanvas';
import { STATIONS } from './data/stations';
import { UPGRADES } from './data/upgrades';
import { PERK_MAP } from './data/perks';
import { BOSS_MAP } from './data/bosses';
import { META_NODES, META_NODE_MAP } from './data/meta';
import { ACHIEVEMENTS } from './data/achievements';
import { PATRONS } from './data/patrons';
import { SPELL_MAP, createInitialMarket } from './data/spells';
import { TICKER_HEADLINES } from './data/ticker';

type CafeTab = 'stations' | 'upgrades' | 'exchange' | 'run' | 'terrarium' | 'journal';

const BRANCH_META: { id: MetaBranch; title: string; subtitle: string }[] = [
  { id: 'roast', title: 'Roast Mastery', subtitle: 'Brewing power & heat retention' },
  { id: 'basking', title: 'Basking Sight', subtitle: 'Lizard tells, golden events & drafts' },
  { id: 'midnight', title: 'Midnight Economy', subtitle: 'Rent relief, offline siphon & scales' }
];

const CHAOS_BADGE_CONFIG: Record<ChaosStage, { label: string; className: string }> = {
  0: {
    label: 'Cozy',
    className:
      'rounded-full border border-stone-600/70 bg-stone-800/90 px-2.5 py-0.5 text-[11px] font-bold text-stone-200'
  },
  1: {
    label: 'Uncanny',
    className:
      'rounded-full border border-amber-500/60 bg-amber-950/70 px-2.5 py-0.5 text-[11px] font-bold text-amber-200'
  },
  2: {
    label: 'Veil Fraying',
    className:
      'rounded-full border border-emerald-500/70 bg-emerald-950/70 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200'
  },
  3: {
    label: 'Reptilian Lounge',
    className:
      'rounded-full border border-lime-400/80 bg-lime-950/80 px-2.5 py-0.5 text-[11px] font-bold text-lime-200 shadow-sm shadow-lime-500/20'
  },
  4: {
    label: '🐴 HORSE CHAOS 5×',
    className:
      'rounded-full border border-fuchsia-400/90 bg-fuchsia-900/80 px-2.5 py-0.5 text-[11px] font-extrabold tracking-wide text-fuchsia-100 animate-pulse shadow-md shadow-fuchsia-500/40'
  }
};

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hydrateSave(rawMeta: MetaState, rawRun: RunState): { meta: MetaState; run: RunState } {
  const baseMeta = createInitialMeta();
  const meta: MetaState = {
    ...baseMeta,
    ...rawMeta,
    metaRanks: { ...baseMeta.metaRanks, ...(rawMeta.metaRanks ?? {}) },
    achievements: Array.isArray(rawMeta.achievements) ? [...rawMeta.achievements] : [],
    discoveredPatrons: rawMeta.discoveredPatrons ? { ...rawMeta.discoveredPatrons } : {}
  };

  const baseRun = createNewRun(meta);
  const run: RunState = {
    ...baseRun,
    ...rawRun,
    stations: { ...baseRun.stations, ...(rawRun.stations ?? {}) },
    purchasedUpgrades: Array.isArray(rawRun.purchasedUpgrades) ? [...rawRun.purchasedUpgrades] : [],
    activePerks: Array.isArray(rawRun.activePerks) ? [...rawRun.activePerks] : [],
    pendingDraft: Array.isArray(rawRun.pendingDraft) ? [...rawRun.pendingDraft] : null,
    banishedPerks: Array.isArray(rawRun.banishedPerks) ? [...rawRun.banishedPerks] : [],
    buffs: Array.isArray(rawRun.buffs) ? [...rawRun.buffs] : [],
    goldenEvents: Array.isArray(rawRun.goldenEvents) ? [...rawRun.goldenEvents] : [],
    brewCharge: typeof rawRun.brewCharge === 'number' ? rawRun.brewCharge : baseRun.brewCharge,
    steamMana: typeof rawRun.steamMana === 'number' ? rawRun.steamMana : baseRun.steamMana,
    maxSteamMana:
      typeof rawRun.maxSteamMana === 'number' && rawRun.maxSteamMana > 0
        ? rawRun.maxSteamMana
        : baseRun.maxSteamMana,
    baskers: Array.isArray(rawRun.baskers) ? rawRun.baskers.map((b) => ({ ...b })) : [],
    baskerCooldown:
      typeof rawRun.baskerCooldown === 'number' ? rawRun.baskerCooldown : baseRun.baskerCooldown,
    activeOrders: Array.isArray(rawRun.activeOrders)
      ? rawRun.activeOrders.map((o) => ({ ...o }))
      : [],
    orderCooldown:
      typeof rawRun.orderCooldown === 'number' ? rawRun.orderCooldown : baseRun.orderCooldown,
    ordersServedRun: typeof rawRun.ordersServedRun === 'number' ? rawRun.ordersServedRun : 0,
    baskersPoppedRun: typeof rawRun.baskersPoppedRun === 'number' ? rawRun.baskersPoppedRun : 0,
    market:
      Array.isArray(rawRun.market) && rawRun.market.length > 0
        ? rawRun.market.map((s) => ({
            ...s,
            history:
              Array.isArray(s.history) && s.history.length > 0 ? [...s.history] : [s.price]
          }))
        : createInitialMarket(),
    marketTickAccum: typeof rawRun.marketTickAccum === 'number' ? rawRun.marketTickAccum : 0,
    horseActive: Boolean(rawRun.horseActive),
    horseEnteredAt: rawRun.horseEnteredAt ?? null,
    horseTapsRun: rawRun.horseTapsRun ?? 0
  };

  return { meta, run };
}

function getBuyModeCount(
  stationId: StationId,
  owned: number,
  cash: number,
  meta: MetaState
): { count: number; cost: number; canAfford: boolean } {
  if (meta.buyMode === 10) {
    const cost = getStationCost(stationId, owned, meta, 10);
    return { count: 10, cost, canAfford: cash >= cost };
  }
  if (meta.buyMode === 'max') {
    const maxAffordable = getMaxAffordable(stationId, owned, cash, meta);
    const count = Math.max(1, maxAffordable);
    const cost = getStationCost(stationId, owned, meta, count);
    return { count, cost, canAfford: maxAffordable > 0 && cash >= cost };
  }
  const cost = getStationCost(stationId, owned, meta, 1);
  return { count: 1, cost, canAfford: cash >= cost };
}

export function initCafeGame(root: HTMLElement): () => void {
  const ac = new AbortController();
  const { signal } = ac;

  // Query DOM hooks inside root
  const canvasEl = root.querySelector<HTMLCanvasElement>('[data-cafe-canvas]');
  const tickerEl = root.querySelector<HTMLElement>('[data-cafe-ticker]');
  const cashEl = root.querySelector<HTMLElement>('[data-cafe-cash]');
  const cpsEl = root.querySelector<HTMLElement>('[data-cafe-cps]');
  const clickValEl = root.querySelector<HTMLElement>('[data-cafe-click-val]');
  const shiftEl = root.querySelector<HTMLElement>('[data-cafe-shift]');
  const overdriveBadgeEl = root.querySelector<HTMLElement>('[data-cafe-overdrive-badge]');
  const chaosBadgeEl = root.querySelector<HTMLElement>('[data-cafe-chaos-badge]');
  const steamBarEl = root.querySelector<HTMLElement>('[data-cafe-steam-bar]');
  const steamTextEl = root.querySelector<HTMLElement>('[data-cafe-steam-text]');
  const spellButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-cafe-spell]'));
  const bossBadgeEl = root.querySelector<HTMLElement>('[data-cafe-boss-badge]');
  const rentTextEl = root.querySelector<HTMLElement>('[data-cafe-rent-text]');
  const rentBarEl = root.querySelector<HTMLElement>('[data-cafe-rent-bar]');
  const heatTextEl = root.querySelector<HTMLElement>('[data-cafe-heat-text]');
  const heatBarEl = root.querySelector<HTMLElement>('[data-cafe-heat-bar]');
  const veilTextEl = root.querySelector<HTMLElement>('[data-cafe-veil-text]');
  const veilBarEl = root.querySelector<HTMLElement>('[data-cafe-veil-bar]');
  const scalesEl = root.querySelector<HTMLElement>('[data-cafe-scales]');
  const buffsEl = root.querySelector<HTMLElement>('[data-cafe-buffs]');
  const lensBtn = root.querySelector<HTMLButtonElement>('[data-cafe-lens-btn]');
  const muteBtn = root.querySelector<HTMLButtonElement>('[data-cafe-mute-btn]');
  const horseBtn = root.querySelector<HTMLButtonElement>('[data-cafe-horse-btn]');
  const ascendBtn = root.querySelector<HTMLButtonElement>('[data-cafe-ascend-btn]');
  const toastEl = root.querySelector<HTMLElement>('[data-cafe-toast]');
  const tabButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-cafe-tab]'));
  const panelEl = root.querySelector<HTMLElement>('[data-cafe-panel]');
  const draftModalEl = root.querySelector<HTMLElement>('[data-cafe-draft-modal]');
  const draftTitleEl = root.querySelector<HTMLElement>('[data-cafe-draft-title]');
  const draftCardsEl = root.querySelector<HTMLElement>('[data-cafe-draft-cards]');
  const rerollBtn = root.querySelector<HTMLButtonElement>('[data-cafe-reroll-btn]');
  const endModalEl = root.querySelector<HTMLElement>('[data-cafe-end-modal]');
  const endSummaryEl = root.querySelector<HTMLElement>('[data-cafe-end-summary]');
  const newRunBtn = root.querySelector<HTMLButtonElement>('[data-cafe-new-run-btn]');
  const openTerrariumBtn = root.querySelector<HTMLButtonElement>('[data-cafe-open-terrarium-btn]');

  // Initialize state from save or fresh
  const loadedSave = loadGame();
  let meta: MetaState;
  let run: RunState;
  let pendingOfflineToast: string | null = null;

  if (loadedSave) {
    const hydrated = hydrateSave(loadedSave.meta, loadedSave.run);
    meta = hydrated.meta;
    run = hydrated.run;

    if (run.status === 'playing') {
      const stats = computeStats(run, meta);
      const offlineEff = 0.25 + getMetaEffect(meta, 'offline_rate');
      const offline = computeOfflineEarnings({ meta, run }, Date.now(), stats.cps, offlineEff);
      if (offline.seconds >= 30 && offline.earned > 0) {
        run.cash += offline.earned;
        run.totalEarnedRun += offline.earned;
        run.shiftEarned += offline.earned;
        meta.lifetimeEarned += offline.earned;
        pendingOfflineToast = `Welcome back! Earned ${formatMoney(offline.earned)} in ${formatTime(offline.seconds)} away.`;
      }
    }
  } else {
    meta = createInitialMeta();
    run = createNewRun(meta);
  }

  const audio = new CafeAudio(meta.muted);

  let activeTab: CafeTab = 'stations';
  let lastChaosStage: ChaosStage = computeStats(run, meta).chaosStage;
  audio.setChaosLevel(lastChaosStage);
  let toastTimer: number | null = null;
  let lastPanelRenderMs = 0;
  let lastPanelHtml = '';
  let lastPanelSig = '';
  let lastBuffsHtml = '';
  let lastDraftSig = '';
  let lastEndSig = '';
  let lastTickerIndex = -1;
  let tickerElapsed = 0;
  let achievementElapsed = 0;
  let lastAutoSaveMs = performance.now();
  let lastAwardedScales = run.status === 'ended' ? run.lastScalePreview || previewScales(run, meta) : 0;
  let isPointerDownInPanel = false;
  let saveIoDraft = '';
  let rafId = 0;
  let destroyed = false;

  function showToast(message: string): void {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.remove('hidden', 'opacity-0');
    toastEl.classList.add('is-visible', 'opacity-100');
    if (toastTimer !== null) {
      window.clearTimeout(toastTimer);
    }
    toastTimer = window.setTimeout(() => {
      if (!toastEl) return;
      toastEl.classList.remove('is-visible', 'opacity-100');
      toastEl.classList.add('opacity-0');
      toastTimer = null;
    }, 3500);
  }

  function checkAchievements(): void {
    const unlocked = evaluateAchievements(run, meta);
    if (unlocked.length > 0) {
      const first = unlocked[0];
      const suffix = unlocked.length > 1 ? ` (+${unlocked.length - 1} more)` : '';
      showToast(`${first.icon} Loyalty Stamp Unlocked: ${first.name}${suffix}`);
    }
  }

  function rotateTicker(force = false): void {
    if (!tickerEl) return;
    const stats = computeStats(run, meta);
    let pool: typeof TICKER_HEADLINES;
    if (run.horseActive) {
      const horsePool = TICKER_HEADLINES.filter((h) => h.horseOnly);
      if (horsePool.length > 0) {
        pool = horsePool;
      } else {
        const highChaos = TICKER_HEADLINES.filter((h) => (h.minChaos ?? 0) >= 2);
        pool = highChaos.length > 0 ? highChaos : TICKER_HEADLINES;
      }
    } else {
      const eligible = TICKER_HEADLINES.filter(
        (h) =>
          !h.horseOnly &&
          (!h.minShift || run.shift >= h.minShift) &&
          (!h.minVeil || run.veilSuspicion >= h.minVeil) &&
          (!h.minChaos || stats.chaosStage >= h.minChaos)
      );
      pool = eligible.length > 0 ? eligible : TICKER_HEADLINES.filter((h) => !h.horseOnly);
    }
    let nextIdx = Math.floor(Math.random() * pool.length);
    if (pool.length > 1 && nextIdx === lastTickerIndex && !force) {
      nextIdx = (nextIdx + 1) % pool.length;
    }
    lastTickerIndex = nextIdx;
    tickerEl.textContent = pool[nextIdx].text;
  }

  function getCanvasCenter(): { x: number; y: number } {
    if (!canvasEl) return { x: 240, y: 160 };
    const w = canvasEl.clientWidth || canvasEl.width || 480;
    const h = canvasEl.clientHeight || canvasEl.height || 320;
    return { x: w * 0.5, y: h * 0.55 };
  }

  function performCraft(x?: number, y?: number): void {
    if (run.status !== 'playing') return;
    audio.unlock();

    const { earned, spawnedShard, isCrit } = handleCraftClick(run, meta);
    if (isCrit) {
      audio.playCraft();
      audio.playUpgrade();
      canvas?.triggerShake(4.5);
    } else {
      audio.playCraft();
    }

    let minEvery = Infinity;
    for (const perkId of run.activePerks) {
      const every = PERK_MAP[perkId]?.effects.clickSpawnsShardEvery;
      if (every && every < minEvery) {
        minEvery = every;
      }
    }
    const perkSpawn =
      Number.isFinite(minEvery) && run.clicksRun > 0 && run.clicksRun % minEvery === 0;

    if ((perkSpawn || spawnedShard) && run.goldenEvents.length < 4) {
      const type: GoldenEventType = perkSpawn ? 'golden_croissant' : 'lucky_tip';
      run.goldenEvents.push({
        id: `golden_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
        type,
        x: 12 + Math.random() * 76,
        y: 14 + Math.random() * 70,
        ttl: 12,
        maxTtl: 12,
        label: type === 'golden_croissant' ? 'Golden Croissant!' : 'Lucky Tip!'
      });
    }

    const fallback = getCanvasCenter();
    const px = x ?? fallback.x;
    const py = y ?? fallback.y;
    const label = isCrit ? `CRIT! +${formatMoney(earned)}` : `+${formatMoney(earned)}`;
    canvas?.spawnCraftParticles(px, py);
    canvas?.spawnFloatingText(px, py - 18, label, isCrit ? '#facc15' : '#fbbf24');

    checkAchievements();
    renderAll(true);
  }

  function handleCatchTell(patronId: string, x?: number, y?: number): void {
    if (run.status !== 'playing') return;
    audio.unlock();

    const result = recordLizardTell(run, meta, patronId);
    audio.playTellCaught();

    const fallback = getCanvasCenter();
    const px = x ?? fallback.x;
    const py = y ?? fallback.y;
    const patronName = PATRONS.find((p) => p.id === patronId)?.name ?? 'Regular';
    canvas?.spawnFloatingText(px, py - 12, `Tell! +${formatMoney(result.tip)}`, '#34d399');

    if (result.firstDiscovery) {
      showToast(`Discovered secret of ${patronName}! +${formatMoney(result.tip)}`);
    } else {
      showToast(`Caught ${patronName}'s tell! +${formatMoney(result.tip)}`);
    }

    checkAchievements();
    saveGame({ meta, run });
    renderAll(true);
  }

  function handleClickGolden(eventId: string, x?: number, y?: number): void {
    if (run.status !== 'playing') return;
    audio.unlock();

    const claimed = claimGoldenEvent(run, meta, eventId);
    if (!claimed) return;
    audio.playGolden();

    const fallback = getCanvasCenter();
    const px = x ?? fallback.x;
    const py = y ?? fallback.y;
    const floatText =
      claimed.bonusCash > 0 ? `+${formatMoney(claimed.bonusCash)}` : claimed.kind.replace('_', ' ').toUpperCase();
    canvas?.spawnFloatingText(px, py - 12, floatText, '#facc15');
    showToast(claimed.message);

    checkAchievements();
    saveGame({ meta, run });
    renderAll(true);
  }

  function handleTapBasker(baskerId: string, x?: number, y?: number): void {
    if (run.status !== 'playing') return;
    audio.unlock();

    const res = tapBasker(run, meta, baskerId);
    if (!res) return;

    const fallback = getCanvasCenter();
    const px = x ?? fallback.x;
    const py = y ?? fallback.y;

    if (res.popped) {
      if (res.bonusScale > 0) {
        audio.playGolden();
      } else {
        audio.playBuy();
      }
      canvas?.triggerShake(5);
      canvas?.spawnFloatingText(px, py - 16, `+${formatMoney(res.payout)}`, '#fde047');
      const patronName = PATRONS.find((p) => p.id === res.patronId)?.name ?? 'Basker';
      const scaleNote = res.bonusScale > 0 ? ' (+1 Shed Scale!)' : '';
      showToast(`Settled ${patronName}'s tab! +${formatMoney(res.payout)}${scaleNote}`);
      checkAchievements();
      saveGame({ meta, run });
    } else {
      audio.playCraft();
      canvas?.triggerShake(2.2);
      canvas?.spawnFloatingText(px, py - 14, 'Tap!', '#fcd34d');
    }

    renderAll(true);
  }

  function handleServeOrder(orderId: string, x?: number, y?: number): void {
    if (run.status !== 'playing') return;
    audio.unlock();

    const res = servePatronOrder(run, meta, orderId);
    if (!res) return;

    const fallback = getCanvasCenter();
    const px = x ?? fallback.x;
    const py = y ?? fallback.y;
    canvas?.spawnOrderProjectile(px, py, res.item);
    audio.playBuy();
    canvas?.spawnFloatingText(px, py - 18, `Tip! +${formatMoney(res.reward)}`, '#86efac');

    checkAchievements();
    saveGame({ meta, run });
    renderAll(true);
  }

  function handleCastSpell(spellId: SpellId): void {
    if (run.status !== 'playing') return;
    audio.unlock();

    const res = castSpell(run, meta, spellId);
    if (!res.ok) {
      showToast(res.message);
      return;
    }

    if (spellId === 'force_golden') {
      audio.playGolden();
    } else {
      audio.playUpgrade();
    }

    if (spellId === 'crank_lamps') {
      canvas?.forcePatronTells(res.forcedTells || 2);
    }

    if (spellId === 'drop_checks') {
      canvas?.triggerShake(6);
      const center = getCanvasCenter();
      const text = res.bonusCash > 0 ? `CHECKS! +${formatMoney(res.bonusCash)}` : '2× CPS!';
      canvas?.spawnFloatingText(center.x, center.y - 24, text, '#fde047');
    }

    showToast(res.message);
    checkAchievements();
    saveGame({ meta, run });
    renderAll(true);
  }

  function triggerHorseArrivalEffects(): void {
    audio.playHorseNeigh();
    canvas?.triggerShake(14);
    canvas?.spawnHorseConfetti(495, 315);
    showToast('🐴 A HORSE HAS ENTERED THE CAFÉ! Everything is going crazy (5× CPS, 3× Clicks)!');
    rotateTicker(true);
  }

  function handleSummonHorse(): void {
    if (run.status !== 'playing' || run.horseActive) return;
    audio.unlock();
    if (summonHorse(run)) {
      triggerHorseArrivalEffects();
      checkAchievements();
      saveGame({ meta, run });
      renderAll(true);
    }
  }

  function handleTapHorse(x: number, y: number): void {
    if (run.status !== 'playing' || !run.horseActive) return;
    audio.unlock();
    const res = tapHorse(run, meta);
    audio.playHorseNeigh();
    canvas?.triggerShake(10);
    canvas?.spawnHorseConfetti(x, y);
    canvas?.spawnFloatingText(x, y - 30, '🐴 NEIGH-TRO! +' + formatMoney(res.earned), '#ffd766');
    if (res.spawnedGolden) {
      showToast(`🐴 Horse kicked up a ${res.spawnedGolden.label}`);
    }
    checkAchievements();
    saveGame({ meta, run });
    renderAll(true);
  }

  const canvas: CafeCanvas | null = canvasEl
    ? new CafeCanvas(canvasEl, {
        onCraftClick: (x: number, y: number) => performCraft(x, y),
        onCatchTell: (patronId: string, x: number, y: number) => handleCatchTell(patronId, x, y),
        onClickGolden: (eventId: string, x: number, y: number) => handleClickGolden(eventId, x, y),
        onTapBasker: (baskerId: string, x: number, y: number) => handleTapBasker(baskerId, x, y),
        onServeOrder: (orderId: string, x: number, y: number) => handleServeOrder(orderId, x, y),
        onTapHorse: (x: number, y: number) => handleTapHorse(x, y),
        onTellStarted: () => audio.playSubtleFlick()
      })
    : null;

  function renderHud(stats: ComputedStats): void {
    if (cashEl) cashEl.textContent = formatMoney(run.cash);
    if (cpsEl) {
      cpsEl.textContent =
        stats.baskerSiphonRate > 0
          ? `${formatRate(stats.netCps)} (-${Math.round(stats.baskerSiphonRate * 100)}%)`
          : formatRate(stats.cps);
    }
    if (clickValEl) clickValEl.textContent = formatMoney(stats.clickValue);

    if (overdriveBadgeEl) {
      overdriveBadgeEl.classList.toggle('hidden', !stats.comboOverdrive);
    }

    if (stats.chaosStage !== lastChaosStage) {
      lastChaosStage = stats.chaosStage;
      audio.setChaosLevel(stats.chaosStage);
    }

    if (chaosBadgeEl) {
      const badge = CHAOS_BADGE_CONFIG[stats.chaosStage];
      chaosBadgeEl.textContent = badge.label;
      chaosBadgeEl.className = badge.className;
    }

    if (horseBtn) {
      const showHorseBtn = !run.horseActive && (run.shift >= 2 || run.veilSuspicion >= 35);
      horseBtn.classList.toggle('hidden', !showHorseBtn);
      horseBtn.disabled = !showHorseBtn || run.status !== 'playing';
    }

    if (steamTextEl) {
      steamTextEl.textContent = `${Math.floor(run.steamMana)} / ${Math.floor(run.maxSteamMana)}`;
    }
    if (steamBarEl) {
      const steamPct = Math.max(0, Math.min(100, (run.steamMana / Math.max(1, run.maxSteamMana)) * 100));
      steamBarEl.style.width = `${steamPct.toFixed(1)}%`;
    }
    for (const btn of spellButtons) {
      const spellId = btn.dataset.cafeSpell as SpellId | undefined;
      const def = spellId ? SPELL_MAP[spellId] : undefined;
      btn.disabled = !def || run.status !== 'playing' || run.steamMana < def.cost;
    }

    const remainingShift = Math.max(0, run.shiftDuration - run.shiftElapsed);
    if (shiftEl) shiftEl.textContent = `Shift ${run.shift} · ${formatTime(remainingShift)}`;

    if (bossBadgeEl) {
      const boss = run.activeBossId ? BOSS_MAP[run.activeBossId] : undefined;
      if (boss) {
        bossBadgeEl.classList.remove('hidden');
        bossBadgeEl.textContent = `${boss.inspectorName}: ${boss.name}`;
        bossBadgeEl.title = boss.description;
      } else {
        bossBadgeEl.classList.add('hidden');
      }
    }

    if (rentTextEl) {
      rentTextEl.textContent = `${formatMoney(run.shiftEarned)} / ${formatMoney(run.shiftRent)}`;
    }
    if (rentBarEl) {
      const pct = Math.max(0, Math.min(100, (run.shiftEarned / Math.max(1, run.shiftRent)) * 100));
      rentBarEl.style.width = `${pct.toFixed(1)}%`;
    }

    if (heatTextEl) {
      heatTextEl.textContent = `${Math.round(run.comboHeat)}% (×${stats.heatMult.toFixed(2)})`;
    }
    if (heatBarEl) {
      heatBarEl.style.width = `${Math.max(0, Math.min(100, run.comboHeat)).toFixed(1)}%`;
    }

    if (veilTextEl) {
      veilTextEl.textContent = `${Math.round(run.veilSuspicion)}%`;
    }
    if (veilBarEl) {
      veilBarEl.style.width = `${Math.max(0, Math.min(100, run.veilSuspicion)).toFixed(1)}%`;
    }

    if (scalesEl) {
      scalesEl.textContent = formatInt(meta.shedScales);
    }

    if (buffsEl) {
      const html =
        run.buffs.length === 0
          ? ''
          : run.buffs
              .map(
                (b: ActiveBuff) =>
                  `<span class="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-950/70 px-2.5 py-0.5 text-xs font-medium text-amber-200">${escapeHtml(b.label)} · ${formatTime(b.remaining)}</span>`
              )
              .join('');
      if (html !== lastBuffsHtml) {
        lastBuffsHtml = html;
        buffsEl.innerHTML = html;
      }
    }

    if (lensBtn) {
      lensBtn.classList.toggle('hidden', !meta.thermalLensUnlocked);
      lensBtn.textContent = meta.thermalLensActive ? 'Thermal Lens: ON' : 'Thermal Lens: OFF';
      lensBtn.setAttribute('aria-pressed', String(meta.thermalLensActive));
      lensBtn.classList.toggle('is-active', meta.thermalLensActive);
      lensBtn.classList.toggle('bg-emerald-700', meta.thermalLensActive);
      lensBtn.classList.toggle('text-emerald-100', meta.thermalLensActive);
      lensBtn.classList.toggle('bg-stone-800', !meta.thermalLensActive);
      lensBtn.classList.toggle('text-amber-300', !meta.thermalLensActive);
    }

    if (muteBtn) {
      muteBtn.textContent = meta.muted ? 'Audio: Muted' : 'Audio: On';
      muteBtn.setAttribute('aria-pressed', String(meta.muted));
    }

    if (ascendBtn) {
      const preview = previewScales(run, meta);
      run.lastScalePreview = preview;
      ascendBtn.disabled = run.shift < 2 || run.status !== 'playing';
      ascendBtn.textContent =
        run.shift < 2
          ? 'Ascend (Shift 2+)'
          : `Ascend (+${formatInt(preview)} Scales)`;
    }
  }

  function renderModals(): void {
    if (draftModalEl) {
      const isDraft = run.status === 'draft';
      draftModalEl.classList.toggle('hidden', !isDraft);
      if (isDraft) {
        if (draftTitleEl) {
          draftTitleEl.textContent = `Shift ${run.shift} Cleared! Choose a Café Perk`;
        }
        if (rerollBtn) {
          rerollBtn.disabled = run.rerollsLeft <= 0;
          rerollBtn.textContent = `Reroll (${run.rerollsLeft} left)`;
        }
        const draftSig = JSON.stringify({
          pending: run.pendingDraft,
          rerolls: run.rerollsLeft,
          shift: run.shift
        });
        if (draftCardsEl && draftSig !== lastDraftSig) {
          lastDraftSig = draftSig;
          const choices = run.pendingDraft ?? [];
          draftCardsEl.innerHTML = choices
            .map((perkId) => {
              const perk = PERK_MAP[perkId];
              if (!perk) return '';
              const rarityColors: Record<string, string> = {
                common: 'border-stone-500/50 bg-stone-800/90 text-stone-200',
                uncommon: 'border-sky-500/50 bg-sky-950/60 text-sky-200',
                rare: 'border-amber-500/60 bg-amber-950/60 text-amber-200',
                reptilian: 'border-emerald-500/70 bg-emerald-950/70 text-emerald-200'
              };
              const cardClass = rarityColors[perk.rarity] ?? rarityColors.common;
              return `
                <article class="flex flex-col justify-between rounded-xl border p-4 shadow-lg ${cardClass}">
                  <div>
                    <div class="mb-2 flex items-center justify-between gap-2">
                      <span class="rounded-full bg-black/30 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider">${escapeHtml(perk.rarity)}</span>
                    </div>
                    <h4 class="text-base font-bold text-stone-100">${escapeHtml(perk.name)}</h4>
                    <p class="mt-2 text-sm font-medium text-emerald-300">+ ${escapeHtml(perk.upside)}</p>
                    ${perk.downside ? `<p class="mt-1 text-xs text-rose-300">- ${escapeHtml(perk.downside)}</p>` : ''}
                    <p class="mt-2 text-xs italic text-stone-400">"${escapeHtml(perk.flavor)}"</p>
                  </div>
                  <div class="mt-4 flex items-center gap-2">
                    <button type="button" data-draft-pick="${escapeHtml(perk.id)}" class="flex-1 rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-stone-950 transition hover:bg-amber-400 cursor-pointer">
                      Draft Perk
                    </button>
                    <button type="button" data-draft-banish="${escapeHtml(perk.id)}" class="rounded-lg border border-stone-600 bg-stone-900/80 px-2.5 py-2 text-xs font-medium text-stone-300 transition hover:border-rose-500 hover:text-rose-200 cursor-pointer" title="Banish from this run">
                      Banish
                    </button>
                  </div>
                </article>
              `;
            })
            .join('');
        }
      } else {
        lastDraftSig = '';
      }
    }

    if (endModalEl) {
      const isEnded = run.status === 'ended';
      endModalEl.classList.toggle('hidden', !isEnded);
      if (isEnded && endSummaryEl) {
        const endSig = `${run.runId}:${run.endReason}:${run.shift}:${Math.floor(run.totalEarnedRun)}:${lastAwardedScales}:${meta.shedScales}`;
        if (endSig !== lastEndSig) {
          lastEndSig = endSig;
          const reasonTitle =
            run.endReason === 'ascended'
              ? 'Ascended into the Warm Stone Sanctuary'
              : 'Shift Rent Quota Missed';
          endSummaryEl.innerHTML = `
            <div class="space-y-3">
              <p class="text-sm font-semibold text-amber-300">${escapeHtml(reasonTitle)}</p>
              <dl class="grid grid-cols-2 gap-2 rounded-xl border border-stone-700/70 bg-stone-900/80 p-3 text-sm">
                <div>
                  <dt class="text-xs text-stone-400">Shift Reached</dt>
                  <dd class="font-bold text-stone-100">${formatInt(run.shift)}</dd>
                </div>
                <div>
                  <dt class="text-xs text-stone-400">Earned This Run</dt>
                  <dd class="font-bold text-stone-100">${escapeHtml(formatMoney(run.totalEarnedRun))}</dd>
                </div>
                <div>
                  <dt class="text-xs text-stone-400">Manual Clicks</dt>
                  <dd class="font-bold text-stone-100">${formatInt(run.clicksRun)}</dd>
                </div>
                <div>
                  <dt class="text-xs text-stone-400">Tells Caught</dt>
                  <dd class="font-bold text-stone-100">${formatInt(run.tellsCaughtRun)}</dd>
                </div>
              </dl>
              <div class="rounded-xl border border-emerald-500/40 bg-emerald-950/50 p-3 text-center">
                <div class="text-xs uppercase tracking-wider text-emerald-300">Shed Scales Awarded</div>
                <div class="mt-0.5 text-2xl font-extrabold text-emerald-200">+${formatInt(lastAwardedScales)}</div>
                <div class="text-xs text-stone-300">Total Scales Banked: ${formatInt(meta.shedScales)}</div>
              </div>
            </div>
          `;
        }
      } else {
        lastEndSig = '';
      }
    }
  }

  function renderStationsTab(stats: ComputedStats): string {
    const bossCpsMult =
      run.activeBossId && BOSS_MAP[run.activeBossId] ? BOSS_MAP[run.activeBossId].cpsMult : 1;
    const globalMetaMult = 1 + getMetaEffect(meta, 'global_cps_mult');
    const overallMult =
      stats.cremaMult *
      stats.heatMult *
      stats.perkCpsMult *
      bossCpsMult *
      stats.buffCpsMult *
      globalMetaMult;

    const showHints = run.veilSuspicion >= 20 || run.shift >= 2;
    const unlockedStations = STATIONS.filter(
      (s) => run.totalEarnedRun >= s.unlockAtTotalEarned || (run.stations[s.id] || 0) > 0
    );
    const nextLocked = STATIONS.find(
      (s) => run.totalEarnedRun < s.unlockAtTotalEarned && (run.stations[s.id] || 0) === 0
    );

    const buyModeBar = `
      <div class="mb-3 flex items-center justify-between gap-2">
        <span class="text-xs font-semibold uppercase tracking-wider text-stone-400">Purchase Qty</span>
        <div class="inline-flex rounded-lg border border-stone-700 bg-stone-900 p-0.5">
          ${([1, 10, 'max'] as const)
            .map((mode) => {
              const active = meta.buyMode === mode;
              const label = mode === 'max' ? 'Max' : `${mode}×`;
              return `<button type="button" data-action="buy-mode" data-mode="${mode}" class="rounded-md px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                active ? 'bg-amber-500 text-stone-950' : 'text-stone-300 hover:text-stone-100'
              }">${label}</button>`;
            })
            .join('')}
        </div>
      </div>
    `;

    const stationCards = unlockedStations
      .map((s) => {
        const owned = run.stations[s.id] || 0;
        const { count, cost, canAfford } = getBuyModeCount(s.id, owned, run.cash, meta);
        const effStationCps = stats.stationCps[s.id] * overallMult;
        const unitCps = s.baseCps * overallMult;
        const cpsShare = stats.cps > 0 ? Math.round((effStationCps / stats.cps) * 100) : 0;
        const btnDisabled = !canAfford || run.status !== 'playing';
        const qtyLabel = meta.buyMode === 'max' ? `${count}×` : `${meta.buyMode}×`;

        return `
          <div class="rounded-xl border border-stone-700/80 bg-stone-900/75 p-3 transition hover:border-stone-600">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <h4 class="text-sm font-bold text-stone-100">${escapeHtml(s.name)}</h4>
                  <span class="rounded bg-stone-800 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-stone-300">${escapeHtml(s.category)}</span>
                  <span class="rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-bold text-amber-300">Owned: ${formatInt(owned)}</span>
                </div>
                <p class="mt-1 text-xs text-stone-300">${escapeHtml(s.tagline)}</p>
                ${
                  showHints
                    ? `<p class="mt-1 text-xs italic text-emerald-300/90">Note: ${escapeHtml(s.lizardHint)}</p>`
                    : ''
                }
                <p class="mt-1.5 font-mono text-xs text-amber-200">
                  ${
                    owned > 0
                      ? `${escapeHtml(formatRate(effStationCps))} total (${cpsShare}% of CPS)`
                      : `Base output: ${escapeHtml(formatRate(unitCps))} each`
                  }
                </p>
              </div>
              <button
                type="button"
                data-action="buy-station"
                data-station="${escapeHtml(s.id)}"
                ${btnDisabled ? 'disabled' : ''}
                class="shrink-0 rounded-lg px-3 py-2 text-xs font-bold transition ${
                  btnDisabled
                    ? 'cursor-not-allowed border border-stone-700 bg-stone-800/70 text-stone-500'
                    : 'cursor-pointer bg-amber-500 text-stone-950 hover:bg-amber-400'
                }"
              >
                <div>Buy ${qtyLabel}</div>
                <div class="font-mono text-[11px]">${escapeHtml(formatMoney(cost))}</div>
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    const lockedPreview = nextLocked
      ? `
        <div class="rounded-xl border border-dashed border-stone-700 bg-stone-950/60 p-3 text-stone-400">
          <div class="flex items-center justify-between gap-2">
            <span class="text-sm font-semibold text-stone-300">Locked: ${escapeHtml(nextLocked.name)}</span>
            <span class="text-xs font-mono text-amber-300/80">Unlocks at ${escapeHtml(formatMoney(nextLocked.unlockAtTotalEarned))} earned</span>
          </div>
        </div>
      `
      : '';

    return `${buyModeBar}<div class="space-y-2.5">${stationCards}${lockedPreview}</div>`;
  }

  function renderUpgradesTab(): string {
    const available = [...getAvailableUpgrades(run)].sort((a, b) => a.cost - b.cost);
    const header = `
      <div class="mb-3 flex items-center justify-between">
        <span class="text-xs font-semibold uppercase tracking-wider text-stone-400">Available Upgrades</span>
        <span class="rounded-full border border-stone-700 bg-stone-900 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
          ${formatInt(run.purchasedUpgrades.length)} / ${formatInt(UPGRADES.length)} Purchased
        </span>
      </div>
    `;

    if (available.length === 0) {
      return `
        ${header}
        <div class="rounded-xl border border-stone-700/80 bg-stone-900/60 p-4 text-center text-sm text-stone-400">
          No upgrades currently available. Earn more cash, reach station milestones (10 &amp; 25 owned), or raise Veil Suspicion to uncover Secret Menu items.
        </div>
      `;
    }

    const cards = available
      .map((u) => {
        const canAfford = run.cash >= u.cost && run.status === 'playing';
        const isSecret = Boolean(u.secret);
        const cardStyle = isSecret
          ? 'border-emerald-500/60 bg-emerald-950/40'
          : 'border-stone-700/80 bg-stone-900/75';
        const btnStyle = !canAfford
          ? 'cursor-not-allowed border border-stone-700 bg-stone-800/70 text-stone-500'
          : isSecret
            ? 'cursor-pointer bg-emerald-500 text-stone-950 hover:bg-emerald-400'
            : 'cursor-pointer bg-amber-500 text-stone-950 hover:bg-amber-400';

        return `
          <div class="rounded-xl border p-3 ${cardStyle}">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <h4 class="text-sm font-bold ${isSecret ? 'text-emerald-200' : 'text-stone-100'}">${escapeHtml(u.name)}</h4>
                  ${
                    isSecret
                      ? '<span class="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">Secret Menu</span>'
                      : `<span class="rounded bg-stone-800 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-stone-300">${escapeHtml(u.kind)}</span>`
                  }
                </div>
                <p class="mt-1 text-xs text-stone-200">${escapeHtml(u.description)}</p>
                <p class="mt-1 text-xs italic text-stone-400">"${escapeHtml(u.flavor)}"</p>
              </div>
              <button
                type="button"
                data-action="buy-upgrade"
                data-upgrade="${escapeHtml(u.id)}"
                ${canAfford ? '' : 'disabled'}
                class="shrink-0 rounded-lg px-3 py-2 text-xs font-bold transition ${btnStyle}"
              >
                <div>Buy</div>
                <div class="font-mono text-[11px]">${escapeHtml(formatMoney(u.cost))}</div>
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    return `${header}<div class="space-y-2.5">${cards}</div>`;
  }

  function renderRunTab(stats: ComputedStats): string {
    const boss = run.activeBossId ? BOSS_MAP[run.activeBossId] : null;
    const bossSection = boss
      ? `
        <section class="rounded-xl border border-rose-500/50 bg-rose-950/40 p-3">
          <div class="text-[11px] font-bold uppercase tracking-wider text-rose-300">Active Inspector Modifier</div>
          <h4 class="mt-0.5 text-sm font-bold text-stone-100">${escapeHtml(boss.inspectorName)} — ${escapeHtml(boss.name)}</h4>
          <p class="mt-1 text-xs text-stone-300">${escapeHtml(boss.description)}</p>
          <div class="mt-2 flex flex-wrap gap-2 text-[11px] font-mono text-rose-200">
            <span>Rent ×${boss.quotaMult.toFixed(2)}</span>
            <span>CPS ×${boss.cpsMult.toFixed(2)}</span>
            <span>Click ×${boss.clickMult.toFixed(2)}</span>
            <span>Bonus +${boss.scaleReward} Scales</span>
          </div>
        </section>
      `
      : '';

    const perksSection = `
      <section class="rounded-xl border border-stone-700/80 bg-stone-900/75 p-3">
        <h4 class="text-xs font-bold uppercase tracking-wider text-stone-400">Active Perks (${formatInt(run.activePerks.length)})</h4>
        ${
          run.activePerks.length === 0
            ? '<p class="mt-2 text-xs text-stone-400">Clear Shift 1 rent to draft your first Café Perk.</p>'
            : `<div class="mt-2 space-y-2">
                ${run.activePerks
                  .map((id) => {
                    const p = PERK_MAP[id];
                    if (!p) return '';
                    return `
                      <div class="rounded-lg border border-stone-700/70 bg-stone-950/60 p-2">
                        <div class="flex items-center justify-between gap-2">
                          <span class="text-xs font-bold text-stone-100">${escapeHtml(p.name)}</span>
                          <span class="rounded bg-stone-800 px-1.5 py-0.5 text-[10px] uppercase text-amber-300">${escapeHtml(p.rarity)}</span>
                        </div>
                        <div class="mt-1 text-xs text-emerald-300">+ ${escapeHtml(p.upside)}</div>
                        ${p.downside ? `<div class="text-xs text-rose-300">- ${escapeHtml(p.downside)}</div>` : ''}
                      </div>
                    `;
                  })
                  .join('')}
              </div>`
        }
      </section>
    `;

    const buffsSection = `
      <section class="rounded-xl border border-stone-700/80 bg-stone-900/75 p-3">
        <h4 class="text-xs font-bold uppercase tracking-wider text-stone-400">Active Buffs</h4>
        ${
          run.buffs.length === 0
            ? '<p class="mt-1.5 text-xs text-stone-400">No active temporary buffs.</p>'
            : `<div class="mt-2 space-y-1.5">
                ${run.buffs
                  .map(
                    (b) => `
                      <div class="flex items-center justify-between text-xs">
                        <span class="font-medium text-amber-200">${escapeHtml(b.label)}</span>
                        <span class="font-mono text-stone-300">${formatTime(b.remaining)}</span>
                      </div>
                    `
                  )
                  .join('')}
              </div>`
        }
      </section>
    `;

    const totalHoarded = (run.baskers ?? []).reduce((sum, b) => sum + b.hoarded, 0);
    const siphonPct = (stats.baskerSiphonRate * 100).toFixed(0);
    const baskersSection = `
      <section class="rounded-xl border border-stone-700/80 bg-stone-900/75 p-3">
        <div class="flex items-center justify-between">
          <h4 class="text-xs font-bold uppercase tracking-wider text-stone-400">Baskers &amp; Floor Service</h4>
          <span class="rounded-full px-2 py-0.5 text-[10px] font-bold ${
            run.baskers.length > 0
              ? 'bg-amber-500/20 text-amber-300'
              : 'bg-stone-800 text-stone-400'
          }">${formatInt(run.baskers.length)} Seated</span>
        </div>
        <dl class="mt-2 grid grid-cols-2 gap-2 text-xs">
          <div><dt class="text-stone-400">Siphon Rate</dt><dd class="font-mono font-bold ${
            stats.baskerSiphonRate > 0 ? 'text-rose-300' : 'text-stone-200'
          }">-${siphonPct}% CPS</dd></div>
          <div><dt class="text-stone-400">Net / Gross CPS</dt><dd class="font-mono font-bold text-amber-200">${escapeHtml(formatRate(stats.netCps))} / ${escapeHtml(formatRate(stats.cps))}</dd></div>
          <div><dt class="text-stone-400">Hoarded on Floor</dt><dd class="font-mono font-bold text-amber-300">${escapeHtml(formatMoney(totalHoarded))}</dd></div>
          <div><dt class="text-stone-400">Orders / Baskers</dt><dd class="font-mono font-bold text-emerald-300">${formatInt(run.ordersServedRun)} / ${formatInt(run.baskersPoppedRun)}</dd></div>
        </dl>
        <p class="mt-1.5 text-[11px] text-stone-400">Tap seated Baskers 3× on the floor to settle their tab at 120% payout (25% chance for +1 Shed Scale).</p>
      </section>
    `;

    const statsSection = `
      <section class="rounded-xl border border-stone-700/80 bg-stone-900/75 p-3">
        <h4 class="text-xs font-bold uppercase tracking-wider text-stone-400">Run &amp; Lifetime Stats</h4>
        <dl class="mt-2 grid grid-cols-2 gap-2 text-xs">
          <div><dt class="text-stone-400">Run Earned</dt><dd class="font-mono font-bold text-stone-100">${escapeHtml(formatMoney(run.totalEarnedRun))}</dd></div>
          <div><dt class="text-stone-400">Lifetime Earned</dt><dd class="font-mono font-bold text-stone-100">${escapeHtml(formatMoney(meta.lifetimeEarned))}</dd></div>
          <div><dt class="text-stone-400">Clicks (Run / Total)</dt><dd class="font-mono font-bold text-stone-100">${formatInt(run.clicksRun)} / ${formatInt(meta.totalClicks)}</dd></div>
          <div><dt class="text-stone-400">Tells Caught (Run / Total)</dt><dd class="font-mono font-bold text-stone-100">${formatInt(run.tellsCaughtRun)} / ${formatInt(meta.totalTellsCaught)}</dd></div>
          <div><dt class="text-stone-400">Crema Multiplier</dt><dd class="font-mono font-bold text-amber-300">×${stats.cremaMult.toFixed(2)}</dd></div>
          <div><dt class="text-stone-400">Ascend Preview</dt><dd class="font-mono font-bold text-emerald-300">+${formatInt(previewScales(run, meta))} Scales</dd></div>
        </dl>
      </section>
    `;

    const saveSection = `
      <section class="rounded-xl border border-stone-700/80 bg-stone-900/75 p-3">
        <h4 class="text-xs font-bold uppercase tracking-wider text-stone-400">Save Tools</h4>
        <textarea
          data-save-io
          rows="3"
          placeholder="Click Export to generate save code, or paste a save code here to Import..."
          class="mt-2 w-full rounded-lg border border-stone-700 bg-stone-950 p-2 font-mono text-[11px] text-stone-200 focus:border-amber-500 focus:outline-none"
        >${escapeHtml(saveIoDraft)}</textarea>
        <div class="mt-2 flex flex-wrap gap-2">
          <button type="button" data-action="export-save" class="rounded-lg border border-stone-600 bg-stone-800 px-3 py-1.5 text-xs font-semibold text-stone-100 hover:bg-stone-700 cursor-pointer">Export Save</button>
          <button type="button" data-action="import-save" class="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-stone-950 hover:bg-amber-400 cursor-pointer">Import Save</button>
          <button type="button" data-action="reset-save" class="ml-auto rounded-lg border border-rose-500/50 bg-rose-950/60 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-900/70 cursor-pointer">Reset Save</button>
        </div>
      </section>
    `;

    const horseSection = !run.horseActive
      ? `
        <section class="rounded-xl border border-fuchsia-500/50 bg-fuchsia-950/30 p-3">
          <div class="flex items-center justify-between gap-3">
            <div>
              <h4 class="text-xs font-bold uppercase tracking-wider text-fuchsia-300">Back Door Protocol</h4>
              <p class="mt-1 text-xs text-stone-300">Unleash Horse Chaos anytime (5× CPS, 3× Clicks, double-time groove).</p>
            </div>
            <button
              type="button"
              data-action="summon-horse"
              ${run.status !== 'playing' ? 'disabled' : ''}
              class="shrink-0 rounded-lg bg-fuchsia-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-fuchsia-500 disabled:opacity-50 cursor-pointer"
            >
              🐴 Let the Horse In
            </button>
          </div>
        </section>
      `
      : `
        <section class="rounded-xl border border-fuchsia-500/60 bg-fuchsia-950/40 p-3">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-bold uppercase tracking-wider text-fuchsia-300">🐴 Horse Chaos Active</span>
            <span class="font-mono text-xs text-amber-300">Horse Taps: ${formatInt(run.horseTapsRun || 0)}</span>
          </div>
          <p class="mt-1 text-xs text-stone-300">5× CPS &amp; 3× Clicks active! Tap the horse behind the counter for 10× click payouts.</p>
        </section>
      `;

    return `<div class="space-y-3">${horseSection}${bossSection}${baskersSection}${perksSection}${buffsSection}${statsSection}${saveSection}</div>`;
  }

  function renderSparklineSvg(history: number[], basePrice: number, currentPrice: number): string {
    const pts = history.length >= 2 ? history : [basePrice, currentPrice];
    const minVal = Math.min(...pts, basePrice * 0.9);
    const maxVal = Math.max(...pts, basePrice * 1.1);
    const span = Math.max(1, maxVal - minVal);
    const w = 120;
    const h = 36;
    const padY = 3;
    const usableH = h - padY * 2;

    const coords = pts.map((val, idx) => {
      const x = pts.length > 1 ? (idx / (pts.length - 1)) * w : w;
      const y = padY + ((maxVal - val) / span) * usableH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });

    const baseY = (padY + ((maxVal - basePrice) / span) * usableH).toFixed(1);
    const isUp = currentPrice >= basePrice;
    const stroke = isUp ? '#34d399' : '#fb7185';
    const fill = isUp ? 'rgba(52, 211, 153, 0.14)' : 'rgba(251, 113, 133, 0.14)';
    const areaPoints = `0,${h} ${coords.join(' ')} ${w},${h}`;

    return `
      <svg viewBox="0 0 ${w} ${h}" class="h-9 w-28 shrink-0 overflow-visible" aria-hidden="true">
        <line x1="0" y1="${baseY}" x2="${w}" y2="${baseY}" stroke="rgba(168, 162, 158, 0.35)" stroke-width="1" stroke-dasharray="2 2" />
        <polygon points="${areaPoints}" fill="${fill}" />
        <polyline fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" points="${coords.join(' ')}" />
      </svg>
    `;
  }

  function renderExchangeTab(): string {
    const market = run.market ?? [];
    const portfolioValue = market.reduce((sum, s) => sum + s.shares * s.price, 0);
    const header = `
      <div class="mb-3 flex items-center justify-between rounded-xl border border-amber-500/35 bg-stone-900/90 px-3 py-2">
        <div>
          <div class="text-xs font-bold uppercase tracking-wider text-amber-300">Bean &amp; Crumb Exchange</div>
          <div class="text-[11px] text-stone-400">Live commodity ticker updates every 3s</div>
        </div>
        <div class="text-right">
          <div class="text-[10px] uppercase tracking-wider text-stone-400">Holdings Value</div>
          <div class="font-mono text-sm font-extrabold text-amber-200">${escapeHtml(formatMoney(portfolioValue))}</div>
        </div>
      </div>
    `;

    const cards = market
      .map((s) => {
        const deltaPct = s.basePrice > 0 ? ((s.price - s.basePrice) / s.basePrice) * 100 : 0;
        const deltaSign = deltaPct >= 0 ? '+' : '';
        const deltaColor = deltaPct >= 0 ? 'text-emerald-300' : 'text-rose-300';
        const canBuy1 = run.cash >= s.price && run.status === 'playing';
        const canBuy10 = run.cash >= s.price * 10 && run.status === 'playing';
        const canSell = s.shares > 0 && run.status === 'playing';
        const pnl = s.shares > 0 ? (s.price - s.avgCost) * s.shares : 0;
        const pnlColor = pnl >= 0 ? 'text-emerald-300' : 'text-rose-300';

        return `
          <article class="rounded-xl border border-stone-700/80 bg-stone-900/75 p-3 space-y-2.5">
            <div class="flex items-center justify-between gap-3">
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <span class="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[11px] font-bold text-amber-300">${escapeHtml(s.symbol)}</span>
                  <h4 class="text-sm font-bold text-stone-100 truncate">${escapeHtml(s.name)}</h4>
                </div>
                <div class="mt-1 flex items-baseline gap-2 font-mono text-xs">
                  <span class="text-sm font-extrabold text-stone-100">${escapeHtml(formatMoney(s.price))}</span>
                  <span class="font-semibold ${deltaColor}">${deltaSign}${deltaPct.toFixed(1)}%</span>
                  <span class="text-[11px] text-stone-400">base ${escapeHtml(formatMoney(s.basePrice))}</span>
                </div>
              </div>
              ${renderSparklineSvg(s.history ?? [], s.basePrice, s.price)}
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 border-t border-stone-800 pt-2 text-xs">
              <div class="font-mono text-[11px] text-stone-300">
                Owned: <strong class="text-stone-100">${formatInt(s.shares)}</strong>
                ${
                  s.shares > 0
                    ? `· Avg ${escapeHtml(formatMoney(s.avgCost))} <span class="${pnlColor}">(${pnl >= 0 ? '+' : ''}${escapeHtml(formatMoney(pnl))})</span>`
                    : ''
                }
              </div>
              <div class="flex items-center gap-1.5">
                <button type="button" data-action="buy-stock" data-stock="${escapeHtml(s.id)}" data-qty="1" ${canBuy1 ? '' : 'disabled'} class="rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                  canBuy1
                    ? 'bg-amber-500 text-stone-950 hover:bg-amber-400 cursor-pointer'
                    : 'border border-stone-700 bg-stone-800/70 text-stone-500 cursor-not-allowed'
                }">Buy 1</button>
                <button type="button" data-action="buy-stock" data-stock="${escapeHtml(s.id)}" data-qty="10" ${canBuy10 ? '' : 'disabled'} class="rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                  canBuy10
                    ? 'bg-amber-500 text-stone-950 hover:bg-amber-400 cursor-pointer'
                    : 'border border-stone-700 bg-stone-800/70 text-stone-500 cursor-not-allowed'
                }">Buy 10</button>
                <button type="button" data-action="sell-stock" data-stock="${escapeHtml(s.id)}" ${canSell ? '' : 'disabled'} class="rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                  canSell
                    ? 'bg-emerald-500 text-stone-950 hover:bg-emerald-400 cursor-pointer'
                    : 'border border-stone-700 bg-stone-800/70 text-stone-500 cursor-not-allowed'
                }">Sell All</button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    return `${header}<div class="space-y-2.5">${cards}</div>`;
  }

  function renderTerrariumTab(): string {
    const header = `
      <div class="mb-3 flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-3 py-2">
        <div>
          <div class="text-xs font-bold uppercase tracking-wider text-emerald-300">Terrarium Meta-Tree</div>
          <div class="text-[11px] text-stone-300">Permanent upgrades that persist across every run</div>
        </div>
        <div class="text-right">
          <div class="font-mono text-sm font-extrabold text-emerald-200">${formatInt(meta.shedScales)} Scales</div>
          <div class="text-[11px] text-stone-400">Lifetime: ${formatInt(meta.lifetimeScales)}</div>
        </div>
      </div>
    `;

    const branchesHtml = BRANCH_META.map((branch) => {
      const nodes = META_NODES.filter((n) => n.branch === branch.id).sort((a, b) => a.tier - b.tier);
      const nodesHtml = nodes
        .map((node) => {
          const rank = getMetaRank(meta, node.id);
          const maxed = rank >= node.maxRank;
          const canBuy = canBuyMetaNode(meta, node.id);
          const unmetReqs = (node.requires ?? []).filter((reqId) => getMetaRank(meta, reqId) <= 0);
          const reqLabel =
            unmetReqs.length > 0
              ? `Requires: ${unmetReqs.map((id) => META_NODE_MAP[id]?.name ?? id).join(', ')}`
              : '';

          const pips = Array.from({ length: node.maxRank }, (_, i) =>
            i < rank
              ? '<span class="inline-block h-2 w-2 rounded-full bg-emerald-400"></span>'
              : '<span class="inline-block h-2 w-2 rounded-full bg-stone-700"></span>'
          ).join('');

          return `
            <div class="rounded-lg border ${
              maxed
                ? 'border-emerald-500/50 bg-emerald-950/30'
                : 'border-stone-700/80 bg-stone-900/75'
            } p-2.5">
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="text-xs font-bold text-stone-100">T${node.tier} · ${escapeHtml(node.name)}</span>
                    <span class="inline-flex items-center gap-1">${pips}</span>
                    <span class="font-mono text-[11px] text-stone-400">${rank}/${node.maxRank}</span>
                  </div>
                  <p class="mt-1 text-xs text-stone-300">${escapeHtml(node.description)}</p>
                  ${reqLabel ? `<p class="mt-1 text-[11px] text-amber-300">${escapeHtml(reqLabel)}</p>` : ''}
                </div>
                <button
                  type="button"
                  data-action="buy-meta"
                  data-meta="${escapeHtml(node.id)}"
                  ${canBuy ? '' : 'disabled'}
                  class="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                    maxed
                      ? 'cursor-default border border-emerald-500/40 bg-emerald-950/50 text-emerald-300'
                      : canBuy
                        ? 'cursor-pointer bg-emerald-500 text-stone-950 hover:bg-emerald-400'
                        : 'cursor-not-allowed border border-stone-700 bg-stone-800/70 text-stone-500'
                  }"
                >
                  ${maxed ? 'MAX' : `${formatInt(node.cost)} Scales`}
                </button>
              </div>
            </div>
          `;
        })
        .join('');

      return `
        <section class="space-y-2">
          <div class="flex items-baseline justify-between">
            <h4 class="text-xs font-bold uppercase tracking-wider text-amber-300">${escapeHtml(branch.title)}</h4>
            <span class="text-[11px] text-stone-400">${escapeHtml(branch.subtitle)}</span>
          </div>
          <div class="space-y-2">${nodesHtml}</div>
        </section>
      `;
    }).join('');

    return `${header}<div class="space-y-4">${branchesHtml}</div>`;
  }

  function renderJournalTab(stats: ComputedStats): string {
    const cremaPct = ((stats.cremaMult - 1) * 100).toFixed(1);
    const stampsHeader = `
      <div class="flex items-center justify-between">
        <h4 class="text-xs font-bold uppercase tracking-wider text-amber-300">Loyalty Stamps (${formatInt(meta.achievements.length)} / ${formatInt(ACHIEVEMENTS.length)})</h4>
        <span class="font-mono text-xs font-semibold text-emerald-300">Crema Bonus: +${cremaPct}% CPS</span>
      </div>
    `;

    const stampsGrid = ACHIEVEMENTS.map((ach) => {
      const unlocked = meta.achievements.includes(ach.id);
      const title = ach.hidden && !unlocked ? 'Hidden Stamp' : ach.name;
      const desc =
        ach.hidden && !unlocked ? 'Keep serving regulars to uncover this mystery.' : ach.description;
      return `
        <div class="flex items-start gap-2.5 rounded-lg border p-2.5 ${
          unlocked
            ? 'border-amber-500/50 bg-amber-950/30'
            : 'border-stone-800 bg-stone-950/60 opacity-70'
        }">
          <span class="text-lg leading-none">${unlocked ? escapeHtml(ach.icon) : '🔒'}</span>
          <div class="min-w-0 flex-1">
            <div class="text-xs font-bold ${unlocked ? 'text-amber-200' : 'text-stone-400'}">${escapeHtml(title)}</div>
            <div class="mt-0.5 text-[11px] text-stone-300">${escapeHtml(desc)}</div>
          </div>
        </div>
      `;
    }).join('');

    const discoveredCount = Object.values(meta.discoveredPatrons).filter((p) => p.tellsCaught > 0).length;
    const patronsHtml = PATRONS.map((p) => {
      const rec = meta.discoveredPatrons[p.id];
      const tellsCaught = rec?.tellsCaught || 0;
      const revealed = tellsCaught > 0;
      return `
        <div class="rounded-xl border ${
          revealed ? 'border-emerald-500/50 bg-stone-900/85' : 'border-stone-800 bg-stone-900/55'
        } p-3">
          <div class="flex items-start justify-between gap-2">
            <div class="flex items-center gap-2.5">
              <span class="inline-block h-4 w-4 rounded-full border border-white/20" style="background:${escapeHtml(revealed ? p.scaleColor : p.coatColor)}"></span>
              <div>
                <h5 class="text-xs font-bold text-stone-100">${escapeHtml(p.name)}</h5>
                <div class="text-[11px] text-stone-400">${escapeHtml(p.coverJob)}</div>
              </div>
            </div>
            <span class="rounded-full bg-stone-800 px-2 py-0.5 font-mono text-[10px] ${
              revealed ? 'text-emerald-300' : 'text-stone-400'
            }">
              Tells: ${formatInt(tellsCaught)}
            </span>
          </div>
          <p class="mt-1.5 text-[11px] text-amber-200/90">Order: ${escapeHtml(p.favoriteOrder)}</p>
          <p class="mt-1 text-xs text-stone-300">${escapeHtml(p.bio)}</p>
          ${
            revealed
              ? `<p class="mt-1.5 rounded bg-emerald-950/60 px-2 py-1 text-xs italic text-emerald-200">Field Note: ${escapeHtml(p.secretNote)}</p>`
              : '<p class="mt-1.5 text-[11px] italic text-stone-500">Catch a subtle tell from this patron to reveal their secret note.</p>'
          }
        </div>
      `;
    }).join('');

    return `
      <div class="space-y-4">
        <section class="space-y-2">
          ${stampsHeader}
          <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">${stampsGrid}</div>
        </section>
        <section class="space-y-2">
          <div class="flex items-center justify-between">
            <h4 class="text-xs font-bold uppercase tracking-wider text-amber-300">Patron Compendium (${formatInt(discoveredCount)} / ${formatInt(PATRONS.length)} Uncovered)</h4>
          </div>
          <div class="space-y-2">${patronsHtml}</div>
        </section>
      </div>
    `;
  }

  function computePanelSignature(stats: ComputedStats): string {
    if (activeTab === 'stations') {
      const counts = STATIONS.map((s) => `${s.id}:${run.stations[s.id] || 0}:${getBuyModeCount(s.id, run.stations[s.id] || 0, run.cash, meta).canAfford ? 1 : 0}`).join('|');
      const unlockedMask = STATIONS.map((s) => (run.totalEarnedRun >= s.unlockAtTotalEarned ? 1 : 0)).join('');
      const hints = run.veilSuspicion >= 20 || run.shift >= 2 ? 1 : 0;
      return `stations:${meta.buyMode}:${run.status}:${hints}:${unlockedMask}:${counts}:${stats.cps.toFixed(1)}`;
    }
    if (activeTab === 'upgrades') {
      const avail = getAvailableUpgrades(run)
        .map((u) => `${u.id}:${run.cash >= u.cost ? 1 : 0}`)
        .join('|');
      return `upgrades:${run.status}:${run.purchasedUpgrades.length}:${avail}`;
    }
    if (activeTab === 'exchange') {
      const mSig = (run.market ?? [])
        .map((s) => `${s.id}:${s.price}:${s.shares}:${s.history?.length ?? 0}`)
        .join('|');
      return `exchange:${run.status}:${Math.floor(run.cash)}:${mSig}`;
    }
    if (activeTab === 'run') {
      return `run:${run.status}:${run.horseActive ? 1 : 0}:${run.horseTapsRun}:${run.activeBossId ?? 'none'}:${run.activePerks.join(',')}:${run.buffs.map((b) => `${b.id}:${Math.ceil(b.remaining)}`).join(',')}:${run.baskers.length}:${run.ordersServedRun}:${run.baskersPoppedRun}:${Math.floor(run.totalEarnedRun)}:${run.clicksRun}:${run.tellsCaughtRun}:${previewScales(run, meta)}`;
    }
    if (activeTab === 'terrarium') {
      return `terrarium:${meta.shedScales}:${Object.entries(meta.metaRanks).map(([k, v]) => `${k}:${v}`).join(',')}`;
    }
    return `journal:${meta.achievements.length}:${Object.entries(meta.discoveredPatrons).map(([k, v]) => `${k}:${v.tellsCaught}`).join(',')}`;
  }

  function renderPanel(stats: ComputedStats, force = false): void {
    if (!panelEl) return;

    // Never replace panel DOM while pointer is held down inside panel or user is editing Save textarea
    const activeEl = document.activeElement;
    const isEditingInput =
      activeEl instanceof HTMLElement &&
      panelEl.contains(activeEl) &&
      (activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'INPUT');

    if (!force && (isPointerDownInPanel || isEditingInput)) {
      return;
    }

    const nowMs = performance.now();
    const sig = computePanelSignature(stats);
    const sigChanged = sig !== lastPanelSig;

    if (!force && !sigChanged && nowMs - lastPanelRenderMs < 250) {
      return;
    }
    if (!force && !sigChanged) {
      return;
    }
    if (!force && nowMs - lastPanelRenderMs < 250 && activeTab === 'stations') {
      // Throttle rapid CPS ticks on stations tab unless counts/affords/tab changed
      const structuralSig = sig.slice(0, sig.lastIndexOf(':'));
      const prevStructuralSig = lastPanelSig.slice(0, lastPanelSig.lastIndexOf(':'));
      if (structuralSig === prevStructuralSig) {
        return;
      }
    }

    let html = '';
    if (activeTab === 'stations') html = renderStationsTab(stats);
    else if (activeTab === 'upgrades') html = renderUpgradesTab();
    else if (activeTab === 'exchange') html = renderExchangeTab();
    else if (activeTab === 'run') html = renderRunTab(stats);
    else if (activeTab === 'terrarium') html = renderTerrariumTab();
    else html = renderJournalTab(stats);

    lastPanelSig = sig;
    lastPanelRenderMs = nowMs;
    if (html !== lastPanelHtml) {
      lastPanelHtml = html;
      panelEl.innerHTML = html;
    }
  }

  function updateTabButtons(): void {
    for (const btn of tabButtons) {
      const tab = btn.dataset.cafeTab as CafeTab | undefined;
      const isActive = tab === activeTab;
      btn.setAttribute('aria-selected', String(isActive));
      btn.classList.toggle('is-active', isActive);
      btn.classList.toggle('bg-amber-600', isActive);
      btn.classList.toggle('text-white', isActive);
      btn.classList.toggle('bg-stone-800', !isActive);
      btn.classList.toggle('text-stone-300', !isActive);
      btn.classList.toggle('hover:bg-stone-700', !isActive);
    }
  }

  function renderAll(forcePanel = false): void {
    const stats = computeStats(run, meta);
    renderHud(stats);
    renderModals();
    renderPanel(stats, forcePanel);
  }

  // --- Event Listeners (using AbortController for clean teardown) ---

  for (const btn of tabButtons) {
    btn.addEventListener(
      'click',
      () => {
        audio.unlock();
        const tab = btn.dataset.cafeTab as CafeTab | undefined;
        if (!tab || tab === activeTab) return;
        activeTab = tab;
        updateTabButtons();
        renderAll(true);
      },
      { signal }
    );
  }

  if (panelEl) {
    panelEl.addEventListener(
      'pointerdown',
      () => {
        isPointerDownInPanel = true;
      },
      { signal }
    );

    panelEl.addEventListener(
      'input',
      (e: Event) => {
        const target = e.target;
        if (target instanceof HTMLTextAreaElement && target.hasAttribute('data-save-io')) {
          saveIoDraft = target.value;
        }
      },
      { signal }
    );

    panelEl.addEventListener(
      'click',
      (e: MouseEvent) => {
        audio.unlock();
        const target = e.target;
        if (!(target instanceof Element)) return;
        const btn = target.closest<HTMLElement>('[data-action]');
        if (!btn) return;

        const action = btn.dataset.action;
        if (action === 'summon-horse') {
          handleSummonHorse();
          return;
        }

        if (action === 'buy-mode') {
          const modeRaw = btn.dataset.mode;
          if (modeRaw === '1') meta.buyMode = 1;
          else if (modeRaw === '10') meta.buyMode = 10;
          else if (modeRaw === 'max') meta.buyMode = 'max';
          saveGame({ meta, run });
          renderAll(true);
          return;
        }

        if (action === 'buy-station') {
          if (run.status !== 'playing') return;
          const stationId = btn.dataset.station as StationId | undefined;
          if (!stationId) return;
          const bought = buyStation(run, meta, stationId, meta.buyMode);
          if (bought > 0) {
            audio.playBuy();
            checkAchievements();
            saveGame({ meta, run });
            renderAll(true);
          }
          return;
        }

        if (action === 'buy-upgrade') {
          if (run.status !== 'playing') return;
          const upgradeId = btn.dataset.upgrade;
          if (!upgradeId) return;
          if (buyUpgrade(run, upgradeId)) {
            audio.playUpgrade();
            checkAchievements();
            saveGame({ meta, run });
            renderAll(true);
          }
          return;
        }

        if (action === 'buy-stock') {
          if (run.status !== 'playing') return;
          const stockId = btn.dataset.stock;
          const qty = Number(btn.dataset.qty || '1');
          if (!stockId || !Number.isFinite(qty) || qty <= 0) return;
          if (buyMarketShares(run, stockId, qty)) {
            audio.playBuy();
            checkAchievements();
            saveGame({ meta, run });
            renderAll(true);
          }
          return;
        }

        if (action === 'sell-stock') {
          if (run.status !== 'playing') return;
          const stockId = btn.dataset.stock;
          if (!stockId) return;
          const gain = sellMarketShares(run, stockId, Infinity);
          if (gain > 0) {
            audio.playBuy();
            showToast(`Sold ${stockId.toUpperCase()} shares for +${formatMoney(gain)}`);
            checkAchievements();
            saveGame({ meta, run });
            renderAll(true);
          }
          return;
        }

        if (action === 'buy-meta') {
          const nodeId = btn.dataset.meta;
          if (!nodeId) return;
          if (buyMetaNode(meta, nodeId)) {
            audio.playUpgrade();
            // Apply start-of-run bonuses right away if still idle on Shift 1
            if (
              run.status === 'playing' &&
              run.shift === 1 &&
              run.clicksRun === 0 &&
              run.purchasedUpgrades.length === 0 &&
              run.totalEarnedRun === 0 &&
              run.shiftElapsed < 30
            ) {
              run = createNewRun(meta);
            }
            checkAchievements();
            saveGame({ meta, run });
            renderAll(true);
          }
          return;
        }

        if (action === 'export-save') {
          const encoded = exportSave({ meta, run });
          saveIoDraft = encoded;
          const ioEl = panelEl.querySelector<HTMLTextAreaElement>('[data-save-io]');
          if (ioEl) {
            ioEl.value = encoded;
            ioEl.select();
          }
          if (navigator.clipboard?.writeText) {
            void navigator.clipboard.writeText(encoded).catch(() => {});
          }
          showToast('Save exported to text box (and clipboard if permitted).');
          return;
        }

        if (action === 'import-save') {
          const ioEl = panelEl.querySelector<HTMLTextAreaElement>('[data-save-io]');
          const raw = (ioEl ? ioEl.value : saveIoDraft).trim();
          if (!raw) {
            showToast('Paste a save code first.');
            return;
          }
          const imported = importSave(raw);
          if (!imported) {
            showToast('Invalid save code.');
            return;
          }
          const hydrated = hydrateSave(imported.meta, imported.run);
          meta = hydrated.meta;
          run = hydrated.run;
          lastAwardedScales =
            run.status === 'ended' ? run.lastScalePreview || previewScales(run, meta) : 0;
          audio.setMuted(meta.muted);
          saveIoDraft = '';
          saveGame({ meta, run });
          rotateTicker(true);
          showToast('Save imported successfully!');
          renderAll(true);
          return;
        }

        if (action === 'reset-save') {
          const confirmed = window.confirm(
            'Reset all Warm Stone Café progress, Shed Scales, and Loyalty Stamps?'
          );
          if (!confirmed) return;
          clearSave();
          meta = createInitialMeta();
          run = createNewRun(meta);
          lastAwardedScales = 0;
          saveIoDraft = '';
          audio.setMuted(meta.muted);
          rotateTicker(true);
          showToast('Fresh shift started. Save cleared.');
          renderAll(true);
        }
      },
      { signal }
    );
  }

  window.addEventListener(
    'pointerup',
    () => {
      isPointerDownInPanel = false;
    },
    { signal }
  );
  window.addEventListener(
    'pointercancel',
    () => {
      isPointerDownInPanel = false;
    },
    { signal }
  );

  if (draftCardsEl) {
    draftCardsEl.addEventListener(
      'click',
      (e: MouseEvent) => {
        if (run.status !== 'draft') return;
        audio.unlock();
        const target = e.target;
        if (!(target instanceof Element)) return;

        const pickBtn = target.closest<HTMLElement>('[data-draft-pick]');
        if (pickBtn) {
          const perkId = pickBtn.dataset.draftPick;
          if (!perkId) return;
          draftPerk(run, meta, perkId);
          audio.playDraftPick();
          checkAchievements();
          saveGame({ meta, run });
          rotateTicker(true);
          renderAll(true);
          return;
        }

        const banishBtn = target.closest<HTMLElement>('[data-draft-banish]');
        if (banishBtn) {
          const perkId = banishBtn.dataset.draftBanish;
          if (!perkId) return;
          if (banishPerk(run, meta, perkId)) {
            audio.playDraftPick();
            saveGame({ meta, run });
            renderAll(true);
          }
        }
      },
      { signal }
    );
  }

  if (rerollBtn) {
    rerollBtn.addEventListener(
      'click',
      () => {
        if (run.status !== 'draft') return;
        audio.unlock();
        if (rerollDraft(run, meta)) {
          audio.playDraftPick();
          saveGame({ meta, run });
          renderAll(true);
        }
      },
      { signal }
    );
  }

  if (lensBtn) {
    lensBtn.addEventListener(
      'click',
      () => {
        if (!meta.thermalLensUnlocked) return;
        audio.unlock();
        meta.thermalLensActive = !meta.thermalLensActive;
        saveGame({ meta, run });
        renderAll(false);
      },
      { signal }
    );
  }

  if (muteBtn) {
    muteBtn.addEventListener(
      'click',
      () => {
        meta.muted = !meta.muted;
        audio.setMuted(meta.muted);
        if (!meta.muted) {
          audio.unlock();
        }
        saveGame({ meta, run });
        renderAll(false);
      },
      { signal }
    );
  }

  if (horseBtn) {
    horseBtn.addEventListener(
      'click',
      () => {
        handleSummonHorse();
      },
      { signal }
    );
  }

  if (ascendBtn) {
    ascendBtn.addEventListener(
      'click',
      () => {
        if (run.shift < 2 || run.status !== 'playing') return;
        audio.unlock();
        const preview = previewScales(run, meta);
        const confirmed = window.confirm(
          `Shed your scales and ascend now for +${formatInt(preview)} Shed Scales?`
        );
        if (!confirmed) return;

        lastAwardedScales = endRunAndAwardScales(run, meta, 'ascended');
        run.lastScalePreview = lastAwardedScales;
        audio.playShiftBell();
        checkAchievements();
        saveGame({ meta, run });
        renderAll(true);
      },
      { signal }
    );
  }

  if (newRunBtn) {
    newRunBtn.addEventListener(
      'click',
      () => {
        audio.unlock();
        run = createNewRun(meta);
        lastAwardedScales = 0;
        audio.playShiftBell();
        saveGame({ meta, run });
        rotateTicker(true);
        renderAll(true);
      },
      { signal }
    );
  }

  if (openTerrariumBtn) {
    openTerrariumBtn.addEventListener(
      'click',
      () => {
        audio.unlock();
        run = createNewRun(meta);
        lastAwardedScales = 0;
        activeTab = 'terrarium';
        updateTabButtons();
        saveGame({ meta, run });
        renderAll(true);
      },
      { signal }
    );
  }

  for (const btn of spellButtons) {
    btn.addEventListener(
      'click',
      () => {
        const spellId = btn.dataset.cafeSpell as SpellId | undefined;
        if (spellId) {
          handleCastSpell(spellId);
        }
      },
      { signal }
    );
  }

  const SPELL_HOTKEYS: Record<string, SpellId> = {
    '1': 'force_golden',
    '2': 'overclock',
    '3': 'crank_lamps',
    '4': 'drop_checks'
  };

  window.addEventListener(
    'keydown',
    (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('dialog[open]')) return;
      const target = e.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
          return;
        }
      }
      if (run.status !== 'playing') return;

      const spellId = SPELL_HOTKEYS[e.key];
      if (spellId) {
        e.preventDefault();
        if (e.repeat) return;
        handleCastSpell(spellId);
        return;
      }

      if (e.code !== 'Space' && e.key !== ' ') return;
      if (target instanceof HTMLElement && target.closest('button, a, summary')) return;
      e.preventDefault();
      if (e.repeat) return;
      performCraft();
    },
    { signal }
  );

  window.addEventListener(
    'beforeunload',
    () => {
      saveGame({ meta, run });
    },
    { signal }
  );

  // Initial render
  updateTabButtons();
  rotateTicker(true);
  renderAll(true);
  if (pendingOfflineToast) {
    showToast(pendingOfflineToast);
  }

  // Main animation loop
  let lastFrameMs = performance.now();

  const frame = (nowMs: number): void => {
    if (destroyed) return;
    const dt = Math.min(0.25, Math.max(0, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;

    if (run.status === 'playing') {
      const tickRes = tickRun(run, meta, dt);
      if (tickRes.horseArrived) {
        triggerHorseArrivalEffects();
        checkAchievements();
        saveGame({ meta, run });
        renderAll(true);
      }
      if (tickRes.shiftCleared) {
        audio.playShiftBell();
        checkAchievements();
        saveGame({ meta, run });
        renderAll(true);
      } else if (tickRes.runEnded) {
        lastAwardedScales = endRunAndAwardScales(run, meta, 'missed_rent');
        run.lastScalePreview = lastAwardedScales;
        checkAchievements();
        saveGame({ meta, run });
        renderAll(true);
      }
    }

    achievementElapsed += dt;
    if (achievementElapsed >= 1) {
      achievementElapsed = 0;
      checkAchievements();
    }

    tickerElapsed += dt;
    if (tickerElapsed >= 9) {
      tickerElapsed = 0;
      rotateTicker();
    }

    if (nowMs - lastAutoSaveMs >= 10000) {
      lastAutoSaveMs = nowMs;
      saveGame({ meta, run });
    }

    const stats = computeStats(run, meta);
    canvas?.render(run, meta, stats, nowMs / 1000, dt);
    renderHud(stats);
    renderModals();
    renderPanel(stats, false);

    rafId = window.requestAnimationFrame(frame);
  };

  rafId = window.requestAnimationFrame(frame);

  return () => {
    destroyed = true;
    window.cancelAnimationFrame(rafId);
    if (toastTimer !== null) {
      window.clearTimeout(toastTimer);
      toastTimer = null;
    }
    ac.abort();
    saveGame({ meta, run });
    canvas?.destroy();
    audio.destroy();
  };
}
