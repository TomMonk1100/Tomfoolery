/**
 * The night sky over the lab. Every star is an experiment, every constellation
 * a bench. Stars push and pull on each other, so you can drag one around.
 */
interface RawNode {
  id: string;
  title: string;
  wing: string;
  wingLabel: string;
  hue: number;
  kind: string;
  summary: string;
  num: string;
  image?: string;
}

interface SimNode extends RawNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ax: number;
  ay: number;
  r: number;
  twinkle: number;
}

const THEMATIC_EDGES: Array<[string, string]> = [
  ['collatz', 'feigenbaum'], ['collatz', 'kaprekar'], ['collatz', 'prime-gaps'],
  ['feigenbaum', 'ising-beta'], ['continued-fractions', 'tilings'], ['tilings', 'monomer-dimer'],
  ['formica', 'langtons-ant'], ['formica', 'flock'], ['flock', 'fireflies'], ['fireflies', 'pulseflies'],
  ['pulseflies', 'hopf'], ['eca', 'langtons-ant'], ['dla', 'sandpile'], ['sandpile', 'perc'],
  ['ising-beta', 'ising-fluct'], ['ising-beta', 'perc'], ['perc', 'grand-unified'],
  ['ising-fluct', 'grand-unified'], ['sir', 'perc'], ['polya-walks', 'grand-unified'],
  ['instinct-field', 'flock'], ['rainbow', 'aurora'], ['rainbow', 'metamers'],
  ['snowflakes', 'dla'], ['tides', 'meanders'], ['shepard', 'dawn-chorus'],
  ['dawn-chorus', 'minstrel'], ['minstrel', 'minstrel-harmony'], ['minstrel', 'minstrel-novelty'],
  ['bouba-kiki', 'metamers'], ['waggle', 'formica'], ['lights-out', 'maze'],
  ['allspark', 'silt'], ['chain', 'night-garden'], ['pip-3d', 'grand-unified'],
];

