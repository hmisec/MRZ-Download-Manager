import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import type { DownloadCategory } from './types.ts';

const INTERNAL_TEST_SCENARIOS = new Set([
  'range-archive',
  'slow-media',
  'interrupted-drop',
  'single-only',
  'server-error',
  'expired-link',
  'changed-resource',
  'invalid-response',
]);

const EXECUTABLE_EXTENSIONS = new Set([
  'exe', 'msi', 'bat', 'cmd', 'com', 'scr', 'pif', 'ps1', 'vbs', 'js', 'jse', 'wsf', 'dll', 'sys', 'apk', 'sh', 'appimage',
]);

const WINDOWS_RESERVED_NAMES = new Set([
  'CON', 'PRN', 'AUX', 'NUL',
  'COM1', 'COM2', 'COM3', 'COM4', 'COM5', 'COM6', 'COM7', 'COM8', 'COM9',
  'LPT1', 'LPT2', 'LPT3', 'LPT4', 'LPT5', 'LPT6', 'LPT7', 'LPT8', 'LPT9',
]);

export function isInternalTestUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'mrz-test:' && INTERNAL_TEST_SCENARIOS.has(parsed.hostname);
  } catch {
    return false;
  }
}

export function getInternalTestScenario(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'mrz-test:' && INTERNAL_TEST_SCENARIOS.has(parsed.hostname)) {
      return parsed.hostname;
    }
    return null;
  } catch {
    return null;
  }
}

export function isPrivateOrBlockedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    // Loopback, private, link-local, metadata, unspecified, CGNAT, multicast
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }

  if (version === 6) {
    const normalized = ip.toLowerCase();
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA
    if (normalized.startsWith('fe80:')) return true; // Link-local
    if (normalized.startsWith('ff')) return true; // Multicast
    // IPv4-mapped IPv6 address (::ffff:127.0.0.1)
    if (normalized.startsWith('::ffff:')) {
      const mappedV4 = normalized.slice(7);
      if (net.isIP(mappedV4) === 4) {
        return isPrivateOrBlockedIp(mappedV4);
      }
    }
    return false;
  }

  return true;
}

export interface ValidatedUrlResult {
  valid: boolean;
  isInternalTest: boolean;
  scenario: string | null;
  normalizedUrl: string;
  hostname: string;
  reason?: string;
}

export async function validateDownloadUrl(rawUrl: string): Promise<ValidatedUrlResult> {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || trimmed.length > 4096) {
    return { valid: false, isInternalTest: false, scenario: null, normalizedUrl: '', hostname: '', reason: 'Invalid or overly long URL.' };
  }

  if (isInternalTestUrl(trimmed)) {
    const scenario = getInternalTestScenario(trimmed)!;
    return {
      valid: true,
      isInternalTest: true,
      scenario,
      normalizedUrl: `mrz-test://${scenario}`,
      hostname: 'local-test-server',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, isInternalTest: false, scenario: null, normalizedUrl: '', hostname: '', reason: 'Malformed URL format.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      valid: false,
      isInternalTest: false,
      scenario: null,
      normalizedUrl: '',
      hostname: '',
      reason: `Unsupported URL scheme "${parsed.protocol}". Only http: and https: are permitted.`,
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      isInternalTest: false,
      scenario: null,
      normalizedUrl: '',
      hostname: '',
      reason: 'URLs containing embedded credentials are blocked for security.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
    return {
      valid: false,
      isInternalTest: false,
      scenario: null,
      normalizedUrl: '',
      hostname: host,
      reason: 'Local and loopback hosts are blocked to protect internal network resources.',
    };
  }

  // Direct IP literal check
  const bareHost = host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;
  if (net.isIP(bareHost)) {
    if (isPrivateOrBlockedIp(bareHost)) {
      return {
        valid: false,
        isInternalTest: false,
        scenario: null,
        normalizedUrl: '',
        hostname: host,
        reason: 'Private, loopback, or link-local IP addresses are blocked.',
      };
    }
    return { valid: true, isInternalTest: false, scenario: null, normalizedUrl: parsed.toString(), hostname: host };
  }

  // Resolve DNS to guard against private network targets / rebinding
  try {
    const records = await dns.lookup(bareHost, { all: true });
    if (!records.length) {
      return { valid: false, isInternalTest: false, scenario: null, normalizedUrl: '', hostname: host, reason: 'Domain could not be resolved.' };
    }
    for (const record of records) {
      if (isPrivateOrBlockedIp(record.address)) {
        return {
          valid: false,
          isInternalTest: false,
          scenario: null,
          normalizedUrl: '',
          hostname: host,
          reason: 'Domain resolves to a blocked private or loopback network address.',
        };
      }
    }
  } catch {
    return {
      valid: false,
      isInternalTest: false,
      scenario: null,
      normalizedUrl: '',
      hostname: host,
      reason: 'Unable to resolve host DNS.',
    };
  }

  return {
    valid: true,
    isInternalTest: false,
    scenario: null,
    normalizedUrl: parsed.toString(),
    hostname: host,
  };
}

