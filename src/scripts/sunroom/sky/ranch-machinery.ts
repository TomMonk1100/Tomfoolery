// All dimensions are local to a machine. The caller projects its pivot and
// foundation together, so moving joints never drift off the painted ground.
function hardware(ctx: CanvasRenderingContext2D, day: number) {
  const pigment = (r: number, g: number, b: number) =>
    `rgb(${15 + day * (r - 15)},${19 + day * (g - 19)},${29 + day * (b - 29)})`;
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
  return { ink, steel, zinc, sun, oxide, edge, line, girder, plate, wheel };
}

export function drawWindmill(ctx: CanvasRenderingContext2D, angle: number, day: number, wind: number) {
  const { steel, zinc, sun, oxide, edge, line, girder, plate, wheel } = hardware(ctx, day);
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
  line(0, 0, 55, -10, 1.8);
  line(0, 1, 55, 6, 1.4);
  plate(zinc, 29, -5, 59, -13, 59, 9, 29, 4);
  plate(oxide, 51, -11, 59, -13, 59, 9, 51, 8);
  line(31, -4, 58, -12, 1, sun);
  line(34, 0, 55, -1, 0.8, steel);
  // Small rivets and worn edges remain attached to the stationary tail.
  for (const [x, y] of [[33, -2], [49, -6], [55, 4]]) wheel(x, y, 0.85, oxide);
  line(43, 3, 49, 4, 0.65, oxide);
  ctx.scale(0.82 + 0.1 * Math.cos(wind), 1);
  ctx.rotate(angle);
  wheel(0, 0, 27);
  wheel(0, 0, 12);
  for (let i = 0; i < 18; i++) {
    if (i % 3 === 0) line(0, 0, 0, -30, 1.5);
    // Blend the patina as each blade turns through the light.
    const light = 0.5 + 0.5 * Math.cos(angle + i * Math.PI / 9 - 0.4);
    const tint = (lo: number, hi: number, dark: number) => Math.round(dark + day * (lo + (hi - lo) * light - dark));
    const blade = `rgb(${tint(92, 178, 15)},${tint(105, 179, 19)},${tint(104, 163, 29)})`;
    plate(blade, -1.7, -11, -5.1, -31.6, 3.1, -32, 1.2, -12);
    const glancing = `rgb(${Math.round(15 + day * (163 + 64 * light))},${Math.round(19 + day * (160 + 41 * light))},${Math.round(29 + day * (134 + 6 * light))})`;
    line(-1.3, -12, -4.5, -31, 0.7, glancing);
    line(-4, -30, 3, -30, 1.1, oxide);
    if (i % 3 === 1) line(-2.8, -25, -1, -23, 0.65, oxide);
    ctx.rotate(Math.PI / 9);
  }
  wheel(0, 0, 4.8, oxide);
  wheel(0, 0, 2.1, edge);
}

export function drawPumpjack(ctx: CanvasRenderingContext2D, phase: number, day: number) {
  const { steel, zinc, sun, oxide, edge, line, girder, plate, wheel } = hardware(ctx, day);
  // Solve the walking beam and pitman as two fixed length links sharing a pin.
  const x = 40 + 10 * Math.cos(phase), y = 42 + 10 * Math.sin(phase);
  const d = Math.hypot(x, y);
  const beam = Math.atan2(y, x) - Math.acos((44 ** 2 + d ** 2 - 42 ** 2) / (88 * d));
  plate(steel, -30, 60, 66, 60, 68, 65, -32, 65);
  line(-29, 61, 65, 61, 1, sun);
  girder(-24, 60, 0, 0, 5);
  girder(20, 60, 0, 0, 5);
  line(-15, 36, 12, 36, 2);
  line(-14, 36, 18, 59, 1.5);
  line(-23, 59, 12, 36, 1.5);
  for (let i = 5; i < 60; i += 5) line(-i * 0.4, i, 4 - i * 0.4, i, 1);
  line(4, 0, -20, 60);
  // Gear reducer, belt drive and motor.
  plate(steel, 26, 59, 29, 38, 38, 32, 48, 35, 54, 58);
  plate(oxide, 53, 59, 54, 49, 65, 49, 66, 59);
  line(55, 50, 64, 50, 1, edge);
  for (let i = 57; i < 65; i += 2) line(i, 52, i, 57);
  wheel(40, 42, 9, zinc);
  line(43, 34, 61, 50, 1.5);
  line(37, 51, 59, 57, 1.5);
  girder(44 * Math.cos(beam), 44 * Math.sin(beam), x, y, 3.8);
  ctx.save();
  ctx.translate(40, 42);
  ctx.rotate(phase);
  line(-12, 0, 10, 0, 5);
  plate(oxide, -10, -8, -5, -4, -5, 4, -10, 8, -14, 4, -14, -4);
  wheel(0, 0, 3.2, steel);
  wheel(10, 0, 2.2, zinc);
  ctx.restore();

  // The curved horsehead pays out the bridle on a vertical tangent.
  const carrier = 25 - 61 * beam;
  line(-61, -61 * Math.sin(beam), -61, carrier, 1.3);
  line(-61, carrier, -61, 63, 2.1, steel);
  line(-65, carrier, -57, carrier, 2.4);
  line(-61, 50, -61, 65, 6);
  line(-68, 54, -54, 54, 3);
  line(-69, 64, -53, 64, 2.5, steel);
  ctx.rotate(beam);
  plate(steel, -53, -4, 46, -3, 46, 3, -53, 4);
  line(-53, -3, 45, -2, 1.4, sun);
  line(-49, 2, 46, 2, 1.4);
  plate(oxide, -48, -8, -59, -15, -61, -5, -61, 5, -58, 19, -52, 13, -48, 5);
  line(-58, -13, -60, 1, 1.6, edge);
  line(-58, -11, -51, 1, 1.4);
  line(-51, 1, -57, 15, 1.4);
  wheel(0, 0, 4.4, steel);
  wheel(0, 0, 2, sun);
  wheel(44, 0, 2, zinc);
}
