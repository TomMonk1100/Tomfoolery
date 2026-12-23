import { COZY_RANKS, isShellUnlocked, nextLevelInfo } from '../sim/progression';
import { WISHES, type WishId } from '../sim/wishes';
import { ALL_MOTIFS } from '../sim/drawer';
import { SHELL_ORDER } from '../room/catalog';
import type { PorchlightState } from '../sim/types';
import { button, el, redraw, type Child } from './kit';

export interface ProgressHooks {
  claimGoal(goalId: WishId): void | Promise<void>;
  goToGoal(button: 'eat' | 'play' | 'clothes' | 'decorate' | 'memes' | 'work' | 'nap'): void;
}

export interface ProgressHandle {
  update(state: PorchlightState): void;
}

/** Progression panel: Cozy Rank crest, Today's Little List, stamp book, and rank roadmap. */
export function mountProgress(
  host: HTMLElement,
  initialState: PorchlightState,
  hooks: ProgressHooks,
): ProgressHandle {
  let state = initialState;
  let key = '';

  function renderCrest(current: PorchlightState): Child {
    const { progression } = current.home.life;
    const info = nextLevelInfo(progression.xp);
    const pct = Math.max(0, Math.min(100, Math.round(info.progress * 100)));
    const xpReadout = info.nextRank
      ? `${info.xpIntoLevel} / ${info.xpNeededForNext} XP`
      : 'Max Rank';

    const fill = el('i');
    fill.style.width = `${pct}%`;

    const bar = el(
      'div',
      {
        className: 'pl-prog-bar',
        role: 'progressbar',
        aria: {
          label: 'Rank progress',
          valuemin: '0',
          valuemax: '100',
          valuenow: String(pct),
        },
      },
      fill,
    );

    return el(
      'section',
      { className: 'pl-prog-crest', aria: { label: 'Cozy Rank' } },
      el(
        'div',
        { className: 'pl-row pl-prog-crest-head' },
        el('span', { className: 'pl-prog-lv' }, `Lv ${info.level}`),
        el('strong', { className: 'pl-prog-title' }, info.rank.title),
        el('span', { className: 'pl-note pl-prog-xp' }, xpReadout),
      ),
      bar,
      info.nextRank
        ? el(
            'p',
            { className: 'pl-note pl-prog-next' },
            el('strong', {}, 'Next unlock: '),
            info.nextRank.unlocks.join(' · '),
          )
        : el(
            'p',
            { className: 'pl-note pl-prog-next' },
            'Every neighborhood rank unlocked.',
          ),
    );
  }

  function renderGoals(current: PorchlightState): Child {
    const { activeGoals, readyGoals } = current.home.life;
    const items = activeGoals
      .map((goalId): Child => {
        const def = WISHES[goalId];
        if (!def) return null;
        const ready = readyGoals.includes(goalId);
        const action = ready
          ? button(
              `Claim +${def.coins}`,
              'pl-btn pl-btn-primary pl-btn-small pl-prog-claim',
              () => void hooks.claimGoal(goalId),
              `Claim ${def.ask} (+${def.coins} coins)`,
            )
          : button(
              'Go',
              'pl-btn pl-btn-small pl-prog-go',
              () => hooks.goToGoal(def.button),
              `Go to ${def.ask}`,
            );

        return el(
          'div',
          {
            className: `pl-row pl-prog-goal${ready ? ' pl-prog-goal-ready' : ''}`,
          },
          el(
            'div',
            { className: 'pl-prog-goal-info' },
            el('span', { className: 'pl-prog-goal-ask' }, def.ask),
            el(
              'div',
              { className: 'pl-row pl-prog-chips' },
              el('span', { className: 'pl-prog-chip' }, `+${def.coins} coins`),
              el('span', { className: 'pl-prog-chip' }, `+${def.xp} XP`),
            ),
          ),
          action,
        );
      })
      .filter((c): c is Node => Boolean(c));

    return el(
      'section',
      { className: 'pl-prog-section', aria: { label: "Today's Little List" } },
      el('h3', { className: 'pl-prog-heading' }, "Today's Little List"),
      items.length > 0
        ? el('div', { className: 'pl-prog-goals' }, ...items)
        : el('p', { className: 'pl-note' }, 'All caught up for now.'),
    );
  }

  function renderStampBook(current: PorchlightState): Child {
    const { home, history } = current;
    const { drawer, inventory, life } = home;
    const info = nextLevelInfo(life.progression.xp);
    const level = Math.max(info.level, life.progression.level);
    const unlockedShellsCount = SHELL_ORDER.filter((id) =>
      isShellUnlocked(current, id),
    ).length;

    const stamps: readonly { label: string; value: string; earned: boolean }[] = [
      {
        label: 'Prints',
        value: `${drawer.unlockedMotifs.length} / ${ALL_MOTIFS.length}`,
        earned: drawer.unlockedMotifs.length > 0,
      },
      {
        label: 'Homes',
        value: `${unlockedShellsCount} / ${SHELL_ORDER.length}`,
        earned: unlockedShellsCount > 1,
      },
      {
        label: 'Furniture',
        value: `${inventory.length} owned`,
        earned: inventory.length > 0,
      },
      {
        label: 'Loaves',
        value: `${history.savedLoaves.length} baked`,
        earned: history.savedLoaves.length > 0,
      },
      {
        label: 'Tunes',
        value: `${life.tunes.length} saved`,
        earned: life.tunes.length > 0,
      },
      {
        label: 'Blooms',
        value: `${life.garden.blooms.length} harvested`,
        earned: life.garden.blooms.length > 0,
      },
      {
        label: 'Porch Light',
        value: life.porchLight.unlocked
          ? 'Lit'
          : `${life.porchLight.displayedCreationsCount}/3`,
        earned: life.porchLight.unlocked,
      },
      {
        label: 'Companion',
        value: `Bond ${life.pet.bond}`,
        earned: life.pet.bond > 0,
      },
    ];

    return el(
      'section',
      { className: 'pl-prog-section', aria: { label: 'Collection Stamp Book' } },
      el('h3', { className: 'pl-prog-heading' }, 'Collection Stamp Book'),
      el(
        'div',
        { className: 'pl-prog-stamps' },
        ...stamps.map((stamp) =>
          el(
            'div',
            {
              className: `pl-prog-stamp${stamp.earned ? ' pl-prog-stamp-earned' : ''}`,
            },
            el('span', { className: 'pl-prog-stamp-label' }, stamp.label),
            el('strong', { className: 'pl-prog-stamp-value' }, stamp.value),
          ),
        ),
      ),
    );
  }

  function renderRoadmap(current: PorchlightState): Child {
    const { progression } = current.home.life;
    const info = nextLevelInfo(progression.xp);
    const level = Math.max(info.level, progression.level);

    return el(
      'section',
      { className: 'pl-prog-section', aria: { label: 'Rank Roadmap' } },
      el('h3', { className: 'pl-prog-heading' }, 'Rank Roadmap'),
      el(
        'ol',
        { className: 'pl-prog-roadmap' },
        ...COZY_RANKS.map((rank) => {
          const reached = level >= rank.level;
          const isCurrent = level === rank.level;
          return el(
            'li',
            {
              className: `pl-prog-rank${reached ? ' pl-prog-rank-reached' : ''}${isCurrent ? ' pl-prog-rank-current' : ''}`,
            },
            el(
              'span',
              { className: 'pl-prog-rank-badge', aria: { hidden: 'true' } },
              reached ? '✓' : `Lv ${rank.level}`,
            ),
            el(
              'div',
              { className: 'pl-prog-rank-body' },
              el(
                'div',
                { className: 'pl-row pl-prog-rank-title-row' },
                el(
                  'strong',
                  {},
                  reached ? `Lv ${rank.level} · ${rank.title}` : rank.title,
                ),
              ),
              el(
                'span',
                { className: 'pl-note pl-prog-rank-unlocks' },
                rank.unlocks.join(' · '),
              ),
            ),
          );
        }),
      ),
    );
  }

  function render(force = false) {
    const { home, history } = state;
    const { life } = home;
    const nextKey = JSON.stringify([
      life.progression.xp,
      life.progression.level,
      life.activeGoals,
      life.readyGoals,
      home.drawer.unlockedMotifs.length,
      home.inventory.length,
      history.savedLoaves.length,
      life.tunes.length,
      life.garden.blooms.length,
      life.porchLight.unlocked,
      life.porchLight.displayedCreationsCount,
      life.pet.bond,
    ]);
    if (!force && nextKey === key) return;
    key = nextKey;

    redraw(host, [
      el(
        'div',
        { className: 'pl-prog' },
        renderCrest(state),
        renderGoals(state),
        renderStampBook(state),
        renderRoadmap(state),
      ),
    ]);
  }

  render(true);

  return {
    update(next: PorchlightState) {
      state = next;
      render();
    },
  };
}
