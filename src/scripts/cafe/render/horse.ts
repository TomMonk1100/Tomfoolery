export interface HorseHitBox {
  x: number;
  y: number;
  r: number;
}

export interface HorseDrawState {
  nowSec: number;
  enterProgress: number; // 0..1
  tapBounce: number; // 0..1
  thermalMode: boolean;
}

const REST_X = 495;
const REST_Y = 315;
const ENTER_START_X = -95;
const HIT_RADIUS = 68;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function easeOutCubic(t: number): number {
  const inv = 1 - clamp(t, 0, 1);
  return 1 - inv * inv * inv;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawHorseAura(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tapBounce: number,
  nowSec: number
): void {
  const pulse = 0.5 + 0.5 * Math.sin(nowSec * 8);
  const strength = clamp(tapBounce, 0, 1);
  const radius = 84 + strength * 36 + pulse * 8;

  const halo = ctx.createRadialGradient(x, y, 16, x, y, radius);
  halo.addColorStop(0, `rgba(255, 224, 128, ${0.42 * strength})`);
  halo.addColorStop(0.5, `rgba(244, 108, 198, ${0.32 * strength})`);
  halo.addColorStop(1, 'rgba(244, 108, 198, 0)');

  ctx.save();
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();

  // Sparkle motes during joyous rear/bounce
  for (let i = 0; i < 6; i++) {
    const ang = nowSec * 2.4 + (i * Math.PI) / 3;
    const dist = 54 + Math.sin(nowSec * 5 + i) * 10 + strength * 14;
    const sx = x + Math.cos(ang) * dist;
    const sy = y + Math.sin(ang) * (dist * 0.72);
    ctx.fillStyle = i % 2 === 0 ? `rgba(255, 232, 138, ${0.85 * strength})` : `rgba(255, 136, 214, ${0.8 * strength})`;
    ctx.beginPath();
    ctx.arc(sx, sy, 2.2 + strength * 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSwishingTail(
  ctx: CanvasRenderingContext2D,
  nowSec: number,
  thermalMode: boolean
): void {
  const swish = Math.sin(nowSec * 2.7) * 8 + Math.sin(nowSec * 4.9) * 3;
  ctx.save();
  ctx.lineCap = 'round';

  // Main espresso-brown flowing tail silhouette
  const tailGrad = ctx.createLinearGradient(-46, -6, -72 + swish, 42);
  tailGrad.addColorStop(0, '#29140c');
  tailGrad.addColorStop(0.55, '#462313');
  tailGrad.addColorStop(1, '#1e0e08');

  ctx.fillStyle = tailGrad;
  ctx.beginPath();
  ctx.moveTo(-42, -5);
  ctx.bezierCurveTo(-64, -2, -74 + swish * 0.6, 18, -63 + swish, 44);
  ctx.bezierCurveTo(-56 + swish * 0.8, 32, -52 + swish * 0.3, 18, -46, 10);
  ctx.closePath();
  ctx.fill();

  // Fine glossy tail strands
  ctx.strokeStyle = 'rgba(138, 78, 42, 0.55)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 3; i++) {
    const offset = (i - 1) * 3.2;
    ctx.beginPath();
    ctx.moveTo(-44, -1 + i * 2);
    ctx.quadraticCurveTo(-63 + swish * 0.55, 14 + offset, -61 + swish + offset, 38 - i * 3);
    ctx.stroke();
  }

  // Thermal reptile tail crest overlay
  if (thermalMode) {
    const glow = 0.55 + 0.35 * Math.sin(nowSec * 4.2);
    ctx.strokeStyle = `rgba(92, 255, 188, ${glow * 0.85})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-42, -2);
    ctx.quadraticCurveTo(-68 + swish * 0.6, 16, -72 + swish * 1.1, 46);
    ctx.stroke();

    // Segmented reptilian tail spines
    ctx.fillStyle = `rgba(255, 206, 86, ${glow * 0.88})`;
    for (let s = 0; s < 5; s++) {
      const t = (s + 1) / 6;
      const px = -42 - t * 28 + swish * t;
      const py = -2 + t * 44;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - 6, py - 3);
      ctx.lineTo(px - 2, py + 4);
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawLeg(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  kneeAngle: number,
  shinAngle: number,
  isFar: boolean
): void {
  ctx.save();
  ctx.translate(hipX, hipY);

  const upperLen = 21;
  const lowerLen = 20;
  const kx = Math.sin(kneeAngle) * upperLen;
  const ky = Math.cos(kneeAngle) * upperLen;
  const fx = kx + Math.sin(shinAngle) * lowerLen;
  const fy = ky + Math.cos(shinAngle) * lowerLen;

  // Muscular upper leg
  ctx.strokeStyle = isFar ? '#642710' : '#9c431a';
  ctx.lineWidth = isFar ? 8.5 : 9.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(kx, ky);
  ctx.stroke();

  // Slender lower cannon bone
  ctx.strokeStyle = isFar ? '#59220e' : '#8a3915';
  ctx.lineWidth = isFar ? 5.6 : 6.2;
  ctx.beginPath();
  ctx.moveTo(kx, ky);
  ctx.lineTo(fx, fy);
  ctx.stroke();

  // Warm sock / fetlock highlight on near legs
  if (!isFar) {
    ctx.strokeStyle = 'rgba(240, 178, 102, 0.45)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(kx - 1.5, ky + 3);
    ctx.lineTo(fx - 1, fy - 4);
    ctx.stroke();
  }

  // Polished dark hoof
  ctx.fillStyle = isFar ? '#1d110c' : '#2a1811';
  ctx.beginPath();
  ctx.moveTo(fx - 4.5, fy - 1);
  ctx.lineTo(fx + 5.2, fy - 1);
  ctx.lineTo(fx + 6.4, fy + 5.5);
  ctx.lineTo(fx - 4.2, fy + 5.5);
  ctx.closePath();
  ctx.fill();

  // Hoof catchlight
  ctx.fillStyle = 'rgba(255, 224, 178, 0.25)';
  ctx.fillRect(fx - 2.5, fy + 0.5, 5, 1.5);

  ctx.restore();
}

function drawBaristaApron(ctx: CanvasRenderingContext2D, nowSec: number): void {
  ctx.save();
  const flutter = Math.sin(nowSec * 3.1) * 1.4;

  // Neck strap looping behind chest collar
  ctx.strokeStyle = '#efe0c4';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(14, -18);
  ctx.quadraticCurveTo(28, -10, 31, 4);
  ctx.stroke();

  // Waist tie ribbon fluttering along side
  ctx.strokeStyle = '#dfd0b4';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(6, 17);
  ctx.quadraticCurveTo(-12, 18 + flutter, -21, 14 - flutter * 0.7);
  ctx.stroke();

  // Tiny crisp café barista apron bib on the horse's chest
  const apronGrad = ctx.createLinearGradient(8, -2, 34, 34);
  apronGrad.addColorStop(0, '#365843');
  apronGrad.addColorStop(0.6, '#284433');
  apronGrad.addColorStop(1, '#1c3124');
  ctx.fillStyle = apronGrad;
  ctx.beginPath();
  ctx.moveTo(15, 0);
  ctx.lineTo(34, 2);
  ctx.quadraticCurveTo(37, 20, 31, 34);
  ctx.lineTo(9, 31);
  ctx.quadraticCurveTo(7, 15, 15, 0);
  ctx.closePath();
  ctx.fill();

  // Cream stitched apron border
  ctx.strokeStyle = 'rgba(246, 232, 202, 0.72)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Front barista pocket
  ctx.fillStyle = '#203829';
  drawRoundedRect(ctx, 14, 14, 15, 11, 2.5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(246, 232, 202, 0.5)';
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // Mini brass tamper peeking from pocket
  ctx.fillStyle = '#e5b357';
  ctx.fillRect(22, 10, 2.4, 5);
  ctx.fillStyle = '#8b4c24';
  ctx.beginPath();
  ctx.arc(23.2, 9.5, 2.1, 0, Math.PI * 2);
  ctx.fill();

  // Tiny gold coffee-bean badge on bib
  ctx.fillStyle = '#f2c86b';
  ctx.beginPath();
  ctx.ellipse(24, 7.5, 2.8, 1.9, -0.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawNostrilSteam(ctx: CanvasRenderingContext2D, x: number, y: number, nowSec: number): void {
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const cycle = (nowSec * 0.7 + i * 0.34) % 1;
    const alpha = Math.sin(cycle * Math.PI) * 0.42;
    if (alpha <= 0.01) continue;

    const px = x + cycle * 15 + Math.sin(nowSec * 3.5 + i * 2) * 2.5;
    const py = y - cycle * 18;
    const r = 2.4 + cycle * 5.2;

    const puff = ctx.createRadialGradient(px, py, 0.5, px, py, r);
    puff.addColorStop(0, `rgba(255, 246, 232, ${alpha})`);
    puff.addColorStop(1, 'rgba(255, 246, 232, 0)');
    ctx.fillStyle = puff;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawJauntyFedora(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  // Perched jauntily & slightly crooked between the ears
  ctx.translate(31, -55);
  ctx.rotate(0.2);

  // Drop shadow under brim
  ctx.fillStyle = 'rgba(24, 10, 4, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 3, 19, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Pinched felt crown
  const crownGrad = ctx.createLinearGradient(-10, -16, 10, 2);
  crownGrad.addColorStop(0, '#5a4339');
  crownGrad.addColorStop(0.5, '#3e2d26');
  crownGrad.addColorStop(1, '#261a16');
  ctx.fillStyle = crownGrad;
  ctx.beginPath();
  ctx.moveTo(-11, 0);
  ctx.lineTo(-8, -13);
  ctx.quadraticCurveTo(-3, -15, 0, -12.5);
  ctx.quadraticCurveTo(4, -15.5, 8, -12.5);
  ctx.lineTo(11, 0);
  ctx.closePath();
  ctx.fill();

  // Burgundy & gold hatband
  ctx.fillStyle = '#8b2635';
  ctx.fillRect(-10.2, -4, 20.4, 3.6);
  ctx.fillStyle = '#e7b95c';
  ctx.fillRect(-10.2, -1.2, 20.4, 0.9);

  // Curved felt brim
  const brimGrad = ctx.createLinearGradient(-20, 0, 20, 3);
  brimGrad.addColorStop(0, '#2d1f1a');
  brimGrad.addColorStop(0.5, '#4b362e');
  brimGrad.addColorStop(1, '#251915');
  ctx.fillStyle = brimGrad;
  ctx.beginPath();
  ctx.ellipse(0, 1, 20, 4.4, -0.05, 0, Math.PI * 2);
  ctx.fill();

  // Brim catchlight
  ctx.strokeStyle = 'rgba(255, 226, 184, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 1, 18, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();

  ctx.restore();
}

function drawNeckAndHead(
  ctx: CanvasRenderingContext2D,
  nowSec: number,
  thermalMode: boolean
): void {
  ctx.save();

  // Mane locks swaying behind the neck crest
  const maneSway = Math.sin(nowSec * 2.5) * 2.4;
  ctx.fillStyle = '#28130a';
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const mx = 12 + t * 13;
    const my = -10 - t * 34;
    ctx.beginPath();
    ctx.moveTo(mx + 2, my);
    ctx.quadraticCurveTo(mx - 10 + maneSway * (0.4 + t * 0.4), my + 5, mx - 13 + maneSway, my + 12);
    ctx.quadraticCurveTo(mx - 4, my + 9, mx + 2, my + 7);
    ctx.closePath();
    ctx.fill();
  }

  // Muscular arched neck
  const neckGrad = ctx.createLinearGradient(6, -42, 34, 16);
  neckGrad.addColorStop(0, '#dd8839');
  neckGrad.addColorStop(0.45, '#b15120');
  neckGrad.addColorStop(1, '#7a3113');
  ctx.fillStyle = neckGrad;
  ctx.beginPath();
  ctx.moveTo(4, 14);
  ctx.bezierCurveTo(6, -16, 16, -42, 26, -48);
  ctx.lineTo(39, -42);
  ctx.bezierCurveTo(37, -18, 38, 0, 32, 18);
  ctx.closePath();
  ctx.fill();

  // Golden crest highlight on neck
  ctx.strokeStyle = 'rgba(248, 198, 114, 0.48)';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(9, -6);
  ctx.quadraticCurveTo(15, -30, 25, -45);
  ctx.stroke();

  // Thermal reptilian dorsal crest peeking along neck under mane
  if (thermalMode) {
    const pulse = 0.65 + 0.3 * Math.sin(nowSec * 5);
    ctx.fillStyle = `rgba(104, 255, 190, ${pulse * 0.8})`;
    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      const cx = 10 + t * 14;
      const cy = -8 - t * 32;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx - 7, cy - 3);
      ctx.lineTo(cx + 1, cy - 6);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Far ear (behind fedora)
  const earFlick = Math.sin(nowSec * 2.1) * 0.06;
  ctx.save();
  ctx.translate(34, -47);
  ctx.rotate(0.18 + earFlick);
  ctx.fillStyle = '#7e3515';
  ctx.beginPath();
  ctx.moveTo(-3.5, 0);
  ctx.quadraticCurveTo(0, -14, 4, -15);
  ctx.quadraticCurveTo(5, -6, 3.5, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Expressive sculpted head & snout
  const headGrad = ctx.createLinearGradient(22, -52, 60, -24);
  headGrad.addColorStop(0, '#d88134');
  headGrad.addColorStop(0.5, '#a84b1e');
  headGrad.addColorStop(1, '#793113');
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.moveTo(22, -45);
  ctx.quadraticCurveTo(32, -54, 42, -47);
  ctx.lineTo(59, -31);
  ctx.quadraticCurveTo(63, -24, 56, -20);
  ctx.lineTo(44, -22);
  ctx.quadraticCurveTo(34, -18, 25, -24);
  ctx.quadraticCurveTo(18, -32, 22, -45);
  ctx.closePath();
  ctx.fill();

  // Warm muzzle shading
  const muzzleGrad = ctx.createLinearGradient(45, -35, 61, -20);
  muzzleGrad.addColorStop(0, '#964f3a');
  muzzleGrad.addColorStop(1, '#583026');
  ctx.fillStyle = muzzleGrad;
  ctx.beginPath();
  ctx.moveTo(47, -36);
  ctx.lineTo(59, -31);
  ctx.quadraticCurveTo(63, -24, 56, -20);
  ctx.lineTo(46, -22);
  ctx.quadraticCurveTo(44, -29, 47, -36);
  ctx.closePath();
  ctx.fill();

  // Warm cream blaze down forehead & nose bridge
  const blazeGrad = ctx.createLinearGradient(34, -48, 56, -30);
  blazeGrad.addColorStop(0, '#fdf3dc');
  blazeGrad.addColorStop(1, '#ead09e');
  ctx.fillStyle = blazeGrad;
  ctx.beginPath();
  ctx.moveTo(35, -47);
  ctx.quadraticCurveTo(41, -46, 44, -42);
  ctx.lineTo(54, -31);
  ctx.lineTo(51, -29);
  ctx.lineTo(39, -39);
  ctx.quadraticCurveTo(34, -43, 35, -47);
  ctx.closePath();
  ctx.fill();

  // Flared nostril + warm inner highlight + steam wisps
  ctx.fillStyle = '#2d120c';
  ctx.beginPath();
  ctx.ellipse(54.5, -27.2, 2.6, 1.8, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(235, 164, 128, 0.5)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(54.5, -27.2, 3, Math.PI * 0.8, Math.PI * 1.7);
  ctx.stroke();

  drawNostrilSteam(ctx, 56, -27, nowSec);

  // Subtle confident horse smile line
  ctx.strokeStyle = '#3a1a12';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(50, -21.5);
  ctx.quadraticCurveTo(55, -21.2, 58, -23.5);
  ctx.stroke();

  // Expressive eye with hilarious ~4s sideways golden lizard slit-pupil blink!
  const eyeX = 39;
  const eyeY = -39.5;
  const blinkCycle = nowSec % 4.0;
  const slitActive = blinkCycle >= 3.55 && blinkCycle <= 3.92;
  const eyelidSwipe =
    blinkCycle >= 3.55 && blinkCycle < 3.63
      ? (blinkCycle - 3.55) / 0.08
      : blinkCycle > 3.84 && blinkCycle <= 3.92
        ? (3.92 - blinkCycle) / 0.08
        : slitActive
          ? 1
          : 0;

  if (slitActive) {
    // Reptilian golden iris & razor-sharp vertical slit pupil!
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.ellipse(eyeX, eyeY, 4.1, 3.3, -0.1, 0, Math.PI * 2);
    ctx.fill();

    // Vertical slit pupil
    ctx.fillStyle = '#120b04';
    ctx.beginPath();
    ctx.ellipse(eyeX + 0.3, eyeY, 0.95, 2.9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sideways nictitating blink sweep at edges of the 0.37s flash
    if (eyelidSwipe < 0.98) {
      ctx.fillStyle = 'rgba(220, 245, 210, 0.55)';
      ctx.beginPath();
      ctx.ellipse(eyeX - 1.5 * (1 - eyelidSwipe), eyeY, 3.8 * (1 - eyelidSwipe * 0.7), 3.1, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Warm soulful equine eye
    ctx.fillStyle = '#1e100a';
    ctx.beginPath();
    ctx.ellipse(eyeX, eyeY, 3.8, 3.2, -0.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#5c2d16';
    ctx.beginPath();
    ctx.arc(eyeX + 0.4, eyeY + 0.3, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Eye catchlight
  ctx.fillStyle = '#fff9ee';
  ctx.beginPath();
  ctx.arc(eyeX - 1.1, eyeY - 1.1, 1.15, 0, Math.PI * 2);
  ctx.fill();

  // Near ear (in front of fedora edge)
  ctx.save();
  ctx.translate(27, -48);
  ctx.rotate(-0.14 - earFlick * 0.8);
  ctx.fillStyle = '#b95924';
  ctx.beginPath();
  ctx.moveTo(-4, 0);
  ctx.quadraticCurveTo(-2, -14, 2.5, -16);
  ctx.quadraticCurveTo(5.5, -7, 3.5, 0);
  ctx.closePath();
  ctx.fill();

  // Warm pink-tan inner ear
  ctx.fillStyle = '#dfa086';
  ctx.beginPath();
  ctx.moveTo(-1.5, -2);
  ctx.quadraticCurveTo(0, -10, 2, -11.5);
  ctx.quadraticCurveTo(3, -6, 1.8, -2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Forelock tuft peeking beneath fedora brim
  ctx.fillStyle = '#29140b';
  ctx.beginPath();
  ctx.moveTo(29, -49);
  ctx.quadraticCurveTo(37, -49, 40, -43);
  ctx.quadraticCurveTo(33, -44, 29, -49);
  ctx.closePath();
  ctx.fill();

  // Jaunty slightly crooked felt fedora
  drawJauntyFedora(ctx);

  ctx.restore();
}

function drawThermalRibsOverlay(ctx: CanvasRenderingContext2D, nowSec: number): void {
  const pulse = 0.65 + 0.3 * Math.sin(nowSec * 4.5);
  ctx.save();

  // Subtle emerald-amber thermal silhouette wash
  const bodyGlow = ctx.createRadialGradient(-4, 4, 8, -4, 4, 52);
  bodyGlow.addColorStop(0, `rgba(255, 198, 72, ${0.26 * pulse})`);
  bodyGlow.addColorStop(0.6, `rgba(68, 240, 178, ${0.2 * pulse})`);
  bodyGlow.addColorStop(1, 'rgba(68, 240, 178, 0)');
  ctx.fillStyle = bodyGlow;
  ctx.beginPath();
  ctx.ellipse(-4, 4, 46, 28, 0, 0, Math.PI * 2);
  ctx.fill();

  // Spine & equine ribcage in glowing emerald-amber
  ctx.strokeStyle = `rgba(255, 224, 110, ${0.72 * pulse})`;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-36, -6);
  ctx.quadraticCurveTo(-8, -10, 16, -4);
  ctx.stroke();

  ctx.strokeStyle = `rgba(116, 255, 196, ${0.76 * pulse})`;
  ctx.lineWidth = 1.8;
  for (let i = 0; i < 6; i++) {
    const rx = -24 + i * 6.5;
    ctx.beginPath();
    ctx.moveTo(rx, -7);
    ctx.quadraticCurveTo(rx - 2.5, 5, rx + 1.5, 15);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Draws the charismatic lo-fi chestnut/golden barista horse behind the counter.
 */
export function drawCafeHorse(
  ctx: CanvasRenderingContext2D,
  state: HorseDrawState
): HorseHitBox {
  const enterT = easeOutCubic(state.enterProgress);
  const bounce = clamp(state.tapBounce, 0, 1);
  const striding = state.enterProgress < 0.995;

  const strideBob = striding
    ? Math.abs(Math.sin(state.enterProgress * Math.PI * 6)) * (1 - enterT) * 9
    : 0;
  const breatheBob = Math.sin(state.nowSec * 2.2) * 1.4;
  const tapLift = bounce * 16;

  const x = ENTER_START_X + (REST_X - ENTER_START_X) * enterT;
  const y = REST_Y - strideBob - tapLift + breatheBob;

  // Rear/tilt joyously when tapped, or tilt subtly with gallop stride
  const rearTilt = -bounce * 0.19 + (striding ? Math.sin(state.enterProgress * Math.PI * 6) * 0.04 * (1 - enterT) : 0);

  // Subtle hoof clop rhythm when standing idle, full trot cycle while entering
  const walkCycle = striding ? state.enterProgress * Math.PI * 10 : state.nowSec * 3.8;
  const clopAmp = striding ? 0.42 : 0.11;
  const frontNearAngle = Math.sin(walkCycle) * clopAmp - bounce * 0.48;
  const frontFarAngle = Math.sin(walkCycle + Math.PI) * clopAmp - bounce * 0.34;
  const backNearAngle = Math.sin(walkCycle + Math.PI * 0.85) * clopAmp * 0.85;
  const backFarAngle = Math.sin(walkCycle - 0.25) * clopAmp * 0.85;

  ctx.save();

  if (bounce > 0.02) {
    drawHorseAura(ctx, x + 6, y - 6, bounce, state.nowSec);
  }

  ctx.translate(x, y);
  ctx.rotate(rearTilt);

  // Ground contact shadow beneath hooves
  ctx.fillStyle = 'rgba(14, 5, 2, 0.35)';
  ctx.beginPath();
  ctx.ellipse(-4, 67 + tapLift * 0.5, 42, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Swishing tail behind hindquarters
  drawSwishingTail(ctx, state.nowSec, state.thermalMode);

  // Far legs (darker for depth)
  drawLeg(ctx, -31, 18, backFarAngle, backFarAngle * 0.55, true);
  drawLeg(ctx, 19, 17, frontFarAngle, frontFarAngle * 0.75 + 0.14, true);

  // Muscular equine torso & barrel chest
  const bodyGrad = ctx.createLinearGradient(-44, -18, 36, 26);
  bodyGrad.addColorStop(0, '#8d3a16');
  bodyGrad.addColorStop(0.45, '#be5c24');
  bodyGrad.addColorStop(0.85, '#df8a3b');
  bodyGrad.addColorStop(1, '#9c4319');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-40, -4);
  ctx.bezierCurveTo(-45, 16, -24, 26, 2, 24);
  ctx.bezierCurveTo(24, 23, 35, 13, 33, -2);
  ctx.bezierCurveTo(28, -16, 12, -16, -4, -13);
  ctx.bezierCurveTo(-22, -17, -38, -15, -40, -4);
  ctx.closePath();
  ctx.fill();

  // Warm golden back & shoulder highlight
  ctx.strokeStyle = 'rgba(249, 204, 124, 0.45)';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-32, -11);
  ctx.quadraticCurveTo(-10, -15, 12, -11);
  ctx.stroke();

  // Subtle belly shadow
  const bellyShadow = ctx.createLinearGradient(0, 12, 0, 26);
  bellyShadow.addColorStop(0, 'rgba(72, 24, 8, 0)');
  bellyShadow.addColorStop(1, 'rgba(54, 18, 6, 0.42)');
  ctx.fillStyle = bellyShadow;
  ctx.beginPath();
  ctx.ellipse(-5, 19, 34, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Near legs
  drawLeg(ctx, -24, 20, backNearAngle, backNearAngle * 0.55, false);
  drawLeg(ctx, 25, 17, frontNearAngle, frontNearAngle * 0.8 + 0.16, false);

  // Thermal equine ribs overlay (over torso, beneath neck/apron edge)
  if (state.thermalMode) {
    drawThermalRibsOverlay(ctx, state.nowSec);
  }

  // Tiny café barista apron tied around chest
  drawBaristaApron(ctx, state.nowSec);

  // Muscular arched neck, expressive head, cream blaze, lizard blink & fedora
  drawNeckAndHead(ctx, state.nowSec, state.thermalMode);

  ctx.restore();

  return {
    x,
    y,
    r: HIT_RADIUS,
  };
}
