import type { Canister, Critter, Drone, LevelConfig, Projectile, ShipStats, Terrain, Ufo } from '../types';
import type { Asteroid } from '../entities';
import { droneWorldPos } from '../entities';
import { drawNoodle, drawNoodlePiles } from '../noodles';
import type { Noodle } from '../types';
import { shade, LIGHT } from './palette';
import { terrainYAt } from '../levels';
import { addGlow } from './fx';
import { litFill, metalStroke } from './ship';
import type { SignalRelay, ThermalVent } from '../scoring';

// Pure render — no gameplay mutation (§4.4). Asteroid position/collision are
// computed in entities.ts::updateAsteroids/findAsteroidHit during the fixed
// physics step; this just blits the current state.
//
// v12 Commit 6: each asteroid now rotates (simTime * rotSpeed) and reads as
// lit rock — an irregular polygon (asteroid.shape) instead of a circle, a
// lit/shadow half-plane split along the global LIGHT axis (clipped to the
// polygon), craters drawn in the rotating local frame so they turn with the
// body, and a 1px darkened contour instead of the old flat green outline.
export function drawAsteroids(ctx: CanvasRenderingContext2D, asteroids: Asteroid[], simTime: number) {
  const c = ctx;
  const lightAng = Math.atan2(LIGHT.y, LIGHT.x);
  for (const a of asteroids) {
    if (!a.alive) continue;
    const { x: ax, y: ay, r, shape, rotSpeed } = a;
    const rot = simTime * rotSpeed;
    const sides = shape.length;
    const tracePolygon = () => {
      c.beginPath();
      for (let k = 0; k < sides; k++) {
        const ang = (k / sides) * Math.PI * 2;
        const rr = r * shape[k];
        const px = Math.cos(ang) * rr, py = Math.sin(ang) * rr;
        if (k === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.closePath();
    };

    c.save();
    c.translate(ax, ay);
    c.rotate(rot);

    tracePolygon();
    c.fillStyle = '#5a4326';
    c.fill();

    c.save();
    tracePolygon();
    c.clip();
    // Lit/shadow halves, split along the LIGHT axis: rotating the local
    // frame by lightAng maps local +x to the world LIGHT direction, so the
    // half-plane at local x<0 (facing -LIGHT, per the same dot-product
    // convention as the terrain slope shading) is the lit side.
    const maxR = r * 1.3;
    c.save();
    c.rotate(lightAng);
    c.fillStyle = 'rgba(185,164,128,0.22)';
    c.fillRect(-maxR, -maxR, maxR, maxR * 2);
    c.fillStyle = 'rgba(0,0,0,0.25)';
    c.fillRect(0, -maxR, maxR, maxR * 2);
    c.restore();
    // Craters — drawn in the rotating local frame, so they turn with the body.
    c.fillStyle = 'rgba(34, 24, 8, 0.5)';
    c.beginPath(); c.arc(-r * 0.3, -r * 0.2, r * 0.22, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(r * 0.35, r * 0.3, r * 0.15, 0, Math.PI * 2); c.fill();
    c.restore();

    tracePolygon();
    c.strokeStyle = shade('#5a4326', -0.4);
    c.lineWidth = 1;
    c.stroke();

    c.restore();
  }
}

// v12 Commit 9: shaded, grounded, ambiently alive, and ship-aware. Purely
// render-side (I1/§9 steelman #9 in the plan) — the only gameplay-adjacent
// addition is the ship-thrusting dust kick, which lives in main.ts's step()
// (this module never emits particles). `shipX`/`shipY`/`shipThrusting`
// default to values that put every critter "far away" so callers that
// haven't been updated still render the plain idle pose; `celebrateT`
// defaults to 0 (no landing celebration in progress).
export function drawCritters(
  ctx: CanvasRenderingContext2D, critters: Critter[], t: number,
  shipX = -1e6, shipY = -1e6, shipThrusting = false, celebrateT = 0
) {
  const c = ctx;
  for (const critter of critters) {
    const bob = Math.sin(t * 1.6 + critter.phase) * 1.1;
    const dist = Math.hypot(critter.x - shipX, critter.baseY - shipY);
    const aware = dist < 120;
    const braced = shipThrusting && dist < 55;
    const celebrating = celebrateT > 0 && dist < 200;

    // Landing celebration pose — pure math off celebrateT (1.25 -> 0), no
    // new state.
    const celebrateProgress = celebrating ? 1 - celebrateT / 1.25 : 0;
    const hop = celebrating ? Math.max(0, Math.sin(celebrateProgress * Math.PI * 3)) * 2 : 0;
    const spin = celebrating ? celebrateProgress * Math.PI * 2 : 0;

    // Ship-awareness lean/squash — cows raise their head toward the ship;
    // scurriers turn away and lean (pre-flee pose); both squash 15%
    // vertically when braced in the thruster wash.
    const shipDir = aware ? Math.sign(shipX - critter.x) || 1 : critter.facing;
    const squashY = braced ? 0.85 : 1;

    c.save();
    c.translate(critter.x, critter.baseY + bob - hop);
    c.scale(critter.facing * 1.2, 1.2 * squashY);

    if (critter.kind === 'cow') {
      // Idle life: tail swish (continuous), occasional ear flick, occasional
      // grazing head-dip — all phase-driven, no stored state.
      const tailSwish = Math.sin(t * 2.2 + critter.phase) * 0.3;
      const earFlick = Math.sin(t * 1.5 + critter.phase * 3) > 0.92 ? 1 : 0;
      const grazeDip = Math.sin(t * 0.4 + critter.phase * 5) > 0.85 ? 1.1 : 0;
      // Awareness: head raises toward the ship (offset shipward + tracks).
      const headShift = aware ? shipDir * critter.facing * 1.5 : 0;

      metalStroke(c, () => {
        c.beginPath();
        c.moveTo(-4, 3.2); c.lineTo(-4 + tailSwish, 7);
        c.moveTo(-1.6, 3.2); c.lineTo(-1.6, 7);
        c.moveTo(1.6, 3.2); c.lineTo(1.6, 7);
        c.moveTo(4, 3.2); c.lineTo(4, 7);
      }, '#3B2C16');

      const bodyPath = () => { c.beginPath(); c.ellipse(0, grazeDip * 0.6, 7, 4.4, 0, 0, Math.PI * 2); };
      litFill(c, bodyPath, '#B9A480', 0.14);
      metalStroke(c, bodyPath, '#B9A480');

      c.fillStyle = '#7C8F5C';
      c.beginPath(); c.ellipse(-2, -1 + grazeDip * 0.6, 1.6, 1.2, 0.4, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(3, 1 + grazeDip * 0.6, 1.3, 1, -0.3, 0, Math.PI * 2); c.fill();

      const headPath = () => { c.beginPath(); c.ellipse(6.8 + headShift, -1.5 - grazeDip + (aware ? -0.4 : 0), 2.5, 2.1, 0, 0, Math.PI * 2); };
      litFill(c, headPath, '#B9A480', 0.14);
      metalStroke(c, headPath, '#B9A480');

      c.beginPath();
      c.moveTo(6.2 + headShift, -3.3 - grazeDip); c.lineTo(5.2 + headShift + earFlick * 0.6, -6.2 - grazeDip);
      c.moveTo(8.2 + headShift, -3.1 - grazeDip); c.lineTo(9.2 + headShift - earFlick * 0.6, -6.2 - grazeDip);
      c.strokeStyle = '#3B2C16';
      c.lineWidth = 0.7;
      c.stroke();
      c.fillStyle = '#94B03D';
      c.beginPath(); c.arc(5.2 + headShift, -6.6 - grazeDip, 0.9, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(9.2 + headShift, -6.6 - grazeDip, 0.9, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#221808';
      c.beginPath(); c.arc(7.8 + headShift, -1.8 - grazeDip + (aware ? -0.4 : 0), 0.55, 0, Math.PI * 2); c.fill();
    } else {
      // Scurrier idle life: leg-scuttle shuffle bursts + antennae-eye blink.
      const burstPhase = (t * 0.3 + critter.phase) % 3;
      const scuttling = burstPhase < 0.4 ? 1 : 0;
      const jitter = scuttling ? Math.sin(t * 6 * Math.PI * 2) * 2 : 0;
      const blinkPhase = (t + critter.phase * 7) % 3;
      const blinking = blinkPhase < 0.06;
      // Awareness: turns away from the ship and leans (pre-flee pose).
      const leanX = aware ? -shipDir * critter.facing * Math.sin(0.14) * 3 : 0;
      const leanRot = aware ? -shipDir * critter.facing * 0.14 : 0;

      c.rotate(leanRot + spin);
      const bodyPath = () => { c.beginPath(); c.arc(jitter + leanX, 0, 2.8, 0, Math.PI * 2); };
      litFill(c, bodyPath, '#567898', 0.18);
      metalStroke(c, bodyPath, '#9BC2E0');

      c.strokeStyle = '#1B2840';
      c.lineWidth = 0.7;
      c.beginPath();
      c.moveTo(-1.8 + jitter + leanX, 2); c.lineTo(-2.8 + jitter + leanX, 4);
      c.moveTo(1.8 + jitter + leanX, 2); c.lineTo(2.8 + jitter + leanX, 4);
      c.stroke();
      c.beginPath();
      c.moveTo(-1 + leanX, -2.3); c.lineTo(-1.6 + leanX, -4.3);
      c.moveTo(1 + leanX, -2.3); c.lineTo(1.6 + leanX, -4.3);
      c.stroke();
      if (!blinking) {
        c.fillStyle = '#74EC98';
        c.beginPath(); c.arc(-1.6 + leanX, -4.6, 0.65, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.arc(1.6 + leanX, -4.6, 0.65, 0, Math.PI * 2); c.fill();
      }
    }
    c.restore();

    // Grounding — a soft contact shadow, same treatment as the ship's
    // Commit 4 shadow, instantly seats the critter ON the terrain.
    const shadowW = critter.kind === 'cow' ? 6 : 2.4;
    c.beginPath();
    c.ellipse(critter.x, critter.baseY + 1, shadowW, shadowW * 0.32, 0, 0, Math.PI * 2);
    c.fillStyle = 'rgba(10,6,2,0.3)';
    c.fill();
  }
}

// v12 Commit 6: the telegraph is now a cone aimed at the ship (instead of a
// pulsing blob) so it reads as an aimed threat, the dome brightens while
// telegraphing, and there's a dome specular + an underside glow disc while
// moving. `shipX`/`shipY` are needed to aim the cone.
export function drawUfos(
  ctx: CanvasRenderingContext2D, ufos: Ufo[], projectiles: Projectile[], stats: ShipStats,
  shipX: number, shipY: number, degraded: boolean = false
) {
  const c = ctx;
  for (const u of ufos) {
    if (!u.alive) continue;
    c.save();
    c.translate(u.x, u.y);
    c.scale(1.25, 1.25);
    if (u.telegraph > 0) {
      const dx = shipX - u.x, dy = shipY - u.y;
      const ang = Math.atan2(dy, dx);
      const len = 70, halfAngle = 0.18;
      const coneGrad = c.createLinearGradient(0, 4, Math.cos(ang) * len, 4 + Math.sin(ang) * len);
      coneGrad.addColorStop(0, 'rgba(201, 123, 61, 0.4)');
      coneGrad.addColorStop(1, 'rgba(201, 123, 61, 0)');
      addGlow(c, degraded, () => {
        c.beginPath();
        c.moveTo(0, 4);
        c.lineTo(Math.cos(ang - halfAngle) * len, 4 + Math.sin(ang - halfAngle) * len);
        c.lineTo(Math.cos(ang + halfAngle) * len, 4 + Math.sin(ang + halfAngle) * len);
        c.closePath();
        c.fillStyle = coneGrad;
        c.fill();
      });
    }
    const bodyGrad = c.createLinearGradient(0, -5, 0, 5);
    bodyGrad.addColorStop(0, '#5a4326');
    bodyGrad.addColorStop(1, '#2E2110');
    c.beginPath();
    c.ellipse(0, 0, 13, 5, 0, 0, Math.PI * 2);
    c.fillStyle = bodyGrad;
    c.fill();
    c.strokeStyle = '#94B03D';
    c.lineWidth = 1;
    c.stroke();
    c.beginPath();
    c.ellipse(0, -3, 6, 4.5, 0, Math.PI, 0);
    // Dome brightens during telegraph.
    c.fillStyle = u.telegraph > 0 ? 'rgba(148, 176, 61, 0.7)' : 'rgba(148, 176, 61, 0.45)';
    c.fill();
    c.strokeStyle = '#7C8F5C';
    c.stroke();
    // Dome specular.
    c.beginPath();
    c.ellipse(-2.4, -4.6, 2.2, 1, -0.3, 0, Math.PI * 2);
    c.strokeStyle = 'rgba(244,235,218,0.4)';
    c.lineWidth = 0.7;
    c.stroke();
    for (let i = -1; i <= 1; i++) {
      c.beginPath();
      c.arc(i * 7, 1.5, 1.1, 0, Math.PI * 2);
      // Friendly (diplomacy) UFOs run green running-lights instead of amber
      c.fillStyle = stats.ufosFriendly
        ? ((Math.floor(performance.now() / 300) + i) % 2 === 0 ? '#94B03D' : '#7C8F5C')
        : ((Math.floor(performance.now() / 300) + i) % 2 === 0 ? '#D9A441' : '#C97B3D');
      c.fill();
    }
    // Underside glow disc while moving horizontally.
    if (Math.abs(u.vx) > 0) {
      addGlow(c, degraded, () => {
        const underGlow = c.createRadialGradient(0, 4, 0, 0, 4, 8);
        underGlow.addColorStop(0, 'rgba(217,164,65,0.35)');
        underGlow.addColorStop(1, 'rgba(217,164,65,0)');
        c.fillStyle = underGlow;
        c.beginPath();
        c.arc(0, 4, 8, 0, Math.PI * 2);
        c.fill();
      });
    }
    c.restore();
  }

  drawProjectileTracers(c, projectiles, '#D9A441', degraded);
}

// v12 Commit 6: capsule tracer — a short additive line along the velocity
// vector plus a bright head dot — replaces the old shadowBlur dot (slow
// path) for both hostile and ally shots. Exported so main.ts's ally
// projectile loop can reuse it in green.
export function drawProjectileTracers(
  ctx: CanvasRenderingContext2D, projectiles: { x: number; y: number; vx: number; vy: number; alive: boolean }[], color: string,
  degraded: boolean = false
) {
  const c = ctx;
  for (const p of projectiles) {
    if (!p.alive) continue;
    addGlow(c, degraded, () => {
      c.strokeStyle = color;
      c.lineWidth = 3;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(p.x, p.y);
      c.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
      c.stroke();
      c.fillStyle = '#F4EBDA';
      c.beginPath();
      c.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
      c.fill();
    });
  }
}

// v13 sculpted orbital sentinel drones (replacing placeholder bee circles):
// metallic core, angled solar panels, and glowing amber/emerald scanner eye.
export function drawDrones(ctx: CanvasRenderingContext2D, drones: Drone[], shipX: number, shipY: number) {
  const c = ctx;
  for (const d of drones) {
    if (!d.alive) continue;
    const { x, y } = droneWorldPos(shipX, shipY, d);
    const accent = d.behavior === 'shoot' ? '#E49B52' : '#9FD152';
    c.save();
    c.translate(x, y);
    c.rotate(d.angle * 0.4);

    // Subtle scanner halo
    c.fillStyle = d.behavior === 'shoot' ? 'rgba(228,155,82,0.22)' : 'rgba(159,209,82,0.22)';
    c.beginPath();
    c.arc(0, 0, 6.2, 0, Math.PI * 2);
    c.fill();

    // Angled solar wing panels
    c.fillStyle = '#334C6B';
    c.strokeStyle = '#9BC1E8';
    c.lineWidth = 0.55;
    c.fillRect(-7.5, -1.3, 4.2, 2.6);
    c.strokeRect(-7.5, -1.3, 4.2, 2.6);
    c.fillRect(3.3, -1.3, 4.2, 2.6);
    c.strokeRect(3.3, -1.3, 4.2, 2.6);

    // Sculpted hexagonal chassis
    c.fillStyle = '#E8DFCC';
    c.strokeStyle = '#221808';
    c.lineWidth = 0.8;
    c.beginPath();
    c.arc(0, 0, 3.2, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    // Glowing sensor eye
    c.fillStyle = accent;
    c.beginPath();
    c.arc(0, 0, 1.5, 0, Math.PI * 2);
    c.fill();

    c.restore();
  }
}

// v13 optional Signal Relay Rings — glowing orbital gates to fly through for fuel + bonus stardust.
export function drawSignalRelays(
  ctx: CanvasRenderingContext2D,
  relays: SignalRelay[],
  t: number,
  degraded: boolean = false
): void {
  if (!relays.length) return;
  const c = ctx;
  for (const r of relays) {
    if (r.collected) continue;
    const pulse = degraded ? 0.75 : 0.72 + 0.28 * Math.sin(t * 3.6 + r.phase);
    c.save();
    c.translate(r.x, r.y);

    // Soft additive halo
    addGlow(c, degraded, () => {
      const grad = c.createRadialGradient(0, 0, r.radius * 0.45, 0, 0, r.radius * 1.65);
      grad.addColorStop(0, `rgba(116, 224, 245, ${(0.22 * pulse).toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(217, 164, 65, ${(0.12 * pulse).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(116, 224, 245, 0)');
      c.fillStyle = grad;
      c.beginPath();
      c.arc(0, 0, r.radius * 1.65, 0, Math.PI * 2);
      c.fill();
    });

    // Outer rotating segmented ring
    c.save();
    c.rotate(t * 0.9 + r.phase);
    c.strokeStyle = '#74E0F5';
    c.lineWidth = 2.0;
    c.setLineDash([8, 6]);
    c.beginPath();
    c.arc(0, 0, r.radius, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
    c.restore();

    // Inner steady gold guide ring
    c.strokeStyle = `rgba(255, 208, 96, ${(0.65 * pulse).toFixed(3)})`;
    c.lineWidth = 1.2;
    c.beginPath();
    c.arc(0, 0, r.radius * 0.72, 0, Math.PI * 2);
    c.stroke();

    // Subtle label pill
    c.font = '600 9px "JetBrains Mono Variable", monospace';
    c.textAlign = 'center';
    c.fillStyle = 'rgba(244, 235, 218, 0.85)';
    c.fillText('RELAY', 0, -r.radius - 7);
    c.restore();
  }
}

// v13 Lunar Thermal Updraft Vents — shimmering rising plumes that lift the ship
export function drawThermalVents(
  ctx: CanvasRenderingContext2D,
  vents: ThermalVent[],
  t: number,
  degraded: boolean = false
): void {
  if (!vents.length) return;
  const c = ctx;
  for (const v of vents) {
    const halfW = v.width * 0.5;
    c.save();

    // Soft rising column gradient
    addGlow(c, degraded, () => {
      const grad = c.createLinearGradient(v.x, v.groundY, v.x, v.groundY - v.height);
      grad.addColorStop(0, 'rgba(104, 224, 214, 0.22)');
      grad.addColorStop(0.55, 'rgba(130, 232, 198, 0.09)');
      grad.addColorStop(1, 'rgba(130, 232, 198, 0)');
      c.fillStyle = grad;
      c.beginPath();
      c.moveTo(v.x - halfW * 0.72, v.groundY + 2);
      c.lineTo(v.x + halfW * 0.72, v.groundY + 2);
      c.lineTo(v.x + halfW * 1.15, v.groundY - v.height);
      c.lineTo(v.x - halfW * 1.15, v.groundY - v.height);
      c.closePath();
      c.fill();
    });

    // Glowing vent fissure on the lunar floor
    c.fillStyle = '#6CE6D4';
    c.globalAlpha = 0.78;
    c.beginPath();
    c.ellipse(v.x, v.groundY, halfW * 0.52, 3.2, 0, 0, Math.PI * 2);
    c.fill();

    // Rising upward chevron wisps so updraft direction reads at a glance
    c.strokeStyle = 'rgba(148, 244, 224, 0.55)';
    c.lineWidth = 1.3;
    const count = 4;
    for (let i = 0; i < count; i++) {
      const u = ((t * 0.65 + v.phase + i / count) % 1);
      const wy = v.groundY - 10 - u * (v.height - 16);
      const sway = Math.sin(t * 2.4 + v.phase + i * 1.7) * 3.5;
      const alpha = Math.sin(u * Math.PI) * 0.72;
      c.globalAlpha = alpha;
      c.beginPath();
      c.moveTo(v.x + sway - 6, wy + 3);
      c.lineTo(v.x + sway, wy - 2);
      c.lineTo(v.x + sway + 6, wy + 3);
      c.stroke();
    }

    c.restore();
  }
}

// v13 Biome-specific living sky accents (aurora ribbons in Blue Rift,
// canyon embers in Rust Basin, warm solar dust motes in First Light).
export function drawBiomeAtmosphere(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  levelIdx: number,
  t: number,
  degraded: boolean
): void {
  if (degraded) return;
  const band = Math.floor(levelIdx / 5) % 3;
  ctx.save();

  if (band === 2) {
    // Blue Rift: shimmering polar aurora curtains across the upper sky
    addGlow(ctx, false, () => {
      for (let ribbon = 0; ribbon < 2; ribbon++) {
        const baseY = height * (0.14 + ribbon * 0.08);
        const grad = ctx.createLinearGradient(0, baseY - 26, 0, baseY + 42);
        grad.addColorStop(0, 'rgba(92, 236, 198, 0)');
        grad.addColorStop(0.45, ribbon === 0 ? 'rgba(92, 236, 198, 0.09)' : 'rgba(122, 184, 255, 0.075)');
        grad.addColorStop(1, 'rgba(92, 236, 198, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, baseY + 34);
        for (let x = 0; x <= width; x += 48) {
          const wave = Math.sin(x * 0.008 + t * (0.45 + ribbon * 0.18) + ribbon * 2.1) * 16;
          ctx.lineTo(x, baseY + wave);
        }
        ctx.lineTo(width, baseY + 48);
        ctx.lineTo(0, baseY + 48);
        ctx.closePath();
        ctx.fill();
      }
    });
  } else if (band === 1) {
    // Rust Basin: drifting warm canyon embers
    addGlow(ctx, false, () => {
      for (let i = 0; i < 14; i++) {
        const px = ((i * 97 + t * (12 + (i % 4) * 5)) % (width + 40)) - 20;
        const py = height * 0.25 + ((i * 61 + Math.sin(t * 0.7 + i) * 18) % (height * 0.6));
        const a = 0.16 + 0.14 * Math.sin(t * 2.4 + i * 1.7);
        ctx.fillStyle = `rgba(244, 152, 78, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, 1.3 + (i % 2) * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  } else {
    // First Light: gentle golden horizon mist & sunlit motes
    for (let i = 0; i < 12; i++) {
      const px = ((i * 113 + t * (7 + (i % 3) * 3)) % (width + 30)) - 15;
      const py = height * 0.18 + ((i * 73 + Math.cos(t * 0.5 + i) * 14) % (height * 0.55));
      const a = 0.12 + 0.09 * Math.sin(t * 1.8 + i);
      ctx.fillStyle = `rgba(244, 224, 174, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

// §6.1 re-exported so main.ts/render callers only need to import from
// render/world.ts for the pad/asteroid/ufo/drone/noodle rendering surface.
export { drawNoodle, drawNoodlePiles };
export type { Noodle };

// §Commit 6: fuel canister pickups — gently bobbing, a soft glow behind a
// small capsule body/cap.
// v12 Commit 6: glow now pulses (alpha 0.18 + 0.1*sin) under additive
// compositing, and the body gets a 1px lit edge along its upper-left face.
export function drawCanisters(ctx: CanvasRenderingContext2D, canisters: Canister[], t: number, degraded: boolean = false) {
  const c = ctx;
  for (const can of canisters) {
    if (!can.alive) continue;
    const bobY = can.y + Math.sin(t * 2 + can.phase) * 3;
    c.save();
    c.translate(can.x, bobY);

    // §Commit 7: when degraded, the pulse itself is disabled (static alpha)
    // — addGlow still handles the composite fallback, but skip the sin()
    // math per-frame too, since that's the actual per-frame cost here.
    const glowAlpha = degraded ? 0.18 : Math.max(0, 0.18 + 0.1 * Math.sin(t * 3 + can.phase));
    addGlow(c, degraded, () => {
      const glow = c.createRadialGradient(0, 0, 0, 0, 0, 16);
      glow.addColorStop(0, `rgba(217,164,65,${glowAlpha.toFixed(3)})`);
      glow.addColorStop(1, 'rgba(217,164,65,0)');
      c.fillStyle = glow;
      c.beginPath();
      c.arc(0, 0, 16, 0, Math.PI * 2);
      c.fill();
    });

    c.fillStyle = '#D9A441';
    c.beginPath();
    if (typeof (c as any).roundRect === 'function') {
      (c as any).roundRect(-5, -7, 10, 14, 2);
    } else {
      (c as any).rect(-5, -7, 10, 14);
    }
    c.fill();
    c.strokeStyle = 'rgba(244,235,218,0.4)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(-5, 5);
    c.lineTo(-5, -5);
    c.lineTo(-3, -7);
    c.stroke();
    c.fillStyle = '#F4EBDA';
    c.fillRect(-3, -9, 6, 3);
    c.restore();
  }
}

// v12 Commit 6: shared chevron drawer — 3 per side, sweeping inward (offset
// by (t*26)%14), used by both the main pad and the bonus pad.
function drawApproachChevrons(c: CanvasRenderingContext2D, xStart: number, xEnd: number, y: number, t: number, color: string) {
  const midX = (xStart + xEnd) / 2;
  c.strokeStyle = color;
  c.lineWidth = 1.5;
  const chevOffset = (t * 26) % 14;
  const drawChevron = (cx: number, dir: number) => {
    c.beginPath();
    c.moveTo(cx - dir * 3, y - 4);
    c.lineTo(cx + dir * 3, y);
    c.lineTo(cx - dir * 3, y + 4);
    c.stroke();
  };
  const leftSpan = midX - xStart - 10;
  const rightSpan = xEnd - midX - 10;
  if (leftSpan > 0) {
    for (let i = 0; i < 3; i++) drawChevron(xStart + 6 + ((i * 14 + chevOffset) % leftSpan), 1);
  }
  if (rightSpan > 0) {
    for (let i = 0; i < 3; i++) drawChevron(xEnd - 6 - ((i * 14 + chevOffset) % rightSpan), -1);
  }
}

// §Commit 6: the optional secondary "bonus" pad — a thin deck line with
// blinking end beacons and a small ×3✨ label, no-op when the level didn't
// generate one.
// v12 Commit 6: same treatment as the main pad — animated approach
// chevrons and an additive beacon halo, in the bonus pad's gold.
export function drawBonusPad(ctx: CanvasRenderingContext2D, terrain: Terrain, t: number, degraded: boolean = false) {
  if (!terrain.bonusPad) return;
  const c = ctx;
  const bp = terrain.bonusPad;
  c.save();
  c.strokeStyle = '#FFC94A';
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(bp.xStart, bp.y - 3);
  c.lineTo(bp.xEnd, bp.y - 3);
  c.stroke();

  drawApproachChevrons(c, bp.xStart, bp.xEnd, bp.y - 3, t, 'rgba(255,201,74,0.5)');

  const blink = Math.floor(t * 2) % 2 === 0;
  if (blink) {
    for (const bx of [bp.xStart + 3, bp.xEnd - 3]) {
      addGlow(c, degraded, () => {
        c.beginPath();
        c.arc(bx, bp.y - 6, 8, 0, Math.PI * 2);
        c.fillStyle = 'rgba(255,201,74,0.18)';
        c.fill();
      });
      c.beginPath();
      c.arc(bx, bp.y - 6, 2.2, 0, Math.PI * 2);
      c.fillStyle = '#FFC94A';
      c.fill();
    }
  }
  c.globalAlpha = 0.7;
  c.font = '12px "JetBrains Mono Variable", monospace';
  c.textAlign = 'center';
  c.fillStyle = '#FFC94A';
  c.fillText('×3✨', (bp.xStart + bp.xEnd) / 2, bp.y - 12);
  c.restore();
}

// v14 Retro-Futurist Lunar Outpost Landing Deck:
// Ground-bounce floodlight pool, cross-braced steel trusses, hazard-chevron fascia,
// glowing emerald/amber runway deck edge, volumetric guidance curtains, and comms mast.
export function drawPad(
  ctx: CanvasRenderingContext2D,
  terrain: Terrain,
  cfg: LevelConfig,
  stats: ShipStats,
  t: number,
  degraded: boolean = false,
  lockInStrength: number = 0
) {
  const c = ctx;
  const pad = terrain.pad;
  const padVisible = !cfg.fog || stats.scanner;
  const w = pad.xEnd - pad.xStart;
  const midX = (pad.xStart + pad.xEnd) * 0.5;
  const lock = Math.max(0, Math.min(1, lockInStrength));
  const rCol = Math.round(245 * (1 - lock) + 116 * lock);
  const gCol = Math.round(182 * (1 - lock) + 236 * lock);
  const bCol = Math.round(78 * (1 - lock) + 152 * lock);
  const accentHex = lock > 0.5 ? '#74EC98' : '#F5B64E';

  c.save();
  c.globalAlpha = padVisible ? 1 : 0.25;

  // 1. Warm radial ground-bounce light pool across surrounding lunar regolith
  // Scaled coordinate transform ensures the radial gradient fades to EXACT 0.000 alpha
  // along the squashed ellipse perimeter (zero hard edge!).
  if (padVisible) {
    addGlow(c, degraded, () => {
      c.save();
      c.translate(midX, pad.y + 4);
      c.scale(1, 0.26);
      const rad = w * 1.15;
      const pool = c.createRadialGradient(0, 0, rad * 0.08, 0, 0, rad);
      pool.addColorStop(0, `rgba(${rCol},${gCol},${bCol},${(0.28 + lock * 0.12).toFixed(3)})`);
      pool.addColorStop(0.5, `rgba(${rCol},${gCol},${bCol},0.10)`);
      pool.addColorStop(1, `rgba(${rCol},${gCol},${bCol},0)`);
      c.fillStyle = pool;
      c.beginPath();
      c.arc(0, 0, rad, 0, Math.PI * 2);
      c.fill();
      c.restore();
    });

    // 2. Volumetric upward beacon floodlights from both pad stanchions
    const coneH = 68 + lock * 34;
    addGlow(c, degraded, () => {
      for (const side of [-1, 1] as const) {
        const bx = side < 0 ? pad.xStart + 4 : pad.xEnd - 4;
        const grad = c.createLinearGradient(bx, pad.y - 8, bx, pad.y - 8 - coneH);
        grad.addColorStop(0, `rgba(${rCol},${gCol},${bCol},${(0.22 + lock * 0.14).toFixed(3)})`);
        grad.addColorStop(0.6, `rgba(${rCol},${gCol},${bCol},${(0.06 + lock * 0.04).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${rCol},${gCol},${bCol},0)`);
        c.fillStyle = grad;
        c.beginPath();
        c.moveTo(bx - 2.5, pad.y - 8);
        c.lineTo(bx + 2.5, pad.y - 8);
        c.lineTo(bx + side * 8 + 18, pad.y - 8 - coneH);
        c.lineTo(bx + side * 8 - 18, pad.y - 8 - coneH);
        c.closePath();
        c.fill();
      }
    });
  }

  // 3. Cross-braced steel support legs anchored cleanly into the lunar terrain
  c.strokeStyle = '#1B2538';
  c.lineWidth = 2.2;
  for (const sx of [pad.xStart + 4, pad.xEnd - 4]) {
    const gy = terrainYAt(terrain.points, sx);
    const footY = Math.max(gy + 2, pad.y + 10);
    c.beginPath();
    c.moveTo(sx, pad.y + 5);
    c.lineTo(sx, footY);
    c.stroke();
    // Angled diagonal brace
    const inward = sx < midX ? 8 : -8;
    c.lineWidth = 1.2;
    c.strokeStyle = '#3B4B6B';
    c.beginPath();
    c.moveTo(sx, footY - 3);
    c.lineTo(sx + inward, pad.y + 5);
    c.stroke();
    c.lineWidth = 2.2;
    c.strokeStyle = '#1B2538';
  }

  // 4. Heavy titanium landing deck slab + hazard chevron fascia
  const deckGrad = c.createLinearGradient(0, pad.y - 4, 0, pad.y + 6);
  deckGrad.addColorStop(0, '#3D4D6B');
  deckGrad.addColorStop(0.45, '#253147');
  deckGrad.addColorStop(1, '#121928');
  c.fillStyle = deckGrad;
  c.fillRect(pad.xStart, pad.y - 3, w, 9);

  // Subtle amber/dark hazard stripes along the lower deck lip
  c.save();
  c.beginPath();
  c.rect(pad.xStart + 2, pad.y + 1, w - 4, 4);
  c.clip();
  c.fillStyle = 'rgba(245, 182, 78, 0.35)';
  for (let hx = pad.xStart - 6; hx < pad.xEnd + 6; hx += 10) {
    c.beginPath();
    c.moveTo(hx, pad.y + 5);
    c.lineTo(hx + 4, pad.y + 5);
    c.lineTo(hx + 7, pad.y + 1);
    c.lineTo(hx + 3, pad.y + 1);
    c.closePath();
    c.fill();
  }
  c.restore();

  // Illuminated landing deck top rail (glows amber -> emerald on lock-in)
  c.strokeStyle = accentHex;
  c.lineWidth = 2.4;
  c.beginPath();
  c.moveTo(pad.xStart, pad.y - 3);
  c.lineTo(pad.xEnd, pad.y - 3);
  c.stroke();
  c.strokeStyle = 'rgba(255, 250, 236, 0.72)';
  c.lineWidth = 0.8;
  c.beginPath();
  c.moveTo(pad.xStart + 2, pad.y - 3.6);
  c.lineTo(pad.xEnd - 2, pad.y - 3.6);
  c.stroke();

  // Animated inward runway chevrons
  drawApproachChevrons(c, pad.xStart, pad.xEnd, pad.y - 3, t, `rgba(${rCol},${gCol},${bCol},0.72)`);

  // 5. Left-side miniature lunar outpost A-frame comms tower (moonlit titanium + amber apex beacon)
  const mastX = pad.xStart - 16;
  const mastBaseY = terrainYAt(terrain.points, mastX);
  c.strokeStyle = '#8FA4C8';
  c.lineWidth = 1.3;
  c.beginPath();
  c.moveTo(mastX - 3.6, mastBaseY + 1);
  c.lineTo(mastX, pad.y - 16);
  c.lineTo(mastX + 3.6, mastBaseY + 1);
  c.moveTo(mastX - 2.2, pad.y - 6.5);
  c.lineTo(mastX + 2.2, pad.y - 6.5);
  c.moveTo(mastX - 1.2, pad.y - 11.5);
  c.lineTo(mastX + 1.2, pad.y - 11.5);
  c.stroke();
  // Crisp amber-gold telemetry beacon LED at tower apex
  const mastBlink = Math.sin(t * 4.2) > -0.15;
  c.fillStyle = mastBlink ? '#FFE08A' : '#4E5D78';
  c.beginPath();
  c.arc(mastX, pad.y - 17, 1.8, 0, Math.PI * 2);
  c.fill();
  if (mastBlink && padVisible) {
    addGlow(c, degraded, () => {
      const sg = c.createRadialGradient(mastX, pad.y - 17, 0.6, mastX, pad.y - 17, 8.5);
      sg.addColorStop(0, 'rgba(255, 218, 122, 0.58)');
      sg.addColorStop(0.5, 'rgba(255, 192, 92, 0.16)');
      sg.addColorStop(1, 'rgba(255, 192, 92, 0)');
      c.fillStyle = sg;
      c.beginPath();
      c.arc(mastX, pad.y - 17, 8.5, 0, Math.PI * 2);
      c.fill();
    });
  }

  // 6. Pad corner floodlight stanchions + pulsing beacons
  const blink = Math.floor(t * 2.2) % 2 === 0;
  for (const bx of [pad.xStart + 3, pad.xEnd - 3]) {
    c.strokeStyle = '#7488AD';
    c.lineWidth = 1.3;
    c.beginPath();
    c.moveTo(bx, pad.y - 3);
    c.lineTo(bx, pad.y - 8);
    c.stroke();
    c.beginPath();
    c.arc(bx, pad.y - 8.5, 2.3, 0, Math.PI * 2);
    c.fillStyle = blink ? accentHex : '#323F58';
    c.fill();
    if (blink && padVisible) {
      addGlow(c, degraded, () => {
        c.beginPath();
        c.arc(bx, pad.y - 8.5, 9.5, 0, Math.PI * 2);
        c.fillStyle = `rgba(${rCol},${gCol},${bCol},0.28)`;
        c.fill();
      });
    }
  }
  c.restore();
}
