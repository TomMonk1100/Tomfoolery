/**
 * Sleek carved-jade & brushed-gold DOM overlay screens for Jungle Bounce.
 * Includes the 8-animal unlockable gallery, clean WebSocket room lobby
 * (zero manual SDP text codes), painted biome map cards, and unlock banners.
 */
import { getUnlockProgress, MASTER_LIST, MASTERS } from '../data/masters';
import { RELICS } from '../data/relics';
import { TROPHIES } from '../save';
import type { LobbySeatInfo, RoomStatus } from '../net/room';
import {
  PLAYER_COLORS,
  type BoardOption,
  type BoardSpec,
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
  const b = el('button', `pg-action-btn ${variant}`, label);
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

function buildUnlockBanner(newlyUnlocked: readonly MasterId[]): HTMLElement | null {
  if (newlyUnlocked.length === 0) return null;
  const box = el('div', 'pg-unlock-banner');
  const head = el('strong', 'pg-unlock-title', newlyUnlocked.length === 1 ? 'New animal unlocked!' : 'New animals unlocked!');
  const row = el('div', 'pg-unlock-row');
  for (const id of newlyUnlocked) {
    const m = MASTERS[id];
    const chip = el('div', 'pg-unlock-chip');
    const img = el('img');
    img.src = m.portrait;
    img.alt = m.name;
    img.width = 48;
    img.height = 48;
    const text = el('div', 'pg-unlock-copy');
    text.append(el('strong', '', `${m.name} (${m.species})`), el('small', '', `${m.ballName} · ${m.powerName}`));
    chip.append(img, text);
    row.append(chip);
  }
  box.append(head, row);
  return box;
}

export function renderTitleScreen(
  container: HTMLElement,
  save: SaveData,
  handlers: {
    onMode: (mode: GameMode) => void;
    onQuick: (daily: boolean) => void;
    onOpenOnline: () => void;
  },
): void {
  const wrap = el('div', 'pg-sheet pg-sheet--title');
  const unlockedCount = MASTER_LIST.filter((m) => getUnlockProgress(m.id, save).unlocked).length;

  const head = el('div', 'pg-title-head');
  const host = el('img','pg-welcome');
  host.src = MASTERS.monkey.portrait;
  host.alt = '';
  host.width = host.height = 78;
  head.append(host);
  const titleRow = el('div', 'pg-title-row');
  titleRow.append(
    el('h2', 'pg-heading', 'Meet at the falls'),
    el('span', 'pg-unlock-pill', `${unlockedCount} / ${MASTER_LIST.length} animals`),
  );
  head.append(
    titleRow,
    el(
      'p',
      'pg-lead',
      'Light every sun. Catch the canoe for an extra shot in solo or co-op, or 10,000 points in a duel.',
    ),
  );
  wrap.append(head);

  const cast = el('div', 'pg-cast-strip');
  cast.setAttribute('aria-label', 'Jungle animals');
  MASTER_LIST.forEach((m) => {
    const prog = getUnlockProgress(m.id, save);
    const chip = el('div', `pg-cast-chip${prog.unlocked ? '' : ' is-locked'}`);
    chip.style.setProperty('--pg-seat-color', m.accent);
    chip.title = prog.unlocked ? `${m.name}: ${m.ballName}` : `Locked: ${prog.label}`;
    const img = el('img');
    img.src = m.portrait;
    img.alt = prog.unlocked ? m.name : `Locked ${m.species}`;
    img.width = 48;
    img.height = 48;
    chip.append(img, el('span', 'pg-cast-name', prog.unlocked ? m.name : 'Locked'));
    cast.append(chip);
  });
  const collection = el('details', 'pg-collection');
  collection.append(el('summary', '', 'Your animals and records'),cast);
  wrap.append(collection);

  const grid = el('div', 'pg-mode-grid');
  grid.append(
    btn('Play now with Kiko', 'is-gold', () => handlers.onQuick(false)),
    btn('Daily challenge', 'is-teal', () => handlers.onQuick(true)),
    btn('Choose an animal', 'is-emerald', () => handlers.onMode('roguelike')),
    btn('Local party (2–4P)', 'is-emerald', () => handlers.onMode('local-duel')),
    ...(window.location.protocol === 'file:' ? [] : [btn('Online room (2–4P)', 'is-teal', () => handlers.onOpenOnline())]),
    btn('Party vs AI (2–4P)', 'is-slate', () => handlers.onMode('ai-duel')),
  );
  wrap.append(grid);

  const stats = el('div', 'pg-stats-row');
  stats.append(
    el('span', 'pg-stat', `Best: ${save.bestSoloScore.toLocaleString('en-US')}`),
    el('span', 'pg-stat', `Stage: ${save.highestStage}`),
    el('span', 'pg-stat', `Clinks: ${save.totalClinks}`),
    el('span', 'pg-stat', `Trophies: ${save.trophies.length}/${TROPHIES.length}`),
  );
  collection.append(stats);

  if (save.trophies.length > 0) {
    const shelf = el('div', 'pg-trophy-row');
    for (const t of TROPHIES.filter((tr) => save.trophies.includes(tr.id))) {
      const chip = el('span', 'pg-trophy', `★ ${t.label}`);
      chip.title = t.detail;
      shelf.append(chip);
    }
    collection.append(shelf);
  }

  container.replaceChildren(wrap);
}

export function renderSetupScreen(
  container: HTMLElement,
  save: SaveData,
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
  wrap.append(el('h2', 'pg-heading', isMulti ? 'Party setup (2–4 players)' : 'Choose your animal'));

  if (isMulti) {
    wrap.append(el('p', 'pg-lead', initialMode === 'local-coop'
      ? 'Clear the suns together. A canoe catch earns an extra marble.'
      : 'Seven marbles each. Canoe catches score 10,000. First to two wins takes the match.'));
    const topBar = el('div', 'pg-opts-row');
    const countRow = el('div', 'pg-toggle-row');
    countRow.setAttribute('aria-label', 'Number of players');
    for (const n of [2, 3, 4] as PlayerCount[]) {
      countRow.append(btn(`${n}P`, playerCount === n ? 'is-teal' : 'is-slate', () => handlers.onChangePlayerCount(n)));
    }
    topBar.append(countRow);

    if (initialMode !== 'ai-duel') {
      const subRow = el('div', 'pg-toggle-row');
      subRow.append(
        btn(
          'First to two wins',
          initialMode === 'local-duel' ? 'is-gold' : 'is-slate',
          () => handlers.onChangeMode('local-duel'),
        ),
        btn(
          'Co-op run',
          initialMode === 'local-coop' ? 'is-gold' : 'is-slate',
          () => handlers.onChangeMode('local-coop'),
        ),
      );
      topBar.append(subRow);
    }
    wrap.append(topBar);
  }

  if (!isMulti) {
    const chosenId = masters[0] ?? 'monkey';
    const gallery = el('div', 'pg-animal-gallery');
    for (const m of MASTER_LIST) {
      const prog = getUnlockProgress(m.id, save);
      const selected = chosenId === m.id && prog.unlocked;
      const card = el(
        'button',
        `pg-animal-card${selected ? ' is-selected' : ''}${prog.unlocked ? '' : ' is-locked'}`,
      );
      card.type = 'button';
      card.disabled = !prog.unlocked;
      card.style.setProperty('--pg-seat-color', m.accent);
      card.setAttribute('aria-pressed', selected ? 'true' : 'false');

      const portraitWrap = el('div', 'pg-animal-portrait');
      const img = el('img');
      img.src = m.portrait;
      img.alt = prog.unlocked ? `${m.name}, ${m.species}` : `Locked ${m.species}`;
      img.width = 64;
      img.height = 64;
      portraitWrap.append(img);
      if (!prog.unlocked) portraitWrap.append(el('span', 'pg-lock-badge', 'Locked'));

      const body = el('div', 'pg-animal-body');
      body.append(
        el('strong', '', prog.unlocked ? m.name : m.species),
        el('small', 'pg-animal-orb', prog.unlocked ? m.ballName : prog.label),
      );
      if (!prog.unlocked) {
        const bar = el('div', 'pg-prog-bar');
        const fill = el('span', 'pg-prog-fill');
        fill.style.width = `${prog.pct}%`;
        bar.append(fill);
        body.append(bar);
      }

      card.append(portraitWrap, body);
      card.addEventListener('click', () => handlers.onChangeMaster(0, m.id));
      gallery.append(card);
    }

    const chosen = MASTERS[chosenId];
    const detail = el('div', 'pg-animal-detail');
    detail.append(
      el('strong', '', `${chosen.name} · ${chosen.ballName}`),
      el('span', '', `${chosen.ballDesc} Power: ${chosen.powerName} (${chosen.powerDesc})`),
    );
    wrap.append(gallery, detail);
  } else {
    const unlockedList = MASTER_LIST.filter((m) => getUnlockProgress(m.id, save).unlocked);
    const seatGrid = el('div', `pg-seat-grid pg-seat-grid--${playerCount}`);
    for (let i = 0; i < playerCount; i++) {
      const owner = i as PlayerIndex;
      const seatKind: SeatKind = i === 0 ? 'human' : (seats[i] ?? (initialMode === 'ai-duel' ? 'ai' : 'human'));
      const chosenId = masters[owner] ?? unlockedList[owner % unlockedList.length].id;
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
        const prog = getUnlockProgress(m.id, save);
        const selected = chosenId === m.id;
        const mBtn = el('button', `pg-mini-master${selected ? ' is-selected' : ''}${prog.unlocked ? '' : ' is-locked'}`);
        mBtn.type = 'button';
        mBtn.disabled = !prog.unlocked;
        mBtn.title = prog.unlocked ? `${m.name}: ${m.ballName} · ${m.powerName}` : `Locked: ${prog.label}`;
        mBtn.setAttribute('aria-label', `P${owner + 1} pick ${m.name}`);
        mBtn.setAttribute('aria-pressed', selected ? 'true' : 'false');
        const img = el('img');
        img.src = m.portrait;
        img.alt = m.name;
        img.width = 36;
        img.height = 36;
        mBtn.append(img);
        mBtn.addEventListener('click', () => handlers.onChangeMaster(owner, m.id));
        miniRow.append(mBtn);
      }

      const caption = el('p', 'pg-note-sm pg-seat-caption', `${chosen.name} · ${chosen.ballName} · ${chosen.powerName}`);
      card.append(head, miniRow, caption);
      seatGrid.append(card);
    }
    wrap.append(seatGrid);
  }

  if (isMulti) {
    const controls = ['P1  A / D · Space', 'P2  ← / → · Enter', 'P3  J / L · K', 'P4  V / N · B'];
    const keys = controls.slice(0, playerCount).filter((_, i) => seats[i] !== 'ai');
    wrap.append(el('p', 'pg-note-sm', 'Aim and fire   ' + keys.join('     |     ')));
  }
  const opts = el('div', 'pg-opts-row');
  if (isMulti && initialMode !== 'ai-duel') {
    const rhythmWrap = el('div', 'pg-toggle-row');
    rhythmWrap.append(
      btn('Fire together', rhythm === 'sync' ? 'is-emerald' : 'is-slate', () => handlers.onChangeRhythm('sync')),
      btn('Free fire', rhythm === 'free' ? 'is-emerald' : 'is-slate', () => handlers.onChangeRhythm('free')),
    );
    opts.append(rhythmWrap);
  }
  const seedLabel = el('label', 'pg-seed-label', 'Seed');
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
    btn('Back', 'is-slate', handlers.onBack),
    btn('Play now', 'is-gold', handlers.onStart),
  );
  wrap.append(actions);
  container.replaceChildren(wrap);
}

