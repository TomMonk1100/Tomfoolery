/**
 * Accessible DOM overlay screens styled strictly as Tomfoolery highway signs and
 * ruled paper sheets on the tabletop. Zero inline event handlers; actions return
 * through typed callbacks.
 */
import { MASTER_LIST, MASTERS } from '../data/masters';
import { RELICS } from '../data/relics';
import { TROPHIES } from '../save';
import type { RoomStatus } from '../net/room';
import type {
  BoardOption,
  GameMode,
  MasterId,
  PlayerIndex,
  RelicId,
  RunState,
  SaveData,
  ShotRhythm,
} from '../sim/types';

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function btn(label: string, variant: string, onClick: () => void, ariaLabel?: string): HTMLButtonElement {
  const b = el('button', `btn ${variant} pg-btn`, label);
  b.type = 'button';
  if (ariaLabel) b.setAttribute('aria-label', ariaLabel);
  b.addEventListener('click', onClick);
  return b;
}

export function renderTitleScreen(
  container: HTMLElement,
  save: SaveData,
  handlers: {
    onMode: (mode: GameMode) => void;
    onOpenOnline: () => void;
  },
): void {
  const wrap = el('div', 'pg-sheet pg-sheet--title');
  wrap.append(
    el('h2', 'pg-heading', 'Pick a table'),
    el(
      'p',
      'pg-lead',
      'Clear every orange peg. Two players can aim and fire at the exact same tick, on one screen or over a room code.',
    ),
  );

  const grid = el('div', 'pg-mode-grid');
  grid.append(
    btn('Solo roguelike', 'btn--yellow', () => handlers.onMode('roguelike')),
    btn('2P same screen', 'btn--green', () => handlers.onMode('local-duel')),
    btn('2P online room', 'btn--blue', () => handlers.onOpenOnline()),
    btn('Simultaneous vs AI', 'btn--white', () => handlers.onMode('ai-duel')),
  );
  wrap.append(grid);

  const stats = el('div', 'pg-stats-row');
  stats.append(
    el('span', 'pg-stat', `Best solo: ${save.bestSoloScore.toLocaleString('en-US')}`),
    el('span', 'pg-stat', `Highest stage: ${save.highestStage}`),
    el('span', 'pg-stat', `Mid-air clinks: ${save.totalClinks}`),
    el('span', 'pg-stat', `Trophies: ${save.trophies.length}/${TROPHIES.length}`),
  );
  wrap.append(stats);

  if (save.trophies.length > 0) {
    const shelf = el('div', 'pg-trophy-row');
    for (const t of TROPHIES.filter((tr) => save.trophies.includes(tr.id))) {
      const chip = el('span', 'pg-trophy', `★ ${t.label}`);
      chip.title = t.detail;
      shelf.append(chip);
    }
    wrap.append(shelf);
  }

  container.replaceChildren(wrap);
}

