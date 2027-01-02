/**
 * Deterministic procedural board generator with 12 distinct themed archetypes.
 * Enforces strict fairness invariants for both 1-player center launch and
 * 2-player simultaneous twin-cannon launches.
 */
import { BOARD_BIOMES } from '../data/masters';
import { codeFromSeed, createRng, hashSeed, type Rng } from './rng';
import {
  ALL_CANNON_X,
  BOARD_H,
  BOARD_W,
  LAUNCH_Y,
  PEG_R,
  type BiomeId,
  type BoardArchetypeId,
  type BoardOption,
  type BoardSpec,
  type BoardTwistTag,
  type Bumper,
  type Peg,
  type PegMotion,
  type PegShape,
  type Portal,
  type RelicId,
} from './types';

interface ArchetypeMeta {
  readonly id: BoardArchetypeId;
  readonly biome: BiomeId;
  readonly name: string;
  readonly subtitle: string;
  readonly artDisc: string;
  readonly minStage: number;
  readonly bossOnly?: boolean;
}

export const ARCHETYPES: readonly ArchetypeMeta[] = [
  {
    id: 'rosetta',
    biome: 'canopy',
    name: 'Sunlit Fern Arch',
    subtitle: 'Curving leaf arcs, sandstone stems, and a drifting pollen ring.',
    artDisc: BOARD_BIOMES.canopy,
    minStage: 1,
  },
  {
    id: 'doghouse',
    biome: 'ruins',
    name: 'Temple Pyramid',
    subtitle: 'Stepped mossy lintels hiding a golden chamber inside.',
    artDisc: BOARD_BIOMES.ruins,
    minStage: 1,
  },
  {
    id: 'yarn-spiral',
    biome: 'canopy',
    name: 'Vine Spiral',
    subtitle: 'A twisting canopy coil wrapping a glowing stone bumper.',
    artDisc: BOARD_BIOMES.canopy,
    minStage: 1,
  },
  {
    id: 'porch-fence',
    biome: 'falls',
    name: 'Bamboo Bridge',
    subtitle: 'Staggered river crossings and sliding stone shuttles.',
    artDisc: BOARD_BIOMES.falls,
    minStage: 1,
  },
  {
    id: 'twin-cups',
    biome: 'falls',
    name: 'Twin Cenotes',
    subtitle: 'Mirrored pool basins linked by shimmering portals.',
    artDisc: BOARD_BIOMES.falls,
    minStage: 1,
  },
  {
    id: 'sunset-rays',
    biome: 'sanctuary',
    name: 'Golden Sunburst',
    subtitle: 'Radiant temple beams spinning around a solar core.',
    artDisc: BOARD_BIOMES.sanctuary,
    minStage: 1,
  },
  {
    id: 'pinball-counter',
    biome: 'ruins',
    name: 'Totem Pinball',
    subtitle: 'Ancient diamond grid packed with bouncy bronze drums.',
    artDisc: BOARD_BIOMES.ruins,
    minStage: 2,
  },
  {
    id: 'pour-over',
    biome: 'falls',
    name: 'Waterfall Cascade',
    subtitle: 'Angled limestone ledges funneling zigzag splashes.',
    artDisc: BOARD_BIOMES.falls,
    minStage: 1,
  },
  {
    id: 'double-vortex',
    biome: 'ruins',
    name: 'Twin Vortex Ruins',
    subtitle: 'Counter-rotating glyph gears built for party volleys.',
    artDisc: BOARD_BIOMES.ruins,
    minStage: 2,
  },
  {
    id: 'cat-tree',
    biome: 'canopy',
    name: 'Canopy Treehouse',
    subtitle: 'Layered timber shelves, vine chutes, and magma pockets.',
    artDisc: BOARD_BIOMES.canopy,
    minStage: 1,
  },
  {
    id: 'constellation',
    biome: 'sanctuary',
    name: 'Firefly Constellations',
    subtitle: 'Floating starlit clusters bridged by temple portals.',
    artDisc: BOARD_BIOMES.sanctuary,
    minStage: 2,
  },
  {
    id: 'morning-rush',
    biome: 'sanctuary',
    name: 'Sun God Sanctuary',
    subtitle: 'Armored golden vault, twin portals, and orbiting rings.',
    artDisc: BOARD_BIOMES.sanctuary,
    minStage: 5,
    bossOnly: true,
  },
];