export interface OnlineLobbyState {
  roomCode: string;
  isHost: boolean;
  assignedSlot: PlayerIndex;
  hostSlot: PlayerIndex;
  status: RoomStatus;
  detail: string;
  mode: GameMode;
  rhythm: ShotRhythm;
  localMaster: MasterId;
  roster: LobbySeatInfo[];
  pingMs: number | null;
  inviteCopied: boolean;
  inRoom: boolean;
}

export function renderLobbyScreen(
  container: HTMLElement,
  save: SaveData,
  state: OnlineLobbyState,
  handlers: {
    onBack: () => void;
    onCreateRoom: () => void;
    onJoinRoom: (code: string) => void;
    onCopyInvite: () => void;
    onSelectMaster: (m: MasterId) => void;
    onSelectMode: (m: GameMode) => void;
    onSelectRhythm: (r: ShotRhythm) => void;
    onToggleAiSeat: (slot: PlayerIndex) => void;
    onStartMatch: () => void;
  },
): void {
  const wrap = el('div', 'pg-sheet pg-sheet--lobby');
  wrap.append(
    el('h2', 'pg-heading', 'Online room (2–4 players)'),
    el('p', 'pg-lead', 'Send a friend the room link. Race to two wins in Duel or clear five stages together in Co-op.'),
  );

  const bar = el('div', 'pg-lobby-bar');
  const codeInput = el('input', 'pg-input pg-input--code');
  codeInput.type = 'text';
  codeInput.maxLength = 4;
  codeInput.value = state.roomCode;
  codeInput.placeholder = 'CODE';
  codeInput.setAttribute('aria-label', '4-letter room code');

  bar.append(
    btn('Create room', 'is-gold', handlers.onCreateRoom),
    codeInput,
    btn('Join room', 'is-teal', () => handlers.onJoinRoom(codeInput.value)),
    btn(state.inviteCopied ? 'Link copied!' : 'Copy link', 'is-slate', handlers.onCopyInvite, undefined, !state.roomCode),
  );
  wrap.append(bar);

  const statusLine = el('div', `pg-status-line is-${state.status}`);
  statusLine.append(
    el('span', 'pg-live-dot'),
    document.createTextNode(`${state.detail}${state.pingMs ? ` · ${state.pingMs}ms` : ''}`),
  );
  wrap.append(statusLine);

  const rosterGrid = el('div', 'pg-roster-grid');
  for (const seat of state.roster) {
    const filled = seat.occupied || seat.isAi;
    const card = el('div', `pg-lobby-seat${filled ? ' is-filled' : ''}`);
    card.style.setProperty('--pg-seat-color', PLAYER_COLORS[seat.slot]);
    const m = MASTERS[seat.master] ?? MASTERS.monkey;
    const img = el('img');
    img.src = m.portrait;
    img.alt = m.name;
    img.width = 42;
    img.height = 42;

    const body = el('div', 'pg-lobby-seat-body');
    const isMe = state.inRoom && seat.slot === state.assignedSlot;
    const isHostSeat = seat.slot === state.hostSlot;
    const roleText = seat.occupied
      ? `P${seat.slot + 1}${isHostSeat ? ' Host' : ''}${isMe ? ' (You)' : ''}${seat.pingMs ? ` · ${seat.pingMs}ms` : ''}`
      : seat.isAi
        ? `P${seat.slot + 1} CPU`
        : `P${seat.slot + 1} Open`;
    body.append(el('strong', '', roleText), el('small', '', filled ? `${m.name} · ${m.ballName}` : 'Waiting for player…'));
    card.append(seatDot(seat.slot), img, body);

    if (state.inRoom && state.isHost && !seat.occupied) {
      const cpuBtn = el('button', `pg-mini-toggle${seat.isAi ? ' is-ai' : ''}`, seat.isAi ? 'Remove' : '+ CPU');
      cpuBtn.type = 'button';
      cpuBtn.addEventListener('click', () => handlers.onToggleAiSeat(seat.slot));
      card.append(cpuBtn);
    }
    rosterGrid.append(card);
  }
  wrap.append(rosterGrid);

  const pickRow = el('div', 'pg-opts-row');
  const masterRow = el('div', 'pg-mini-masters pg-lobby-animals');
  for (const m of MASTER_LIST) {
    const prog = getUnlockProgress(m.id, save);
    const mBtn = el(
      'button',
      `pg-mini-master${state.localMaster === m.id ? ' is-selected' : ''}${prog.unlocked ? '' : ' is-locked'}`,
    );
    mBtn.type = 'button';
    mBtn.disabled = !prog.unlocked;
    mBtn.title = prog.unlocked ? `${m.name}: ${m.ballName}` : `Locked: ${prog.label}`;
    const img = el('img');
    img.src = m.portrait;
    img.alt = m.name;
    img.width = 36;
    img.height = 36;
    mBtn.append(img);
    mBtn.addEventListener('click', () => handlers.onSelectMaster(m.id));
    masterRow.append(mBtn);
  }
  pickRow.append(masterRow);

  if (state.isHost) {
    const modeRow = el('div', 'pg-toggle-row');
    modeRow.append(
      btn('Duel', state.mode === 'online-duel' ? 'is-gold' : 'is-slate', () => handlers.onSelectMode('online-duel')),
      btn('Co-op', state.mode === 'online-coop' ? 'is-gold' : 'is-slate', () => handlers.onSelectMode('online-coop')),
      btn('Sync', state.rhythm === 'sync' ? 'is-emerald' : 'is-slate', () => handlers.onSelectRhythm('sync')),
      btn('Free', state.rhythm === 'free' ? 'is-emerald' : 'is-slate', () => handlers.onSelectRhythm('free')),
    );
    pickRow.append(modeRow);
  }
  wrap.append(pickRow);

  const activeCount = state.roster.filter((s) => s.occupied || s.isAi).length;
  const actions = el('div', 'pg-actions-row');
  actions.append(btn('Back', 'is-slate', handlers.onBack));
  if (state.inRoom && state.isHost) {
    actions.append(
      btn(
        `Start match (${activeCount}/4)`,
        'is-gold',
        handlers.onStartMatch,
        undefined,
        activeCount < 2,
      ),
    );
  } else if (state.inRoom && state.status === 'connected') {
    actions.append(el('span', 'pg-stat', `Seated at P${state.assignedSlot + 1}. Waiting for Host to launch…`));
  }
  wrap.append(actions);
  container.replaceChildren(wrap);
}

