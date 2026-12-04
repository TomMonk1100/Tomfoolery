import { terrainYAt } from '../levels';
import { evaluateLanding } from '../landing';
import type { AbilityDef, LevelConfig, ShipStats, Terrain } from '../types';

export interface HudEls {
  fuel: HTMLElement;
  fuelBar: HTMLElement;
  altitude: HTMLElement;
  speed: HTMLElement;
  drift?: HTMLElement;
  level: HTMLElement;
  best: HTMLElement;
  stardust: HTMLElement;
  attitude?: HTMLElement;
  landing?: HTMLElement;
  streak?: HTMLElement;
}

export interface UpdateHudParams {
  hud: HudEls;
  ship: { x: number; y: number; vx: number; vy: number; fuel: number };
  stats: ShipStats;
  terrain: Terrain | undefined;
  levelIndex: number;
  cfg: LevelConfig | undefined;
  bestFor: () => number;
  stardust: number;
  streak?: number;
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
  const speed = Math.abs(ship.vy);
  const drift = Math.abs(ship.vx);
  setText(hud.speed, `${Math.round(speed)} u/s`);
  setText(hud.drift, `${Math.round(drift)} u/s`);
  setStyle(hud.speed, 'color',
    speed < stats.landingSpeedTol * 0.8 ? '#94B03D' :
    speed < stats.landingSpeedTol ? '#D9A441' : '#C97B3D');
  setText(hud.level, compact ? `${levelIndex + 1}` : `${levelIndex + 1} — ${cfg?.name ?? ''}`);
  if (hud.best) setText(hud.best, `${bestFor() || '—'}`);
  if (hud.stardust) setText(hud.stardust, `${stardust}`);
  const attitude = Math.round(Math.abs((ship as { angle?: number }).angle ?? 0) * 180 / Math.PI);
  setText(hud.attitude, `${attitude}°`);
  const altitude = terrain ? Math.max(0, terrainYAt(terrain.points, ship.x) - ship.y) : Infinity;
  const onPad = !!terrain && ship.x > terrain.pad.xStart - stats.padBonus / 2 && ship.x < terrain.pad.xEnd + stats.padBonus / 2;
  const evaluation = evaluateLanding({
    vx: ship.vx, vy: ship.vy, angle: (ship as { angle?: number }).angle ?? 0, onPad,
    speedTolerance: stats.landingSpeedTol, angleTolerance: stats.landingAngleTol,
    padVelocity: onPad && terrain ? { vx: terrain.pad.vx, vy: 0 } : undefined,
  });
  const status = altitude >= 180 ? 'APPROACH' : evaluation.safe ? 'WITHIN LIMITS' : evaluation.reason === 'off-pad' ? 'LINE UP' : evaluation.reason === 'combined-speed' ? 'COMBINED SPEED' : evaluation.reason === 'vertical-speed' ? 'SLOW DESCENT' : evaluation.reason === 'horizontal-speed' ? 'REDUCE DRIFT' : 'LEVEL OUT';
  setText(hud.landing, status);
  if (hud.streak) {
    const s = p.streak ?? 0;
    const mult = Math.min(2.0, 1.0 + Math.max(0, s - 1) * 0.15);
    setText(hud.streak, s >= 2 ? `${s}× (${mult.toFixed(2)}×✨)` : s === 1 ? '1 CLEAN' : '—');
  }
}