export interface GenerateBoardOptions {
  seed: number;
  stage: number;
  archetype?: BoardArchetypeId;
  isDuel?: boolean;
  isTwoPlayer?: boolean;
  playerCount?: number;
  relics?: readonly RelicId[];
  forcedTwists?: readonly BoardTwistTag['id'][];
}

interface RawPeg {
  x: number;
  y: number;
  shape?: PegShape;
  halfLen?: number;
  angle?: number;
  r?: number;
  motion?: PegMotion;
}

const MIN_X = 36;
const MAX_X = BOARD_W - 36;
const MIN_Y = 136;
const MAX_Y = BOARD_H - 96;
const CANNON_CLEARANCE = 96;

function isFairPosition(x: number, y: number, r: number, halfLen = 0): boolean {
  const pad = r + halfLen * 0.45;
  if (x < MIN_X + r * 0.2 || x > MAX_X - r * 0.2) return false;
  if (y < MIN_Y || y > MAX_Y) return false;
  // Clear all 1P, 2P, 3P, and 4P cannon launch positions so every board plays cleanly at any count
  for (const lx of ALL_CANNON_X) {
    if (Math.hypot(x - lx, y - LAUNCH_Y) < CANNON_CLEARANCE + pad * 0.15) return false;
  }
  return true;
}

function getOrangeTarget(stage: number, isDuel: boolean, playerCount: number): number {
  if (playerCount >= 4) return 32;
  if (playerCount === 3) return 28;
  if (isDuel) return 25;
  if (stage <= 1) return 18;
  if (stage === 2) return 21;
  if (stage === 3) return 24;
  if (stage === 4) return 26;
  return 28;
}

function computeAceScore(stage: number, orangeCount: number, isBoss: boolean): number {
  return Math.round((isBoss ? 190000 : 110000) + stage * 22000 + orangeCount * 2200);
}

