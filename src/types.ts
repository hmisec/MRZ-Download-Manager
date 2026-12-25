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

export type DownloadCategory = string;

export type BandwidthProfileId = 'unrestricted' | 'gaming' | 'streaming' | 'custom';
export type ThemePreference = 'dark' | 'light' | 'system';
export type LanguageCode = 'en' | 'tr';

export type AppMode = 'basic' | 'advanced' | 'expert';
export type PostDownloadAction = 'none' | 'notify' | 'verify_and_notify' | 'move_category';

export type NavSection =
  | 'dashboard'
  | 'downloads'
  | 'smart'
  | 'queues'
  | 'scheduled'
  | 'categories'
  | 'stats'
  | 'security'
  | 'browser'
  | 'plugins'
  | 'settings';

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

export interface TimelineEvent {
  id: string;
  timestamp: string;
  type:
    | 'created'
    | 'started'
    | 'paused'
    | 'resumed'
    | 'completed'
    | 'failed'
    | 'retried'
    | 'cancelled'
    | 'mirror_switched';
  message: string;
}

export interface MirrorSource {
  id: string;
  url: string;
  hostname: string;
  statusCode: number | null;
  latencyMs: number | null;
  supportsRange: boolean | null;
  totalBytes: number | null;
  reachable: boolean | null;
  lastCheckedAt: string | null;
  error: string | null;
}

export interface NetworkProfile {
  id: string;
  name: string;
  kind: 'wifi' | 'ethernet' | 'hotspot' | 'custom';
  maxSpeedKbps: number;
  maxSimultaneous: number;
  maxConnections: number;
  pauseOnLowDisk: boolean;
}

export interface DuplicateGroup {
  sha256: string;
  fileSizeBytes: number;
  files: {
    id: string;
    filename: string;
    destinationPath: string | null;
    category: string;
    sourceDomain: string;
    completedAt: string | null;
  }[];
}

export interface DiskSpaceInfo {
  availableBytes: number;
  totalBytes: number;
  usedBytes: number;
  usedPercent: number;
  lowSpaceWarning: boolean;
  path: string;
}

export interface LocalApiAccessLog {
  id: string;
  timestamp: string;
  method: string;
  path: string;
  statusCode: number;
  ip: string;
}

export interface LocalApiPublicStatus {
  enabled: boolean;
  localhostOnly: boolean;
  rateLimitPerMin: number;
  hasToken: boolean;
  accessLogs: LocalApiAccessLog[];
}

export interface GrabbedLink {
  id: string;
  url: string;
  filename: string;
  category: string;
  sourceTag: string;
  extension: string;
}

export interface LinkGrabResult {
  pageUrl: string;
  totalFound: number;
  duplicatesRemoved: number;
  robotsNotice: string | null;
  links: GrabbedLink[];
  error: string | null;
}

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
  sha512: string;
  expectedChecksum: string | null;
  expectedAlgorithm: 'sha256' | 'sha512' | null;
  checksumMatched: boolean | null;
  fileSizeBytes: number;
  expectedSizeBytes: number | null;
  sizeMatched: boolean | null;
  declaredMime: string | null;
  detectedMime: string | null;
  detectedSignature: string | null;
  mimeMismatchWarning: boolean;
  isExecutableWarning: boolean;
  digitalSignatureStatus: 'not_available_in_preview';
  antivirusScanStatus: 'not_scanned_in_preview';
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
  actualSha512: string | null;
  verificationStatus: 'unverified' | 'verified' | 'mismatch' | 'calculated_only' | 'warning';
  mimeMismatchWarning: boolean;
  isExecutableWarning: boolean;
  isMedia: boolean;
  queueId: string;
  profileId: string;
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
  timeline?: TimelineEvent[];
  mirrors?: MirrorSource[];
  smartDecision?: SmartEngineDecision | null;
  responseHeaders?: Record<string, string> | null;
}

export interface QueueProfile {
  id: string;
  name: string;
  maxConcurrent: number;
  paused: boolean;
  priorityMode: 'fifo' | 'small_first' | 'large_first' | 'manual';
  scheduleEnabled: boolean;
  scheduleStart: string;
  scheduleEnd: string;
  autoStartNext: boolean;
  shutdownAfterComplete: boolean;
  createdAt: string;
}

export interface DownloadProfile {
  id: string;
  name: string;
  description: string;
  connections: number;
  speedLimitKbps: number;
  maxRetries: number;
  autoResume: boolean;
  scheduleOnly: boolean;
  builtIn: boolean;
}

export interface CategoryRule {
  id: string;
  category: DownloadCategory;
  folderName: string;
  extensions: string[];
  mimePrefixes: string[];
  enabled: boolean;
  custom?: boolean;
}

export interface PluginEntry {
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  source: string;
  signatureStatus: 'unsigned_local' | 'verified' | 'unverified';
  permissions: string[];
  enabled: boolean;
  requiresApproval: boolean;
}

export interface StatisticsSummary {
  totalCompletedFiles: number;
  totalDownloadedBytes: number;
  dailyBytes: number;
  weeklyBytes: number;
  monthlyBytes: number;
  averageSpeedBps: number;
  peakSpeedBps: number;
  failedCount: number;
  retryCount: number;
  byCategory: { category: string; count: number; bytes: number }[];
}

export interface LinkAnalysisResult {
  valid: boolean;
  reachable: boolean;
  isInternalTest: boolean;
  normalizedUrl: string;
  hostname: string;
  statusCode: number | null;
  filename: string;
  totalBytes: number | null;
  mimeType: string;
  supportsRange: boolean;
  serverHeader: string | null;
  etag: string | null;
  lastModified: string | null;
  recommendedConnections: number;
  isExecutableWarning: boolean;
  warning: string | null;
  error: string | null;
  smartDecision?: SmartEngineDecision | null;
}

export interface DuplicateCheckResult {
  hasDuplicate: boolean;
  matchType: 'none' | 'filename_and_hash' | 'filename_and_size' | 'filename_only';
  existing: {
    id: string;
    filename: string;
    status: DownloadStatus;
    totalBytes: number | null;
    actualSha256: string | null;
    destinationPath: string | null;
  } | null;
  suggestedFilename: string;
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
  defaultDownloadProfileId: string;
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
  autoVerifySha512: boolean;
  cleanupTempOnCancel: boolean;
  checkUpdatesManually: boolean;
  browserInterceptionEnabled: boolean;
  browserConfirmBeforeAdd: boolean;
  browserPreventDuplicateLinks: boolean;
  browserCapturedExtensions: string[];
  excludedDomains: string[];
  portableModePreference: boolean;
  privacyBlockTelemetry: boolean;
  appMode: AppMode;
  namingTemplate: string;
  namingPrefix: string;
  namingSuffix: string;
  postDownloadAction: PostDownloadAction;
  activeNetworkProfileId: string;
  smartEngineEnabled: boolean;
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
  profiles: DownloadProfile[];
  networkProfiles: NetworkProfile[];
  categoryRules: CategoryRule[];
  verifications: VerificationRecord[];
  plugins: PluginEntry[];
  statistics: StatisticsSummary;
  settings: AppSettings;
  diskSpace: DiskSpaceInfo;
  localApi: LocalApiPublicStatus;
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
    portableModeActive: boolean;
  };
}
