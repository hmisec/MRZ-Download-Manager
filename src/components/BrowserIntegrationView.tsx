import { useState } from 'react';
import { Globe, ShieldCheck } from 'lucide-react';
import type { AppSettings } from '../types';
import type { Translations } from '../i18n';

interface BrowserIntegrationViewProps {
  settings: AppSettings;
  language: 'en' | 'tr';
  t: Translations;
  onSave: (partial: Partial<AppSettings>) => Promise<void>;
}

export function BrowserIntegrationView({
  settings,
  language,
  t,
  onSave,
}: BrowserIntegrationViewProps) {
  const isTr = language === 'tr';
  const [extList, setExtList] = useState(settings.browserCapturedExtensions.join(', '));
  const [excluded, setExcluded] = useState(settings.excludedDomains.join(', '));
  const [testPayload, setTestPayload] = useState(
    JSON.stringify({ command: 'add_download', url: 'https://example.com/archive.zip' }, null, 2)
  );
  const [testResult, setTestResult] = useState<{ valid: boolean; message: string } | null>(null);

  const handleSaveLists = async () => {
    await onSave({
      browserCapturedExtensions: extList
        .split(',')
        .map((s) => s.replace(/^\./, '').trim().toLowerCase())
        .filter(Boolean),
      excludedDomains: excluded
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
    });
  };

  const handleValidateMessage = async () => {
    try {
      const parsed = JSON.parse(testPayload);
      const res = await fetch('/api/browser/validate-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      const data = await res.json();
      setTestResult({
        valid: Boolean(data.valid),
        message: data.valid
          ? (isTr ? 'Mesaj Native Messaging güvenlik kurallarından geçti.' : 'Message passed Native Messaging validation.')
          : data.reason || 'Rejected',
      });
    } catch {
      setTestResult({
        valid: false,
        message: isTr ? 'Geçersiz JSON formatı.' : 'Invalid JSON payload.',
      });
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-xl font-semibold text-slate-900 dark:text-[#EEF2F6]">
          {t.nav.browser}
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-[#8B98A9]">
          {isTr
            ? 'Google Chrome, Microsoft Edge ve Mozilla Firefox uzantılarını Native Messaging ile güvenle yapılandırın.'
            : 'Configure Google Chrome, Microsoft Edge, and Mozilla Firefox extensions over validated Native Messaging.'}
        </p>
      </div>

      {/* Browser extension cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { name: 'Google Chrome', spec: 'Manifest V3', path: 'extensions/chromium/' },
          { name: 'Microsoft Edge', spec: 'Manifest V3', path: 'extensions/chromium/' },
          { name: 'Mozilla Firefox', spec: 'WebExtension MV2', path: 'extensions/firefox/' },
        ].map((b) => (
          <div
            key={b.name}
            className="p-4 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl space-y-1.5"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-[#EEF2F6]">
              <Globe className="w-4 h-4 text-blue-500" />
              {b.name}
            </div>
            <div className="text-xs text-slate-500 dark:text-[#8B98A9] font-mono">
              {b.spec} · {b.path}
            </div>
          </div>
        ))}
      </div>

      {/* Interception settings */}
      <div className="p-5 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <label className="inline-flex items-center gap-2 text-slate-700 dark:text-[#C5CFDC] cursor-pointer">
            <input
              type="checkbox"
              checked={settings.browserInterceptionEnabled}
              onChange={(e) => void onSave({ browserInterceptionEnabled: e.target.checked })}
              className="w-4 h-4 accent-blue-600"
            />
            {isTr ? 'Otomatik indirme yakalamayı etkinleştir' : 'Enable download interception'}
          </label>
          <label className="inline-flex items-center gap-2 text-slate-700 dark:text-[#C5CFDC] cursor-pointer">
            <input
              type="checkbox"
              checked={settings.browserConfirmBeforeAdd}
              onChange={(e) => void onSave({ browserConfirmBeforeAdd: e.target.checked })}
              className="w-4 h-4 accent-blue-600"
            />
            {isTr ? 'Bağlantıyı eklemeden önce onay iste' : 'Confirm link before adding'}
          </label>
          <label className="inline-flex items-center gap-2 text-slate-700 dark:text-[#C5CFDC] cursor-pointer sm:col-span-2">
            <input
              type="checkbox"
              checked={settings.browserPreventDuplicateLinks}
              onChange={(e) => void onSave({ browserPreventDuplicateLinks: e.target.checked })}
              className="w-4 h-4 accent-blue-600"
            />
            {isTr ? 'Aynı bağlantının tekrar eklenmesini önle' : 'Prevent duplicate URL submissions'}
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <label className="block">
            <span className="text-slate-500 dark:text-[#8B98A9] block mb-1.5">
              {isTr ? 'Yakalanacak dosya uzantıları' : 'Captured file extensions'}
            </span>
            <input
              type="text"
              value={extList}
              onChange={(e) => setExtList(e.target.value)}
              className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
            />
          </label>
          <label className="block">
            <span className="text-slate-500 dark:text-[#8B98A9] block mb-1.5">
              {isTr ? 'Hariç tutulan alan adları' : 'Excluded domains'}
            </span>
            <input
              type="text"
              value={excluded}
              onChange={(e) => setExcluded(e.target.value)}
              className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
            />
          </label>
        </div>

        <button
          type="button"
          onClick={() => void handleSaveLists()}
          className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors"
        >
          {t.actions.saveSettings}
        </button>
      </div>

      {/* Native Messaging validator test */}
      <div className="p-5 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-[#EEF2F6] inline-flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-blue-500" />
          {isTr ? 'Native Messaging Mesaj Doğrulama Testi' : 'Native Messaging Security Validator'}
        </h3>
        <textarea
          rows={4}
          value={testPayload}
          onChange={(e) => setTestPayload(e.target.value)}
          className="w-full p-3 text-xs font-mono bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
        />
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void handleValidateMessage()}
            className="px-4 py-1.5 text-xs font-medium text-slate-900 dark:text-[#EEF2F6] border border-slate-200 dark:border-[#222B38] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg"
          >
            {isTr ? 'Mesajı Doğrula' : 'Validate Payload'}
          </button>
          {testResult && (
            <span className={`text-xs font-medium ${testResult.valid ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
              {testResult.message}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
