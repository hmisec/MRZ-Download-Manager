import { useState } from 'react';
import { Puzzle, ShieldAlert, CheckCircle2 } from 'lucide-react';
import type { PluginEntry } from '../types';
import type { Translations } from '../i18n';

interface PluginsViewProps {
  plugins: PluginEntry[];
  language: 'en' | 'tr';
  t: Translations;
  onTogglePlugin: (id: string, enabled: boolean) => Promise<void>;
}

export function PluginsView({ plugins, language, t, onTogglePlugin }: PluginsViewProps) {
  const [confirmEnableId, setConfirmEnableId] = useState<string | null>(null);
  const isTr = language === 'tr';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900 dark:text-[#EEF2F6]">
          {t.nav.plugins}
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-[#8B98A9]">
          {isTr
            ? 'Topluluk eklentileri varsayılan olarak kapalıdır ve açık kullanıcı onayı olmadan çalıştırılmaz.'
            : 'Community plugin manifests are disabled by default and never execute without explicit approval.'}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {plugins.map((plugin) => (
          <div
            key={plugin.id}
            className="p-5 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-[#EEF2F6] inline-flex items-center gap-2">
                  <Puzzle className="w-4 h-4 text-blue-500 shrink-0" />
                  {plugin.name}
                </h3>
                <div className="mt-0.5 text-xs text-slate-500 dark:text-[#8B98A9] font-mono">
                  v{plugin.version} · {plugin.author}
                </div>
              </div>

              {plugin.enabled ? (
                <button
                  type="button"
                  onClick={() => void onTogglePlugin(plugin.id, false)}
                  className="px-3 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-900/60 hover:bg-amber-50 dark:hover:bg-amber-950/30 rounded-lg whitespace-nowrap shrink-0"
                >
                  {t.actions.disable}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmEnableId(plugin.id)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#C5CFDC] border border-slate-200 dark:border-[#222B38] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg whitespace-nowrap shrink-0"
                >
                  {t.actions.enable}
                </button>
              )}
            </div>

            <p className="text-xs text-slate-600 dark:text-[#98A6B8] leading-relaxed">
              {plugin.description}
            </p>

            <div className="text-xs text-slate-500 dark:text-[#8B98A9] space-y-1">
              <div className="font-mono break-all">
                {isTr ? 'Kaynak:' : 'Source:'} {plugin.source}
              </div>
              <div className="inline-flex items-center gap-1.5">
                {plugin.signatureStatus === 'verified' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
                )}
                <span>
                  {isTr ? 'İmza:' : 'Signature:'} {plugin.signatureStatus}
                </span>
              </div>
              <div className="font-mono">
                {isTr ? 'İzinler:' : 'Permissions:'} {plugin.permissions.join(', ')}
              </div>
            </div>

            {confirmEnableId === plugin.id && (
              <div className="pt-3 border-t border-slate-200 dark:border-[#222B38] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-amber-700 dark:text-amber-400">
                  {isTr
                    ? 'İmzasız/yerel manifest izinlerini onaylıyor musunuz?'
                    : 'Approve declared read-only permissions for this plugin?'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmEnableId(null)}
                    className="px-2.5 py-1 text-slate-600 dark:text-[#98A6B8] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded"
                  >
                    {t.actions.cancel}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void onTogglePlugin(plugin.id, true);
                      setConfirmEnableId(null);
                    }}
                    className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded"
                  >
                    {isTr ? 'Onayla ve Etkinleştir' : 'Approve & Enable'}
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
