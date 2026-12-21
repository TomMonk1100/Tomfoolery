// Fixed illustrations. Never resample a painting through spherical coordinates.
// Use the native source resolution, trimming one row for even mask dimensions.
import fs from 'node:fs';
import sharp from 'sharp';
import { keyWhiteBackground, bleedRgbIntoTransparent } from './sky-art-utils.mjs';
import { loadOwnerScoutTheoCutout, drawContactShadow, blitOver, purgeTinyDust } from './build-sky-assets.mjs';

const base = '/images/sunroom/windows';
const out = 'public' + base;
const W = 1672, H = 940;
const raw = {width: W, height: H, channels: 4};
const scenes = [
  ['town', 160, .75], ['homestead', 90, .48], ['ranch', 0, .51], ['bridge-study', 270, .47],
];

// Walker Street, in source pixels. Keep light inside individual panes.
const shops = [
  [318,325,753,776], [347,352,753,779], [402,421,752,775],
  [428,448,753,774], [489,500,750,770], [511,522,750,770],
  [556,565,750,774], [570,581,750,774], [639,644,756,784],
  [749,760,755,781], [816,832,755,778], [854,868,752,780],
  [1182,1196,739,757], [1258,1268,762,797], [1299,1315,749,777],
  [1323,1333,746,771], [1373,1380,767,800], [1520,1534,751,776],
];

/**
 * Companion data mask channels (half-resolution 836×470 RGBA):
 * - R: Warm amber interior / lantern emissive (0..255)
 * - G: Water surface reflection & ripple weight (0..255)
 * - B: Directional surface facing normalBias in [32..224] (128 = neutral; <128 left/west, >128 right/east);
 *      strict sentinel 0 reserved ONLY on `town` for Burch emerald neon `B` tubes (gated by u_neonMaskEnabled)
 * - A: Material rain porosity (60..220; high for brick/limestone/dirt, low for tin roofs/glass)
 */
