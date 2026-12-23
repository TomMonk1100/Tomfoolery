export const MAX_PERSONAL_FILE_BYTES = 8 * 1024 * 1024;
export const MAX_PERSONAL_EDGE = 4096;
export const MAX_PERSONAL_MEGAPIXELS = 12_000_000;
export const NORMALIZED_LONG_EDGE = 768;
export const THUMBNAIL_LONG_EDGE = 128;
export const MAX_PERSONAL_SOURCES = 24;
export const MAX_PERSONAL_TOTAL_BYTES = 16 * 1024 * 1024;

export type ImageFormat = 'png' | 'jpeg' | 'webp';

export type InspectImageResult =
  | {
      ok: true;
      format: ImageFormat;
      width: number;
      height: number;
      orientation: number; // 1..8 (EXIF orientation, 1 = upright)
      hasAlpha: boolean;
    }
  | {
      ok: false;
      code:
        | 'empty'
        | 'too_large'
        | 'unsupported_format'
        | 'animated'
        | 'corrupt_header'
        | 'dimensions_too_large';
      reason: string;
    };

export interface NormalizedPersonalImage {
  mime: 'image/png';
  width: number;
  height: number;
  thumbWidth: number;
  thumbHeight: number;
  imageBytes: Uint8Array;
  thumbBytes: Uint8Array;
  totalBytes: number;
  hasAlpha: boolean;
}

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function readU16BE(bytes: Uint8Array, off: number): number {
  return (bytes[off] << 8) | bytes[off + 1];
}

function readU16LE(bytes: Uint8Array, off: number): number {
  return bytes[off] | (bytes[off + 1] << 8);
}

function readU24LE(bytes: Uint8Array, off: number): number {
  return bytes[off] | (bytes[off + 1] << 8) | (bytes[off + 2] << 16);
}

function readU32BE(bytes: Uint8Array, off: number): number {
  return ((bytes[off] << 24) | (bytes[off + 1] << 16) | (bytes[off + 2] << 8) | bytes[off + 3]) >>> 0;
}

function readU32LE(bytes: Uint8Array, off: number): number {
  return (bytes[off] | (bytes[off + 1] << 8) | (bytes[off + 2] << 16) | (bytes[off + 3] << 24)) >>> 0;
}

function asciiAt(bytes: Uint8Array, off: number, len: number): string {
  let out = '';
  for (let i = 0; i < len && off + i < bytes.length; i++) {
    out += String.fromCharCode(bytes[off + i]);
  }
  return out;
}

function looksLikeSvgOrXml(bytes: Uint8Array): boolean {
  const head = asciiAt(bytes, 0, Math.min(256, bytes.length)).trimStart().toLowerCase();
  return head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'));
}

function checkDimensions(
  format: ImageFormat,
  width: number,
  height: number,
  orientation: number,
  hasAlpha: boolean,
): InspectImageResult {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    return {
      ok: false,
      code: 'corrupt_header',
      reason: 'Image dimensions are invalid. Save a still PNG and try again.',
    };
  }
  if (width > MAX_PERSONAL_EDGE || height > MAX_PERSONAL_EDGE) {
    return {
      ok: false,
      code: 'dimensions_too_large',
      reason: `Image is ${width}×${height}. Limit is ${MAX_PERSONAL_EDGE}px on either side.`,
    };
  }
  if (width * height > MAX_PERSONAL_MEGAPIXELS) {
    return {
      ok: false,
      code: 'dimensions_too_large',
      reason: `Image is ${((width * height) / 1_000_000).toFixed(1)} MP. Limit is 12 MP.`,
    };
  }
  return { ok: true, format, width, height, orientation, hasAlpha };
}