export function renderMapScreen(
  container: HTMLElement,
  run: RunState,
  build: (run: RunState, opt: BoardOption) => BoardSpec,
  onPick: (opt: BoardOption) => void,
): void {
  const wrap = el('div', 'pg-sheet');
  wrap.append(
    el('h2', 'pg-heading', `Stage ${run.stage}${run.endless ? ' (Endless)' : ` of ${run.maxStages}`}`),
    el('p', 'pg-lead', run.mapChoices.length === 1 ? 'Temple boss ahead. Good luck!' : 'Choose your next jungle clearing.'),
  );
  const grid = el('div', 'pg-map-grid');
  for (const opt of run.mapChoices) {
    const card = el('button', `pg-map-card${opt.isBoss ? ' is-boss' : ''}`);
    card.type = 'button';
    const img = el('img');
    img.src = opt.artDisc;
    img.alt = opt.name;
    img.width = 400;
    img.height = 310;
    const preview = el('span','pg-mini-board');
    const field = el('canvas');
    field.width = 800;
    field.height = 620;
    field.setAttribute('aria-hidden','true');
    const spec = build(run,opt);
    const ctx = field.getContext('2d');
    if (ctx) {
      for (const peg of spec.pegs) {
        ctx.save();
        ctx.translate(peg.x,peg.y);
        ctx.rotate(peg.angle);
        ctx.fillStyle = ({orange:'#ff9e39', blue:'#3fe0cc', green:'#94ff74', star:'#ffe585', purple:'#d593ff'})[peg.kind];
        ctx.lineWidth = 3;
        ctx.strokeStyle = peg.kind === 'orange' ? '#ffed9c' : '#073b3e';
        ctx.beginPath();
        ctx.roundRect(-peg.halfLen-peg.r,-peg.r,2*(peg.halfLen+peg.r),2*peg.r,peg.r);
        ctx.fill(); ctx.stroke();
        ctx.restore();
      }
    }
    preview.append(img,field);
    const body = el('span', 'pg-map-body');
    body.append(
      el('strong', '', `${opt.isBoss ? 'Boss: ' : ''}${opt.name}`),
      el('span', '', opt.subtitle),
      el('small', '', `Twists: ${opt.twists.map((t) => t.label).join(', ') || 'Classic'} · Reward: ${opt.beanReward} seeds`),
    );
    card.append(preview, body);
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
    heading.append(seatDot(activeOwner), document.createTextNode(` P${activeOwner + 1} (${MASTERS[run.masters[activeOwner]].name}): pick a relic`));
  } else {
    heading.textContent = 'Choose a temple relic';
  }
  wrap.append(heading, el('p', 'pg-lead', 'Stack powers to transform the next clearing.'));

  const grid = el('div', 'pg-relic-grid');
  for (const id of run.draftOffers[activeOwner] ?? []) {
    const r = RELICS[id];
    const card = el('button', 'pg-relic-card');
    card.type = 'button';
    card.append(el('strong', '', r.name), el('small', 'pg-origin', r.origin), el('span', '', r.short));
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
    el('h2', 'pg-heading', 'Jungle shrine'),
    el('p', 'pg-lead', `Golden seeds: ${run.beans}. Trade seeds for blessings before entering the next clearing.`),
  );

  const grid = el('div', 'pg-relic-grid');
  for (const item of run.shopItems) {
    const card = el('button', `pg-relic-card${item.purchased ? ' is-bought' : ''}`);
    card.type = 'button';
    card.disabled = item.purchased || run.beans < item.cost;
    card.append(
      el('strong', '', item.label),
      el('span', '', item.detail),
      el('small', 'pg-origin', item.purchased ? 'Claimed' : `${item.cost} seeds`),
    );
    card.addEventListener('click', () => handlers.onBuy(item.id));
    grid.append(card);
  }
  wrap.append(grid);
  const actions = el('div', 'pg-actions-row');
  actions.append(btn('Next clearing', 'is-gold', handlers.onContinue));
  wrap.append(actions);
  container.replaceChildren(wrap);
}