function buildArchetypeLayout(
  id: BoardArchetypeId,
  rng: Rng,
  stage: number,
): { rawPegs: RawPeg[]; bumpers: Bumper[]; portals: Portal[] } {
  const rawPegs: RawPeg[] = [];
  const bumpers: Bumper[] = [];
  const portals: Portal[] = [];
  let bumperId = 1;
  let portalId = 1;

  const pushCircle = (x: number, y: number, motion: PegMotion = { kind: 'none' }, r = PEG_R) => {
    rawPegs.push({ x, y, shape: 'circle', r, motion });
  };
  const pushBrick = (x: number, y: number, angle = 0, halfLen = 19, motion: PegMotion = { kind: 'none' }) => {
    rawPegs.push({ x, y, shape: 'brick', r: 9.5, halfLen, angle, motion });
  };
  const addBumper = (x: number, y: number, r = 20, kick = 1.15) => {
    bumpers.push({ id: bumperId++, x, y, r, kick, pulse: 0 });
  };
  const addPortalPair = (x1: number, y1: number, x2: number, y2: number, color: string) => {
    const pairId = Math.ceil(portalId / 2);
    portals.push(
      { id: portalId++, pairId, x: x1, y: y1, r: 22, color, pulse: 0 },
      { id: portalId++, pairId, x: x2, y: y2, r: 22, color, pulse: 0 },
    );
  };

  switch (id) {
    case 'rosetta': {
      // Stem of curved biscotti bricks down the center
      for (let i = 0; i < 6; i++) {
        const y = 260 + i * 38;
        const sway = Math.sin(i * 0.65) * 16;
        pushBrick(400 + sway, y, Math.cos(i * 0.65) * 0.16, 17);
      }
      // Symmetrical fern leaves fanning out
      for (let row = 0; row < 5; row++) {
        const y = 200 + row * 56;
        const spread = 84 + row * 40;
        const count = 4 + (row % 2);
        for (let j = 0; j < count; j++) {
          const t = (j + 0.5) / count;
          const dx = 62 + t * spread;
          const dy = Math.sin(t * Math.PI) * -28;
          pushCircle(400 - dx, y + dy);
          pushCircle(400 + dx, y + dy);
        }
      }
      // Orbiting latte foam crown
      const ringN = 8;
      for (let i = 0; i < ringN; i++) {
        const phase = (i / ringN) * Math.PI * 2;
        pushCircle(400 + Math.cos(phase) * 78, 224 + Math.sin(phase) * 44, {
          kind: 'orbit',
          cx: 400,
          cy: 224,
          radius: 76,
          speed: 0.55,
          phase,
        });
      }
      // Outer rim
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * 0.12 + (i / 8) * Math.PI * 0.76;
        pushCircle(400 + Math.cos(a) * 326, 185 + Math.sin(a) * 285);
      }
      break;
    }

    case 'doghouse': {
      // Pitched brick roof
      for (let i = 0; i < 6; i++) {
        const dx = 36 + i * 44;
        const y = 166 + i * 28;
        pushBrick(400 - dx, y, -0.56, 18);
        pushBrick(400 + dx, y, 0.56, 18);
      }
      // Side walls
      for (let row = 0; row < 5; row++) {
        const y = 322 + row * 38;
        pushBrick(154, y, Math.PI / 2, 16);
        pushBrick(646, y, Math.PI / 2, 16);
      }
      // Inner sanctuary filled with inviting arcs
      for (let r = 0; r < 5; r++) {
        const y = 264 + r * 42;
        const cols = r === 0 ? 3 : r === 1 ? 5 : 6;
        const span = (cols - 1) * 46;
        for (let c = 0; c < cols; c++) {
          pushCircle(400 - span / 2 + c * 46, y + (c % 2) * 10);
        }
      }
      // Side porch drop pegs
      for (let i = 0; i < 5; i++) {
        const y = 205 + i * 62;
        pushCircle(82, y);
        pushCircle(718, y);
      }
      addBumper(400, 354, 21, 1.18);
      break;
    }

    case 'yarn-spiral': {
      addBumper(400, 316, 24, 1.2);
      // Golden/Archimedean spiral curling outward
      const total = 56;
      for (let i = 0; i < total; i++) {
        const t = i / (total - 1);
        const angle = i * 0.62 + rng.float(0, 0.15);
        const rx = 58 + t * 284;
        const ry = 46 + t * 188;
        pushCircle(400 + Math.cos(angle) * rx, 316 + Math.sin(angle) * ry);
      }
      // Four roaming yarn-strand pegs orbiting center
      for (let i = 0; i < 4; i++) {
        const phase = (i / 4) * Math.PI * 2;
        pushCircle(400, 316, {
          kind: 'orbit',
          cx: 400,
          cy: 316,
          radius: 96,
          speed: -0.75,
          phase,
        });
      }
      // Lower catching arches
      for (let i = 0; i < 5; i++) {
        pushCircle(116 + i * 48, 494 - Math.sin((i / 4) * Math.PI) * 18);
        pushCircle(492 + i * 48, 494 - Math.sin((i / 4) * Math.PI) * 18);
      }
      break;
    }

    case 'porch-fence': {
      // Staggered diagonal picket rows
      for (let row = 0; row < 6; row++) {
        const y = 186 + row * 54;
        const offset = (row % 2) * 28;
        const count = row % 2 === 0 ? 11 : 10;
        const startX = 400 - ((count - 1) * 58) / 2 + (offset ? 0 : 0);
        for (let c = 0; c < count; c++) {
          const x = startX + c * 58;
          if (row === 2 || row === 4) {
            pushCircle(x, y, {
              kind: 'rail',
              x1: Math.max(MIN_X + 16, x - 34),
              y1: y,
              x2: Math.min(MAX_X - 16, x + 34),
              y2: y,
              speed: row === 2 ? 0.9 : -0.75,
              phase: c * 0.45,
            });
          } else {
            pushCircle(x, y + (c % 2 === 0 ? -8 : 8));
          }
        }
      }
      // Corner fence bricks
      pushBrick(110, 480, 0.34, 22);
      pushBrick(690, 480, -0.34, 22);
      break;
    }

    case 'twin-cups': {
      const centers = [225, 575];
      for (const cx of centers) {
        // Curved espresso cup walls
        for (let i = 0; i < 8; i++) {
          const a = Math.PI * 0.14 + (i / 7) * Math.PI * 0.72;
          pushBrick(cx + Math.cos(a) * 124, 304 + Math.sin(a) * 116, a + Math.PI / 2, 16);
        }
        // Inner espresso crema swirl pegs
        for (let ring = 0; ring < 2; ring++) {
          const rad = ring === 0 ? 44 : 84;
          const n = ring === 0 ? 6 : 10;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + ring * 0.3;
            pushCircle(cx + Math.cos(a) * rad, 286 + Math.sin(a) * rad * 0.85);
          }
        }
        // Floating saucer below each cup
        for (let i = 0; i < 5; i++) {
          pushCircle(cx - 88 + i * 44, 482 + Math.abs(i - 2) * 8);
        }
      }
      // Center vertical bridge column
      for (let i = 0; i < 5; i++) {
        pushCircle(400, 198 + i * 52);
      }
      addPortalPair(225, 294, 575, 294, '#38BDF8');
      break;
    }

    case 'sunset-rays': {
      const cx = 400;
      const cy = 286;
      // 9 sunburst rays fanning outward
      for (let ray = 0; ray < 9; ray++) {
        const a = Math.PI * 0.08 + (ray / 8) * Math.PI * 0.84;
        for (let step = 1; step <= 4; step++) {
          const dist = 66 + step * 58;
          const x = cx + Math.cos(a) * dist * 1.18;
          const y = cy + Math.sin(a) * dist * 0.78 - 32;
          pushCircle(x, y);
        }
      }
      // Upper horizon curve
      for (let i = 0; i < 11; i++) {
        const t = i / 10;
        const x = 96 + t * 608;
        const y = 200 - Math.sin(t * Math.PI) * 52;
        pushCircle(x, y);
      }
      // Rotating sun ring
      for (let i = 0; i < 8; i++) {
        const phase = (i / 8) * Math.PI * 2;
        pushCircle(cx, cy, {
          kind: 'orbit',
          cx,
          cy: cy - 10,
          radius: 56,
          speed: 0.75,
          phase,
        });
      }
      addBumper(400, 276, 20, 1.16);
      break;
    }

    case 'pinball-counter': {
      // Pachinko staggered diamond field
      for (let row = 0; row < 7; row++) {
        const y = 178 + row * 48;
        const cols = row % 2 === 0 ? 11 : 10;
        const span = (cols - 1) * 60;
        for (let c = 0; c < cols; c++) {
          const x = 400 - span / 2 + c * 60;
          // Skip right over bumpers
          if (Math.hypot(x - 245, y - 306) < 42 || Math.hypot(x - 555, y - 306) < 42 || Math.hypot(x - 400, y - 222) < 42) {
            continue;
          }
          pushCircle(x, y);
        }
      }
      addBumper(400, 222, 24, 1.24);
      addBumper(245, 306, 22, 1.2);
      addBumper(555, 306, 22, 1.2);
      // Angled bottom pinball guides
      pushBrick(118, 456, 0.48, 28);
      pushBrick(682, 456, -0.48, 28);
      pushBrick(312, 492, -0.25, 22);
      pushBrick(488, 492, 0.25, 22);
      break;
    }

    case 'pour-over': {
      // Cascading angled biscotti brick tiers channeling zigzag drops
      const tiers = [
        { y: 196, dir: 1, xStart: 130, count: 5 },
        { y: 274, dir: -1, xStart: 670, count: 5 },
        { y: 354, dir: 1, xStart: 140, count: 5 },
        { y: 432, dir: -1, xStart: 660, count: 5 },
      ];
      for (const tier of tiers) {
        for (let i = 0; i < tier.count; i++) {
          const x = tier.xStart + tier.dir * i * 74;
          const y = tier.y + i * 9;
          pushBrick(x, y, tier.dir * 0.14, 21);
        }
      }
      // Pocket clusters nestled between shelves
      for (let row = 0; row < 4; row++) {
        const y = 234 + row * 78;
        const side = row % 2 === 0 ? 1 : -1;
        for (let i = 0; i < 6; i++) {
          pushCircle(400 + side * (54 + i * 42), y + (i % 2) * 14);
        }
      }
      // Side scatter pegs
      for (let i = 0; i < 6; i++) {
        pushCircle(78 + (i % 2) * 28, 232 + i * 48);
        pushCircle(722 - (i % 2) * 28, 232 + i * 48);
      }
      break;
    }

    case 'double-vortex': {
      // Counter-rotating twin peg gears tailored for simultaneous 2P cannons
      const hubs = [
        { cx: 245, cy: 318, dir: 1 },
        { cx: 555, cy: 318, dir: -1 },
      ];
      for (const hub of hubs) {
        addBumper(hub.cx, hub.cy, 20, 1.18);
        for (let i = 0; i < 8; i++) {
          const phase = (i / 8) * Math.PI * 2;
          pushCircle(hub.cx, hub.cy, {
            kind: 'orbit',
            cx: hub.cx,
            cy: hub.cy,
            radius: 68,
            speed: 0.7 * hub.dir,
            phase,
          });
        }
        for (let i = 0; i < 12; i++) {
          const phase = (i / 12) * Math.PI * 2 + 0.18;
          pushCircle(hub.cx, hub.cy, {
            kind: 'orbit',
            cx: hub.cx,
            cy: hub.cy,
            radius: 120,
            speed: -0.45 * hub.dir,
            phase,
          });
        }
      }
      // Center seam inviting mid-air clinks!
      for (let i = 0; i < 5; i++) {
        pushCircle(400, 178 + i * 58);
      }
      // Lower catch fan
      for (let i = 0; i < 7; i++) {
        pushCircle(160 + i * 80, 492 - Math.abs(i - 3) * 8);
      }
      break;
    }

    case 'cat-tree': {
      // Multi-shelf brick platforms with drop chutes
      const shelves = [
        { x: 185, y: 215, n: 3 },
        { x: 615, y: 215, n: 3 },
        { x: 400, y: 288, n: 5 },
        { x: 165, y: 368, n: 3 },
        { x: 635, y: 368, n: 3 },
        { x: 400, y: 446, n: 4 },
      ];
      for (const s of shelves) {
        const start = s.x - ((s.n - 1) * 44) / 2;
        for (let i = 0; i < s.n; i++) {
          pushBrick(start + i * 44, s.y, 0, 17);
        }
      }
      // Bouncy lounging pegs sitting above every shelf
      const pads = [
        [185, 178],
        [615, 178],
        [400, 248],
        [165, 328],
        [635, 328],
        [400, 408],
      ];
      for (const [px, py] of pads) {
        for (let dx = -54; dx <= 54; dx += 36) {
          pushCircle(px + dx, py);
        }
      }
      // Vertical chute beads
      for (let i = 0; i < 4; i++) {
        pushCircle(286, 200 + i * 74);
        pushCircle(514, 200 + i * 74);
      }
      addPortalPair(110, 468, 690, 468, '#F59E0B');
      break;
    }

    case 'constellation': {
      const clusters = [
        { cx: 185, cy: 224, n: 9, r: 54 },
        { cx: 615, cy: 224, n: 9, r: 54 },
        { cx: 400, cy: 300, n: 12, r: 72 },
        { cx: 215, cy: 422, n: 8, r: 52 },
        { cx: 585, cy: 422, n: 8, r: 52 },
      ];
      for (const cl of clusters) {
        pushCircle(cl.cx, cl.cy);
        for (let i = 0; i < cl.n; i++) {
          const a = (i / cl.n) * Math.PI * 2 + rng.float(0, 0.2);
          pushCircle(cl.cx + Math.cos(a) * cl.r, cl.cy + Math.sin(a) * cl.r * 0.85);
        }
      }
      // Shuttle rail pegs bridging islands
      for (let i = 0; i < 4; i++) {
        pushCircle(400, 176 + i * 96, {
          kind: 'rail',
          x1: 280,
          y1: 176 + i * 96,
          x2: 520,
          y2: 176 + i * 96,
          speed: i % 2 === 0 ? 0.65 : -0.65,
          phase: i * 1.1,
        });
      }
      addPortalPair(125, 326, 675, 326, '#A855F7');
      break;
    }

    case 'morning-rush': {
      // Boss Citadel combining vault armor, bumpers, portals, and orbiting rings
      addBumper(400, 308, 25, 1.25);
      addBumper(178, 256, 19, 1.18);
      addBumper(622, 256, 19, 1.18);
      // Outer orbiting espresso shield
      for (let i = 0; i < 12; i++) {
        const phase = (i / 12) * Math.PI * 2;
        pushCircle(400, 308, {
          kind: 'orbit',
          cx: 400,
          cy: 308,
          radius: 146,
          speed: 0.5,
          phase,
        });
      }
      // Inner armored vault ring
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        pushBrick(400 + Math.cos(a) * 84, 308 + Math.sin(a) * 76, a + Math.PI / 2, 16);
      }
      // Twin side espresso wings
      for (let row = 0; row < 5; row++) {
        const y = 186 + row * 58;
        pushCircle(84, y);
        pushCircle(132, y + 18);
        pushCircle(668, y + 18);
        pushCircle(716, y);
      }
      // Bottom terrace
      for (let i = 0; i < 9; i++) {
        pushCircle(160 + i * 60, 488 + (i % 2) * 10);
      }
      addPortalPair(155, 434, 645, 434, '#38BDF8');
      addPortalPair(250, 178, 550, 178, '#F59E0B');
      break;
    }
  }

  // Add gentle pendulum garnish on higher stages when no moving pegs exist
  const hasMotion = rawPegs.some((p) => p.motion && p.motion.kind !== 'none');
  if (!hasMotion && stage >= 3) {
    for (let i = 0; i < 3; i++) {
      pushCircle(280 + i * 120, 210, {
        kind: 'pendulum',
        cx: 280 + i * 120,
        cy: 138,
        length: 74,
        swing: 0.55,
        speed: 1.0 + i * 0.12,
        phase: i * 1.4,
      });
    }
  }

  return { rawPegs, bumpers, portals };
}

