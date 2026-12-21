import { playPaperFlick } from '../foley';

interface LattePourDesign {
  name: string;
  path: string;
  caption: string;
  pipNote: string;
}

interface SnoopyThumbItem {
  thumbnail: string;
  alt: string;
  index: number;
  displayNumber?: number;
}

const LATTE_POURS: readonly LattePourDesign[] = [
  {
    name: 'Rosetta',
    path: 'M90 66c12-8 32-8 44 0-13 6-31 6-44 0Zm8 0c7-4 21-4 28 0-8 4-20 4-28 0Zm14-9v18',
    caption: 'Rosetta pour · ceramic & crema rituals.',
    pipNote: 'Fresh rosetta on the bench. Espresso machine is warm and Scout is hoping for crumbs.',
  },
  {
    name: 'Heart',
    path: 'M112 74c-16-4-20-12-10-14 5-1 10 2 10 5 0-3 5-6 10-5 10 2 6 10-10 14Z',
    caption: 'Monk’s head heart · steamed milk & steady hands.',
    pipNote: 'Monk’s head heart—clean crema contrast. Theo barely blinked from the warm router.',
  },
  {
    name: 'Tulip',
    path: 'M112 58c-14 1-16 10 0 15 16-5 14-14 0-15Zm-8 4c-5 3-3 7 8 9 11-2 13-6 8-9m-8-4v15',
    caption: 'Three-tier tulip · morning pour at the bench.',
    pipNote: 'Three-tier tulip! Next stop is the full barista pour bench inside Coffee.',
  },
  {
    name: 'Snoopy',
    path: 'M96 67c0-5 8-8 16-7 6 1 11 3 11 6 0 3-5 5-11 5-6 0-16-1-16-4Zm19-5c4-1 7 1 6 4m-13-2a1.3 1.3 0 1 0 0 .1Zm-10 2c-3 1-5 3-2 5',
    caption: 'Snoopy foam doodle · Scout approves from the floor.',
    pipNote: 'A tiny Snoopy in the foam! Even Scout gave that pour a tail wag.',
  },
];

const ARTIFACT_DISPATCHES: Record<string, string> = {
  coffee: 'Ceramic cup’s warm—hit Re-pour or step into the Coffee gallery for the fluid espresso bench.',
  pokemon: 'Tilt the sleeve to catch the Breckenridge sun. Real binder pages and pulls live in Pokémon.',
  art: 'Scrub right across the sketchbook page to flip through Tom’s Daily Snoopy ink studies.',
  archive: 'Ten years of tweets (2008–2018) mapped onto a Bortle-3 star dial. Spin into the archive.',
};

const PIP_POKE_LINES: readonly string[] = [
  'Scout’s guarding the porch and Theo’s supervising from the warm power brick.',
  'Pip’s Lab is humming—there’s a whole workshop of interactive toys down the hall.',
  'Try opening Tools and dragging the Time of day slider to watch the room shadows shift.',
  'Everything on this desk opens into a real room. Pick up whatever catches the light.',
  'Bortle-3 skies out here in Breckenridge mean the Milky Way shows up right on cue after dusk.',
];

let cleanupController: AbortController | null = null;
let swirlTimer = 0;
let waveTimer = 0;
let swapHookBound = false;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function teardownSunroomWorkbench(): void {
  if (swirlTimer) {
    window.clearTimeout(swirlTimer);
    swirlTimer = 0;
  }
  if (waveTimer) {
    window.clearTimeout(waveTimer);
    waveTimer = 0;
  }
  if (cleanupController) {
    cleanupController.abort();
    cleanupController = null;
  }
}

