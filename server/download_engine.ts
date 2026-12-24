import crypto from 'node:crypto';
import fs from 'node:fs';
import { Readable } from 'node:stream';
import type {
  AppSettings,
  CategoryRule,
  DashboardSnapshot,
  DownloadItem,
  QueueProfile,
  SegmentState,
  SpeedSample,
} from './types.ts';
import { DATA_ROOT, DatabaseManager } from './database_manager.ts';
import { FileManager } from './file_manager.ts';
import { IntegrityChecker } from './integrity_checker.ts';
import {
  detectCategoryFromFile,
  extractFilenameFromDisposition,
  extractFilenameFromUrl,
  getInternalTestScenario,
  isDirectMediaFile,
  isExecutableFilename,
  sanitizeExpectedSha256,
  sanitizeFilename,
  validateDownloadUrl,
} from './security_manager.ts';
import {
  clearDropState,
  getExpectedSha256ForScenario,
  getTestScenarioEtag,
  getTestScenarioLastModified,
  getTestScenarioSpec,
  streamInternalScenarioSlice,
} from './test_server.ts';

interface ProbeResult {
  finalUrl: string;
  sourceDomain: string;
  filename: string;
  mimeType: string;
  totalBytes: number | null;
  supportsRange: boolean;
  etag: string | null;
  lastModified: string | null;
  statusCode: number;
  isInternalTest: boolean;
  scenarioId: string | null;
  expectedSha256: string | null;
}

interface ActiveTaskHandle {
  controller: AbortController;
  bytesWindow: number;
  lastBytesTotal: number;
  lastTickMs: number;
}

export class BandwidthController {
  private globalNextAllowedMs = 0;
  private perDownloadNextAllowedMs = new Map<string, number>();

  getEffectiveGlobalLimitBps(settings: AppSettings): number {
    if (settings.bandwidthProfile === 'unrestricted') {
      return settings.globalSpeedLimitKbps > 0 ? settings.globalSpeedLimitKbps * 1024 : 0;
    }
    if (settings.bandwidthProfile === 'gaming') {
      return Math.max(64, settings.gamingProfileLimitKbps) * 1024;
    }
    if (settings.bandwidthProfile === 'streaming') {
      return Math.max(128, settings.streamingProfileLimitKbps) * 1024;
    }
    return settings.globalSpeedLimitKbps > 0 ? settings.globalSpeedLimitKbps * 1024 : 0;
  }

  async throttle(downloadId: string, byteCount: number, itemLimitKbps: number, settings: AppSettings, signal: AbortSignal): Promise<void> {
    if (byteCount <= 0 || signal.aborted) return;
    const now = Date.now();
    let delayMs = 0;

    const globalLimitBps = this.getEffectiveGlobalLimitBps(settings);
    if (globalLimitBps > 0) {
      const slotMs = (byteCount / globalLimitBps) * 1000;
      const startAt = Math.max(now, this.globalNextAllowedMs);
      this.globalNextAllowedMs = startAt + slotMs;
      delayMs = Math.max(delayMs, startAt - now);
    }

    const effectivePerKbps = itemLimitKbps > 0 ? itemLimitKbps : settings.perDownloadSpeedLimitKbps;
    if (effectivePerKbps > 0) {
      const perLimitBps = effectivePerKbps * 1024;
      const slotMs = (byteCount / perLimitBps) * 1000;
      const prev = this.perDownloadNextAllowedMs.get(downloadId) || now;
      const startAt = Math.max(now, prev);
      this.perDownloadNextAllowedMs.set(downloadId, startAt + slotMs);
      delayMs = Math.max(delayMs, startAt - now);
    }

    if (delayMs > 4) {
      const cappedDelay = Math.min(delayMs, 1200);
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, cappedDelay);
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

  clearDownload(downloadId: string): void {
    this.perDownloadNextAllowedMs.delete(downloadId);
  }
}

export class DownloadEngine {
  readonly db: DatabaseManager;
  readonly fileManager: FileManager;
  readonly integrity: IntegrityChecker;
  readonly bandwidth: BandwidthController;

  private activeHandles = new Map<string, ActiveTaskHandle>();
  private retryTimers = new Map<string, NodeJS.Timeout>();
  private speedHistory: SpeedSample[] = [];
  private ticker: NodeJS.Timeout;

  constructor() {
    this.db = new DatabaseManager();
    this.fileManager = new FileManager();
    this.integrity = new IntegrityChecker();
    this.bandwidth = new BandwidthController();

    this.ticker = setInterval(() => this.onMetricsTick(), 1000);
    // Optional startup resume if explicitly enabled
    if (this.db.getState().settings.autoResumeOnStartup) {
      setTimeout(() => this.resumeInterruptedOnStartup(), 500);
    }
  }

  private resumeInterruptedOnStartup(): void {
    const items = this.db.getState().downloads.filter((d) => d.status === 'Interrupted');
    for (const item of items) {
      void this.resumeDownload(item.id);
    }
  }

