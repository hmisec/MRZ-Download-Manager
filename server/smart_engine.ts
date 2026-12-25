import path from 'node:path';
import type { DiskSpaceInfo } from './disk_monitor.ts';

export interface SmartEngineInput {
  fileSizeBytes: number | null;
  supportsRange: boolean | null;
  recentFailures: number;
  activeDownloads: number;
  maxConfiguredConnections: number;
  disk: DiskSpaceInfo;
  bandwidthLimitBps: number;
  latencyMs?: number | null;
}

export interface SmartEngineDecision {
  strategy: 'single' | 'segmented' | 'deferred';
  recommendedConnections: number;
  retryMaxAttempts: number;
  retryBaseIntervalSec: number;
  timeoutMs: number;
  queuePriority: 'high' | 'normal' | 'low';
  allowResume: boolean;
  diskSafe: boolean;
  reasons: string[];
  evaluatedAt: string;
}

const SMALL_FILE_THRESHOLD = 1024 * 1024; // 1 MB
const MEDIUM_FILE_THRESHOLD = 4 * 1024 * 1024; // 4 MB
const LARGE_FILE_THRESHOLD = 50 * 1024 * 1024; // 50 MB

export function evaluateDownloadStrategy(input: SmartEngineInput): SmartEngineDecision {
  const reasons: string[] = [];
  const maxConn = Math.max(1, Math.min(16, input.maxConfiguredConnections || 8));
  let diskSafe = true;

  // 1. Disk space safety check
  if (input.disk.totalBytes > 0 && input.fileSizeBytes !== null) {
    const requiredWithMargin = input.fileSizeBytes + 64 * 1024 * 1024;
    if (input.disk.availableBytes < requiredWithMargin) {
      diskSafe = false;
      reasons.push('Available disk space is insufficient for the expected file size plus a 64 MB safety margin.');
      return {
        strategy: 'deferred',
        recommendedConnections: 1,
        retryMaxAttempts: 1,
        retryBaseIntervalSec: 3,
        timeoutMs: 20000,
        queuePriority: 'low',
        allowResume: Boolean(input.supportsRange),
        diskSafe,
        reasons,
        evaluatedAt: new Date().toISOString(),
      };
    }
  } else if (input.disk.lowSpaceWarning) {
    reasons.push('Low disk space detected (<256 MB remaining); monitor storage before large transfers.');
  }

  // 2. Range support check
  if (input.supportsRange === false) {
    reasons.push('Server does not advertise HTTP Range support; using a single reliable connection without unsafe segmentation.');
    return {
      strategy: 'single',
      recommendedConnections: 1,
      retryMaxAttempts: Math.max(1, Math.min(3, input.recentFailures > 0 ? 2 : 3)),
      retryBaseIntervalSec: 3,
      timeoutMs: 30000,
      queuePriority: input.fileSizeBytes !== null && input.fileSizeBytes < SMALL_FILE_THRESHOLD ? 'high' : 'normal',
      allowResume: false,
      diskSafe,
      reasons,
      evaluatedAt: new Date().toISOString(),
    };
  }

  // 3. File size & parallel overhead optimization
  let connections = maxConn;
  let strategy: SmartEngineDecision['strategy'] = 'segmented';
  let queuePriority: SmartEngineDecision['queuePriority'] = 'normal';

  if (input.fileSizeBytes !== null && input.fileSizeBytes < SMALL_FILE_THRESHOLD) {
    strategy = 'single';
    connections = 1;
    queuePriority = 'high';
    reasons.push('Small file (<1 MB): single connection avoids parallel handshake overhead and finishes quickly.');
  } else if (input.fileSizeBytes !== null && input.fileSizeBytes < MEDIUM_FILE_THRESHOLD) {
    connections = Math.min(maxConn, 4);
    reasons.push('Medium file (1–4 MB): capped at up to 4 segments to balance throughput and server load.');
  } else if (input.fileSizeBytes !== null && input.fileSizeBytes >= LARGE_FILE_THRESHOLD) {
    connections = Math.min(maxConn, 8);
    queuePriority = 'low';
    reasons.push('Large file (≥50 MB) with Range support: segmented transfer enabled with lower default queue priority to keep smaller files responsive.');
  } else if (input.supportsRange === true) {
    connections = Math.min(maxConn, 8);
    reasons.push('HTTP Range supported: adaptive multi-connection segmentation enabled.');
  } else {
    strategy = 'single';
    connections = 1;
    reasons.push('Server Range capability unknown prior to probe; starting conservatively with 1 connection.');
  }

  // 4. Connection stability & latency adaptation
  let retryMaxAttempts = 3;
  let retryBaseIntervalSec = 2;
  let timeoutMs = 20000;

  if (input.recentFailures >= 2) {
    connections = Math.min(connections, 2);
    retryMaxAttempts = 5;
    retryBaseIntervalSec = 4;
    timeoutMs = 35000;
    reasons.push('Recent failures detected: reduced concurrency to avoid overloading the server and extended retry backoff.');
  }

  if (input.latencyMs && input.latencyMs > 600) {
    connections = Math.min(connections, 3);
    timeoutMs = 35000;
    reasons.push(`High server latency (${Math.round(input.latencyMs)} ms): using conservative segment count and longer timeout.`);
  }

  // 5. Bandwidth cap awareness
  if (input.bandwidthLimitBps > 0 && input.bandwidthLimitBps <= 512 * 1024) {
    connections = Math.min(connections, 2);
    reasons.push('Active bandwidth limit is ≤512 KB/s: fewer connections reduce TCP overhead.');
  }

  // 6. Concurrency fairness
  if (input.activeDownloads >= 4) {
    connections = Math.min(connections, 4);
    reasons.push('Multiple active downloads running concurrently: balancing connections across tasks.');
  }

  if (connections === 1 && strategy === 'segmented') {
    strategy = 'single';
  }

  return {
    strategy,
    recommendedConnections: connections,
    retryMaxAttempts,
    retryBaseIntervalSec,
    timeoutMs,
    queuePriority,
    allowResume: true,
    diskSafe,
    reasons,
    evaluatedAt: new Date().toISOString(),
  };
}

export function applyNamingTemplate(
  template: string,
  params: {
    originalFilename: string;
    category: string;
    prefix?: string;
    suffix?: string;
  }
): string {
  const safeTemplate = (template || '{original}').trim() || '{original}';
  const extWithDot = path.extname(params.originalFilename);
  const ext = extWithDot.replace(/^\./, '');
  const base = path.basename(params.originalFilename, extWithDot);
  const now = new Date();
  const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  if (safeTemplate === '{original}') {
    return params.originalFilename;
  }

  const rendered = safeTemplate
    .replaceAll('{original}', base)
    .replaceAll('{date}', dateStr)
    .replaceAll('{category}', params.category)
    .replaceAll('{prefix}', params.prefix || '')
    .replaceAll('{suffix}', params.suffix || '')
    .replaceAll('{ext}', ext);

  // If template omitted extension and original had one, keep it safely
  if (ext && !rendered.toLowerCase().endsWith(`.${ext.toLowerCase()}`)) {
    return `${rendered}.${ext}`;
  }
  return rendered;
}
