// Stock windmill drawn in local coordinates so moving blades stay anchored to the painted ranch.
export interface WindmillAtmosphere {
  readonly day: number;
  readonly gold?: number;
  readonly twilight?: number;
  readonly overcast?: number;
  readonly moonVis?: number;
  readonly stormGlow?: number;
  readonly rain?: number;
}

function hardware(ctx: CanvasRenderingContext2D, atmo: WindmillAtmosphere) {
  const day = atmo.day;
  const gold = (atmo.gold ?? 0) * (1 - (atmo.overcast ?? 0) * 0.65);
  const twi = atmo.twilight ?? 0;
  const overcast = atmo.overcast ?? 0;
  const moonVis = atmo.moonVis ?? 0;
  const stormGlow = atmo.stormGlow ?? 0;
  const rain = atmo.rain ?? 0;

  const pigment = (r: number, g: number, b: number) => {
    // Match the WebGL2 sky palette: cool navy night, twilight blue-violet, warm golden hour,
    // moonlight lift (scaled by surface albedo so blades retain subtle highlights), storm flash & overcast.
    const moonGain = 0.35 + 0.65 * (r / 255);
    // Starlight alone keeps the steel readable against the sky; the Moon silvers it.
    const nightBaseR = 12 + (26 + moonVis * 42) * moonGain + stormGlow * 28;
    const nightBaseG = 17 + (36 + moonVis * 54) * moonGain + stormGlow * 34;
    const nightBaseB = 30 + (56 + moonVis * 74) * moonGain + stormGlow * 48;
    let rr = nightBaseR + day * (r - nightBaseR) + twi * (r * 0.22 + 12);
    let gg = nightBaseG + day * (g - nightBaseG) + twi * (g * 0.24 + 16);
    let bb = nightBaseB + day * (b - nightBaseB) + twi * (b * 0.34 + 34);
    if (gold > 0.01) {
      rr += gold * (r * 0.28 + 38 - rr * 0.14);
      gg += gold * (g * 0.06 + 8 - gg * 0.14);
      bb += gold * (-bb * 0.28);
    }
    const ocAmt = Math.min(0.85, overcast * (0.42 + 0.25 * day) + rain * 0.22);
    if (ocAmt > 0.01) {
      const lum = 0.299 * rr + 0.587 * gg + 0.114 * bb;
      rr = rr + (lum * 0.86 - rr) * ocAmt;
      gg = gg + (lum * 0.90 - gg) * ocAmt;
      bb = bb + (lum * 0.98 - bb) * ocAmt;
    }
    return `rgb(${Math.round(Math.max(0, Math.min(255, rr)))},${Math.round(Math.max(0, Math.min(255, gg)))},${Math.round(Math.max(0, Math.min(255, bb)))})`;
  };

  const ink = pigment(55, 48, 42);
  const steel = pigment(92, 105, 104);
  const zinc = pigment(178, 179, 163);
  const sun = pigment(242, 220, 169);
  const oxide = pigment(162, 64, 37);
  const edge = pigment(214, 124, 66);
  ctx.lineJoin = 'round';
  function line(x: number, y: number, u: number, v: number, width = 1, color = ink) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(u, v);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  function girder(x: number, y: number, u: number, v: number, width: number) {
    line(x, y, u, v, width);
    line(x, y, u, v, width * 0.62, steel);
    line(x - width * 0.21, y, u - width * 0.21, v, width * 0.15, zinc);
  }
  function plate(color: string, ...xy: number[]) {
    ctx.beginPath();
    ctx.moveTo(xy[0], xy[1]);
    for (let i = 2; i < xy.length; i += 2) ctx.lineTo(xy[i], xy[i + 1]);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 0.85;
    ctx.stroke();
  }
  function wheel(x: number, y: number, r: number, fill?: string) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.lineWidth = 0.86;
    ctx.strokeStyle = ink;
    ctx.stroke();
  }
  return { pigment, ink, steel, zinc, sun, oxide, edge, line, girder, plate, wheel };
}

export function drawWindmill(
  ctx: CanvasRenderingContext2D,
  angle: number,
  dayOrAtmo: number | WindmillAtmosphere,
  wind: number
) {
  const atmo: WindmillAtmosphere = typeof dayOrAtmo === 'number' ? { day: dayOrAtmo } : dayOrAtmo;
  const { pigment, steel, zinc, sun, oxide, edge, line, girder, plate, wheel } = hardware(ctx, atmo);
  // Galvanized lattice, rear leg, pump rod and ladder.
  const leg = (y: number) => 2 + y * 0.105;
  girder(2, 8, 7, 141, 1.8);
  line(0, 0, 0, 145, 1.1, steel);
  for (let y = 13; y < 145; y += 22) {
    const a = leg(y), b = leg(y + 22);
    line(-a, y, b, y + 22, 0.85);
    line(a, y, -b, y + 22, 0.85);
    line(-a, y, a, y, 1.3);
    line(-a, y, 2 + y / 30, y + 20, 0.72, steel);
  }
  for (const side of [-1, 1]) {
    girder(side * 2, 4, side * leg(145), 145, 2.4);
    line(side * 14, 145, side * 20, 145, 2.7, steel);
  }
  line(-leg(25) + 4, 25, -leg(145) + 4, 145, 0.86);
  for (let y = 27; y < 145; y += 4) line(-leg(y), y, 4 - leg(y), y, 0.8);
  line(-10, 22, 10, 22, 2.4);
  line(-10, 21, 10, 21, 0.8, sun);
  // Subtly foreshorten tail vane with wind bearing so it responds gently alongside the wheel.
  const tailScale = 0.86 + 0.14 * Math.sin(wind * 0.5 + 0.9);
  ctx.save();
  ctx.scale(tailScale, 1);
  line(0, 0, 55, -10, 1.8);
  line(0, 1, 55, 6, 1.4);
  plate(zinc, 29, -5, 59, -13, 59, 9, 29, 4);
  plate(oxide, 51, -11, 59, -13, 59, 9, 51, 8);
  line(31, -4, 58, -12, 1, sun);
  line(34, 0, 55, -1, 0.8, steel);
  // Small rivets and worn edges remain attached to the stationary tail.
  for (const [x, y] of [[33, -2], [49, -6], [55, 4]]) wheel(x, y, 0.85, oxide);
  line(43, 3, 49, 4, 0.65, oxide);
  ctx.restore();
  ctx.scale(0.82 + 0.1 * Math.cos(wind), 1);
  ctx.rotate(angle);
  wheel(0, 0, 27);
  wheel(0, 0, 12);
  for (let i = 0; i < 18; i++) {
    if (i % 3 === 0) line(0, 0, 0, -30, 1.5);
    // Blend the patina as each blade turns through the light.
    const light = 0.5 + 0.5 * Math.cos(angle + i * Math.PI / 9 - 0.4);
    const blade = pigment(92 + 86 * light, 105 + 74 * light, 104 + 59 * light);
    plate(blade, -1.7, -11, -5.1, -31.6, 3.1, -32, 1.2, -12);
    const glancing = pigment(178 + 64 * light, 179 + 41 * light, 163 + 6 * light);
    line(-1.3, -12, -4.5, -31, 0.7, glancing);
    line(-4, -30, 3, -30, 1.1, oxide);
    if (i % 3 === 1) line(-2.8, -25, -1, -23, 0.65, oxide);
    ctx.rotate(Math.PI / 9);
  }
  wheel(0, 0, 4.8, oxide);
  wheel(0, 0, 2.1, edge);
}