// ---------------------------------------------------------------------------
// v13 Diegetic Flight Ring around the lander:
// Keeps the pilot's eyes on the ship during tense final approach with:
//   1. Live velocity vector arrow (green / amber / red by landing envelope)
//   2. Glide-slope pad alignment chevron below 220m
//   3. Pulsing low-fuel warning arc below 20% fuel
//   4. Aerodynamic re-entry heat bow-wave when falling fast (vy > 105 u/s)
// ---------------------------------------------------------------------------
export function drawDiegeticFlightHud(
  ctx: CanvasRenderingContext2D,
  ship: { x: number; y: number; vx: number; vy: number; angle: number; fuel: number },
  stats: ShipStats,
  terrain: Terrain | undefined,
  t: number
): void {
  if (!terrain) return;
  const c = ctx;
  const alt = Math.max(0, terrainYAt(terrain.points, ship.x) - ship.y);
  const speed = Math.hypot(ship.vx, ship.vy);
  const fuelRatio = stats.maxFuel > 0 ? ship.fuel / stats.maxFuel : 1;

  c.save();
  c.translate(ship.x, ship.y);

  // 1. Velocity vector arrow (shows exact drift + descent direction)
  if (speed > 10) {
    const vAng = Math.atan2(ship.vy, ship.vx);
    const len = Math.min(34, 15 + speed * 0.16);
    const safeSpeed = Math.abs(ship.vy) < stats.landingSpeedTol * 0.85 && Math.abs(ship.vx) < stats.landingSpeedTol * 0.85;
    const warnSpeed = Math.abs(ship.vy) < stats.landingSpeedTol * 1.15;
    const col = safeSpeed ? 'rgba(148, 176, 61, 0.82)' : warnSpeed ? 'rgba(217, 164, 65, 0.84)' : 'rgba(224, 114, 72, 0.9)';

    c.save();
    c.rotate(vAng);
    c.strokeStyle = col;
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(17, 0);
    c.lineTo(len, 0);
    c.stroke();

    c.fillStyle = col;
    c.beginPath();
    c.moveTo(len + 4.5, 0);
    c.lineTo(len - 1.5, -3.2);
    c.lineTo(len - 1.5, 3.2);
    c.closePath();
    c.fill();
    c.restore();
  }

  // 2. Glide-slope pad alignment ring & chevron below 220m
  if (alt < 220) {
    const padCx = (terrain.pad.xStart + terrain.pad.xEnd) * 0.5;
    const padY = terrain.pad.y;
    const dx = padCx - ship.x;
    const dy = padY - ship.y;
    const padAng = Math.atan2(dy, dx);
    const overPad = ship.x >= terrain.pad.xStart && ship.x <= terrain.pad.xEnd;
    const ringAlpha = Math.min(1, (220 - alt) / 90) * 0.55;

    c.strokeStyle = overPad
      ? `rgba(148, 196, 72, ${(ringAlpha * 0.9).toFixed(3)})`
      : `rgba(244, 235, 218, ${(ringAlpha * 0.42).toFixed(3)})`;
    c.lineWidth = 1;
    c.setLineDash([4, 5]);
    c.beginPath();
    c.arc(0, 0, 26, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);

    // Pad direction tick on the ring
    c.save();
    c.rotate(padAng);
    c.fillStyle = overPad ? '#9CE056' : '#F0C05A';
    c.globalAlpha = Math.min(1, ringAlpha * 1.5);
    c.beginPath();
    c.moveTo(31, 0);
    c.lineTo(25, -3.5);
    c.lineTo(25, 3.5);
    c.closePath();
    c.fill();
    c.restore();

    // Crisp PAD LOCK micro-tag when aligned over pad inside safe landing envelope
    const safeSpeed = Math.abs(ship.vy) < stats.landingSpeedTol && Math.abs(ship.vx) < stats.landingSpeedTol;
    const levelOk = Math.abs(ship.angle) < stats.landingAngleTol;
    if (alt < 120 && overPad && safeSpeed && levelOk) {
      c.save();
      c.font = '700 8px ui-monospace, SFMono-Regular, Menlo, monospace';
      c.textAlign = 'center';
      c.fillStyle = 'rgba(156, 224, 86, 0.92)';
      c.fillText('PAD LOCK', 0, 38);
      c.restore();
    }
  }

  // 3. Low-fuel pulsing amber arc (< 20%)
  if (fuelRatio < 0.2 && ship.fuel > 0) {
    const pulse = 0.45 + 0.55 * Math.abs(Math.sin(t * 7.5));
    c.strokeStyle = `rgba(232, 132, 56, ${(0.78 * pulse).toFixed(3)})`;
    c.lineWidth = 2.1;
    c.beginPath();
    c.arc(0, 0, 21, -Math.PI * 0.8, -Math.PI * 0.2);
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
