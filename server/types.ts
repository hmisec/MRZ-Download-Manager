export type DownloadStatus =
  | 'Pending'
  | 'Connecting'
  | 'Downloading'
  | 'Paused'
  | 'Interrupted'
  | 'Recovering'
  | 'Verifying'
  | 'Completed'
  | 'Failed'
  | 'Cancelled';

export type DownloadCategory =
  | 'Documents'
  | 'Videos'
  | 'Music'
  | 'Images'
  | 'Archives'
  | 'Software'
  | 'Other';

export type BandwidthProfileId = 'unrestricted' | 'gaming' | 'streaming' | 'custom';

export type ThemePreference = 'dark' | 'light' | 'system';

export type LanguageCode = 'en' | 'tr';

export interface SegmentState {
  index: number;
  startByte: number;
  endByte: number;
  downloadedBytes: number;
  status: 'pending' | 'active' | 'paused' | 'completed' | 'error';
  speedBps: number;
  tempFile: string;
}

export interface VerificationRecord {
  id: string;
  downloadId: string;
  filename: string;
  checkedAt: string;
  sha256: string;
  expectedSha256: string | null;
  checksumMatched: boolean | null;
  fileSizeBytes: number;
  expectedSizeBytes: number | null;
  sizeMatched: boolean | null;
  detectedMime: string | null;
  detectedSignature: string | null;
  isExecutableWarning: boolean;
  sourceDomain: string;
  status: 'verified' | 'mismatch' | 'calculated_only' | 'warning' | 'missing';
}

export interface DownloadItem {
  id: string;
  url: string;
  sourceDomain: string;
  filename: string;
  category: DownloadCategory;
  destinationPath: string | null;
  mimeType: string;
  totalBytes: number | null;
  downloadedBytes: number;
  speedBps: number;
  etaSeconds: number | null;
  status: DownloadStatus;
  errorMessage: string | null;
  errorCode: string | null;
  supportsRange: boolean | null;
  connectionsConfigured: number;
  connectionsActive: number;
  etag: string | null;
  lastModified: string | null;
  expectedSha256: string | null;
  actualSha256: string | null;
  verificationStatus: 'unverified' | 'verified' | 'mismatch' | 'calculated_only' | 'warning';
  isExecutableWarning: boolean;
  isMedia: boolean;
  queueId: string;
  priority: 'high' | 'normal' | 'low';
  retryCount: number;
  maxRetries: number;
  perDownloadSpeedLimitKbps: number;
  segments: SegmentState[];
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  resumableReason: string | null;
  resourceChanged: boolean;
}

export interface QueueProfile {
  id: string;
  name: string;
  maxConcurrent: number;
  paused: boolean;
  priorityMode: 'fifo' | 'small_first' | 'large_first' | 'manual';
  scheduleEnabled: boolean;
  scheduleStart: string; // HH:mm
  scheduleEnd: string;   // HH:mm
  autoStartNext: boolean;
  createdAt: string;
}

export interface CategoryRule {
  id: string;
  category: DownloadCategory;
  folderName: string;
  extensions: string[];
  mimePrefixes: string[];
  enabled: boolean;
}

export interface SpeedSample {
  timestamp: number;
  speedBps: number;
  activeCount: number;
}

export interface AppSettings {
  defaultDownloadDir: string;
  maxSimultaneousDownloads: number;
  defaultConnectionsPerDownload: number;
  globalSpeedLimitKbps: number;
  perDownloadSpeedLimitKbps: number;
  bandwidthProfile: BandwidthProfileId;
  gamingProfileLimitKbps: number;
  streamingProfileLimitKbps: number;
  autoRetry: boolean;
  maxRetries: number;
  retryIntervalSeconds: number;
  autoResumeOnStartup: boolean;
  clipboardMonitoring: boolean;
  notificationsEnabled: boolean;
  theme: ThemePreference;
  language: LanguageCode;
  autoOrganizeByCategory: boolean;
  autoVerifySha256: boolean;
  cleanupTempOnCancel: boolean;
  checkUpdatesManually: boolean;
  browserInterceptionEnabled: boolean;
  excludedDomains: string[];
}

export interface PersistedState {
  schemaVersion: number;
  downloads: DownloadItem[];
  queues: QueueProfile[];
  categoryRules: CategoryRule[];
  verifications: VerificationRecord[];
  settings: AppSettings;
}

export interface TestScenarioInfo {
  id: string;
  url: string;
  title: string;
  filename: string;
  sizeBytes: number;
  supportsRange: boolean;
  behavior: string;
  expectedSha256: string;
  mimeType: string;
}

export interface DashboardSnapshot {
  downloads: DownloadItem[];
  queues: QueueProfile[];
  categoryRules: CategoryRule[];
  verifications: VerificationRecord[];
  settings: AppSettings;
  metrics: {
    currentSpeedBps: number;
    totalDownloadedBytes: number;
    activeDownloads: number;
    completedDownloads: number;
    pausedDownloads: number;
    failedDownloads: number;
    queuedDownloads: number;
    estimatedRemainingSeconds: number | null;
    networkStatus: 'online' | 'idle' | 'limited';
  };
  speedHistory: SpeedSample[];
  runtimeInfo: {
    version: string;
    engine: string;
    platform: string;
    storageDir: string;
  };
}
