import { POT_SPECS, evaluateGardenBox, type GardenBoxState, type PotSpecies } from '../sim/life';

export interface GardenHooks {
  onSaveArrangement(pots: GardenBoxState['pots'], waterSlots: number[]): void | Promise<void>;
  onHarvest(pots: GardenBoxState['pots'], waterSlots: number[], bloomLabel: string): void | Promise<void>;
  onClose(): void;
}

export interface GardenHandle {
  update(garden: GardenBoxState): void;
  dispose(): void;
}

const BALANCED_PRESET_POTS: GardenBoxState['pots'] = [
  'basil',
  'marigold',
  'lavender',
  'mint',
  'cosmos',
  'thyme',
];
const BALANCED_PRESET_WATER: readonly number[] = [0, 3, 4];
const MAX_WATER_SCOOPS = 3;
const MAX_BLOOM_LABEL_LENGTH = 40;
const CANVAS_WIDTH = 280;
const CANVAS_HEIGHT = 86;

let gardenInstanceSeq = 0;

function normalizePots(pots: readonly PotSpecies[]): GardenBoxState['pots'] {
  const fallback = BALANCED_PRESET_POTS;
  return [
    pots[0] ?? fallback[0],
    pots[1] ?? fallback[1],
    pots[2] ?? fallback[2],
    pots[3] ?? fallback[3],
    pots[4] ?? fallback[4],
    pots[5] ?? fallback[5],
  ];
}

function normalizeWaterSlots(waterSlots: readonly number[]): number[] {
  const seen = new Set<number>();
  const ordered: number[] = [];
  for (const raw of waterSlots) {
    const slot = Math.trunc(raw);
    if (slot >= 0 && slot < 6 && !seen.has(slot)) {
      seen.add(slot);
      ordered.push(slot);
    }
  }
  return ordered.slice(-MAX_WATER_SCOOPS);
}

function toggleWaterSlot(current: readonly number[], slot: number): { next: number[]; added: boolean } {
  if (current.includes(slot)) {
    return {
      next: current.filter((idx) => idx !== slot),
      added: false,
    };
  }
  const next = current.length >= MAX_WATER_SCOOPS ? [...current.slice(1), slot] : [...current, slot];
  return { next, added: true };
}

function drawLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  angle: number,
  fill: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPlantFoliage(
  ctx: CanvasRenderingContext2D,
  species: PotSpecies,
  cx: number,
  rimY: number,
  isSunny: boolean,
): void {
  const spec = POT_SPECS[species];
  const leafColor = spec.color;
  const accentColor = spec.petalColor;

  if (spec.kind === 'herb') {
    if (species === 'thyme') {
      // Fine branching herb sprigs with tiny pale-lilac tips
      const sprigs = [-7, -2, 3, 7];
      for (let i = 0; i < sprigs.length; i++) {
        const dx = sprigs[i];
        ctx.strokeStyle = leafColor;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx + dx * 0.35, rimY);
        ctx.quadraticCurveTo(cx + dx * 0.8, rimY - 7, cx + dx, rimY - 13 + (i % 2) * 2);
        ctx.stroke();
        drawLeaf(ctx, cx + dx * 0.65, rimY - 6, 2.2, 1.2, -0.4 + i * 0.2, leafColor);
        ctx.fillStyle = accentColor;
        ctx.beginPath();
        ctx.arc(cx + dx, rimY - 13 + (i % 2) * 2, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    // Lush rounded herb leaves (basil / mint)
    drawLeaf(ctx, cx - 6, rimY - 6, 5.2, 3.3, -0.5, leafColor);
    drawLeaf(ctx, cx + 6, rimY - 6, 5.2, 3.3, 0.5, leafColor);
    drawLeaf(ctx, cx - 3, rimY - 11, 4.4, 2.9, -0.25, accentColor);
    drawLeaf(ctx, cx + 3, rimY - 11, 4.4, 2.9, 0.25, leafColor);
    drawLeaf(ctx, cx, rimY - 14, 3.8, 2.6, 0, accentColor);
    return;
  }

  // Flowering plants: stems + leaves + colored blooms matching POT_SPECS[species]
  ctx.strokeStyle = leafColor;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx, rimY);
  ctx.lineTo(cx - 5, rimY - 12);
  ctx.moveTo(cx, rimY);
  ctx.lineTo(cx + 5, rimY - 11);
  ctx.moveTo(cx, rimY);
  ctx.lineTo(cx, rimY - 15);
  ctx.stroke();

  drawLeaf(ctx, cx - 6, rimY - 4, 4.2, 2.1, -0.55, leafColor);
  drawLeaf(ctx, cx + 6, rimY - 4, 4.2, 2.1, 0.55, leafColor);

  const bloomAlpha = isSunny ? 1 : 0.88;
  ctx.save();
  ctx.globalAlpha = bloomAlpha;

  if (species === 'lavender') {
    const spikes = [
      { x: cx - 5, y: rimY - 12 },
      { x: cx, y: rimY - 16 },
      { x: cx + 5, y: rimY - 11 },
    ];
    for (const s of spikes) {
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, 2.2, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d4c0f0';
      ctx.beginPath();
      ctx.arc(s.x - 0.5, s.y - 1.5, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (species === 'marigold') {
    const blooms = [
      { x: cx - 5, y: rimY - 12, r: 3.4 },
      { x: cx + 5, y: rimY - 11, r: 3.2 },
      { x: cx, y: rimY - 16, r: 4.1 },
    ];
    for (const b of blooms) {
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd573';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Cosmos: 5-petal blooms with warm centers
    const blooms = [
      { x: cx - 5, y: rimY - 12, r: 3.2 },
      { x: cx + 5, y: rimY - 11, r: 3.0 },
      { x: cx, y: rimY - 16, r: 3.8 },
    ];
    for (const b of blooms) {
      ctx.fillStyle = accentColor;
      for (let p = 0; p < 5; p++) {
        const theta = (p * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.arc(
          b.x + Math.cos(theta) * (b.r * 0.55),
          b.y + Math.sin(theta) * (b.r * 0.55),
          b.r * 0.46,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      ctx.fillStyle = '#f6d265';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawWaterDroplet(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.fillStyle = '#7ad4ff';
  ctx.beginPath();
  ctx.moveTo(x, y - 4.5);
  ctx.bezierCurveTo(x + 3.4, y - 0.5, x + 3.2, y + 3.4, x, y + 3.4);
  ctx.bezierCurveTo(x - 3.2, y + 3.4, x - 3.4, y - 0.5, x, y - 4.5);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#eefaff';
  ctx.beginPath();
  ctx.arc(x - 0.9, y + 0.6, 0.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBloomPreview(
  canvas: HTMLCanvasElement,
  pots: GardenBoxState['pots'],
  waterSlots: readonly number[],
  selectedSlot: number | null,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const waterSet = new Set(waterSlots);
  ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Sill backdrop
  ctx.fillStyle = '#2b1e25';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Warm morning-sun strip on top row (y = 0..42)
  const sunGrad = ctx.createLinearGradient(0, 0, CANVAS_WIDTH, 42);
  sunGrad.addColorStop(0, 'rgba(255, 222, 138, 0.30)');
  sunGrad.addColorStop(0.6, 'rgba(255, 192, 119, 0.18)');
  sunGrad.addColorStop(1, 'rgba(255, 214, 136, 0.24)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 0, CANVAS_WIDTH, 42);

  // Subtle diagonal sunbeam highlights across top row
  ctx.fillStyle = 'rgba(255, 240, 196, 0.10)';
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(54, 0);
  ctx.lineTo(84, 42);
  ctx.lineTo(46, 42);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(132, 0);
  ctx.lineTo(174, 0);
  ctx.lineTo(202, 42);
  ctx.lineTo(160, 42);
  ctx.closePath();
  ctx.fill();

  // Shade strip on bottom row (y = 43..86)
  ctx.fillStyle = 'rgba(18, 15, 26, 0.36)';
  ctx.fillRect(0, 43, CANVAS_WIDTH, 43);

  // Sill shelf divider
  ctx.fillStyle = 'rgba(245, 234, 214, 0.20)';
  ctx.fillRect(0, 42, CANVAS_WIDTH, 1);

  const colCenters = [52, 140, 228];
  const rowBaseY = [39, 82];

  for (let i = 0; i < 6; i++) {
    const row = i < 3 ? 0 : 1;
    const col = i % 3;
    const cx = colCenters[col];
    const baseY = rowBaseY[row];
    const potH = 12;
    const rimY = baseY - potH;
    const isWatered = waterSet.has(i);
    const isSunny = row === 0;

    if (selectedSlot === i) {
      ctx.strokeStyle = '#ffc077';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx - 21, baseY - 34, 42, 36);
    }

    drawPlantFoliage(ctx, pots[i], cx, rimY, isSunny);

    // Terracotta pot body
    ctx.fillStyle = '#b85d3b';
    ctx.beginPath();
    ctx.moveTo(cx - 10, rimY);
    ctx.lineTo(cx + 10, rimY);
    ctx.lineTo(cx + 7.5, baseY);
    ctx.lineTo(cx - 7.5, baseY);
    ctx.closePath();
    ctx.fill();

    // Pot side shading
    ctx.fillStyle = '#8f4227';
    ctx.beginPath();
    ctx.moveTo(cx + 2, rimY);
    ctx.lineTo(cx + 10, rimY);
    ctx.lineTo(cx + 7.5, baseY);
    ctx.lineTo(cx + 1, baseY);
    ctx.closePath();
    ctx.fill();

    // Damp soil line vs dry soil line
    ctx.fillStyle = isWatered ? '#362119' : '#583728';
    ctx.fillRect(cx - 9, rimY - 1, 18, 2);

    // Terracotta rim
    ctx.fillStyle = '#d17652';
    ctx.fillRect(cx - 11.5, rimY, 23, 3);

    if (isWatered) {
      drawWaterDroplet(ctx, cx + 14, rimY - 6);
    }
  }
}

export function mountWindowsillGarden(
  container: HTMLElement,
  initialGarden: GardenBoxState,
  hooks: GardenHooks,
): GardenHandle {
  gardenInstanceSeq += 1;
  const bloomInputId = `pl-garden-bloom-name-${gardenInstanceSeq}`;

  let pots: GardenBoxState['pots'] = normalizePots(initialGarden.pots);
  let waterSlots: number[] = normalizeWaterSlots(initialGarden.waterSlots);
  let harvestedHerbs: string[] = [...initialGarden.harvestedHerbs];
  let selectedSlot: number | null = null;
  let focusedSlot = 0;
  let statusMessage =
    'Click a pot to select, then click another to swap · Arrow keys to move · W to water.';
  let disposed = false;

  const cleanups: Array<() => void> = [];
  function listen<K extends keyof HTMLElementEventMap>(
    el: HTMLElement,
    type: K,
    handler: (event: HTMLElementEventMap[K]) => void,
  ): void {
    el.addEventListener(type, handler as EventListener);
    cleanups.push(() => el.removeEventListener(type, handler as EventListener));
  }

  function invokeHook(fn: () => void | Promise<void>): void {
    if (disposed) return;
    const result = fn();
    if (result && typeof (result as PromiseLike<void>).then === 'function') {
      void (result as PromiseLike<void>).then(undefined, () => {
        // Persistence errors are handled by caller hooks.
      });
    }
  }

  // Root section
  const rootEl = document.createElement('section');
  rootEl.className = 'pl-garden';
  rootEl.setAttribute('aria-label', 'Windowsill Garden');
  rootEl.style.display = 'flex';
  rootEl.style.flexDirection = 'column';
  rootEl.style.gap = '0.5rem';
  rootEl.style.width = '100%';

  // 1. Header + short note
  const headerEl = document.createElement('div');
  headerEl.className = 'pl-garden-header pl-row';
  headerEl.style.display = 'flex';
  headerEl.style.justifyContent = 'space-between';
  headerEl.style.alignItems = 'center';

  const titleEl = document.createElement('h3');
  titleEl.className = 'pl-subhead pl-garden-title';
  titleEl.textContent = 'Windowsill Garden';
  titleEl.style.margin = '0';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'pl-btn pl-btn-small pl-garden-close';
  closeBtn.textContent = 'Close';
  listen(closeBtn, 'click', () => {
    if (disposed) return;
    hooks.onClose();
  });

  headerEl.append(titleEl, closeBtn);

  const noteEl = document.createElement('p');
  noteEl.className = 'pl-muted pl-garden-note';
  noteEl.textContent =
    "Top row gets morning sun · Bottom row sits in shade · 3 water scoops · Nothing ever dies while you're away.";

  // 2. Live Afternoon Bloom Preview canvas
  const previewWrapEl = document.createElement('div');
  previewWrapEl.className = 'pl-garden-preview-wrap';
  previewWrapEl.style.display = 'flex';
  previewWrapEl.style.flexDirection = 'column';
  previewWrapEl.style.alignItems = 'center';
  previewWrapEl.style.gap = '0.2rem';

  const previewHeadingEl = document.createElement('span');
  previewHeadingEl.className = 'pl-muted pl-garden-preview-title';
  previewHeadingEl.textContent = 'Afternoon Bloom Preview';

  const canvasEl = document.createElement('canvas');
  canvasEl.className = 'pl-garden-canvas';
  canvasEl.width = CANVAS_WIDTH;
  canvasEl.height = CANVAS_HEIGHT;
  canvasEl.setAttribute('role', 'img');
  canvasEl.style.borderRadius = '0.45rem';
  canvasEl.style.border = '1px solid color-mix(in srgb, #ffc077 28%, transparent)';
  canvasEl.style.maxWidth = '100%';
  canvasEl.style.height = 'auto';

  previewWrapEl.append(previewHeadingEl, canvasEl);

  // 3. Accessible 2 x 3 pot box grid
  const gridEl = document.createElement('div');
  gridEl.className = 'pl-garden-grid';
  gridEl.setAttribute('role', 'grid');
  gridEl.setAttribute('aria-label', 'Windowsill garden pot box');
  gridEl.style.display = 'flex';
  gridEl.style.flexDirection = 'column';
  gridEl.style.gap = '0.35rem';

  interface SlotRefs {
    button: HTMLButtonElement;
    dot: HTMLSpanElement;
    name: HTMLSpanElement;
    sunBadge: HTMLSpanElement;
    waterBadge: HTMLSpanElement;
  }
  const slotRefs: SlotRefs[] = [];

  for (let row = 0; row < 2; row++) {
    const rowEl = document.createElement('div');
    rowEl.className = 'pl-garden-row';
    rowEl.setAttribute('role', 'row');
    rowEl.dataset.row = String(row);
    rowEl.style.display = 'grid';
    rowEl.style.gridTemplateColumns = 'repeat(3, minmax(0, 1fr))';
    rowEl.style.gap = '0.35rem';

    for (let col = 0; col < 3; col++) {
      const slotIndex = row * 3 + col;
      const cellEl = document.createElement('div');
      cellEl.className = 'pl-garden-cell';
      cellEl.setAttribute('role', 'gridcell');

      const slotBtn = document.createElement('button');
      slotBtn.type = 'button';
      slotBtn.className = 'pl-btn pl-garden-slot';
      slotBtn.dataset.slot = String(slotIndex);
      slotBtn.style.width = '100%';
      slotBtn.style.borderRadius = '0.5rem';
      slotBtn.style.padding = '0.35rem 0.4rem';
      slotBtn.style.display = 'flex';
      slotBtn.style.flexDirection = 'column';
      slotBtn.style.alignItems = 'flex-start';
      slotBtn.style.gap = '0.2rem';
      slotBtn.style.textAlign = 'left';

      const topLine = document.createElement('span');
      topLine.className = 'pl-garden-slot-top';
      topLine.style.display = 'flex';
      topLine.style.alignItems = 'center';
      topLine.style.gap = '0.35rem';

      const dot = document.createElement('span');
      dot.className = 'pl-garden-dot';
      dot.setAttribute('aria-hidden', 'true');
      dot.style.width = '0.65rem';
      dot.style.height = '0.65rem';
      dot.style.borderRadius = '999px';
      dot.style.flexShrink = '0';
      dot.style.display = 'inline-block';

      const name = document.createElement('span');
      name.className = 'pl-garden-slot-name';
      name.style.fontWeight = '600';
      name.style.fontSize = '0.75rem';

      topLine.append(dot, name);

      const metaLine = document.createElement('span');
      metaLine.className = 'pl-garden-slot-meta';
      metaLine.style.display = 'flex';
      metaLine.style.flexWrap = 'wrap';
      metaLine.style.gap = '0.25rem';
      metaLine.style.fontSize = '0.64rem';

      const sunBadge = document.createElement('span');
      sunBadge.className = 'pl-garden-badge';
      sunBadge.textContent = row === 0 ? 'Sun' : 'Shade';

      const waterBadge = document.createElement('span');
      waterBadge.className = 'pl-garden-water';
      waterBadge.textContent = 'Watered';

      metaLine.append(sunBadge, waterBadge);
      slotBtn.append(topLine, metaLine);
      cellEl.append(slotBtn);
      rowEl.append(cellEl);

      listen(slotBtn, 'focus', () => {
        if (disposed) return;
        focusedSlot = slotIndex;
        syncRovingTabIndex();
      });

      listen(slotBtn, 'click', () => {
        if (disposed) return;
        focusedSlot = slotIndex;
        if (selectedSlot === null) {
          selectedSlot = slotIndex;
          const spec = POT_SPECS[pots[slotIndex]];
          statusMessage = `Selected ${spec.label}. Click another pot to swap, or press W to water.`;
        } else if (selectedSlot === slotIndex) {
          selectedSlot = null;
          statusMessage = 'Selection cleared.';
        } else {
          const fromIdx = selectedSlot;
          const nextPots = [...pots] as GardenBoxState['pots'];
          const fromSpecies = nextPots[fromIdx];
          const toSpecies = nextPots[slotIndex];
          nextPots[fromIdx] = toSpecies;
          nextPots[slotIndex] = fromSpecies;
          pots = nextPots;
          selectedSlot = null;
          statusMessage = `Swapped ${POT_SPECS[fromSpecies].label} and ${POT_SPECS[toSpecies].label}.`;
        }
        render();
      });

      slotRefs.push({ button: slotBtn, dot, name, sunBadge, waterBadge });
    }

    gridEl.append(rowEl);
  }

  function applyWaterToggle(targetSlot: number): void {
    const result = toggleWaterSlot(waterSlots, targetSlot);
    waterSlots = result.next;
    const spec = POT_SPECS[pots[targetSlot]];
    statusMessage = result.added
      ? `Watered ${spec.label} (${waterSlots.length}/${MAX_WATER_SCOOPS} scoops).`
      : `Removed water scoop from ${spec.label} (${waterSlots.length}/${MAX_WATER_SCOOPS} scoops).`;
    render();
  }

  listen(gridEl, 'keydown', (event) => {
    if (disposed) return;
    const key = event.key;
    const col = focusedSlot % 3;
    const row = Math.floor(focusedSlot / 3);
    let nextSlot: number | null = null;

    if (key === 'ArrowRight') {
      nextSlot = col < 2 ? focusedSlot + 1 : focusedSlot;
    } else if (key === 'ArrowLeft') {
      nextSlot = col > 0 ? focusedSlot - 1 : focusedSlot;
    } else if (key === 'ArrowDown') {
      nextSlot = row < 1 ? focusedSlot + 3 : focusedSlot;
    } else if (key === 'ArrowUp') {
      nextSlot = row > 0 ? focusedSlot - 3 : focusedSlot;
    } else if (key === 'Home') {
      nextSlot = row * 3;
    } else if (key === 'End') {
      nextSlot = row * 3 + 2;
    } else if (key === 'Escape') {
      if (selectedSlot !== null) {
        event.preventDefault();
        selectedSlot = null;
        statusMessage = 'Selection cleared.';
        render();
      }
      return;
    } else if ((key === 'w' || key === 'W') && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      applyWaterToggle(focusedSlot);
      return;
    }

    if (nextSlot !== null) {
      event.preventDefault();
      focusedSlot = nextSlot;
      syncRovingTabIndex();
      slotRefs[focusedSlot]?.button.focus();
    }
  });

  // Allow pressing W anywhere inside the garden panel (except while typing in text inputs)
  listen(rootEl, 'keydown', (event) => {
    if (disposed) return;
    if ((event.key === 'w' || event.key === 'W') && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (target && gridEl.contains(target)) return; // Already handled by gridEl keydown
      event.preventDefault();
      applyWaterToggle(selectedSlot ?? focusedSlot);
    }
  });

  // Water control + status row
  const waterRowEl = document.createElement('div');
  waterRowEl.className = 'pl-row pl-garden-water-row';
  waterRowEl.style.display = 'flex';
  waterRowEl.style.flexWrap = 'wrap';
  waterRowEl.style.alignItems = 'center';
  waterRowEl.style.justifyContent = 'space-between';
  waterRowEl.style.gap = '0.4rem';

  const waterBtn = document.createElement('button');
  waterBtn.type = 'button';
  waterBtn.className = 'pl-btn pl-btn-small pl-garden-water-btn';
  listen(waterBtn, 'click', () => {
    if (disposed) return;
    applyWaterToggle(selectedSlot ?? focusedSlot);
  });

  const statusEl = document.createElement('p');
  statusEl.className = 'pl-muted pl-garden-status';
  statusEl.setAttribute('aria-live', 'polite');

  waterRowEl.append(waterBtn, statusEl);

  // 4. Live evaluation summary
  const summaryBoxEl = document.createElement('div');
  summaryBoxEl.className = 'pl-garden-summary';
  summaryBoxEl.setAttribute('aria-live', 'polite');
  summaryBoxEl.style.display = 'flex';
  summaryBoxEl.style.flexDirection = 'column';
  summaryBoxEl.style.gap = '0.15rem';
  summaryBoxEl.style.fontSize = '0.72rem';

  const summaryHeadlineEl = document.createElement('p');
  summaryHeadlineEl.className = 'pl-garden-summary-headline';
  summaryHeadlineEl.style.margin = '0';

  const summaryDetailEl = document.createElement('p');
  summaryDetailEl.className = 'pl-muted pl-garden-summary-detail';
  summaryDetailEl.style.textAlign = 'left';

  summaryBoxEl.append(summaryHeadlineEl, summaryDetailEl);

  // 5. Optional bouquet label input
  const labelRowEl = document.createElement('div');
  labelRowEl.className = 'pl-row pl-garden-label-row';
  labelRowEl.style.display = 'flex';
  labelRowEl.style.flexWrap = 'wrap';
  labelRowEl.style.alignItems = 'center';
  labelRowEl.style.gap = '0.45rem';

  const bloomLabelEl = document.createElement('label');
  bloomLabelEl.className = 'pl-garden-label';
  bloomLabelEl.htmlFor = bloomInputId;
  bloomLabelEl.textContent = 'Bouquet name';
  bloomLabelEl.style.fontSize = '0.72rem';

  const bloomInputEl = document.createElement('input');
  bloomInputEl.id = bloomInputId;
  bloomInputEl.type = 'text';
  bloomInputEl.className = 'pl-input pl-garden-input';
  bloomInputEl.maxLength = MAX_BLOOM_LABEL_LENGTH;
  bloomInputEl.placeholder = 'Optional bouquet name';

  labelRowEl.append(bloomLabelEl, bloomInputEl);

  // 6. Action row
  const actionsRowEl = document.createElement('div');
  actionsRowEl.className = 'pl-row pl-garden-actions';
  actionsRowEl.style.display = 'flex';
  actionsRowEl.style.flexWrap = 'wrap';
  actionsRowEl.style.alignItems = 'center';
  actionsRowEl.style.gap = '0.4rem';

  const presetBtn = document.createElement('button');
  presetBtn.type = 'button';
  presetBtn.className = 'pl-btn pl-btn-small pl-garden-preset';
  presetBtn.textContent = 'Skip to preset';
  listen(presetBtn, 'click', () => {
    if (disposed) return;
    pots = [...BALANCED_PRESET_POTS] as GardenBoxState['pots'];
    waterSlots = [...BALANCED_PRESET_WATER];
    selectedSlot = null;
    statusMessage = 'Applied balanced morning-sun & shade preset.';
    render();
  });

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'pl-btn pl-btn-small pl-garden-save';
  saveBtn.textContent = 'Save box';
  listen(saveBtn, 'click', () => {
    invokeHook(() =>
      hooks.onSaveArrangement([...pots] as GardenBoxState['pots'], [...waterSlots]),
    );
  });

  const harvestBtn = document.createElement('button');
  harvestBtn.type = 'button';
  harvestBtn.className = 'pl-btn pl-btn-primary pl-btn-small pl-garden-harvest';
  harvestBtn.textContent = 'Harvest & display bloom';
  listen(harvestBtn, 'click', () => {
    const label = bloomInputEl.value.trim().slice(0, MAX_BLOOM_LABEL_LENGTH);
    invokeHook(() =>
      hooks.onHarvest([...pots] as GardenBoxState['pots'], [...waterSlots], label),
    );
  });

  actionsRowEl.append(presetBtn, saveBtn, harvestBtn);

  // 7. Harvested herbs note
  const herbsNoteEl = document.createElement('p');
  herbsNoteEl.className = 'pl-muted pl-garden-herbs-note';

  rootEl.append(
    headerEl,
    noteEl,
    previewWrapEl,
    gridEl,
    waterRowEl,
    summaryBoxEl,
    labelRowEl,
    actionsRowEl,
    herbsNoteEl,
  );

  container.replaceChildren(rootEl);

  function syncRovingTabIndex(): void {
    for (let i = 0; i < slotRefs.length; i++) {
      slotRefs[i].button.tabIndex = i === focusedSlot ? 0 : -1;
    }
  }

  function render(): void {
    if (disposed) return;
    const waterSet = new Set(waterSlots);

    // Update grid slots
    for (let i = 0; i < 6; i++) {
      const species = pots[i];
      const spec = POT_SPECS[species];
      const ref = slotRefs[i];
      const isSunny = i < 3;
      const isWatered = waterSet.has(i);
      const isSelected = selectedSlot === i;
      const rowNum = isSunny ? 1 : 2;
      const colNum = (i % 3) + 1;

      ref.name.textContent = spec.label;
      ref.dot.style.background = spec.kind === 'flower' ? spec.petalColor : spec.color;
      ref.dot.style.border = `2px solid ${spec.color}`;
      ref.sunBadge.textContent = isSunny ? 'Sun' : 'Shade';
      ref.waterBadge.hidden = !isWatered;
      ref.waterBadge.textContent = isWatered ? 'Watered' : '';

      ref.button.classList.toggle('is-selected', isSelected);
      ref.button.classList.toggle('is-watered', isWatered);
      ref.button.setAttribute('aria-pressed', String(isSelected));
      ref.button.setAttribute(
        'aria-label',
        `Row ${rowNum}, Column ${colNum}: ${spec.label}, ${isSunny ? 'Sun' : 'Shade'}, ${
          isWatered ? 'Watered' : 'Dry'
        }${isSelected ? ', selected' : ''}`,
      );
      ref.button.style.borderColor = isSelected ? '#ffc077' : '';
      ref.button.style.background = isSelected
        ? 'color-mix(in srgb, #ffc077 18%, transparent)'
        : '';
    }

    syncRovingTabIndex();

    // Update water button & status
    waterBtn.textContent = `Water selected (${waterSlots.length}/${MAX_WATER_SCOOPS})`;
    statusEl.textContent = statusMessage;

    // Update live evaluation summary
    const evaluation = evaluateGardenBox(pots, waterSlots);
    const flowerLabels = evaluation.flowers.map((f) => POT_SPECS[f].label);
    summaryHeadlineEl.textContent = `${evaluation.matchedCount}/6 happy · ${evaluation.summary}`;
    summaryDetailEl.textContent = `Bread Bench herbs: ${
      evaluation.herbs.length > 0 ? evaluation.herbs.join(', ') : 'None'
    } · Kitchen vase flowers: ${flowerLabels.length > 0 ? flowerLabels.join(', ') : 'None'}`;

    // Update canvas preview
    drawBloomPreview(canvasEl, pots, waterSlots, selectedSlot);
    const previewDesc = pots
      .map((sp, idx) => `${POT_SPECS[sp].label} (${idx < 3 ? 'sun' : 'shade'}${waterSet.has(idx) ? ', watered' : ''})`)
      .join('; ');
    canvasEl.setAttribute('aria-label', `Afternoon Bloom Preview: ${previewDesc}`);

    // Update harvested herbs note
    if (harvestedHerbs.length > 0) {
      herbsNoteEl.hidden = false;
      herbsNoteEl.textContent = `Harvested herbs for Bread Bench: ${harvestedHerbs.join(', ')}`;
    } else {
      herbsNoteEl.hidden = true;
      herbsNoteEl.textContent = '';
    }
  }

  render();

  return {
    update(garden: GardenBoxState): void {
      if (disposed) return;
      pots = normalizePots(garden.pots);
      waterSlots = normalizeWaterSlots(garden.waterSlots);
      harvestedHerbs = [...garden.harvestedHerbs];
      selectedSlot = null;
      render();
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      for (const cleanup of cleanups) {
        cleanup();
      }
      cleanups.length = 0;
      container.replaceChildren();
    },
  };
}
