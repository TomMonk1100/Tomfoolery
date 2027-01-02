/**
 * Accessible DOM overlay screens styled strictly as Tomfoolery highway signs and
 * ruled paper sheets on the tabletop. Zero inline event handlers; actions return
 * through typed callbacks. Supports 1 to 4 simultaneous players.
 */
import { MASTER_LIST, MASTERS } from '../data/masters';
import { RELICS } from '../data/relics';
import { TROPHIES } from '../save';
import type { LobbySeatInfo, RoomStatus } from '../net/room';
import {
  PLAYER_COLORS,
  type BoardOption,
  type GameMode,
  type MasterId,
  type PlayerCount,
  type PlayerIndex,
  type RelicId,
  type RunState,
  type SaveData,
  type SeatKind,
  type ShotRhythm,
} from '../sim/types';

export const SEAT_KEY_HINTS: readonly [string, string, string, string] = [
  'A/D · Space',
  '←/→ · Enter',
  'J/L · K',
  'V/N · B',
];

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

function btn(
  label: string,
  variant: string,
  onClick: () => void,
  ariaLabel?: string,
  disabled = false,
): HTMLButtonElement {
  const b = el('button', `btn ${variant} pg-btn`, label);
  b.type = 'button';
  b.disabled = disabled;
  if (ariaLabel) b.setAttribute('aria-label', ariaLabel);
  b.addEventListener('click', onClick);
  return b;
}

