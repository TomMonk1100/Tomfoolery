// The things that make a flight feel like something: the co-pilot cat, the cat
// bailing out of a crash, and the one-line coach for a first flight. Render-only.
import type { Mood } from '../types';

type Ctx = CanvasRenderingContext2D;
const INK = '#101922';
const IVORY = '#FFF3DC';
const FUR = '#F2A24A';
const STRIPE = '#B86A26';
const PINK = '#FF7F93';

function tri(c: Ctx, ax: number, ay: number, bx: number, by: number, cx: number, cy: number, fill: string) {
  c.beginPath();
  c.moveTo(ax, ay);
  c.lineTo(bx, by);
  c.lineTo(cx, cy);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
}

function oval(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}

/** The co-pilot's head, centred on 0,0 in a window of radius r. */
export function drawCat(c: Ctx, r: number, mood: Mood, t: number, gaze = 0, blink = 0): void {
  c.save();
  c.scale(r / 10, r / 10);
  c.translate(gaze * 0.9, mood === 'scared' ? 1.6 + Math.sin(t * 40) * 0.25 : 1);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  // Ears stand up, and lie flat back when the ground is coming too fast.
  const flat = mood === 'scared';
  for (const s of [-1, 1]) {
    c.save();
    c.scale(s, 1);
    if (flat) {
      tri(c, 3, -5.4, 11.6, -3.6, 7, 0, FUR);
      tri(c, 5, -4, 9.6, -3.2, 7, -1.4, PINK);
    } else {
      tri(c, 1.8, -5, 7.4, -10.2, 8, -1.6, FUR);
      tri(c, 3.8, -5.2, 6.6, -8, 6.8, -3.4, PINK);
    }
    c.restore();
  }
  oval(c, 0, 0.4, 8, 6.9, FUR);
  c.strokeStyle = STRIPE;
  c.lineWidth = 1;
  c.beginPath();
  for (const x of [-2.2, 0, 2.2]) { c.moveTo(x, -6); c.lineTo(x * 0.8, -3.9); }
  c.stroke();
  oval(c, 0, 3.4, 4.7, 3.1, IVORY);

  c.strokeStyle = INK;
  c.lineWidth = 1.15;
  const shut = (x: number, up: boolean) => {
    c.beginPath();
    c.arc(x, up ? -0.4 : -2, 1.7, up ? Math.PI * 1.1 : Math.PI * 0.1, up ? Math.PI * 1.9 : Math.PI * 0.9);
    c.stroke();
  };
  const open = (x: number, rx: number, ry: number, pupil: number) => {
    oval(c, x, -1, rx + 0.45, ry + 0.45, INK);
    oval(c, x, -1, rx, ry, mood === 'scared' ? '#FFFFF5' : '#C9E265');
    oval(c, x + gaze * 0.5, -1, pupil, Math.max(0.2, ry * 0.82), INK);
  };
  if (mood === 'happy') {
    shut(-3.3, true);
    shut(3.3, true);
  } else if (mood === 'blep') {
    // One eye squints, the other only half bothers.
    shut(-3.3, true);
    open(3.3, 1.8, 1.05, 0.75);
  } else if (mood === 'scared') {
    open(-3.3, 2.3, 2.5, 0.6);
    open(3.3, 2.3, 2.5, 0.6);
  } else {
    const ry = Math.max(0.25, (mood === 'surprised' ? 2.1 : 1.7) * (1 - blink));
    open(-3.3, 1.8, ry, mood === 'surprised' ? 1.3 : 0.65);
    open(3.3, 1.8, ry, mood === 'surprised' ? 1.3 : 0.65);
  }

  tri(c, -1, 1.5, 1, 1.5, 0, 2.7, PINK);
  c.lineWidth = 0.8;
  if (mood === 'scared' || mood === 'surprised') {
    oval(c, 0, 4.5, 1.1, mood === 'scared' ? 1.7 : 1.1, INK);
  } else {
    if (mood === 'blep') {
      c.beginPath();
      c.moveTo(-1.5, 3.8);
      c.quadraticCurveTo(-1.9, 8.3, 0.2, 8.2);
      c.quadraticCurveTo(2.2, 8, 1.6, 3.8);
      c.closePath();
      c.fillStyle = PINK;
      c.fill();
      c.stroke();
    }
    c.beginPath();
    c.moveTo(-2.4, 3.3);
    c.quadraticCurveTo(-1.2, 4.6, 0, 2.9);
    c.quadraticCurveTo(1.2, 4.6, 2.4, 3.3);
    c.stroke();
  }
  c.strokeStyle = IVORY;
  c.lineWidth = 0.55;
  c.beginPath();
  for (const s of [-1, 1]) {
    c.moveTo(s * 4.6, 2.6); c.lineTo(s * 9.8, flat ? 1 : 1.9);
    c.moveTo(s * 4.6, 3.8); c.lineTo(s * 9.4, flat ? 3.2 : 4.5);
  }
  c.stroke();
  c.restore();
}

