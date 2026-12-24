import crypto from 'node:crypto';
import type { TestScenarioInfo } from './types.ts';

interface InternalScenarioSpec {
  id: string;
  title: string;
  filename: string;
  sizeBytes: number;
  supportsRange: boolean;
  behavior: string;
  mimeType: string;
  seed: number;
  magicHeader: Buffer;
  chunkDelayMs: number;
  chunkSize: number;
  dropOnceAtRatio?: number;
  errorMode?: 'server_503' | 'expired_410' | 'changed_etag' | 'invalid_range';
}

const SPECS: InternalScenarioSpec[] = [
  {
    id: 'range-archive',
    title: 'Multi-Segment Archive (HTTP Range)',
    filename: 'mrz-sample-arşiv-türkçe.zip',
    sizeBytes: 6 * 1024 * 1024, // 6 MB
    supportsRange: true,
    behavior: 'Supports HTTP 206 Range across 8 concurrent segments with real SHA-256 verification.',
    mimeType: 'application/zip',
    seed: 101,
    magicHeader: Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00]),
    chunkDelayMs: 28,
    chunkSize: 64 * 1024,
  },
  {
    id: 'interrupted-drop',
    title: 'Mid-Stream Drop & Recovery',
    filename: 'recovery-checkpoint-dataset.bin',
    sizeBytes: 4 * 1024 * 1024, // 4 MB
    supportsRange: true,
    behavior: 'Simulates an unexpected network drop once, triggering Interrupted → Recovering → Resume.',
    mimeType: 'application/octet-stream',
    seed: 202,
    magicHeader: Buffer.from('MRZDREC1'),
    chunkDelayMs: 24,
    chunkSize: 48 * 1024,
    dropOnceAtRatio: 0.45,
  },
  {
    id: 'slow-media',
    title: 'Slow Network Direct Media (MP4)',
    filename: 'field-recording-sample.mp4',
    sizeBytes: 3 * 1024 * 1024, // 3 MB
    supportsRange: true,
    behavior: 'Throttled media stream useful for testing speed graphs, pause/resume, and bandwidth profiles.',
    mimeType: 'video/mp4',
    seed: 303,
    magicHeader: Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]), // MP4 ftyp
    chunkDelayMs: 65,
    chunkSize: 32 * 1024,
  },
  {
    id: 'single-only',
    title: 'Single-Connection Fallback (No Range)',
    filename: 'legacy-manual-no-range.pdf',
    sizeBytes: 2 * 1024 * 1024, // 2 MB
    supportsRange: false,
    behavior: 'Server advertises Accept-Ranges: none, verifying automatic fallback to 1 connection.',
    mimeType: 'application/pdf',
    seed: 404,
    magicHeader: Buffer.from('%PDF-1.7'),
    chunkDelayMs: 30,
    chunkSize: 48 * 1024,
  },
  {
    id: 'server-error',
    title: 'Temporary Server Failure (HTTP 503)',
    filename: 'unstable-endpoint-package.tar.gz',
    sizeBytes: 1024 * 1024,
    supportsRange: true,
    behavior: 'Returns HTTP 503 Service Unavailable with retry backoff behavior.',
    mimeType: 'application/gzip',
    seed: 505,
    magicHeader: Buffer.from([0x1f, 0x8b, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00]),
    chunkDelayMs: 20,
    chunkSize: 32 * 1024,
    errorMode: 'server_503',
  },
  {
    id: 'expired-link',
    title: 'Expired URL (HTTP 410 Gone)',
    filename: 'expired-signed-release.exe',
    sizeBytes: 1024 * 1024,
    supportsRange: true,
    behavior: 'Returns HTTP 410 Gone to verify honest failure reporting and link-refresh flow.',
    mimeType: 'application/x-msdownload',
    seed: 606,
    magicHeader: Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]), // MZ header
    chunkDelayMs: 20,
    chunkSize: 32 * 1024,
    errorMode: 'expired_410',
  },
  {
    id: 'changed-resource',
    title: 'Resource Changed on Resume (ETag Drift)',
    filename: 'mutable-snapshot.iso',
    sizeBytes: 3 * 1024 * 1024,
    supportsRange: true,
    behavior: 'Drops once, then changes ETag on resume to verify unsafe segment merge prevention.',
    mimeType: 'application/octet-stream',
    seed: 707,
    magicHeader: Buffer.from('MRZDISO1'),
    chunkDelayMs: 28,
    chunkSize: 48 * 1024,
    dropOnceAtRatio: 0.35,
    errorMode: 'changed_etag',
  },
  {
    id: 'invalid-response',
    title: 'Malformed Range Response',
    filename: 'corrupt-headers.bin',
    sizeBytes: 1024 * 1024,
    supportsRange: true,
    behavior: 'Simulates an invalid Content-Range response so validation halts safely.',
    mimeType: 'application/octet-stream',
    seed: 808,
    magicHeader: Buffer.from('MRZDBAD1'),
    chunkDelayMs: 20,
    chunkSize: 32 * 1024,
    errorMode: 'invalid_range',
  },
];