function getPegAtInitialTime(raw: RawPeg): { x: number; y: number } {
  const m = raw.motion;
  if (!m || m.kind === 'none') return { x: raw.x, y: raw.y };
  if (m.kind === 'orbit') {
    return {
      x: m.cx + Math.cos(m.phase) * m.radius,
      y: m.cy + Math.sin(m.phase) * m.radius,
    };
  }
  if (m.kind === 'rail') {
    const t = 0.5 + 0.5 * Math.sin(m.phase);
    return { x: m.x1 + (m.x2 - m.x1) * t, y: m.y1 + (m.y2 - m.y1) * t };
  }
  const a = Math.sin(m.phase) * m.swing;
  return { x: m.cx + Math.sin(a) * m.length, y: m.cy + Math.cos(a) * m.length };
}

export function generateBoard(opts: GenerateBoardOptions): BoardSpec {
  const {
    seed,
    stage,
    isDuel = false,
    isTwoPlayer = false,
    playerCount = isTwoPlayer || isDuel ? 2 : 1,
    relics = [],
    forcedTwists = [],
  } = opts;
  const rng = createRng(seed);
  const isBoss = stage > 0 && stage % 5 === 0 && !isDuel;

  const eligible = ARCHETYPES.filter((a) => !a.bossOnly && stage >= a.minStage);
  const meta =
    opts.archetype
      ? ARCHETYPES.find((a) => a.id === opts.archetype) ?? eligible[0]
      : isBoss
        ? ARCHETYPES.find((a) => a.id === 'morning-rush')!
        : rng.pick(eligible);

  const layout = buildArchetypeLayout(meta.id, rng, stage);

  // Deduplicate & enforce strict launch/mug/wall clearance invariants
  const pegs: Peg[] = [];
  let nextId = 1;

  for (const raw of layout.rawPegs) {
    const pos = getPegAtInitialTime(raw);
    const shape: PegShape = raw.shape ?? 'circle';
    const r = raw.r ?? PEG_R;
    const halfLen = shape === 'brick' ? raw.halfLen ?? 17 : 0;
    const motion: PegMotion = raw.motion ?? { kind: 'none' };

    if (!isFairPosition(pos.x, pos.y, r, halfLen)) continue;

    // Avoid overlapping bumpers
    if (layout.bumpers.some((b) => Math.hypot(pos.x - b.x, pos.y - b.y) < b.r + r + 14)) continue;

    // Avoid overlapping portals
    if (layout.portals.some((p) => Math.hypot(pos.x - p.x, pos.y - p.y) < p.r + r + 12)) continue;

    // Deduplicate overlapping pegs (balls must never wedge between circles)
    let overlaps = false;
    for (const existing of pegs) {
      // Static-vs-static spacing check; bricks along curved walls may sit closer end-to-end
      if (shape === 'circle' && existing.shape === 'circle') {
        const minDist = r + existing.r + 12;
        if (Math.hypot(pos.x - existing.x, pos.y - existing.y) < minDist) {
          overlaps = true;
          break;
        }
      } else {
        const minDist = r + existing.r + 4;
        if (Math.hypot(pos.x - existing.x, pos.y - existing.y) < minDist) {
          overlaps = true;
          break;
        }
      }
    }
    if (overlaps) continue;

    pegs.push({
      id: nextId++,
      kind: 'blue',
      shape,
      modifier: 'none',
      x: pos.x,
      y: pos.y,
      baseX: raw.x,
      baseY: raw.y,
      r,
      halfLen,
      angle: raw.angle ?? 0,
      motion,
      armor: 0,
      lit: false,
      removed: false,
      detonated: false,
      hitBy: null,
      hitTick: -1,
      pulse: 0,
      slideVx: 0,
      slideVy: 0,
      slideOffsetX: 0,
      slideOffsetY: 0,
    });
  }

  // Fallback safeguard: ensure every board has plenty of pegs even in rare edge seeds
  if (pegs.length < 32) {
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 8; col++) {
        const x = 152 + col * 70 + (row % 2) * 35;
        const y = 190 + row * 56;
        if (!isFairPosition(x, y, PEG_R)) continue;
        if (pegs.some((p) => Math.hypot(x - p.x, y - p.y) < PEG_R * 2 + 12)) continue;
        pegs.push({
          id: nextId++,
          kind: 'blue',
          shape: 'circle',
          modifier: 'none',
          x,
          y,
          baseX: x,
          baseY: y,
          r: PEG_R,
          halfLen: 0,
          angle: 0,
          motion: { kind: 'none' },
          armor: 0,
          lit: false,
          removed: false,
          detonated: false,
          hitBy: null,
          hitTick: -1,
          pulse: 0,
          slideVx: 0,
          slideVy: 0,
          slideOffsetX: 0,
          slideOffsetY: 0,
        });
      }
    }
  }

  // Assign Orange pegs balanced across left / center / right thirds
  const orangeTarget = Math.min(getOrangeTarget(stage, isDuel, playerCount), Math.max(8, pegs.length - 8));
  const left = rng.shuffle(pegs.filter((p) => p.x < BOARD_W / 3));
  const mid = rng.shuffle(pegs.filter((p) => p.x >= BOARD_W / 3 && p.x <= (BOARD_W * 2) / 3));
  const right = rng.shuffle(pegs.filter((p) => p.x > (BOARD_W * 2) / 3));

  let assignedOrange = 0;
  const buckets = [left, mid, right];
  while (assignedOrange < orangeTarget) {
    let placed = false;
    for (const bucket of buckets) {
      if (assignedOrange >= orangeTarget) break;
      const pick = bucket.pop();
      if (pick && pick.kind === 'blue') {
        pick.kind = 'orange';
        assignedOrange++;
        placed = true;
      }
    }
    if (!placed) break;
  }

  // Assign Green power pegs (2 in solo/coop/3P/4P, 1 active + 1 queued reserve in 2P Duel)
  const bluePool = () => rng.shuffle(pegs.filter((p) => p.kind === 'blue' && p.shape === 'circle'));
  const greensWanted = isDuel && playerCount <= 2 ? 1 : 2;
  let greensPlaced = 0;
  for (const p of bluePool()) {
    if (greensPlaced >= greensWanted) break;
    p.kind = 'green';
    greensPlaced++;
  }
  if (greensPlaced < greensWanted) {
    for (const p of rng.shuffle(pegs.filter((pg) => pg.kind === 'blue'))) {
      if (greensPlaced >= greensWanted) break;
      p.kind = 'green';
      greensPlaced++;
    }
  }

  // Assign Purple high-value peg(s)
  const purpleWanted = relics.includes('purple-rain') ? 2 : 1;
  let purplesPlaced = 0;
  for (const p of bluePool()) {
    if (purplesPlaced >= purpleWanted) break;
    p.kind = 'purple';
    purplesPlaced++;
  }

  // Optional 3 Gold Star Pegs (Peggle Dual Shot bonus surge)
  const wantStars = forcedTwists.includes('stars') || stage >= 2 || rng.chance(0.45);
  let starsPlaced = 0;
  if (wantStars) {
    for (const p of bluePool()) {
      if (starsPlaced >= 3) break;
      p.kind = 'star';
      starsPlaced++;
    }
  }

  // Assign Peggle Blast & Peggle 2 twists (Bomb, Caramel, Armor)
  const twistSet = new Set<BoardTwistTag['id']>(forcedTwists);
  const bombBase = isBoss ? 3 : stage >= 2 || rng.chance(0.55) ? 2 : 1;
  const bombExtra = relics.includes('caramel-bombs') ? 3 : 0;
  const bombCount = bombBase + bombExtra;
  let bombsPlaced = 0;
  for (const p of rng.shuffle(pegs.filter((pg) => pg.kind !== 'green' && pg.modifier === 'none'))) {
    if (bombsPlaced >= bombCount) break;
    p.modifier = 'bomb';
    bombsPlaced++;
  }
  if (bombsPlaced > 0) twistSet.add('bombs');

  const armorBase = isBoss ? 8 : stage >= 2 ? Math.min(7, stage + 1) : 0;
  let armorPlaced = 0;
  if (armorBase > 0 || forcedTwists.includes('armor')) {
    const targetArmor = Math.max(4, armorBase);
    for (const p of rng.shuffle(pegs.filter((pg) => pg.kind === 'blue' && pg.modifier === 'none'))) {
      if (armorPlaced >= targetArmor) break;
      p.modifier = 'armor';
      p.armor = 1;
      armorPlaced++;
    }
  }
  if (armorPlaced > 0) twistSet.add('armor');

  const caramelCount = stage >= 2 && (forcedTwists.includes('caramel') || rng.chance(0.5)) ? 4 : 0;
  let caramelPlaced = 0;
  for (const p of rng.shuffle(pegs.filter((pg) => pg.kind === 'blue' && pg.modifier === 'none'))) {
    if (caramelPlaced >= caramelCount) break;
    p.modifier = 'caramel';
    caramelPlaced++;
  }
  if (caramelPlaced > 0) twistSet.add('caramel');

  if (layout.portals.length > 0) twistSet.add('portals');
  if (layout.bumpers.length > 0) twistSet.add('bumpers');
  if (pegs.some((p) => p.motion.kind !== 'none')) twistSet.add('moving');
  if (starsPlaced === 3) twistSet.add('stars');

  const TWIST_LABELS: Record<BoardTwistTag['id'], string> = {
    armor: 'Armor pegs',
    bombs: 'Bomb pegs',
    caramel: 'Caramel drip',
    portals: 'Portals',
    moving: 'Moving pegs',
    bumpers: 'Bumpers',
    stars: 'Star pegs',
  };

  const twists: BoardTwistTag[] = Array.from(twistSet).map((tid) => ({
    id: tid,
    label: TWIST_LABELS[tid],
  }));

  const initialOrange = pegs.filter((p) => p.kind === 'orange').length;
  const aceScore = computeAceScore(stage, initialOrange, isBoss);
  const beanReward = (isBoss ? 55 : 26 + stage * 6) + (playerCount >= 2 ? playerCount * 3 : 0);

  return {
    archetype: meta.id,
    biome: meta.biome,
    name: meta.name,
    subtitle: meta.subtitle,
    seed,
    seedCode: codeFromSeed(seed),
    stage,
    isBoss,
    artDisc: meta.artDisc,
    pegs,
    bumpers: layout.bumpers,
    portals: layout.portals,
    twists,
    initialOrange,
    aceScore,
    reserveGreenCount: isDuel ? (playerCount >= 3 ? 2 : 1) : 0,
    beanReward,
  };
}