function makeMask(id, pixels) {
  const mask = Buffer.alloc(W * H, Buffer.from([0,0,128,155]));
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    const i = (y * W + x) * 4;
    const m = y * W + x * 2;
    const [r,g,b] = pixels.subarray(i,i+3);
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;

    if (id === 'bridge-study') {
      // Material porosity: rocky shore absorbs rain more than bridge concrete.
      mask[m+3] = y > 640 && x < 720 ? 210 : 150;
      if (y > 494) {
        // Cool water between the piers with a soft shoreline feather near y=495..504.
        const deckY = 618 - .097 * x;
        if (x < 1398 && y > deckY - 17 && y < deckY + 41 - .024*x) continue;
        const shoreFeather = Math.max(0, Math.min(1, (y - 494) / 8));
        const cool = Math.max(0, Math.min(255, (Math.min(g, b) - r + 1) * 15));
        mask[m+1] = Math.round(cool * shoreFeather);
      }
    }

    if (id === 'ranch') {
      // Tin barn roof sheds rain; pasture limestone and dry grass darken when wet.
      const onBarnRoof = x >= 835 && x <= 1045 && y >= 478 && y <= 520 && pixels[i + 3] > 200 && Math.abs(r - b) < 42;
      mask[m+3] = onBarnRoof ? 72 : y > 560 ? 195 : 150;
      // Subtle directional normal across the red barn gable vs open bay.
      if (x >= 956 && x <= 1044 && y >= 505 && y <= 582) mask[m+2] = 160;
      // Warm hanging barn lantern glow tucked inside the open hay bay at night.
      if (x >= 840 && x <= 952 && y >= 496 && y <= 576) {
        const dLan = Math.hypot((x - 896) * 0.72, y - 518);
        if (dLan < 42) {
          const interior = lum < 130 ? 1 : 0.45;
          mask[m] = Math.round((56 * Math.exp(-dLan * dLan / 220) + 22 * Math.exp(-dLan * dLan / 950)) * interior);
        }
      }
    }

    if (id === 'town') {
      // Material porosity: Thurber brick street darkens strongly when wet; masonry facades moderately.
      mask[m+3] = y > 812 ? 215 : y > 320 ? 165 : 120;
      // Painterly facade facing: Burch left perspective wall vs main Walker St facade.
      if (x >= 312 && x < 382 && y >= 250 && y <= 810) mask[m+2] = 76;
      else if (x >= 382 && x <= 624 && y >= 250 && y <= 810) mask[m+2] = 164;

      // Top-floor penthouse / mezzanine windows right below the brown crown (skip shadow strip above y=282).
      if (x >= 458 && x <= 584 && y >= 282 && y <= 304 && lum < 88) {
        const paneGlow = 26 + ((Math.floor((x - 458) / 18) * 17) % 24);
        mask[m] = Math.max(mask[m], paneGlow);
      }
      // Left perspective wall windows on the Burch tower (quiet selected offices).
      if (x >= 318 && x <= 376 && y >= 332 && y <= 695 && lum < 82) {
        const row = Math.round((y - 340) / 44);
        if ((row * 11 + Math.floor((x - 318) / 16) * 5) % 9 < 2) {
          mask[m] = Math.max(mask[m], 24 + (row * 13) % 20);
        }
      }
      // The upper windows converge toward the west edge of the tower.
      if (x>=410 && x<=624 && y>=315 && y<=699) {
        const xs = [422,474,506,537,568,614];
        const col = xs.findIndex(cx => Math.abs(cx-x) < 7);
        const row = Math.round((y-328)/45);
        const cy = 328 + row*44.8 + (x-422)*.045*(1-row/8);
        if (col>=0 && row<=8 && Math.abs(y-cy)<10 && (row*13+col*7+row*col)%11<3) {
          const dx=x-xs[col], dy=y-cy;
          const lamp=Math.exp(-(((dx+(col%2?3:-3))/6)**2 + ((dy-4)/8)**2));
          const blind=dy<((row*3+col)%7-9) ? .26 : 1;
          mask[m] = Math.round((18 + (row*27+col*19)%28 + 43*lamp)*blind);
        }
      }
      if (y>=738 && y<=800) {
        for (const [l,r,t,b] of shops) {
          if (x>=l && x<=r && y>=t && y<=b) {
            const glass = Math.min(1, (r-x+1)/4, (x-l+1)/4);
            const lamp = Math.exp(-(((y-t)/(b-t)-.28)**2)*5);
            mask[m] = Math.round((14 + l%18 + 30*lamp)*glass*(.55+Math.min(.45,g/210)));
          }
        }
      }
      // A little spill on the recessed bank entrance and sidewalk.
      if (x>=355 && x<636 && y>=776 && y<829) {
        const spill = 19*Math.exp(-(((x-506)/50)**2 + ((y-806)/9)**2))
          + 11*Math.exp(-(((x-426)/37)**2 + ((y-804)/7)**2));
        mask[m] = Math.max(mask[m],Math.round(spill));
      }
      // Reserve strict B=0 sentinel for the green glass tubing of the bank sign (town only).
      if (x>=388 && x<=424 && y>=128 && y<=172 && pixels[i+3]>100 && g>r+18) mask[m+2]=0;
    }

    if (id === 'homestead') {
      // Tin roof sheds rain cleanly (only cool metallic roof pixels); limestone & dirt darken when wet.
      const onRoof = x >= 195 && x <= 1085 && y >= 312 && y <= 432 && pixels[i + 3] > 200 && Math.abs(r - b) < 34 && lum > 110;
      mask[m+3] = onRoof ? 66 : y > 545 ? 205 : 175;
      // Left limestone gable faces slightly away from the eastern front porch.
      if (x >= 200 && x < 395 && y >= 360 && y <= 630) mask[m+2] = 84;
      else if (x >= 395 && x <= 1030 && y >= 425 && y <= 630) mask[m+2] = 152;

      const lamp = Math.hypot(x-677,y-458);
      if (lamp<36) mask[m]=Math.round(205*Math.exp(-lamp*lamp/42)+43*Math.exp(-lamp*lamp/430));
      // Left gable window (two-by-two sash, subtle warm evening room glow).
      const gable = x >= 288 && x <= 320 && Math.abs(x - 304) > 2 && y >= 462 && y <= 526 && Math.abs(y - 494) > 2;
      if (gable && lum < 145) {
        const pool = Math.exp(-(((x - 304) / 16) ** 2 + ((y - 504) / 28) ** 2));
        mask[m] = Math.max(mask[m], Math.round(28 * (0.7 + 0.65 * pool)));
      }
      // Each front sash is two by two. Preserve the chair, muntins and tree reflections.
      const left = x>=522 && x<=575 && Math.abs(x-549)>2 && y>=442 && y<=530;
      const right = x>=885 && x<=928 && Math.abs(x-906)>2 && y>=450 && y<=529;
      if ((left || right) && Math.abs(y-(left?486:490))>2 && !(left && y>518 && x>560)) {
        const reflection = Math.max(0,Math.min(1,(r-60)/106));
        const pool = Math.exp(-(((x-(left?536:918))/23)**2 + ((y-508)/32)**2));
        mask[m]=Math.round((left ? 47 : 31)*(1-.55*reflection)*(.75+pool));
      }
    }
  }
  return mask;
}

