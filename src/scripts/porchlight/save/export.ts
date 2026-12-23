import { PERSONAL_PLACEHOLDER_LABEL, collectReferencedPersonalSourceIds } from '../sim/drawer';
import { SCHEMA_VERSION, type HomeShellId, type PorchlightState } from '../sim/types';
import type { StoredBlobRecord } from './blobs';
import {
  MAX_PERSONAL_SOURCES,
  MAX_PERSONAL_TOTAL_BYTES,
  base64ToBytes,
  bytesToBase64,
  inspectImageHeader,
} from './media';
import { EXPORT_FORMAT, MAX_EXPORT_BYTES, validateState, type ValidationResult } from './validate';

export const ARTWORK_BACKUP_FORMAT = 'porchlight.backup.v1' as const;
export const MAX_ARTWORK_BACKUP_BYTES = 24 * 1024 * 1024;

export interface SaveExportEnvelope {
  format: typeof EXPORT_FORMAT;
  exportedAt: number;
  schemaVersion: typeof SCHEMA_VERSION;
  state: PorchlightState;
}

export interface EmbeddedBlobEntry {
  sourceId: string;
  mime: 'image/png';
  width: number;
  height: number;
  imageBase64: string;
  thumbBase64: string;
  createdAt: number;
}

export interface ArtworkBackupEnvelope {
  format: typeof ARTWORK_BACKUP_FORMAT;
  exportedAt: number;
  schemaVersion: typeof SCHEMA_VERSION;
  includesPersonalArt: true;
  state: PorchlightState;
  blobs: EmbeddedBlobEntry[];
}

export interface ExportPreview {
  residentName: string;
  coins: number;
  revision: number;
  hasActiveActivity: boolean;
  shellId: HomeShellId;
  exportedAt: number;
}

export type ParseExportResult =
  | { ok: true; state: PorchlightState; preview: ExportPreview }
  | { ok: false; status: 'too_large' | 'invalid_json' | 'future_schema' | 'corrupt'; reason: string };

export type ParseArtworkBackupResult =
  | { ok: true; state: PorchlightState; blobs: StoredBlobRecord[]; preview: ExportPreview }
  | { ok: false; status: 'too_large' | 'invalid_json' | 'future_schema' | 'corrupt'; reason: string };

/**
 * Strips personal captions, personal labels, and personal caption overrides so
 * standard `porchlight.save.v1` exports never leak personal art metadata or pixels.
 */
export function sanitizeStateForStandardExport(state: PorchlightState): PorchlightState {
  const personalIds = new Set<string>();
  const designs = state.home.drawer.designs.map((d) => {
    if (d.sourceKind === 'personal_image') {
      personalIds.add(d.id);
      return {
        ...d,
        label: PERSONAL_PLACEHOLDER_LABEL,
        caption: '',
      };
    }
    return d;
  });
  const placements = state.home.drawer.placements.map((p) => {
    if (personalIds.has(p.designId) && p.captionOverride !== undefined) {
      return { ...p, captionOverride: '' };
    }
    return p;
  });
  return {
    ...state,
    home: {
      ...state.home,
      drawer: {
        ...state.home.drawer,
        designs,
        placements,
      },
    },
  };
}

export function serializeSave(state: PorchlightState, exportedAt: number): string {
  const envelope: SaveExportEnvelope = {
    format: EXPORT_FORMAT,
    exportedAt,
    schemaVersion: SCHEMA_VERSION,
    state: sanitizeStateForStandardExport(state),
  };
  return JSON.stringify(envelope);
}

