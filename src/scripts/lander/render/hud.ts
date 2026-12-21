import { terrainYAt } from '../levels';
import { assessApproach } from '../landing';
import type { AbilityDef, LevelConfig, ShipStats, Terrain } from '../types';

export interface HudEls {
  fuel: HTMLElement;
  fuelBar: HTMLElement;
  altitude: HTMLElement;
  speed: HTMLElement;
  limit?: HTMLElement;
  drift?: HTMLElement;
  level: HTMLElement;
  best: HTMLElement;
  stardust: HTMLElement;
  attitude?: HTMLElement;
  landing?: HTMLElement;
  streak?: HTMLElement;
  crew?: HTMLElement;
  ships?: HTMLElement;
}

export interface UpdateHudParams {
  hud: HudEls;
  ship: { x: number; y: number; vx: number; vy: number; angle: number; fuel: number };
  stats: ShipStats;
  terrain: Terrain | undefined;
  levelIndex: number;
  cfg: LevelConfig | undefined;
  bestFor: () => number;
  stardust: number;
  streak?: number;
  crew: string;   // aboard / total this level
  ships: number;  // including the one in play
  // Narrow-viewport mode: drop the level *name* from the LVL chip ("3"
  // instead of "3 — First Light") so the HUD row never wraps or overlaps
  // the ALT/SPD chips on phone-width canvases.
  compact?: boolean;
}

// §8.7 DOM discipline: only touch the DOM when the value being displayed
// actually changed. `textContent = sameString` is not a no-op in the
// browser — it still triggers style/layout invalidation on that node — so
// at 120 physics ticks/sec (updateHud is called once per rendered frame,
// but several of these values are steady for many consecutive frames:
// level/best/stardust change only a few times per run) skipping the write
// when nothing changed avoids a meaningful amount of pointless layout work.
function setText(el: HTMLElement | undefined | null, next: string): void {
  if (!el) return;
  if (el.textContent !== next) el.textContent = next;
}

function setStyle<K extends keyof CSSStyleDeclaration>(
  el: HTMLElement | undefined | null, prop: K, next: CSSStyleDeclaration[K]
): void {
  if (!el) return;
  if (el.style[prop] !== next) el.style[prop] = next;
}

export function updateHud(p: UpdateHudParams) {
  const { hud, ship, stats, terrain, levelIndex, cfg, bestFor, stardust, compact } = p;
  if (!hud.fuel) return;
  setText(hud.fuel, `${Math.round(ship.fuel)}`);
  if (hud.fuelBar) {
    setStyle(hud.fuelBar, 'width', `${Math.max(0, Math.min(100, (ship.fuel / stats.maxFuel) * 100))}%`);
  }
  setText(hud.altitude, terrain ? `${Math.max(0, Math.round(terrainYAt(terrain.points, ship.x) - ship.y))}m` : '—');
  const approach = terrain && assessApproach(ship, terrain, stats);
  const speed = approach?.landing.totalSpeed ?? Math.hypot(ship.vx, ship.vy);
  const limit = approach?.limit ?? stats.landingSpeedTol;
  setText(hud.limit, `<${Math.ceil(limit)}`);
  setText(hud.speed, `${Math.round(speed)} u/s`);
  setText(hud.drift, `${Math.round(Math.abs(approach?.relativeX ?? ship.vx))} u/s`);
  setStyle(hud.speed, 'color', speed < limit * 0.8 ? '#74efbf' : speed < limit ? '#ffca63' : '#ff8657');
  setText(hud.level, compact ? `${levelIndex + 1}` : `${levelIndex + 1} — ${cfg?.name ?? ''}`);
  if (hud.best) setText(hud.best, `${bestFor() || '—'}`);
  if (hud.stardust) setText(hud.stardust, `${stardust}`);
  setText(hud.attitude, `${Math.round((approach?.landing.angle ?? 0) * 180 / Math.PI)}°`);
  if (hud.landing && approach) setText(hud.landing, guidance(approach, ship));
  setText(hud.crew, p.crew);
  setText(hud.ships, `${p.ships}`);
  if (hud.streak) {
    const s = p.streak ?? 0;
    const mult = Math.min(2.0, 1.0 + Math.max(0, s - 1) * 0.15);
    setText(hud.streak, s >= 2 ? `${s}× (${mult.toFixed(2)}×✨)` : s === 1 ? '1 CLEAN' : '—');
  }
}

export function guidance(approach: ReturnType<typeof assessApproach>, ship: { x: number; vy: number }) {
  switch (approach.landing.reason) {
    case 'safe': return 'PAD LOCK';
    case 'off-pad': return ship.x < approach.target.xStart ? 'PAD →' : '← PAD';
    case 'tilt': return 'LEVEL OUT';
    case 'horizontal-speed': return 'REDUCE DRIFT';
    case 'vertical-speed': return ship.vy > 0 ? `THRUST · <${Math.ceil(approach.limit)}` : 'COAST';
    default: return 'SLOW DOWN';
  }
}

