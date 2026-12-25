import crypto from 'node:crypto';
import fs from 'node:fs';
import { Readable } from 'node:stream';
import type {
  AppSettings,
  CategoryRule,
  DashboardSnapshot,
  DownloadItem,
  DownloadProfile,
  DuplicateCheckResult,
  DuplicateGroup,
  LinkAnalysisResult,
  MirrorSource,
  NetworkProfile,
  PluginEntry,
  QueueProfile,
  SegmentState,
  SpeedSample,
  StatisticsSummary,
  TimelineEvent,
} from './types.ts';
import { DATA_ROOT, DatabaseManager, isPortableMarkerPresent } from './database_manager.ts';
import { canFitDownload, getDiskSpaceInfo } from './disk_monitor.ts';
import { FileManager } from './file_manager.ts';
import { IntegrityChecker } from './integrity_checker.ts';
import { LocalControlApiManager } from './local_api.ts';
import { applyNamingTemplate, evaluateDownloadStrategy } from './smart_engine.ts';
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
  serverHeader: string | null;
  etag: string | null;
  lastModified: string | null;
  statusCode: number;
  isInternalTest: boolean;
  scenarioId: string | null;
  expectedSha256: string | null;
  responseHeaders: Record<string, string>;
}

interface ActiveTaskHandle {
  controller: AbortController;
  bytesWindow: number;
  lastBytesTotal: number;
  lastTickMs: number;
  peakSpeedBps: number;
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
  readonly localApi: LocalControlApiManager;

  private activeHandles = new Map<string, ActiveTaskHandle>();
  private retryTimers = new Map<string, NodeJS.Timeout>();
  private speedHistory: SpeedSample[] = [];
  private ticker: NodeJS.Timeout;

  constructor() {
    this.db = new DatabaseManager();
    this.fileManager = new FileManager();
    this.integrity = new IntegrityChecker();
    this.bandwidth = new BandwidthController();
    this.localApi = new LocalControlApiManager();

    this.ticker = setInterval(() => this.onMetricsTick(), 1000);
    if (this.db.getState().settings.autoResumeOnStartup) {
      setTimeout(() => this.resumeInterruptedOnStartup(), 500);
    }
  }

  private addTimelineEvent(item: DownloadItem, type: TimelineEvent['type'], message: string): void {
    if (!Array.isArray(item.timeline)) item.timeline = [];
    item.timeline.unshift({
      id: crypto.randomUUID().slice(0, 8),
      timestamp: new Date().toISOString(),
      type,
      message,
    });
    if (item.timeline.length > 80) {
      item.timeline.pop();
    }
  }

