// One continuous source per location. All source landmarks below use normalized
// coordinates so that higher resolution scans can replace the paintings.
import fs from 'node:fs';
import sharp from 'sharp';
import { keyWhiteBackground, bleedRgbIntoTransparent, auditAlphaComponents } from './sky-art-utils.mjs';
import { buildBurchSignSvg, buildOilLanternPostSvg, loadOwnerScoutTheoCutout,
  drawContactShadow, blitOver, purgeTinyDust, paintMaskCircle, buildPosterWebp } from './build-sky-assets.mjs';

const base = '/images/sunroom/windows';
const out = 'public' + base;
fs.mkdirSync(out, {recursive:true});
const W = 4096, H = 1934, half = W / 2;
const raw = { width: W, height: H, channels: 4 };
const rad = Math.PI / 180;
const xAt = offset => Math.round((90 + offset) * W / 180);
const yAt = alt => Math.round((40 - alt) * H / 85);
const save = (id, data) => fs.writeFileSync(out + '/' + id + '.json', JSON.stringify(data, null, 2) + '\n');

async function build(id, center) {
  const town = id === 'town', home = id === 'homestead';
  const { data, info: {width:w, height:h} } = await sharp('assets/sunroom/windows/' + id + '.png')
    .ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const src = keyWhiteBackground(data, w, h, {
    borderLumMin: 239, borderChromaMax: 20, softFeatherBand: 15,
    keyInteriorHoles: true, holeLumMin: 246, holeChromaMax: 12, minHoleArea: 2,
    stripTinyIslands: 12, floodFromBottom: false,
  });
  const horizon = town ? 0.513 : home ? 0.551 : 0.525;
  // Preserve highlights beneath the skyline. Shape the crop around high canopy
  // leaves to avoid a rectangular edge against the moving sky when tilted up.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (y / h > horizon + 0.015) src[i+3] = 255;
    if (y < h * 0.17 && (town || home)) {
      const edge = 0.077 + 0.024 * Math.sin(x * 48 / w) + 0.018 * Math.cos(x * 105 / w)
        + 0.012 * Math.sin(x * 427 / w) + 0.006 * Math.cos(x * 1277 / w);
      if (y / h < edge) src[i+3] = 0;
    }
  }
  purgeTinyDust(src, w, h, 15);
  bleedRgbIntoTransparent(src, w, h, 3);
  const canvas = Buffer.alloc(W * H * 4);
  const mask = Buffer.alloc(W * H, Buffer.from([0,0,128,155]));
  // Match the center of the straight street to a rectilinear camera.
  // Ease the outer park into the side views, where there are no façades.
  const focal = 0.394, join = 35 * rad, atJoin = focal * Math.tan(join);
  const slope = focal / Math.cos(join) ** 2;
  const falloff = slope / (0.5 - atJoin);
  function horizontal(theta) {
    if (!town) {
      // Bring the porch swing and cattle in from the stretched edge of a wide screen.
      return 0.5 + theta / Math.PI + (home ? 0.055 : 0.043) * Math.sin(2 * theta);
    }
    const side = Math.abs(theta);
    const d = side <= join ? focal * Math.tan(side)
      : atJoin + (0.5 - atJoin) * (1 - Math.exp(-falloff * (side - join))) /
        (1 - Math.exp(-falloff * (Math.PI / 2 - join)));
    return 0.5 + Math.sign(theta) * d;
  }
  const sampleY = (theta, alt) => {
    if (!town) return horizon - alt * (alt > 0 ? horizon / (home ? 32 : 40) : (1 - horizon) / 45);
    const scale = focal * w / h / Math.cos(Math.min(Math.abs(theta), 54 * rad));
    const cutoff = -8;
    if (alt >= cutoff) return horizon - scale * Math.tan(alt * rad);
    const start = horizon - scale * Math.tan(cutoff * rad);
    return start + (1 - start) * (cutoff - alt) / (45 + cutoff);
  };
  for (let x = 0; x < W; x++) {
    const a = (x / W - 0.5) * Math.PI;
    const u = Math.min(w - 1.001, Math.max(0, horizontal(a) * w));
    const fx = u % 1;
    for (let y = 0; y < H; y++) {
      const v = Math.min(h - 1.001, h * sampleY(a, 40 - y * 85 / H));
      if (v < 0) continue;
      const fy = v % 1, p = (Math.floor(v) * w + Math.floor(u)) * 4;
      const dest = (y * W + x) * 4;
      for (let c = 0; c < 4; c++) {
        const j = p+c, k = j + w*4;
        canvas[dest+c] = (src[j]*(1-fx) + src[j+4]*fx)*(1-fy) + (src[k]*(1-fx)+src[k+4]*fx)*fy;
      }
      // Lamps and a scattering of individual window panes, aligned in source space.
      if ((x | y) % 2 || !(town || home)) continue;
      const sx = u / w, sy = v / h;
      const lamp = town && (Math.abs(sx-.407) < .002 || Math.abs(sx-.612) < .002) && sy > .53 && sy < .543;
      const pane = town
        ? [.437,.452,.468,.486,.501].some(px => Math.abs(sx-px)<.003)
          && [.276,.313,.352,.391,.429,.466].some(py => Math.abs(sy-py)<.011)
          && Math.sin(Math.round(sx*100)*16+Math.round(sy*20))>0
        : [.102,.145,.194,.253].some(px => Math.abs(sx-px)<.006) && sy>.48 && sy<.55;
      if (lamp || (pane && src[p]<155)) mask[(y/2*half+x/2)*4] = lamp ? 255 : 165;
    }
  }
  const anchors = {
    northWindmill:{azDeg:337,hubAltDeg:10,radiusDeg:3.6},
    northPumpjack:{azDeg:21,pivotAltDeg:0.4,spanDeg:10},
    burchSign:{azDeg:208,altDeg:22,heightDeg:3},
  };
  async function stamp(pipe, offset, bottom, width, height) {
    const sw = Math.round(width * W / 180), sh = Math.round(height * H / 85);
    const pixels = await pipe.resize(sw,sh,{fit:'fill'}).ensureAlpha().raw().toBuffer();
    blitOver(canvas,W,H,pixels,sw,sh,xAt(offset)-Math.floor(sw/2),yAt(bottom)-sh,false);
  }
  if (town) {
    const roof = Math.atan((horizon-.206)*h/(focal*w)*Math.cos(4*rad))/rad;
    const sign = buildBurchSignSvg(210,330);
    await stamp(sharp(Buffer.from(sign.svg)), -4, roof-.55, 3.8, 5.6);
    anchors.burchSign.altDeg = roof-.55+5.6*(1-sign.letterRelY);
    anchors.burchSign.heightDeg = 5.6*sign.letterHeightFrac;
  } else if (home) {
    const pets = await loadOwnerScoutTheoCutout();
    drawContactShadow(canvas,W,H,xAt(0),yAt(-13.6),180,15,.32);
    await stamp(sharp(pets.rgba,{raw:{width:pets.w,height:pets.h,channels:4}}),0,-15,18.4,10.7);
    const lantern = buildOilLanternPostSvg(108,300);
    await stamp(sharp(Buffer.from(lantern.svg)), -8, -14, 2.1, 5.8);
    paintMaskCircle(mask,half,H/2,xAt(-7.3)/2,yAt(-10.2)/2,18,255);
  } else {
    drawContactShadow(canvas,W,H,xAt(-23),yAt(-5.8),60,9,.29);
    drawContactShadow(canvas,W,H,xAt(21),yAt(-6.1),115,10,.29);
  }
  purgeTinyDust(canvas,W,H,12);
  bleedRgbIntoTransparent(canvas,W,H,6);
  const image = await sharp(canvas,{raw}).webp({quality:92,alphaQuality:100,effort:5}).toFile(out+'/'+id+'.webp');
  const m = await sharp(mask,{raw:{width:half,height:H/2,channels:4}}).png().toFile(out+'/'+id+'-mask.png');
  const posterBytes = await buildPosterWebp(canvas,W,H,.5,.58,out+'/'+id+'-poster.webp',[107,163,214],[249,227,197], 76);
  save(id, {version:'four-windows-1',viewId:id,azMinDeg:center-90,azSpanDeg:180,wraps360:false,
    topAltDeg:40,bottomAltDeg:-45,widthPx:W,heightPx:H,maskWidthPx:half,maskHeightPx:H/2,
    albedo:base+'/'+id+'.webp',mask:base+'/'+id+'-mask.png',poster:base+'/'+id+'-poster.webp',
    albedoBytes:image.size,maskBytes:m.size,posterBytes,anchors,alphaAudit:auditAlphaComponents(canvas,W,H)});
  console.log(id,w,h,image.size,posterBytes);
}
for (const [id, center] of [['town',212],['homestead',90],['ranch',0]]) await build(id, center);
const lake = JSON.parse(fs.readFileSync('public/images/sunroom/v2/bridge-manifest.json','utf8'));
save('bridge-study', {...lake, version:'four-windows-1', azMinDeg:200, maskWidthPx:2048, maskHeightPx:768,
  bridgeSpline:{...lake.bridgeSpline,startAzDeg:242,endAzDeg:343}});
