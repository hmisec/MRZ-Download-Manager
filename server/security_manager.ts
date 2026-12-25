import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import type { CategoryRule, DownloadCategory } from './types.ts';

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

const APPROVED_NATIVE_COMMANDS = new Set(['add_download', 'ping', 'get_status']);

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
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
    if (normalized.startsWith('fe80:')) return true;
    if (normalized.startsWith('ff')) return true;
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

export function sanitizeFilename(rawName: string, fallback = 'download.bin'): string {
  if (!rawName) return fallback;
  let cleaned = rawName.replace(/\0/g, '').trim();
  cleaned = cleaned.replace(/^.*[\\/]/, '');
  cleaned = cleaned.replace(/[<>:"/\\|?*\x00-\x1f\x7f]/g, '_');
  cleaned = cleaned.replace(/^[\s.]+|[\s.]+$/g, '');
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
    // ignore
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

export function detectCategoryFromFile(
  filename: string,
  mimeType: string,
  customRules?: CategoryRule[]
): DownloadCategory {
  const ext = path.extname(filename).replace(/^\./, '').toLowerCase();
  const mime = (mimeType || '').toLowerCase();

  // Check user-defined custom rules first
  if (customRules && customRules.length > 0) {
    for (const rule of customRules) {
      if (!rule.enabled || rule.category === 'Other') continue;
      if (ext && rule.extensions.some((e) => e.toLowerCase() === ext)) {
        return rule.category;
      }
      if (mime && rule.mimePrefixes.some((p) => p && mime.startsWith(p.toLowerCase()))) {
        return rule.category;
      }
    }
  }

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
    return 'Pictures';
  }
  if (['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv', 'json', 'xml', 'md'].includes(ext) || mime.includes('pdf') || mime.includes('document') || mime.startsWith('text/')) {
    return 'Documents';
  }
  if (['exe', 'msi', 'apk', 'dmg', 'deb', 'rpm', 'appimage', 'dll', 'sys', 'bat', 'cmd', 'ps1'].includes(ext) || mime.includes('msdownload')) {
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

export function isMimeExtensionMismatch(filename: string, detectedMime: string | null): boolean {
  if (!detectedMime) return false;
  const ext = path.extname(filename).replace(/^\./, '').toLowerCase();
  if (!ext) return false;

  const isExeBinary =
    detectedMime === 'application/vnd.microsoft.portable-executable' ||
    detectedMime === 'application/x-elf';
  if (isExeBinary && !EXECUTABLE_EXTENSIONS.has(ext)) {
    return true;
  }

  const expectations: Record<string, string[]> = {
    pdf: ['application/pdf'],
    png: ['image/png'],
    jpg: ['image/jpeg'],
    jpeg: ['image/jpeg'],
    gif: ['image/gif'],
    mp4: ['video/mp4'],
    mp3: ['audio/mpeg'],
    zip: ['application/zip'],
    gz: ['application/gzip'],
  };
  const allowed = expectations[ext];
  if (!allowed) return false;
  return !allowed.includes(detectedMime);
}

export function sanitizeExpectedSha256(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  return /^[a-f0-9]{64}$/.test(cleaned) ? cleaned : null;
}

export function sanitizeExpectedChecksum(raw?: string | null): { algorithm: 'sha256' | 'sha512'; value: string } | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  if (/^[a-f0-9]{64}$/.test(cleaned)) return { algorithm: 'sha256', value: cleaned };
  if (/^[a-f0-9]{128}$/.test(cleaned)) return { algorithm: 'sha512', value: cleaned };
  return null;
}

export function validateNativeMessagingPayload(payload: unknown): {
  valid: boolean;
  reason?: string;
  sanitized?: { command: string; url?: string; filename?: string; extensionId?: string };
} {
  if (!payload || typeof payload !== 'object') {
    return { valid: false, reason: 'Payload must be a JSON object.' };
  }
  const serialized = JSON.stringify(payload);
  if (serialized.length > 8192) {
    return { valid: false, reason: 'Message exceeds maximum Native Messaging size (8 KB).' };
  }
  const obj = payload as Record<string, unknown>;
  const command = typeof obj.command === 'string' ? obj.command : '';
  if (!APPROVED_NATIVE_COMMANDS.has(command)) {
    return { valid: false, reason: `Disallowed Native Messaging command "${command}".` };
  }
  // Never accept arbitrary filesystem paths from extensions
  if ('path' in obj || 'destination' in obj || 'dir' in obj || 'exec' in obj) {
    return { valid: false, reason: 'Filesystem paths and execution commands are rejected from browser extensions.' };
  }
  if (command === 'add_download') {
    if (typeof obj.url !== 'string' || !/^https?:\/\//i.test(obj.url.trim())) {
      return { valid: false, reason: 'add_download requires a valid http/https URL.' };
    }
    return {
      valid: true,
      sanitized: {
        command,
        url: obj.url.trim().slice(0, 4096),
        filename: typeof obj.filename === 'string' ? sanitizeFilename(obj.filename) : undefined,
        extensionId: typeof obj.extensionId === 'string' ? obj.extensionId.slice(0, 128) : undefined,
      },
    };
  }
  return { valid: true, sanitized: { command } };
}