/**
 * Generates two distinct next-stage choices for the branching Jungle Map.
 */
export function pickBoardChoices(rng: Rng, stage: number, runSeed: number): BoardOption[] {
  const isBoss = stage > 0 && stage % 5 === 0;
  if (isBoss) {
    const seed = hashSeed(runSeed, stage * 101 + 1);
    const boss = generateBoard({ seed, stage, archetype: 'morning-rush' });
    return [
      {
        archetype: boss.archetype,
        biome: boss.biome,
        name: boss.name,
        subtitle: boss.subtitle,
        seed: boss.seed,
        seedCode: boss.seedCode,
        stage,
        isBoss: true,
        artDisc: boss.artDisc,
        twists: boss.twists,
        beanReward: boss.beanReward,
        aceScore: boss.aceScore,
      },
    ];
  }

  const eligible = ARCHETYPES.filter((a) => !a.bossOnly && stage >= a.minStage);
  const picks = rng.shuffle(eligible).slice(0, 2);
  return picks.map((meta, idx) => {
    const subSeed = hashSeed(runSeed, stage * 313 + idx * 17 + Math.floor(rng.next() * 9999));
    const preview = generateBoard({ seed: subSeed, stage, archetype: meta.id });
    return {
      archetype: meta.id,
      biome: meta.biome,
      name: meta.name,
      subtitle: meta.subtitle,
      seed: subSeed,
      seedCode: preview.seedCode,
      stage,
      isBoss: false,
      artDisc: meta.artDisc,
      twists: preview.twists,
      beanReward: preview.beanReward,
      aceScore: preview.aceScore,
    };
  });
}
