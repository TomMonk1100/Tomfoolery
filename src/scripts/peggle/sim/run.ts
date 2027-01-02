/**
 * Roguelike run progression, Café Map board choices, Relic drafts, Counter Shop,
 * and Best-of-3 Duel match state. Pure TypeScript with zero DOM dependencies.
 */
import { getRelicPool, RELICS } from '../data/relics';
import { pickBoardChoices } from './generator';
import { codeFromSeed, createRng, hashSeed } from './rng';
import type {
  BoardOption,
  BoardState,
  GameMode,
  MasterId,
  PlayerIndex,
  RelicId,
  RunState,
  ShopItem,
  ShotRhythm,
} from './types';

export function createRoguelikeRun(
  seed: number,
  mode: GameMode,
  masters: readonly [MasterId, MasterId],
  shotRhythm: ShotRhythm = 'sync',
): RunState {
  const rng = createRng(hashSeed(seed, 1));
  const isDuel = mode === 'local-duel' || mode === 'ai-duel' || mode === 'online-duel';
  const mapChoices = pickBoardChoices(rng, 1, seed);
  return {
    seed,
    seedCode: codeFromSeed(seed),
    mode,
    shotRhythm,
    masters: [masters[0], masters[1]],
    stage: 1,
    maxStages: 5,
    endless: false,
    beans: 30,
    relics: [[], []],
    carryBalls: [10, 10],
    totalScore: [0, 0],
    wins: [0, 0],
    matchTargetWins: isDuel ? 2 : 0, // Best-of-3 Duel
    mapChoices,
    currentBoardOption: mapChoices[0] ?? null,
    draftOffers: [[], []],
    draftPicked: [false, false],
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

export function selectBoardOption(run: RunState, option: BoardOption): RunState {
  return {
    ...run,
    currentBoardOption: option,
    phase: 'playing',
  };
}

export function buildDraftOffers(run: RunState, owner: PlayerIndex): RelicId[] {
  const rng = createRng(hashSeed(run.seed, run.stage * 97 + owner * 31 + run.wins[0] * 7 + run.wins[1] * 13));
  const pool = getRelicPool(run.relics[owner], isTwoPlayerMode(run.mode));
  return rng.shuffle(pool).slice(0, 3).map((r) => r.id);
}

export function buildShopItems(run: RunState, rerollSalt = 0): ShopItem[] {
  const rng = createRng(hashSeed(run.seed, run.stage * 193 + rerollSalt * 29 + 11));
  const pool = getRelicPool(run.relics[0], isTwoPlayerMode(run.mode));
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
  const s0 = board.cannons[0].score;
  const s1 = board.cannons[1]?.score ?? 0;
  const ace = Boolean(stats?.ace);
  const fullClear = Boolean(stats?.fullClear);
  const beansEarned = board.spec.beanReward + (ace ? 18 : 0) + (fullClear ? 22 : 0);

  const nextWins: [number, number] = [run.wins[0], run.wins[1]];
  if (isDuelMode(run.mode)) {
    if (stats?.winner === 0) nextWins[0] += 1;
    else if (stats?.winner === 1) nextWins[1] += 1;
  }

  const next: RunState = {
    ...run,
    beans: run.beans + beansEarned,
    totalScore: [run.totalScore[0] + s0, run.totalScore[1] + s1],
    wins: nextWins,
    aceClears: run.aceClears + (ace ? 1 : 0),
    fullClears: run.fullClears + (fullClear ? 1 : 0),
    totalClinks: run.totalClinks + board.clinksThisBoard,
    lastStageClear: {
      boardName: board.spec.name,
      scoreP1: s0,
      scoreP2: s1,
      ace,
      fullClear,
      beansEarned,
      winner: stats?.winner ?? null,
      styleCount: board.styleShots.length,
    },
  };

  if (isDuelMode(run.mode)) {
    if (nextWins[0] >= run.matchTargetWins || nextWins[1] >= run.matchTargetWins) {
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
  const s0 = board.cannons[0].score;
  const s1 = board.cannons[1]?.score ?? 0;
  return {
    ...run,
    totalScore: [run.totalScore[0] + s0, run.totalScore[1] + s1],
    totalClinks: run.totalClinks + board.clinksThisBoard,
    lastStageClear: {
      boardName: board.spec.name,
      scoreP1: s0,
      scoreP2: s1,
      ace: false,
      fullClear: false,
      beansEarned: 0,
      winner: board.clearStats?.winner ?? null,
      styleCount: board.styleShots.length,
    },
    phase: isDuelMode(run.mode) ? 'stage-result' : 'run-over',
  };
}

export function advanceAfterStageResult(run: RunState): RunState {
  if (isDuelMode(run.mode)) {
    const nextStage = run.stage + 1;
    // Trailing player gets a comeback relic draft!
    const offer0 = buildDraftOffers({ ...run, stage: nextStage }, 0);
    const offer1 = buildDraftOffers({ ...run, stage: nextStage }, 1);
    return {
      ...run,
      stage: nextStage,
      draftOffers: [offer0, offer1],
      draftPicked: [false, false],
      phase: 'draft',
    };
  }

  // Roguelike victory after Stage 5 Boss unless player chose Endless
  if (!run.endless && run.stage >= run.maxStages) {
    return {
      ...run,
      phase: 'run-over',
    };
  }

  const nextStage = run.stage + 1;
  const offer0 = buildDraftOffers({ ...run, stage: nextStage }, 0);
  const offer1 = isCoopMode(run.mode) ? buildDraftOffers({ ...run, stage: nextStage }, 1) : [];
  return {
    ...run,
    stage: nextStage,
    draftOffers: [offer0, offer1],
    draftPicked: [false, !isCoopMode(run.mode)],
    phase: 'draft',
  };
}

export function pickDraftRelic(run: RunState, owner: PlayerIndex, relicId: RelicId): RunState {
  const relics: [RelicId[], RelicId[]] = [run.relics[0].slice(), run.relics[1].slice()];
  if (!relics[owner].includes(relicId)) {
    relics[owner].push(relicId);
  }
  const picked: [boolean, boolean] = [run.draftPicked[0], run.draftPicked[1]];
  picked[owner] = true;

  const bothDone = isTwoPlayerMode(run.mode) ? picked[0] && picked[1] : picked[0];
  if (!bothDone) {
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

  const nextRelics: [RelicId[], RelicId[]] = [run.relics[0].slice(), run.relics[1].slice()];
  const nextCarry: [number, number] = [run.carryBalls[0], run.carryBalls[1]];
  if (item.kind === 'relic' && item.relicId) {
    if (!nextRelics[0].includes(item.relicId)) nextRelics[0].push(item.relicId);
    if (isCoopMode(run.mode) && !nextRelics[1].includes(item.relicId)) nextRelics[1].push(item.relicId);
  } else if (item.kind === 'balls') {
    nextCarry[0] += 2;
    nextCarry[1] += 2;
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