/**
 * Sanitizes filenames while preserving Turkish and Unicode letters/numbers.
 * Blocks path traversal, null bytes, control chars, and Windows reserved device names.
 */
export function sanitizeFilename(rawName: string, fallback = 'download.bin'): string {
  if (!rawName) return fallback;
  let cleaned = rawName.replace(/\0/g, '').trim();
  // Strip any path segments safely (both POSIX and Windows separators)
  cleaned = cleaned.replace(/^.*[\\/]/, '');
  // Replace forbidden filesystem characters while preserving Unicode letters (including ğüşıöçĞÜŞİÖÇ)
  cleaned = cleaned.replace(/[<>:"/\\|?*\x00-\x1f\x7f]/g, '_');
  // Remove leading/trailing dots and spaces (Windows restriction)
  cleaned = cleaned.replace(/^[\s.]+|[\s.]+$/g, '');
  // Collapse whitespace
  cleaned = cleaned.replace(/\s+/g, ' ');

  if (!cleaned || cleaned === '.' || cleaned === '..') {
    cleaned = fallback;
  }

  const ext = path.extname(cleaned);
  const stem = path.basename(cleaned, ext);
  if (WINDOWS_RESERVED_NAMES.has(stem.toUpperCase())) {
    cleaned = `_${cleaned}`;
  }

  if (cleaned.length > 180) {
    const safeExt = ext.slice(0, 20);
    const maxStem = 180 - safeExt.length;
    cleaned = `${stem.slice(0, maxStem)}${safeExt}`;
  }

  return cleaned || fallback;
}

export function extractFilenameFromDisposition(header: string | null): string | null {
  if (!header) return null;
  // RFC 5987 filename*=UTF-8''...
  const starMatch = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header);
  if (starMatch?.[1]) {
    try {
      return sanitizeFilename(decodeURIComponent(starMatch[1].trim()));
    } catch {
      return sanitizeFilename(starMatch[1].trim());
    }
  }
  const regularMatch = /filename\s*=\s*"?([^";]+)"?/i.exec(header);
  if (regularMatch?.[1]) {
    return sanitizeFilename(regularMatch[1].trim());
  }
  return null;
}

export function extractFilenameFromUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const lastSeg = parsed.pathname.split('/').filter(Boolean).pop();
    if (lastSeg) {
      return sanitizeFilename(decodeURIComponent(lastSeg));
    }
  } catch {
    // Ignore parse error
  }
  return 'download.bin';
}

export function resolveInsideDirectory(baseDir: string, ...segments: string[]): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, ...segments);
  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Path traversal attempt rejected.');
  }
  return resolvedTarget;
}

export function isExecutableFilename(filename: string): boolean {
  const ext = path.extname(filename).replace(/^\./, '').toLowerCase();
  return EXECUTABLE_EXTENSIONS.has(ext);
}

