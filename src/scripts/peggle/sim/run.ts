/**
 * Roguelike run progression, Café Map board choices, Relic drafts, Counter Shop,
 * and Best-of-3 Party Duel match state for 1 to 4 simultaneous players.
 * Pure TypeScript with zero DOM dependencies.
 */
import { getRelicPool, RELICS } from '../data/relics';
import { pickBoardChoices } from './generator';
import { codeFromSeed, createRng, hashSeed } from './rng';
import type {
  BoardOption,
  BoardState,
  GameMode,
  MasterId,
  PlayerCount,
  PlayerIndex,
  RelicId,
  RunState,
  SeatKind,
  ShopItem,
  ShotRhythm,
} from './types';

const DEFAULT_MASTERS: readonly MasterId[] = ['monkey', 'toucan', 'tortoise', 'frog'];

export function createRoguelikeRun(
  seed: number,
  mode: GameMode,
  masters: readonly MasterId[],
  shotRhythm: ShotRhythm = 'sync',
  playerCount?: number,
  seats?: readonly SeatKind[],
): RunState {
  const isDuel = isDuelMode(mode);
  const inferredCount = mode === 'roguelike' ? 1 : Math.min(4, Math.max(2, playerCount ?? Math.max(2, masters.length)));
  const count = inferredCount as PlayerCount;
  const resolvedMasters: MasterId[] = Array.from({ length: count }, (_, i) => masters[i] ?? DEFAULT_MASTERS[i % 4]);
  const resolvedSeats: SeatKind[] = Array.from({ length: count }, (_, i) => {
    if (seats && seats[i]) return seats[i];
    if (mode === 'ai-duel' && i >= 1) return 'ai';
    return 'human';
  });

  const rng = createRng(hashSeed(seed, 1));
  const mapChoices = pickBoardChoices(rng, 1, seed);
  return {
    seed,
    seedCode: codeFromSeed(seed),
    mode,
    shotRhythm,
    playerCount: count,
    seats: resolvedSeats,
    masters: resolvedMasters,
    stage: 1,
    maxStages: 5,
    endless: false,
    beans: 30,
    relics: Array.from({ length: count }, () => []),
    carryBalls: Array.from({ length: count }, () => 10),
    totalScore: Array.from({ length: count }, () => 0),
    wins: Array.from({ length: count }, () => 0),
    matchTargetWins: isDuel ? 2 : 0, // Best-of-3 Party Duel
    mapChoices,
    currentBoardOption: mapChoices[0] ?? null,
    draftOffers: Array.from({ length: count }, () => []),
    draftPicked: Array.from({ length: count }, () => false),
    shopItems: [],
    aceClears: 0,
    fullClears: 0,
    totalClinks: 0,
    phase: 'map',
    lastStageClear: null,
  };
}

export function isDuelMode(mode: GameMode): boolean {
  return mode === 'local-duel' || mode === 'ai-duel' || mode === 'online-duel';
}

export function isCoopMode(mode: GameMode): boolean {
  return mode === 'local-coop' || mode === 'online-coop';
}

export function isTwoPlayerMode(mode: GameMode): boolean {
  return mode !== 'roguelike';
}

export function isMultiplayerMode(mode: GameMode): boolean {
  return mode !== 'roguelike';
}

export function selectBoardOption(run: RunState, option: BoardOption): RunState {
  return {
    ...run,
    currentBoardOption: option,
    phase: 'playing',
  };
}

export function buildDraftOffers(run: RunState, owner: PlayerIndex): RelicId[] {
  const winSalt = run.wins.reduce((acc, w, i) => acc + w * (7 + i * 5), 0);
  const rng = createRng(hashSeed(run.seed, run.stage * 97 + owner * 31 + winSalt));
  const pool = getRelicPool(run.relics[owner] ?? [], isMultiplayerMode(run.mode));
  return rng.shuffle(pool).slice(0, 3).map((r) => r.id);
}