function seatDot(owner: PlayerIndex): HTMLSpanElement {
  const dot = el('span', 'pg-seat-dot');
  dot.style.background = PLAYER_COLORS[owner];
  dot.setAttribute('aria-hidden', 'true');
  return dot;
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
  const head = el('div', 'pg-title-head');
  head.append(
    el('h2', 'pg-heading', 'Pick a table'),
    el(
      'p',
      'pg-lead',
      'Clear every orange peg. Up to 4 players aim and fire at the exact same tick, on one screen or over a room code.',
    ),
  );
  wrap.append(head);

  const cast = el('div', 'pg-cast-strip');
  cast.setAttribute('aria-label', 'Playable Masters');
  MASTER_LIST.forEach((m, idx) => {
    const chip = el('div', 'pg-cast-chip');
    chip.style.setProperty('--pg-seat-color', PLAYER_COLORS[idx as PlayerIndex]);
    const img = el('img');
    img.src = m.portrait;
    img.alt = m.name;
    img.width = 48;
    img.height = 48;
    chip.append(img, el('span', 'pg-cast-name', m.name));
    cast.append(chip);
  });
  wrap.append(cast);

  const grid = el('div', 'pg-mode-grid');
  grid.append(
    btn('Solo roguelike', 'btn--yellow', () => handlers.onMode('roguelike')),
    btn('Local party (2–4P)', 'btn--green', () => handlers.onMode('local-duel')),
    btn('Online room (2–4P)', 'btn--blue', () => handlers.onOpenOnline()),
    btn('Party vs AI (2–4P)', 'btn--white', () => handlers.onMode('ai-duel')),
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
  playerCount: PlayerCount,
  seats: readonly SeatKind[],
  masters: readonly MasterId[],
  rhythm: ShotRhythm,
  seedText: string,
  handlers: {
    onBack: () => void;
    onChangeMode: (m: GameMode) => void;
    onChangePlayerCount: (count: PlayerCount) => void;
    onChangeSeat: (owner: PlayerIndex, seat: SeatKind) => void;
    onChangeMaster: (owner: PlayerIndex, id: MasterId) => void;
    onChangeRhythm: (r: ShotRhythm) => void;
    onChangeSeed: (seed: string) => void;
    onStart: () => void;
  },
): void {
  const isMulti = initialMode !== 'roguelike';
  const wrap = el('div', 'pg-sheet pg-sheet--setup');
  wrap.append(el('h2', 'pg-heading', isMulti ? 'Party setup (2–4 players)' : 'Choose your Master'));

  if (isMulti) {
    const topBar = el('div', 'pg-opts-row');
    const countRow = el('div', 'pg-toggle-row');
    countRow.setAttribute('aria-label', 'Number of players');
    for (const n of [2, 3, 4] as PlayerCount[]) {
      countRow.append(
        btn(`${n}P`, playerCount === n ? 'btn--blue' : 'btn--white', () => handlers.onChangePlayerCount(n)),
      );
    }
    topBar.append(countRow);

    if (initialMode !== 'ai-duel') {
      const subRow = el('div', 'pg-toggle-row');
      subRow.append(
        btn(
          'Party Duel (best of 3)',
          initialMode === 'local-duel' ? 'btn--yellow' : 'btn--white',
          () => handlers.onChangeMode('local-duel'),
        ),
        btn(
          'Co-op run',
          initialMode === 'local-coop' ? 'btn--yellow' : 'btn--white',
          () => handlers.onChangeMode('local-coop'),
        ),
      );
      topBar.append(subRow);
    }
    wrap.append(topBar);
  }

  if (!isMulti) {
    const list = el('div', 'pg-master-list');
    const chosenId = masters[0] ?? 'snoopy';
    for (const m of MASTER_LIST) {
      const selected = chosenId === m.id;
      const card = el('button', `pg-master-btn${selected ? ' is-selected' : ''}`);
      card.type = 'button';
      card.setAttribute('aria-pressed', selected ? 'true' : 'false');
      const img = el('img');
      img.src = m.portrait;
      img.alt = m.name;
      img.width = 48;
      img.height = 48;
      const info = el('span', 'pg-master-info');
      info.append(el('strong', '', m.name), el('small', '', m.powerName));
      card.append(img, info);
      card.addEventListener('click', () => handlers.onChangeMaster(0, m.id));
      list.append(card);
    }
    const chosen = MASTERS[chosenId];
    wrap.append(
      list,
      el('p', 'pg-note-sm', `${chosen.powerDesc} Passive: ${chosen.passiveDesc}`),
    );
  } else {
    const seatGrid = el('div', `pg-seat-grid pg-seat-grid--${playerCount}`);
    for (let i = 0; i < playerCount; i++) {
      const owner = i as PlayerIndex;
      const seatKind: SeatKind = i === 0 ? 'human' : (seats[i] ?? (initialMode === 'ai-duel' ? 'ai' : 'human'));
      const chosenId = masters[owner] ?? MASTER_LIST[owner].id;
      const chosen = MASTERS[chosenId];

      const card = el('div', 'pg-setup-seat');
      card.style.setProperty('--pg-seat-color', PLAYER_COLORS[owner]);

      const head = el('div', 'pg-setup-seat-head');
      const titleWrap = el('div', 'pg-setup-seat-title');
      titleWrap.append(seatDot(owner), el('strong', '', `P${owner + 1}`));
      if (seatKind === 'human') {
        titleWrap.append(el('span', 'pg-key-badge', SEAT_KEY_HINTS[owner]));
      }
      head.append(titleWrap);

      if (owner > 0) {
        const toggle = el('button', `pg-mini-toggle${seatKind === 'ai' ? ' is-ai' : ''}`, seatKind === 'ai' ? 'CPU' : 'Human');
        toggle.type = 'button';
        toggle.setAttribute('aria-label', `Toggle Player ${owner + 1} between Human and CPU`);
        toggle.addEventListener('click', () => handlers.onChangeSeat(owner, seatKind === 'ai' ? 'human' : 'ai'));
        head.append(toggle);
      }

      const miniRow = el('div', 'pg-mini-masters');
      for (const m of MASTER_LIST) {
        const selected = chosenId === m.id;
        const mBtn = el('button', `pg-mini-master${selected ? ' is-selected' : ''}`);
        mBtn.type = 'button';
        mBtn.title = `${m.name}: ${m.powerName}`;
        mBtn.setAttribute('aria-label', `P${owner + 1} pick ${m.name}`);
        mBtn.setAttribute('aria-pressed', selected ? 'true' : 'false');
        const img = el('img');
        img.src = m.portrait;
        img.alt = m.name;
        img.width = 40;
        img.height = 40;
        mBtn.append(img);
        mBtn.addEventListener('click', () => handlers.onChangeMaster(owner, m.id));
        miniRow.append(mBtn);
      }

      const caption = el('p', 'pg-note-sm pg-seat-caption', `${chosen.name} · ${chosen.powerName}`);
      card.append(head, miniRow, caption);
      seatGrid.append(card);
    }
    wrap.append(seatGrid);
  }

  const opts = el('div', 'pg-opts-row');
  if (isMulti && initialMode !== 'ai-duel') {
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
  assignedSlot: PlayerIndex;
  status: RoomStatus;
  detail: string;
  mode: GameMode;
  rhythm: ShotRhythm;
  localMaster: MasterId;
  roster: LobbySeatInfo[];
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
    onSelectRhythm: (r: ShotRhythm) => void;
    onToggleAiSeat: (slot: PlayerIndex) => void;
    onStartMatch: () => void;
    onToggleManual: () => void;
    onCreateOffer: () => void;
    onAcceptOffer: (code: string) => void;
    onAcceptAnswer: (code: string) => void;
  },
): void {
  const wrap = el('div', 'pg-sheet pg-sheet--lobby');
  wrap.append(
    el('h2', 'pg-heading', 'Online room (2–4 players)'),
    el('p', 'pg-lead', 'Shoot together in real time using direct WebRTC links. Host relays up to 4 seats, with optional CPU fill.'),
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

  // Live 4-seat roster
  const rosterGrid = el('div', 'pg-roster-grid');
  for (const seat of state.roster) {
    const card = el('div', `pg-lobby-seat${seat.occupied || seat.isAi ? ' is-filled' : ''}`);
    card.style.setProperty('--pg-seat-color', PLAYER_COLORS[seat.slot]);
    const m = MASTERS[seat.master];
    const img = el('img');
    img.src = m.portrait;
    img.alt = m.name;
    img.width = 42;
    img.height = 42;
    const body = el('div', 'pg-lobby-seat-body');
    const roleText = seat.slot === 0
      ? `P1 Host${state.isHost ? ' (You)' : ''}`
      : seat.occupied
        ? `P${seat.slot + 1}${seat.slot === state.assignedSlot && !state.isHost ? ' (You)' : ' Guest'}${seat.pingMs ? ` · ${seat.pingMs}ms` : ''}`
        : seat.isAi
          ? `P${seat.slot + 1} CPU`
          : `P${seat.slot + 1} Open`;
    body.append(el('strong', '', roleText), el('small', '', seat.occupied || seat.isAi ? m.name : 'Waiting…'));
    card.append(seatDot(seat.slot), img, body);

    if (state.isHost && seat.slot > 0 && !seat.occupied) {
      const cpuBtn = el('button', `pg-mini-toggle${seat.isAi ? ' is-ai' : ''}`, seat.isAi ? 'Remove' : '+ CPU');
      cpuBtn.type = 'button';
      cpuBtn.addEventListener('click', () => handlers.onToggleAiSeat(seat.slot));
      card.append(cpuBtn);
    }
    rosterGrid.append(card);
  }
  wrap.append(rosterGrid);

  const pickRow = el('div', 'pg-opts-row');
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
  pickRow.append(masterRow);

  if (state.isHost) {
    const modeRow = el('div', 'pg-toggle-row');
    modeRow.append(
      btn('Duel', state.mode === 'online-duel' ? 'btn--yellow' : 'btn--white', () => handlers.onSelectMode('online-duel')),
      btn('Co-op', state.mode === 'online-coop' ? 'btn--yellow' : 'btn--white', () => handlers.onSelectMode('online-coop')),
      btn('Sync', state.rhythm === 'sync' ? 'btn--green' : 'btn--white', () => handlers.onSelectRhythm('sync')),
      btn('Free', state.rhythm === 'free' ? 'btn--green' : 'btn--white', () => handlers.onSelectRhythm('free')),
    );
    pickRow.append(modeRow);
  }
  wrap.append(pickRow);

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
      el('p', 'pg-note-sm', 'If public trackers are blocked on your network, swap these codes directly for one open seat:'),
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

  const activeCount = state.roster.filter((s) => s.occupied || s.isAi).length;
  const actions = el('div', 'pg-actions-row');
  actions.append(btn('Back', 'btn--white', handlers.onBack));
  if (state.isHost) {
    actions.append(
      btn(
        `Launch match (${activeCount}/4)`,
        'btn--yellow',
        handlers.onStartMatch,
        undefined,
        activeCount < 2,
      ),
    );
  } else if (state.status === 'connected') {
    actions.append(el('span', 'pg-stat', `Seated at P${state.assignedSlot + 1}. Waiting for Host…`));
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
  const isMulti = run.mode !== 'roguelike';
  let activeOwner: PlayerIndex = 0;
  for (let i = 0; i < run.playerCount; i++) {
    if (run.seats[i] !== 'ai' && !run.draftPicked[i]) {
      activeOwner = i as PlayerIndex;
      break;
    }
  }
  const heading = el('h2', 'pg-heading');
  if (isMulti) {
    heading.append(seatDot(activeOwner), document.createTextNode(` Player ${activeOwner + 1}: draft a relic`));
  } else {
    heading.textContent = 'Draft one relic';
  }
  wrap.append(
    heading,
    el('p', 'pg-lead', 'Stack powers from every Peggle game to break the next board.'),
  );

  const grid = el('div', 'pg-relic-grid');
  for (const id of run.draftOffers[activeOwner] ?? []) {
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
  const isMulti = run.mode !== 'roguelike';
  const wrap = el('div', 'pg-sheet');
  const title = res?.winner === 'draw'
    ? 'Tie board!'
    : isMulti && typeof res?.winner === 'number'
      ? `Player ${res.winner + 1} (${MASTERS[run.masters[res.winner]].name}) wins the board!`
      : res?.fullClear
        ? 'Spotless full clear!'
        : 'Board cleared!';
  wrap.append(el('h2', 'pg-heading', title));

  if (res) {
    const ranked = Array.from({ length: run.playerCount }, (_, i) => i as PlayerIndex).sort(
      (a, b) => (res.scores[b] ?? 0) - (res.scores[a] ?? 0),
    );
    const board = el('div', 'pg-scoreboard');
    ranked.forEach((owner, idx) => {
      const m = MASTERS[run.masters[owner]];
      const row = el('div', `pg-score-row${idx === 0 ? ' is-lead' : ''}`);
      row.style.setProperty('--pg-seat-color', PLAYER_COLORS[owner]);
      const img = el('img');
      img.src = m.portrait;
      img.alt = m.name;
      img.width = 36;
      img.height = 36;
      const who = el('span', 'pg-score-who');
      who.append(
        seatDot(owner),
        el('strong', '', `P${owner + 1} ${m.name}`),
        ...(run.seats[owner] === 'ai' ? [el('small', 'pg-cpu-tag', 'CPU')] : []),
      );
      const right = el('span', 'pg-score-num');
      right.textContent = `${(res.scores[owner] ?? 0).toLocaleString('en-US')}${run.matchTargetWins > 0 ? ` · ${run.wins[owner]}W` : ''}`;
      row.append(el('span', 'pg-score-rank', `#${idx + 1}`), img, who, right);
      board.append(row);
    });
    wrap.append(board);

    const stats = el('div', 'pg-stats-row');
    stats.append(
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
  const ranked = Array.from({ length: run.playerCount }, (_, i) => i as PlayerIndex).sort((a, b) => {
    if (isMatch && run.wins[b] !== run.wins[a]) return (run.wins[b] ?? 0) - (run.wins[a] ?? 0);
    return (run.totalScore[b] ?? 0) - (run.totalScore[a] ?? 0);
  });
  const champ = ranked[0] ?? 0;
  const heading = isMatch
    ? `Player ${champ + 1} (${MASTERS[run.masters[champ]].name}) wins the party!`
    : isVictory
      ? 'Morning Rush beaten!'
      : 'Out of balls';
  wrap.append(el('h2', 'pg-heading', heading));

  const board = el('div', 'pg-scoreboard');
  ranked.forEach((owner, idx) => {
    const m = MASTERS[run.masters[owner]];
    const row = el('div', `pg-score-row${idx === 0 ? ' is-lead' : ''}`);
    row.style.setProperty('--pg-seat-color', PLAYER_COLORS[owner]);
    const img = el('img');
    img.src = m.portrait;
    img.alt = m.name;
    img.width = 36;
    img.height = 36;
    const who = el('span', 'pg-score-who');
    who.append(
      seatDot(owner),
      el('strong', '', `P${owner + 1} ${m.name}`),
      ...(run.seats[owner] === 'ai' ? [el('small', 'pg-cpu-tag', 'CPU')] : []),
    );
    const right = el('span', 'pg-score-num');
    right.textContent = `${(run.totalScore[owner] ?? 0).toLocaleString('en-US')}${isMatch ? ` · ${run.wins[owner]}W` : ''}`;
    row.append(el('span', 'pg-score-rank', `#${idx + 1}`), img, who, right);
    board.append(row);
  });
  wrap.append(board);

  const stats = el('div', 'pg-stats-row');
  stats.append(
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
