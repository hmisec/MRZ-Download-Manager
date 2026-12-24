import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard,
  List,
  Download,
  CheckCircle2,
  PauseCircle,
  AlertCircle,
  Layers,
  Folder,
  ShieldCheck,
  Settings,
  Plus,
  Search,
  Pause,
  Play,
  Sun,
  Moon,
  Menu,
  X,
  FlaskConical,
  Rows3,
  AlignJustify,
} from 'lucide-react';
import type {
  AppSettings,
  CategoryRule,
  DashboardSnapshot,
  DownloadCategory,
  NavSection,
  QueueProfile,
  TestScenarioInfo,
} from './types';
import { getTranslations } from './i18n';
import { formatBytes, formatEta, formatSpeed, looksLikeDownloadableUrl } from './utils/format';
import { SpeedChart } from './components/SpeedChart';
import { DownloadRow } from './components/DownloadRow';
import { AddDownloadModal } from './components/AddDownloadModal';
import { QueueView } from './components/QueueView';
import { CategoriesView } from './components/CategoriesView';
import { SecurityCenterView } from './components/SecurityCenterView';
import { SettingsView } from './components/SettingsView';

const DEFAULT_SNAPSHOT: DashboardSnapshot = {
  downloads: [],
  queues: [],
  categoryRules: [],
  verifications: [],
  settings: {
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
    excludedDomains: [],
  },
  metrics: {
    currentSpeedBps: 0,
    totalDownloadedBytes: 0,
    activeDownloads: 0,
    completedDownloads: 0,
    pausedDownloads: 0,
    failedDownloads: 0,
    queuedDownloads: 0,
    estimatedRemainingSeconds: null,
    networkStatus: 'idle',
  },
  speedHistory: [],
  runtimeInfo: {
    version: '0.1.0',
    engine: 'MRZ Native HTTP Range Engine',
    platform: 'Preview',
    storageDir: './data',
  },
};

