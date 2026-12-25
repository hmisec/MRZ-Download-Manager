import fs from 'node:fs';
import path from 'node:path';
import type {
  AppSettings,
  CategoryRule,
  DownloadProfile,
  NetworkProfile,
  PersistedState,
  PluginEntry,
  QueueProfile,
} from './types.ts';
import { resolveInsideDirectory } from './security_manager.ts';

export const DATA_ROOT = path.resolve(process.cwd(), 'data');
export const DOWNLOADS_ROOT = resolveInsideDirectory(DATA_ROOT, 'downloads');
export const TEMP_SEGMENTS_ROOT = resolveInsideDirectory(DATA_ROOT, 'segments');
const DB_FILE = resolveInsideDirectory(DATA_ROOT, 'mrz-state.json');

export function isPortableMarkerPresent(): boolean {
  return fs.existsSync(path.resolve(process.cwd(), 'portable.marker'));
}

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
    defaultDownloadProfileId: 'normal',
    autoRetry: true,
    maxRetries: 3,
    retryIntervalSeconds: 2,
    autoResumeOnStartup: false,
    clipboardMonitoring: false,
    notificationsEnabled: true,
    theme: 'dark',
    language: 'tr',
    autoOrganizeByCategory: true,
    autoVerifySha256: true,
    autoVerifySha512: true,
    cleanupTempOnCancel: true,
    checkUpdatesManually: true,
    browserInterceptionEnabled: true,
    browserConfirmBeforeAdd: true,
    browserPreventDuplicateLinks: true,
    browserCapturedExtensions: ['zip', 'rar', '7z', 'exe', 'msi', 'pdf', 'mp4', 'mkv', 'mp3', 'iso'],
    excludedDomains: ['localhost', 'intranet.local'],
    portableModePreference: isPortableMarkerPresent(),
    privacyBlockTelemetry: true,
    appMode: 'advanced',
    namingTemplate: '{original}',
    namingPrefix: '',
    namingSuffix: '',
    postDownloadAction: 'verify_and_notify',
    activeNetworkProfileId: 'ethernet',
    smartEngineEnabled: true,
  };
}

export function createDefaultNetworkProfiles(): NetworkProfile[] {
  return [
    { id: 'wifi', name: 'Wi-Fi', kind: 'wifi', maxSpeedKbps: 0, maxSimultaneous: 3, maxConnections: 8, pauseOnLowDisk: true },
    { id: 'ethernet', name: 'Ethernet', kind: 'ethernet', maxSpeedKbps: 0, maxSimultaneous: 4, maxConnections: 12, pauseOnLowDisk: true },
    { id: 'hotspot', name: 'Mobile Hotspot', kind: 'hotspot', maxSpeedKbps: 1024, maxSimultaneous: 1, maxConnections: 2, pauseOnLowDisk: true },
    { id: 'custom', name: 'Custom Profile', kind: 'custom', maxSpeedKbps: 4096, maxSimultaneous: 2, maxConnections: 6, pauseOnLowDisk: true },
  ];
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
      shutdownAfterComplete: false,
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
      shutdownAfterComplete: false,
      createdAt: now,
    },
  ];
}

export function createDefaultProfiles(): DownloadProfile[] {
  return [
    {
      id: 'normal',
      name: 'Normal',
      description: 'Balanced connections and retry behavior for everyday files.',
      connections: 8,
      speedLimitKbps: 0,
      maxRetries: 3,
      autoResume: true,
      scheduleOnly: false,
      builtIn: true,
    },
    {
      id: 'fast',
      name: 'Fast',
      description: 'Higher parallel connection limit when supported by server.',
      connections: 12,
      speedLimitKbps: 0,
      maxRetries: 3,
      autoResume: true,
      scheduleOnly: false,
      builtIn: true,
    },
    {
      id: 'large',
      name: 'Large File',
      description: 'Conservative connections with extended retry recovery for long downloads.',
      connections: 6,
      speedLimitKbps: 0,
      maxRetries: 8,
      autoResume: true,
      scheduleOnly: false,
      builtIn: true,
    },
    {
      id: 'low-bandwidth',
      name: 'Low Bandwidth',
      description: 'Caps speed at 512 KB/s to keep browsing and gaming responsive.',
      connections: 2,
      speedLimitKbps: 512,
      maxRetries: 5,
      autoResume: true,
      scheduleOnly: false,
      builtIn: true,
    },
    {
      id: 'night',
      name: 'Night Mode',
      description: 'Queues files for scheduled overnight windows.',
      connections: 8,
      speedLimitKbps: 0,
      maxRetries: 6,
      autoResume: true,
      scheduleOnly: true,
      builtIn: true,
    },
  ];
}