  private getRecentFailureCount(domain: string): number {
    const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
    return this.db.getState().downloads.filter(
      (d) =>
        d.sourceDomain === domain &&
        (d.status === 'Failed' || d.retryCount > 0) &&
        new Date(d.updatedAt).getTime() >= dayAgo
    ).length;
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
        item.speedBps = item.speedBps === 0 ? instSpeed : Math.round(item.speedBps * 0.4 + instSpeed * 0.6);
        if (item.speedBps > handle.peakSpeedBps) {
          handle.peakSpeedBps = item.speedBps;
        }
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

    if (totalSpeed > state.peakSpeedBps) {
      state.peakSpeedBps = totalSpeed;
      this.db.scheduleSave();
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
        serverHeader: 'MRZ-Local-Test-Server/3.0',
        etag: getTestScenarioEtag(spec, downloadId, isResume),
        lastModified: getTestScenarioLastModified(spec),
        statusCode: spec.supportsRange ? 206 : 200,
        isInternalTest: true,
        scenarioId: spec.id,
        expectedSha256: getExpectedSha256ForScenario(spec.id),
        responseHeaders: {
          server: 'MRZ-Local-Test-Server/3.0',
          'content-type': spec.mimeType,
          'content-length': String(spec.sizeBytes),
          'accept-ranges': spec.supportsRange ? 'bytes' : 'none',
          etag: getTestScenarioEtag(spec, downloadId, isResume),
          'last-modified': getTestScenarioLastModified(spec),
        },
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
          { method: 'HEAD', headers: { 'User-Agent': 'MRZ-Download-Manager/2.0' } },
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
              'User-Agent': 'MRZ-Download-Manager/2.0',
              Range: 'bytes=0-0',
            },
          },
          controller.signal
        );
        res = getProbe.response;
        finalUrl = getProbe.finalUrl;
        hostname = getProbe.hostname;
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

      const safeHeaders: Record<string, string> = {};
      res.headers.forEach((val, key) => {
        const lk = key.toLowerCase();
        if (lk !== 'set-cookie' && lk !== 'authorization' && lk !== 'proxy-authorization') {
          safeHeaders[lk] = val.slice(0, 240);
        }
      });

      return {
        finalUrl,
        sourceDomain: hostname,
        filename: sanitizeFilename(filename),
        mimeType,
        totalBytes: totalBytes && totalBytes > 0 ? totalBytes : null,
        supportsRange,
        serverHeader: res.headers.get('server'),
        etag: res.headers.get('etag'),
        lastModified: res.headers.get('last-modified'),
        statusCode: res.status,
        isInternalTest: false,
        scenarioId: null,
        expectedSha256: null,
        responseHeaders: safeHeaders,
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  async analyzeLink(rawUrl: string): Promise<LinkAnalysisResult> {
    const validated = await validateDownloadUrl(rawUrl);
    if (!validated.valid) {
      return {
        valid: false,
        reachable: false,
        isInternalTest: false,
        normalizedUrl: '',
        hostname: validated.hostname,
        statusCode: null,
        filename: '',
        totalBytes: null,
        mimeType: '',
        supportsRange: false,
        serverHeader: null,
        etag: null,
        lastModified: null,
        recommendedConnections: 1,
        isExecutableWarning: false,
        warning: null,
        error: validated.reason || 'Invalid URL.',
      };
    }

    try {
      const probeStart = Date.now();
      const probe = await this.probeRemote(validated.normalizedUrl, 'probe-only', false);
      const latencyMs = Date.now() - probeStart;
      const state = this.db.getState();
      const smartDecision = evaluateDownloadStrategy({
        fileSizeBytes: probe.totalBytes,
        supportsRange: probe.supportsRange,
        recentFailures: this.getRecentFailureCount(probe.sourceDomain),
        activeDownloads: this.activeHandles.size,
        maxConfiguredConnections: state.settings.defaultConnectionsPerDownload,
        disk: getDiskSpaceInfo(),
        bandwidthLimitBps: this.bandwidth.getEffectiveGlobalLimitBps(state.settings),
        latencyMs,
      });
      const recommended = smartDecision.recommendedConnections;
      const execWarn = isExecutableFilename(probe.filename);
      const diskCheck = canFitDownload(probe.totalBytes);
      return {
        valid: true,
        reachable: true,
        isInternalTest: probe.isInternalTest,
        normalizedUrl: probe.finalUrl,
        hostname: probe.sourceDomain,
        statusCode: probe.statusCode,
        filename: probe.filename,
        totalBytes: probe.totalBytes,
        mimeType: probe.mimeType,
        supportsRange: probe.supportsRange,
        serverHeader: probe.serverHeader,
        etag: probe.etag,
        lastModified: probe.lastModified,
        recommendedConnections: recommended,
        isExecutableWarning: execWarn,
        warning: !diskCheck.fits
          ? diskCheck.message
          : !probe.supportsRange
            ? 'Server does not support HTTP Range; single-connection mode recommended.'
            : execWarn
              ? 'Executable file extension detected. Verify publisher and checksum before running.'
              : null,
        error: null,
        smartDecision,
      };
    } catch (err) {
      const e = err as Error & { code?: string };
      const statusMatch = /^HTTP_(\d{3})$/.exec(e.code || '');
      return {
        valid: true,
        reachable: false,
        isInternalTest: validated.isInternalTest,
        normalizedUrl: validated.normalizedUrl,
        hostname: validated.hostname,
        statusCode: statusMatch ? parseInt(statusMatch[1], 10) : null,
        filename: extractFilenameFromUrl(validated.normalizedUrl),
        totalBytes: null,
        mimeType: 'application/octet-stream',
        supportsRange: false,
        serverHeader: null,
        etag: null,
        lastModified: null,
        recommendedConnections: 1,
        isExecutableWarning: false,
        warning: null,
        error: e.message,
      };
    }
  }

  checkDuplicate(filename: string, totalBytes?: number | null, expectedSha256?: string | null): DuplicateCheckResult {
    const safeName = sanitizeFilename(filename);
    const downloads = this.db.getState().downloads;
    const match = downloads.find((d) => d.filename.toLowerCase() === safeName.toLowerCase() && d.status !== 'Cancelled');
    if (!match) {
      return { hasDuplicate: false, matchType: 'none', existing: null, suggestedFilename: safeName };
    }

    const normHash = sanitizeExpectedSha256(expectedSha256);
    let matchType: DuplicateCheckResult['matchType'] = 'filename_only';
    if (normHash && match.actualSha256 && normHash === match.actualSha256.toLowerCase()) {
      matchType = 'filename_and_hash';
    } else if (totalBytes && match.totalBytes && totalBytes === match.totalBytes) {
      matchType = 'filename_and_size';
    }

    const dotIdx = safeName.lastIndexOf('.');
    const stem = dotIdx > 0 ? safeName.slice(0, dotIdx) : safeName;
    const ext = dotIdx > 0 ? safeName.slice(dotIdx) : '';
    let counter = 1;
    let suggested = `${stem} (${counter})${ext}`;
    while (downloads.some((d) => d.filename.toLowerCase() === suggested.toLowerCase()) && counter < 200) {
      counter += 1;
      suggested = `${stem} (${counter})${ext}`;
    }

    return {
      hasDuplicate: true,
      matchType,
      existing: {
        id: match.id,
        filename: match.filename,
        status: match.status,
        totalBytes: match.totalBytes,
        actualSha256: match.actualSha256,
        destinationPath: match.destinationPath,
      },
      suggestedFilename: suggested,
    };
  }

  async addDownload(input: {
    url: string;
    filename?: string;
    connections?: number;
    queueId?: string;
    profileId?: string;
    priority?: 'high' | 'normal' | 'low';
    expectedSha256?: string | null;
    startImmediately?: boolean;
    perDownloadSpeedLimitKbps?: number;
    duplicateAction?: 'rename' | 'overwrite' | 'cancel';
  }): Promise<DownloadItem> {
    const validated = await validateDownloadUrl(input.url);
    if (!validated.valid) {
      throw new Error(validated.reason || 'Invalid URL');
    }

    const state = this.db.getState();
    const scenario = validated.isInternalTest && validated.scenario ? getTestScenarioSpec(validated.scenario) : null;
    const profile = state.profiles.find((p) => p.id === (input.profileId || state.settings.defaultDownloadProfileId)) || state.profiles[0];

    const rawBaseName = sanitizeFilename(
      input.filename || scenario?.filename || extractFilenameFromUrl(validated.normalizedUrl)
    );
    const initialMime = scenario?.mimeType || 'application/octet-stream';
    const initialCategory = detectCategoryFromFile(rawBaseName, initialMime, state.categoryRules);

    let initialFilename = input.filename
      ? rawBaseName
      : sanitizeFilename(
          applyNamingTemplate(state.settings.namingTemplate, {
            originalFilename: rawBaseName,
            category: initialCategory,
            prefix: state.settings.namingPrefix,
            suffix: state.settings.namingSuffix,
          })
        );

    const dup = this.checkDuplicate(initialFilename, scenario?.sizeBytes ?? null, input.expectedSha256);
    if (dup.hasDuplicate && dup.existing) {
      if (input.duplicateAction === 'cancel') {
        throw new Error('Download cancelled by duplicate detection rule.');
      }
      if (input.duplicateAction === 'overwrite') {
        this.removeDownload(dup.existing.id, true);
      } else if (input.duplicateAction === 'rename') {
        initialFilename = dup.suggestedFilename;
      }
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const mimeType = initialMime;
    const category = detectCategoryFromFile(initialFilename, mimeType, state.categoryRules);
    const expectedSha = sanitizeExpectedSha256(input.expectedSha256) || (scenario ? getExpectedSha256ForScenario(scenario.id) : null);

    const disk = getDiskSpaceInfo();
    const smartDecision = state.settings.smartEngineEnabled
      ? evaluateDownloadStrategy({
          fileSizeBytes: scenario ? scenario.sizeBytes : null,
          supportsRange: scenario ? scenario.supportsRange : null,
          recentFailures: this.getRecentFailureCount(validated.hostname),
          activeDownloads: this.activeHandles.size,
          maxConfiguredConnections: input.connections ?? profile?.connections ?? state.settings.defaultConnectionsPerDownload,
          disk,
          bandwidthLimitBps: this.bandwidth.getEffectiveGlobalLimitBps(state.settings),
        })
      : null;

    const connectionsConfigured = Math.max(
      1,
      Math.min(
        16,
        Math.round(
          input.connections ??
            (smartDecision ? smartDecision.recommendedConnections : undefined) ??
            profile?.connections ??
            state.settings.defaultConnectionsPerDownload
        )
      )
    );
    const queueId =
      profile?.scheduleOnly && state.queues.some((q) => q.id === 'scheduled')
        ? 'scheduled'
        : state.queues.some((q) => q.id === input.queueId)
          ? input.queueId!
          : 'default';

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
      actualSha512: null,
      verificationStatus: 'unverified',
      mimeMismatchWarning: false,
      isExecutableWarning: isExecutableFilename(initialFilename),
      isMedia: isDirectMediaFile(initialFilename, mimeType),
      queueId,
      profileId: profile?.id || 'normal',
      priority: input.priority || smartDecision?.queuePriority || 'normal',
      retryCount: 0,
      maxRetries: smartDecision?.retryMaxAttempts ?? profile?.maxRetries ?? state.settings.maxRetries,
      perDownloadSpeedLimitKbps: Math.max(0, Number(input.perDownloadSpeedLimitKbps ?? profile?.speedLimitKbps ?? 0)),
      segments: [],
      createdAt: now,
      updatedAt: now,
      completedAt: null,
      resumableReason: null,
      resourceChanged: false,
      timeline: [],
      mirrors: [],
      smartDecision,
      responseHeaders: null,
    };

    this.addTimelineEvent(
      item,
      'created',
      smartDecision
        ? `Added to queue (${smartDecision.strategy}, ${connectionsConfigured} conn${connectionsConfigured === 1 ? '' : 's'}).`
        : `Added to queue (${connectionsConfigured} conn${connectionsConfigured === 1 ? '' : 's'}).`
    );

    state.downloads.unshift(item);
    this.db.flushNow();

    const shouldStartNow = input.startImmediately !== false && !profile?.scheduleOnly && (smartDecision ? smartDecision.diskSafe : true);
    if (shouldStartNow && this.activeHandles.size < Math.max(1, state.settings.maxSimultaneousDownloads)) {
      void this.startDownloadExecution(item.id, false);
    } else if (smartDecision && !smartDecision.diskSafe) {
      item.status = 'Paused';
      item.errorMessage = 'Deferred by Smart Engine: insufficient free disk space.';
      this.addTimelineEvent(item, 'paused', 'Deferred due to low available disk space.');
      this.db.flushNow();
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
          'User-Agent': 'MRZ-Download-Manager/2.0',
        };
        if (probe.supportsRange && segment.endByte >= resumeStart) {
          headers.Range = `bytes=${resumeStart}-${segment.endByte}`;
          if (item.etag) headers['If-Range'] = item.etag;
        }

        const { response } = await this.fetchWithSafeRedirects(probe.finalUrl, { method: 'GET', headers }, signal);
        if (probe.supportsRange && isAppend && response.status === 200) {
          if (response.body) void response.body.cancel();
          throw Object.assign(new Error('Server refused partial Range request (returned HTTP 200). Unsafe resume stopped.'), { code: 'RANGE_IGNORED', retryable: false });
        }
        if (!response.ok && response.status !== 206) {
          throw Object.assign(new Error(`HTTP ${response.status} during segment transfer.`), { code: `HTTP_${response.status}`, retryable: response.status >= 500 });
        }
        if (!response.body) {
          throw new Error('Empty response body from server.');
        }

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

    const startTimeMs = Date.now();
    const controller = new AbortController();
    const handle: ActiveTaskHandle = {
      controller,
      bytesWindow: 0,
      lastBytesTotal: item.downloadedBytes,
      lastTickMs: startTimeMs,
      peakSpeedBps: 0,
    };
    this.activeHandles.set(id, handle);

    item.status = isResume ? 'Recovering' : 'Connecting';
    item.errorMessage = null;
    item.errorCode = null;
    item.resourceChanged = false;
    item.updatedAt = new Date().toISOString();
    this.addTimelineEvent(item, isResume ? 'resumed' : 'started', isResume ? 'Resuming transfer from saved progress.' : 'Connecting to remote server.');
    this.db.flushNow();

    try {
      const probe = await this.probeRemote(item.url, item.id, isResume);

      if (isResume && item.downloadedBytes > 0) {
        if (!probe.supportsRange) {
          item.resumableReason = 'Server does not advertise HTTP Range support; resuming requires restarting from byte 0.';
          item.segments = this.createSegments(item, probe.totalBytes, false);
          item.downloadedBytes = 0;
        } else if (
          (item.etag && probe.etag && item.etag !== probe.etag) ||
          (!item.etag && item.lastModified && probe.lastModified && item.lastModified !== probe.lastModified)
        ) {
          item.resourceChanged = true;
          item.status = 'Failed';
          item.errorCode = 'RESOURCE_CHANGED';
          item.errorMessage = `Resource changed on server (ETag/Last-Modified mismatch). Unsafe resume stopped to prevent file corruption.`;
          item.resumableReason = 'Start fresh to download the updated resource cleanly.';
          item.connectionsActive = 0;
          item.speedBps = 0;
          state.statsEvents.push({
            id: crypto.randomUUID(),
            timestamp: new Date().toISOString(),
            type: 'failed',
            category: item.category,
            bytes: 0,
            avgSpeedBps: 0,
            peakSpeedBps: 0,
          });
          this.activeHandles.delete(id);
          this.db.flushNow();
          return;
        }
      }

      item.sourceDomain = probe.sourceDomain;
      item.mimeType = probe.mimeType;
      item.totalBytes = probe.totalBytes;
      item.supportsRange = probe.supportsRange;
      item.etag = probe.etag;
      item.lastModified = probe.lastModified;
      item.responseHeaders = probe.responseHeaders;
      item.isMedia = isDirectMediaFile(item.filename, item.mimeType);
      item.category = detectCategoryFromFile(item.filename, item.mimeType, state.categoryRules);
      item.isExecutableWarning = isExecutableFilename(item.filename);
      if (probe.expectedSha256 && !item.expectedSha256) {
        item.expectedSha256 = probe.expectedSha256;
      }

      if (state.settings.smartEngineEnabled) {
        item.smartDecision = evaluateDownloadStrategy({
          fileSizeBytes: probe.totalBytes,
          supportsRange: probe.supportsRange,
          recentFailures: this.getRecentFailureCount(probe.sourceDomain),
          activeDownloads: this.activeHandles.size,
          maxConfiguredConnections: item.connectionsConfigured,
          disk: getDiskSpaceInfo(),
          bandwidthLimitBps: this.bandwidth.getEffectiveGlobalLimitBps(state.settings),
        });
      }

      item.resumableReason = !item.supportsRange
        ? 'Server does not support HTTP Range (single-connection fallback active).'
        : null;

      if (!item.segments.length) {
        item.segments = this.createSegments(item, probe.totalBytes, probe.supportsRange);
      }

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

      const record = await this.integrity.verifyDownload(item);
      state.verifications.unshift(record);
      if (state.verifications.length > 120) state.verifications.pop();
      item.actualSha256 = record.sha256;
      item.actualSha512 = record.sha512;
      item.mimeMismatchWarning = record.mimeMismatchWarning;

      const elapsedSec = Math.max(0.25, (Date.now() - startTimeMs) / 1000);
      const avgSpeed = Math.round(item.downloadedBytes / elapsedSec);
      const peakSpeed = Math.max(avgSpeed, handle.peakSpeedBps);
      if (peakSpeed > state.peakSpeedBps) state.peakSpeedBps = peakSpeed;

      if (record.status === 'mismatch') {
        item.verificationStatus = 'mismatch';
        item.status = 'Failed';
        item.errorCode = 'INTEGRITY_MISMATCH';
        item.errorMessage = 'File verification failed: checksum or size did not match expected values.';
        this.addTimelineEvent(item, 'failed', 'Integrity verification failed (checksum or size mismatch).');
        state.statsEvents.push({
          id: crypto.randomUUID(),
          timestamp: new Date().toISOString(),
          type: 'failed',
          category: item.category,
          bytes: 0,
          avgSpeedBps: avgSpeed,
          peakSpeedBps: peakSpeed,
        });
      } else {
        item.verificationStatus = record.status === 'missing' ? 'unverified' : record.status;
        item.status = 'Completed';
        item.completedAt = new Date().toISOString();
        this.addTimelineEvent(
          item,
          'completed',
          `Completed (${Math.round(item.downloadedBytes / 1024)} KB) — status: ${item.verificationStatus}.`
        );
        state.statsEvents.push({
          id: crypto.randomUUID(),
          timestamp: item.completedAt,
          type: 'completed',
          category: item.category,
          bytes: item.downloadedBytes,
          avgSpeedBps: avgSpeed,
          peakSpeedBps: peakSpeed,
        });
      }

      if (state.statsEvents.length > 500) {
        state.statsEvents.splice(0, state.statsEvents.length - 500);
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
        this.addTimelineEvent(item, 'retried', `${code}: scheduling automatic retry (${item.retryCount}/${item.maxRetries}).`);
        state.statsEvents.push({
          id: crypto.randomUUID(),
          timestamp: new Date().toISOString(),
          type: 'retry',
          category: item.category,
          bytes: 0,
          avgSpeedBps: 0,
          peakSpeedBps: 0,
        });
        const delayMs = Math.max(1000, settings.retryIntervalSeconds * 1000 * item.retryCount);
        item.errorMessage = `${message} Retrying automatically (${item.retryCount}/${item.maxRetries}) in ${Math.round(delayMs / 1000)}s…`;
        const timer = setTimeout(() => {
          this.retryTimers.delete(item.id);
          void this.startDownloadExecution(item.id, true);
        }, delayMs);
        this.retryTimers.set(item.id, timer);
      } else {
        item.status = code === 'ECONNRESET' ? 'Interrupted' : 'Failed';
        if (item.status === 'Failed') {
          this.addTimelineEvent(item, 'failed', `Failed (${code}): ${message}`);
          state.statsEvents.push({
            id: crypto.randomUUID(),
            timestamp: new Date().toISOString(),
            type: 'failed',
            category: item.category,
            bytes: 0,
            avgSpeedBps: 0,
            peakSpeedBps: 0,
          });
        }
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
      this.addTimelineEvent(item, 'paused', 'Download paused by user.');
      this.db.flushNow();
    }
    this.pumpQueues();
    return item;
  }

  resumeDownload(id: string, restartFresh = false): DownloadItem | null {
    const item = this.db.getState().downloads.find((d) => d.id === id);
    if (!item || item.status === 'Completed') return item || null;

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

  async refreshDownloadUrl(id: string, newUrl: string, forceRestart = false): Promise<DownloadItem | null> {
    const item = this.db.getState().downloads.find((d) => d.id === id);
    if (!item) return null;
    const check = await validateDownloadUrl(newUrl);
    if (!check.valid) throw new Error(check.reason || 'Invalid refreshed URL.');

    // Validate new resource metadata before merging partial segments
    if (!forceRestart && item.downloadedBytes > 0) {
      const newProbe = await this.probeRemote(check.normalizedUrl, item.id, true);
      const sizeMismatch = item.totalBytes !== null && newProbe.totalBytes !== null && item.totalBytes !== newProbe.totalBytes;
      const etagMismatch = item.etag && newProbe.etag && item.etag !== newProbe.etag;
      if (sizeMismatch || etagMismatch) {
        throw new Error('New link points to a different file (size or ETag mismatch). Restart fresh to avoid corrupting the file.');
      }
    }

    if (forceRestart) {
      this.fileManager.cleanupSegments(item.id);
      item.segments = [];
      item.downloadedBytes = 0;
      item.resourceChanged = false;
    }

    item.url = check.normalizedUrl;
    item.sourceDomain = check.hostname;
    item.errorMessage = null;
    item.errorCode = null;
    item.retryCount = 0;
    item.updatedAt = new Date().toISOString();
    this.db.flushNow();
    void this.startDownloadExecution(item.id, !forceRestart && item.downloadedBytes > 0);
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
    this.addTimelineEvent(item, 'cancelled', 'Download cancelled.');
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

  async verifyDownloadById(id: string, expectedChecksum?: string | null) {
    const state = this.db.getState();
    const item = state.downloads.find((d) => d.id === id);
    if (!item) return null;
    const record = await this.integrity.verifyDownload(item, expectedChecksum);
    state.verifications.unshift(record);
    if (state.verifications.length > 120) state.verifications.pop();
    item.actualSha256 = record.sha256 || item.actualSha256;
    item.actualSha512 = record.sha512 || item.actualSha512;
    item.mimeMismatchWarning = record.mimeMismatchWarning;
    if (expectedChecksum && expectedChecksum.trim().length === 64) {
      item.expectedSha256 = sanitizeExpectedSha256(expectedChecksum);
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
      browserCapturedExtensions: Array.isArray(partial.browserCapturedExtensions)
        ? partial.browserCapturedExtensions.map((e) => String(e).replace(/^\./, '').trim().toLowerCase()).filter(Boolean)
        : state.settings.browserCapturedExtensions,
      excludedDomains: Array.isArray(partial.excludedDomains)
        ? partial.excludedDomains.map((d) => String(d).trim().toLowerCase()).filter(Boolean)
        : state.settings.excludedDomains,
      appMode: partial.appMode === 'basic' || partial.appMode === 'advanced' || partial.appMode === 'expert' ? partial.appMode : state.settings.appMode,
      namingTemplate: typeof partial.namingTemplate === 'string' && partial.namingTemplate.trim() ? partial.namingTemplate.trim().slice(0, 120) : state.settings.namingTemplate,
      namingPrefix: typeof partial.namingPrefix === 'string' ? partial.namingPrefix.trim().slice(0, 40) : state.settings.namingPrefix,
      namingSuffix: typeof partial.namingSuffix === 'string' ? partial.namingSuffix.trim().slice(0, 40) : state.settings.namingSuffix,
      postDownloadAction:
        partial.postDownloadAction === 'none' ||
        partial.postDownloadAction === 'notify' ||
        partial.postDownloadAction === 'verify_and_notify' ||
        partial.postDownloadAction === 'move_category'
          ? partial.postDownloadAction
          : state.settings.postDownloadAction,
      smartEngineEnabled: typeof partial.smartEngineEnabled === 'boolean' ? partial.smartEngineEnabled : state.settings.smartEngineEnabled,
      activeNetworkProfileId: typeof partial.activeNetworkProfileId === 'string' ? partial.activeNetworkProfileId : state.settings.activeNetworkProfileId,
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
    if (typeof partial.shutdownAfterComplete === 'boolean') queue.shutdownAfterComplete = partial.shutdownAfterComplete;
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
      shutdownAfterComplete: false,
      createdAt: new Date().toISOString(),
    };
    this.db.getState().queues.push(queue);
    this.db.flushNow();
    return queue;
  }

  createProfile(input: Partial<DownloadProfile>): DownloadProfile {
    const profile: DownloadProfile = {
      id: `prof-${crypto.randomUUID().slice(0, 8)}`,
      name: String(input.name || 'Custom Profile').trim().slice(0, 48),
      description: String(input.description || '').trim().slice(0, 180),
      connections: Math.max(1, Math.min(16, Math.round(Number(input.connections) || 8))),
      speedLimitKbps: Math.max(0, Math.round(Number(input.speedLimitKbps) || 0)),
      maxRetries: Math.max(0, Math.min(10, Math.round(Number(input.maxRetries) || 3))),
      autoResume: input.autoResume !== false,
      scheduleOnly: Boolean(input.scheduleOnly),
      builtIn: false,
    };
    this.db.getState().profiles.push(profile);
    this.db.flushNow();
    return profile;
  }

  updateProfile(id: string, partial: Partial<DownloadProfile>): DownloadProfile | null {
    const profile = this.db.getState().profiles.find((p) => p.id === id);
    if (!profile) return null;
    if (typeof partial.name === 'string' && partial.name.trim()) profile.name = partial.name.trim().slice(0, 48);
    if (typeof partial.description === 'string') profile.description = partial.description.trim().slice(0, 180);
    if (typeof partial.connections === 'number') profile.connections = Math.max(1, Math.min(16, Math.round(partial.connections)));
    if (typeof partial.speedLimitKbps === 'number') profile.speedLimitKbps = Math.max(0, Math.round(partial.speedLimitKbps));
    if (typeof partial.maxRetries === 'number') profile.maxRetries = Math.max(0, Math.min(10, Math.round(partial.maxRetries)));
    if (typeof partial.autoResume === 'boolean') profile.autoResume = partial.autoResume;
    if (typeof partial.scheduleOnly === 'boolean') profile.scheduleOnly = partial.scheduleOnly;
    this.db.flushNow();
    return profile;
  }

  deleteProfile(id: string): boolean {
    const profiles = this.db.getState().profiles;
    const idx = profiles.findIndex((p) => p.id === id && !p.builtIn);
    if (idx === -1) return false;
    profiles.splice(idx, 1);
    this.db.flushNow();
    return true;
  }

  createCategoryRule(input: { category: string; folderName?: string; extensions?: string[]; mimePrefixes?: string[] }): CategoryRule {
    const safeName = sanitizeFilename(input.category, 'Custom').slice(0, 40);
    const rule: CategoryRule = {
      id: `cat-${crypto.randomUUID().slice(0, 8)}`,
      category: safeName,
      folderName: sanitizeFilename(input.folderName || safeName, safeName),
      extensions: Array.isArray(input.extensions)
        ? input.extensions.map((e) => String(e).replace(/^\./, '').trim().toLowerCase()).filter(Boolean)
        : [],
      mimePrefixes: Array.isArray(input.mimePrefixes)
        ? input.mimePrefixes.map((m) => String(m).trim().toLowerCase()).filter(Boolean)
        : [],
      enabled: true,
      custom: true,
    };
    this.db.getState().categoryRules.push(rule);
    this.db.flushNow();
    return rule;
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

  deleteCategoryRule(id: string): boolean {
    const rules = this.db.getState().categoryRules;
    const idx = rules.findIndex((r) => r.id === id && r.custom);
    if (idx === -1) return false;
    rules.splice(idx, 1);
    this.db.flushNow();
    return true;
  }

  togglePlugin(id: string, enabled: boolean): PluginEntry | null {
    const plugin = this.db.getState().plugins.find((p) => p.id === id);
    if (!plugin) return null;
    plugin.enabled = enabled;
    this.db.flushNow();
    return plugin;
  }

  computeStatistics(): StatisticsSummary {
    const state = this.db.getState();
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    let totalCompletedFiles = 0;
    let totalDownloadedBytes = 0;
    let dailyBytes = 0;
    let weeklyBytes = 0;
    let monthlyBytes = 0;
    let speedSum = 0;
    let speedCount = 0;
    let failedCount = 0;
    let retryCount = 0;
    const catMap = new Map<string, { count: number; bytes: number }>();

    for (const ev of state.statsEvents) {
      const age = now - new Date(ev.timestamp).getTime();
      if (ev.type === 'completed') {
        totalCompletedFiles += 1;
        totalDownloadedBytes += ev.bytes;
        if (age <= dayMs) dailyBytes += ev.bytes;
        if (age <= 7 * dayMs) weeklyBytes += ev.bytes;
        if (age <= 30 * dayMs) monthlyBytes += ev.bytes;
        if (ev.avgSpeedBps > 0) {
          speedSum += ev.avgSpeedBps;
          speedCount += 1;
        }
        const entry = catMap.get(ev.category) || { count: 0, bytes: 0 };
        entry.count += 1;
        entry.bytes += ev.bytes;
        catMap.set(ev.category, entry);
      } else if (ev.type === 'failed') {
        failedCount += 1;
      } else if (ev.type === 'retry') {
        retryCount += 1;
      }
    }

    return {
      totalCompletedFiles,
      totalDownloadedBytes,
      dailyBytes,
      weeklyBytes,
      monthlyBytes,
      averageSpeedBps: speedCount > 0 ? Math.round(speedSum / speedCount) : 0,
      peakSpeedBps: state.peakSpeedBps,
      failedCount,
      retryCount,
      byCategory: Array.from(catMap.entries()).map(([category, val]) => ({
        category,
        count: val.count,
        bytes: val.bytes,
      })),
    };
  }

  resetStatistics(): void {
    const state = this.db.getState();
    state.statsEvents = [];
    state.peakSpeedBps = 0;
    this.db.flushNow();
  }

  // --- V3 Bulk URL Import ---
  async bulkAddDownloads(entries: {
    url: string;
    filename?: string;
    queueId?: string;
    priority?: 'high' | 'normal' | 'low';
    startImmediately?: boolean;
  }[]): Promise<{
    added: DownloadItem[];
    skippedDuplicates: string[];
    invalid: { url: string; reason: string }[];
  }> {
    const added: DownloadItem[] = [];
    const skippedDuplicates: string[] = [];
    const invalid: { url: string; reason: string }[] = [];
    const seenInBatch = new Set<string>();

    const capped = entries.slice(0, 500);
    for (const entry of capped) {
      const rawUrl = String(entry?.url || '').trim();
      if (!rawUrl) continue;
      if (seenInBatch.has(rawUrl)) {
        skippedDuplicates.push(rawUrl);
        continue;
      }
      seenInBatch.add(rawUrl);

      const check = await validateDownloadUrl(rawUrl);
      if (!check.valid) {
        invalid.push({ url: rawUrl, reason: check.reason || 'Invalid or blocked URL.' });
        continue;
      }

      const candidateName = sanitizeFilename(entry.filename || extractFilenameFromUrl(check.normalizedUrl));
      const existingByUrl = this.db.getState().downloads.find(
        (d) => d.url === check.normalizedUrl && d.status !== 'Cancelled'
      );
      if (existingByUrl) {
        skippedDuplicates.push(rawUrl);
        continue;
      }

      try {
        const item = await this.addDownload({
          url: check.normalizedUrl,
          filename: entry.filename ? candidateName : undefined,
          queueId: entry.queueId,
          priority: entry.priority || 'normal',
          startImmediately: entry.startImmediately === true,
          duplicateAction: 'rename',
        });
        added.push(item);
      } catch (err) {
        invalid.push({ url: rawUrl, reason: (err as Error).message });
      }
    }

    return { added, skippedDuplicates, invalid };
  }

  // --- V3 Mirrors & Smart Server Selection ---
  async addMirror(downloadId: string, rawUrl: string): Promise<MirrorSource | null> {
    const item = this.db.getState().downloads.find((d) => d.id === downloadId);
    if (!item) return null;
    const check = await validateDownloadUrl(rawUrl);
    if (!check.valid) throw new Error(check.reason || 'Invalid mirror URL.');
    if (!Array.isArray(item.mirrors)) item.mirrors = [];
    if (item.mirrors.some((m) => m.url === check.normalizedUrl)) {
      throw new Error('Mirror URL already exists for this download.');
    }
    const mirror: MirrorSource = {
      id: `mir-${crypto.randomUUID().slice(0, 8)}`,
      url: check.normalizedUrl,
      hostname: check.hostname,
      statusCode: null,
      latencyMs: null,
      supportsRange: null,
      totalBytes: null,
      reachable: null,
      lastCheckedAt: null,
      error: null,
    };
    item.mirrors.push(mirror);
    this.db.flushNow();
    return mirror;
  }

  async evaluateMirrors(downloadId: string): Promise<MirrorSource[] | null> {
    const item = this.db.getState().downloads.find((d) => d.id === downloadId);
    if (!item) return null;
    if (!Array.isArray(item.mirrors)) item.mirrors = [];

    for (const mirror of item.mirrors) {
      const start = Date.now();
      try {
        const probe = await this.probeRemote(mirror.url, item.id, false);
        mirror.latencyMs = Date.now() - start;
        mirror.statusCode = probe.statusCode;
        mirror.supportsRange = probe.supportsRange;
        mirror.totalBytes = probe.totalBytes;
        mirror.reachable = true;
        mirror.error = null;
      } catch (err) {
        mirror.latencyMs = null;
        mirror.reachable = false;
        mirror.statusCode = null;
        mirror.error = (err as Error).message;
      }
      mirror.lastCheckedAt = new Date().toISOString();
    }

    item.mirrors.sort((a, b) => {
      if (a.reachable && !b.reachable) return -1;
      if (!a.reachable && b.reachable) return 1;
      if (a.supportsRange && !b.supportsRange) return -1;
      if (!a.supportsRange && b.supportsRange) return 1;
      return (a.latencyMs ?? 99999) - (b.latencyMs ?? 99999);
    });

    this.db.flushNow();
    return item.mirrors;
  }

  async switchMirror(downloadId: string, mirrorId: string): Promise<DownloadItem | null> {
    const item = this.db.getState().downloads.find((d) => d.id === downloadId);
    if (!item) return null;
    const mirror = (item.mirrors || []).find((m) => m.id === mirrorId);
    if (!mirror) throw new Error('Mirror not found.');

    if (item.downloadedBytes > 0 && item.totalBytes !== null && mirror.totalBytes !== null && item.totalBytes !== mirror.totalBytes) {
      throw new Error('Mirror file size differs from current download; cannot safely switch mid-transfer.');
    }

    const oldDomain = item.sourceDomain;
    item.url = mirror.url;
    item.sourceDomain = mirror.hostname;
    item.updatedAt = new Date().toISOString();
    this.addTimelineEvent(item, 'mirror_switched', `Switched source mirror from ${oldDomain} to ${mirror.hostname}.`);
    this.db.flushNow();
    return item;
  }

  // --- V3 Duplicate File Groups (by actual SHA-256) ---
  getDuplicateGroups(): DuplicateGroup[] {
    const groups = new Map<string, DuplicateGroup>();
    for (const item of this.db.getState().downloads) {
      if (item.status !== 'Completed' || !item.actualSha256) continue;
      const hash = item.actualSha256.toLowerCase();
      let g = groups.get(hash);
      if (!g) {
        g = { sha256: hash, fileSizeBytes: item.downloadedBytes, files: [] };
        groups.set(hash, g);
      }
      g.files.push({
        id: item.id,
        filename: item.filename,
        destinationPath: item.destinationPath,
        category: item.category,
        sourceDomain: item.sourceDomain,
        completedAt: item.completedAt,
      });
    }
    return Array.from(groups.values()).filter((g) => g.files.length >= 2);
  }

  // --- V3 Smart Network Profiles ---
  updateNetworkProfile(id: string, partial: Partial<NetworkProfile>): NetworkProfile | null {
    const prof = this.db.getState().networkProfiles.find((p) => p.id === id);
    if (!prof) return null;
    if (typeof partial.name === 'string' && partial.name.trim()) prof.name = partial.name.trim().slice(0, 48);
    if (typeof partial.maxSpeedKbps === 'number') prof.maxSpeedKbps = Math.max(0, Math.round(partial.maxSpeedKbps));
    if (typeof partial.maxSimultaneous === 'number') prof.maxSimultaneous = Math.max(1, Math.min(10, Math.round(partial.maxSimultaneous)));
    if (typeof partial.maxConnections === 'number') prof.maxConnections = Math.max(1, Math.min(16, Math.round(partial.maxConnections)));
    if (typeof partial.pauseOnLowDisk === 'boolean') prof.pauseOnLowDisk = partial.pauseOnLowDisk;
    this.db.flushNow();
    return prof;
  }

  applyNetworkProfile(id: string): NetworkProfile | null {
    const state = this.db.getState();
    const prof = state.networkProfiles.find((p) => p.id === id);
    if (!prof) return null;
    state.settings.activeNetworkProfileId = prof.id;
    state.settings.globalSpeedLimitKbps = prof.maxSpeedKbps;
    state.settings.maxSimultaneousDownloads = prof.maxSimultaneous;
    state.settings.defaultConnectionsPerDownload = prof.maxConnections;
    state.settings.bandwidthProfile = prof.maxSpeedKbps > 0 ? 'custom' : 'unrestricted';
    this.db.flushNow();
    this.pumpQueues();
    return prof;
  }

  // --- V3 JSON Task Export / Import (excludes credentials/cookies/tokens by default) ---
  exportTasks(): {
    exportedAt: string;
    app: string;
    version: string;
    tasks: {
      url: string;
      filename: string;
      category: string;
      queueId: string;
      priority: 'high' | 'normal' | 'low';
      expectedSha256: string | null;
      perDownloadSpeedLimitKbps: number;
    }[];
  } {
    const tasks = this.db.getState().downloads.map((d) => {
      let cleanUrl = d.url;
      try {
        const parsed = new URL(d.url);
        parsed.username = '';
        parsed.password = '';
        cleanUrl = parsed.toString();
      } catch {
        // leave mrz-test:// intact
      }
      return {
        url: cleanUrl,
        filename: d.filename,
        category: d.category,
        queueId: d.queueId,
        priority: d.priority,
        expectedSha256: d.expectedSha256,
        perDownloadSpeedLimitKbps: d.perDownloadSpeedLimitKbps,
      };
    });
    return {
      exportedAt: new Date().toISOString(),
      app: 'MRZ Download Manager',
      version: '0.3.0',
      tasks,
    };
  }

  async importTasks(rawTasks: unknown[]): Promise<{ imported: number; skipped: number }> {
    let imported = 0;
    let skipped = 0;
    const list = Array.isArray(rawTasks) ? rawTasks.slice(0, 500) : [];
    for (const raw of list) {
      if (!raw || typeof raw !== 'object') {
        skipped += 1;
        continue;
      }
      const r = raw as Record<string, unknown>;
      const url = typeof r.url === 'string' ? r.url : '';
      try {
        await this.addDownload({
          url,
          filename: typeof r.filename === 'string' ? r.filename : undefined,
          queueId: typeof r.queueId === 'string' ? r.queueId : undefined,
          priority: r.priority === 'high' || r.priority === 'low' ? r.priority : 'normal',
          expectedSha256: typeof r.expectedSha256 === 'string' ? r.expectedSha256 : null,
          perDownloadSpeedLimitKbps: typeof r.perDownloadSpeedLimitKbps === 'number' ? r.perDownloadSpeedLimitKbps : 0,
          startImmediately: false,
          duplicateAction: 'rename',
        });
        imported += 1;
      } catch {
        skipped += 1;
      }
    }
    return { imported, skipped };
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
      profiles: state.profiles,
      networkProfiles: state.networkProfiles,
      categoryRules: state.categoryRules,
      verifications: state.verifications,
      plugins: state.plugins,
      statistics: this.computeStatistics(),
      settings: state.settings,
      diskSpace: getDiskSpaceInfo(),
      localApi: this.localApi.getStatus(),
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
        version: '0.3.0',
        engine: 'MRZ Smart HTTP Range Engine (Preview Runtime)',
        platform: `${process.platform} / Node ${process.version}`,
        storageDir: DATA_ROOT,
        portableModeActive: isPortableMarkerPresent(),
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
