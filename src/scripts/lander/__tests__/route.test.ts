import { describe, expect, it } from 'vitest';
import { steer } from '../autopilot';
import { assessApproach } from '../landing';
import { CEILING, WORLD_H, generateTerrain, levelConfigFor, nearSite, terrainYAt, worldWidth } from '../levels';
import { DT, FUEL_BURN, sweptGroundContact } from '../physics';
import { computeStats } from '../stats';
import type { Difficulty, Site } from '../types';

const FEET = 18; // 9 * S

/** Flies a whole level the way step() does, with no upgrades and no hazards. */
function fly(idx: number, diff: Difficulty) {
  const cfg = levelConfigFor(idx, diff);
  const terrain = generateTerrain(cfg, worldWidth(cfg), WORLD_H);
  const stats = computeStats([], diff);
  const groundAt = (x: number) => terrainYAt(terrain.points, x);
  const mid = (s: Site) => (s.xStart + s.xEnd) / 2;
  const ship = { x: mid(terrain.start), y: terrain.start.y - FEET - 2, vx: 0, vy: -14, angle: 0 };
  let fuel = stats.maxFuel, lowest = fuel, seconds = 0;
  for (const stop of [...terrain.camps, terrain.pad]) {
    for (let landed = false; !landed; seconds += DT) {
      if (seconds > 400) return { ok: false, why: 'timeout', lowest, seconds };
      const wind = cfg.wind + Math.sin(seconds * 0.6) * cfg.windGust;
      const command = steer({ ship, target: { x: mid(stop), y: stop.y }, groundAt, gravity: cfg.gravity, wind });
      ship.angle += Math.max(-3 * DT, Math.min(3 * DT, command.angle - ship.angle));
      ship.vy += cfg.gravity * DT;
      ship.vx += wind * DT;
      if (command.thrust && fuel > 0) {
        ship.vx += Math.sin(ship.angle) * stats.thrustPower * DT;
        ship.vy -= Math.cos(ship.angle) * stats.thrustPower * DT;
        fuel -= FUEL_BURN * DT;
      }
      const x1 = ship.x + ship.vx * DT, y1 = Math.max(CEILING, ship.y + ship.vy * DT);
      const hit = sweptGroundContact(terrain, ship.x, ship.y, ship.vx, ship.vy, x1, y1, ship.vx, ship.vy, FEET);
      ship.x = hit.x; ship.y = hit.y;
      lowest = Math.min(lowest, fuel);
      if (hit.hit) {
        const contact = assessApproach(ship, terrain, stats);
        if (!contact.landing.safe) return { ok: false, why: `${contact.landing.reason} at ${Math.round(ship.x)}/${Math.round(mid(stop))}`, lowest, seconds };
        landed = contact.target === stop;
        ship.y -= 2; ship.vy = -14; ship.vx = 0;
      }
    }
    const camp = terrain.camps.find((c) => c === stop);
    if (camp) fuel = Math.min(stats.maxFuel, Math.max(fuel + camp.fuel, stats.maxFuel * 0.45));
  }
  return { ok: true, why: '', lowest, seconds };
}

describe('rescue routes', () => {
  it('can all be flown to base on the fuel provided, without upgrades', () => {
    const failed: string[] = [];
    // Deeper than this, fuel upgrades stop being optional.
    for (const [diff, levels] of [['cadet', 14], ['pilot', 12], ['ace', 8]] as const) {
      for (let idx = 0; idx < levels; idx++) {
        const run = fly(idx, diff);
        if (!run.ok) failed.push(`${diff} ${idx + 1} ${run.why}`);
      }
    }
    expect(failed).toEqual([]);
  });

  it('keeps every pad flat, every pass open and the route in order', () => {
    for (let idx = 0; idx < 60; idx++) {
      const cfg = levelConfigFor(idx, 'pilot');
      const terrain = generateTerrain(cfg, worldWidth(cfg), WORLD_H);
      expect(terrain.camps).toHaveLength(cfg.camps);
      const { pad } = terrain;
      const track = { xStart: pad.xStart - pad.range, xEnd: pad.xEnd + pad.range, y: pad.y };
      const stops = [terrain.start, ...terrain.camps, track];
      stops.forEach((s, i) => {
        for (let x = s.xStart; x <= s.xEnd; x += 7) expect(terrainYAt(terrain.points, x)).toBeCloseTo(s.y, 3);
        if (i) expect(s.xStart).toBeGreaterThan(stops[i - 1].xEnd + 150);
      });
      expect(Math.min(...terrain.points.map((p) => p.y))).toBeGreaterThan(CEILING + 100);
      expect(nearSite(terrain, (terrain.camps[0].xStart + terrain.camps[0].xEnd) / 2, 10)).toBe(true);
    }
  });

  it('introduces the household first', () => {
    const first = [0, 1].map((i) => {
      const cfg = levelConfigFor(i, 'pilot');
      return generateTerrain(cfg, worldWidth(cfg), WORLD_H).camps[0].crew.name;
    });
    expect(first).toEqual(['Scout', 'Theo']);
  });
});