export function createDefaultCategoryRules(): CategoryRule[] {
  return [
    {
      id: 'cat-documents',
      category: 'Documents',
      folderName: 'Documents',
      extensions: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv', 'json', 'xml', 'md'],
      mimePrefixes: ['application/pdf', 'text/'],
      enabled: true,
    },
    {
      id: 'cat-pictures',
      category: 'Pictures',
      folderName: 'Pictures',
      extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'bmp', 'ico', 'tiff'],
      mimePrefixes: ['image/'],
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
      id: 'cat-archives',
      category: 'Archives',
      folderName: 'Archives',
      extensions: ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'iso', 'img'],
      mimePrefixes: ['application/zip', 'application/x-7z-compressed', 'application/gzip'],
      enabled: true,
    },
    {
      id: 'cat-software',
      category: 'Software',
      folderName: 'Software',
      extensions: ['exe', 'msi', 'apk', 'dll', 'sys', 'deb', 'rpm', 'appimage', 'bat', 'cmd', 'ps1'],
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

export function createDefaultPlugins(): PluginEntry[] {
  return [
    {
      id: 'checksum-companion',
      name: 'Checksum Companion',
      version: '0.2.0',
      author: 'MRZ Community Spec',
      description: 'Declares automatic checksum lookup for .sha256/.sha512 sidecar files when explicitly approved.',
      source: 'local://manifests/checksum-companion.json',
      signatureStatus: 'unsigned_local',
      permissions: ['read_completed_metadata', 'compare_checksum'],
      enabled: false,
      requiresApproval: true,
    },
    {
      id: 'post-download-notifier',
      name: 'Completion Webhook Hook',
      version: '0.1.0',
      author: 'MRZ Community Spec',
      description: 'Optional local notification hook triggered after verified download completion. Disabled by default.',
      source: 'local://manifests/completion-hook.json',
      signatureStatus: 'unverified',
      permissions: ['read_completion_event'],
      enabled: false,
      requiresApproval: true,
    },
    {
      id: 'archive-inspector',
      name: 'Archive Structure Inspector',
      version: '0.1.1',
      author: 'MRZ Community Spec',
      description: 'Planned read-only header preview for ZIP/TAR archives without extracting or executing contents.',
      source: 'local://manifests/archive-inspector.json',
      signatureStatus: 'unsigned_local',
      permissions: ['read_archive_headers'],
      enabled: false,
      requiresApproval: true,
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
      schemaVersion: 3,
      downloads: [],
      queues: createDefaultQueues(),
      profiles: createDefaultProfiles(),
      networkProfiles: createDefaultNetworkProfiles(),
      categoryRules: createDefaultCategoryRules(),
      verifications: [],
      plugins: createDefaultPlugins(),
      statsEvents: [],
      peakSpeedBps: 0,
      settings: createDefaultSettings(),
    };

    try {
      if (!fs.existsSync(DB_FILE)) {
        return defaults;
      }
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      const queues = (Array.isArray(parsed.queues) && parsed.queues.length > 0 ? parsed.queues : defaults.queues).map(
        (q) => ({ ...q, shutdownAfterComplete: Boolean(q.shutdownAfterComplete) })
      );
      const downloads = (Array.isArray(parsed.downloads) ? parsed.downloads : []).map((d) => ({
        ...d,
        actualSha512: d.actualSha512 ?? null,
        mimeMismatchWarning: Boolean(d.mimeMismatchWarning),
        profileId: d.profileId || 'normal',
        timeline: Array.isArray(d.timeline) ? d.timeline : [],
        mirrors: Array.isArray(d.mirrors) ? d.mirrors : [],
      }));
      return {
        schemaVersion: 3,
        downloads,
        queues,
        profiles: Array.isArray(parsed.profiles) && parsed.profiles.length > 0 ? parsed.profiles : defaults.profiles,
        networkProfiles:
          Array.isArray(parsed.networkProfiles) && parsed.networkProfiles.length > 0
            ? parsed.networkProfiles
            : defaults.networkProfiles,
        categoryRules:
          Array.isArray(parsed.categoryRules) && parsed.categoryRules.length > 0
            ? parsed.categoryRules
            : defaults.categoryRules,
        verifications: Array.isArray(parsed.verifications) ? parsed.verifications : [],
        plugins: Array.isArray(parsed.plugins) && parsed.plugins.length > 0 ? parsed.plugins : defaults.plugins,
        statsEvents: Array.isArray(parsed.statsEvents) ? parsed.statsEvents : [],
        peakSpeedBps: typeof parsed.peakSpeedBps === 'number' ? parsed.peakSpeedBps : 0,
        settings: { ...defaults.settings, ...(parsed.settings || {}) },
      };
    } catch {
      return defaults;
    }
  }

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
