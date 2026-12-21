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
  ['town', 212, .71], ['homestead', 90, .48], ['ranch', 0, .51], ['bridge-study', 290, .47],
];

// Measured glazing inside storefront mullions, kept clear of pedestrians,
// hanging baskets, parked vehicles and the painted oilfield mural.
const shops = [
  [109,118,763,781], [122,130,763,781], [144,150,772,790],
  [196,204,694,706], [216,223,695,706], [232,240,694,706],
  [307,317,765,785], [328,336,769,787], [385,398,763,782],
  [631,638,778,793], [1158,1165,765,786], [1184,1189,765,782],
  [1207,1216,766,786], [1242,1246,772,785], [1278,1284,771,784],
];

function makeMask(id, pixels) {
  const mask = Buffer.alloc(W * H, Buffer.from([0,0,128,155]));
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    const i = (y * W + x) * 4;
    const m = y * W + x * 2;
    const [r,g,b] = pixels.subarray(i,i+3);
    if (id === 'bridge-study' && y > 499) {
      // Cool water between the piers. Exclude the road, the boat and warm shore.
      const deckY = 618 - .097 * x;
      if (x < 1398 && y > deckY - 17 && y < deckY + 41 - .024*x) continue;
      if (x > 1490 && x < 1555 && y > 547 && y < 571) continue;
      mask[m+1] = Math.max(0,Math.min(255,(Math.min(g,b)-r+1)*15));
    }
    if (id === 'town') {
      // Window centers measured on the north facade. Leave most offices dark.
      const col = [765,806,833,861,888,928].findIndex(cx => Math.abs(cx-x)<6);
      const row = [460,500,538,576,612,649,685,720].findIndex(cy => Math.abs(cy-y)<8);
      if (row>=0 && col>=0 && (row*13 + col*7 + row*col)%11<3) {
        // A few floor lamps, a few brighter offices. No identical lit grid.
        mask[m] = 62 + (row*27 + col*19)%62 + Math.round((y%6)*2);
      }
      if (y>690 && y<795) {
        for (const [l,r,t,b] of shops) {
          if (x>=l && x<=r && y>=t && y<=b) mask[m] = Math.round(32 + (l%24) + 22*(y-t)/(b-t));
        }
        for (const [cx,cy] of [[160,705],[1640,729]]) {
          const d = Math.hypot(x-cx,y-cy);
          if (d<20) mask[m] = Math.round(180*Math.exp(-d*d/20)+32*Math.exp(-d*d/170));
        }
      }
      if (y>759 && y<790 && [763,781,799,816,881,901].some(px=>Math.abs(x-px)<6)) mask[m]=40;
      // Reserve low blue for the green glass tubing of the bank sign.
      if (x>738 && x<767 && y>295 && y<336 && g>r+18) mask[m+2]=0;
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