// ---------------------------------------------------------------------------
// v13 Diegetic Flight Ring around the lander:
// Keeps the pilot's eyes on the ship during tense final approach with:
//   1. Live velocity vector arrow (green / amber / red by landing envelope)
//   2. Final approach guidance below 200m
//   3. Pulsing low-fuel warning arc below 20% fuel
//   4. Aerodynamic re-entry heat bow-wave when falling fast (vy > 105 u/s)
// ---------------------------------------------------------------------------
export function drawDiegeticFlightHud(
  ctx: CanvasRenderingContext2D,
  ship: { x: number; y: number; vx: number; vy: number; angle: number; fuel: number; thrusting: boolean },
  stats: ShipStats,
  terrain: Terrain | undefined,
  t: number,
  approach: ReturnType<typeof assessApproach>,
  scale: number,
  textScale = 1,
  aiming = true // false over a pad there is no reason to visit again
): void {
  if (!terrain) return;
  const c = ctx;
  const alt = Math.max(0, terrainYAt(terrain.points, ship.x) - ship.y);
  const { landing, relativeX, limit } = approach;
  const fuelRatio = stats.maxFuel > 0 ? ship.fuel / stats.maxFuel : 1;
  const radius = 18 * scale;
  const color = landing.totalSpeed >= limit ? '#ff8657' : landing.safe ? '#74efbf' : '#ffca63';
  c.save();
  c.translate(ship.x, ship.y);

  // Place the velocity pointer outside the legs even at desktop zoom.
  const heading = Math.atan2(ship.vy, relativeX);
  const inPlume = ship.thrusting && Math.sin(heading - ship.angle) > 0.94;
  const underLabel = alt < 200 && Math.sin(heading) < -0.82;
  if (landing.totalSpeed > 10 && alt > radius + 14 && !inPlume && !underLabel) {
    c.save();
    c.rotate(heading);
    c.translate(radius, 0);
    c.fillStyle = color;
    c.strokeStyle = '#091326';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(10, 0); c.lineTo(0, -5); c.lineTo(2, 0); c.lineTo(0, 5);
    c.closePath(); c.stroke(); c.fill();
    c.restore();
  }

  // One actionable instruction, above the antenna and clear of the pad.
  // Between pads there is nothing to land on, so there is nothing to say.
  const reach = Math.abs((approach.target.xStart + approach.target.xEnd) / 2 - ship.x);
  if (alt < 260 && reach < 170 && (aiming || landing.reason !== 'off-pad')) {
    const label = guidance(approach, ship);
    c.save();
    c.font = 'bold 12px "JetBrains Mono Variable", Menlo, monospace';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const half = Math.ceil(c.measureText(label).width / 2) + 9;
    c.translate(0, -Math.round(radius + 22));
    c.scale(textScale, textScale);
    c.fillStyle = '#091326';
    c.fillRect(-half, -10, half * 2, 20);
    c.fillStyle = landing.safe ? '#74efbf' : landing.reason === 'off-pad' ? '#ffca63' : '#ff9872';
    c.fillRect(-half, -10, 2, 20);
    c.fillText(label, 0, 1);
    c.restore();
  }

  // 3. Low-fuel pulsing amber arc (< 20%)
  if (fuelRatio < 0.2 && ship.fuel > 0) {
    const pulse = 0.45 + 0.55 * Math.abs(Math.sin(t * 7.5));
    c.strokeStyle = `rgba(232, 132, 56, ${(0.78 * pulse).toFixed(3)})`;
    c.lineWidth = 2.1;
    c.beginPath();
    c.arc(0, 0, radius, -Math.PI * 0.8, -Math.PI * 0.2);
    c.stroke();
  }

  // 4. Aerodynamic re-entry heat bow-wave when plummeting fast (vy > 105)
  if (ship.vy > 105) {
    const heat = Math.min(1, (ship.vy - 105) / 85);
    const grad = c.createRadialGradient(0, 12, 3, 0, 15, 22);
    grad.addColorStop(0, `rgba(255, 214, 120, ${(0.55 * heat).toFixed(3)})`);
    grad.addColorStop(0.5, `rgba(236, 108, 48, ${(0.34 * heat).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(236, 108, 48, 0)');
    c.fillStyle = grad;
    c.beginPath();
    c.arc(0, 12, 22, 0.1 * Math.PI, 0.9 * Math.PI);
    c.fill();
  }

  c.restore();
}

// ---------------------------------------------------------------------------
// lander-v10 commit 4a (§6.2): active-ability cooldown pips.
//
// Small pips drawn above the fuel bar, one per owned ability def, filled
// proportionally to (maxCooldown - cooldown) / maxCooldown (i.e. full when
// charges are ready). Only drawn when stats.abilityDefs.length > 0 — a
// no-op today since no upgrade populates abilityDefs yet, but the draw path
// is ready for Commit 4b.
// ---------------------------------------------------------------------------
export function drawAbilityPips(
  ctx: CanvasRenderingContext2D, abilityDefs: AbilityDef[], x: number, y: number
) {
  if (!abilityDefs || abilityDefs.length === 0) return;
  const c = ctx;
  const pipW = 14;
  const pipH = 4;
  const gap = 3;
  c.save();
  abilityDefs.forEach((def, i) => {
    const px = x + i * (pipW + gap);
    const ready = def.charges > 0;
    c.fillStyle = 'rgba(34, 24, 8, 0.6)';
    c.fillRect(px, y, pipW, pipH);
    const frac = def.maxCooldown > 0 ? Math.max(0, Math.min(1, (def.maxCooldown - def.cooldown) / def.maxCooldown)) : 1;
    c.fillStyle = ready ? '#94B03D' : '#7BA7C7';
    c.fillRect(px, y, pipW * frac, pipH);
    c.strokeStyle = '#221808';
    c.lineWidth = 0.6;
    c.strokeRect(px, y, pipW, pipH);
  });
  c.restore();
}