  private onMetricsTick(): void {
    const now = Date.now();
    const state = this.db.getState();
    let totalSpeed = 0;
    let activeCount = 0;

    for (const item of state.downloads) {
      const handle = this.activeHandles.get(item.id);
      if (handle && (item.status === 'Downloading' || item.status === 'Recovering')) {
        activeCount += 1;
        const dt = Math.max(0.25, (now - handle.lastTickMs) / 1000);
        const deltaBytes = Math.max(0, item.downloadedBytes - handle.lastBytesTotal);
        const instSpeed = Math.round(deltaBytes / dt);
        // Smooth slightly so graphs read naturally while staying strictly derived from real bytes
        item.speedBps = item.speedBps === 0 ? instSpeed : Math.round(item.speedBps * 0.4 + instSpeed * 0.6);
        handle.lastBytesTotal = item.downloadedBytes;
        handle.lastTickMs = now;
        totalSpeed += item.speedBps;

        if (item.totalBytes !== null && item.speedBps > 0) {
          item.etaSeconds = Math.max(0, Math.ceil((item.totalBytes - item.downloadedBytes) / item.speedBps));
        } else {
          item.etaSeconds = null;
        }
      } else if (item.speedBps !== 0) {
        item.speedBps = 0;
        item.etaSeconds = null;
      }
    }

    this.speedHistory.push({ timestamp: now, speedBps: totalSpeed, activeCount });
    if (this.speedHistory.length > 60) {
      this.speedHistory.shift();
    }

    this.pumpQueues();
  }

  private isQueueWithinSchedule(queue: QueueProfile): boolean {
    if (!queue.scheduleEnabled) return true;
    const now = new Date();
    const curMinutes = now.getHours() * 60 + now.getMinutes();
    const [sh, sm] = queue.scheduleStart.split(':').map(Number);
    const [eh, em] = queue.scheduleEnd.split(':').map(Number);
    const startMin = (sh || 0) * 60 + (sm || 0);
    const endMin = (eh || 0) * 60 + (em || 0);

    if (startMin <= endMin) {
      return curMinutes >= startMin && curMinutes <= endMin;
    }
    return curMinutes >= startMin || curMinutes <= endMin;
  }

  private pumpQueues(): void {
    const state = this.db.getState();
    const globalLimit = Math.max(1, state.settings.maxSimultaneousDownloads);
    let globalActive = this.activeHandles.size;
    if (globalActive >= globalLimit) return;

    for (const queue of state.queues) {
      if (queue.paused || !queue.autoStartNext) continue;
      if (!this.isQueueWithinSchedule(queue)) continue;

      const queueActive = state.downloads.filter(
        (d) => d.queueId === queue.id && this.activeHandles.has(d.id)
      ).length;
      if (queueActive >= Math.max(1, queue.maxConcurrent)) continue;

      const pending = state.downloads.filter((d) => d.queueId === queue.id && d.status === 'Pending');
      if (pending.length === 0) continue;

      const priorityRank = { high: 0, normal: 1, low: 2 };
      pending.sort((a, b) => {
        const pr = priorityRank[a.priority] - priorityRank[b.priority];
        if (pr !== 0) return pr;
        if (queue.priorityMode === 'small_first') {
          return (a.totalBytes ?? Number.MAX_SAFE_INTEGER) - (b.totalBytes ?? Number.MAX_SAFE_INTEGER);
        }
        if (queue.priorityMode === 'large_first') {
          return (b.totalBytes ?? 0) - (a.totalBytes ?? 0);
        }
        return a.createdAt.localeCompare(b.createdAt);
      });

      const slots = Math.min(globalLimit - globalActive, queue.maxConcurrent - queueActive, pending.length);
      for (let i = 0; i < slots; i++) {
        void this.startDownloadExecution(pending[i].id, false);
        globalActive += 1;
      }
    }
  }

  private async fetchWithSafeRedirects(url: string, options: RequestInit, signal: AbortSignal, maxHops = 5): Promise<{ response: Response; finalUrl: string; hostname: string }> {
    let currentUrl = url;
    for (let hop = 0; hop <= maxHops; hop++) {
      const check = await validateDownloadUrl(currentUrl);
      if (!check.valid || check.isInternalTest) {
        throw new Error(check.reason || 'Redirect target blocked by security policy.');
      }

      const response = await fetch(check.normalizedUrl, {
        ...options,
        redirect: 'manual',
        signal,
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          throw new Error(`HTTP ${response.status} redirect without Location header.`);
        }
        currentUrl = new URL(location, check.normalizedUrl).toString();
        continue;
      }

      return { response, finalUrl: check.normalizedUrl, hostname: check.hostname };
    }
    throw new Error('Too many redirects (maximum 5 hops exceeded).');
  }