export function renderStageResultScreen(
  container: HTMLElement,
  run: RunState,
  newlyUnlocked: readonly MasterId[],
  onNext: () => void,
  onMenu: () => void,
): void {
  const res = run.lastStageClear;
  const isMulti = run.mode !== 'roguelike';
  const wrap = el('div', 'pg-sheet');
  const title = res?.winner === 'draw'
    ? 'Tie clearing!'
    : isMulti && typeof res?.winner === 'number'
      ? `P${res.winner + 1} (${MASTERS[run.masters[res.winner]].name}) wins the clearing!`
      : res?.fullClear
        ? 'Spotless temple clear!'
        : 'Clearing conquered!';
  wrap.append(el('h2', 'pg-heading', title));

  const unlockBanner = buildUnlockBanner(newlyUnlocked);
  if (unlockBanner) wrap.append(unlockBanner);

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
    stats.append(el('span', 'pg-stat', `Style shots: ${res.styleCount}`), el('span', 'pg-stat', `+${res.beansEarned} seeds`));
    if (res.ace) stats.append(el('span', 'pg-trophy', '★ Ace Score'));
    if (res.fullClear) stats.append(el('span', 'pg-trophy', '★ Full Clear'));
    wrap.append(stats);
  }

  const actions = el('div', 'pg-actions-row');
  actions.append(btn('Menu', 'is-slate', onMenu), btn('Continue', 'is-gold', onNext));
  wrap.append(actions);
  container.replaceChildren(wrap);
}

