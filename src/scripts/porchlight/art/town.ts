import { mulberry32 } from '../../lander/rng';
import { STUDY } from '../composition';
import { resolveLight, withAlpha, type LightState } from '../lighting';
import { tools } from './materials';
import { shapes } from './shapes';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function mixHex(a: string, b: string, t: number): string {
  const k = clamp(t, 0, 1);
  if (k <= 0) return a;
  if (k >= 1) return b;
  const na = parseInt(a.replace('#', '').slice(0, 6), 16);
  const nb = parseInt(b.replace('#', '').slice(0, 6), 16);
  const r = Math.round(lerp((na >> 16) & 255, (nb >> 16) & 255, k));
  const g = Math.round(lerp((na >> 8) & 255, (nb >> 8) & 255, k));
  const bl = Math.round(lerp(na & 255, nb & 255, k));
  const h = (v: number) => clamp(v, 0, 255).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(bl)}`;
}

// A high bank of broken cloud, with the lowest edges catching the last sun.
function evening(ctx: CanvasRenderingContext2D, light: LightState) {
  const { fill, wash, oval } = shapes(ctx);
  const { ink, dryBrush, grain } = tools(ctx);
  const sky = 'M940 45H1370V370H940Z';
  const isDusk = light.key === 'dusk' && light.nightWeight === 0 && light.dawnWeight === 0;
  const skyStops = isDusk
    ? (['#a284aa', '#d98ca1', '#ff967a', '#ffd486'] as const)
    : light.skyStops;
  fill(wash(0, 42, 0, 247, ...skyStops), sky);

  // Subtle stars and crescent moon in upper sky after dusk.
  if (light.nightWeight > 0.1) {
    const starRng = mulberry32(STUDY.seed + 911);
    for (let i = 0; i < 42; i++) {
      const sx = 950 + starRng() * 395;
      const sy = 58 + Math.pow(starRng(), 1.45) * 155;
      const sr = 0.45 + starRng() * 0.85;
      const alpha = (0.28 + starRng() * 0.58) * light.nightWeight;
      const starColor = starRng() > 0.72 ? '#ffe9c7' : '#e6eeff';
      if (sr > 1.08) {
        oval(withAlpha(starColor, alpha * 0.22), sx, sy, sr * 2.2, sr * 2.2);
      }
      oval(withAlpha(starColor, alpha), sx, sy, sr, sr);
    }

    // Soft moon halo + crescent in upper-right pane (clear of mesquite tips at x <= 1249).
    const moonAlpha = Math.max(light.moonStrength, (light.nightWeight - 0.1) * 0.65);
    const mx = 1288;
    const my = 104;
    ctx.save();
    const halo = ctx.createRadialGradient(mx, my, 2, mx, my, 36);
    halo.addColorStop(0, withAlpha('#c4d6f8', 0.24 * moonAlpha));
    halo.addColorStop(0.42, withAlpha('#9ab3e4', 0.10 * moonAlpha));
    halo.addColorStop(1, withAlpha('#8ea8de', 0));
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(mx, my, 36, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(mx, my);
    ctx.rotate(-0.42);
    ctx.fillStyle = withAlpha('#e3ecff', 0.64 * moonAlpha);
    ctx.beginPath();
    ctx.arc(0, 0, 8, -Math.PI / 2, Math.PI / 2, false);
    const cuspAngle = Math.atan2(8, 8.4);
    ctx.arc(-8.4, 0, 11.6, cuspAngle, -cuspAngle, true);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const random = mulberry32(STUDY.seed + 31);
  const cloudFade = lerp(1, 0.55, light.nightWeight);
  for (let i = 0; i < 41; i++) {
    const level = i / 41;
    ctx.save();
    ctx.translate(924 + random() * 460, 49 + level * 209);
    ctx.rotate(-0.52 * (1 - level) - 0.06);
    ctx.scale(0.36 + random() * 1.04, (1.32 - level * 0.94) * (0.72 + random()));
    const shadow = isDusk
      ? i % 3 === 0 ? '#b66e9085' : '#e9798269'
      : i % 3 === 0
        ? withAlpha(light.cloudShadow, 0.52 * cloudFade)
        : withAlpha(mixHex(light.cloudShadow, skyStops[2], 0.38), 0.41 * cloudFade);
    const lit = isDusk
      ? level < 0.35 ? '#f8978673' : level < 0.77 ? '#ffb36cba' : '#ffda89bb'
      : level < 0.35
        ? withAlpha(mixHex(skyStops[2], light.cloudLight, 0.35), 0.45 * cloudFade)
        : level < 0.77
          ? withAlpha(mixHex(skyStops[2], light.cloudLight, 0.65), 0.73 * cloudFade)
          : withAlpha(light.cloudLight, 0.73 * cloudFade);
    fill(shadow, 'M-56 3Q-27 1 -24 -6Q-13 -11 -8 -5Q-1 -20 19 -14Q31 -18 44 -15L64 -13Q39 -11 30 -7L-4 1Z');
    for (let j = 0; j < 16; j++) {
      const x = random() * 94 - 52;
      const y = -x * 0.15 - 4 + random() * 5;
      oval(lit, x, y, random() * 9 + 2, 0.8 + random() * 3.3, random() * 0.45 - 0.38);
    }
    ink(lit, 2.2, [-50, 5, -23, 1, 0, -3, 24, -6]);
    const rimBrush = isDusk
      ? '#ffde972d'
      : withAlpha(light.cloudLight, 0.18 * lerp(1, 0.4, light.nightWeight));
    dryBrush(250 + i, rimBrush, -37, 2, 79, 7, -0.16);
    ctx.restore();
  }
  grain(sky, 0.064 * lerp(1, 0.7, light.nightWeight));
}

function roofs(ctx: CanvasRenderingContext2D, light: LightState) {
  const { fill, wash, oval } = shapes(ctx);
  const { ink, grain } = tools(ctx);
  const random = mulberry32(STUDY.seed + 58);
  const night = light.nightWeight;
  const dawn = light.dawnWeight;
  const isDusk = night === 0 && dawn === 0;
  const windowGlow = night > 0.35 ? clamp((night - 0.35) / 0.65, 0, 1) : 0;

  const tone = (
    hex: string,
    nightTarget: string,
    nightAmt = 0.88,
    dawnTarget?: string,
    dawnAmt = 0.28,
  ) => {
    let c = hex;
    if (dawn > 0 && dawnTarget) c = mixHex(c, dawnTarget, dawn * dawnAmt);
    if (night > 0) c = mixHex(c, nightTarget, night * nightAmt);
    return c;
  };

  fill(
    tone('#bd7481', '#24243e', 0.9, '#9385a8', 0.25),
    'M940 271L978 264L1030 271L1075 268L1083 263L1104 264L1114 270L1194 274L1221 270L1231 270L1240 264L1273 264L1279 267L1344 259L1360 266V350H940Z',
  );
  fill(
    tone('#88627f', '#1e1f38', 0.9, '#62698c', 0.32),
    'M940 287L982 278L1034 281L1050 276L1118 279L1138 275L1186 280L1220 277L1243 278L1260 272L1294 274L1331 268L1360 276V350H940Z',
  );

  function grove(y: number, tones: [string, string, string, string], count: number) {
    const pal = isDusk
      ? tones
      : [
          tone(tones[0], '#191b31', 0.88, '#4e597a', 0.24),
          tone(tones[1], '#20223b', 0.88, '#586280', 0.22),
          tone(tones[2], '#262742', 0.88, '#666a85', 0.2),
          tone(tones[3], '#2c3252', 0.92, '#e8bc9f', 0.25),
        ];
    for (let i = 0; i < count; i++) {
      const x = 940 + random() * 430;
      const top = y + random() * 13 + 4 * Math.sin(x / 21);
      const r = 4 + random() * (y < 300 ? 5 : 14);
      oval(pal[0], x, top + r, r * 1.12, r * 1.04);
      for (let k = 0; k < 12; k++) {
        const angle = random() * Math.PI;
        const dx = r * Math.cos(angle);
        const dy = r * (1 - Math.sin(angle));
        oval(pal[k % 3], x + dx, top + dy, r * 0.48, r * 0.26, angle * -1);
        if (k % 3 === 1) oval(pal[3], x + dx + 2, top + dy - 2, r * 0.2, r * 0.1, angle * -1);
      }
    }
  }

  grove(281, ['#695675', '#796378', '#875f71', '#d89671'], 58);

  function shop(x: number, y: number, w: number, front: string, side: string) {
    ctx.save();
    ctx.translate(x, y);
    fill(tone(side, '#1b1d34', 0.9, '#4c5778', 0.34), 'M-12 3L0 0V42H-12Z');
    fill(tone(front, '#292946', 0.88, '#8a7c94', 0.18), `M0 0h${w}v40H0Z`);
    const eaveColor = isDusk
      ? '#5439519e'
      : withAlpha(tone('#543951', '#17182d', 0.9, '#424b6b', 0.34), lerp(0.62, 0.76, night));
    fill(eaveColor, `M-13 2L0 -1h${w}v4H0L-13 6Z`);
    const rimColor = isDusk
      ? '#ffd18ba0'
      : withAlpha(tone('#ffd18b', '#4d587c', 0.9, '#ffe2b8', 0.4), lerp(0.63, 0.35, night));
    fill(rimColor, `M0 -1h${w}v1.5H0Z`);

    for (let i = 5; i < w - 4; i += 9) {
      const paneColor = isDusk
        ? '#55425cba'
        : withAlpha(tone('#55425c', '#16172b', 0.92, '#475272', 0.3), lerp(0.73, 0.86, night));
      fill(paneColor, `M${i} 9h4v10h-4Z`);

      const mullionColor = isDusk
        ? '#ffc48390'
        : withAlpha(tone('#ffc483', '#363d5c', 0.9, '#f2cfa5', 0.25), lerp(0.56, 0.14, night));
      fill(mullionColor, `M${i} 10h1v9h-1Z`);

      const isWarmGlint = random() > 0.75;
      if (isDusk) {
        if (isWarmGlint) oval('#ffcf89', i + 2, 15, 0.9, 2);
      } else {
        if (isWarmGlint && night < 0.45) {
          oval(withAlpha('#ffcf89', 1 - night * 1.4), i + 2, 15, 0.9, 2);
        }
        if (windowGlow > 0) {
          const litWindow = isWarmGlint || Math.abs(Math.round(x * 7 + i * 13)) % 5 < 3;
          if (litWindow) {
            const strength = isWarmGlint ? 0.56 : 0.34;
            oval(withAlpha('#ffbe6b', 0.16 * windowGlow), i + 2, 14, 4.2, 6);
            fill(withAlpha('#ffbe6b', strength * windowGlow), `M${i} 9h4v10h-4Z`);
            oval(withAlpha('#ffe2a8', strength * 0.85 * windowGlow), i + 2, 15, 1.1, 2.2);
          }
        }
      }
    }
    ctx.restore();
  }

  for (let i = 0; i < 17; i++) {
    shop(950 + i * 26, 292 + Math.floor(random() * 11), 23, i % 3 ? '#9d7479' : '#dc9973', '#76566f');
  }

  // Subtle cool misty valley veil along the horizon at dawn.
  if (dawn > 0.1) {
    const mistAlpha = dawn * 0.35;
    fill(
      wash(
        0,
        258,
        0,
        54,
        withAlpha('#c8c4e0', 0),
        withAlpha('#d8cde4', mistAlpha * 0.72),
        withAlpha('#f5d8c8', mistAlpha),
        withAlpha('#d4cbe2', 0),
      ),
      'M940 258H1360V312H940Z',
    );
  }

  // Telephone line follows the old storefronts.
  fill(
    tone('#534052', '#1d1f36', 0.88, '#4a5473', 0.25),
    'M1102 252H1104L1106 304H1103Z M1096 254H1111V256H1096Z M1098 259H1110V261H1098Z',
  );
  const wireColor = isDusk
    ? '#583e54b0'
    : withAlpha(tone('#583e54', '#1d1f36', 0.88, '#4c5675', 0.25), 0.69);
  const wireColor2 = isDusk
    ? '#583e54a0'
    : withAlpha(tone('#583e54', '#1d1f36', 0.88, '#4c5675', 0.25), 0.63);
  ink(wireColor, 0.95, [949, 245, 995, 263, 1079, 260, 1104, 255]);
  ink(wireColor2, 0.9, [1104, 255, 1185, 267, 1282, 261, 1367, 245]);

  // A riveted tank with a cone roof and four slender, cross braced legs.
  fill(
    tone('#55435a', '#1b1d34', 0.9, '#4c5878', 0.32),
    'M1180 298L1184 250H1186L1182 299Z M1205 299L1201 250H1203L1208 299Z M1193 250H1195V299H1193Z',
  );
  const braceColor = tone('#55425c', '#1b1d34', 0.9, '#4c5878', 0.32);
  for (const top of [252, 273]) {
    ctx.beginPath();
    ctx.moveTo(1185, top);
    ctx.lineTo(1205, top + 20);
    ctx.moveTo(1202, top);
    ctx.lineTo(1183, top + 20);
    ctx.moveTo(1182, top);
    ctx.lineTo(1205, top);
    ctx.strokeStyle = braceColor;
    ctx.lineWidth = 1.05;
    ctx.stroke();
  }
  fill(
    tone('#58435a', '#1c1e35', 0.9, '#4c5878', 0.32),
    'M1179 233L1193 224V221H1195V225L1207 233L1204 234V248H1207V251L1198 254H1189L1180 250V248H1182V234Z',
  );
  fill(
    wash(
      1183,
      0,
      20,
      0,
      tone('#635678', '#1f233d', 0.9, '#515f82', 0.36),
      tone('#8c7491', '#2a2f4e', 0.9, '#6f7b9c', 0.3),
      tone('#efae8b', '#3e466b', 0.9, '#ecc1a6', 0.25),
    ),
    'M1183 234H1203V248H1183Z',
  );
  fill(tone('#9a7894', '#272b47', 0.9, '#6f7a9c', 0.32), 'M1181 232L1194 225L1206 232Z');
  const towerRimPath = 'M1194 225L1207 232L1201 231Z M1202 234H1203V248H1202Z';
  if (isDusk) {
    fill('#ffd09c', towerRimPath);
  } else {
    if (night < 1) {
      fill(withAlpha(tone('#ffd09c', '#6b7aa3', 0.5, '#ffe0b8', 0.35), 1 - night), towerRimPath);
    }
    if (light.moonStrength > 0.02) {
      fill(withAlpha('#b6cdf7', 0.62 * light.moonStrength), towerRimPath);
    }
  }
  const staveColor = isDusk
    ? '#63435caa'
    : withAlpha(tone('#63435c', '#1a1c31', 0.9, '#4c5778', 0.32), 0.67);
  for (let i = 0; i < 5; i++) {
    ink(staveColor, 0.85, [1185 + i * 4, 234, 1185 + i * 4, 237, 1185 + i * 4, 241, 1185 + i * 4, 248]);
  }

  grove(297, ['#55475c', '#685363', '#735760', '#cd905e'], 34);
  shop(999, 312, 48, '#c6816e', '#725361');
  shop(1046, 304, 65, '#ae7e7b', '#725361');
  shop(1116, 308, 35, '#a06f71', '#604857');
  shop(1156, 301, 48, '#ebaa75', '#91626a');
  shop(1212, 307, 62, '#c47c66', '#845963');
  fill(
    tone('#62485e', '#1e2038', 0.9, '#515c7c', 0.3),
    'M1049 302V296H1068V302Z M1168 300V295H1186V300Z M1217 306V287H1222V306Z',
  );
  fill(
    tone('#edab77', '#3a4366', 0.9, '#e5bfa0', 0.25),
    'M1217 288H1223V290H1217Z M1170 295H1185V296H1170Z',
  );
  fill(
    tone('#4d4351', '#16182c', 0.88, '#454e6b', 0.26),
    'M945 309L978 310L1019 338L1106 347L1151 338L1174 344L1227 332L1305 329V369H945Z',
  );
  grove(338, ['#4d414d', '#5c4f50', '#665655', '#c58752'], 45);
  grain('M940 275H1360V365H940Z', 0.105 * lerp(1, 0.55, night));
}

// Feathery paired leaflets grow along each spray, leaving gaps for the sky.
function mesquite(ctx: CanvasRenderingContext2D, light: LightState) {
  const { fill, oval } = shapes(ctx);
  const { ink, grain } = tools(ctx);
  const random = mulberry32(STUDY.seed + 151);
  const night = light.nightWeight;
  const bark =
    'M941 198Q984 181 1001 159L996 125L956 67L984 92L970 49H978L996 100L1007 109Q1001 79 1023 44L1016 94L1018 144L1057 112L1089 53L1095 54L1075 97L1126 84L1172 53L1151 83L1227 79L1141 91L1101 103L1060 123L1023 156L1064 155L1011 171L984 200L965 229Q1002 212 1044 226Q992 220 946 253H940Z';
  const barkColor = night > 0 ? mixHex('#45313e', '#16182c', night * 0.85) : '#45313e';
  const barkRimColor = night > 0 ? mixHex('#865247', '#232742', night * 0.9) : '#865247';
  const spraySpineColor = night > 0 ? mixHex('#493342', '#16182c', night * 0.85) : '#493342';
  const stemColor = night > 0 ? mixHex('#41323e', '#16182c', night * 0.85) : '#41323e';
  const leafWarm = night > 0 ? mixHex('#a77249', '#2c3252', night * 0.92) : '#a77249';
  const leafDark = night > 0 ? mixHex('#433743', '#15172b', night * 0.85) : '#433743';
  const leafMid = night > 0 ? mixHex('#554642', '#1c2036', night * 0.85) : '#554642';

  fill(barkColor, bark);
  fill(
    barkRimColor,
    'M950 203L986 184L977 195Z M1008 152L1001 114L1008 122Z M1029 143L1071 112L1101 102L1063 121Z M989 221L1011 218L1009 221Z',
  );
  grain(bark, 0.27 * lerp(1, 0.45, night));

  function spray(x: number, y: number, a: number, length: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ink(spraySpineColor, 2.8, [-2, 0, length * 0.35, -4, length * 0.75, 2, length, -2]);
    for (let i = 0; i < 6; i++) {
      const t = (length * (i + 1)) / 6;
      for (const side of [-1, 1]) {
        if (random() < 0.13) continue;
        const color = random() < 0.12 ? leafWarm : random() < 0.48 ? leafDark : leafMid;
        const r = 3.1 + random() * 3.2;
        oval(color, t + 1, side * (r - 1) - 1, r, 1.3 + random(), side * (0.56 + random() * 0.86));
      }
    }
    ctx.restore();
  }

  const stems = [
    [947, 197, 1015, 156],
    [962, 78, 1005, 120],
    [1008, 120, 1017, 48],
    [1033, 141, 1078, 104],
    [1066, 111, 1093, 50],
    [1075, 105, 1155, 86],
    [1110, 99, 1173, 51],
    [1146, 88, 1230, 79],
    [1122, 93, 1171, 131],
    [1010, 164, 1067, 156],
    [985, 223, 1056, 239],
    [944, 237, 986, 218],
    [948, 340, 991, 282],
    [963, 345, 1039, 320],
    [1197, 359, 1237, 314],
  ];
  for (const [x, y, u, v] of stems) {
    const angle = Math.atan2(v - y, u - x);
    ink(stemColor, 4, [x, y, x + (u - x) / 4, y - 4, u - 9, v + 2, u, v]);
    for (let i = 0; i < 7; i++) {
      const t = (i + 1) / 7;
      spray(x + t * (u - x), y + t * (v - y), angle + (i % 2 ? 1 : -1) * (0.35 + random()), 14 + random() * 25);
    }
    spray(u, v, angle, 19);
  }
}

export const town = (ctx: CanvasRenderingContext2D, light: LightState = resolveLight()): void => {
  ctx.save();
  ctx.clip(new Path2D('M946 55H1350V358L946 349Z'));
  evening(ctx, light);
  roofs(ctx, light);
  mesquite(ctx, light);
  ctx.restore();
};