export function renderSetupScreen(
  container: HTMLElement,
  initialMode: GameMode,
  masters: [MasterId, MasterId],
  rhythm: ShotRhythm,
  seedText: string,
  handlers: {
    onBack: () => void;
    onChangeMode: (m: GameMode) => void;
    onChangeMaster: (owner: PlayerIndex, id: MasterId) => void;
    onChangeRhythm: (r: ShotRhythm) => void;
    onChangeSeed: (seed: string) => void;
    onStart: () => void;
  },
): void {
  const isTwo = initialMode !== 'roguelike';
  const wrap = el('div', 'pg-sheet');
  wrap.append(el('h2', 'pg-heading', isTwo ? 'Two-player setup' : 'Choose your Master'));

  if (isTwo && initialMode !== 'ai-duel') {
    const subRow = el('div', 'pg-toggle-row');
    subRow.append(
      btn(
        'Duel (best of 3)',
        initialMode === 'local-duel' ? 'btn--yellow' : 'btn--white',
        () => handlers.onChangeMode('local-duel'),
      ),
      btn(
        'Co-op run',
        initialMode === 'local-coop' ? 'btn--yellow' : 'btn--white',
        () => handlers.onChangeMode('local-coop'),
      ),
    );
    wrap.append(subRow);
  }

  const pickGrid = el('div', isTwo ? 'pg-pick-two' : 'pg-pick-one');
  const buildPicker = (owner: PlayerIndex, label: string) => {
    const col = el('div', 'pg-picker-col');
    col.append(el('h3', 'pg-subheading', label));
    const list = el('div', 'pg-master-list');
    for (const m of MASTER_LIST) {
      const selected = masters[owner] === m.id;
      const card = el('button', `pg-master-btn${selected ? ' is-selected' : ''}`);
      card.type = 'button';
      card.setAttribute('aria-pressed', selected ? 'true' : 'false');
      const img = el('img');
      img.src = m.portrait;
      img.alt = m.name;
      img.width = 54;
      img.height = 54;
      const info = el('span', 'pg-master-info');
      info.append(
        el('strong', '', m.name),
        el('small', '', m.powerName),
      );
      card.append(img, info);
      card.addEventListener('click', () => handlers.onChangeMaster(owner, m.id));
      list.append(card);
    }
    const chosen = MASTERS[masters[owner]];
    const desc = el('p', 'pg-note-sm', `${chosen.powerDesc} Passive: ${chosen.passiveDesc}`);
    col.append(list, desc);
    return col;
  };

  pickGrid.append(buildPicker(0, isTwo ? 'Player 1 (A/D + Space)' : 'Your Master'));
  if (isTwo) {
    pickGrid.append(buildPicker(1, initialMode === 'ai-duel' ? 'AI Rival (Simultaneous)' : 'Player 2 (Arrows + Enter)'));
  }
  wrap.append(pickGrid);

  const opts = el('div', 'pg-opts-row');
  if (isTwo && initialMode !== 'ai-duel') {
    const rhythmWrap = el('div', 'pg-toggle-row');
    rhythmWrap.append(
      btn('Sync fire (exact tick)', rhythm === 'sync' ? 'btn--green' : 'btn--white', () => handlers.onChangeRhythm('sync')),
      btn('Free fire', rhythm === 'free' ? 'btn--green' : 'btn--white', () => handlers.onChangeRhythm('free')),
    );
    opts.append(rhythmWrap);
  }
  const seedLabel = el('label', 'pg-seed-label', 'Seed (optional)');
  const seedInput = el('input', 'pg-input');
  seedInput.type = 'text';
  seedInput.maxLength = 12;
  seedInput.placeholder = 'Random';
  seedInput.value = seedText;
  seedInput.addEventListener('input', () => handlers.onChangeSeed(seedInput.value));
  seedLabel.append(seedInput);
  opts.append(seedLabel);
  wrap.append(opts);

  const actions = el('div', 'pg-actions-row');
  actions.append(
    btn('Back', 'btn--white', handlers.onBack),
    btn('Start game', 'btn--yellow', handlers.onStart),
  );
  wrap.append(actions);
  container.replaceChildren(wrap);
}

export interface OnlineLobbyState {
  roomCode: string;
  isHost: boolean;
  status: RoomStatus;
  detail: string;
  mode: GameMode;
  rhythm: ShotRhythm;
  localMaster: MasterId;
  remoteMaster: MasterId;
  pingMs: number | null;
  manualOffer: string;
  manualAnswer: string;
  manualOpen: boolean;
  inviteCopied: boolean;
}

