import { useState, useEffect, useRef } from 'react';
import { Download, Upload, Plus, Trash2, KeyRound, ShieldOff } from 'lucide-react';
import type {
  AppMode,
  AppSettings,
  BandwidthProfileId,
  DownloadProfile,
  LanguageCode,
  LocalApiPublicStatus,
  NetworkProfile,
  PostDownloadAction,
  ThemePreference,
} from '../types';
import type { Translations } from '../i18n';

interface SettingsViewProps {
  settings: AppSettings;
  profiles: DownloadProfile[];
  networkProfiles: NetworkProfile[];
  localApi: LocalApiPublicStatus;
  runtimeInfo: {
    version: string;
    engine: string;
    platform: string;
    storageDir: string;
    portableModeActive: boolean;
  };
  t: Translations;
  onSave: (partial: Partial<AppSettings>) => Promise<void>;
  onImportSettings: (json: Record<string, unknown>) => Promise<void>;
  onCreateProfile: (input: Partial<DownloadProfile>) => Promise<void>;
  onUpdateProfile: (id: string, partial: Partial<DownloadProfile>) => Promise<void>;
  onDeleteProfile: (id: string) => Promise<void>;
  onApplyNetworkProfile: (id: string) => Promise<void>;
  onUpdateNetworkProfile: (id: string, partial: Partial<NetworkProfile>) => Promise<void>;
  onRefreshState: () => Promise<void>;
  onNotify: (msg: string, kind?: 'info' | 'error') => void;
}

type SettingsTab =
  | 'general'
  | 'downloads'
  | 'connections'
  | 'speed'
  | 'browser'
  | 'files'
  | 'security'
  | 'notifications'
  | 'appearance'
  | 'language'
  | 'privacy'
  | 'advanced';

