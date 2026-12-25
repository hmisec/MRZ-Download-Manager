import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Download,
  Wand2,
  Layers,
  Clock,
  Folder,
  BarChart3,
  ShieldCheck,
  Globe,
  Puzzle,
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
  AppMode,
  AppSettings,
  CategoryRule,
  DashboardSnapshot,
  DownloadItem,
  DownloadProfile,
  NavSection,
  NetworkProfile,
  QueueProfile,
  TestScenarioInfo,
} from './types';
import { getTranslations, localizeCategory } from './i18n';
import { formatBytes, formatEta, formatSpeed, looksLikeDownloadableUrl } from './utils/format';
import { SpeedChart } from './components/SpeedChart';
import { DownloadRow } from './components/DownloadRow';
import { AddDownloadModal } from './components/AddDownloadModal';
import { SmartToolsView } from './components/SmartToolsView';
import { DownloadDetailsDrawer } from './components/DownloadDetailsDrawer';
import { QueueView } from './components/QueueView';
import { ScheduledView } from './components/ScheduledView';
import { CategoriesView } from './components/CategoriesView';
import { StatsView } from './components/StatsView';
import { SecurityCenterView } from './components/SecurityCenterView';
import { BrowserIntegrationView } from './components/BrowserIntegrationView';
import { PluginsView } from './components/PluginsView';
import { SettingsView } from './components/SettingsView';

const DEFAULT_SNAPSHOT: DashboardSnapshot = {
  downloads: [],
  queues: [],
  profiles: [],
  networkProfiles: [],
  categoryRules: [],
  verifications: [],
  plugins: [],
  statistics: {
    totalCompletedFiles: 0,
    totalDownloadedBytes: 0,
    dailyBytes: 0,
    weeklyBytes: 0,
    monthlyBytes: 0,
    averageSpeedBps: 0,
    peakSpeedBps: 0,
    failedCount: 0,
    retryCount: 0,
    byCategory: [],
  },
  settings: {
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
    browserCapturedExtensions: [],
    excludedDomains: [],
    portableModePreference: false,
    privacyBlockTelemetry: true,
    appMode: 'advanced',
    namingTemplate: '{original}',
    namingPrefix: '',
    namingSuffix: '',
    postDownloadAction: 'verify_and_notify',
    activeNetworkProfileId: 'ethernet',
    smartEngineEnabled: true,
  },
  diskSpace: {
    availableBytes: 0,
    totalBytes: 0,
    usedBytes: 0,
    usedPercent: 0,
    lowSpaceWarning: false,
    path: './data',
  },
  localApi: {
    enabled: false,
    localhostOnly: true,
    rateLimitPerMin: 60,
    hasToken: false,
    accessLogs: [],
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
    version: '0.3.0',
    engine: 'MRZ Smart HTTP Range Engine',
    platform: 'Preview',
    storageDir: './data',
    portableModeActive: false,
  },
};