function inspectPng(bytes: Uint8Array): InspectImageResult {
  if (bytes.length < 33) {
    return { ok: false, code: 'corrupt_header', reason: 'PNG file is truncated.' };
  }
  const ihdrLen = readU32BE(bytes, 8);
  if (asciiAt(bytes, 12, 4) !== 'IHDR' || ihdrLen < 13 || 16 + ihdrLen + 4 > bytes.length) {
    return { ok: false, code: 'corrupt_header', reason: 'PNG header is malformed.' };
  }
  const width = readU32BE(bytes, 16);
  const height = readU32BE(bytes, 20);
  const colorType = bytes[25];
  const hasAlpha = colorType === 4 || colorType === 6;

  // Walk PNG chunks boundedly to reject APNG (acTL chunk) before decoding.
  let offset = 8;
  let sawIend = false;
  let chunks = 0;
  while (offset + 8 <= bytes.length && chunks < 2048) {
    const len = readU32BE(bytes, offset);
    const type = asciiAt(bytes, offset + 4, 4);
    if (offset + 12 + len > bytes.length) {
      return { ok: false, code: 'corrupt_header', reason: 'PNG chunk length is invalid or truncated.' };
    }
    if (type === 'acTL') {
      return {
        ok: false,
        code: 'animated',
        reason: 'Animated PNGs are not supported. Save a single still PNG frame instead.',
      };
    }
    if (type === 'IEND') {
      sawIend = true;
      break;
    }
    offset += 12 + len;
    chunks += 1;
  }
  if (!sawIend) {
    return { ok: false, code: 'corrupt_header', reason: 'PNG file is missing end marker.' };
  }
  return checkDimensions('png', width, height, 1, hasAlpha);
}

function parseExifOrientation(bytes: Uint8Array, start: number, end: number): number {
  if (start + 14 > end) return 1;
  if (asciiAt(bytes, start, 4) !== 'Exif' || bytes[start + 4] !== 0 || bytes[start + 5] !== 0) {
    return 1;
  }
  const tiff = start + 6;
  const byteOrder = asciiAt(bytes, tiff, 2);
  const le = byteOrder === 'II';
  if (!le && byteOrder !== 'MM') return 1;
  const r16 = (o: number) => (le ? readU16LE(bytes, o) : readU16BE(bytes, o));
  const r32 = (o: number) => (le ? readU32LE(bytes, o) : readU32BE(bytes, o));
  if (r16(tiff + 2) !== 42) return 1;
  const ifdOff = tiff + r32(tiff + 4);
  if (ifdOff + 2 > end) return 1;
  const count = Math.min(64, r16(ifdOff));
  for (let i = 0; i < count; i++) {
    const entry = ifdOff + 2 + i * 12;
    if (entry + 12 > end) break;
    const tag = r16(entry);
    if (tag === 0x0112) {
      const val = r16(entry + 8);
      return val >= 1 && val <= 8 ? val : 1;
    }
  }
  return 1;
}

function inspectJpeg(bytes: Uint8Array): InspectImageResult {
  let offset = 2;
  let orientation = 1;
  let width = 0;
  let height = 0;
  let segments = 0;

  while (offset + 4 <= bytes.length && segments < 2048) {
    if (bytes[offset] !== 0xff) {
      return { ok: false, code: 'corrupt_header', reason: 'JPEG structure is malformed.' };
    }
    while (offset < bytes.length && bytes[offset] === 0xff) offset += 1;
    if (offset >= bytes.length) break;
    const marker = bytes[offset++];
    if (marker === 0xd9 || marker === 0xda) break; // EOI or SOS
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > bytes.length) {
      return { ok: false, code: 'corrupt_header', reason: 'JPEG segment is truncated.' };
    }
    const segLen = readU16BE(bytes, offset);
    if (segLen < 2 || offset + segLen > bytes.length) {
      return { ok: false, code: 'corrupt_header', reason: 'JPEG segment length is invalid.' };
    }
    if (marker === 0xe1) {
      orientation = parseExifOrientation(bytes, offset + 2, offset + segLen);
    } else if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      if (segLen < 7) {
        return { ok: false, code: 'corrupt_header', reason: 'JPEG frame header is truncated.' };
      }
      height = readU16BE(bytes, offset + 3);
      width = readU16BE(bytes, offset + 5);
      return checkDimensions('jpeg', width, height, orientation, false);
    }
    offset += segLen;
    segments += 1;
  }

  return { ok: false, code: 'corrupt_header', reason: 'JPEG is missing frame dimensions.' };
}