  private async probeRemote(rawUrl: string, downloadId: string, isResume: boolean): Promise<ProbeResult> {
    const validated = await validateDownloadUrl(rawUrl);
    if (!validated.valid) {
      throw Object.assign(new Error(validated.reason || 'Invalid URL'), { code: 'INVALID_URL' });
    }

    if (validated.isInternalTest && validated.scenario) {
      const spec = getTestScenarioSpec(validated.scenario);
      if (!spec) {
        throw Object.assign(new Error('Unknown local test scenario.'), { code: 'NOT_FOUND' });
      }
      if (spec.errorMode === 'server_503') {
        throw Object.assign(new Error('HTTP 503 Service Unavailable — Temporary server failure.'), { code: 'HTTP_503', retryable: true });
      }
      if (spec.errorMode === 'expired_410') {
        throw Object.assign(new Error('HTTP 410 Gone — This download link has expired. Provide a refreshed URL to continue.'), { code: 'HTTP_410', retryable: false });
      }
      if (spec.errorMode === 'invalid_range') {
        throw Object.assign(new Error('Invalid Content-Range header returned by server. Transfer halted safely to avoid file corruption.'), { code: 'INVALID_RANGE', retryable: false });
      }

      return {
        finalUrl: validated.normalizedUrl,
        sourceDomain: 'local-test-server',
        filename: spec.filename,
        mimeType: spec.mimeType,
        totalBytes: spec.sizeBytes,
        supportsRange: spec.supportsRange,
        etag: getTestScenarioEtag(spec, downloadId, isResume),
        lastModified: getTestScenarioLastModified(spec),
        statusCode: spec.supportsRange ? 206 : 200,
        isInternalTest: true,
        scenarioId: spec.id,
        expectedSha256: getExpectedSha256ForScenario(spec.id),
      };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      let headOk = false;
      let res: Response | null = null;
      let finalUrl = validated.normalizedUrl;
      let hostname = validated.hostname;

      try {
        const headAttempt = await this.fetchWithSafeRedirects(
          validated.normalizedUrl,
          { method: 'HEAD', headers: { 'User-Agent': 'MRZ-Download-Manager/1.0' } },
          controller.signal
        );
        res = headAttempt.response;
        finalUrl = headAttempt.finalUrl;
        hostname = headAttempt.hostname;
        headOk = res.ok;
      } catch {
        headOk = false;
      }

      if (!headOk || !res) {
        const getProbe = await this.fetchWithSafeRedirects(
          validated.normalizedUrl,
          {
            method: 'GET',
            headers: {
              'User-Agent': 'MRZ-Download-Manager/1.0',
              Range: 'bytes=0-0',
            },
          },
          controller.signal
        );
        res = getProbe.response;
        finalUrl = getProbe.finalUrl;
        hostname = getProbe.hostname;
        // Abort body read immediately after headers
        if (res.body) {
          void res.body.cancel();
        }
      }

      if (res.status === 410 || res.status === 404) {
        throw Object.assign(new Error(`HTTP ${res.status} — Resource unavailable or link expired.`), { code: `HTTP_${res.status}`, retryable: false });
      }
      if (res.status === 401 || res.status === 403) {
        throw Object.assign(new Error(`HTTP ${res.status} — Access denied by server (authentication or access restriction).`), { code: `HTTP_${res.status}`, retryable: false });
      }
      if (res.status >= 500) {
        throw Object.assign(new Error(`HTTP ${res.status} — Temporary server error.`), { code: `HTTP_${res.status}`, retryable: true });
      }
      if (!res.ok && res.status !== 206) {
        throw Object.assign(new Error(`HTTP ${res.status} — Unexpected server response.`), { code: `HTTP_${res.status}`, retryable: false });
      }

      const contentRange = res.headers.get('content-range');
      let totalBytes: number | null = null;
      let supportsRange = (res.headers.get('accept-ranges') || '').toLowerCase().includes('bytes');

      if (res.status === 206 && contentRange) {
        supportsRange = true;
        const match = /bytes\s+\d+-\d+\/(\d+)/i.exec(contentRange);
        if (match?.[1]) {
          totalBytes = parseInt(match[1], 10);
        }
      }

      if (totalBytes === null) {
        const lenHeader = res.headers.get('content-length');
        if (lenHeader && /^\d+$/.test(lenHeader.trim())) {
          totalBytes = parseInt(lenHeader.trim(), 10);
        }
      }

      const disposition = res.headers.get('content-disposition');
      const filename = extractFilenameFromDisposition(disposition) || extractFilenameFromUrl(finalUrl);
      const mimeType = (res.headers.get('content-type') || 'application/octet-stream').split(';')[0].trim();

      return {
        finalUrl,
        sourceDomain: hostname,
        filename: sanitizeFilename(filename),
        mimeType,
        totalBytes: totalBytes && totalBytes > 0 ? totalBytes : null,
        supportsRange,
        etag: res.headers.get('etag'),
        lastModified: res.headers.get('last-modified'),
        statusCode: res.status,
        isInternalTest: false,
        scenarioId: null,
        expectedSha256: null,
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  async addDownload(input: {
    url: string;
    filename?: string;
    connections?: number;
    queueId?: string;
    priority?: 'high' | 'normal' | 'low';
    expectedSha256?: string | null;
    startImmediately?: boolean;
    perDownloadSpeedLimitKbps?: number;
  }): Promise<DownloadItem> {
    const validated = await validateDownloadUrl(input.url);
    if (!validated.valid) {
      throw new Error(validated.reason || 'Invalid URL');
    }

    const state = this.db.getState();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const scenario = validated.isInternalTest && validated.scenario ? getTestScenarioSpec(validated.scenario) : null;

    const initialFilename = sanitizeFilename(
      input.filename || scenario?.filename || extractFilenameFromUrl(validated.normalizedUrl)
    );
    const mimeType = scenario?.mimeType || 'application/octet-stream';
    const category = detectCategoryFromFile(initialFilename, mimeType);
    const expectedSha = sanitizeExpectedSha256(input.expectedSha256) || (scenario ? getExpectedSha256ForScenario(scenario.id) : null);
    const connectionsConfigured = Math.max(
      1,
      Math.min(16, Math.round(input.connections ?? state.settings.defaultConnectionsPerDownload))
    );
    const queueId = state.queues.some((q) => q.id === input.queueId) ? input.queueId! : 'default';

    const item: DownloadItem = {
      id,
      url: validated.normalizedUrl,
      sourceDomain: validated.hostname,
      filename: initialFilename,
      category,
      destinationPath: null,
      mimeType,
      totalBytes: scenario ? scenario.sizeBytes : null,
      downloadedBytes: 0,
      speedBps: 0,
      etaSeconds: null,
      status: 'Pending',
      errorMessage: null,
      errorCode: null,
      supportsRange: scenario ? scenario.supportsRange : null,
      connectionsConfigured,
      connectionsActive: 0,
      etag: null,
      lastModified: null,
      expectedSha256: expectedSha,
      actualSha256: null,
      verificationStatus: 'unverified',
      isExecutableWarning: isExecutableFilename(initialFilename),
      isMedia: isDirectMediaFile(initialFilename, mimeType),
      queueId,
      priority: input.priority || 'normal',
      retryCount: 0,
      maxRetries: state.settings.maxRetries,
      perDownloadSpeedLimitKbps: Math.max(0, Number(input.perDownloadSpeedLimitKbps) || 0),
      segments: [],
      createdAt: now,
      updatedAt: now,
      completedAt: null,
      resumableReason: null,
      resourceChanged: false,
    };

    state.downloads.unshift(item);
    this.db.flushNow();

    const shouldStartNow = input.startImmediately !== false;
    if (shouldStartNow && this.activeHandles.size < Math.max(1, state.settings.maxSimultaneousDownloads)) {
      void this.startDownloadExecution(item.id, false);
    } else {
      this.pumpQueues();
    }

    return item;
  }

  private createSegments(item: DownloadItem, totalBytes: number | null, supportsRange: boolean): SegmentState[] {
    if (!supportsRange || totalBytes === null || totalBytes < 256 * 1024) {
      return [
        {
          index: 0,
          startByte: 0,
          endByte: totalBytes !== null ? totalBytes - 1 : -1,
          downloadedBytes: 0,
          status: 'pending',
          speedBps: 0,
          tempFile: this.fileManager.getSegmentTempPath(item.id, 0),
        },
      ];
    }

    // Adaptive segment count: don't overload servers on small files
    let segCount = item.connectionsConfigured;
    if (totalBytes < 1024 * 1024) segCount = Math.min(segCount, 2);
    else if (totalBytes < 3 * 1024 * 1024) segCount = Math.min(segCount, 4);
    segCount = Math.max(1, Math.min(16, segCount));

    const chunkSize = Math.floor(totalBytes / segCount);
    const segments: SegmentState[] = [];
    for (let i = 0; i < segCount; i++) {
      const startByte = i * chunkSize;
      const endByte = i === segCount - 1 ? totalBytes - 1 : (i + 1) * chunkSize - 1;
      segments.push({
        index: i,
        startByte,
        endByte,
        downloadedBytes: 0,
        status: 'pending',
        speedBps: 0,
        tempFile: this.fileManager.getSegmentTempPath(item.id, i),
      });
    }
    return segments;
  }

  private updateItemTimestamp(item: DownloadItem): void {
    item.updatedAt = new Date().toISOString();
    this.db.scheduleSave();
  }

  private async runSingleSegment(
    item: DownloadItem,
    segment: SegmentState,
    probe: ProbeResult,
    signal: AbortSignal
  ): Promise<void> {
    const existingBytes = item.supportsRange ? this.fileManager.getVerifiedSegmentBytes(segment) : 0;
    segment.downloadedBytes = existingBytes;

    if (segment.endByte >= 0 && existingBytes >= segment.endByte - segment.startByte + 1) {
      segment.status = 'completed';
      segment.speedBps = 0;
      return;
    }

    const resumeStart = segment.startByte + existingBytes;
    const isAppend = Boolean(item.supportsRange && existingBytes > 0);
    segment.status = 'active';
    const writeStream = fs.createWriteStream(segment.tempFile, { flags: isAppend ? 'a' : 'w' });

    const writeChunk = async (buf: Buffer): Promise<void> => {
      if (signal.aborted) {
        const err = new Error('Transfer aborted');
        err.name = 'AbortError';
        throw err;
      }
      await this.bandwidth.throttle(item.id, buf.length, item.perDownloadSpeedLimitKbps, this.db.getState().settings, signal);
      if (!writeStream.write(buf)) {
        await new Promise<void>((resolve, reject) => {
          const onDrain = () => {
            writeStream.off('error', onError);
            resolve();
          };
          const onError = (err: Error) => {
            writeStream.off('drain', onDrain);
            reject(err);
          };
          writeStream.once('drain', onDrain);
          writeStream.once('error', onError);
        });
      }
      segment.downloadedBytes += buf.length;
      item.downloadedBytes = item.segments.reduce((acc, s) => acc + s.downloadedBytes, 0);
      this.updateItemTimestamp(item);
    };

    try {
      if (probe.isInternalTest && probe.scenarioId) {
        const spec = getTestScenarioSpec(probe.scenarioId);
        if (!spec) throw new Error('Test scenario missing.');
        await streamInternalScenarioSlice({
          spec,
          downloadId: item.id,
          startByte: resumeStart,
          endByte: segment.endByte,
          signal,
          onChunk: writeChunk,
        });
      } else {
        const headers: Record<string, string> = {
          'User-Agent': 'MRZ-Download-Manager/1.0',
        };
        if (probe.supportsRange && segment.endByte >= resumeStart) {
          headers.Range = `bytes=${resumeStart}-${segment.endByte}`;
          if (item.etag) headers['If-Range'] = item.etag;
        }

        const { response } = await this.fetchWithSafeRedirects(probe.finalUrl, { method: 'GET', headers }, signal);
        if (probe.supportsRange && isAppend && response.status === 200) {
          // Server ignored Range and sent full body; stop unsafe append!
          if (response.body) void response.body.cancel();
          throw Object.assign(new Error('Server refused partial Range request (returned HTTP 200). Unsafe resume stopped.'), { code: 'RANGE_IGNORED', retryable: false });
        }
        if (!response.ok && response.status !== 206) {
          throw Object.assign(new Error(`HTTP ${response.status} during segment transfer.`), { code: `HTTP_${response.status}`, retryable: response.status >= 500 });
        }
        if (!response.body) {
          throw new Error('Empty response body from server.');
        }

        // Convert Web ReadableStream to async iterator
        const nodeStream = Readable.fromWeb(response.body as import('node:stream/web').ReadableStream);
        for await (const chunk of nodeStream) {
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          await writeChunk(buf);
        }
      }

      segment.status = 'completed';
      segment.speedBps = 0;
    } finally {
      await new Promise<void>((resolve) => {
        writeStream.end(() => resolve());
      });
    }
  }

  async startDownloadExecution(id: string, isResume: boolean): Promise<void> {
    const state = this.db.getState();
    const item = state.downloads.find((d) => d.id === id);
    if (!item || this.activeHandles.has(id)) return;

    const existingTimer = this.retryTimers.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      this.retryTimers.delete(id);
    }

    const controller = new AbortController();
    const handle: ActiveTaskHandle = {
      controller,
      bytesWindow: 0,
      lastBytesTotal: item.downloadedBytes,
      lastTickMs: Date.now(),
    };
    this.activeHandles.set(id, handle);

    item.status = isResume ? 'Recovering' : 'Connecting';
    item.errorMessage = null;
    item.errorCode = null;
    item.resourceChanged = false;
    item.updatedAt = new Date().toISOString();
    this.db.flushNow();

    try {
      const probe = await this.probeRemote(item.url, item.id, isResume);

      // Detect resource change before unsafe resume
      if (isResume && item.downloadedBytes > 0) {
        if (!probe.supportsRange) {
          item.resumableReason = 'Server does not advertise HTTP Range support; resuming requires restarting from byte 0.';
          item.segments = this.createSegments(item, probe.totalBytes, false);
          item.downloadedBytes = 0;
        } else if (item.etag && probe.etag && item.etag !== probe.etag) {
          item.resourceChanged = true;
          item.status = 'Failed';
          item.errorCode = 'RESOURCE_CHANGED';
          item.errorMessage = `Resource changed on server (ETag drifted from ${item.etag} to ${probe.etag}). Unsafe resume stopped to prevent file corruption.`;
          item.resumableReason = 'ETag mismatch detected. Start fresh to download the updated resource cleanly.';
          item.connectionsActive = 0;
          item.speedBps = 0;
          this.activeHandles.delete(id);
          this.db.flushNow();
          return;
        }
      }

      // Sync probed metadata
      item.sourceDomain = probe.sourceDomain;
      item.mimeType = probe.mimeType;
      item.totalBytes = probe.totalBytes;
      item.supportsRange = probe.supportsRange;
      item.etag = probe.etag;
      item.lastModified = probe.lastModified;
      item.isMedia = isDirectMediaFile(item.filename, item.mimeType);
      item.category = detectCategoryFromFile(item.filename, item.mimeType);
      item.isExecutableWarning = isExecutableFilename(item.filename);
      if (probe.expectedSha256 && !item.expectedSha256) {
        item.expectedSha256 = probe.expectedSha256;
      }

      if (!item.supportsRange) {
        item.resumableReason = 'Server does not support HTTP Range (single-connection fallback active).';
      } else {
        item.resumableReason = null;
      }

      if (!item.segments.length) {
        item.segments = this.createSegments(item, probe.totalBytes, probe.supportsRange);
      }

      // Recalculate verified bytes from disk before starting
      if (item.supportsRange) {
        for (const seg of item.segments) {
          seg.downloadedBytes = this.fileManager.getVerifiedSegmentBytes(seg);
        }
        item.downloadedBytes = item.segments.reduce((acc, s) => acc + s.downloadedBytes, 0);
      }
      handle.lastBytesTotal = item.downloadedBytes;

      item.status = 'Downloading';
      const pendingSegs = item.segments.filter((s) => s.status !== 'completed');
      item.connectionsActive = pendingSegs.length;
      this.db.flushNow();

      const results = await Promise.allSettled(
        pendingSegs.map((seg) => this.runSingleSegment(item, seg, probe, controller.signal))
      );

      if (controller.signal.aborted) {
        return;
      }

      const rejected = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
      if (rejected) {
        throw rejected.reason;
      }

      // Verify all bytes present before finalizing
      item.status = 'Verifying';
      item.connectionsActive = 0;
      item.speedBps = 0;
      item.etaSeconds = 0;
      this.db.flushNow();

      const folder = this.fileManager.getCategoryFolder(
        item.category,
        state.categoryRules,
        state.settings.autoOrganizeByCategory
      );
      const unique = this.fileManager.getUniqueDestinationPath(folder, item.filename);
      await this.fileManager.mergeSegments(item.segments, unique.path);
      item.destinationPath = unique.path;
      item.filename = unique.filename;
      item.downloadedBytes = item.totalBytes ?? item.downloadedBytes;

      // Always verify file size & SHA-256 before reporting completion
      const record = await this.integrity.verifyDownload(item);
      state.verifications.unshift(record);
      if (state.verifications.length > 100) state.verifications.pop();
      item.actualSha256 = record.sha256;

      if (record.status === 'mismatch') {
        item.verificationStatus = 'mismatch';
        item.status = 'Failed';
        item.errorCode = 'INTEGRITY_MISMATCH';
        item.errorMessage = 'File verification failed: checksum or size did not match expected values.';
      } else {
        item.verificationStatus = record.status === 'missing' ? 'unverified' : record.status;
        item.status = 'Completed';
        item.completedAt = new Date().toISOString();
      }

      this.fileManager.cleanupSegments(item.id);
      this.bandwidth.clearDownload(item.id);
      clearDropState(item.id);
      item.updatedAt = new Date().toISOString();
      this.db.flushNow();
    } catch (rawErr: unknown) {
      if (controller.signal.aborted) {
        return;
      }
      const err = rawErr as Error & { code?: string; retryable?: boolean };
      const message = err?.message || 'Unknown download error';
      const code = err?.code || 'NETWORK_ERROR';
      const isResetOrTransient =
        err?.retryable === true ||
        code === 'ECONNRESET' ||
        code === 'ETIMEDOUT' ||
        code === 'HTTP_503' ||
        code === 'HTTP_502' ||
        code === 'HTTP_504' ||
        message.toLowerCase().includes('disconnection') ||
        message.toLowerCase().includes('fetch failed');

      item.connectionsActive = 0;
      item.speedBps = 0;
      item.etaSeconds = null;
      item.errorCode = code;
      item.errorMessage = message;
      for (const seg of item.segments) {
        if (seg.status === 'active') {
          seg.status = 'paused';
          seg.speedBps = 0;
          seg.downloadedBytes = this.fileManager.getVerifiedSegmentBytes(seg);
        }
      }
      item.downloadedBytes = item.segments.reduce((acc, s) => acc + s.downloadedBytes, 0);

      const settings = this.db.getState().settings;
      if (isResetOrTransient && settings.autoRetry && item.retryCount < item.maxRetries && item.supportsRange !== false) {
        item.retryCount += 1;
        item.status = 'Interrupted';
        const delayMs = Math.max(1000, settings.retryIntervalSeconds * 1000 * item.retryCount);
        item.errorMessage = `${message} Retrying automatically (${item.retryCount}/${item.maxRetries}) in ${Math.round(delayMs / 1000)}s…`;
        const timer = setTimeout(() => {
          this.retryTimers.delete(item.id);
          void this.startDownloadExecution(item.id, true);
        }, delayMs);
        this.retryTimers.set(item.id, timer);
      } else {
        item.status = code === 'ECONNRESET' ? 'Interrupted' : 'Failed';
      }

      item.updatedAt = new Date().toISOString();
      this.db.flushNow();
    } finally {
      this.activeHandles.delete(id);
      this.pumpQueues();
    }
  }

  pauseDownload(id: string): DownloadItem | null {
    const item = this.db.getState().downloads.find((d) => d.id === id);
    if (!item) return null;

    const timer = this.retryTimers.get(id);
    if (timer) {
      clearTimeout(timer);
      this.retryTimers.delete(id);
    }

    const handle = this.activeHandles.get(id);
    if (handle) {
      handle.controller.abort();
      this.activeHandles.delete(id);
    }

    for (const seg of item.segments) {
      if (seg.status === 'active') {
        seg.status = 'paused';
        seg.speedBps = 0;
        seg.downloadedBytes = this.fileManager.getVerifiedSegmentBytes(seg);
      }
    }

    if (item.status !== 'Completed' && item.status !== 'Cancelled') {
      item.status = 'Paused';
      item.speedBps = 0;
      item.connectionsActive = 0;
      item.etaSeconds = null;
      item.updatedAt = new Date().toISOString();
      this.db.flushNow();
    }
    this.pumpQueues();
    return item;
  }

  resumeDownload(id: string, restartFresh = false): DownloadItem | null {
    const item = this.db.getState().downloads.find((d) => d.id === id);
    if (!item) return null;
    if (item.status === 'Completed') return item;

    if (restartFresh) {
      this.fileManager.cleanupSegments(item.id);
      clearDropState(item.id);
      item.segments = [];
      item.downloadedBytes = 0;
      item.retryCount = 0;
      item.resourceChanged = false;
      item.errorMessage = null;
      item.errorCode = null;
    }

    void this.startDownloadExecution(item.id, !restartFresh && item.downloadedBytes > 0);
    return item;
  }

  async refreshDownloadUrl(id: string, newUrl: string): Promise<DownloadItem | null> {
    const item = this.db.getState().downloads.find((d) => d.id === id);
    if (!item) return null;
    const check = await validateDownloadUrl(newUrl);
    if (!check.valid) throw new Error(check.reason || 'Invalid refreshed URL.');

    item.url = check.normalizedUrl;
    item.sourceDomain = check.hostname;
    item.errorMessage = null;
    item.errorCode = null;
    item.retryCount = 0;
    item.updatedAt = new Date().toISOString();
    this.db.flushNow();
    void this.startDownloadExecution(item.id, item.downloadedBytes > 0);
    return item;
  }

  cancelDownload(id: string): DownloadItem | null {
    const item = this.db.getState().downloads.find((d) => d.id === id);
    if (!item) return null;

    const timer = this.retryTimers.get(id);
    if (timer) {
      clearTimeout(timer);
      this.retryTimers.delete(id);
    }
    const handle = this.activeHandles.get(id);
    if (handle) {
      handle.controller.abort();
      this.activeHandles.delete(id);
    }

    item.status = 'Cancelled';
    item.speedBps = 0;
    item.connectionsActive = 0;
    item.etaSeconds = null;
    if (this.db.getState().settings.cleanupTempOnCancel) {
      this.fileManager.cleanupSegments(item.id);
    }
    this.bandwidth.clearDownload(item.id);
    item.updatedAt = new Date().toISOString();
    this.db.flushNow();
    this.pumpQueues();
    return item;
  }

  removeDownload(id: string, deleteFile = false): boolean {
    const state = this.db.getState();
    const idx = state.downloads.findIndex((d) => d.id === id);
    if (idx === -1) return false;
    const item = state.downloads[idx];
    this.cancelDownload(id);
    if (deleteFile) {
      this.fileManager.deleteDownloadedFile(item.destinationPath);
    }
    this.fileManager.cleanupSegments(id);
    state.downloads.splice(idx, 1);
    this.db.flushNow();
    return true;
  }

  pauseAll(): void {
    for (const item of this.db.getState().downloads) {
      if (item.status === 'Downloading' || item.status === 'Connecting' || item.status === 'Recovering' || item.status === 'Pending') {
        this.pauseDownload(item.id);
      }
    }
  }

  resumeAll(): void {
    for (const item of this.db.getState().downloads) {
      if (item.status === 'Paused' || item.status === 'Interrupted') {
        this.resumeDownload(item.id);
      }
    }
  }

  async verifyDownloadById(id: string, expectedSha256?: string | null) {
    const state = this.db.getState();
    const item = state.downloads.find((d) => d.id === id);
    if (!item) return null;
    const record = await this.integrity.verifyDownload(item, expectedSha256);
    state.verifications.unshift(record);
    if (state.verifications.length > 100) state.verifications.pop();
    item.actualSha256 = record.sha256 || item.actualSha256;
    if (expectedSha256) {
      item.expectedSha256 = sanitizeExpectedSha256(expectedSha256);
    }
    if (record.status !== 'missing') {
      item.verificationStatus = record.status;
    }
    item.updatedAt = new Date().toISOString();
    this.db.flushNow();
    return record;
  }

  updateSettings(partial: Partial<AppSettings>): AppSettings {
    const state = this.db.getState();
    state.settings = {
      ...state.settings,
      ...partial,
      maxSimultaneousDownloads: Math.max(1, Math.min(10, Number(partial.maxSimultaneousDownloads ?? state.settings.maxSimultaneousDownloads))),
      defaultConnectionsPerDownload: Math.max(1, Math.min(16, Number(partial.defaultConnectionsPerDownload ?? state.settings.defaultConnectionsPerDownload))),
      globalSpeedLimitKbps: Math.max(0, Number(partial.globalSpeedLimitKbps ?? state.settings.globalSpeedLimitKbps)),
      perDownloadSpeedLimitKbps: Math.max(0, Number(partial.perDownloadSpeedLimitKbps ?? state.settings.perDownloadSpeedLimitKbps)),
      maxRetries: Math.max(0, Math.min(10, Number(partial.maxRetries ?? state.settings.maxRetries))),
      retryIntervalSeconds: Math.max(1, Math.min(60, Number(partial.retryIntervalSeconds ?? state.settings.retryIntervalSeconds))),
    };
    this.db.flushNow();
    this.pumpQueues();
    return state.settings;
  }

  updateQueue(id: string, partial: Partial<QueueProfile>): QueueProfile | null {
    const queue = this.db.getState().queues.find((q) => q.id === id);
    if (!queue) return null;
    if (typeof partial.name === 'string' && partial.name.trim()) queue.name = partial.name.trim().slice(0, 60);
    if (typeof partial.paused === 'boolean') queue.paused = partial.paused;
    if (typeof partial.maxConcurrent === 'number') queue.maxConcurrent = Math.max(1, Math.min(10, Math.round(partial.maxConcurrent)));
    if (partial.priorityMode) queue.priorityMode = partial.priorityMode;
    if (typeof partial.scheduleEnabled === 'boolean') queue.scheduleEnabled = partial.scheduleEnabled;
    if (typeof partial.scheduleStart === 'string') queue.scheduleStart = partial.scheduleStart;
    if (typeof partial.scheduleEnd === 'string') queue.scheduleEnd = partial.scheduleEnd;
    if (typeof partial.autoStartNext === 'boolean') queue.autoStartNext = partial.autoStartNext;
    this.db.flushNow();
    this.pumpQueues();
    return queue;
  }

  createQueue(name: string, maxConcurrent = 2, priorityMode: QueueProfile['priorityMode'] = 'fifo'): QueueProfile {
    const cleanName = (name || '').trim().slice(0, 60) || 'Custom Queue';
    const queue: QueueProfile = {
      id: `q-${crypto.randomUUID().slice(0, 8)}`,
      name: cleanName,
      maxConcurrent: Math.max(1, Math.min(10, Math.round(maxConcurrent))),
      paused: false,
      priorityMode,
      scheduleEnabled: false,
      scheduleStart: '02:00',
      scheduleEnd: '06:00',
      autoStartNext: true,
      createdAt: new Date().toISOString(),
    };
    this.db.getState().queues.push(queue);
    this.db.flushNow();
    return queue;
  }

  updateCategoryRule(id: string, partial: Partial<CategoryRule>): CategoryRule | null {
    const rule = this.db.getState().categoryRules.find((r) => r.id === id);
    if (!rule) return null;
    if (typeof partial.folderName === 'string') rule.folderName = sanitizeFilename(partial.folderName, rule.category);
    if (Array.isArray(partial.extensions)) {
      rule.extensions = partial.extensions.map((e) => e.replace(/^\./, '').trim().toLowerCase()).filter(Boolean);
    }
    if (typeof partial.enabled === 'boolean') rule.enabled = partial.enabled;
    this.db.flushNow();
    return rule;
  }

  getSnapshot(): DashboardSnapshot {
    const state = this.db.getState();
    let currentSpeedBps = 0;
    let totalDownloadedBytes = 0;
    let activeDownloads = 0;
    let completedDownloads = 0;
    let pausedDownloads = 0;
    let failedDownloads = 0;
    let queuedDownloads = 0;
    let remainingBytes = 0;

    for (const item of state.downloads) {
      totalDownloadedBytes += item.downloadedBytes;
      if (item.status === 'Downloading' || item.status === 'Connecting' || item.status === 'Recovering' || item.status === 'Verifying') {
        activeDownloads += 1;
        currentSpeedBps += item.speedBps;
        if (item.totalBytes !== null && item.totalBytes > item.downloadedBytes) {
          remainingBytes += item.totalBytes - item.downloadedBytes;
        }
      } else if (item.status === 'Completed') {
        completedDownloads += 1;
      } else if (item.status === 'Paused' || item.status === 'Interrupted') {
        pausedDownloads += 1;
      } else if (item.status === 'Failed') {
        failedDownloads += 1;
      } else if (item.status === 'Pending') {
        queuedDownloads += 1;
      }
    }

    const globalLimitBps = this.bandwidth.getEffectiveGlobalLimitBps(state.settings);
    const networkStatus: DashboardSnapshot['metrics']['networkStatus'] =
      activeDownloads > 0 ? (globalLimitBps > 0 ? 'limited' : 'online') : 'idle';

    return {
      downloads: state.downloads,
      queues: state.queues,
      categoryRules: state.categoryRules,
      verifications: state.verifications,
      settings: state.settings,
      metrics: {
        currentSpeedBps,
        totalDownloadedBytes,
        activeDownloads,
        completedDownloads,
        pausedDownloads,
        failedDownloads,
        queuedDownloads,
        estimatedRemainingSeconds: currentSpeedBps > 0 && remainingBytes > 0 ? Math.ceil(remainingBytes / currentSpeedBps) : null,
        networkStatus,
      },
      speedHistory: this.speedHistory,
      runtimeInfo: {
        version: '0.1.0',
        engine: 'MRZ Native HTTP Range Engine (Preview Runtime)',
        platform: `${process.platform} / Node ${process.version}`,
        storageDir: DATA_ROOT,
      },
    };
  }

  inspectUrlSync(rawUrl: string): { isInternalTest: boolean; scenarioId: string | null } {
    const scenarioId = getInternalTestScenario(rawUrl);
    return { isInternalTest: scenarioId !== null, scenarioId };
  }

  shutdown(): void {
    clearInterval(this.ticker);
    for (const handle of this.activeHandles.values()) {
      handle.controller.abort();
    }
    this.activeHandles.clear();
    for (const timer of this.retryTimers.values()) {
      clearTimeout(timer);
    }
    this.retryTimers.clear();
    this.db.flushNow();
  }
}
