export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes) || bytes < 0) {
    return '—';
  }
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 100 || idx === 0 ? val.toFixed(0) : val.toFixed(val >= 10 ? 1 : 2)} ${units[idx]}`;
}

export function formatSpeed(bps: number | null | undefined): string {
  if (!bps || bps <= 0) return '0 KB/s';
  if (bps < 1024 * 1024) {
    return `${(bps / 1024).toFixed(bps >= 100 * 1024 ? 0 : 1)} KB/s`;
  }
  return `${(bps / (1024 * 1024)).toFixed(2)} MB/s`;
}

export function formatEta(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || seconds < 0 || !Number.isFinite(seconds)) {
    return '—';
  }
  if (seconds < 60) return `${Math.ceil(seconds)}s`;
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  if (m < 60) return `${m}m ${s}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

export function formatShortDate(iso: string, lang: 'en' | 'tr'): string {
  try {
    return new Intl.DateTimeFormat(lang === 'tr' ? 'tr-TR' : 'en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function looksLikeDownloadableUrl(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 2048 || /\s/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    return /\.(zip|rar|7z|tar|gz|exe|msi|apk|pdf|docx?|xlsx?|pptx?|mp4|mkv|avi|mov|webm|mp3|wav|flac|iso|img|jpg|png|webp|bin)(\?|$)/i.test(
      parsed.pathname + parsed.search
    );
  } catch {
    return false;
  }
}