function inspectWebp(bytes: Uint8Array): InspectImageResult {
  if (bytes.length < 20) {
    return { ok: false, code: 'corrupt_header', reason: 'WebP file is truncated.' };
  }
  const riffSize = readU32LE(bytes, 4);
  if (riffSize + 8 > bytes.length + 1) {
    return { ok: false, code: 'corrupt_header', reason: 'WebP container is truncated.' };
  }

  let offset = 12;
  let width = 0;
  let height = 0;
  let hasAlpha = false;
  let chunks = 0;

  while (offset + 8 <= bytes.length && chunks < 1024) {
    const fourcc = asciiAt(bytes, offset, 4);
    const size = readU32LE(bytes, offset + 4);
    const payload = offset + 8;
    if (payload + size > bytes.length) {
      return { ok: false, code: 'corrupt_header', reason: 'WebP chunk is truncated.' };
    }
    if (fourcc === 'ANIM' || fourcc === 'ANMF') {
      return {
        ok: false,
        code: 'animated',
        reason: 'Animated WebP images are not supported. Save a still PNG instead.',
      };
    }
    if (fourcc === 'VP8X') {
      if (size < 10) {
        return { ok: false, code: 'corrupt_header', reason: 'WebP VP8X header is invalid.' };
      }
      const flags = bytes[payload];
      if ((flags & 0x02) !== 0) {
        return {
          ok: false,
          code: 'animated',
          reason: 'Animated WebP images are not supported. Save a still PNG instead.',
        };
      }
      hasAlpha = (flags & 0x10) !== 0;
      width = readU24LE(bytes, payload + 4) + 1;
      height = readU24LE(bytes, payload + 7) + 1;
    } else if (fourcc === 'VP8L' && width === 0) {
      if (size < 5 || bytes[payload] !== 0x2f) {
        return { ok: false, code: 'corrupt_header', reason: 'WebP lossless header is malformed.' };
      }
      const b1 = bytes[payload + 1];
      const b2 = bytes[payload + 2];
      const b3 = bytes[payload + 3];
      const b4 = bytes[payload + 4];
      width = 1 + (((b2 & 0x3f) << 8) | b1);
      height = 1 + (((b4 & 0x0f) << 10) | (b3 << 2) | ((b2 & 0xc0) >> 6));
      hasAlpha = (b4 & 0x10) !== 0;
    } else if (fourcc === 'VP8 ' && width === 0) {
      if (size < 10) {
        return { ok: false, code: 'corrupt_header', reason: 'WebP lossy header is truncated.' };
      }
      if (bytes[payload + 3] !== 0x9d || bytes[payload + 4] !== 0x01 || bytes[payload + 5] !== 0x2a) {
        return { ok: false, code: 'corrupt_header', reason: 'WebP lossy sync bytes are invalid.' };
      }
      width = readU16LE(bytes, payload + 6) & 0x3fff;
      height = readU16LE(bytes, payload + 8) & 0x3fff;
    }
    offset = payload + size + (size & 1);
    chunks += 1;
  }

  if (width === 0 || height === 0) {
    return { ok: false, code: 'corrupt_header', reason: 'WebP is missing image dimensions.' };
  }
  return checkDimensions('webp', width, height, 1, hasAlpha);
}

/**
 * Strictly inspects file signature, bounded header dimensions, EXIF orientation,
 * and animation markers BEFORE any browser image decoding occurs.
 */
export function inspectImageHeader(bytes: Uint8Array): InspectImageResult {
  if (!bytes || bytes.byteLength === 0) {
    return { ok: false, code: 'empty', reason: 'File is empty.' };
  }
  if (bytes.byteLength > MAX_PERSONAL_FILE_BYTES) {
    return {
      ok: false,
      code: 'too_large',
      reason: 'File is larger than 8 MiB. Resize or save a smaller still PNG.',
    };
  }
  if (looksLikeSvgOrXml(bytes)) {
    return {
      ok: false,
      code: 'unsupported_format',
      reason: 'SVG files are not supported. Save a still PNG, JPEG, or WebP instead.',
    };
  }
  if (bytes.length >= 8 && PNG_SIG.every((b, i) => bytes[i] === b)) {
    return inspectPng(bytes);
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return inspectJpeg(bytes);
  }
  if (bytes.length >= 12 && asciiAt(bytes, 0, 4) === 'RIFF' && asciiAt(bytes, 8, 4) === 'WEBP') {
    return inspectWebp(bytes);
  }
  if (bytes.length >= 6 && (asciiAt(bytes, 0, 6) === 'GIF87a' || asciiAt(bytes, 0, 6) === 'GIF89a')) {
    return {
      ok: false,
      code: 'animated',
      reason: 'GIFs are not supported. Save a single still PNG frame instead.',
    };
  }
  return {
    ok: false,
    code: 'unsupported_format',
    reason: 'Unsupported file type. Choose a still PNG, JPEG, or static WebP.',
  };
}

