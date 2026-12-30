import { solarStudyRange } from './solar-study';
/**
 * DOM UI Controller binding `<SkyWindow />` (`inline` theater + `/sky/` standalone)
 * to `SkyWindowEngine` (v2).
 *
 * Guarantees:
 * - Controls stay hidden until a deliberate tap or keyboard command
 * - Fixed illustrated scenes can be selected from the dock
 * - Opaque theater / standalone suspends `atmosphere.ts` via ref-counted `suspendAtmosphereCanvas`
 * - Zero `tomfoolery:sky-pick` mutation on Preview / Light Study / Reset
 * - Full keyboard focus trap inside expanded dialog & clean `astro:before-swap` teardown
 */

import { getCurrentSolarState, suspendAtmosphereCanvas } from '../../atmosphere';
import { passVisibilityLabel } from '../../sky/satellites';
import { formatLocalTime, getZoneWallParts, BRECKENRIDGE_TZ } from '../../sky/observer';
import { skyDate } from '../../sky/visitor-clock';
import { formatWmoLabel } from '../../sky/weather-client';
import { FIELD_NOTES } from './events';
import { SkyWindowEngine, type SkyEngineUiSnapshot } from './engine-v2';
import type { QualityTier } from './scheduler';
import { anchorsForView, type SceneViewId } from './landmarks';
import type { TravelMode } from './windows';

const VIEW_LABELS: Record<SceneViewId, string> = {
  ranch: 'Ranch',
  homestead: 'Homestead',
  town: 'Downtown',
  'bridge-study': 'Hubbard Creek',
};

const mountedRoots = new WeakMap<HTMLElement, () => void>();
const engines = new WeakMap<HTMLElement, SkyWindowEngine>();

/** The engine behind a mounted window, for a page that is built around it. */
export function skyEngineOf(root: HTMLElement): SkyWindowEngine | undefined {
  return engines.get(root);
}

export function initAllSkyWindows(): void {
  document.querySelectorAll<HTMLElement>('[data-sky-v2-root]').forEach((root) => {
    if (mountedRoots.has(root)) return;
    const cleanup = mountSkyWindow(root);
    mountedRoots.set(root, cleanup);
  });
}