export function renderEndScreen(
  container: HTMLElement,
  run: RunState,
  newlyUnlocked: readonly MasterId[],
  isVictory: boolean,
  isMatch: boolean,
  handlers: {
    daily: boolean;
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
  const heading = handlers.daily ? (isVictory ? 'Daily cleared!' : 'Daily score') : isMatch
    ? `P${champ + 1} (${MASTERS[run.masters[champ]].name}) wins the party!`
    : isVictory
      ? 'Sun God Sanctuary beaten!'
      : 'Out of orbs';
  wrap.append(el('h2', 'pg-heading', heading));

  const unlockBanner = buildUnlockBanner(newlyUnlocked);
  if (unlockBanner) wrap.append(unlockBanner);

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
  stats.append(el('span', 'pg-stat', `Stage reached: ${run.stage}`), el('span', 'pg-stat', `Mid-air clinks: ${run.totalClinks}`));
  wrap.append(stats);

  const actions = el('div', 'pg-actions-row');
  if (isVictory && !isMatch && !handlers.daily) {
    actions.append(btn('Keep going (Endless)', 'is-emerald', handlers.onContinueEndless));
  }
  actions.append(
    btn(isMatch ? 'Rematch' : 'Play again', 'is-gold', handlers.onRematch),
    btn('Title', 'is-slate', handlers.onMenu),
  );
  wrap.append(actions);
  container.replaceChildren(wrap);
}