function applyOrientationTransform(
  ctx: CanvasRenderingContext2D,
  orientation: number,
  w: number,
  h: number,
): void {
  switch (orientation) {
    case 2:
      ctx.transform(-1, 0, 0, 1, w, 0);
      break;
    case 3:
      ctx.transform(-1, 0, 0, -1, w, h);
      break;
    case 4:
      ctx.transform(1, 0, 0, -1, 0, h);
      break;
    case 5:
      ctx.transform(0, 1, 1, 0, 0, 0);
      break;
    case 6:
      ctx.transform(0, 1, -1, 0, h, 0);
      break;
    case 7:
      ctx.transform(0, -1, -1, 0, h, w);
      break;
    case 8:
      ctx.transform(0, -1, 1, 0, 0, w);
      break;
    default:
      break;
  }
}

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) resolve(result);
      else reject(new Error('Failed to encode PNG'));
    }, 'image/png');
  });
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * Browser-only normalization pipeline: validates header first, decodes once,
 * respects EXIF orientation, strips metadata by re-encoding to fresh PNGs
 * (`<= 768px` main + `<= 128px` thumbnail), and always closes ImageBitmap.
 */
export async function normalizePersonalImage(
  bytes: Uint8Array,
): Promise<{ ok: true; image: NormalizedPersonalImage } | { ok: false; reason: string }> {
  const header = inspectImageHeader(bytes);
  if (!header.ok) {
    return { ok: false, reason: header.reason };
  }
  if (typeof createImageBitmap !== 'function') {
    return { ok: false, reason: 'This browser cannot decode personal images locally.' };
  }

  const mime =
    header.format === 'png'
      ? 'image/png'
      : header.format === 'jpeg'
        ? 'image/jpeg'
        : 'image/webp';
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mime });
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(blob, { imageOrientation: 'none' });
    if (bitmap.width <= 0 || bitmap.height <= 0 || bitmap.width > MAX_PERSONAL_EDGE || bitmap.height > MAX_PERSONAL_EDGE) {
      return { ok: false, reason: 'Decoded image dimensions failed validation.' };
    }

    const rotated = header.orientation >= 5 && header.orientation <= 8;
    const natW = rotated ? bitmap.height : bitmap.width;
    const natH = rotated ? bitmap.width : bitmap.height;
    const mainScale = Math.min(1, NORMALIZED_LONG_EDGE / Math.max(natW, natH));
    const mainW = Math.max(1, Math.round(natW * mainScale));
    const mainH = Math.max(1, Math.round(natH * mainScale));

    const mainCanvas = document.createElement('canvas');
    mainCanvas.width = mainW;
    mainCanvas.height = mainH;
    const mainCtx = mainCanvas.getContext('2d')!;
    mainCtx.save();
    if (rotated) {
      applyOrientationTransform(mainCtx, header.orientation, mainH, mainW);
      mainCtx.drawImage(bitmap, 0, 0, mainH, mainW);
    } else {
      applyOrientationTransform(mainCtx, header.orientation, mainW, mainH);
      mainCtx.drawImage(bitmap, 0, 0, mainW, mainH);
    }
    mainCtx.restore();

    const thumbScale = Math.min(1, THUMBNAIL_LONG_EDGE / Math.max(mainW, mainH));
    const thumbW = Math.max(1, Math.round(mainW * thumbScale));
    const thumbH = Math.max(1, Math.round(mainH * thumbScale));
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = thumbW;
    thumbCanvas.height = thumbH;
    const thumbCtx = thumbCanvas.getContext('2d')!;
    thumbCtx.drawImage(mainCanvas, 0, 0, thumbW, thumbH);

    const [imageBytes, thumbBytes] = await Promise.all([
      canvasToPngBytes(mainCanvas),
      canvasToPngBytes(thumbCanvas),
    ]);

    return {
      ok: true,
      image: {
        mime: 'image/png',
        width: mainW,
        height: mainH,
        thumbWidth: thumbW,
        thumbHeight: thumbH,
        imageBytes,
        thumbBytes,
        totalBytes: imageBytes.byteLength + thumbBytes.byteLength,
        hasAlpha: header.hasAlpha,
      },
    };
  } catch {
    return {
      ok: false,
      reason: 'Could not decode this image. Try saving a fresh still PNG.',
    };
  } finally {
    bitmap?.close();
  }
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

