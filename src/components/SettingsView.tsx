import { useState, useEffect } from 'react';
import { Monitor, Globe, Shield, HardDrive } from 'lucide-react';
import type { AppSettings, BandwidthProfileId, LanguageCode, ThemePreference } from '../types';
import type { Translations } from '../i18n';

interface SettingsViewProps {
  settings: AppSettings;
  runtimeInfo: {
    version: string;
    engine: string;
    platform: string;
    storageDir: string;
  };
  t: Translations;
  onSave: (partial: Partial<AppSettings>) => Promise<void>;
}

export function SettingsView({ settings, runtimeInfo, t, onSave }: SettingsViewProps) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [excludedText, setExcludedText] = useState(settings.excludedDomains.join(', '));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(settings);
    setExcludedText(settings.excludedDomains.join(', '));
  }, [settings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const excludedDomains = excludedText
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      await onSave({ ...draft, excludedDomains });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-[#EEF2F6]">{t.settings.title}</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#8B98A9]">{t.settings.subtitle}</p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          {t.actions.saveSettings}
        </button>
      </div>

      {/* Appearance & Language */}
      <section className="p-5 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl space-y-4">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-[#EEF2F6] inline-flex items-center gap-2">
          <Monitor className="w-4 h-4 text-blue-500" />
          {t.settings.appearanceSection}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block text-xs">
            <span className="text-slate-500 dark:text-[#8B98A9] block mb-1.5">{t.settings.themeLabel}</span>
            <select
              value={draft.theme}
              onChange={(e) => {
                const next = e.target.value as ThemePreference;
                setDraft((d) => ({ ...d, theme: next }));
                void onSave({ theme: next });
              }}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
            >
              <option value="dark">{t.settings.themeDark}</option>
              <option value="light">{t.settings.themeLight}</option>
              <option value="system">{t.settings.themeSystem}</option>
            </select>
          </label>
          <label className="block text-xs">
            <span className="text-slate-500 dark:text-[#8B98A9] block mb-1.5">{t.settings.languageLabel}</span>
            <select
              value={draft.language}
              onChange={(e) => {
                const next = e.target.value as LanguageCode;
                setDraft((d) => ({ ...d, language: next }));
                void onSave({ language: next });
              }}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
            >
              <option value="en">English</option>
              <option value="tr">Türkçe</option>
            </select>
          </label>
        </div>
      </section>

      {/* Bandwidth & Connections */}
      <section className="p-5 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl space-y-4">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-[#EEF2F6] inline-flex items-center gap-2">
          <HardDrive className="w-4 h-4 text-blue-500" />
          {t.settings.networkSection}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <label className="block text-xs">
            <span className="text-slate-500 dark:text-[#8B98A9] block mb-1.5">{t.settings.maxSimultaneous}</span>
            <input
              type="number"
              min={1}
              max={10}
              value={draft.maxSimultaneousDownloads}
              onChange={(e) => setDraft((d) => ({ ...d, maxSimultaneousDownloads: Number(e.target.value) || 1 }))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
            />
          </label>
          <label className="block text-xs">
            <span className="text-slate-500 dark:text-[#8B98A9] block mb-1.5">{t.settings.connectionsPerDownload}</span>
            <input
              type="number"
              min={1}
              max={16}
              value={draft.defaultConnectionsPerDownload}
              onChange={(e) => setDraft((d) => ({ ...d, defaultConnectionsPerDownload: Number(e.target.value) || 1 }))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
            />
          </label>
          <label className="block text-xs">
            <span className="text-slate-500 dark:text-[#8B98A9] block mb-1.5">{t.settings.bandwidthProfile}</span>
            <select
              value={draft.bandwidthProfile}
              onChange={(e) => setDraft((d) => ({ ...d, bandwidthProfile: e.target.value as BandwidthProfileId }))}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
            >
              <option value="unrestricted">{t.settings.profileUnrestricted}</option>
              <option value="gaming">{t.settings.profileGaming}</option>
              <option value="streaming">{t.settings.profileStreaming}</option>
              <option value="custom">{t.settings.profileCustom}</option>
            </select>
          </label>
          <label className="block text-xs">
            <span className="text-slate-500 dark:text-[#8B98A9] block mb-1.5">{t.settings.globalSpeedLimit}</span>
            <input
              type="number"
              min={0}
              step={64}
              value={draft.globalSpeedLimitKbps}
              onChange={(e) => setDraft((d) => ({ ...d, globalSpeedLimitKbps: Math.max(0, Number(e.target.value) || 0) }))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
            />
          </label>
          <label className="block text-xs">
            <span className="text-slate-500 dark:text-[#8B98A9] block mb-1.5">{t.settings.perDownloadLimit}</span>
            <input
              type="number"
              min={0}
              step={64}
              value={draft.perDownloadSpeedLimitKbps}
              onChange={(e) => setDraft((d) => ({ ...d, perDownloadSpeedLimitKbps: Math.max(0, Number(e.target.value) || 0) }))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
            />
          </label>
          <label className="block text-xs">
            <span className="text-slate-500 dark:text-[#8B98A9] block mb-1.5">{t.settings.defaultDir}</span>
            <input
              type="text"
              value={draft.defaultDownloadDir}
              onChange={(e) => setDraft((d) => ({ ...d, defaultDownloadDir: e.target.value }))}
              className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
            />
          </label>
        </div>
      </section>

      {/* Recovery & Integrity */}
      <section className="p-5 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl space-y-4">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-[#EEF2F6] inline-flex items-center gap-2">
          <Shield className="w-4 h-4 text-blue-500" />
          {t.settings.recoverySection}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block text-xs">
            <span className="text-slate-500 dark:text-[#8B98A9] block mb-1.5">{t.settings.maxRetries}</span>
            <input
              type="number"
              min={0}
              max={10}
              value={draft.maxRetries}
              onChange={(e) => setDraft((d) => ({ ...d, maxRetries: Number(e.target.value) || 0 }))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
            />
          </label>
          <label className="block text-xs">
            <span className="text-slate-500 dark:text-[#8B98A9] block mb-1.5">{t.settings.retryInterval}</span>
            <input
              type="number"
              min={1}
              max={60}
              value={draft.retryIntervalSeconds}
              onChange={(e) => setDraft((d) => ({ ...d, retryIntervalSeconds: Number(e.target.value) || 1 }))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-sm">
          <label className="inline-flex items-center gap-2 text-slate-700 dark:text-[#C5CFDC] cursor-pointer">
            <input
              type="checkbox"
              checked={draft.autoRetry}
              onChange={(e) => setDraft((d) => ({ ...d, autoRetry: e.target.checked }))}
              className="w-4 h-4 accent-blue-600"
            />
            {t.settings.autoRetry}
          </label>
          <label className="inline-flex items-center gap-2 text-slate-700 dark:text-[#C5CFDC] cursor-pointer">
            <input
              type="checkbox"
              checked={draft.autoResumeOnStartup}
              onChange={(e) => setDraft((d) => ({ ...d, autoResumeOnStartup: e.target.checked }))}
              className="w-4 h-4 accent-blue-600"
            />
            {t.settings.autoResumeStartup}
          </label>
          <label className="inline-flex items-center gap-2 text-slate-700 dark:text-[#C5CFDC] cursor-pointer">
            <input
              type="checkbox"
              checked={draft.clipboardMonitoring}
              onChange={(e) => setDraft((d) => ({ ...d, clipboardMonitoring: e.target.checked }))}
              className="w-4 h-4 accent-blue-600"
            />
            {t.settings.clipboardMonitoring}
          </label>
          <label className="inline-flex items-center gap-2 text-slate-700 dark:text-[#C5CFDC] cursor-pointer">
            <input
              type="checkbox"
              checked={draft.autoOrganizeByCategory}
              onChange={(e) => setDraft((d) => ({ ...d, autoOrganizeByCategory: e.target.checked }))}
              className="w-4 h-4 accent-blue-600"
            />
            {t.settings.autoOrganize}
          </label>
          <label className="inline-flex items-center gap-2 text-slate-700 dark:text-[#C5CFDC] cursor-pointer">
            <input
              type="checkbox"
              checked={draft.autoVerifySha256}
              onChange={(e) => setDraft((d) => ({ ...d, autoVerifySha256: e.target.checked }))}
              className="w-4 h-4 accent-blue-600"
            />
            {t.settings.autoVerify}
          </label>
          <label className="inline-flex items-center gap-2 text-slate-700 dark:text-[#C5CFDC] cursor-pointer">
            <input
              type="checkbox"
              checked={draft.cleanupTempOnCancel}
              onChange={(e) => setDraft((d) => ({ ...d, cleanupTempOnCancel: e.target.checked }))}
              className="w-4 h-4 accent-blue-600"
            />
            {t.settings.cleanupTemp}
          </label>
        </div>
      </section>

      {/* Browser Integration */}
      <section className="p-5 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl space-y-4">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-[#EEF2F6] inline-flex items-center gap-2">
          <Globe className="w-4 h-4 text-blue-500" />
          {t.settings.browserSection}
        </h3>
        <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-[#C5CFDC] cursor-pointer">
          <input
            type="checkbox"
            checked={draft.browserInterceptionEnabled}
            onChange={(e) => setDraft((d) => ({ ...d, browserInterceptionEnabled: e.target.checked }))}
            className="w-4 h-4 accent-blue-600"
          />
          {t.settings.browserInterception}
        </label>
        <label className="block text-xs">
          <span className="text-slate-500 dark:text-[#8B98A9] block mb-1.5">{t.settings.excludedDomains}</span>
          <input
            type="text"
            value={excludedText}
            onChange={(e) => setExcludedText(e.target.value)}
            className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
          />
        </label>
        <p className="text-xs text-slate-500 dark:text-[#8B98A9] leading-relaxed">
          Chrome/Edge MV3 and Firefox WebExtension sources live in <code className="font-mono">/extensions/</code> with Native Messaging host manifests. Extensions fall back to normal browser downloads when the desktop app is closed.
        </p>
      </section>

      {/* Architecture & Runtime honesty note */}
      <section className="p-5 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl space-y-2 text-xs text-slate-600 dark:text-[#98A6B8]">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-[#EEF2F6]">{t.settings.architectureSection}</h3>
        <div className="font-mono tabular-nums space-y-1">
          <div>Version: {runtimeInfo.version} · License: MIT OR Apache-2.0 · Telemetry: Disabled</div>
          <div>Active engine: {runtimeInfo.engine}</div>
          <div>Environment: {runtimeInfo.platform}</div>
        </div>
        <p className="pt-1 leading-relaxed">
          The live preview runs real multi-connection HTTP/HTTPS Range downloads, byte-offset pause/resume, recovery, queues, bandwidth throttling, and SHA-256 verification on the Node.js engine. Native Windows 10/11 Tauri 2 + Rust + SQLite sources are included in <code className="font-mono">/src-tauri/</code> — build locally with <code className="font-mono">cargo tauri build</code>. No unverified auto-updates are executed.
        </p>
      </section>
    </form>
  );
}