export function SettingsView({
  settings,
  profiles,
  networkProfiles,
  localApi,
  runtimeInfo,
  t,
  onSave,
  onImportSettings,
  onCreateProfile,
  onUpdateProfile,
  onDeleteProfile,
  onApplyNetworkProfile,
  onUpdateNetworkProfile,
  onRefreshState,
  onNotify,
}: SettingsViewProps) {
  const isTr = settings.language === 'tr';
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [newProfName, setNewProfName] = useState('');
  const [saving, setSaving] = useState(false);
  const [onceToken, setOnceToken] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const taskInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const tabs: { id: SettingsTab; label: string }[] = [
    { id: 'general', label: isTr ? 'Genel' : 'General' },
    { id: 'downloads', label: isTr ? 'İndirme & Profiller' : 'Downloads & Profiles' },
    { id: 'connections', label: isTr ? 'Bağlantı' : 'Connections' },
    { id: 'speed', label: isTr ? 'Hız Sınırı' : 'Speed Limit' },
    { id: 'browser', label: isTr ? 'Tarayıcı' : 'Browser' },
    { id: 'files', label: isTr ? 'Dosya Yönetimi' : 'File Management' },
    { id: 'security', label: isTr ? 'Güvenlik' : 'Security' },
    { id: 'notifications', label: isTr ? 'Bildirimler' : 'Notifications' },
    { id: 'appearance', label: isTr ? 'Görünüm' : 'Appearance' },
    { id: 'language', label: isTr ? 'Dil' : 'Language' },
    { id: 'privacy', label: isTr ? 'Gizlilik' : 'Privacy' },
    { id: 'advanced', label: isTr ? 'Gelişmiş & Portable' : 'Advanced & Portable' },
  ];

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(draft);
    } finally {
      setSaving(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      await onImportSettings(parsed);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleImportTasks = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch('/api/tasks/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Task import failed.');
      await onRefreshState();
      onNotify(
        isTr
          ? `${data.imported} görev içe aktarıldı (${data.skipped} atlandı).`
          : `Imported ${data.imported} tasks (${data.skipped} skipped).`
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      if (taskInputRef.current) taskInputRef.current.value = '';
    }
  };

  const namingPreview = (() => {
    const tpl = (draft.namingTemplate || '{original}').trim() || '{original}';
    if (tpl === '{original}') return 'archive.zip';
    const d = new Date();
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const out = tpl
      .replaceAll('{original}', 'archive')
      .replaceAll('{date}', dateStr)
      .replaceAll('{category}', 'Archives')
      .replaceAll('{prefix}', draft.namingPrefix || '')
      .replaceAll('{suffix}', draft.namingSuffix || '')
      .replaceAll('{ext}', 'zip');
    return out.toLowerCase().endsWith('.zip') ? out : `${out}.zip`;
  })();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-[#EEF2F6]">{t.nav.settings}</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#8B98A9]">
            {isTr
              ? 'Tüm ayarlar yerel olarak saklanır. İçe/dışa aktarılabilir.'
              : 'All preferences persist locally and can be exported or imported as JSON.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/api/settings/export"
            download="mrz-settings.json"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#C5CFDC] border border-slate-200 dark:border-[#222B38] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            {t.actions.exportJson}
          </a>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#C5CFDC] border border-slate-200 dark:border-[#222B38] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            {t.actions.importJson}
          </button>
          <input ref={fileInputRef} type="file" accept=".json,application/json" onChange={(e) => void handleImportFile(e)} className="hidden" />
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="px-4 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0"
          >
            {t.actions.saveSettings}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 12-Category sidebar list */}
        <div className="lg:col-span-3 space-y-0.5 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl p-2 h-fit">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`w-full text-left px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap truncate ${
                activeTab === tab.id
                  ? 'bg-blue-50 dark:bg-blue-600/15 text-blue-700 dark:text-blue-300'
                  : 'text-slate-600 dark:text-[#98A6B8] hover:bg-slate-100 dark:hover:bg-[#1A222E]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Panel content */}
        <div className="lg:col-span-9 p-5 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl space-y-5">
          {activeTab === 'general' && (
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#EEF2F6]">
                {isTr ? 'Genel Ayarlar' : 'General Settings'}
              </h3>
              <label className="block text-xs max-w-md">
                <span className="text-slate-500 dark:text-[#8B98A9] block mb-1.5">
                  {isTr ? 'Varsayılan indirme klasörü' : 'Default download folder'}
                </span>
                <input
                  type="text"
                  value={draft.defaultDownloadDir}
                  onChange={(e) => setDraft((d) => ({ ...d, defaultDownloadDir: e.target.value }))}
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
                />
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-[#C5CFDC] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.autoResumeOnStartup}
                  onChange={(e) => setDraft((d) => ({ ...d, autoResumeOnStartup: e.target.checked }))}
                  className="w-4 h-4 accent-blue-600"
                />
                {isTr ? 'Başlangıçta kesilen indirmeleri otomatik sürdür' : 'Auto-resume interrupted downloads on startup'}
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-[#C5CFDC] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.smartEngineEnabled}
                  onChange={(e) => setDraft((d) => ({ ...d, smartEngineEnabled: e.target.checked }))}
                  className="w-4 h-4 accent-blue-600"
                />
                {isTr ? 'MRZ Akıllı Motor (kural tabanlı bağlantı & disk optimizasyonu)' : 'Enable MRZ Smart Engine (rule-based connection & disk optimization)'}
              </label>
              <label className="block text-xs max-w-xs pt-2">
                <span className="text-slate-500 dark:text-[#8B98A9] block mb-1.5">
                  {isTr ? 'Çalışma Modu' : 'Operating Mode'}
                </span>
                <select
                  value={draft.appMode}
                  onChange={(e) => {
                    const next = e.target.value as AppMode;
                    setDraft((d) => ({ ...d, appMode: next }));
                    void onSave({ appMode: next });
                  }}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
                >
                  <option value="basic">{t.modes.basic}</option>
                  <option value="advanced">{t.modes.advanced}</option>
                  <option value="expert">{t.modes.expert}</option>
                </select>
              </label>
            </div>
          )}

          {activeTab === 'downloads' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <label className="block">
                  <span className="text-slate-500 dark:text-[#8B98A9] block mb-1.5">
                    {isTr ? 'En fazla eşzamanlı indirme' : 'Max simultaneous downloads'}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={draft.maxSimultaneousDownloads}
                    onChange={(e) => setDraft((d) => ({ ...d, maxSimultaneousDownloads: Number(e.target.value) || 1 }))}
                    className="w-full px-3 py-2 font-mono tabular-nums bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
                  />
                </label>
                <label className="block">
                  <span className="text-slate-500 dark:text-[#8B98A9] block mb-1.5">
                    {isTr ? 'Varsayılan indirme profili' : 'Default download profile'}
                  </span>
                  <select
                    value={draft.defaultDownloadProfileId}
                    onChange={(e) => setDraft((d) => ({ ...d, defaultDownloadProfileId: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
                  >
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-[#222B38] space-y-3">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-[#EEF2F6]">
                  {isTr ? 'İndirme Profilleri' : 'Download Profiles'}
                </h4>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newProfName}
                    onChange={(e) => setNewProfName(e.target.value)}
                    placeholder={isTr ? 'Yeni profil adı…' : 'New profile name…'}
                    className="flex-1 px-3 py-1.5 text-xs bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newProfName.trim()) return;
                      void onCreateProfile({ name: newProfName.trim(), connections: 6, speedLimitKbps: 0, maxRetries: 4 });
                      setNewProfName('');
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {t.actions.addProfile}
                  </button>
                </div>

                <div className="divide-y divide-slate-200 dark:divide-[#222B38]">
                  {profiles.map((p) => (
                    <div key={p.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 dark:text-[#EEF2F6]">{p.name}</div>
                        <div className="text-slate-500 dark:text-[#8B98A9]">{p.description || 'Custom profile'}</div>
                      </div>
                      <div className="flex items-center gap-2 font-mono tabular-nums">
                        <input
                          type="number"
                          min={1}
                          max={16}
                          defaultValue={p.connections}
                          onBlur={(e) => void onUpdateProfile(p.id, { connections: Number(e.target.value) || 1 })}
                          className="w-16 px-2 py-1 bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded text-slate-900 dark:text-[#EEF2F6]"
                          title="Connections"
                        />
                        <input
                          type="number"
                          min={0}
                          step={64}
                          defaultValue={p.speedLimitKbps}
                          onBlur={(e) => void onUpdateProfile(p.id, { speedLimitKbps: Math.max(0, Number(e.target.value) || 0) })}
                          className="w-20 px-2 py-1 bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded text-slate-900 dark:text-[#EEF2F6]"
                          title="KB/s limit"
                        />
                        {!p.builtIn && (
                          <button type="button" onClick={() => void onDeleteProfile(p.id)} className="p-1 text-slate-400 hover:text-red-500">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'connections' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <label className="block">
                <span className="text-slate-500 dark:text-[#8B98A9] block mb-1.5">{isTr ? 'İndirme başına bağlantı (1–16)' : 'Connections per download (1–16)'}</span>
                <input type="number" min={1} max={16} value={draft.defaultConnectionsPerDownload} onChange={(e) => setDraft((d) => ({ ...d, defaultConnectionsPerDownload: Number(e.target.value) || 1 }))} className="w-full px-3 py-2 font-mono tabular-nums bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]" />
              </label>
              <label className="block">
                <span className="text-slate-500 dark:text-[#8B98A9] block mb-1.5">{isTr ? 'Maksimum yeniden deneme' : 'Max retries'}</span>
                <input type="number" min={0} max={10} value={draft.maxRetries} onChange={(e) => setDraft((d) => ({ ...d, maxRetries: Number(e.target.value) || 0 }))} className="w-full px-3 py-2 font-mono tabular-nums bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]" />
              </label>
              <label className="block">
                <span className="text-slate-500 dark:text-[#8B98A9] block mb-1.5">{isTr ? 'Yeniden deneme taban aralığı (sn)' : 'Retry interval (seconds)'}</span>
                <input type="number" min={1} max={60} value={draft.retryIntervalSeconds} onChange={(e) => setDraft((d) => ({ ...d, retryIntervalSeconds: Number(e.target.value) || 1 }))} className="w-full px-3 py-2 font-mono tabular-nums bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]" />
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-[#C5CFDC] cursor-pointer pt-5">
                <input type="checkbox" checked={draft.autoRetry} onChange={(e) => setDraft((d) => ({ ...d, autoRetry: e.target.checked }))} className="w-4 h-4 accent-blue-600" />
                {isTr ? 'Geçici hatalarda otomatik yeniden dene' : 'Auto-retry transient errors'}
              </label>
            </div>
          )}

          {activeTab === 'speed' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <label className="block">
                  <span className="text-slate-500 dark:text-[#8B98A9] block mb-1.5">{isTr ? 'Bant genişliği profili' : 'Bandwidth profile'}</span>
                  <select value={draft.bandwidthProfile} onChange={(e) => setDraft((d) => ({ ...d, bandwidthProfile: e.target.value as BandwidthProfileId }))} className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]">
                    <option value="unrestricted">{isTr ? 'Sınırsız' : 'Unrestricted'}</option>
                    <option value="gaming">{isTr ? 'Oyun (512 KB/sn)' : 'Gaming (512 KB/s)'}</option>
                    <option value="streaming">{isTr ? 'Akış (2 MB/sn)' : 'Streaming (2 MB/s)'}</option>
                    <option value="custom">{isTr ? 'Özel' : 'Custom'}</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-slate-500 dark:text-[#8B98A9] block mb-1.5">{isTr ? 'Genel sınır (KB/sn, 0=∞)' : 'Global limit (KB/s, 0=∞)'}</span>
                  <input type="number" min={0} step={64} value={draft.globalSpeedLimitKbps} onChange={(e) => setDraft((d) => ({ ...d, globalSpeedLimitKbps: Math.max(0, Number(e.target.value) || 0) }))} className="w-full px-3 py-2 font-mono tabular-nums bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]" />
                </label>
                <label className="block">
                  <span className="text-slate-500 dark:text-[#8B98A9] block mb-1.5">{isTr ? 'İndirme başına (KB/sn)' : 'Per-download (KB/s)'}</span>
                  <input type="number" min={0} step={64} value={draft.perDownloadSpeedLimitKbps} onChange={(e) => setDraft((d) => ({ ...d, perDownloadSpeedLimitKbps: Math.max(0, Number(e.target.value) || 0) }))} className="w-full px-3 py-2 font-mono tabular-nums bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]" />
                </label>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-[#222B38] space-y-3">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-[#EEF2F6]">
                  {isTr ? 'Akıllı Ağ Profilleri (Manuel)' : 'Smart Network Profiles (Manual)'}
                </h4>
                <div className="divide-y divide-slate-200 dark:divide-[#222B38]">
                  {networkProfiles.map((np) => (
                    <div key={np.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-medium text-slate-900 dark:text-[#EEF2F6]">{np.name}</div>
                        <div className="text-[11px] font-mono tabular-nums text-slate-500">
                          {np.maxSpeedKbps === 0 ? 'Unlimited' : `${np.maxSpeedKbps} KB/s`} · {np.maxSimultaneous} tasks · {np.maxConnections} conn
                        </div>
                      </div>
                      <div className="flex items-center gap-2 font-mono tabular-nums">
                        <input
                          type="number"
                          min={0}
                          step={128}
                          defaultValue={np.maxSpeedKbps}
                          onBlur={(e) => void onUpdateNetworkProfile(np.id, { maxSpeedKbps: Math.max(0, Number(e.target.value) || 0) })}
                          className="w-20 px-2 py-1 bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded text-slate-900 dark:text-[#EEF2F6]"
                          title="Max KB/s"
                        />
                        <button
                          type="button"
                          onClick={() => void onApplyNetworkProfile(np.id)}
                          className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                            settings.activeNetworkProfileId === np.id
                              ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300'
                              : 'text-blue-600 dark:text-blue-400 border border-slate-200 dark:border-[#222B38] hover:bg-slate-100 dark:hover:bg-[#1A222E]'
                          }`}
                        >
                          {settings.activeNetworkProfileId === np.id ? (isTr ? 'Aktif' : 'Active') : t.actions.apply}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'browser' && (
            <div className="space-y-3 text-sm">
              <label className="inline-flex items-center gap-2 text-slate-700 dark:text-[#C5CFDC] cursor-pointer">
                <input type="checkbox" checked={draft.browserInterceptionEnabled} onChange={(e) => setDraft((d) => ({ ...d, browserInterceptionEnabled: e.target.checked }))} className="w-4 h-4 accent-blue-600" />
                {isTr ? 'Native Messaging indirme yakalamayı etkinleştir' : 'Enable Native Messaging interception'}
              </label>
              <p className="text-xs text-slate-500 dark:text-[#8B98A9]">
                {isTr ? 'Ayrıntılı uzantı kurulumu ve mesaj doğrulama aracı için sol menüden Tarayıcı Entegrasyonu bölümünü açın.' : 'Open Browser Integration from the left sidebar for extension setup and the Native Messaging validator.'}
              </p>
            </div>
          )}

          {activeTab === 'files' && (
            <div className="space-y-4 text-sm">
              <label className="flex items-center gap-2 text-slate-700 dark:text-[#C5CFDC] cursor-pointer">
                <input type="checkbox" checked={draft.autoOrganizeByCategory} onChange={(e) => setDraft((d) => ({ ...d, autoOrganizeByCategory: e.target.checked }))} className="w-4 h-4 accent-blue-600" />
                {isTr ? 'Dosyaları kategori klasörlerine otomatik ayır' : 'Sort files automatically into category folders'}
              </label>
              <label className="flex items-center gap-2 text-slate-700 dark:text-[#C5CFDC] cursor-pointer">
                <input type="checkbox" checked={draft.cleanupTempOnCancel} onChange={(e) => setDraft((d) => ({ ...d, cleanupTempOnCancel: e.target.checked }))} className="w-4 h-4 accent-blue-600" />
                {isTr ? 'İptal edildiğinde geçici parça dosyalarını sil' : 'Delete temporary segment files when cancelled'}
              </label>

              <div className="pt-4 border-t border-slate-200 dark:border-[#222B38] space-y-3 text-xs">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-[#EEF2F6]">
                  {isTr ? 'Dosya Adlandırma Şablonu' : 'File Naming Template'}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="block sm:col-span-3">
                    <span className="text-slate-500 dark:text-[#8B98A9] block mb-1">
                      {'{original} {date} {category} {prefix} {suffix} {ext}'}
                    </span>
                    <input
                      type="text"
                      value={draft.namingTemplate}
                      onChange={(e) => setDraft((d) => ({ ...d, namingTemplate: e.target.value }))}
                      className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-slate-500 dark:text-[#8B98A9] block mb-1">{isTr ? 'Ön ek' : 'Prefix'}</span>
                    <input type="text" value={draft.namingPrefix} onChange={(e) => setDraft((d) => ({ ...d, namingPrefix: e.target.value }))} className="w-full px-3 py-1.5 font-mono bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]" />
                  </label>
                  <label className="block">
                    <span className="text-slate-500 dark:text-[#8B98A9] block mb-1">{isTr ? 'Son ek' : 'Suffix'}</span>
                    <input type="text" value={draft.namingSuffix} onChange={(e) => setDraft((d) => ({ ...d, namingSuffix: e.target.value }))} className="w-full px-3 py-1.5 font-mono bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]" />
                  </label>
                  <label className="block">
                    <span className="text-slate-500 dark:text-[#8B98A9] block mb-1">{isTr ? 'İndirme Sonrası' : 'Post-Download Action'}</span>
                    <select value={draft.postDownloadAction} onChange={(e) => setDraft((d) => ({ ...d, postDownloadAction: e.target.value as PostDownloadAction }))} className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]">
                      <option value="none">{isTr ? 'Hiçbiri' : 'None'}</option>
                      <option value="notify">{isTr ? 'Bildir' : 'Notify'}</option>
                      <option value="verify_and_notify">{isTr ? 'Doğrula ve Bildir' : 'Verify & Notify'}</option>
                      <option value="move_category">{isTr ? 'Kategoriye Taşı' : 'Move to Category'}</option>
                    </select>
                  </label>
                </div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-[#8B98A9]">
                  {isTr ? 'Önizleme' : 'Preview'}: <span className="text-slate-800 dark:text-[#C5CFDC]">{namingPreview}</span>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'security' && (
            <div className="space-y-3 text-sm">
              <label className="flex items-center gap-2 text-slate-700 dark:text-[#C5CFDC] cursor-pointer">
                <input type="checkbox" checked={draft.autoVerifySha256} onChange={(e) => setDraft((d) => ({ ...d, autoVerifySha256: e.target.checked }))} className="w-4 h-4 accent-blue-600" />
                {isTr ? 'İndirme sonrası otomatik SHA-256 hesapla' : 'Automatically calculate SHA-256 on completion'}
              </label>
              <label className="flex items-center gap-2 text-slate-700 dark:text-[#C5CFDC] cursor-pointer">
                <input type="checkbox" checked={draft.autoVerifySha512} onChange={(e) => setDraft((d) => ({ ...d, autoVerifySha512: e.target.checked }))} className="w-4 h-4 accent-blue-600" />
                {isTr ? 'İndirme sonrası otomatik SHA-512 hesapla' : 'Automatically calculate SHA-512 on completion'}
              </label>
              <p className="text-xs text-slate-500 dark:text-[#8B98A9]">
                {isTr ? 'İndirilen dosyalar asla otomatik çalıştırılmaz ve TLS sertifika doğrulaması kapatılmaz.' : 'Downloaded files are never executed automatically, and TLS certificate verification is always enforced.'}
              </p>
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="space-y-3 text-sm">
              <label className="flex items-center gap-2 text-slate-700 dark:text-[#C5CFDC] cursor-pointer">
                <input type="checkbox" checked={draft.notificationsEnabled} onChange={(e) => setDraft((d) => ({ ...d, notificationsEnabled: e.target.checked }))} className="w-4 h-4 accent-blue-600" />
                {isTr ? 'Uygulama içi durum bildirimlerini göster' : 'Show in-app status notifications'}
              </label>
              <label className="flex items-center gap-2 text-slate-700 dark:text-[#C5CFDC] cursor-pointer">
                <input type="checkbox" checked={draft.clipboardMonitoring} onChange={(e) => setDraft((d) => ({ ...d, clipboardMonitoring: e.target.checked }))} className="w-4 h-4 accent-blue-600" />
                {isTr ? 'İndirilebilir bağlantı yapıştırıldığında onay iste' : 'Prompt when a downloadable URL is pasted'}
              </label>
            </div>
          )}

          {activeTab === 'appearance' && (
            <label className="block text-xs max-w-xs">
              <span className="text-slate-500 dark:text-[#8B98A9] block mb-1.5">{isTr ? 'Tema' : 'Theme'}</span>
              <select
                value={draft.theme}
                onChange={(e) => {
                  const next = e.target.value as ThemePreference;
                  setDraft((d) => ({ ...d, theme: next }));
                  void onSave({ theme: next });
                }}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
              >
                <option value="dark">{isTr ? 'Koyu' : 'Dark'}</option>
                <option value="light">{isTr ? 'Açık' : 'Light'}</option>
                <option value="system">{isTr ? 'Sistem' : 'System'}</option>
              </select>
            </label>
          )}

          {activeTab === 'language' && (
            <label className="block text-xs max-w-xs">
              <span className="text-slate-500 dark:text-[#8B98A9] block mb-1.5">{isTr ? 'Arayüz Dili' : 'Interface Language'}</span>
              <select
                value={draft.language}
                onChange={(e) => {
                  const next = e.target.value as LanguageCode;
                  setDraft((d) => ({ ...d, language: next }));
                  void onSave({ language: next });
                }}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
              >
                <option value="tr">Türkçe</option>
                <option value="en">English</option>
              </select>
            </label>
          )}

          {activeTab === 'privacy' && (
            <div className="space-y-2 text-xs text-slate-600 dark:text-[#98A6B8] leading-relaxed">
              <p className="font-semibold text-slate-900 dark:text-[#EEF2F6]">
                {isTr ? 'Sıfır Telemetri Taahhüdü' : 'Zero Telemetry Guarantee'}
              </p>
              <p>
                {isTr
                  ? 'MRZ Download Manager hiçbir reklam SDK\'sı, kullanıcı takibi, analiz servisi veya zorunlu bulut hesabı içermez. Tüm indirme geçmişi ve özet kayıtları yalnızca yerel cihazınızda saklanır.'
                  : 'MRZ Download Manager contains zero ad SDKs, zero analytics, zero tracking, and zero mandatory cloud accounts. All history and checksum records stay strictly local.'}
              </p>
            </div>
          )}

          {activeTab === 'advanced' && (
            <div className="space-y-5 text-xs text-slate-600 dark:text-[#98A6B8] leading-relaxed">
              <div className="font-mono tabular-nums space-y-1">
                <div>MRZ Download Manager v{runtimeInfo.version} · License: MIT OR Apache-2.0</div>
                <div>Engine: {runtimeInfo.engine}</div>
                <div>Environment: {runtimeInfo.platform}</div>
                <div>Portable marker detected: {runtimeInfo.portableModeActive ? 'Yes (portable.marker)' : 'No (standard mode)'}</div>
              </div>

              {/* JSON Task Import / Export */}
              <div className="pt-4 border-t border-slate-200 dark:border-[#222B38] space-y-2">
                <div className="font-semibold text-slate-900 dark:text-[#EEF2F6]">
                  {isTr ? 'Görev Listesi Dışa / İçe Aktarma (JSON)' : 'Task List Export / Import (JSON)'}
                </div>
                <p>
                  {isTr
                    ? 'Kimlik bilgileri, çerezler ve token\'lar güvenlik nedeniyle varsayılan olarak hariç tutulur.'
                    : 'Credentials, cookies, and auth tokens are stripped from exported JSON tasks by default.'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <a href="/api/tasks/export" download="mrz-tasks.json" className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#C5CFDC] border border-slate-200 dark:border-[#222B38] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg">
                    <Download className="w-3.5 h-3.5" />
                    {isTr ? 'Görevleri Dışa Aktar' : 'Export Tasks JSON'}
                  </a>
                  <button type="button" onClick={() => taskInputRef.current?.click()} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#C5CFDC] border border-slate-200 dark:border-[#222B38] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg">
                    <Upload className="w-3.5 h-3.5" />
                    {isTr ? 'Görevleri İçe Aktar' : 'Import Tasks JSON'}
                  </button>
                  <input ref={taskInputRef} type="file" accept=".json,application/json" onChange={(e) => void handleImportTasks(e)} className="hidden" />
                </div>
              </div>

              {/* Local Control API */}
              <div className="pt-4 border-t border-slate-200 dark:border-[#222B38] space-y-3">
                <div className="font-semibold text-slate-900 dark:text-[#EEF2F6]">
                  {isTr ? 'Yerel Kontrol API (Varsayılan Olarak Kapalı · Yalnızca Localhost)' : 'Local Control API (Disabled by Default · Localhost Only)'}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch('/api/local-api/configure', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ enabled: !localApi.enabled }),
                      });
                      await onRefreshState();
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg ${localApi.enabled ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300' : 'text-slate-700 dark:text-[#C5CFDC] border border-slate-200 dark:border-[#222B38]'}`}
                  >
                    {localApi.enabled ? (isTr ? 'API Etkin' : 'API Enabled') : (isTr ? 'API Devre Dışı' : 'API Disabled')}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await fetch('/api/local-api/rotate-token', { method: 'POST' });
                      const data = await res.json();
                      if (data.token) setOnceToken(data.token);
                      await onRefreshState();
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 border border-slate-200 dark:border-[#222B38] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    {isTr ? 'Token Oluştur / Yenile' : 'Generate / Rotate Token'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch('/api/local-api/revoke', { method: 'POST' });
                      setOnceToken(null);
                      await onRefreshState();
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 border border-slate-200 dark:border-[#222B38] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg"
                  >
                    <ShieldOff className="w-3.5 h-3.5" />
                    {isTr ? 'İptal Et' : 'Revoke'}
                  </button>
                </div>
                {onceToken && (
                  <div className="p-2.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-lg font-mono text-[11px] break-all text-amber-800 dark:text-amber-200">
                    {isTr ? 'Bu token yalnızca bir kez gösterilir:' : 'Copy now — shown once (only SHA-256 hash is stored):'} {onceToken}
                  </div>
                )}
                <div className="text-[11px] font-mono tabular-nums text-slate-500">
                  Endpoints: /api/local-control/v1/status · /api/local-control/v1/downloads · Rate limit: {localApi.rateLimitPerMin}/min · Token: {localApi.hasToken ? 'Set' : 'None'}
                </div>
                {localApi.accessLogs.length > 0 && (
                  <div className="max-h-32 overflow-y-auto border border-slate-200 dark:border-[#222B38] rounded-lg divide-y divide-slate-200 dark:divide-[#222B38] font-mono text-[11px]">
                    {localApi.accessLogs.slice(0, 8).map((log) => (
                      <div key={log.id} className="px-2.5 py-1 flex items-center justify-between gap-2">
                        <span>{log.method} {log.path}</span>
                        <span>HTTP {log.statusCode} · {log.ip}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-[#222B38] space-y-1.5">
                <div className="font-semibold text-slate-900 dark:text-[#EEF2F6]">
                  {isTr ? 'Windows Taşınabilir Mod (Portable Mode)' : 'Windows Portable Mode'}
                </div>
                <p>
                  {isTr
                    ? 'Uygulama klasörüne boş bir portable.marker dosyası eklendiğinde tüm SQLite verileri ve ayarlar kayıt defteri (registry) kullanılmadan ./data/ klasöründe saklanır.'
                    : 'Placing an empty portable.marker file beside the Windows executable stores all SQLite state and settings inside ./data/ with no registry writes.'}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