/** A second window into the cabin, big enough to read on a phone. */
export function drawCatCam(c: Ctx, x: number, y: number, r: number, mood: Mood, t: number, gaze: number): void {
  c.save();
  c.translate(x, y);
  oval(c, 0, 0, r + 4, r + 4, INK);
  oval(c, 0, 0, r + 2, r + 2, mood === 'scared' ? '#FF8657' : mood === 'blep' || mood === 'happy' ? '#74EFBF' : IVORY);
  oval(c, 0, 0, r - 1, r - 1, '#213C55');
  c.beginPath();
  c.arc(0, 0, r - 1, 0, Math.PI * 2);
  c.clip();
  const blink = mood === 'neutral' ? Math.max(0, 1 - Math.abs((t % 3.7) - 2) / 0.1) : 0;
  drawCat(c, r * 0.95, mood, t, gaze, blink);
  c.restore();
}

/** A crash is not the end of the co-pilot: out in a bubble, under a parachute. */
export function drawBailout(c: Ctx, x: number, y: number, age: number, S: number, still: boolean): void {
  const rise = still ? 50 : 70 * (1 - Math.exp(-age * 3)) + age * 7;
  const sway = still ? 0 : Math.sin(age * 4.5) * 0.28;
  c.save();
  c.globalAlpha = Math.min(1, Math.max(0, (2.6 - age) * 2));
  c.translate(x, y - rise * S * 0.6);
  c.rotate(sway);
  c.scale(S, S);
  c.strokeStyle = IVORY;
  c.lineWidth = 0.6;
  c.beginPath();
  c.moveTo(-13, -24); c.lineTo(-4, -8);
  c.moveTo(13, -24); c.lineTo(4, -8);
  c.moveTo(0, -24); c.lineTo(0, -10);
  c.stroke();
  c.beginPath();
  c.arc(0, -23, 15, Math.PI, 0);
  c.quadraticCurveTo(7.5, -28, 0, -23);
  c.quadraticCurveTo(-7.5, -28, -15, -23);
  c.fillStyle = '#FF582C';
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 1;
  c.stroke();
  oval(c, 0, 0, 11.5, 11.5, INK);
  oval(c, 0, 0, 10.3, 10.3, '#BFE3E6');
  drawCat(c, 8.6, age < 0.8 ? 'scared' : 'blep', age);
  oval(c, -5, -5.5, 2.2, 1.3, 'rgba(255,255,255,.8)');
  c.restore();
}

/** One short instruction, set just above the thumbs. */
export function drawCoach(c: Ctx, text: string, view: { width: number; y: number }, pulse: number): void {
  c.save();
  c.font = '800 17px "Overpass Variable", system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const w = Math.min(view.width - 24, c.measureText(text).width + 34);
  c.translate(view.width / 2, view.y);
  c.scale(1 + pulse * 0.025, 1 + pulse * 0.025);
  c.fillStyle = INK;
  c.fillRect(-w / 2 - 3, -22, w + 6, 44);
  c.fillStyle = '#FFBE3D';
  c.fillRect(-w / 2, -19, w, 38);
  c.fillStyle = INK;
  c.fillText(text, 0, 1, w - 16);
  c.restore();
}
