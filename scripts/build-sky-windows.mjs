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
  ['town', 160, .75], ['homestead', 90, .48], ['ranch', 0, .51], ['bridge-study', 290, .47],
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

function makeMask(id, pixels) {
  const mask = Buffer.alloc(W * H, Buffer.from([0,0,128,155]));
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    const i = (y * W + x) * 4;
    const m = y * W + x * 2;
    const [r,g,b] = pixels.subarray(i,i+3);
    if (id === 'bridge-study' && y > 499) {
      // Cool water between the piers. Exclude the road and warm shore.
      const deckY = 618 - .097 * x;
      if (x < 1398 && y > deckY - 17 && y < deckY + 41 - .024*x) continue;
      mask[m+1] = Math.max(0,Math.min(255,(Math.min(g,b)-r+1)*15));
    }
    if (id === 'town') {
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
      // Reserve low blue for the green glass tubing of the bank sign.
      if (x>=388 && x<=424 && y>=128 && y<=172 && pixels[i+3]>100 && g>r+18) mask[m+2]=0;
    }
    if (id === 'homestead') {
      const lamp = Math.hypot(x-677,y-458);
      if (lamp<36) mask[m]=Math.round(205*Math.exp(-lamp*lamp/42)+43*Math.exp(-lamp*lamp/430));
      // Each sash is two by two. Preserve the chair, muntins and tree reflections.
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
    const p = await loadOwnerScoutTheoCutout();
    const pets = await sharp(p.rgba,{raw:{width:p.w,height:p.h,channels:4}}).resize(216).raw().toBuffer({resolveWithObject:true});
    drawContactShadow(art,W,H,838,779,94,9,.34);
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