function mountSkyWindow(root: HTMLElement): () => void {
  const host = root.querySelector<HTMLElement>('[data-sky-stage]');
  const glCanvas = root.querySelector<HTMLCanvasElement>('[data-sky-gl-v2]');
  const livingCanvas = root.querySelector<HTMLCanvasElement>('[data-sky-living-v2]');
  const posterImg = root.querySelector<HTMLImageElement>('[data-sky-poster-v2]');
  if (!host || !glCanvas || !livingCanvas) return () => {};

  const variant = root.dataset.skyVariant === 'standalone' ? 'standalone' : 'inline';
  const ac = new AbortController();
  const { signal } = ac;

  let isExpanded = variant === 'standalone';
  let isSettleIn = false;
  let controlsRevealed = true;
  let settleDisplayMode: 'view' | 'clock' | 'clock-next' = 'view';
  try {
    const savedMode = localStorage.getItem('sky-window-quiet-clock');
    if (savedMode === 'clock' || savedMode === 'clock-next') settleDisplayMode = savedMode;
  } catch { /* Storage can be unavailable. */ }
  let activeDrawer: 'tonight' | 'notes' | 'settings' | null = null;
  let wakeLockSentinel: WakeLockSentinel | null = null;
  let wakePending = false;
  let atmosphereSuspended = false;

  const setAtmosphereSuspended = (next: boolean) => {
    if (atmosphereSuspended === next) return;
    atmosphereSuspended = next;
    suspendAtmosphereCanvas(next);
  };
  if (variant === 'standalone') setAtmosphereSuspended(true);

  // Element refs
  const q = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel);
  const chromeEl = q('.sky-v2__chrome');
  const toolsPanel = q('[data-sky-tools-panel]');
  const toolsToggle = q<HTMLButtonElement>('[data-sky-tools-toggle]');
  const toolsClose = q<HTMLButtonElement>('[data-sky-tools-close]');
  const clockEl = q('[data-sky-clock]');
  const weatherEl = q('[data-sky-weather]');
  const statusLine = q('[data-sky-status-line]');
  const statusSub = q('[data-sky-status-sub]');
  const settleOverlay = q('[data-sky-settle-overlay]');
  const settleClock = q('[data-sky-settle-clock]');
  const settleNext = q('[data-sky-settle-next]');
  const scrubInput = q<HTMLInputElement>('[data-sky-minute-range]');
  const scrubReadout = q('[data-sky-minute-readout]');
  const liveBtn = q('[data-sky-return-live]');
  const lookUpBtn = q<HTMLButtonElement>('[data-sky-lookup-btn]');
  const pathsBtn = q<HTMLButtonElement>('[data-sky-paths-btn]');
  const polarisBtn = q<HTMLButtonElement>('[data-sky-polaris-btn]');
  const pauseBtn = q<HTMLButtonElement>('[data-sky-pause-btn]');
  const expandBtn = q<HTMLButtonElement>('[data-sky-expand-btn]');
  const settleBtn = q<HTMLButtonElement>('[data-sky-settle-btn]');
  const fsBtn = q<HTMLButtonElement>('[data-sky-fullscreen-btn]');
  const audioBtn = q<HTMLButtonElement>('[data-sky-audio-btn]');
  const wakeBtn = q<HTMLButtonElement>('[data-sky-wake-btn]');
  const chairBtn = q<HTMLButtonElement>('[data-sky-chair-btn]');
  const forgetChairBtn = q<HTMLButtonElement>('[data-sky-forget-chair-btn]');
  const postcardBtn = q<HTMLButtonElement>('[data-sky-postcard-btn]');
  const hoverChipEl = q('[data-sky-hover-chip]');
  const toastEl = q('[data-sky-toast]');
  const wxSummaryEl = q('[data-sky-wx-summary]');
  const wxAgeEl = q('[data-sky-wx-age]');
  const wxGridEl = q('[data-sky-wx-grid]');
  const issListEl = q('[data-sky-iss-list]');
  const issSourceEl = q('[data-sky-iss-source]');
  const planetListEl = q('[data-sky-planet-list]');
  const notesListEl = q('[data-sky-notes-list]');
  const qualitySel = q<HTMLSelectElement>('[data-sky-quality-select]');
  const settleModeSel = q<HTMLSelectElement>('[data-sky-settle-mode]');
  const backdrop = root.querySelector<HTMLElement>('[data-sky-modal-backdrop]');
  const viewButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-sky-view-btn]'));
  const travelButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-sky-travel]'));

  // Populate static Field Notes drawer (zero popups — calm still study index!)
  let toastTimer: number | null = null;
  const showToast = (msg: string, allowInQuiet = false, durationMs = 3400) => {
    if (!toastEl || (!controlsRevealed && !allowInQuiet)) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.hidden = true;
    }, durationMs);
  };

  let engine: SkyWindowEngine;

  const populateFieldNotes = () => {
    if (!notesListEl) return;
    notesListEl.replaceChildren();
    const frag = document.createDocumentFragment();
    for (const note of FIELD_NOTES) {
      const li = document.createElement('li');
      li.className = 'sky-v2__note-item';
      const title = document.createElement('strong');
      title.textContent = note.title;
      const cap = document.createElement('p');
      const view = (Object.keys(VIEW_LABELS) as SceneViewId[]).find((id) =>
        anchorsForView(id).some((anchor) => anchor.id === note.anchorId)
      );
      cap.textContent = note.caption;
      const location = document.createElement('span');
      location.className = 'sky-v2__note-cue';
      location.textContent = view ? VIEW_LABELS[view] : 'General note';
      const actRow = document.createElement('div');
      actRow.className = 'sky-v2__note-actions';
      if (view || note.id === 'make-a-wish') {
        const showBtn = document.createElement('button');
        showBtn.type = 'button';
        showBtn.className = 'sky-v2__chip-btn';
        showBtn.textContent = note.id === 'make-a-wish' ? 'Launch shooting star' : 'Visit in window';
        showBtn.addEventListener('click', () => {
          engine.triggerFieldNote(note.id);
          closeToolsToScene();
        }, { signal });
        actRow.appendChild(showBtn);
      }
      if (note.href) {
        const link = document.createElement('a');
        link.href = note.href;
        link.className = 'sky-v2__chip-link';
        link.textContent = note.href === '/game' ? 'Open Moon Lander →' : 'Open link →';
        actRow.appendChild(link);
      }
      li.append(title, location, cap, actRow);
      frag.appendChild(li);
    }
    notesListEl.appendChild(frag);
  };

  const syncSettleClasses = () => {
    root.classList.toggle('is-settle-in', isSettleIn);
    root.classList.toggle('is-controls-hidden', !controlsRevealed);
    if (chromeEl) {
      chromeEl.inert = !controlsRevealed;
      if (controlsRevealed) chromeEl.removeAttribute('aria-hidden');
      else chromeEl.setAttribute('aria-hidden', 'true');
    }
    if (settleOverlay) settleOverlay.hidden = controlsRevealed || settleDisplayMode === 'view';
    if (settleNext) settleNext.hidden = settleDisplayMode !== 'clock-next';
    if (hoverChipEl && !controlsRevealed) hoverChipEl.hidden = true;
    settleBtn?.setAttribute('aria-pressed', String(!controlsRevealed));
    const label = q('[data-sky-hide-label]');
    if (label) label.textContent = 'Hide controls';
    else if (settleBtn) settleBtn.textContent = 'Hide controls';
    if (!controlsRevealed) {
      livingCanvas.setAttribute('aria-label', 'Illustrated sky scene. Click or press Enter, Space, or C to show controls.');
    } else {
      livingCanvas.setAttribute('aria-label', `${VIEW_LABELS[displayedView ?? 'town']} illustrated window. Press C to hide controls.`);
    }
  };

  const setTools = (open: boolean, returnFocus = false) => {
    if (!toolsPanel || !toolsToggle) return;
    if (!open && activeDrawer) setDrawer(null);
    toolsPanel.hidden = !open;
    toolsToggle.setAttribute('aria-expanded', String(open));
    if (returnFocus || (!open && toolsPanel.contains(document.activeElement))) toolsToggle.focus();
  };

  const closeToolsToScene = () => {
    if (!toolsPanel || toolsPanel.hidden) return;
    const focusInPanel = toolsPanel.contains(document.activeElement);
    if (activeDrawer) {
      for (const drawer of root.querySelectorAll<HTMLElement>('[data-sky-drawer]')) {
        if (!drawer.hidden && drawer.contains(document.activeElement)) livingCanvas.focus();
      }
    }
    setTools(false);
    if (focusInPanel) livingCanvas.focus();
  };

  const revealControls = (focusButton = false) => {
    isSettleIn = false;
    controlsRevealed = true;
    syncSettleClasses();
    if (focusButton) window.requestAnimationFrame(() => settleBtn?.focus());
  };

  const hideControls = (showHint = true) => {
    if (!isExpanded && variant === 'inline') setExpanded(true);
    setTools(false);
    if (activeDrawer) setDrawer(null);
    isSettleIn = true;
    controlsRevealed = false;
    // Move focus before making the controls inert.
    if (chromeEl?.contains(document.activeElement) || toolsPanel?.contains(document.activeElement)) livingCanvas.focus();
    syncSettleClasses();
    if (showHint) showToast('Controls hidden — click or press C to bring them back.', true, 2600);
  };

  // A deliberate click or keyboard Enter/Space on the scene restores hidden controls.
  root.addEventListener('click', (e) => {
    if (controlsRevealed || e.target !== livingCanvas) return;
    e.stopPropagation();
    revealControls();
  }, { capture: true, signal });
  livingCanvas.addEventListener('keydown', (e) => {
    if (!controlsRevealed && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      revealControls(true);
    }
  }, { signal });
  document.addEventListener('pointerdown', (e) => {
    if (toolsPanel && !toolsPanel.hidden && !toolsPanel.contains(e.target as Node) && !toolsToggle?.contains(e.target as Node)) {
      setTools(false);
    }
  }, { capture: true, signal });

  const setDrawer = (next: typeof activeDrawer) => {
    activeDrawer = activeDrawer === next ? null : next;
    let openedEl: HTMLElement | null = null;
    for (const d of root.querySelectorAll<HTMLElement>('[data-sky-drawer]')) {
      const isOpen = d.dataset.skyDrawer === activeDrawer;
      d.hidden = !isOpen;
      if (isOpen) openedEl = d;
    }
    chromeEl?.classList.toggle('has-open-drawer', activeDrawer !== null);
    for (const b of root.querySelectorAll<HTMLButtonElement>('[data-sky-drawer-toggle]')) {
      b.setAttribute('aria-expanded', b.dataset.skyDrawerToggle === activeDrawer ? 'true' : 'false');
    }
    if (openedEl !== null) {
      if (activeDrawer === 'tonight') engine.ensureTonightData();
      const target = openedEl;
      window.requestAnimationFrame(() => {
        target.scrollIntoView({ behavior: 'auto', block: 'nearest' });
      });
    } else {
      if (chromeEl) chromeEl.scrollTop = 0;
    }
  };

  const setExpanded = (next: boolean) => {
    if (variant === 'standalone' || isExpanded === next) return;
    isExpanded = next;
    root.classList.toggle('is-expanded', next);
    document.documentElement.classList.toggle('is-sky-expanded', next);
    window.dispatchEvent(new CustomEvent('tomfoolery:sky-expanded', { detail: { expanded: next } }));
    if (backdrop) backdrop.hidden = !next;
    setAtmosphereSuspended(next);
    engine.setSurfaceMode(next ? 'theater' : 'inline');
    if (next) {
      root.setAttribute('role', 'dialog');
      root.setAttribute('aria-modal', 'true');
      root.setAttribute('aria-label', 'Breckenridge Sky Window');
      expandBtn?.focus();
    } else {
      root.removeAttribute('role');
      root.removeAttribute('aria-modal');
      root.removeAttribute('aria-label');
      isSettleIn = false;
      controlsRevealed = true;
      setTools(false);
      setDrawer(null);
      syncSettleClasses();
      if (document.fullscreenElement === root) {
        void document.exitFullscreen?.().catch(() => {});
      }
      window.requestAnimationFrame(() => expandBtn?.focus());
    }
    if (expandBtn) {
      expandBtn.setAttribute('aria-expanded', next ? 'true' : 'false');
      expandBtn.textContent = next ? 'Close' : 'Expand';
    }
    window.dispatchEvent(new Event('resize'));
  };

  let lastIssKey = '';
  let lastPlanetKey: string | undefined;
  let lastWeatherKey = '';
  let lightDate = '';
  let displayedView: SkyEngineUiSnapshot['viewId'] | null = null;
  let pending: SceneViewId | null = null;
  let displayedTravel: TravelMode | null = null;
  let isLookingUp = false;

  const renderUi = (snap: SkyEngineUiSnapshot) => {
    if (pending !== snap.pendingView) {
      pending = snap.pendingView;
      for (const b of viewButtons) b.setAttribute('aria-busy', String(b.dataset.skyViewBtn === pending));
    }
    if (displayedView !== snap.viewId) {
      displayedView = snap.viewId;
      root.dataset.skyActiveView = snap.viewId;
      const popout = q<HTMLAnchorElement>('[data-sky-popout]');
      if (popout) popout.href = `/sky/?quiet=1&view=${snap.viewId}`;
      if (controlsRevealed) livingCanvas.setAttribute(
        'aria-label',
        `${VIEW_LABELS[snap.viewId]} illustrated window. Press C to hide controls.`
      );
      viewButtons.forEach((button) => {
        button.setAttribute('aria-pressed', String(button.dataset.skyViewBtn === snap.viewId));
      });
    }
    if (displayedTravel !== snap.travelMode) {
      displayedTravel = snap.travelMode;
      travelButtons.forEach((button) => {
        button.setAttribute('aria-pressed', String(button.dataset.skyTravel === snap.travelMode));
      });
    }
    if (statusLine) {
      const modeTag =
        snap.timeMode === 'live'
          ? 'Live'
          : snap.timeMode === 'paused'
            ? 'Paused'
            : 'Preview';
      const heading = VIEW_LABELS[snap.viewId];
      statusLine.textContent = `${heading} · ${snap.localTimeText} · ${modeTag}`;
    }
    if (statusSub) {
      statusSub.textContent = `${snap.sceneCaption} · ${snap.weatherSummary}`;
    }
    if (clockEl) clockEl.textContent = snap.localTimeText;
    if (weatherEl) {
      if (!snap.weatherEffectiveIsLive) {
        weatherEl.textContent = 'Light study';
      } else if (snap.weatherSnapshot) {
        const recent = snap.weatherIsOffline ? ' · Recent' : '';
        weatherEl.textContent = `${Math.round(snap.weatherSnapshot.temperatureF)}°F · ${formatWmoLabel(snap.weatherSnapshot.weatherCode)}${recent}`;
      } else {
        weatherEl.textContent = snap.weatherIsOffline ? 'No weather just now' : 'Checking weather…';
      }
    }
    if (settleClock) settleClock.textContent = snap.localTimeText;
    if (settleNext) settleNext.textContent = `${snap.phaseLabel} · ${snap.nextEventText}`;
    if (liveBtn) liveBtn.hidden = snap.timeMode === 'live';
    for (const tb of root.querySelectorAll<HTMLButtonElement>('[data-sky-timelapse-btn]')) {
      const kind = tb.dataset.skyTimelapseBtn === 'sunrise' ? 'sunrise' : 'sunset';
      tb.setAttribute('aria-pressed', String(snap.timelapseActive && snap.timelapseKind === kind));
    }
    isLookingUp = snap.isLookingUp;
    if (lookUpBtn) {
      lookUpBtn.setAttribute('aria-pressed', snap.isLookingUp ? 'true' : 'false');
      lookUpBtn.textContent = snap.isLookingUp ? 'Look at horizon' : 'Look up';
    }
    if (pathsBtn) {
      pathsBtn.setAttribute('aria-pressed', snap.pathsEnabled ? 'true' : 'false');
    }
    if (polarisBtn) {
      polarisBtn.setAttribute('aria-pressed', snap.polarisCheck ? 'true' : 'false');
    }
    if (hoverChipEl) {
      if (snap.hoveredText && controlsRevealed) {
        hoverChipEl.textContent = snap.hoveredText;
        hoverChipEl.hidden = false;
      } else {
        hoverChipEl.hidden = true;
      }
    }
    if (pauseBtn) {
      pauseBtn.setAttribute('aria-pressed', snap.paused ? 'true' : 'false');
      pauseBtn.textContent = snap.paused ? 'Resume' : 'Pause';
    }
    if (audioBtn) {
      audioBtn.setAttribute('aria-pressed', snap.audioEnabled ? 'true' : 'false');
      audioBtn.textContent = snap.audioEnabled ? 'Sounds: On' : 'Window sounds';
    }
    if (forgetChairBtn) forgetChairBtn.hidden = !snap.hasSavedChair;
    if (qualitySel && document.activeElement !== qualitySel) {
      qualitySel.value = snap.qualityTier;
    }

    // Scrubber readout (integer minute, DST-aware label)
    if (scrubInput) {
      const now = skyDate();
      const today = getZoneWallParts(now, BRECKENRIDGE_TZ);
      const dayKey = [today.year, today.month, today.day].join('/');
      if (dayKey !== lightDate) {
        lightDate = dayKey;
        for (const kind of ['sunrise', 'sunset'] as const) {
          const { from } = solarStudyRange(now.valueOf(), kind);
          const time = from + (kind === 'sunrise' ? 45 : 50) * 60_000;
          const local = getZoneWallParts(new Date(time), BRECKENRIDGE_TZ);
          scrubInput.style.setProperty(kind === 'sunrise' ? '--rise' : '--set', ((local.hour*60+local.minute)/1435*100)+'%');
          const button = q(`[data-sky-timelapse-btn="${kind}"]`);
          if (button) {
            button.title = 'Preview ' + kind + (kind === 'sunrise' ? ' over Homestead' : ' over Hubbard Creek') + ' around ' + formatLocalTime(time);
          }
        }
      }
      const step = Math.min(1435, Math.round(snap.minutesLocal / 5) * 5);
      if (scrubInput.valueAsNumber !== step) scrubInput.valueAsNumber = step;
      scrubInput.setAttribute('aria-valuetext', snap.localTimeText);
    }
    if (scrubReadout) {
      scrubReadout.textContent = `${snap.localTimeText} · ${snap.phaseLabel}`;
    }

    // Weather panel
    if (wxSummaryEl) {
      wxSummaryEl.textContent = snap.weatherEffectiveIsLive
        ? snap.weatherSummary
        : 'Live weather hidden in preview';
    }
    if (wxAgeEl) {
      wxAgeEl.textContent = snap.weatherEffectiveIsLive ? snap.weatherAgeText : 'Light study mode';
    }
    const weatherKey = [snap.weatherEffectiveIsLive, snap.weatherSnapshot?.observedAtMs, snap.moonPhaseText, Math.round(snap.moonFrac*100)].join('|');
    if (wxGridEl && weatherKey !== lastWeatherKey) {
      lastWeatherKey = weatherKey;
      wxGridEl.replaceChildren();
      if (snap.weatherSnapshot && snap.weatherEffectiveIsLive) {
        const ws = snap.weatherSnapshot;
        const rows: [string, string][] = [
          ['Temp', `${Math.round(ws.temperatureF)}°F`],
          ['Feels like', `${Math.round(ws.apparentTemperatureF)}°F`],
          ['Sky', `${formatWmoLabel(ws.weatherCode)} (${Math.round(ws.cloudCover)}%)`],
          ['Wind', `${Math.round(ws.windSpeedMph)} mph`],
          ['Humidity', `${Math.round(ws.humidity)}%`],
          ['Moon', `${snap.moonPhaseText} (${Math.round(snap.moonFrac * 100)}%)`],
        ];
        const frag = document.createDocumentFragment();
        for (const [label, value] of rows) {
          const item = document.createElement('div');
          const dt = document.createElement('dt');
          dt.textContent = label;
          const dd = document.createElement('dd');
          dd.textContent = value;
          item.append(dt, dd);
          frag.appendChild(item);
        }
        wxGridEl.appendChild(frag);
      }
    }

    // ISS passes list (semantic <li> with nested <button>!)
    if (issSourceEl) {
      issSourceEl.textContent =
        snap.issStale
          ? 'Estimated orbit (elements >48h old)'
          : snap.issSource === 'fallback'
            ? 'Estimated orbit'
            : 'Live CelesTrak';
    }
    const issKey = snap.issPasses.map((p) => `${p.sat.id}:${p.peakTime.valueOf()}`).join('|') + String(snap.issStale);
    if (issListEl && issKey !== lastIssKey) {
      lastIssKey = issKey;
      issListEl.replaceChildren();
      if (snap.issPasses.length === 0) {
        const li = document.createElement('li');
        li.className = 'sky-v2__empty';
        li.textContent = 'No upcoming ISS passes above threshold in the next 48h.';
        issListEl.appendChild(li);
      } else {
        for (const pass of snap.issPasses.slice(0, 3)) {
          const li = document.createElement('li');
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'sky-v2__list-btn';
          const lbl = passVisibilityLabel(pass);
          const dayTag = new Intl.DateTimeFormat('en-US', {
            timeZone: BRECKENRIDGE_TZ,
            weekday: 'short',
          }).format(pass.peakTime);
          btn.textContent = `${pass.label} · ${dayTag} ${formatLocalTime(pass.peakTime.valueOf(), { includeTz: true })} · ${Math.round(pass.peakAlt)}° peak · ${lbl}`;
          btn.addEventListener('click', () => {
            engine.setPathsEnabled(true);
            engine.previewExactInstant(pass.peakTime.valueOf(), pass.peakAz, pass.peakAlt, pass.label);
            closeToolsToScene();
            showToast(`Previewing ${pass.label} pass · ${dayTag} ${formatLocalTime(pass.peakTime.valueOf())}`);
          }, { signal });
          li.appendChild(btn);
          issListEl.appendChild(li);
        }
      }
    }

    // Upcoming evening -> following dawn planets list
    const plKey = snap.tonightPlanets.map((p) => `${p.planet.id}:${Math.round(p.planet.altitude)}`).join('|');
    if (planetListEl && plKey !== lastPlanetKey) {
      lastPlanetKey = plKey;
      planetListEl.replaceChildren();
      if (snap.tonightPlanets.length === 0) {
        const li = document.createElement('li');
        li.className = 'sky-v2__empty';
        li.textContent = 'No bright planets clear of twilight tonight.';
        planetListEl.appendChild(li);
      } else {
        for (const entry of snap.tonightPlanets) {
          const li = document.createElement('li');
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'sky-v2__list-btn';
          btn.textContent = `${entry.planet.name} · best ${entry.localLabel} · ${Math.round(entry.planet.altitude)}° (mag ${entry.planet.magnitude.toFixed(1)})`;
          btn.addEventListener('click', () => {
            engine.setPathsEnabled(true);
            engine.previewExactInstant(entry.utcMs, entry.planet.azimuth, entry.planet.altitude, entry.planet.name);
            closeToolsToScene();
            showToast(`Previewing ${entry.planet.name} · ${entry.localLabel}`);
          }, { signal });
          li.appendChild(btn);
          planetListEl.appendChild(li);
        }
      }
    }
  };

  const query = new URLSearchParams(window.location.search);
  const viewParam = variant === 'standalone' ? query.get('view') : null;
  engine = new SkyWindowEngine({
    initialView: viewParam && Object.hasOwn(VIEW_LABELS, viewParam) ? viewParam as SceneViewId : undefined,
    defaultView: getCurrentSolarState().resolved === 'golden' ? 'bridge-study' : 'town',
    host,
    glCanvas,
    livingCanvas,
    posterImg,
    surfaceMode: variant === 'standalone' ? 'standalone' : 'inline',
    onUiUpdate: renderUi,
    onDiscoveryNote: (note) => showToast(`${note.title} — ${note.cue}`),
    onViewError: view => showToast(`Couldn’t load ${VIEW_LABELS[view]}. Select it again to retry.`),
  });

  engines.set(root, engine);

  populateFieldNotes();

  // Wire controls
  viewButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const view = button.dataset.skyViewBtn as SceneViewId;
      if (view in VIEW_LABELS) engine.switchView(view);
    }, { signal });
  });

  travelButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const mode = button.dataset.skyTravel as TravelMode;
      if (mode === 'stay' || mode === 'wander' || mode === 'day') engine.setTravelMode(mode);
      closeToolsToScene();
    }, { signal });
  });

  root.querySelectorAll<HTMLButtonElement>('[data-sky-drawer-toggle]').forEach((b) => {
    b.addEventListener('click', () => {
      const d = b.dataset.skyDrawerToggle as typeof activeDrawer;
      setDrawer(d);
    }, { signal });
  });

  scrubInput?.addEventListener('input', () => {
    const mins = Number(scrubInput.value);
    if (Number.isFinite(mins)) engine.setPreviewMinutes(mins);
  }, { signal });

  liveBtn?.addEventListener('click', () => engine.returnToLive(), { signal });
  lookUpBtn?.addEventListener('click', () => {
    engine.toggleLookUp();
    closeToolsToScene();
  }, { signal });
  pathsBtn?.addEventListener('click', () => {
    const next = pathsBtn.getAttribute('aria-pressed') !== 'true';
    engine.setPathsEnabled(next);
  }, { signal });
  polarisBtn?.addEventListener('click', () => {
    const next = polarisBtn.getAttribute('aria-pressed') !== 'true';
    engine.setPolarisCheck(next);
    if (next) closeToolsToScene();
  }, { signal });
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-sky-timelapse-btn]')) {
    button.addEventListener('click', () => {
      const kind = button.dataset.skyTimelapseBtn === 'sunrise' ? 'sunrise' : 'sunset';
      closeToolsToScene();
      engine.watchLight(kind);
      showToast(kind === 'sunrise' ? 'Watching sunrise over Homestead…' : 'Watching sunset over Hubbard Creek…');
    }, { signal });
  }
  pauseBtn?.addEventListener('click', () => {
    const isPaused = pauseBtn.getAttribute('aria-pressed') === 'true';
    engine.setPaused(!isPaused);
  }, { signal });
  expandBtn?.addEventListener('click', () => setExpanded(!isExpanded), { signal });
  backdrop?.addEventListener('click', () => setExpanded(false), { signal });
  settleBtn?.addEventListener('click', () => hideControls(true), { signal });
  toolsToggle?.addEventListener('click', () => setTools(Boolean(toolsPanel?.hidden)), { signal });
  toolsClose?.addEventListener('click', () => setTools(false, true), { signal });
  fsBtn?.addEventListener('click', () => {
    if (!document.fullscreenEnabled) {
      showToast('Fullscreen isn’t supported in this browser — using theater fill instead.');
      return;
    }
    if (document.fullscreenElement === root) {
      void document.exitFullscreen?.().catch(() => {});
    } else {
      void root.requestFullscreen?.().catch(() => {
        showToast('Fullscreen request blocked by browser.');
      });
    }
  }, { signal });
  audioBtn?.addEventListener('click', () => {
    const want = audioBtn.getAttribute('aria-pressed') !== 'true';
    const ok = engine.setAudioEnabled(want);
    showToast(ok ? 'Calm ambient sounds on (off in other tabs).' : 'Window sounds muted.');
  }, { signal });
  wakeBtn?.addEventListener('click', async () => {
    if (wakePending) return;
    const nav = navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinel> } };
    if (wakeLockSentinel) {
      await wakeLockSentinel.release().catch(() => {});
      wakeLockSentinel = null;
      wakeBtn.setAttribute('aria-pressed', 'false');
      wakeBtn.textContent = 'Keep screen awake';
      return;
    }
    if (!nav.wakeLock) {
      showToast('Screen Wake Lock unavailable in this browser.');
      return;
    }
    wakePending = true;
    try {
      const sentinel = await nav.wakeLock.request('screen');
      if (signal.aborted) {
        void sentinel.release().catch(() => {});
        return;
      }
      wakeLockSentinel = sentinel;
      wakeBtn.setAttribute('aria-pressed', 'true');
      wakeBtn.textContent = 'Screen awake: On';
      sentinel.addEventListener('release', () => {
        if (wakeLockSentinel === sentinel) wakeLockSentinel = null;
        wakeBtn.setAttribute('aria-pressed', 'false');
        wakeBtn.textContent = 'Keep screen awake';
      }, { signal });
    } catch {
      showToast('Could not activate Screen Wake Lock.');
    } finally {
      wakePending = false;
    }
  }, { signal });
  chairBtn?.addEventListener('click', () => {
    const ok = engine.rememberChair();
    showToast(ok ? 'View saved locally. Reopens on your own time.' : 'Storage unavailable. View not saved.');
  }, { signal });
  forgetChairBtn?.addEventListener('click', () => {
    engine.forgetChair();
    showToast('Saved view cleared.');
  }, { signal });
  postcardBtn?.addEventListener('click', async () => {
    const blob = await engine.capturePostcardBlob();
    if (!blob) {
      showToast('Could not export postcard image.');
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const localParts = getZoneWallParts(skyDate(), BRECKENRIDGE_TZ);
    const localIso = `${localParts.year}-${String(localParts.month).padStart(2, '0')}-${String(localParts.day).padStart(2, '0')}`;
    a.href = url;
    a.download = `breckenridge-sky-${localIso}.png`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast('Postcard PNG saved.');
  }, { signal });
  qualitySel?.addEventListener('change', () => {
    engine.setQualityTier(qualitySel.value as QualityTier);
  }, { signal });
  if (settleModeSel) settleModeSel.value = settleDisplayMode;
  settleModeSel?.addEventListener('change', () => {
    settleDisplayMode = settleModeSel.value === 'clock-next' ? 'clock-next' : settleModeSel.value === 'clock' ? 'clock' : 'view';
    try { localStorage.setItem('sky-window-quiet-clock', settleDisplayMode); } catch { /* Storage can be unavailable. */ }
    syncSettleClasses();
  }, { signal });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && isExpanded && variant === 'inline') {
      const focusable = Array.from(
        root.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null && !el.closest('[hidden], [inert]'));
      if (focusable.length > 0) {
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && (document.activeElement === first || !root.contains(document.activeElement))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (document.activeElement === last || !root.contains(document.activeElement))) {
          e.preventDefault();
          first.focus();
        }
      }
      return;
    }
    const inPlayer = root.contains(document.activeElement);
    if ((e.key === 'c' || e.key === 'C') && !e.altKey && !e.ctrlKey && !e.metaKey && !e.repeat &&
      (isExpanded || variant === 'standalone' || inPlayer)) {
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      if (controlsRevealed) hideControls();
      else revealControls(true);
      return;
    }
    if ((e.key === 'u' || e.key === 'U') && !e.altKey && !e.ctrlKey && !e.metaKey && !e.repeat &&
      (isExpanded || variant === 'standalone' || inPlayer)) {
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      engine.toggleLookUp();
      if (!controlsRevealed) {
        showToast(isLookingUp ? 'Looking up at the sky' : 'Looking at horizon', true, 2000);
      }
      return;
    }
    if (e.key === 'Escape' && (isExpanded || variant === 'standalone' || inPlayer)) {
      if (!controlsRevealed) {
        e.preventDefault();
        revealControls(true);
      } else if (activeDrawer) {
        const toggle = q<HTMLButtonElement>(`[data-sky-drawer-toggle="${activeDrawer}"]`);
        setDrawer(null);
        toggle?.focus();
      } else if (toolsPanel && !toolsPanel.hidden) {
        setTools(false, true);
      } else if (isLookingUp) {
        e.preventDefault();
        engine.setLookUp(false);
      } else if (isExpanded && variant === 'inline' && !document.fullscreenElement) {
        setExpanded(false);
      }
    }
  }, { signal });

  document.addEventListener('fullscreenchange', () => {
    if (fsBtn) {
      const fullscreen = document.fullscreenElement === root;
      fsBtn.setAttribute('aria-pressed', String(fullscreen));
      fsBtn.title = fullscreen ? 'Exit fullscreen' : 'Fullscreen';
      fsBtn.setAttribute('aria-label', fsBtn.title);
    }
    window.dispatchEvent(new Event('resize'));
  }, { signal });

  const cleanup = () => {
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    void wakeLockSentinel?.release?.().catch(() => {});
    setAtmosphereSuspended(false);
    const wasExpanded = isExpanded && variant === 'inline';
    document.documentElement.classList.remove('is-sky-expanded');
    if (wasExpanded) window.dispatchEvent(new CustomEvent('tomfoolery:sky-expanded', { detail: { expanded: false } }));
    ac.abort();
    if (chromeEl) {
      chromeEl.inert = false;
      chromeEl.removeAttribute('aria-hidden');
    }
    root.classList.remove('is-settle-in', 'is-controls-hidden', 'is-expanded');
    engine.destroy();
    mountedRoots.delete(root);
  };

  if (variant === 'standalone' && query.get('quiet') === '1') {
    hideControls();
  } else {
    syncSettleClasses();
  }
  document.addEventListener('astro:before-swap', cleanup, { once: true, signal });
  return cleanup;
}