// --- Pure CRC32 + minimal PNG builder for deterministic tests & staging ---
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function writeU32BE(out: Uint8Array, off: number, val: number): void {
  out[off] = (val >>> 24) & 0xff;
  out[off + 1] = (val >>> 16) & 0xff;
  out[off + 2] = (val >>> 8) & 0xff;
  out[off + 3] = val & 0xff;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  writeU32BE(chunk, 0, data.length);
  for (let i = 0; i < 4; i++) chunk[4 + i] = type.charCodeAt(i);
  chunk.set(data, 8);
  writeU32BE(chunk, 8 + data.length, crc32(chunk.subarray(4, 8 + data.length)));
  return chunk;
}

/** Builds a valid RGBA PNG using uncompressed zlib blocks (zero external deps). */
export function createSyntheticTestPng(
  width: number,
  height: number,
  rgba: readonly [number, number, number, number] = [255, 192, 119, 255],
): Uint8Array {
  const ihdr = new Uint8Array(13);
  writeU32BE(ihdr, 0, width);
  writeU32BE(ihdr, 4, height);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const rowStride = 1 + width * 4;
  const raw = new Uint8Array(rowStride * height);
  for (let y = 0; y < height; y++) {
    const rowOff = y * rowStride;
    raw[rowOff] = 0; // filter none
    for (let x = 0; x < width; x++) {
      const px = rowOff + 1 + x * 4;
      raw[px] = rgba[0];
      raw[px + 1] = rgba[1];
      raw[px + 2] = rgba[2];
      raw[px + 3] = rgba[3];
    }
  }

  // Wrap raw bytes in a valid uncompressed zlib stream (CMF=0x78, FLG=0x01, stored blocks, Adler-32).
  const blocks: Uint8Array[] = [];
  let pos = 0;
  while (pos < raw.length || blocks.length === 0) {
    const sliceLen = Math.min(65535, raw.length - pos);
    const isFinal = pos + sliceLen >= raw.length ? 1 : 0;
    const block = new Uint8Array(5 + sliceLen);
    block[0] = isFinal;
    block[1] = sliceLen & 0xff;
    block[2] = (sliceLen >>> 8) & 0xff;
    const nlen = ~sliceLen & 0xffff;
    block[3] = nlen & 0xff;
    block[4] = (nlen >>> 8) & 0xff;
    block.set(raw.subarray(pos, pos + sliceLen), 5);
    blocks.push(block);
    pos += sliceLen;
  }

  let s1 = 1;
  let s2 = 0;
  for (let i = 0; i < raw.length; i++) {
    s1 = (s1 + raw[i]) % 65521;
    s2 = (s2 + s1) % 65521;
  }
  const adler = ((s2 << 16) | s1) >>> 0;

  const zlibLen = 2 + blocks.reduce((acc, b) => acc + b.length, 0) + 4;
  const zlib = new Uint8Array(zlibLen);
  zlib[0] = 0x78;
  zlib[1] = 0x01;
  let zoff = 2;
  for (const b of blocks) {
    zlib.set(b, zoff);
    zoff += b.length;
  }
  writeU32BE(zlib, zoff, adler);

  const chunks = [
    Uint8Array.from(PNG_SIG),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib),
    pngChunk('IEND', new Uint8Array(0)),
  ];
  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(totalLen);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}