export function initSunroomWorkbench(): void {
  teardownSunroomWorkbench();

  const rootEl = document.querySelector<HTMLElement>('[data-sunroom-workbench]');
  if (!rootEl) return;
  const root: HTMLElement = rootEl;

  if (!swapHookBound) {
    swapHookBound = true;
    document.addEventListener('astro:before-swap', () => {
      teardownSunroomWorkbench();
    });
  }

  cleanupController = new AbortController();
  const { signal } = cleanupController;

  // --- Reactive Pip Helper ---
  const pipBubble = root.querySelector<HTMLElement>('[data-pip-bubble]');
  const pipBtn = root.querySelector<HTMLButtonElement>('[data-pip-poke]');
  let pipPokeIdx = 0;

  function sayPip(text: string): void {
    if (pipBubble) {
      pipBubble.textContent = text;
    }
  }

  function wavePip(): void {
    if (!pipBtn || prefersReducedMotion()) return;
    pipBtn.classList.remove('is-waving');
    void pipBtn.offsetWidth;
    pipBtn.classList.add('is-waving');
    if (waveTimer) window.clearTimeout(waveTimer);
    waveTimer = window.setTimeout(() => {
      pipBtn.classList.remove('is-waving');
    }, 900);
  }

  if (pipBtn) {
    pipBtn.addEventListener('click', () => {
      sayPip(PIP_POKE_LINES[pipPokeIdx % PIP_POKE_LINES.length]);
      pipPokeIdx += 1;
      wavePip();
    }, { signal });
  }

  root.querySelectorAll<HTMLElement>('[data-workbench-artifact]').forEach((card) => {
    const key = card.dataset.workbenchArtifact ?? '';
    const line = ARTIFACT_DISPATCHES[key];
    if (!line) return;
    card.addEventListener('pointerenter', () => sayPip(line), { signal });
    card.addEventListener('focusin', () => sayPip(line), { signal });
  });

  // --- 1. Artifact 01: Interactive Latte Pour ---
  const pourTriggers = Array.from(root.querySelectorAll<HTMLElement>('[data-latte-pour]'));
  const foamPath = root.querySelector<SVGPathElement>('[data-latte-foam]');
  const cupSvg = root.querySelector<SVGSVGElement>('[data-latte-cup]');
  const designLabel = root.querySelector<HTMLElement>('[data-latte-design]');
  const coffeeCaption = root.querySelector<HTMLElement>('[data-latte-caption]');

  if (pourTriggers.length > 0 && foamPath) {
    let pourIdx = 0;
    const triggerPour = (event: Event) => {
      event.preventDefault();
      pourIdx = (pourIdx + 1) % LATTE_POURS.length;
      const next = LATTE_POURS[pourIdx];
      foamPath.setAttribute('d', next.path);
      if (designLabel) designLabel.textContent = next.name;
      if (coffeeCaption) coffeeCaption.textContent = next.caption;
      if (cupSvg && !prefersReducedMotion()) {
        cupSvg.classList.remove('is-swirling');
        void cupSvg.getBoundingClientRect();
        cupSvg.classList.add('is-swirling');
        if (swirlTimer) window.clearTimeout(swirlTimer);
        swirlTimer = window.setTimeout(() => {
          cupSvg.classList.remove('is-swirling');
        }, 460);
      }
      sayPip(next.pipNote);
    };

    for (const el of pourTriggers) {
      el.addEventListener('click', triggerPour, { signal });
      if (el.tagName.toLowerCase() === 'svg') {
        el.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') triggerPour(e);
        }, { signal });
      }
    }
  }

  // --- 2. Artifact 02: Sun-Lit Holo Pokémon Card ---
  const holoCardHost = root.querySelector<HTMLElement>('[data-holo-card]');
  const holoCardSurface = root.querySelector<HTMLElement>('[data-holo-surface]');
  if (
    holoCardHost
    && holoCardSurface
    && window.matchMedia('(pointer: fine)').matches
  ) {
    holoCardHost.addEventListener('pointermove', (event) => {
      if (prefersReducedMotion()) return;
      const rect = holoCardHost.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
      const rx = ((0.5 - ny) * 14).toFixed(2);
      const ry = ((nx - 0.5) * 16).toFixed(2);
      holoCardSurface.style.setProperty('--rx', `${rx}deg`);
      holoCardSurface.style.setProperty('--ry', `${ry}deg`);
      holoCardSurface.style.setProperty('--gx', `${(nx * 100).toFixed(1)}%`);
      holoCardSurface.style.setProperty('--gy', `${(ny * 100).toFixed(1)}%`);
    }, { signal });

    holoCardHost.addEventListener('pointerleave', () => {
      holoCardSurface.style.setProperty('--rx', '0deg');
      holoCardSurface.style.setProperty('--ry', '0deg');
      holoCardSurface.style.setProperty('--gx', '50%');
      holoCardSurface.style.setProperty('--gy', '50%');
    }, { signal });
  }

  // --- 3. Artifact 03: Scrubbable Daily Snoopy Sketchbook ---
  const snoopyStage = root.querySelector<HTMLElement>('[data-snoopy-stage]');
  const snoopyImg = root.querySelector<HTMLImageElement>('[data-snoopy-img]');
  const snoopyCounter = root.querySelector<HTMLElement>('[data-snoopy-counter]');
  const snoopyPrev = root.querySelector<HTMLButtonElement>('[data-snoopy-prev]');
  const snoopyNext = root.querySelector<HTMLButtonElement>('[data-snoopy-next]');

  if (snoopyStage && snoopyImg) {
    let thumbs: SnoopyThumbItem[] = [];
    try {
      const parsed = JSON.parse(snoopyStage.dataset.snoopyThumbs ?? '[]');
      if (Array.isArray(parsed)) thumbs = parsed;
    } catch {
      thumbs = [];
    }

    const total = Number(snoopyStage.dataset.snoopyTotal || thumbs.length || 0);
    if (thumbs.length > 0) {
      let currentIdx = thumbs.length - 1;
      let isDragging = false;
      let lastScrubTime = 0;

      const preloadIndex = (idx: number) => {
        const item = thumbs[(idx + thumbs.length) % thumbs.length];
        if (!item?.thumbnail) return;
        const img = new Image();
        img.src = item.thumbnail;
      };

      const setFrame = (nextIdx: number, velocity = 1, withSound = true) => {
        const wrapped = ((nextIdx % thumbs.length) + thumbs.length) % thumbs.length;
        if (wrapped === currentIdx && withSound) return;
        currentIdx = wrapped;
        const item = thumbs[currentIdx];
        if (!item) return;
        snoopyImg.src = item.thumbnail;
        snoopyImg.alt = item.alt;
        if (snoopyCounter) {
          const num = item.displayNumber ?? item.index;
          snoopyCounter.textContent = `No. ${String(num).padStart(2, '0')} / ${total}`;
        }
        preloadIndex(currentIdx - 1);
        preloadIndex(currentIdx + 1);
        if (withSound) {
          playPaperFlick(velocity);
        }
      };

      if (snoopyPrev) {
        snoopyPrev.addEventListener('click', (event) => {
          event.preventDefault();
          event.stopPropagation();
          setFrame(currentIdx - 1, 1.0, true);
        }, { signal });
      }

      if (snoopyNext) {
        snoopyNext.addEventListener('click', (event) => {
          event.preventDefault();
          event.stopPropagation();
          setFrame(currentIdx + 1, 1.0, true);
        }, { signal });
      }

      const scrubFromPointer = (clientX: number) => {
        const rect = snoopyStage.getBoundingClientRect();
        if (rect.width <= 0) return;
        const ratio = Math.max(0, Math.min(0.9999, (clientX - rect.left) / rect.width));
        const targetIdx = Math.floor(ratio * thumbs.length);
        if (targetIdx !== currentIdx) {
          const now = performance.now();
          const dt = Math.max(16, now - lastScrubTime);
          lastScrubTime = now;
          const velocity = Math.max(0.6, Math.min(2.2, 60 / dt));
          setFrame(targetIdx, velocity, true);
        }
      };

      snoopyStage.addEventListener('pointerdown', (event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        if ((event.target as Element)?.closest('button')) return;
        isDragging = true;
        scrubFromPointer(event.clientX);
      }, { signal });

      snoopyStage.addEventListener('pointermove', (event) => {
        if ((event.target as Element)?.closest('button')) return;
        if (event.pointerType === 'mouse' || isDragging) {
          scrubFromPointer(event.clientX);
        }
      }, { signal });

      window.addEventListener('pointerup', () => {
        isDragging = false;
      }, { signal });
      window.addEventListener('pointercancel', () => {
        isDragging = false;
      }, { signal });
    }
  }
}