export function buildShopItems(run: RunState, rerollSalt = 0): ShopItem[] {
  const rng = createRng(hashSeed(run.seed, run.stage * 193 + rerollSalt * 29 + 11));
  const pool = getRelicPool(run.relics[0] ?? [], isMultiplayerMode(run.mode));
  const relicPick = rng.shuffle(pool).slice(0, 2);
  const items: ShopItem[] = relicPick.map((def, idx) => ({
    id: `relic-${idx}-${def.id}`,
    kind: 'relic',
    label: def.name,
    detail: def.short,
    cost: def.cost,
    relicId: def.id,
    purchased: false,
  }));
  items.push({
    id: 'extra-balls',
    kind: 'balls',
    label: 'Fresh Beans (+2 balls)',
    detail: 'Start the next board with +2 extra shots.',
    cost: 28,
    purchased: false,
  });
  items.push({
    id: 'reroll-shop',
    kind: 'reroll',
    label: 'Reroll Counter',
    detail: 'Refresh the relics on offer.',
    cost: 12,
    purchased: false,
  });
  return items;
}

export function recordStageClear(run: RunState, board: BoardState): RunState {
  const stats = board.clearStats;
  const scores = Array.from({ length: run.playerCount }, (_, i) => board.cannons[i]?.score ?? 0);
  const ace = Boolean(stats?.ace);
  const fullClear = Boolean(stats?.fullClear);
  const beansEarned = board.spec.beanReward + (ace ? 18 : 0) + (fullClear ? 22 : 0);

  const nextWins = run.wins.slice();
  if (isDuelMode(run.mode) && typeof stats?.winner === 'number' && stats.winner < nextWins.length) {
    nextWins[stats.winner] += 1;
  }

  const nextTotalScore = run.totalScore.map((s, i) => s + (scores[i] ?? 0));

  const next: RunState = {
    ...run,
    beans: run.beans + beansEarned,
    totalScore: nextTotalScore,
    wins: nextWins,
    aceClears: run.aceClears + (ace ? 1 : 0),
    fullClears: run.fullClears + (fullClear ? 1 : 0),
    totalClinks: run.totalClinks + board.clinksThisBoard,
    lastStageClear: {
      boardName: board.spec.name,
      scores,
      ace,
      fullClear,
      beansEarned,
      winner: stats?.winner ?? null,
      styleCount: board.styleShots.length,
    },
  };

  if (isDuelMode(run.mode)) {
    if (nextWins.some((w) => w >= run.matchTargetWins)) {
      next.phase = 'match-result';
    } else {
      next.phase = 'stage-result';
    }
    return next;
  }

  next.phase = 'stage-result';
  return next;
}

export function recordStageFail(run: RunState, board: BoardState): RunState {
  // A duel also ends on score when the last marble drains.
  const wins = run.wins.slice();
  const winner = board.clearStats?.winner;
  if (isDuelMode(run.mode) && typeof winner === 'number') wins[winner]++;
  const scores = Array.from({ length: run.playerCount }, (_, i) => board.cannons[i]?.score ?? 0);
  return {
    ...run,
    totalScore: run.totalScore.map((s, i) => s + (scores[i] ?? 0)),
    totalClinks: run.totalClinks + board.clinksThisBoard,
    lastStageClear: {
      boardName: board.spec.name,
      scores,
      ace: false,
      fullClear: false,
      beansEarned: 0,
      winner: board.clearStats?.winner ?? null,
      styleCount: board.styleShots.length,
    },
    wins,
    phase: !isDuelMode(run.mode) ? 'run-over'
      : wins.some(w => w >= run.matchTargetWins) ? 'match-result' : 'stage-result',
  };
}

