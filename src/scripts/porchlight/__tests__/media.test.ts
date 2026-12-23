import { describe, it, expect } from 'vitest';
import {
  inspectImageHeader,
  createSyntheticTestPng,
  MAX_PERSONAL_FILE_BYTES,
  MAX_PERSONAL_SOURCES,
  MAX_PERSONAL_TOTAL_BYTES,
} from '../save/media';
import { createMemoryBlobStore, type StoredBlobRecord } from '../save/blobs';

describe('Porchlight Media Header Validation & Blob Store Quota (D04/D05)', () => {
  it('1. Valid alpha PNG via createSyntheticTestPng', async () => {
    const pngBytes = createSyntheticTestPng(64, 48, [255, 192, 119, 128]);
    const res = await inspectImageHeader(pngBytes);
    expect(res).toEqual({
      ok: true,
      format: 'png',
      width: 64,
      height: 48,
      hasAlpha: true,
      orientation: 1,
    });
  });

  it('2. Valid minimal JPEG with EXIF APP1 orientation 6 and SOF0 120x80', async () => {
    const tiffHeader = [0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00];
    const ifdCount = [0x01, 0x00]; // 1 entry
    const ifdEntry = [
      0x12, 0x01, // Tag 0x0112 (Orientation)
      0x03, 0x00, // Type SHORT
      0x01, 0x00, 0x00, 0x00, // Count 1
      0x06, 0x00, 0x00, 0x00, // Value 6 (4 bytes)
    ];
    const nextIfd = [0x00, 0x00, 0x00, 0x00];
    const exifData = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00, ...tiffHeader, ...ifdCount, ...ifdEntry, ...nextIfd];
    const app1Len = exifData.length + 2;

    const chunks: number[] = [
      0xff, 0xd8, // SOI
      0xff, 0xe1, (app1Len >> 8) & 0xff, app1Len & 0xff,
      ...exifData,
      0xff, 0xc0, 0x00, 0x0b, // SOF0 marker + length (11)
      0x08, // Precision (8 bits)
      0x00, 0x50, // Height = 80 (0x0050)
      0x00, 0x78, // Width = 120 (0x0078)
      0x03, // Number of components (3)
      0x01, 0x22, 0x00,
      0xff, 0xd9, // EOI
    ];
    const jpegBytes = new Uint8Array(chunks);
    const res = await inspectImageHeader(jpegBytes);
    expect(res).toEqual({
      ok: true,
      format: 'jpeg',
      width: 120,
      height: 80,
      orientation: 6,
      hasAlpha: false,
    });
  });

  it('3. Valid minimal static WebP (VP8L 90x60 lossless)', async () => {
    // To get width=90, height=60 with VP8X chunk:
    // VP8X payload: flags (0), reserved (0), width-1 (89 = 0x59, 0x00, 0x00), height-1 (59 = 0x3b, 0x00, 0x00)
    // RIFF size = 4 (WEBP) + 8 (VP8X header) + 10 (VP8X payload) = 22 (0x16)
    const webpBytes = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, // 'RIFF'
      0x16, 0x00, 0x00, 0x00, // Size (22)
      0x57, 0x45, 0x42, 0x50, // 'WEBP'
      0x56, 0x50, 0x38, 0x58, // 'VP8X'
      0x0a, 0x00, 0x00, 0x00, // Chunk length (10)
      0x00, 0x00, 0x00, 0x00, // Flags (no animation, no alpha)
      0x59, 0x00, 0x00, // Width-1 = 89 (90)
      0x3b, 0x00, 0x00, // Height-1 = 59 (60)
    ]);
    const res = await inspectImageHeader(webpBytes);
    expect(res).toEqual({
      ok: true,
      format: 'webp',
      width: 90,
      height: 60,
      orientation: 1,
      hasAlpha: false,
    });
  });

  it('4. Animated APNG (insert acTL chunk before IDAT)', async () => {
    const pngBytes = createSyntheticTestPng(32, 32, [255, 255, 255, 255]);
    let idatIdx = -1;
    for (let i = 0; i < pngBytes.length - 3; i++) {
      if (
        pngBytes[i] === 0x49 &&
        pngBytes[i + 1] === 0x44 &&
        pngBytes[i + 2] === 0x41 &&
        pngBytes[i + 3] === 0x54
      ) {
        idatIdx = i - 4;
        break;
      }
    }
    expect(idatIdx).toBeGreaterThan(0);

    const acTL = new Uint8Array([
      0x00, 0x00, 0x00, 0x08, // length 8
      0x61, 0x63, 0x54, 0x4c, // 'acTL'
      0x00, 0x00, 0x00, 0x02, // num_frames = 2
      0x00, 0x00, 0x00, 0x00, // num_plays = 0
      0x00, 0x00, 0x00, 0x00, // dummy crc
    ]);

    const animatedPng = new Uint8Array(pngBytes.length + acTL.length);
    animatedPng.set(pngBytes.subarray(0, idatIdx), 0);
    animatedPng.set(acTL, idatIdx);
    animatedPng.set(pngBytes.subarray(idatIdx), idatIdx + acTL.length);

    const res = await inspectImageHeader(animatedPng);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe('animated');
    }
  });

  it('5. Animated WebP (VP8X with animation flag bit 0x02)', async () => {
    const webpBytes = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, // 'RIFF'
      0x12, 0x00, 0x00, 0x00, // Size
      0x57, 0x45, 0x42, 0x50, // 'WEBP'
      0x56, 0x50, 0x38, 0x58, // 'VP8X'
      0x0a, 0x00, 0x00, 0x00, // Chunk length (10)
      0x02, 0x00, 0x00, 0x00, // Flags with animation bit (0x02)
      0x59, 0x00, 0x00, // Width - 1
      0x3b, 0x00, 0x00, // Height - 1
    ]);
    const res = await inspectImageHeader(webpBytes);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe('animated');
    }
  });

  it('6. Huge dimensions: PNG header claiming 5000x100 AND 4000x4000 (16 MP > 12 MP)', async () => {
    const pngHugeEdge = createSyntheticTestPng(10, 10, [255, 255, 255, 255]);
    const badWidthPng = new Uint8Array(pngHugeEdge);
    badWidthPng[16] = (5000 >>> 24) & 0xff;
    badWidthPng[17] = (5000 >>> 16) & 0xff;
    badWidthPng[18] = (5000 >>> 8) & 0xff;
    badWidthPng[19] = 5000 & 0xff;
    const res1 = await inspectImageHeader(badWidthPng);
    expect(res1.ok).toBe(false);
    if (!res1.ok) {
      expect(res1.code).toBe('dimensions_too_large');
    }

    const badMpPng = new Uint8Array(pngHugeEdge);
    badMpPng[16] = (4000 >>> 24) & 0xff;
    badMpPng[17] = (4000 >>> 16) & 0xff;
    badMpPng[18] = (4000 >>> 8) & 0xff;
    badMpPng[19] = 4000 & 0xff;
    badMpPng[20] = (4000 >>> 24) & 0xff;
    badMpPng[21] = (4000 >>> 16) & 0xff;
    badMpPng[22] = (4000 >>> 8) & 0xff;
    badMpPng[23] = 4000 & 0xff;
    const res2 = await inspectImageHeader(badMpPng);
    expect(res2.ok).toBe(false);
    if (!res2.ok) {
      expect(res2.code).toBe('dimensions_too_large');
    }
  });

  it('7. SVG disguised as .png', async () => {
    const svgBytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    const res = await inspectImageHeader(svgBytes);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe('unsupported_format');
    }
  });

  it('8. Truncated/corrupt PNG bytes', async () => {
    const corruptBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);
    const res = await inspectImageHeader(corruptBytes);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe('corrupt_header');
    }
  });

  it('9. Oversized buffer (MAX_PERSONAL_FILE_BYTES + 1 bytes)', async () => {
    const oversized = new Uint8Array(MAX_PERSONAL_FILE_BYTES + 1);
    oversized.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    const res = await inspectImageHeader(oversized);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe('too_large');
    }
  });

  it('10. createMemoryBlobStore quota enforcement and remove() updates getUsage()', async () => {
    const store = createMemoryBlobStore();

    for (let i = 0; i < MAX_PERSONAL_SOURCES; i++) {
      const record: StoredBlobRecord = {
        sourceId: `source-${i}`,
        mime: 'image/png',
        width: 10,
        height: 10,
        imageBytes: new Uint8Array(100),
        thumbBytes: new Uint8Array(20),
        totalBytes: 120,
        createdAt: Date.now() + i,
      };
      const putRes = await store.put(record);
      expect(putRes.ok).toBe(true);
    }

    const usage24 = await store.getUsage();
    expect(usage24.count).toBe(24);
    expect(usage24.bytes).toBe(24 * 120);

    const extraRecord: StoredBlobRecord = {
      sourceId: 'source-25',
      mime: 'image/png',
      width: 10,
      height: 10,
      imageBytes: new Uint8Array(100),
      thumbBytes: new Uint8Array(20),
      totalBytes: 120,
      createdAt: Date.now(),
    };
    const failPut = await store.put(extraRecord);
    expect(failPut.ok).toBe(false);

    const usageAfterFail = await store.getUsage();
    expect(usageAfterFail.count).toBe(24);
    const allRecords = await store.list();
    expect(allRecords.length).toBe(24);
    expect(await store.get('source-25')).toBeNull();

    const storeBytes = createMemoryBlobStore();
    const largeRecord: StoredBlobRecord = {
      sourceId: 'large-1',
      mime: 'image/png',
      width: 100,
      height: 100,
      imageBytes: new Uint8Array(15 * 1024 * 1024),
      thumbBytes: new Uint8Array(1024),
      totalBytes: (15 * 1024 * 1024) + 1024,
      createdAt: Date.now(),
    };
    const putLarge = await storeBytes.put(largeRecord);
    expect(putLarge.ok).toBe(true);

    const overflowRecord: StoredBlobRecord = {
      sourceId: 'large-2',
      mime: 'image/png',
      width: 100,
      height: 100,
      imageBytes: new Uint8Array(2 * 1024 * 1024),
      thumbBytes: new Uint8Array(0),
      totalBytes: 2 * 1024 * 1024,
      createdAt: Date.now(),
    };
    const putOverflow = await storeBytes.put(overflowRecord);
    expect(putOverflow.ok).toBe(false);
    expect(await storeBytes.get('large-2')).toBeNull();
    expect(await storeBytes.get('large-1')).not.toBeNull();

    const usageBeforeRemove = await storeBytes.getUsage();
    expect(usageBeforeRemove.count).toBe(1);
    const usageAfterRemove = await storeBytes.remove('large-1');
    expect(usageAfterRemove.count).toBe(0);
    expect(usageAfterRemove.bytes).toBe(0);
    expect(await storeBytes.get('large-1')).toBeNull();
  });
});
