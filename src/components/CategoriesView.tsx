import { useState } from 'react';
import { Folder, Plus, Trash2 } from 'lucide-react';
import type { CategoryRule, DownloadItem } from '../types';
import { localizeCategory, type Translations } from '../i18n';
import { formatBytes } from '../utils/format';

interface CategoriesViewProps {
  rules: CategoryRule[];
  downloads: DownloadItem[];
  autoOrganize: boolean;
  language: 'en' | 'tr';
  t: Translations;
  onToggleAutoOrganize: (enabled: boolean) => Promise<void>;
  onCreateRule: (input: { category: string; folderName: string; extensions: string[] }) => Promise<void>;
  onUpdateRule: (id: string, partial: Partial<CategoryRule>) => Promise<void>;
  onDeleteRule: (id: string) => Promise<void>;
}

export function CategoriesView({
  rules,
  downloads,
  autoOrganize,
  language,
  t,
  onToggleAutoOrganize,
  onCreateRule,
  onUpdateRule,
  onDeleteRule,
}: CategoriesViewProps) {
  const isTr = language === 'tr';
  const [name, setName] = useState('');
  const [folder, setFolder] = useState('');
  const [exts, setExts] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await onCreateRule({
      category: name.trim(),
      folderName: folder.trim() || name.trim(),
      extensions: exts
        .split(',')
        .map((s) => s.replace(/^\./, '').trim().toLowerCase())
        .filter(Boolean),
    });
    setName('');
    setFolder('');
    setExts('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-[#EEF2F6]">{t.nav.categories}</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#8B98A9]">
            {isTr
              ? 'Dosyaları uzantı ve MIME türlerine göre kendi klasörlerinize otomatik yerleştirin.'
              : 'Automatically sort downloads into custom folders by file extension and MIME type.'}
          </p>
        </div>
        <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-[#C5CFDC] cursor-pointer px-3.5 py-2 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-lg">
          <input
            type="checkbox"
            checked={autoOrganize}
            onChange={(e) => void onToggleAutoOrganize(e.target.checked)}
            className="w-4 h-4 accent-blue-600"
          />
          {isTr ? 'Otomatik kategori sıralaması' : 'Auto-organize by category'}
        </label>
      </div>

      {/* Add custom category */}
      <form
        onSubmit={handleAdd}
        className="grid grid-cols-1 md:grid-cols-12 gap-3 p-4 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl"
      >
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={isTr ? 'Yeni kategori (ör. 3D Modeller)' : 'Category name (e.g. 3D Models)'}
          className="md:col-span-3 px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
        />
        <input
          type="text"
          value={folder}
          onChange={(e) => setFolder(e.target.value)}
          placeholder={isTr ? 'Klasör adı (ör. 3DModels)' : 'Folder name (e.g. 3DModels)'}
          className="md:col-span-3 px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
        />
        <input
          type="text"
          value={exts}
          onChange={(e) => setExts(e.target.value)}
          placeholder={isTr ? 'Uzantılar: stl, obj, blend' : 'Extensions: stl, obj, blend'}
          className="md:col-span-4 px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
        />
        <button
          type="submit"
          className="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          {t.actions.addCategory}
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {rules.map((rule) => {
          const matching = downloads.filter((d) => d.category === rule.category);
          const totalSize = matching.reduce((acc, d) => acc + (d.totalBytes ?? d.downloadedBytes), 0);

          return (
            <div
              key={rule.id}
              className="p-5 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Folder className="w-4 h-4 text-blue-500 shrink-0" />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-[#EEF2F6] truncate">
                    {localizeCategory(rule.category, language)}
                  </h3>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="checkbox"
                    checked={rule.enabled}
                    onChange={(e) => void onUpdateRule(rule.id, { enabled: e.target.checked })}
                    className="w-4 h-4 accent-blue-600"
                    aria-label={`Toggle ${rule.category}`}
                  />
                  {rule.custom && (
                    <button
                      type="button"
                      onClick={() => void onDeleteRule(rule.id)}
                      className="p-1 text-slate-400 hover:text-red-500 transition-colors"
                      title={t.actions.deleteLabel}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="text-xs text-slate-500 dark:text-[#8B98A9] font-mono tabular-nums">
                Downloads/{rule.folderName} · {matching.length} {isTr ? 'dosya' : 'files'} · {formatBytes(totalSize)}
              </div>

              <div className="grid grid-cols-1 gap-2">
                <input
                  type="text"
                  defaultValue={rule.folderName}
                  onBlur={(e) => {
                    if (e.target.value.trim() && e.target.value.trim() !== rule.folderName) {
                      void onUpdateRule(rule.id, { folderName: e.target.value.trim() });
                    }
                  }}
                  aria-label="Folder name"
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
                />
                {rule.category !== 'Other' && (
                  <input
                    type="text"
                    defaultValue={rule.extensions.join(', ')}
                    onBlur={(e) => {
                      const next = e.target.value
                        .split(',')
                        .map((s) => s.replace(/^\./, '').trim().toLowerCase())
                        .filter(Boolean);
                      void onUpdateRule(rule.id, { extensions: next });
                    }}
                    placeholder="pdf, zip, mp4"
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