const dropTracker = new Set<string>();
const hashCache = new Map<string, string>();

function generateDeterministicSlice(spec: InternalScenarioSpec, start: number, endInclusive: number): Buffer {
  const length = endInclusive - start + 1;
  const buf = Buffer.allocUnsafe(length);
  for (let i = 0; i < length; i++) {
    const absIdx = start + i;
    if (absIdx < spec.magicHeader.length) {
      buf[i] = spec.magicHeader[absIdx];
    } else {
      // Fast deterministic pseudo-byte pattern independent of chunk boundaries
      const x = (absIdx * 2654435761 + spec.seed * 1597334677) >>> 0;
      buf[i] = (x ^ (x >>> 13) ^ (absIdx & 0xff)) & 0xff;
    }
  }
  return buf;
}

function getScenarioSha256(spec: InternalScenarioSpec): string {
  const cached = hashCache.get(spec.id);
  if (cached) return cached;
  const hash = crypto.createHash('sha256');
  const step = 256 * 1024;
  for (let offset = 0; offset < spec.sizeBytes; offset += step) {
    const end = Math.min(offset + step - 1, spec.sizeBytes - 1);
    hash.update(generateDeterministicSlice(spec, offset, end));
  }
  const digest = hash.digest('hex');
  hashCache.set(spec.id, digest);
  return digest;
}

export function getTestScenarioSpec(id: string): InternalScenarioSpec | null {
  return SPECS.find((s) => s.id === id) || null;
}

export function listTestScenarios(): TestScenarioInfo[] {
  return SPECS.map((spec) => ({
    id: spec.id,
    url: `mrz-test://${spec.id}`,
    title: spec.title,
    filename: spec.filename,
    sizeBytes: spec.sizeBytes,
    supportsRange: spec.supportsRange,
    behavior: spec.behavior,
    expectedSha256: getScenarioSha256(spec),
    mimeType: spec.mimeType,
  }));
}

export function getTestScenarioEtag(spec: InternalScenarioSpec, downloadId: string, isResume: boolean): string {
  if (spec.errorMode === 'changed_etag' && isResume && dropTracker.has(downloadId)) {
    return `"mrz-${spec.id}-v2-mutated"`;
  }
  return `"mrz-${spec.id}-v1"`;
}

export function getTestScenarioLastModified(spec: InternalScenarioSpec): string {
  const base = Date.UTC(2026, 0, 15 + (spec.seed % 10), 12, 0, 0);
  return new Date(base).toUTCString();
}

export function clearDropState(downloadId: string): void {
  dropTracker.delete(downloadId);
}

export async function streamInternalScenarioSlice(params: {
  spec: InternalScenarioSpec;
  downloadId: string;
  startByte: number;
  endByte: number;
  signal: AbortSignal;
  onChunk: (chunk: Buffer) => Promise<void>;
}): Promise<void> {
  const { spec, downloadId, startByte, endByte, signal, onChunk } = params;
  const totalRangeBytes = endByte - startByte + 1;
  const shouldDropOnce =
    spec.dropOnceAtRatio !== undefined && !dropTracker.has(downloadId);
  const dropAtByte = shouldDropOnce ? Math.floor(totalRangeBytes * spec.dropOnceAtRatio!) : Infinity;

  let cursor = startByte;
  let emitted = 0;

  while (cursor <= endByte) {
    if (signal.aborted) {
      const err = new Error('Transfer aborted');
      err.name = 'AbortError';
      throw err;
    }

    const nextEnd = Math.min(cursor + spec.chunkSize - 1, endByte);
    const slice = generateDeterministicSlice(spec, cursor, nextEnd);
    await onChunk(slice);
    emitted += slice.length;
    cursor = nextEnd + 1;

    if (shouldDropOnce && emitted >= dropAtByte && cursor <= endByte) {
      dropTracker.add(downloadId);
      const err = new Error('Simulated network disconnection (connection reset by peer).');
      (err as Error & { code?: string }).code = 'ECONNRESET';
      throw err;
    }

    if (spec.chunkDelayMs > 0 && cursor <= endByte) {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, spec.chunkDelayMs);
        const onAbort = () => {
          clearTimeout(timer);
          const err = new Error('Transfer aborted');
          err.name = 'AbortError';
          reject(err);
        };
        signal.addEventListener('abort', onAbort, { once: true });
      });
    }
  }
}

export function getExpectedSha256ForScenario(id: string): string | null {
  const spec = getTestScenarioSpec(id);
  return spec ? getScenarioSha256(spec) : null;
}