export function advanceAfterStageResult(run: RunState): RunState {
  if (!isDuelMode(run.mode) && !run.endless && run.stage >= run.maxStages) {
    return {
      ...run,
      phase: 'run-over',
    };
  }

  const nextStage = run.stage + 1;
  const nextRelics = run.relics.map((list) => list.slice());
  const draftOffers: RelicId[][] = [];
  const draftPicked: boolean[] = [];

  for (let i = 0; i < run.playerCount; i++) {
    const offers = buildDraftOffers({ ...run, stage: nextStage }, i as PlayerIndex);
    draftOffers.push(offers);
    if (run.seats[i] === 'ai' && offers.length > 0) {
      // Automatically draft for AI seats so humans never have to click for bots
      if (!nextRelics[i].includes(offers[0])) nextRelics[i].push(offers[0]);
      draftPicked.push(true);
    } else {
      draftPicked.push(false);
    }
  }

  if (draftPicked.every(Boolean)) {
    const rng = createRng(hashSeed(run.seed, nextStage * 419));
    const mapChoices = pickBoardChoices(rng, nextStage, run.seed);
    return {
      ...run,
      stage: nextStage,
      relics: nextRelics,
      draftOffers,
      draftPicked,
      mapChoices,
      currentBoardOption: mapChoices[0] ?? null,
      phase: isDuelMode(run.mode) ? 'playing' : 'shop',
      shopItems: isDuelMode(run.mode) ? [] : buildShopItems({ ...run, stage: nextStage, relics: nextRelics }),
    };
  }

  return {
    ...run,
    stage: nextStage,
    relics: nextRelics,
    draftOffers,
    draftPicked,
    phase: 'draft',
  };
}

export function pickDraftRelic(run: RunState, owner: PlayerIndex, relicId: RelicId): RunState {
  const relics = run.relics.map((list) => list.slice());
  if (relics[owner] && !relics[owner].includes(relicId)) {
    relics[owner].push(relicId);
  }
  const picked = run.draftPicked.slice();
  if (owner < picked.length) picked[owner] = true;

  if (!picked.every(Boolean)) {
    return { ...run, relics, draftPicked: picked };
  }

  if (isDuelMode(run.mode)) {
    const rng = createRng(hashSeed(run.seed, run.stage * 419));
    const mapChoices = pickBoardChoices(rng, run.stage, run.seed);
    return {
      ...run,
      relics,
      draftPicked: picked,
      mapChoices,
      currentBoardOption: mapChoices[0] ?? null,
      phase: 'playing',
    };
  }

  return {
    ...run,
    relics,
    draftPicked: picked,
    shopItems: buildShopItems({ ...run, relics }),
    phase: 'shop',
  };
}

export function buyShopItem(run: RunState, itemId: string, rerollSalt = 1): RunState {
  const idx = run.shopItems.findIndex((item) => item.id === itemId);
  if (idx < 0) return run;
  const item = run.shopItems[idx];
  if (item.purchased || run.beans < item.cost) return run;

  if (item.kind === 'reroll') {
    return {
      ...run,
      beans: run.beans - item.cost,
      shopItems: buildShopItems(run, rerollSalt),
    };
  }

  const nextRelics = run.relics.map((list) => list.slice());
  const nextCarry = run.carryBalls.slice();
  if (item.kind === 'relic' && item.relicId) {
    if (isCoopMode(run.mode)) {
      for (const list of nextRelics) {
        if (!list.includes(item.relicId)) list.push(item.relicId);
      }
    } else if (!nextRelics[0].includes(item.relicId)) {
      nextRelics[0].push(item.relicId);
    }
  } else if (item.kind === 'balls') {
    for (let i = 0; i < nextCarry.length; i++) nextCarry[i] += 2;
  }

  const nextItems = run.shopItems.map((entry, i) => (i === idx ? { ...entry, purchased: true } : entry));
  return {
    ...run,
    beans: run.beans - item.cost,
    relics: nextRelics,
    carryBalls: nextCarry,
    shopItems: nextItems,
  };
}

export function leaveShopToMap(run: RunState): RunState {
  const rng = createRng(hashSeed(run.seed, run.stage * 577 + run.beans));
  const mapChoices = pickBoardChoices(rng, run.stage, run.seed);
  return {
    ...run,
    mapChoices,
    currentBoardOption: mapChoices[0] ?? null,
    phase: 'map',
  };
}

export function continueEndless(run: RunState): RunState {
  const nextStage = run.stage + 1;
  const rng = createRng(hashSeed(run.seed, nextStage * 601));
  const mapChoices = pickBoardChoices(rng, nextStage, run.seed);
  return {
    ...run,
    endless: true,
    stage: nextStage,
    mapChoices,
    currentBoardOption: mapChoices[0] ?? null,
    phase: 'map',
  };
}

export function relicName(id: RelicId): string {
  return RELICS[id].name;
}