export function setupConstellation(): void {
  const canvas = document.querySelector<HTMLCanvasElement>('[data-const-canvas]');
  const dataEl = document.querySelector<HTMLScriptElement>('[data-const-data]');
  const card = document.querySelector<HTMLElement>('[data-const-card]');
  if (!canvas || !dataEl || !card || canvas.dataset.ready) return;
  canvas.dataset.ready = 'true';

  const payload = JSON.parse(dataEl.textContent || '{"nodes":[],"wings":[]}') as {
    nodes: RawNode[];
    wings: Array<{ id: string; label: string; hue: number }>;
  };
  if (payload.nodes.length === 0) return;

  const metaEl = card.querySelector<HTMLElement>('[data-const-meta]');
  const titleEl = card.querySelector<HTMLElement>('[data-const-title]');
  const summaryEl = card.querySelector<HTMLElement>('[data-const-summary]');
  const linkEl = card.querySelector<HTMLAnchorElement>('[data-const-link]');
  const pictureEl = card.querySelector<HTMLImageElement>('[data-const-image]');
  const closeBtn = card.querySelector<HTMLButtonElement>('[data-const-close]');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let W = 900;
  let H = 440;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let activeWing = 'all';
  let hovered: SimNode | null = null;
  let dragging: SimNode | null = null;
  let dragMoved = false;
  let opens = true;
  let downX = 0;
  let downY = 0;
  let raf = 0;
  let timer = 0;
  let inView = true;
  let settled = false;
  let staticDirty = true;
  let bgLayer: HTMLCanvasElement | null = null;
  let labelLayer: HTMLCanvasElement | null = null;
  const ctx = canvas.getContext('2d');
  const sky = canvas.closest<HTMLElement>('.stars__sky');
  const labels = new Map(payload.wings.map((w) => [w.id, { ...w, x: 0, y: 0 }]));

  // Anchor centers for each wing around an ellipse
  const wingOrder = payload.wings.map((w) => w.id);
  const anchors = new Map<string, { x: number; y: number }>();

  function computeAnchors() {
    const cx = W / 2;
    const cy = H * 0.5;
    const rx = W * 0.36;
    const ry = H * 0.32;
    wingOrder.forEach((id, idx) => {
      /* A narrow sky zigzags down, so no two benches sit side by side. */
      if (W < 700) {
        anchors.set(id, { x: W * (idx % 2 ? 0.66 : 0.34), y: H * (0.11 + (idx * 0.78) / Math.max(1, wingOrder.length - 1)) });
        return;
      }
      const a = (idx / Math.max(1, wingOrder.length)) * Math.PI * 2 - Math.PI / 2;
      anchors.set(id, { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
    });
  }

  function resize(shouldWake = true) {
    if (!canvas || !canvas.isConnected) {
      cleanup();
      return;
    }
    const rect = canvas.getBoundingClientRect();
    W = Math.max(200, Math.round(rect.width || 900));
    H = Math.round(W < 700 ? W * 1.9 : Math.max(480, Math.min(760, W * 0.47)));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.height = `${H}px`;
    computeAnchors();
    settled = false;
    staticDirty = true;
    if (shouldWake) {
      let maxSpeed = 0;
      for (let i = 0; i < 90; i++) maxSpeed = stepPhysics();
      if (maxSpeed < 0.04) settled = true;
      drawFrame();
      wake();
    }
  }

  resize(false);

  const nodes: SimNode[] = payload.nodes.map((n, i) => {
    const anc = anchors.get(n.wing) ?? { x: W / 2, y: H / 2 };
    const angle = (i * 2.39996) % (Math.PI * 2);
    const dist = 20 + (i % 5) * 14;
    return {
      ...n,
      x: anc.x + Math.cos(angle) * dist,
      y: anc.y + Math.sin(angle) * dist,
      vx: 0,
      vy: 0,
      ax: anc.x,
      ay: anc.y,
      r: 5,
      twinkle: i * 1.7,
    };
  });

  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const edges = THEMATIC_EDGES
    .map(([a, b]) => [nodeById.get(a), nodeById.get(b)] as const)
    .filter((pair): pair is readonly [SimNode, SimNode] => Boolean(pair[0] && pair[1]));
  /* The more lines a star has, the bigger it burns. */
  for (const n of nodes) {
    const links = edges.filter(([a, b]) => a === n || b === n).length;
    n.r = 5 + Math.min(5, links) * 1.25;
  }

  function showCard(n: SimNode | null) {
    if (!card) return;
    if (!n) {
      card.hidden = true;
      return;
    }
    card.hidden = false;
    if (metaEl) metaEl.textContent = `№ ${n.num} · ${n.wingLabel} · ${n.kind}`;
    if (titleEl) titleEl.textContent = n.title;
    if (summaryEl) summaryEl.textContent = n.summary;
    if (linkEl) linkEl.href = `/projects/${n.id}/`;
    if (pictureEl) {
      pictureEl.hidden = !n.image;
      if (n.image) pictureEl.src = n.image;
    }
  }

  function stepPhysics(): number {
    /* Big windows get a roomier sky. */
    const roomy = Math.min(1.75, Math.max(0.62, W / 900));
    const spread = 26 * roomy * roomy, reach = 3600 * roomy * roomy, rest = 90 * roomy;
    for (const n of nodes) {
      const anc = anchors.get(n.wing) ?? { x: W / 2, y: H / 2 };
      if (n !== dragging) {
        n.vx += (anc.x - n.x) * 0.008;
        n.vy += (anc.y - n.y) * 0.008;
      }
    }
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy + 0.01;
        if (d2 < reach) {
          const f = spread / d2;
          const fx = dx * f;
          const fy = dy * f;
          if (a !== dragging) { a.vx -= fx; a.vy -= fy; }
          if (b !== dragging) { b.vx += fx; b.vy += fy; }
        }
      }
    }
    for (const [a, b] of edges) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1;
      const f = (d - rest) * 0.0022;
      const fx = (dx / d) * f;
      const fy = (dy / d) * f;
      if (a !== dragging) { a.vx += fx; a.vy += fy; }
      if (b !== dragging) { b.vx -= fx; b.vy -= fy; }
    }
    let maxSpeed = 0;
    for (const n of nodes) {
      if (n === dragging) continue;
      n.vx *= 0.84;
      n.vy *= 0.84;
      n.x = Math.max(24, Math.min(W - 24, n.x + n.vx));
      n.y = Math.max(24, Math.min(H - 24, n.y + n.vy));
      const speed = Math.hypot(n.vx, n.vy);
      if (speed > maxSpeed) maxSpeed = speed;
    }
    return maxSpeed;
  }

  /* One soft star per colour, drawn once and stamped from then on. */
  const sprites = new Map<number, HTMLCanvasElement>();
  function star(hue: number): HTMLCanvasElement {
    let c = sprites.get(hue);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = 96;
    const g = c.getContext('2d')!;
    const glow = g.createRadialGradient(48, 48, 0, 48, 48, 48);
    glow.addColorStop(0, '#fff');
    glow.addColorStop(0.12, `hsl(${hue} 100% 92%)`);
    glow.addColorStop(0.24, `hsl(${hue} 100% 72% / .8)`);
    glow.addColorStop(0.5, `hsl(${hue} 95% 62% / .24)`);
    glow.addColorStop(1, `hsl(${hue} 90% 60% / 0)`);
    g.fillStyle = glow;
    g.fillRect(0, 0, 96, 96);
    sprites.set(hue, c);
    return c;
  }

  /* A soft cloud of its own colour behind each bench. */
  const mists = new Map<number, HTMLCanvasElement>();
  function mist(hue: number): HTMLCanvasElement {
    let c = mists.get(hue);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const soft = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    soft.addColorStop(0, `hsl(${hue} 85% 58% / .3)`);
    soft.addColorStop(0.55, `hsl(${hue} 80% 52% / .12)`);
    soft.addColorStop(1, `hsl(${hue} 80% 50% / 0)`);
    g.fillStyle = soft;
    g.fillRect(0, 0, 128, 128);
    mists.set(hue, c);
    return c;
  }

  /* Words go in the first spot that covers no star and no other words. */
  type Box = { x: number; y: number; w: number; h: number };
  const overlap = (a: Box, b: Box) =>
    Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  function place(spots: Box[], taken: Box[], self?: SimNode): { box: Box; clear: boolean } {
    let best = spots[0];
    let bestCost = Infinity;
    for (const spot of spots) {
      const box = { ...spot, x: Math.max(6, Math.min(W - spot.w - 6, spot.x)), y: Math.max(4, Math.min(H - spot.h - 4, spot.y)) };
      let cost = 0;
      for (const other of taken) cost += overlap(box, other) * 4;
      for (const n of nodes) if (n !== self) cost += overlap(box, { x: n.x - 7, y: n.y - 7, w: 14, h: 14 });
      if (cost < bestCost) {
        best = box;
        bestCost = cost;
      }
      if (cost === 0) break;
    }
    return { box: best, clear: bestCost < 120 };
  }

  function rebuildStaticLayers() {
    const pw = Math.round(W * dpr);
    const ph = Math.round(H * dpr);
    if (!bgLayer) bgLayer = document.createElement('canvas');
    if (!labelLayer) labelLayer = document.createElement('canvas');
    if (bgLayer.width !== pw || bgLayer.height !== ph) { bgLayer.width = pw; bgLayer.height = ph; }
    if (labelLayer.width !== pw || labelLayer.height !== ph) { labelLayer.width = pw; labelLayer.height = ph; }
    const bctx = bgLayer.getContext('2d');
    const lctx = labelLayer.getContext('2d');
    if (!bctx || !lctx) return;

    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bctx.clearRect(0, 0, W, H);
    for (const label of labels.values()) {
      const own = nodes.filter((n) => n.wing === label.id);
      if (!own.length) continue;
      const xs = own.map((n) => n.x), ys = own.map((n) => n.y);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
      /* Never past the edge of the canvas, where it would stop in a straight line. */
      const rw = Math.min((Math.max(...xs) - Math.min(...xs)) * 0.95 + 70, cx, W - cx);
      const rh = Math.min((Math.max(...ys) - Math.min(...ys)) * 0.95 + 70, cy, H - cy);
      bctx.globalAlpha = activeWing === 'all' ? 1 : activeWing === label.id ? 1 : 0.25;
      bctx.drawImage(mist(label.hue), cx - rw, cy - rh, rw * 2, rh * 2);
    }
    bctx.globalAlpha = 1;

    /* Each line runs from one star's colour to the other's. */
    bctx.lineCap = 'round';
    for (const [a, b] of edges) {
      const inWing = activeWing === 'all' || a.wing === activeWing || b.wing === activeWing;
      const isLit = hovered && (a.id === hovered.id || b.id === hovered.id);
      const fade = isLit ? 0.95 : inWing ? (a.wing === b.wing ? 0.62 : 0.4) : 0.08;
      const wash = bctx.createLinearGradient(a.x, a.y, b.x, b.y);
      wash.addColorStop(0, isLit ? `rgba(255, 214, 120, ${fade})` : `hsl(${a.hue} 90% 80% / ${fade})`);
      wash.addColorStop(1, isLit ? `rgba(255, 214, 120, ${fade})` : `hsl(${b.hue} 90% 80% / ${fade})`);
      bctx.strokeStyle = wash;
      bctx.lineWidth = isLit ? 2.4 : 1.5;
      bctx.setLineDash(a.wing === b.wing || isLit ? [] : [2, 6]);
      bctx.beginPath();
      bctx.moveTo(a.x, a.y);
      bctx.lineTo(b.x, b.y);
      bctx.stroke();
    }
    bctx.setLineDash([]);

    lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    lctx.clearRect(0, 0, W, H);
    /* The name of each bench: above its own stars, or below if that's taken. */
    const taken: Box[] = [];
    const small = W < 700;
    lctx.textAlign = 'center';
    lctx.lineJoin = 'round';
    lctx.strokeStyle = 'rgba(6, 10, 34, .8)';
    lctx.lineWidth = 4;
    for (const label of labels.values()) {
      const own = nodes.filter((n) => n.wing === label.id);
      if (!own.length) continue;
      const x = own.reduce((s, n) => s + n.x, 0) / own.length;
      const top = Math.min(...own.map((n) => n.y));
      const bottom = Math.max(...own.map((n) => n.y));
      lctx.font = `520 ${small ? 15 : 19}px "Shantell Sans Variable", cursive`;
      const w = lctx.measureText(label.label).width + 8;
      const h = small ? 20 : 25;
      const gap = small ? 11 : 16;
      const { box } = place(
        [0, -0.4, 0.4].flatMap((shift) => [
          { x: x - w / 2 + shift * w, y: top - gap - h, w, h },
          { x: x - w / 2 + shift * w, y: bottom + gap, w, h },
        ]),
        taken,
      );
      taken.push(box);
      lctx.fillStyle = `hsl(${label.hue} 80% 84% / ${activeWing === 'all' || activeWing === label.id ? (hovered && hovered.wing !== label.id ? 0.55 : 0.96) : 0.2})`;
      lctx.strokeText(label.label, box.x + box.w / 2, box.y + h - 6);
      lctx.fillText(label.label, box.x + box.w / 2, box.y + h - 6);
    }

    /* Star names: the one in hand first, so it always gets a place. */
    lctx.font = `700 ${small ? 14 : 15}px "Overpass Variable", sans-serif`;
    lctx.textAlign = 'left';
    const named = nodes
      .filter((n) => n === hovered || (activeWing === 'all' ? n.id === 'grand-unified' : n.wing === activeWing))
      .sort((a, b) => Number(b === hovered) - Number(a === hovered));
    for (const n of named) {
      const w = lctx.measureText(n.title).width + 6;
      const h = 19;
      const { box, clear } = place(
        [
          { x: n.x + 12, y: n.y - h / 2, w, h },
          { x: n.x - 12 - w, y: n.y - h / 2, w, h },
          { x: n.x - w / 2, y: n.y + 11, w, h },
          { x: n.x - w / 2, y: n.y - 11 - h, w, h },
          { x: n.x - 4, y: n.y + 12, w, h },
          { x: n.x + 4 - w, y: n.y - 12 - h, w, h },
        ],
        taken,
        n,
      );
      /* A crowded name stays off until its star is picked. */
      if (!clear && n !== hovered) continue;
      taken.push(box);
      lctx.strokeText(n.title, box.x + 3, box.y + 14);
      lctx.fillStyle = n === hovered ? '#FFDD94' : `rgba(248, 239, 221, ${hovered ? 0.6 : 0.95})`;
      lctx.fillText(n.title, box.x + 3, box.y + 14);
    }
    staticDirty = false;
  }

  function drawFrame() {
    if (!canvas || !canvas.isConnected || !ctx) return;
    if (staticDirty || !bgLayer || !labelLayer) rebuildStaticLayers();
    const t = reducedMotion ? 0 : performance.now() / 1000;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (bgLayer) ctx.drawImage(bgLayer, 0, 0, W, H);

    const neighbors = new Set<string>();
    if (hovered) {
      neighbors.add(hovered.id);
      for (const [a, b] of edges) {
        if (a.id === hovered.id) neighbors.add(b.id);
        if (b.id === hovered.id) neighbors.add(a.id);
      }
    }

    for (const n of nodes) {
      const matchesWing = activeWing === 'all' || n.wing === activeWing;
      const isHot = hovered && neighbors.has(n.id);
      const alpha = !matchesWing ? 0.18 : hovered ? (isHot ? 1 : 0.5) : 1;
      const beat = Math.sin(t * 1.9 + n.twinkle);
      const size = n.r * (n === hovered ? 11 : 8) * (1 + 0.1 * beat) * (W < 700 ? 0.72 : 1);
      ctx.globalAlpha = alpha * (0.86 + 0.14 * Math.sin(t * 1.3 + n.twinkle * 2));
      ctx.drawImage(star(n.hue), n.x - size / 2, n.y - size / 2, size, size);
      /* The big ones throw four thin points of light. */
      if (n.r >= 8 || n === hovered) {
        const arm = size * (0.34 + 0.07 * beat);
        ctx.strokeStyle = `hsl(${n.hue} 100% 92% / ${alpha * 0.75})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(n.x - arm, n.y);
        ctx.lineTo(n.x + arm, n.y);
        ctx.moveTo(n.x, n.y - arm);
        ctx.lineTo(n.x, n.y + arm);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    if (labelLayer) ctx.drawImage(labelLayer, 0, 0, W, H);
  }

  function stepAndDraw() {
    if (!canvas || !canvas.isConnected) {
      cleanup();
      return;
    }
    if (document.hidden || !inView) {
      raf = 0;
      clearTimeout(timer);
      timer = 0;
      return;
    }
    let maxSpeed = 0;
    if (!settled || dragging) {
      maxSpeed = stepPhysics();
      staticDirty = true;
      settled = !dragging && maxSpeed < 0.04;
    }
    drawFrame();
    raf = 0;
    if (dragging || !settled) raf = requestAnimationFrame(stepAndDraw);
    /* Once the stars settle they only twinkle, a few times a second. */
    else timer = window.setTimeout(wake, 80);
  }

  function wake() {
    if (!canvas || !canvas.isConnected) return;
    if (reducedMotion) {
      drawFrame();
      return;
    }
    if (!raf && !document.hidden && inView) {
      clearTimeout(timer);
      timer = 0;
      raf = requestAnimationFrame(stepAndDraw);
    }
  }

  function canvasPoint(clientX: number, clientY: number): { x: number; y: number } {
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const sx = rect.width > 0 ? W / rect.width : 1;
    const sy = rect.height > 0 ? H / rect.height : 1;
    return {
      x: (clientX - rect.left) * sx,
      y: (clientY - rect.top) * sy,
    };
  }

  function pickNode(clientX: number, clientY: number, reach = 18): SimNode | null {
    if (!canvas) return null;
    const { x, y } = canvasPoint(clientX, clientY);
    let best: SimNode | null = null;
    let bestD = reach;
    for (const n of nodes) {
      if (activeWing !== 'all' && n.wing !== activeWing) continue;
      const d = Math.hypot(n.x - x, n.y - y);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const touch = e.pointerType !== 'mouse';
    const hit = pickNode(e.clientX, e.clientY, touch ? 26 : 18);
    if (hit) {
      /* A finger has no hover, so the first tap only shows the card. */
      opens = !touch || (hovered === hit && !card.hidden);
      const pt = canvasPoint(e.clientX, e.clientY);
      dragging = hit;
      settled = false;
      dragMoved = false;
      downX = pt.x;
      downY = pt.y;
      hovered = hit;
      staticDirty = true;
      showCard(hit);
      canvas.setPointerCapture(e.pointerId);
      wake();
    } else {
      hovered = null;
      staticDirty = true;
      showCard(null);
      drawFrame();
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (dragging) {
      const pt = canvasPoint(e.clientX, e.clientY);
      if (!dragMoved && Math.hypot(pt.x - downX, pt.y - downY) > 6) {
        dragMoved = true;
      }
      if (dragMoved) {
        dragging.x = Math.max(20, Math.min(W - 20, pt.x));
        dragging.y = Math.max(20, Math.min(H - 20, pt.y));
        dragging.vx = 0;
        dragging.vy = 0;
        settled = false;
        staticDirty = true;
        wake();
      }
      return;
    }
    const hit = pickNode(e.clientX, e.clientY);
    if (hit !== hovered) {
      hovered = hit;
      staticDirty = true;
      canvas.style.cursor = hit ? 'pointer' : 'grab';
      if (hit) showCard(hit);
      drawFrame();
    }
  });

  canvas.addEventListener('pointerup', (e) => {
    if (dragging && !dragMoved && opens) {
      window.location.assign(`/projects/${dragging.id}/`);
    }
    dragging = null;
    if (canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    wake();
  });

  canvas.addEventListener('pointercancel', (e) => {
    /* The finger was scrolling the page, not picking a star. */
    if (dragging && !dragMoved) {
      hovered = null;
      staticDirty = true;
      showCard(null);
    }
    dragging = null;
    dragMoved = false;
    if (canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    wake();
  });

  const dismissCard = (returnFocus = false) => {
    hovered = null;
    staticDirty = true;
    showCard(null);
    drawFrame();
    if (returnFocus) canvas.focus();
  };

  canvas.addEventListener('keydown', (e) => {
    const visible = activeWing === 'all' ? nodes : nodes.filter((n) => n.wing === activeWing);
    if (visible.length === 0) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      const idx = hovered ? visible.indexOf(hovered) : -1;
      hovered = visible[(idx + 1) % visible.length];
      staticDirty = true;
      showCard(hovered);
      drawFrame();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      const idx = hovered ? visible.indexOf(hovered) : 0;
      hovered = visible[(idx - 1 + visible.length) % visible.length];
      staticDirty = true;
      showCard(hovered);
      drawFrame();
    } else if ((e.key === 'Enter' || e.key === ' ') && hovered) {
      e.preventDefault();
      window.location.assign(`/projects/${hovered.id}/`);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      dismissCard(true);
    }
  });

  const onSkyKeydown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && e.target !== canvas && (!card.hidden || hovered)) {
      e.preventDefault();
      dismissCard(true);
    }
  };
  sky?.addEventListener('keydown', onSkyKeydown);

  closeBtn?.addEventListener('click', () => dismissCard(true));

  const wingButtons = document.querySelectorAll<HTMLButtonElement>('[data-const-wing]');
  wingButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeWing = btn.dataset.constWing ?? 'all';
      staticDirty = true;
      wingButtons.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      if (hovered && activeWing !== 'all' && hovered.wing !== activeWing) {
        hovered = null;
        showCard(null);
      }
      drawFrame();
    });
  });

  const onVisibility = () => {
    if (!canvas || !canvas.isConnected) {
      cleanup();
      return;
    }
    if (document.hidden) {
      clearTimeout(timer);
      timer = 0;
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    } else {
      wake();
    }
  };

  let io: IntersectionObserver | null = null;
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver(
      (entries) => {
        inView = entries.some((entry) => entry.isIntersecting);
        if (inView) wake();
        else {
          clearTimeout(timer);
          timer = 0;
          if (raf) {
            cancelAnimationFrame(raf);
            raf = 0;
          }
        }
      },
      { rootMargin: '80px 0px' }
    );
    io.observe(canvas);
  }

  const watcher = new ResizeObserver(() => {
    if (canvas.clientWidth && canvas.clientWidth !== W) resize(true);
  });

  function cleanup() {
    clearTimeout(timer);
    timer = 0;
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    watcher.disconnect();
    sky?.removeEventListener('keydown', onSkyKeydown);
    document.removeEventListener('visibilitychange', onVisibility);
    document.removeEventListener('astro:before-swap', cleanup);
    io?.disconnect();
  }

  watcher.observe(canvas);
  document.addEventListener('visibilitychange', onVisibility);
  document.addEventListener('astro:before-swap', cleanup, { once: true });

  /* Let the stars find their places before anyone sees them. */
  let initSpeed = 0;
  for (let i = 0; i < 90; i++) initSpeed = stepPhysics();
  settled = initSpeed < 0.04;
  staticDirty = true;
  drawFrame();
  void document.fonts.ready.then(() => { staticDirty = true; drawFrame(); });
  wake();
}