export default function App() {
  const [snapshot, setSnapshot] = useState<DashboardSnapshot>(DEFAULT_SNAPSHOT);
  const [scenarios, setScenarios] = useState<TestScenarioInfo[]>([]);
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'completed' | 'paused' | 'failed'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [compactView, setCompactView] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalInitialUrl, setModalInitialUrl] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; kind: 'info' | 'error' } | null>(null);
  const [clipboardCandidate, setClipboardCandidate] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [sortBy, setSortBy] = useState<'date' | 'name' | 'size' | 'status' | 'category'>('date');
  const [detailsItemId, setDetailsItemId] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const appMode: AppMode = snapshot.settings.appMode || 'advanced';
  const lang = snapshot.settings.language;
  const t = useMemo(() => getTranslations(lang), [lang]);
  const detailsItem: DownloadItem | null = useMemo(
    () => (detailsItemId ? snapshot.downloads.find((d) => d.id === detailsItemId) || null : null),
    [detailsItemId, snapshot.downloads]
  );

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
    } catch {
      // Transient polling error ignored silently
    }
  }, []);

  useEffect(() => {
    void fetchState();
    fetch('/api/test-scenarios')
      .then((r) => (r.ok ? r.json() : { scenarios: [] }))
      .then((data) => setScenarios(Array.isArray(data.scenarios) ? data.scenarios : []))
      .catch(() => {});
  }, [fetchState]);

  useEffect(() => {
    const hasActive = snapshot.metrics.activeDownloads > 0 || snapshot.metrics.queuedDownloads > 0;
    const interval = setInterval(() => void fetchState(), hasActive ? 600 : 2200);
    return () => clearInterval(interval);
  }, [fetchState, snapshot.metrics.activeDownloads, snapshot.metrics.queuedDownloads]);

  useEffect(() => {
    const pref = snapshot.settings.theme;
    const apply = () => {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      document.documentElement.classList.toggle('dark', pref === 'dark' || (pref === 'system' && prefersDark));
    };
    apply();
    if (pref === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
    return undefined;
  }, [snapshot.settings.theme]);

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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (!isTyping && e.key.toLowerCase() === 'n' && !modalOpen && !detailsItemId) {
        e.preventDefault();
        setModalInitialUrl('');
        setModalOpen(true);
      } else if (e.key === 'Escape') {
        setModalOpen(false);
        setDetailsItemId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, detailsItemId]);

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
  const addDownload = async (payload: Record<string, unknown>) => {
    const res = await fetch('/api/downloads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not add download.');
    await fetchState();
    showToast(`${data.filename}`);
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

  const verifyDownload = async (id: string, expectedChecksum?: string) => {
    const res = await fetch(`/api/downloads/${encodeURIComponent(id)}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ expectedChecksum }),
    });
    if (res.ok) {
      const rec = await res.json();
      await fetchState();
      showToast(t.verification[rec.status as keyof typeof t.verification] || rec.status);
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
    showToast(lang === 'tr' ? 'Bağlantı yenilendi.' : 'Download link refreshed.');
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
      showToast(lang === 'tr' ? 'Ayarlar kaydedildi.' : 'Settings saved.');
    }
  };

  const importSettings = async (json: Record<string, unknown>) => {
    const res = await fetch('/api/settings/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(json),
    });
    if (res.ok) {
      await fetchState();
      showToast(lang === 'tr' ? 'Ayarlar içe aktarıldı.' : 'Settings imported.');
    } else {
      showToast(lang === 'tr' ? 'Geçersiz ayar dosyası.' : 'Invalid settings JSON.', 'error');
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

  const createProfile = async (input: Partial<DownloadProfile>) => {
    await fetch('/api/profiles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    await fetchState();
  };

  const updateProfile = async (id: string, partial: Partial<DownloadProfile>) => {
    await fetch(`/api/profiles/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(partial),
    });
    await fetchState();
  };

  const deleteProfile = async (id: string) => {
    await fetch(`/api/profiles/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await fetchState();
  };

  const applyNetworkProfile = async (id: string) => {
    await fetch(`/api/network-profiles/${encodeURIComponent(id)}/apply`, { method: 'POST' });
    await fetchState();
    showToast(lang === 'tr' ? 'Ağ profili uygulandı.' : 'Network profile applied.');
  };

  const updateNetworkProfile = async (id: string, partial: Partial<NetworkProfile>) => {
    await fetch(`/api/network-profiles/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(partial),
    });
    await fetchState();
  };

  const createCategoryRule = async (input: { category: string; folderName: string; extensions: string[] }) => {
    await fetch('/api/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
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

  const deleteCategoryRule = async (id: string) => {
    await fetch(`/api/categories/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await fetchState();
  };

  const togglePlugin = async (id: string, enabled: boolean) => {
    await fetch(`/api/plugins/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    });
    await fetchState();
  };

  const resetStatistics = async () => {
    await fetch('/api/stats/reset', { method: 'POST' });
    await fetchState();
    showToast(lang === 'tr' ? 'İstatistikler sıfırlandı.' : 'Statistics reset.');
  };

  const filteredDownloads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = snapshot.downloads.filter((item) => {
      if (statusFilter === 'active' && !['Downloading', 'Connecting', 'Recovering', 'Verifying', 'Pending'].includes(item.status)) return false;
      if (statusFilter === 'completed' && item.status !== 'Completed') return false;
      if (statusFilter === 'paused' && !['Paused', 'Interrupted'].includes(item.status)) return false;
      if (statusFilter === 'failed' && !['Failed', 'Cancelled'].includes(item.status)) return false;
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      if (q && !item.filename.toLowerCase().includes(q) && !item.sourceDomain.toLowerCase().includes(q)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.filename.localeCompare(b.filename);
      if (sortBy === 'size') return (b.totalBytes ?? b.downloadedBytes) - (a.totalBytes ?? a.downloadedBytes);
      if (sortBy === 'status') return a.status.localeCompare(b.status);
      if (sortBy === 'category') return a.category.localeCompare(b.category);
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [snapshot.downloads, statusFilter, searchQuery, categoryFilter, sortBy]);

  const allNavItems: { id: NavSection; label: string; Icon: typeof LayoutDashboard; count?: number; minMode?: AppMode }[] = [
    { id: 'dashboard', label: t.nav.dashboard, Icon: LayoutDashboard },
    { id: 'downloads', label: t.nav.downloads, Icon: Download, count: snapshot.downloads.length },
    { id: 'smart', label: t.nav.smart, Icon: Wand2, minMode: 'advanced' },
    { id: 'queues', label: t.nav.queues, Icon: Layers, minMode: 'advanced' },
    { id: 'scheduled', label: t.nav.scheduled, Icon: Clock, minMode: 'advanced' },
    { id: 'categories', label: t.nav.categories, Icon: Folder },
    { id: 'stats', label: t.nav.stats, Icon: BarChart3, minMode: 'advanced' },
    { id: 'security', label: t.nav.security, Icon: ShieldCheck },
    { id: 'browser', label: t.nav.browser, Icon: Globe, minMode: 'advanced' },
    { id: 'plugins', label: t.nav.plugins, Icon: Puzzle, minMode: 'expert' },
    { id: 'settings', label: t.nav.settings, Icon: Settings },
  ];

  const modeRank: Record<AppMode, number> = { basic: 0, advanced: 1, expert: 2 };
  const navItems = allNavItems.filter((item) => !item.minMode || modeRank[appMode] >= modeRank[item.minMode]);

  const networkLabel =
    snapshot.metrics.networkStatus === 'online'
      ? t.dashboard.networkActive
      : snapshot.metrics.networkStatus === 'limited'
        ? t.dashboard.networkLimited
        : t.dashboard.networkIdle;

  const renderSidebar = () => (
    <div className="flex flex-col h-full">
      <div className="px-5 py-5 border-b border-slate-200 dark:border-[#222B38] flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none" className="shrink-0" aria-hidden="true">
            <rect width="28" height="28" rx="7" fill="#2563EB" />
            <path d="M14 7.5V16.5M14 16.5L10.2 12.7M14 16.5L17.8 12.7" stroke="white" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M8.5 20.5H19.5" stroke="white" strokeWidth="2.1" strokeLinecap="round" />
          </svg>
          <span className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-[#EEF2F6] whitespace-nowrap truncate">
            {t.appName}
          </span>
        </div>
        <button type="button" onClick={() => setMobileMenuOpen(false)} className="lg:hidden p-1.5 text-slate-500" aria-label="Close navigation">
          <X className="w-5 h-5" />
        </button>
      </div>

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
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-[#7A889A]">{count}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="px-5 py-4 border-t border-slate-200 dark:border-[#222B38] text-[11px] text-slate-500 dark:text-[#6B798C]">
        {t.freeTagline}
      </div>
    </div>
  );

  return (
    <div
      className="min-h-screen flex bg-[#F6F8FA] dark:bg-[#0B0F14] text-[#0F172A] dark:text-[#EEF2F6]"
      onDragOver={(e) => {
        e.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={handleDrop}
    >
      <aside className="hidden lg:block w-64 shrink-0 bg-white dark:bg-[#0F141B] border-r border-slate-200 dark:border-[#222B38] sticky top-0 h-screen">
        {renderSidebar()}
      </aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-[82vw] bg-white dark:bg-[#0F141B] border-r border-slate-200 dark:border-[#222B38] h-full z-50">
            {renderSidebar()}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 bg-white/95 dark:bg-[#0F141B]/95 backdrop-blur border-b border-slate-200 dark:border-[#222B38] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button type="button" onClick={() => setMobileMenuOpen(true)} className="lg:hidden p-2 text-slate-600 dark:text-[#98A6B8] rounded-lg" aria-label="Open navigation">
              <Menu className="w-5 h-5" />
            </button>
            <div className="relative max-w-md w-full hidden sm:block">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`${t.toolbar.searchPlaceholder} (Ctrl+K)`}
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-100 dark:bg-[#0B0F14] border border-transparent focus:border-blue-500 rounded-lg text-slate-900 dark:text-[#EEF2F6] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-[#151C26] rounded-lg">
              {(['basic', 'advanced', 'expert'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => void saveSettings({ appMode: m })}
                  className={`px-2 py-1 text-[11px] font-medium rounded-md whitespace-nowrap transition-colors ${
                    appMode === m
                      ? 'bg-white dark:bg-[#222B38] text-slate-900 dark:text-[#EEF2F6]'
                      : 'text-slate-500 dark:text-[#8B98A9] hover:text-slate-900 dark:hover:text-[#EEF2F6]'
                  }`}
                >
                  {t.modes[m]}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void saveSettings({ language: lang === 'en' ? 'tr' : 'en' })}
              className="px-2.5 py-1.5 text-xs font-mono font-medium text-slate-700 dark:text-[#C5CFDC] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg whitespace-nowrap shrink-0"
            >
              {lang === 'en' ? 'TR' : 'EN'}
            </button>
            <button
              type="button"
              onClick={() => void saveSettings({ theme: snapshot.settings.theme === 'dark' ? 'light' : 'dark' })}
              className="p-2 text-slate-600 dark:text-[#98A6B8] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg"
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
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              {t.actions.newDownload}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto space-y-6">
          {clipboardCandidate && (
            <div className="p-4 bg-white dark:bg-[#11161E] border border-blue-200 dark:border-blue-900/60 rounded-xl flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-medium text-slate-900 dark:text-[#EEF2F6]">{t.clipboard.detectedTitle}</div>
                <div className="text-xs font-mono text-slate-500 truncate max-w-xl">{clipboardCandidate}</div>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setClipboardCandidate(null)} className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg">
                  {t.actions.ignore}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const u = clipboardCandidate;
                    setClipboardCandidate(null);
                    setModalInitialUrl(u);
                    setModalOpen(true);
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg"
                >
                  {t.actions.downloadNow}
                </button>
              </div>
            </div>
          )}

          {activeNav === 'dashboard' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-7 gap-3">
                {[
                  { label: t.dashboard.currentSpeed, value: formatSpeed(snapshot.metrics.currentSpeedBps) },
                  { label: t.dashboard.totalDownloaded, value: formatBytes(snapshot.metrics.totalDownloadedBytes) },
                  { label: t.dashboard.activeDownloads, value: String(snapshot.metrics.activeDownloads) },
                  { label: t.dashboard.completedDownloads, value: String(snapshot.metrics.completedDownloads) },
                  { label: t.dashboard.remainingTime, value: formatEta(snapshot.metrics.estimatedRemainingSeconds) },
                  { label: t.dashboard.networkStatus, value: networkLabel },
                  {
                    label: t.dashboard.diskSpace,
                    value: snapshot.diskSpace.availableBytes > 0 ? formatBytes(snapshot.diskSpace.availableBytes) : '—',
                    warn: snapshot.diskSpace.lowSpaceWarning,
                  },
                ].map((metric) => (
                  <div key={metric.label} className={`p-3.5 bg-white dark:bg-[#11161E] border rounded-xl ${metric.warn ? 'border-amber-400 dark:border-amber-600' : 'border-slate-200 dark:border-[#222B38]'}`}>
                    <div className="text-[11px] text-slate-500 dark:text-[#8B98A9] truncate">{metric.label}</div>
                    <div className={`mt-1 text-base font-semibold font-mono tabular-nums truncate ${metric.warn ? 'text-amber-600 dark:text-amber-400' : 'text-slate-900 dark:text-[#EEF2F6]'}`}>{metric.value}</div>
                  </div>
                ))}
              </div>

              <section className="p-5 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-[#EEF2F6]">{t.dashboard.speedGraphTitle}</h2>
                    <p className="text-xs text-slate-500 dark:text-[#8B98A9]">{t.dashboard.speedGraphSubtitle}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => void pauseAll()} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#C5CFDC] border border-slate-200 dark:border-[#222B38] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg whitespace-nowrap shrink-0">
                      <Pause className="w-3.5 h-3.5" />
                      {t.actions.pauseAll}
                    </button>
                    <button type="button" onClick={() => void resumeAll()} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#C5CFDC] border border-slate-200 dark:border-[#222B38] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg whitespace-nowrap shrink-0">
                      <Play className="w-3.5 h-3.5" />
                      {t.actions.resumeAll}
                    </button>
                  </div>
                </div>
                <SpeedChart samples={snapshot.speedHistory} emptyLabel={t.dashboard.networkIdle} />
              </section>

              <section className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-[#EEF2F6]">{t.dashboard.recentDownloads}</h2>
                  <div className="inline-flex items-center gap-1 p-0.5 bg-slate-200/70 dark:bg-[#151C26] rounded-lg">
                    <button type="button" onClick={() => setCompactView(false)} className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md ${!compactView ? 'bg-white dark:bg-[#222B38] text-slate-900 dark:text-[#EEF2F6]' : 'text-slate-600 dark:text-[#8B98A9]'}`}>
                      <Rows3 className="w-3.5 h-3.5" />
                      {t.toolbar.listView}
                    </button>
                    <button type="button" onClick={() => setCompactView(true)} className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md ${compactView ? 'bg-white dark:bg-[#222B38] text-slate-900 dark:text-[#EEF2F6]' : 'text-slate-600 dark:text-[#8B98A9]'}`}>
                      <AlignJustify className="w-3.5 h-3.5" />
                      {t.toolbar.compactView}
                    </button>
                  </div>
                </div>

                {snapshot.downloads.length === 0 ? (
                  <div className="p-8 text-center bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl">
                    <h3 className="text-base font-medium text-slate-900 dark:text-[#EEF2F6]">{t.dashboard.emptyTitle}</h3>
                    <p className="mt-1.5 text-sm text-slate-500 dark:text-[#8B98A9] max-w-lg mx-auto">{t.dashboard.emptyBody}</p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {snapshot.downloads.slice(0, 6).map((item) => (
                      <DownloadRow key={item.id} item={item} compact={compactView} language={lang} t={t} onPause={(id) => void pauseDownload(id)} onResume={(id, fresh) => void resumeDownload(id, fresh)} onCancel={(id) => void cancelDownload(id)} onRemove={(id) => void removeDownload(id)} onVerify={(id) => void verifyDownload(id)} onRefreshUrl={refreshDownloadUrl} onViewDetails={(it) => setDetailsItemId(it.id)} />
                    ))}
                  </div>
                )}
              </section>

              {scenarios.length > 0 && (
                <section className="p-5 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl space-y-4">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-[#EEF2F6] inline-flex items-center gap-2">
                      <FlaskConical className="w-4 h-4 text-blue-500" />
                      {t.dashboard.localTestTitle}
                    </h2>
                    <p className="mt-1 text-xs text-slate-500 dark:text-[#8B98A9]">{t.dashboard.localTestSubtitle}</p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                    {scenarios.slice(0, 4).map((sc) => (
                      <div key={sc.id} className="p-3.5 bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg flex flex-col justify-between gap-3">
                        <div>
                          <div className="text-xs font-medium text-slate-900 dark:text-[#EEF2F6]">{sc.title}</div>
                          <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-500">{formatBytes(sc.sizeBytes)} · {sc.supportsRange ? 'Range' : 'Single'}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void addDownload({ url: sc.url, connections: sc.supportsRange ? snapshot.settings.defaultConnectionsPerDownload : 1, expectedSha256: sc.expectedSha256, duplicateAction: 'rename' })}
                          className="w-full py-1.5 px-3 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-600/15 hover:bg-blue-100 dark:hover:bg-blue-600/25 rounded-md"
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

          {activeNav === 'downloads' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-semibold text-slate-900 dark:text-[#EEF2F6]">{t.nav.downloads}</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-[#151C26] rounded-lg">
                    {(['all', 'active', 'completed', 'paused', 'failed'] as const).map((f) => (
                      <button key={f} type="button" onClick={() => setStatusFilter(f)} className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${statusFilter === f ? 'bg-white dark:bg-[#222B38] text-slate-900 dark:text-[#EEF2F6]' : 'text-slate-600 dark:text-[#8B98A9]'}`}>
                        {t.filters[f]}
                      </button>
                    ))}
                  </div>
                  <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="px-3 py-1.5 text-xs bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]">
                    <option value="ALL">{t.toolbar.allCategories}</option>
                    {snapshot.categoryRules.map((rule) => (
                      <option key={rule.id} value={rule.category}>{localizeCategory(rule.category, lang)}</option>
                    ))}
                  </select>
                  <select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} className="px-3 py-1.5 text-xs bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]">
                    <option value="date">{lang === 'tr' ? 'Tarihe göre' : 'Sort: Date'}</option>
                    <option value="name">{lang === 'tr' ? 'Ada göre' : 'Sort: Name'}</option>
                    <option value="size">{lang === 'tr' ? 'Boyuta göre' : 'Sort: Size'}</option>
                    <option value="status">{lang === 'tr' ? 'Duruma göre' : 'Sort: Status'}</option>
                    <option value="category">{lang === 'tr' ? 'Kategoriye göre' : 'Sort: Category'}</option>
                  </select>
                </div>
              </div>

              {filteredDownloads.length === 0 ? (
                <div className="p-10 text-center bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl text-sm text-slate-500">
                  {t.dashboard.emptyTitle}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredDownloads.map((item) => (
                    <DownloadRow key={item.id} item={item} compact={compactView} language={lang} t={t} onPause={(id) => void pauseDownload(id)} onResume={(id, fresh) => void resumeDownload(id, fresh)} onCancel={(id) => void cancelDownload(id)} onRemove={(id) => void removeDownload(id)} onVerify={(id) => void verifyDownload(id)} onRefreshUrl={refreshDownloadUrl} onViewDetails={(it) => setDetailsItemId(it.id)} />
                  ))}
                </div>
              )}
            </div>
          )}

          {activeNav === 'smart' && (
            <SmartToolsView queues={snapshot.queues} language={lang} onRefreshState={fetchState} onNotify={showToast} />
          )}

          {activeNav === 'queues' && (
            <QueueView queues={snapshot.queues} downloads={snapshot.downloads} t={t} onCreateQueue={createQueue} onUpdateQueue={updateQueue} />
          )}

          {activeNav === 'scheduled' && (
            <ScheduledView queues={snapshot.queues} downloads={snapshot.downloads} language={lang} t={t} onUpdateQueue={updateQueue} />
          )}

          {activeNav === 'categories' && (
            <CategoriesView rules={snapshot.categoryRules} downloads={snapshot.downloads} autoOrganize={snapshot.settings.autoOrganizeByCategory} language={lang} t={t} onToggleAutoOrganize={(enabled) => saveSettings({ autoOrganizeByCategory: enabled })} onCreateRule={createCategoryRule} onUpdateRule={updateCategoryRule} onDeleteRule={deleteCategoryRule} />
          )}

          {activeNav === 'stats' && (
            <StatsView stats={snapshot.statistics} language={lang} t={t} onReset={resetStatistics} />
          )}

          {activeNav === 'security' && (
            <SecurityCenterView downloads={snapshot.downloads} verifications={snapshot.verifications} language={lang} t={t} onVerify={verifyDownload} />
          )}

          {activeNav === 'browser' && (
            <BrowserIntegrationView settings={snapshot.settings} language={lang} t={t} onSave={saveSettings} />
          )}

          {activeNav === 'plugins' && (
            <PluginsView plugins={snapshot.plugins} language={lang} t={t} onTogglePlugin={togglePlugin} />
          )}

          {activeNav === 'settings' && (
            <SettingsView
              settings={snapshot.settings}
              profiles={snapshot.profiles}
              networkProfiles={snapshot.networkProfiles}
              localApi={snapshot.localApi}
              runtimeInfo={snapshot.runtimeInfo}
              t={t}
              onSave={saveSettings}
              onImportSettings={importSettings}
              onCreateProfile={createProfile}
              onUpdateProfile={updateProfile}
              onDeleteProfile={deleteProfile}
              onApplyNetworkProfile={applyNetworkProfile}
              onUpdateNetworkProfile={updateNetworkProfile}
              onRefreshState={fetchState}
              onNotify={showToast}
            />
          )}
        </main>
      </div>

      {dragActive && (
        <div className="fixed inset-0 z-50 pointer-events-none flex items-center justify-center bg-blue-600/15 backdrop-blur-[1px] border-2 border-dashed border-blue-500">
          <div className="px-6 py-3 bg-white dark:bg-[#11161E] border border-blue-500 rounded-xl text-sm font-medium">
            {lang === 'tr' ? 'MRZ Download Manager ile indirmek için bağlantıyı bırakın' : 'Drop URL to add to MRZ Download Manager'}
          </div>
        </div>
      )}

      {toast && (
        <div role="status" className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 text-xs font-medium rounded-lg border shadow-lg ${toast.kind === 'error' ? 'bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-200 border-red-200 dark:border-red-900' : 'bg-white dark:bg-[#151C26] text-slate-900 dark:text-[#EEF2F6] border-slate-200 dark:border-[#2B3748]'}`}>
          {toast.message}
        </div>
      )}

      <AddDownloadModal
        open={modalOpen}
        initialUrl={modalInitialUrl}
        queues={snapshot.queues}
        profiles={snapshot.profiles}
        defaultConnections={snapshot.settings.defaultConnectionsPerDownload}
        scenarios={scenarios}
        language={lang}
        t={t}
        onClose={() => setModalOpen(false)}
        onSubmit={addDownload}
      />

      <DownloadDetailsDrawer
        item={detailsItem}
        appMode={appMode}
        language={lang}
        t={t}
        onClose={() => setDetailsItemId(null)}
        onRefreshState={fetchState}
        onNotify={showToast}
      />
    </div>
  );
}
