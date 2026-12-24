import { Folder } from 'lucide-react';
import type { CategoryRule, DownloadItem } from '../types';
import type { Translations } from '../i18n';
import { formatBytes } from '../utils/format';

interface CategoriesViewProps {
  rules: CategoryRule[];
  downloads: DownloadItem[];
  autoOrganize: boolean;
  t: Translations;
  onToggleAutoOrganize: (enabled: boolean) => Promise<void>;
  onUpdateRule: (id: string, partial: Partial<CategoryRule>) => Promise<void>;
}

export function CategoriesView({
  rules,
  downloads,
  autoOrganize,
  t,
  onToggleAutoOrganize,
  onUpdateRule,
}: CategoriesViewProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-[#EEF2F6]">{t.nav.categories}</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#8B98A9]">
            Automatic category folders are only applied when user-configured rules are enabled.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-[#C5CFDC] cursor-pointer px-3.5 py-2 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-lg">
          <input
            type="checkbox"
            checked={autoOrganize}
            onChange={(e) => void onToggleAutoOrganize(e.target.checked)}
            className="w-4 h-4 accent-blue-600"
          />
          {t.settings.autoOrganize}
        </label>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {rules.map((rule) => {
          const matching = downloads.filter((d) => d.category === rule.category);
          const totalSize = matching.reduce((acc, d) => acc + (d.totalBytes ?? d.downloadedBytes), 0);

          return (
            <div
              key={rule.id}
              className="p-5 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl space-y-3"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Folder className="w-4 h-4 text-blue-500 shrink-0" />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-[#EEF2F6] truncate">
                    {t.categories[rule.category]}
                  </h3>
                </div>
                <input
                  type="checkbox"
                  checked={rule.enabled}
                  onChange={(e) => void onUpdateRule(rule.id, { enabled: e.target.checked })}
                  className="w-4 h-4 accent-blue-600"
                  aria-label={`Toggle ${rule.category}`}
                />
              </div>

              <div className="text-xs text-slate-500 dark:text-[#8B98A9] font-mono tabular-nums">
                Downloads/{rule.folderName} · {matching.length} files · {formatBytes(totalSize)}
              </div>

              {rule.extensions.length > 0 && (
                <div>
                  <span className="block text-[11px] text-slate-500 dark:text-[#7A889A] mb-1">Extensions</span>
                  <input
                    type="text"
                    defaultValue={rule.extensions.join(', ')}
                    onBlur={(e) => {
                      const exts = e.target.value
                        .split(',')
                        .map((s) => s.replace(/^\./, '').trim().toLowerCase())
                        .filter(Boolean);
                      void onUpdateRule(rule.id, { extensions: exts });
                    }}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