export default function App() {
  const [snapshot, setSnapshot] = useState<DashboardSnapshot>(DEFAULT_SNAPSHOT);
  const [scenarios, setScenarios] = useState<TestScenarioInfo[]>([]);
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | DownloadCategory>('ALL');
  const [compactView, setCompactView] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalInitialUrl, setModalInitialUrl] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; kind: 'info' | 'error' } | null>(null);
  const [clipboardCandidate, setClipboardCandidate] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const lastFetchedRef = useRef(false);

  const t = useMemo(() => getTranslations(snapshot.settings.language), [snapshot.settings.language]);

  const showToast = useCallback((message: string, kind: 'info' | 'error' = 'info') => {
    setToast({ message, kind });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3600);
  }, []);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch('/api/state', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as DashboardSnapshot;
      setSnapshot(data);
      lastFetchedRef.current = true;
    } catch {
      // Transient polling error ignored silently; state stays intact
    }
  }, []);

  // Load initial state + test scenarios
  useEffect(() => {
    void fetchState();
    fetch('/api/test-scenarios')
      .then((r) => (r.ok ? r.json() : { scenarios: [] }))
      .then((data) => setScenarios(Array.isArray(data.scenarios) ? data.scenarios : []))
      .catch(() => {});
  }, [fetchState]);

  // Adaptive polling interval based on live transfer state
  useEffect(() => {
    const hasActive = snapshot.metrics.activeDownloads > 0 || snapshot.metrics.queuedDownloads > 0;
    const interval = setInterval(() => void fetchState(), hasActive ? 600 : 2200);
    return () => clearInterval(interval);
  }, [fetchState, snapshot.metrics.activeDownloads, snapshot.metrics.queuedDownloads]);

  // Sync Tailwind v4 `.dark` class with theme preference (`dark` | `light` | `system`)
  useEffect(() => {
    const pref = snapshot.settings.theme;
    const apply = () => {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const shouldDark = pref === 'dark' || (pref === 'system' && prefersDark);
      document.documentElement.classList.toggle('dark', shouldDark);
    };
    apply();
    if (pref === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
    return undefined;
  }, [snapshot.settings.theme]);

  // Optional clipboard / paste URL prompt (never auto-downloads!)
  useEffect(() => {
    if (!snapshot.settings.clipboardMonitoring) return undefined;
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const text = e.clipboardData?.getData('text/plain') || '';
      if (looksLikeDownloadableUrl(text)) {
        setClipboardCandidate(text.trim());
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [snapshot.settings.clipboardMonitoring]);

  // Drag-and-drop URL support
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(true);
  };
  const handleDragLeave = () => setDragActive(false);
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const uri = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
    if (uri && (uri.startsWith('http://') || uri.startsWith('https://'))) {
      setModalInitialUrl(uri.trim().split('\n')[0]);
      setModalOpen(true);
    }
  };

  // --- API Actions ---
  const addDownload = async (payload: {
    url: string;
    filename?: string;
    connections: number;
    queueId: string;
    priority: 'high' | 'normal' | 'low';
    expectedSha256?: string;
    perDownloadSpeedLimitKbps?: number;
    startImmediately: boolean;
  }) => {
    const res = await fetch('/api/downloads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not add download.');
    await fetchState();
    showToast(`Added ${data.filename}`);
  };

  const pauseDownload = async (id: string) => {
    await fetch(`/api/downloads/${encodeURIComponent(id)}/pause`, { method: 'POST' });
    await fetchState();
  };

  const resumeDownload = async (id: string, restartFresh = false) => {
    await fetch(`/api/downloads/${encodeURIComponent(id)}/resume`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ restartFresh }),
    });
    await fetchState();
  };

  const cancelDownload = async (id: string) => {
    await fetch(`/api/downloads/${encodeURIComponent(id)}/cancel`, { method: 'POST' });
    await fetchState();
  };

  const removeDownload = async (id: string) => {
    await fetch(`/api/downloads/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await fetchState();
  };

  const verifyDownload = async (id: string, expectedSha256?: string) => {
    const res = await fetch(`/api/downloads/${encodeURIComponent(id)}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ expectedSha256 }),
    });
    if (res.ok) {
      const rec = await res.json();
      await fetchState();
      showToast(`SHA-256: ${t.verification[rec.status as keyof typeof t.verification] || rec.status}`);
    } else {
      showToast('Verification failed.', 'error');
    }
  };

  const refreshDownloadUrl = async (id: string, url: string) => {
    const res = await fetch(`/api/downloads/${encodeURIComponent(id)}/refresh-url`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to refresh link.');
    await fetchState();
    showToast('Download link refreshed.');
  };

  const pauseAll = async () => {
    await fetch('/api/downloads/pause-all', { method: 'POST' });
    await fetchState();
  };

  const resumeAll = async () => {
    await fetch('/api/downloads/resume-all', { method: 'POST' });
    await fetchState();
  };

  const saveSettings = async (partial: Partial<AppSettings>) => {
    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(partial),
    });
    if (res.ok) {
      await fetchState();
      showToast(t.settings.savedToast);
    }
  };

  const createQueue = async (name: string, maxConcurrent: number, priorityMode: QueueProfile['priorityMode']) => {
    await fetch('/api/queues', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, maxConcurrent, priorityMode }),
    });
    await fetchState();
  };

  const updateQueue = async (id: string, partial: Partial<QueueProfile>) => {
    await fetch(`/api/queues/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(partial),
    });
    await fetchState();
  };

  const updateCategoryRule = async (id: string, partial: Partial<CategoryRule>) => {
    await fetch(`/api/categories/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(partial),
    });
    await fetchState();
  };

  const quickRunScenario = async (scenario: TestScenarioInfo) => {
    try {
      await addDownload({
        url: scenario.url,
        connections: scenario.supportsRange ? snapshot.settings.defaultConnectionsPerDownload : 1,
        queueId: 'default',
        priority: 'normal',
        expectedSha256: scenario.expectedSha256,
        startImmediately: true,
      });
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  // --- Filtered lists ---
  const filteredDownloads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return snapshot.downloads.filter((item) => {
      if (activeNav === 'active') {
        if (!['Downloading', 'Connecting', 'Recovering', 'Verifying', 'Pending'].includes(item.status)) {
          return false;
        }
      } else if (activeNav === 'completed') {
        if (item.status !== 'Completed') return false;
      } else if (activeNav === 'paused') {
        if (!['Paused', 'Interrupted'].includes(item.status)) return false;
      } else if (activeNav === 'failed') {
        if (!['Failed', 'Cancelled'].includes(item.status)) return false;
      }

      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) {
        return false;
      }
      if (q && !item.filename.toLowerCase().includes(q) && !item.sourceDomain.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [snapshot.downloads, activeNav, searchQuery, categoryFilter]);

  const navItems: { id: NavSection; label: string; Icon: typeof LayoutDashboard; count?: number }[] = [
    { id: 'dashboard', label: t.nav.dashboard, Icon: LayoutDashboard },
    { id: 'all', label: t.nav.all, Icon: List, count: snapshot.downloads.length },
    { id: 'active', label: t.nav.active, Icon: Download, count: snapshot.metrics.activeDownloads + snapshot.metrics.queuedDownloads },
    { id: 'completed', label: t.nav.completed, Icon: CheckCircle2, count: snapshot.metrics.completedDownloads },
    { id: 'paused', label: t.nav.paused, Icon: PauseCircle, count: snapshot.metrics.pausedDownloads },
    { id: 'failed', label: t.nav.failed, Icon: AlertCircle, count: snapshot.metrics.failedDownloads },
    { id: 'queues', label: t.nav.queues, Icon: Layers },
    { id: 'categories', label: t.nav.categories, Icon: Folder },
    { id: 'security', label: t.nav.security, Icon: ShieldCheck },
    { id: 'settings', label: t.nav.settings, Icon: Settings },
  ];

  const networkLabel =
    snapshot.metrics.networkStatus === 'online'
      ? t.dashboard.networkActive
      : snapshot.metrics.networkStatus === 'limited'
        ? t.dashboard.networkLimited
        : t.dashboard.networkIdle;

  const isDownloadListSection = ['all', 'active', 'completed', 'paused', 'failed'].includes(activeNav);

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Brand mark */}
      <div className="px-5 py-5 border-b border-slate-200 dark:border-[#222B38] flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            className="shrink-0"
            aria-hidden="true"
          >
            <rect width="28" height="28" rx="7" fill="#2563EB" />
            <path d="M14 7.5V16.5M14 16.5L10.2 12.7M14 16.5L17.8 12.7" stroke="white" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M8.5 20.5H19.5" stroke="white" strokeWidth="2.1" strokeLinecap="round" />
          </svg>
          <span className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-[#EEF2F6] whitespace-nowrap truncate">
            {t.appName}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 dark:text-[#8B98A9] dark:hover:text-[#EEF2F6]"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5" aria-label="Primary navigation">
        {navItems.map(({ id, label, Icon, count }) => {
          const active = activeNav === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveNav(id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-sm rounded-lg transition-colors whitespace-nowrap ${
                active
                  ? 'bg-blue-50 dark:bg-blue-600/15 text-blue-700 dark:text-blue-300 font-medium'
                  : 'text-slate-600 dark:text-[#98A6B8] hover:bg-slate-100 dark:hover:bg-[#1A222E] hover:text-slate-900 dark:hover:text-[#EEF2F6]'
              }`}
            >
              <span className="inline-flex items-center gap-2.5 min-w-0 truncate">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
              </span>
              {typeof count === 'number' && count > 0 && (
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-[#7A889A]">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Quiet local footer */}
      <div className="px-5 py-4 border-t border-slate-200 dark:border-[#222B38] text-[11px] text-slate-500 dark:text-[#6B798C] leading-relaxed">
        {t.freeTagline}
      </div>
    </div>
  );

  return (
    <div
      className="min-h-screen flex bg-[#F6F8FA] dark:bg-[#0B0F14] text-[#0F172A] dark:text-[#EEF2F6]"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 bg-white dark:bg-[#0F141B] border-r border-slate-200 dark:border-[#222B38] sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-[82vw] bg-white dark:bg-[#0F141B] border-r border-slate-200 dark:border-[#222B38] h-full z-50">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar (Clean, single-row, crisp controls) */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 bg-white/95 dark:bg-[#0F141B]/95 backdrop-blur border-b border-slate-200 dark:border-[#222B38] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-slate-600 dark:text-[#98A6B8] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="relative max-w-md w-full hidden sm:block">
              <Search className="w-4 h-4 text-slate-400 dark:text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.toolbar.searchPlaceholder}
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-100 dark:bg-[#0B0F14] border border-transparent focus:border-blue-500 rounded-lg text-slate-900 dark:text-[#EEF2F6] placeholder:text-slate-400 dark:placeholder:text-[#5B687A] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void saveSettings({ language: snapshot.settings.language === 'en' ? 'tr' : 'en' })}
              className="px-2.5 py-1.5 text-xs font-mono font-medium text-slate-700 dark:text-[#C5CFDC] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg transition-colors whitespace-nowrap shrink-0"
              title="Switch language (EN / TR)"
            >
              {snapshot.settings.language === 'en' ? 'TR' : 'EN'}
            </button>
            <button
              type="button"
              onClick={() => void saveSettings({ theme: snapshot.settings.theme === 'dark' ? 'light' : 'dark' })}
              className="p-2 text-slate-600 dark:text-[#98A6B8] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg transition-colors"
              title="Toggle theme"
              aria-label="Toggle theme"
            >
              {snapshot.settings.theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                setModalInitialUrl('');
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              {t.actions.newDownload}
            </button>
          </div>
        </header>

        {/* Viewport Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto space-y-6">
          {/* Optional clipboard link banner */}
          {clipboardCandidate && (
            <div className="p-4 bg-white dark:bg-[#11161E] border border-blue-200 dark:border-blue-900/60 rounded-xl flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-medium text-slate-900 dark:text-[#EEF2F6]">
                  {t.clipboard.detectedTitle}
                </div>
                <div className="text-xs font-mono text-slate-500 dark:text-[#8B98A9] truncate max-w-xl">
                  {clipboardCandidate}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setClipboardCandidate(null)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-[#98A6B8] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg"
                >
                  {t.actions.ignore}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const url = clipboardCandidate;
                    setClipboardCandidate(null);
                    setModalInitialUrl(url);
                    setModalOpen(true);
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg"
                >
                  {t.actions.downloadNow}
                </button>
              </div>
            </div>
          )}

          {/* DASHBOARD */}
          {activeNav === 'dashboard' && (
            <div className="space-y-6">
              {/* Primary KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
                {[
                  { label: t.dashboard.currentSpeed, value: formatSpeed(snapshot.metrics.currentSpeedBps) },
                  { label: t.dashboard.totalDownloaded, value: formatBytes(snapshot.metrics.totalDownloadedBytes) },
                  { label: t.dashboard.activeDownloads, value: String(snapshot.metrics.activeDownloads) },
                  { label: t.dashboard.completedDownloads, value: String(snapshot.metrics.completedDownloads) },
                  { label: t.dashboard.remainingTime, value: formatEta(snapshot.metrics.estimatedRemainingSeconds) },
                  { label: t.dashboard.networkStatus, value: networkLabel },
                ].map((metric) => (
                  <div
                    key={metric.label}
                    className="p-4 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl"
                  >
                    <div className="text-xs text-slate-500 dark:text-[#8B98A9]">{metric.label}</div>
                    <div className="mt-1.5 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-[#EEF2F6] truncate">
                      {metric.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* Speed Graph Card */}
              <section className="p-5 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-[#EEF2F6]">
                      {t.dashboard.speedGraphTitle}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-[#8B98A9]">
                      {t.dashboard.speedGraphSubtitle}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void pauseAll()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#C5CFDC] hover:bg-slate-100 dark:hover:bg-[#1A222E] border border-slate-200 dark:border-[#222B38] rounded-lg whitespace-nowrap shrink-0"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      {t.actions.pauseAll}
                    </button>
                    <button
                      type="button"
                      onClick={() => void resumeAll()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#C5CFDC] hover:bg-slate-100 dark:hover:bg-[#1A222E] border border-slate-200 dark:border-[#222B38] rounded-lg whitespace-nowrap shrink-0"
                    >
                      <Play className="w-3.5 h-3.5" />
                      {t.actions.resumeAll}
                    </button>
                  </div>
                </div>
                <SpeedChart samples={snapshot.speedHistory} emptyLabel={t.dashboard.networkIdle} />
              </section>

              {/* Recent Downloads */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-[#EEF2F6]">
                    {t.dashboard.recentDownloads}
                  </h2>
                  <div className="inline-flex items-center gap-1 p-0.5 bg-slate-200/70 dark:bg-[#151C26] rounded-lg">
                    <button
                      type="button"
                      onClick={() => setCompactView(false)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md transition-colors ${!compactView ? 'bg-white dark:bg-[#222B38] text-slate-900 dark:text-[#EEF2F6]' : 'text-slate-600 dark:text-[#8B98A9]'}`}
                    >
                      <Rows3 className="w-3.5 h-3.5" />
                      {t.toolbar.listView}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCompactView(true)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md transition-colors ${compactView ? 'bg-white dark:bg-[#222B38] text-slate-900 dark:text-[#EEF2F6]' : 'text-slate-600 dark:text-[#8B98A9]'}`}
                    >
                      <AlignJustify className="w-3.5 h-3.5" />
                      {t.toolbar.compactView}
                    </button>
                  </div>
                </div>

                {snapshot.downloads.length === 0 ? (
                  <div className="p-8 text-center bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl">
                    <h3 className="text-base font-medium text-slate-900 dark:text-[#EEF2F6]">
                      {t.dashboard.emptyTitle}
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-500 dark:text-[#8B98A9] max-w-lg mx-auto">
                      {t.dashboard.emptyBody}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {snapshot.downloads.slice(0, 8).map((item) => (
                      <DownloadRow
                        key={item.id}
                        item={item}
                        compact={compactView}
                        t={t}
                        onPause={(id) => void pauseDownload(id)}
                        onResume={(id, fresh) => void resumeDownload(id, fresh)}
                        onCancel={(id) => void cancelDownload(id)}
                        onRemove={(id) => void removeDownload(id)}
                        onVerify={(id) => void verifyDownload(id)}
                        onRefreshUrl={refreshDownloadUrl}
                      />
                    ))}
                  </div>
                )}
              </section>

              {/* Built-in Local Verification Test Suite */}
              {scenarios.length > 0 && (
                <section className="p-5 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl space-y-4">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-[#EEF2F6] inline-flex items-center gap-2">
                      <FlaskConical className="w-4 h-4 text-blue-500" />
                      {t.dashboard.localTestTitle}
                    </h2>
                    <p className="mt-1 text-xs text-slate-500 dark:text-[#8B98A9]">
                      {t.dashboard.localTestSubtitle}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                    {scenarios.slice(0, 4).map((sc) => (
                      <div
                        key={sc.id}
                        className="p-3.5 bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="text-xs font-medium text-slate-900 dark:text-[#EEF2F6]">
                            {sc.title}
                          </div>
                          <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-[#7A889A]">
                            {formatBytes(sc.sizeBytes)} · {sc.supportsRange ? 'Range' : 'Single'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void quickRunScenario(sc)}
                          className="w-full py-1.5 px-3 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-600/15 hover:bg-blue-100 dark:hover:bg-blue-600/25 rounded-md transition-colors whitespace-nowrap"
                        >
                          {t.actions.runTest}
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* FILTERED DOWNLOAD LIST VIEWS */}
          {isDownloadListSection && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-semibold text-slate-900 dark:text-[#EEF2F6]">
                  {t.nav[activeNav]}
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | DownloadCategory)}
                    className="px-3 py-1.5 text-xs bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
                  >
                    <option value="ALL">{t.toolbar.allCategories}</option>
                    {(['Documents', 'Videos', 'Music', 'Images', 'Archives', 'Software', 'Other'] as DownloadCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {t.categories[cat]}
                      </option>
                    ))}
                  </select>
                  <div className="inline-flex items-center gap-1 p-0.5 bg-slate-200/70 dark:bg-[#151C26] rounded-lg">
                    <button
                      type="button"
                      onClick={() => setCompactView(false)}
                      className={`px-2.5 py-1 text-xs rounded-md ${!compactView ? 'bg-white dark:bg-[#222B38] text-slate-900 dark:text-[#EEF2F6]' : 'text-slate-600 dark:text-[#8B98A9]'}`}
                    >
                      {t.toolbar.listView}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCompactView(true)}
                      className={`px-2.5 py-1 text-xs rounded-md ${compactView ? 'bg-white dark:bg-[#222B38] text-slate-900 dark:text-[#EEF2F6]' : 'text-slate-600 dark:text-[#8B98A9]'}`}
                    >
                      {t.toolbar.compactView}
                    </button>
                  </div>
                </div>
              </div>

              {filteredDownloads.length === 0 ? (
                <div className="p-10 text-center bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl">
                  <p className="text-sm text-slate-500 dark:text-[#8B98A9]">{t.dashboard.emptyTitle}</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredDownloads.map((item) => (
                    <DownloadRow
                      key={item.id}
                      item={item}
                      compact={compactView}
                      t={t}
                      onPause={(id) => void pauseDownload(id)}
                      onResume={(id, fresh) => void resumeDownload(id, fresh)}
                      onCancel={(id) => void cancelDownload(id)}
                      onRemove={(id) => void removeDownload(id)}
                      onVerify={(id) => void verifyDownload(id)}
                      onRefreshUrl={refreshDownloadUrl}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* QUEUES */}
          {activeNav === 'queues' && (
            <QueueView
              queues={snapshot.queues}
              downloads={snapshot.downloads}
              t={t}
              onCreateQueue={createQueue}
              onUpdateQueue={updateQueue}
            />
          )}

          {/* CATEGORIES */}
          {activeNav === 'categories' && (
            <CategoriesView
              rules={snapshot.categoryRules}
              downloads={snapshot.downloads}
              autoOrganize={snapshot.settings.autoOrganizeByCategory}
              t={t}
              onToggleAutoOrganize={(enabled) => saveSettings({ autoOrganizeByCategory: enabled })}
              onUpdateRule={updateCategoryRule}
            />
          )}

          {/* SECURITY CENTER */}
          {activeNav === 'security' && (
            <SecurityCenterView
              downloads={snapshot.downloads}
              verifications={snapshot.verifications}
              language={snapshot.settings.language}
              t={t}
              onVerify={verifyDownload}
            />
          )}

          {/* SETTINGS */}
          {activeNav === 'settings' && (
            <SettingsView
              settings={snapshot.settings}
              runtimeInfo={snapshot.runtimeInfo}
              t={t}
              onSave={saveSettings}
            />
          )}
        </main>
      </div>

      {/* Drag-and-drop overlay */}
      {dragActive && (
        <div className="fixed inset-0 z-50 pointer-events-none flex items-center justify-center bg-blue-600/15 backdrop-blur-[1px] border-2 border-dashed border-blue-500">
          <div className="px-6 py-3 bg-white dark:bg-[#11161E] border border-blue-500 rounded-xl text-sm font-medium text-slate-900 dark:text-[#EEF2F6]">
            Drop URL to add to MRZ Download Manager
          </div>
        </div>
      )}

      {/* Toast notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 text-xs font-medium rounded-lg border shadow-lg ${
            toast.kind === 'error'
              ? 'bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-200 border-red-200 dark:border-red-900'
              : 'bg-white dark:bg-[#151C26] text-slate-900 dark:text-[#EEF2F6] border-slate-200 dark:border-[#2B3748]'
          }`}
        >
          {toast.message}
        </div>
      )}

      {/* Add Download Modal */}
      <AddDownloadModal
        open={modalOpen}
        initialUrl={modalInitialUrl}
        queues={snapshot.queues}
        defaultConnections={snapshot.settings.defaultConnectionsPerDownload}
        scenarios={scenarios}
        t={t}
        onClose={() => setModalOpen(false)}
        onSubmit={addDownload}
      />
    </div>
  );
}
