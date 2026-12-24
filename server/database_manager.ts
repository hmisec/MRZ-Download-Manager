import fs from 'node:fs';
import path from 'node:path';
import type { AppSettings, CategoryRule, PersistedState, QueueProfile } from './types.ts';
import { resolveInsideDirectory } from './security_manager.ts';

export const DATA_ROOT = path.resolve(process.cwd(), 'data');
export const DOWNLOADS_ROOT = resolveInsideDirectory(DATA_ROOT, 'downloads');
export const TEMP_SEGMENTS_ROOT = resolveInsideDirectory(DATA_ROOT, 'segments');
const DB_FILE = resolveInsideDirectory(DATA_ROOT, 'mrz-state.json');

export function createDefaultSettings(): AppSettings {
  return {
    defaultDownloadDir: 'Downloads/MRZ',
    maxSimultaneousDownloads: 3,
    defaultConnectionsPerDownload: 8,
    globalSpeedLimitKbps: 0,
    perDownloadSpeedLimitKbps: 0,
    bandwidthProfile: 'unrestricted',
    gamingProfileLimitKbps: 512,
    streamingProfileLimitKbps: 2048,
    autoRetry: true,
    maxRetries: 3,
    retryIntervalSeconds: 2,
    autoResumeOnStartup: false,
    clipboardMonitoring: false,
    notificationsEnabled: true,
    theme: 'dark',
    language: 'en',
    autoOrganizeByCategory: true,
    autoVerifySha256: true,
    cleanupTempOnCancel: true,
    checkUpdatesManually: true,
    browserInterceptionEnabled: true,
    excludedDomains: ['localhost', 'intranet.local'],
  };
}

export function createDefaultQueues(): QueueProfile[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'default',
      name: 'Main Queue',
      maxConcurrent: 3,
      paused: false,
      priorityMode: 'fifo',
      scheduleEnabled: false,
      scheduleStart: '02:00',
      scheduleEnd: '06:00',
      autoStartNext: true,
      createdAt: now,
    },
    {
      id: 'scheduled',
      name: 'Night Queue',
      maxConcurrent: 2,
      paused: true,
      priorityMode: 'large_first',
      scheduleEnabled: true,
      scheduleStart: '01:00',
      scheduleEnd: '07:00',
      autoStartNext: true,
      createdAt: now,
    },
  ];
}

export function createDefaultCategoryRules(): CategoryRule[] {
  return [
    {
      id: 'cat-documents',
      category: 'Documents',
      folderName: 'Documents',
      extensions: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv', 'json', 'xml'],
      mimePrefixes: ['application/pdf', 'text/'],
      enabled: true,
    },
    {
      id: 'cat-videos',
      category: 'Videos',
      folderName: 'Videos',
      extensions: ['mp4', 'mkv', 'avi', 'mov', 'webm', 'm4v'],
      mimePrefixes: ['video/'],
      enabled: true,
    },
    {
      id: 'cat-music',
      category: 'Music',
      folderName: 'Music',
      extensions: ['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a'],
      mimePrefixes: ['audio/'],
      enabled: true,
    },
    {
      id: 'cat-images',
      category: 'Images',
      folderName: 'Images',
      extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'bmp'],
      mimePrefixes: ['image/'],
      enabled: true,
    },
    {
      id: 'cat-archives',
      category: 'Archives',
      folderName: 'Archives',
      extensions: ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'iso', 'img'],
      mimePrefixes: ['application/zip', 'application/x-7z-compressed', 'application/gzip'],
      enabled: true,
    },
    {
      id: 'cat-software',
      category: 'Software',
      folderName: 'Software',
      extensions: ['exe', 'msi', 'apk', 'dll', 'sys', 'deb', 'rpm', 'appimage'],
      mimePrefixes: ['application/x-msdownload', 'application/vnd.android.package-archive'],
      enabled: true,
    },
    {
      id: 'cat-other',
      category: 'Other',
      folderName: 'Other',
      extensions: [],
      mimePrefixes: [],
      enabled: true,
    },
  ];
}

export class DatabaseManager {
  private state: PersistedState;
  private saveTimer: NodeJS.Timeout | null = null;
  private dirty = false;

  constructor() {
    this.ensureDirectories();
    this.state = this.loadState();
    this.recoverAfterRestart();
  }

  private ensureDirectories(): void {
    fs.mkdirSync(DATA_ROOT, { recursive: true });
    fs.mkdirSync(DOWNLOADS_ROOT, { recursive: true });
    fs.mkdirSync(TEMP_SEGMENTS_ROOT, { recursive: true });
  }

  private loadState(): PersistedState {
    const defaults: PersistedState = {
      schemaVersion: 1,
      downloads: [],
      queues: createDefaultQueues(),
      categoryRules: createDefaultCategoryRules(),
      verifications: [],
      settings: createDefaultSettings(),
    };

    try {
      if (!fs.existsSync(DB_FILE)) {
        return defaults;
      }
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      return {
        schemaVersion: 1,
        downloads: Array.isArray(parsed.downloads) ? parsed.downloads : [],
        queues: Array.isArray(parsed.queues) && parsed.queues.length > 0 ? parsed.queues : defaults.queues,
        categoryRules:
          Array.isArray(parsed.categoryRules) && parsed.categoryRules.length > 0
            ? parsed.categoryRules
            : defaults.categoryRules,
        verifications: Array.isArray(parsed.verifications) ? parsed.verifications : [],
        settings: { ...defaults.settings, ...(parsed.settings || {}) },
      };
    } catch {
      return defaults;
    }
  }

  /**
   * Startup crash recovery: transition in-flight tasks to Interrupted
   * so byte-level recovery can resume them without silently losing progress.
   */
  private recoverAfterRestart(): void {
    let changed = false;
    const now = new Date().toISOString();
    for (const item of this.state.downloads) {
      if (item.status === 'Downloading' || item.status === 'Connecting' || item.status === 'Recovering' || item.status === 'Verifying') {
        item.status = 'Interrupted';
        item.speedBps = 0;
        item.connectionsActive = 0;
        item.etaSeconds = null;
        item.errorMessage = 'Interrupted by application restart. Ready to recover from verified byte offsets.';
        item.updatedAt = now;
        for (const seg of item.segments) {
          if (seg.status === 'active') {
            seg.status = 'paused';
            seg.speedBps = 0;
          }
        }
        changed = true;
      }
    }
    if (changed) {
      this.flushNow();
    }
  }

  getState(): PersistedState {
    return this.state;
  }

  scheduleSave(): void {
    this.dirty = true;
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      if (this.dirty) {
        this.flushNow();
      }
    }, 350);
  }

  flushNow(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.dirty = false;
    this.ensureDirectories();
    const tmpFile = `${DB_FILE}.tmp`;
    const serialized = JSON.stringify(this.state, null, 2);
    const fd = fs.openSync(tmpFile, 'w');
    try {
      fs.writeFileSync(fd, serialized, 'utf8');
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmpFile, DB_FILE);
  }
}