export function detectCategoryFromFile(filename: string, mimeType: string): DownloadCategory {
  const ext = path.extname(filename).replace(/^\./, '').toLowerCase();
  const mime = (mimeType || '').toLowerCase();

  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'iso', 'img'].includes(ext) || mime.includes('zip') || mime.includes('compressed') || mime.includes('tar')) {
    return 'Archives';
  }
  if (['mp4', 'mkv', 'avi', 'mov', 'webm', 'flv', 'wmv', 'm4v'].includes(ext) || mime.startsWith('video/')) {
    return 'Videos';
  }
  if (['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'wma'].includes(ext) || mime.startsWith('audio/')) {
    return 'Music';
  }
  if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'bmp', 'ico', 'tiff'].includes(ext) || mime.startsWith('image/')) {
    return 'Images';
  }
  if (['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv', 'json', 'xml', 'md'].includes(ext) || mime.includes('pdf') || mime.includes('document') || mime.startsWith('text/')) {
    return 'Documents';
  }
  if (['exe', 'msi', 'apk', 'dmg', 'deb', 'rpm', 'appimage', 'dll', 'sys'].includes(ext) || mime.includes('msdownload') || mime.includes('octet-stream') && isExecutableFilename(filename)) {
    return 'Software';
  }
  return 'Other';
}

export function isDirectMediaFile(filename: string, mimeType: string): boolean {
  const cat = detectCategoryFromFile(filename, mimeType);
  return cat === 'Videos' || cat === 'Music';
}

export function detectMagicSignature(buffer: Buffer): { signature: string | null; detectedMime: string | null } {
  if (buffer.length < 4) return { signature: null, detectedMime: null };
  const hex = buffer.subarray(0, 12).toString('hex').toUpperCase();

  if (hex.startsWith('504B0304') || hex.startsWith('504B0506')) return { signature: 'ZIP / Office Archive (PK)', detectedMime: 'application/zip' };
  if (hex.startsWith('25504446')) return { signature: 'PDF Document (%PDF)', detectedMime: 'application/pdf' };
  if (hex.startsWith('89504E470D0A1A0A')) return { signature: 'PNG Image', detectedMime: 'image/png' };
  if (hex.startsWith('FFD8FF')) return { signature: 'JPEG Image', detectedMime: 'image/jpeg' };
  if (hex.startsWith('47494638')) return { signature: 'GIF Image', detectedMime: 'image/gif' };
  if (hex.startsWith('1F8B08')) return { signature: 'GZIP Archive', detectedMime: 'application/gzip' };
  if (hex.startsWith('377ABCAF271C')) return { signature: '7-Zip Archive', detectedMime: 'application/x-7z-compressed' };
  if (hex.startsWith('526172211A07')) return { signature: 'RAR Archive', detectedMime: 'application/vnd.rar' };
  if (hex.startsWith('4D5A')) return { signature: 'Windows PE Executable (MZ)', detectedMime: 'application/vnd.microsoft.portable-executable' };
  if (hex.startsWith('7F454C46')) return { signature: 'Linux ELF Binary', detectedMime: 'application/x-elf' };
  if (buffer.length >= 12 && buffer.subarray(4, 8).toString('ascii') === 'ftyp') return { signature: 'MP4 / ISO Base Media', detectedMime: 'video/mp4' };
  if (hex.startsWith('1A45DFA3')) return { signature: 'MKV / WebM Container', detectedMime: 'video/webm' };
  if (hex.startsWith('494433') || hex.startsWith('FFFB') || hex.startsWith('FFF3')) return { signature: 'MP3 Audio', detectedMime: 'audio/mpeg' };
  if (hex.startsWith('664C6143')) return { signature: 'FLAC Audio', detectedMime: 'audio/flac' };
  if (hex.startsWith('4D525A44')) return { signature: 'MRZ Verified Binary Payload', detectedMime: 'application/octet-stream' };

  return { signature: null, detectedMime: null };
}

export function sanitizeExpectedSha256(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  return /^[a-f0-9]{64}$/.test(cleaned) ? cleaned : null;
}