export function renderLobbyScreen(
  container: HTMLElement,
  state: OnlineLobbyState,
  handlers: {
    onBack: () => void;
    onHostRoom: () => void;
    onJoinRoom: (code: string) => void;
    onCopyInvite: () => void;
    onSelectMaster: (m: MasterId) => void;
    onSelectMode: (m: GameMode) => void;
    onStartMatch: () => void;
    onToggleManual: () => void;
    onCreateOffer: () => void;
    onAcceptOffer: (code: string) => void;
    onAcceptAnswer: (code: string) => void;
  },
): void {
  const wrap = el('div', 'pg-sheet');
  wrap.append(
    el('h2', 'pg-heading', '2P online room'),
    el('p', 'pg-lead', 'Shoot together in real time using a direct peer-to-peer link. No accounts needed.'),
  );

  const bar = el('div', 'pg-lobby-bar');
  const codeInput = el('input', 'pg-input pg-input--code');
  codeInput.type = 'text';
  codeInput.maxLength = 6;
  codeInput.value = state.roomCode;
  codeInput.placeholder = 'BREW7';
  codeInput.setAttribute('aria-label', 'Room code');

  bar.append(
    btn('Host new room', 'btn--yellow', handlers.onHostRoom),
    codeInput,
    btn('Join room', 'btn--blue', () => handlers.onJoinRoom(codeInput.value)),
    btn(state.inviteCopied ? 'Link copied!' : 'Copy link', 'btn--white', handlers.onCopyInvite),
  );
  wrap.append(bar);

  const statusLine = el('p', 'pg-status-line', `${state.detail}${state.pingMs ? ` · ${state.pingMs}ms` : ''}`);
  wrap.append(statusLine);

  const masterRow = el('div', 'pg-toggle-row');
  for (const m of MASTER_LIST) {
    masterRow.append(
      btn(
        m.name,
        state.localMaster === m.id ? 'btn--green' : 'btn--white',
        () => handlers.onSelectMaster(m.id),
      ),
    );
  }
  wrap.append(masterRow);

  if (state.isHost) {
    const modeRow = el('div', 'pg-toggle-row');
    modeRow.append(
      btn('Online Duel', state.mode === 'online-duel' ? 'btn--yellow' : 'btn--white', () => handlers.onSelectMode('online-duel')),
      btn('Online Co-op', state.mode === 'online-coop' ? 'btn--yellow' : 'btn--white', () => handlers.onSelectMode('online-coop')),
    );
    wrap.append(modeRow);
  }

  // Manual Direct Connect fallback drawer
  const manualToggle = btn(
    state.manualOpen ? 'Hide manual direct connect' : 'Manual direct connect fallback',
    'btn--white',
    handlers.onToggleManual,
  );
  wrap.append(manualToggle);

  if (state.manualOpen) {
    const drawer = el('div', 'pg-manual-box');
    drawer.append(
      el('p', 'pg-note-sm', 'If public trackers are blocked on your network, swap these codes directly:'),
    );
    const offerTa = el('textarea', 'pg-textarea');
    offerTa.placeholder = 'Paste Host Offer code here (Guest), or generate one above (Host).';
    offerTa.value = state.manualOffer;
    const ansTa = el('textarea', 'pg-textarea');
    ansTa.placeholder = 'Paste Guest Answer code here (Host).';
    ansTa.value = state.manualAnswer;
    const mBtns = el('div', 'pg-toggle-row');
    mBtns.append(
      btn('1. Make Offer', 'btn--white', handlers.onCreateOffer),
      btn('2. Paste Offer -> Answer', 'btn--white', () => handlers.onAcceptOffer(offerTa.value)),
      btn('3. Apply Answer', 'btn--green', () => handlers.onAcceptAnswer(ansTa.value)),
    );
    drawer.append(offerTa, ansTa, mBtns);
    wrap.append(drawer);
  }

  const actions = el('div', 'pg-actions-row');
  actions.append(btn('Back', 'btn--white', handlers.onBack));
  if (state.isHost && state.status === 'connected') {
    actions.append(btn('Launch online match', 'btn--yellow', handlers.onStartMatch));
  } else if (state.status === 'connected') {
    actions.append(el('span', 'pg-stat', `Connected! Friend picked ${MASTERS[state.remoteMaster].name}. Waiting for Host…`));
  }
  wrap.append(actions);
  container.replaceChildren(wrap);
}

export function renderMapScreen(
  container: HTMLElement,
  run: RunState,
  onPick: (opt: BoardOption) => void,
): void {
  const wrap = el('div', 'pg-sheet');
  wrap.append(
    el('h2', 'pg-heading', `Stage ${run.stage}${run.endless ? ' (Endless)' : ` of ${run.maxStages}`}`),
    el('p', 'pg-lead', run.mapChoices.length === 1 ? 'Boss ahead. Good luck!' : 'Pick your next board on the counter.'),
  );
  const grid = el('div', 'pg-map-grid');
  for (const opt of run.mapChoices) {
    const card = el('button', `pg-map-card${opt.isBoss ? ' is-boss' : ''}`);
    card.type = 'button';
    const img = el('img');
    img.src = opt.artDisc;
    img.alt = opt.name;
    img.width = 64;
    img.height = 64;
    const body = el('span', 'pg-map-body');
    body.append(
      el('strong', '', `${opt.isBoss ? 'Boss: ' : ''}${opt.name}`),
      el('span', '', opt.subtitle),
      el('small', '', `Twists: ${opt.twists.map((t) => t.label).join(', ') || 'Classic'} · Reward: ${opt.beanReward} beans`),
    );
    card.append(img, body);
    card.addEventListener('click', () => onPick(opt));
    grid.append(card);
  }
  wrap.append(grid);
  container.replaceChildren(wrap);
}

export function renderDraftScreen(
  container: HTMLElement,
  run: RunState,
  onPick: (owner: PlayerIndex, relicId: RelicId) => void,
): void {
  const wrap = el('div', 'pg-sheet');
  const isTwo = run.mode !== 'roguelike';
  const activeOwner: PlayerIndex = isTwo && run.draftPicked[0] && !run.draftPicked[1] ? 1 : 0;
  wrap.append(
    el('h2', 'pg-heading', isTwo ? `Player ${activeOwner + 1}: draft a relic` : 'Draft one relic'),
    el('p', 'pg-lead', 'Stack powers from every Peggle game to break the next board.'),
  );

  const grid = el('div', 'pg-relic-grid');
  for (const id of run.draftOffers[activeOwner]) {
    const r = RELICS[id];
    const card = el('button', 'pg-relic-card');
    card.type = 'button';
    card.append(
      el('strong', '', r.name),
      el('small', 'pg-origin', r.origin),
      el('span', '', r.short),
    );
    card.addEventListener('click', () => onPick(activeOwner, id));
    grid.append(card);
  }
  wrap.append(grid);
  container.replaceChildren(wrap);
}