for (const [id, center, horizon] of scenes) {
  const source = sharp('assets/sunroom/windows/' + id + '.png');
  const meta = await source.metadata();
  if (meta.width !== W || Math.abs(meta.height-H)>1) throw new Error('Recalibrate anchors for '+id);
  const pixels = await source.extract({left:0,top:0,width:W,height:H}).ensureAlpha().raw().toBuffer();
  const art = keyWhiteBackground(pixels,W,H,{
    borderLumMin:234,borderChromaMax:24,softFeatherBand:20,keyInteriorHoles:true,
    holeLumMin:240,holeChromaMax:20,minHoleArea:1,stripTinyIslands:3,floodFromBottom:false,
  });
  // Preserve sunlit slivers in water, grasses and storefronts below the skyline.
  for (let i = Math.floor((horizon+.025)*H)*W*4+3; i<art.length; i+=4) art[i]=255;
  if (id==='town') {
    // White lettering, awnings and headlights are paint, not sky holes.
    for (let y=320; y<H; y++) for (let x=0; x<W; x++) {
      const sign = x>=1453 && x<=1515 && y>=498+.12*(x-1453) && y<=518+.12*(x-1453);
      if (sign || (x>1108 && y>580) || (x>=320 && x<=618 && y>320) ||
          (x>=320 && y>632) || y>743) {
        const i=(y*W+x)*4;
        art[i]=pixels[i]; art[i+1]=pixels[i+1]; art[i+2]=pixels[i+2]; art[i+3]=255;
      }
    }
  }
  if (id==='homestead') {
    // Tone down the baked daytime yellow porch-lantern halo so dusk genuinely turns it on.
    for (let y = 442; y <= 492; y++) {
      for (let x = 656; x <= 702; x++) {
        const d = Math.hypot((x - 677) * 1.05, (y - 462) * 0.9);
        if (d > 26) continue;
        const i = (y * W + x) * 4;
        const r = art[i], g = art[i + 1], b = art[i + 2];
        const warmth = Math.max(0, Math.min(1, (r - b - 42) / 110));
        if (warmth <= 0) continue;
        const w = Math.exp(-(d * d) / 210) * warmth;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        // Shift hot yellow glow toward cool shaded glass & weathered limestone.
        const targetR = lum * 0.78 + 16;
        const targetG = lum * 0.76 + 14;
        const targetB = lum * 0.72 + 12;
        art[i] = Math.round(r + (targetR - r) * w * 0.82);
        art[i + 1] = Math.round(g + (targetG - g) * w * 0.82);
        art[i + 2] = Math.round(b + (targetB - b) * w * 0.82);
      }
    }
    const p = await loadOwnerScoutTheoCutout(false);
    const pets = await sharp(p.rgba,{raw:{width:p.w,height:p.h,channels:4}}).resize(216).raw().toBuffer({resolveWithObject:true});
    // Separate tight contact shadows beneath Theo and Scout's paws instead of a single wide slab oval.
    drawContactShadow(art,W,H,791,754,28,7,.38);
    drawContactShadow(art,W,H,874,775,54,8,.30);
    drawContactShadow(art,W,H,846,778,18,5,.42);
    drawContactShadow(art,W,H,904,775,18,5,.38);
    blitOver(art,W,H,pets.data,216,pets.info.height,728,786-pets.info.height,false);
  }
  purgeTinyDust(art,W,H,4);
  bleedRgbIntoTransparent(art,W,H,4);
  const mask = makeMask(id,art);
  const image = await sharp(art,{raw}).webp({quality:96,alphaQuality:100,effort:6}).toFile(out+'/'+id+'.webp');
  const companion = await sharp(mask,{raw:{width:W/2,height:H/2,channels:4}}).png().toFile(out+'/'+id+'-mask.png');
  const sky = Buffer.from('<svg width="1672" height="940" xmlns="http://www.w3.org/2000/svg"><linearGradient id="a" x2="0" y2="1"><stop stop-color="#659ad1"/><stop offset="'+horizon+'" stop-color="#fae4c4"/></linearGradient><rect width="100%" height="100%" fill="url(#a)"/></svg>');
  const poster = await sharp(sky).composite([{input:Buffer.from(art),raw}]).png().toBuffer();
  const thumb = await sharp(poster).resize(1280,720).webp({quality:id==='homestead'?60:78}).toFile(out+'/'+id+'-poster.webp');
  const manifest = {version:'fixed-windows-2',projection:'flat',viewId:id,horizon,
    azMinDeg:center-90,azSpanDeg:180,wraps360:false,topAltDeg:40,bottomAltDeg:-45,
    widthPx:W,heightPx:H,maskWidthPx:W/2,maskHeightPx:H/2,
    albedo:base+'/'+id+'.webp',mask:base+'/'+id+'-mask.png',poster:base+'/'+id+'-poster.webp',
    albedoBytes:image.size,maskBytes:companion.size,posterBytes:thumb.size};
  fs.writeFileSync(out+'/'+id+'.json', JSON.stringify(manifest,null,2)+'\n');
  console.log(id,image.size,thumb.size);
}
