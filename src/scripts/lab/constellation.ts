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
  let downX = 0;
  let downY = 0;
  let raf = 0;
  let timer = 0;
  let inView = true;
  const labels = new Map(payload.wings.map((w) => [w.id, { ...w, x: 0, y: 0 }]));

  // Anchor centers for each wing around an ellipse
  const wingOrder = payload.wings.map((w) => w.id);
  const anchors = new Map<string, { x: number; y: number }>();

  function computeAnchors() {
    const cx = W / 2;
    const cy = H * (W < 700 ? 0.46 : 0.44);
    const rx = W < 700 ? W * 0.26 : W * 0.35;
    const ry = H * (W < 700 ? 0.36 : 0.27);
    wingOrder.forEach((id, idx) => {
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
    H = Math.round(W < 700 ? W * 1.55 : Math.max(480, Math.min(760, W * 0.47)));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.height = `${H}px`;
    computeAnchors();
    if (shouldWake) {
      for (let i = 0; i < 90; i++) stepPhysics();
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
      r: n.id === 'grand-unified' ? 9 : 5,
      twinkle: i * 1.7,
    };
  });

  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const edges = THEMATIC_EDGES
    .map(([a, b]) => [nodeById.get(a), nodeById.get(b)] as const)
    .filter((pair): pair is readonly [SimNode, SimNode] => Boolean(pair[0] && pair[1]));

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
    const spread = 18 * roomy * roomy, reach = 2600 * roomy * roomy, rest = 75 * roomy;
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
    glow.addColorStop(0.1, `hsl(${hue} 100% 88%)`);
    glow.addColorStop(0.2, `hsl(${hue} 92% 68% / .55)`);
    glow.addColorStop(0.5, `hsl(${hue} 90% 60% / .14)`);
    glow.addColorStop(1, `hsl(${hue} 90% 60% / 0)`);
    g.fillStyle = glow;
    g.fillRect(0, 0, 96, 96);
    sprites.set(hue, c);
    return c;
  }

  function drawFrame() {
    if (!canvas || !canvas.isConnected) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const t = reducedMotion ? 0 : performance.now() / 1000;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const neighbors = new Set<string>();
    if (hovered) {
      neighbors.add(hovered.id);
      for (const [a, b] of edges) {
        if (a.id === hovered.id) neighbors.add(b.id);
        if (b.id === hovered.id) neighbors.add(a.id);
      }
    }

    ctx.lineCap = 'round';
    for (const [a, b] of edges) {
      const inWing = activeWing === 'all' || a.wing === activeWing || b.wing === activeWing;
      const isLit = hovered && (a.id === hovered.id || b.id === hovered.id);
      ctx.strokeStyle = isLit ? 'rgba(255, 206, 106, .9)' : inWing ? 'rgba(190, 200, 255, .26)' : 'rgba(190, 200, 255, .06)';
      ctx.lineWidth = isLit ? 2 : 1.1;
      ctx.setLineDash(isLit ? [] : [1, 6]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    /* The name of each bench, written above its own stars. */
    ctx.textAlign = 'center';
    for (const label of labels.values()) {
      const own = nodes.filter((n) => n.wing === label.id);
      if (!own.length) continue;
      const x = own.reduce((s, n) => s + n.x, 0) / own.length;
      const y = Math.min(...own.map((n) => n.y)) - (W < 700 ? 13 : 24);
      ctx.font = `520 ${W < 700 ? 14 : 19}px "Shantell Sans Variable", cursive`;
      ctx.fillStyle = `hsl(${label.hue} 80% 82% / ${activeWing === 'all' || activeWing === label.id ? (hovered && hovered.wing !== label.id ? 0.45 : 0.92) : 0.16})`;
      const half = ctx.measureText(label.label).width / 2 + 8;
      ctx.fillText(label.label, Math.max(half, Math.min(W - half, x)), Math.max(18, y));
    }

    for (const n of nodes) {
      const matchesWing = activeWing === 'all' || n.wing === activeWing;
      const isHot = hovered && neighbors.has(n.id);
      const alpha = !matchesWing ? 0.18 : hovered ? (isHot ? 1 : 0.42) : 0.96;
      const size = n.r * (n === hovered ? 10 : 7) * (1 + 0.09 * Math.sin(t * 2.1 + n.twinkle)) * (W < 700 ? 0.8 : 1);
      ctx.globalAlpha = alpha * (0.88 + 0.12 * Math.sin(t * 1.3 + n.twinkle * 2));
      ctx.drawImage(star(n.hue), n.x - size / 2, n.y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;

    ctx.font = `700 ${W < 700 ? 13 : 15}px "Overpass Variable", sans-serif`;
    ctx.lineJoin = 'round';
    for (const n of nodes) {
      const matchesWing = activeWing === 'all' || n.wing === activeWing;
      if (!(n === hovered || n.id === 'grand-unified' || (activeWing !== 'all' && matchesWing))) continue;
      const alignRight = n.x > W * 0.58;
      ctx.textAlign = alignRight ? 'right' : 'left';
      ctx.strokeStyle = 'rgba(6, 10, 34, .85)';
      ctx.lineWidth = 4;
      const x = n.x + (alignRight ? -14 : 14);
      ctx.strokeText(n.title, x, n.y + 5);
      ctx.fillStyle = n === hovered ? '#FFDD94' : `rgba(248, 239, 221, ${hovered ? 0.6 : 0.95})`;
      ctx.fillText(n.title, x, n.y + 5);
    }
  }

  function stepAndDraw() {
    if (!canvas || !canvas.isConnected) {
      cleanup();
      return;
    }
    if (document.hidden || !inView) {
      raf = 0;
      return;
    }
    const maxSpeed = stepPhysics();
    drawFrame();
    raf = 0;
    if (dragging || maxSpeed >= 0.04) raf = requestAnimationFrame(stepAndDraw);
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

  function pickNode(clientX: number, clientY: number): SimNode | null {
    if (!canvas) return null;
    const { x, y } = canvasPoint(clientX, clientY);
    let best: SimNode | null = null;
    let bestD = 18;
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
    const hit = pickNode(e.clientX, e.clientY);
    if (hit) {
      const pt = canvasPoint(e.clientX, e.clientY);
      dragging = hit;
      dragMoved = false;
      downX = pt.x;
      downY = pt.y;
      hovered = hit;
      showCard(hit);
      canvas.setPointerCapture(e.pointerId);
      wake();
    } else {
      hovered = null;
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
        wake();
      }
      return;
    }
    const hit = pickNode(e.clientX, e.clientY);
    if (hit !== hovered) {
      hovered = hit;
      canvas.style.cursor = hit ? 'pointer' : 'grab';
      if (hit) showCard(hit);
      drawFrame();
    }
  });

  canvas.addEventListener('pointerup', (e) => {
    if (dragging && !dragMoved) {
      window.location.assign(`/projects/${dragging.id}/`);
    }
    dragging = null;
    if (canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    wake();
  });

  canvas.addEventListener('pointercancel', (e) => {
    dragging = null;
    dragMoved = false;
    if (canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    wake();
  });

  canvas.addEventListener('keydown', (e) => {
    const visible = activeWing === 'all' ? nodes : nodes.filter((n) => n.wing === activeWing);
    if (visible.length === 0) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      const idx = hovered ? visible.indexOf(hovered) : -1;
      hovered = visible[(idx + 1) % visible.length];
      showCard(hovered);
      drawFrame();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      const idx = hovered ? visible.indexOf(hovered) : 0;
      hovered = visible[(idx - 1 + visible.length) % visible.length];
      showCard(hovered);
      drawFrame();
    } else if ((e.key === 'Enter' || e.key === ' ') && hovered) {
      e.preventDefault();
      window.location.assign(`/projects/${hovered.id}/`);
    } else if (e.key === 'Escape') {
      hovered = null;
      showCard(null);
      drawFrame();
    }
  });

  closeBtn?.addEventListener('click', () => {
    hovered = null;
    showCard(null);
    drawFrame();
  });

  const wingButtons = document.querySelectorAll<HTMLButtonElement>('[data-const-wing]');
  wingButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeWing = btn.dataset.constWing ?? 'all';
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
        else if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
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
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    watcher.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
    document.removeEventListener('astro:before-swap', cleanup);
    io?.disconnect();
  }

  watcher.observe(canvas);
  document.addEventListener('visibilitychange', onVisibility);
  document.addEventListener('astro:before-swap', cleanup, { once: true });

  /* Let the stars find their places before anyone sees them. */
  for (let i = 0; i < 90; i++) stepPhysics();
  drawFrame();
  void document.fonts.ready.then(drawFrame);
  wake();
}