export function renderShopScreen(
  container: HTMLElement,
  run: RunState,
  handlers: {
    onBuy: (itemId: string) => void;
    onContinue: () => void;
  },
): void {
  const wrap = el('div', 'pg-sheet');
  wrap.append(
    el('h2', 'pg-heading', 'Counter shop'),
    el('p', 'pg-lead', `Roast beans in jar: ${run.beans}. Spend what you want before the next board.`),
  );

  const grid = el('div', 'pg-relic-grid');
  for (const item of run.shopItems) {
    const card = el('button', `pg-relic-card${item.purchased ? ' is-bought' : ''}`);
    card.type = 'button';
    card.disabled = item.purchased || run.beans < item.cost;
    card.append(
      el('strong', '', item.label),
      el('span', '', item.detail),
      el('small', 'pg-origin', item.purchased ? 'Bought' : `${item.cost} beans`),
    );
    card.addEventListener('click', () => handlers.onBuy(item.id));
    grid.append(card);
  }
  wrap.append(grid);
  const actions = el('div', 'pg-actions-row');
  actions.append(btn('Next board', 'btn--yellow', handlers.onContinue));
  wrap.append(actions);
  container.replaceChildren(wrap);
}

export function renderStageResultScreen(
  container: HTMLElement,
  run: RunState,
  onNext: () => void,
  onMenu: () => void,
): void {
  const res = run.lastStageClear;
  const isTwo = run.mode !== 'roguelike';
  const wrap = el('div', 'pg-sheet');
  const title = res?.winner === 'draw'
    ? 'Tie board!'
    : isTwo && (res?.winner === 0 || res?.winner === 1)
      ? `Player ${res.winner + 1} wins the board!`
      : res?.fullClear
        ? 'Spotless full clear!'
        : 'Board cleared!';
  wrap.append(el('h2', 'pg-heading', title));
  if (res) {
    const stats = el('div', 'pg-stats-row');
    stats.append(
      el('span', 'pg-stat', `P1: ${res.scoreP1.toLocaleString('en-US')}`),
      ...(isTwo ? [el('span', 'pg-stat', `P2: ${res.scoreP2.toLocaleString('en-US')}`)] : []),
      el('span', 'pg-stat', `Style shots: ${res.styleCount}`),
      el('span', 'pg-stat', `+${res.beansEarned} beans`),
    );
    if (res.ace) stats.append(el('span', 'pg-trophy', '★ Ace Score'));
    if (res.fullClear) stats.append(el('span', 'pg-trophy', '★ Full Clear'));
    wrap.append(stats);
  }
  const actions = el('div', 'pg-actions-row');
  actions.append(
    btn('Menu', 'btn--white', onMenu),
    btn('Continue', 'btn--yellow', onNext),
  );
  wrap.append(actions);
  container.replaceChildren(wrap);
}

export function renderEndScreen(
  container: HTMLElement,
  run: RunState,
  isVictory: boolean,
  isMatch: boolean,
  handlers: {
    onContinueEndless: () => void;
    onRematch: () => void;
    onMenu: () => void;
  },
): void {
  const wrap = el('div', 'pg-sheet');
  const isTwo = run.mode !== 'roguelike';
  const heading = isMatch
    ? run.wins[0] > run.wins[1]
      ? 'Player 1 wins the duel!'
      : 'Player 2 wins the duel!'
    : isVictory
      ? 'Morning Rush beaten!'
      : 'Out of balls';
  wrap.append(el('h2', 'pg-heading', heading));

  const stats = el('div', 'pg-stats-row');
  stats.append(
    el('span', 'pg-stat', `P1 total: ${run.totalScore[0].toLocaleString('en-US')}`),
    ...(isTwo ? [el('span', 'pg-stat', `P2 total: ${run.totalScore[1].toLocaleString('en-US')}`)] : []),
    el('span', 'pg-stat', `Stage reached: ${run.stage}`),
    el('span', 'pg-stat', `Mid-air clinks: ${run.totalClinks}`),
  );
  wrap.append(stats);

  const actions = el('div', 'pg-actions-row');
  if (isVictory && !isMatch) {
    actions.append(btn('Keep going (Endless)', 'btn--green', handlers.onContinueEndless));
  }
  actions.append(
    btn(isMatch ? 'Rematch' : 'Play again', 'btn--yellow', handlers.onRematch),
    btn('Title', 'btn--white', handlers.onMenu),
  );
  wrap.append(actions);
  container.replaceChildren(wrap);
}