export function serializeArtworkBackup(
  state: PorchlightState,
  blobs: readonly StoredBlobRecord[],
  exportedAt: number,
): { json: string; byteLength: number; blobCount: number } {
  const referenced = collectReferencedPersonalSourceIds(state.home.drawer);
  const included: EmbeddedBlobEntry[] = [];
  for (const b of blobs) {
    if (!referenced.has(b.sourceId)) continue;
    included.push({
      sourceId: b.sourceId,
      mime: 'image/png',
      width: b.width,
      height: b.height,
      imageBase64: bytesToBase64(b.imageBytes),
      thumbBase64: bytesToBase64(b.thumbBytes),
      createdAt: b.createdAt,
    });
  }
  const envelope: ArtworkBackupEnvelope = {
    format: ARTWORK_BACKUP_FORMAT,
    exportedAt,
    schemaVersion: SCHEMA_VERSION,
    includesPersonalArt: true,
    state,
    blobs: included,
  };
  const json = JSON.stringify(envelope);
  const byteLength = new TextEncoder().encode(json).byteLength;
  return { json, byteLength, blobCount: included.length };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function parseSaveExport(jsonText: string): ParseExportResult {
  if (typeof jsonText !== 'string') {
    return { ok: false, status: 'invalid_json', reason: 'Input is not a string' };
  }

  try {
    const byteLength = new TextEncoder().encode(jsonText).byteLength;
    if (byteLength > MAX_EXPORT_BYTES) {
      return { ok: false, status: 'too_large', reason: `Export size exceeds limit of ${MAX_EXPORT_BYTES} bytes` };
    }
  } catch {
    return { ok: false, status: 'invalid_json', reason: 'Failed to encode text for size check' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, status: 'invalid_json', reason: 'Invalid JSON syntax' };
  }

  if (!isRecord(parsed)) {
    return { ok: false, status: 'corrupt', reason: 'Export root is not an object' };
  }

  if (parsed.format !== EXPORT_FORMAT) {
    return { ok: false, status: 'corrupt', reason: `Invalid format: expected ${EXPORT_FORMAT}` };
  }

  if (typeof parsed.exportedAt !== 'number' || !Number.isFinite(parsed.exportedAt)) {
    return { ok: false, status: 'corrupt', reason: 'Invalid or missing exportedAt timestamp' };
  }

  if (typeof parsed.schemaVersion !== 'number' || !Number.isInteger(parsed.schemaVersion)) {
    return { ok: false, status: 'corrupt', reason: 'Invalid or missing schemaVersion' };
  }

  if (parsed.schemaVersion > SCHEMA_VERSION) {
    return {
      ok: false,
      status: 'future_schema',
      reason: `Schema version ${parsed.schemaVersion} is newer than supported version ${SCHEMA_VERSION}`,
    };
  }

  const validationResult: ValidationResult = validateState(parsed.state);
  if (validationResult.status === 'future_schema') {
    return { ok: false, status: 'future_schema', reason: validationResult.reason };
  }
  if (validationResult.status === 'corrupt') {
    return { ok: false, status: 'corrupt', reason: validationResult.reason };
  }

  const state = validationResult.state;
  const preview: ExportPreview = {
    residentName: state.resident.name,
    coins: state.coins,
    revision: state.header.revision,
    hasActiveActivity: state.activity !== null,
    shellId: state.home.shellId,
    exportedAt: parsed.exportedAt,
  };

  return { ok: true, state, preview };
}

/**
 * Validates an explicit artwork backup envelope before anything touches storage:
 * bounded raw bytes -> strict state validation -> strict blob count/byte caps ->
 * re-inspection of every embedded image PNG header.
 */
export function parseArtworkBackup(jsonText: string): ParseArtworkBackupResult {
  if (typeof jsonText !== 'string') {
    return { ok: false, status: 'invalid_json', reason: 'Input is not a string' };
  }

  try {
    const byteLength = new TextEncoder().encode(jsonText).byteLength;
    if (byteLength > MAX_ARTWORK_BACKUP_BYTES) {
      return { ok: false, status: 'too_large', reason: 'Backup exceeds maximum allowed size.' };
    }
  } catch {
    return { ok: false, status: 'invalid_json', reason: 'Failed to encode text for size check' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, status: 'invalid_json', reason: 'Invalid JSON syntax' };
  }

  if (!isRecord(parsed) || parsed.format !== ARTWORK_BACKUP_FORMAT || parsed.includesPersonalArt !== true) {
    return { ok: false, status: 'corrupt', reason: `Invalid backup format: expected ${ARTWORK_BACKUP_FORMAT}` };
  }

  if (typeof parsed.exportedAt !== 'number' || !Number.isFinite(parsed.exportedAt)) {
    return { ok: false, status: 'corrupt', reason: 'Invalid or missing exportedAt timestamp' };
  }

  if (typeof parsed.schemaVersion !== 'number' || !Number.isInteger(parsed.schemaVersion)) {
    return { ok: false, status: 'corrupt', reason: 'Invalid or missing schemaVersion' };
  }
  if (parsed.schemaVersion > SCHEMA_VERSION) {
    return {
      ok: false,
      status: 'future_schema',
      reason: `Backup schema version ${parsed.schemaVersion} is newer than supported version ${SCHEMA_VERSION}`,
    };
  }

  const validation = validateState(parsed.state);
  if (validation.status !== 'ok') {
    return {
      ok: false,
      status: validation.status,
      reason: validation.reason,
    };
  }

  if (!Array.isArray(parsed.blobs) || parsed.blobs.length > MAX_PERSONAL_SOURCES) {
    return { ok: false, status: 'corrupt', reason: 'Backup contains an invalid or oversized artwork list.' };
  }

  const blobs: StoredBlobRecord[] = [];
  const seenIds = new Set<string>();
  let totalDecodedBytes = 0;

  for (const rawBlob of parsed.blobs) {
    if (
      !isRecord(rawBlob) ||
      typeof rawBlob.sourceId !== 'string' ||
      !rawBlob.sourceId.trim() ||
      rawBlob.mime !== 'image/png' ||
      typeof rawBlob.width !== 'number' ||
      !Number.isInteger(rawBlob.width) ||
      typeof rawBlob.height !== 'number' ||
      !Number.isInteger(rawBlob.height) ||
      typeof rawBlob.imageBase64 !== 'string' ||
      typeof rawBlob.thumbBase64 !== 'string' ||
      typeof rawBlob.createdAt !== 'number' ||
      !Number.isFinite(rawBlob.createdAt)
    ) {
      return { ok: false, status: 'corrupt', reason: 'Backup contains a malformed artwork entry.' };
    }
    if (seenIds.has(rawBlob.sourceId)) {
      return { ok: false, status: 'corrupt', reason: 'Backup contains duplicate artwork source IDs.' };
    }
    seenIds.add(rawBlob.sourceId);

    let imageBytes: Uint8Array;
    let thumbBytes: Uint8Array;
    try {
      imageBytes = base64ToBytes(rawBlob.imageBase64);
      thumbBytes = base64ToBytes(rawBlob.thumbBase64);
    } catch {
      return { ok: false, status: 'corrupt', reason: 'Backup artwork base64 data is corrupt.' };
    }

    const imgCheck = inspectImageHeader(imageBytes);
    const thumbCheck = inspectImageHeader(thumbBytes);
    if (!imgCheck.ok || imgCheck.format !== 'png' || !thumbCheck.ok || thumbCheck.format !== 'png') {
      return { ok: false, status: 'corrupt', reason: 'Backup contains an invalid or non-PNG artwork image.' };
    }
    if (imgCheck.width !== rawBlob.width || imgCheck.height !== rawBlob.height) {
      return { ok: false, status: 'corrupt', reason: 'Backup artwork dimensions do not match PNG header.' };
    }

    const recBytes = imageBytes.byteLength + thumbBytes.byteLength;
    totalDecodedBytes += recBytes;
    if (totalDecodedBytes > MAX_PERSONAL_TOTAL_BYTES) {
      return { ok: false, status: 'too_large', reason: 'Backup decoded artwork exceeds 16 MiB cap.' };
    }

    blobs.push({
      sourceId: rawBlob.sourceId,
      mime: 'image/png',
      width: rawBlob.width,
      height: rawBlob.height,
      imageBytes,
      thumbBytes,
      totalBytes: recBytes,
      createdAt: rawBlob.createdAt,
    });
  }

  const state = validation.state;
  const preview: ExportPreview = {
    residentName: state.resident.name,
    coins: state.coins,
    revision: state.header.revision,
    hasActiveActivity: state.activity !== null,
    shellId: state.home.shellId,
    exportedAt: parsed.exportedAt,
  };

  return { ok: true, state, blobs, preview };
}
