import { useState } from 'react';
import { Download, RotateCcw } from 'lucide-react';
import type { StatisticsSummary } from '../types';
import { localizeCategory, type Translations } from '../i18n';
import { formatBytes, formatSpeed } from '../utils/format';

interface StatsViewProps {
  stats: StatisticsSummary;
  language: 'en' | 'tr';
  t: Translations;
  onReset: () => Promise<void>;
}

export function StatsView({ stats, language, t, onReset }: StatsViewProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const isTr = language === 'tr';

  const maxCatBytes = Math.max(1, ...stats.byCategory.map((c) => c.bytes));

  const cards = [
    { label: isTr ? 'Tamamlanan Dosya' : 'Completed Files', value: String(stats.totalCompletedFiles) },
    { label: isTr ? 'Toplam Veri' : 'Total Volume', value: formatBytes(stats.totalDownloadedBytes) },
    { label: isTr ? 'Günlük (24s)' : 'Daily (24h)', value: formatBytes(stats.dailyBytes) },
    { label: isTr ? 'Haftalık (7g)' : 'Weekly (7d)', value: formatBytes(stats.weeklyBytes) },
    { label: isTr ? 'Aylık (30g)' : 'Monthly (30d)', value: formatBytes(stats.monthlyBytes) },
    { label: isTr ? 'Ortalama Hız' : 'Average Speed', value: formatSpeed(stats.averageSpeedBps) },
    { label: isTr ? 'Maksimum Hız' : 'Peak Speed', value: formatSpeed(stats.peakSpeedBps) },
    { label: isTr ? 'Başarısız / Tekrar' : 'Failed / Retries', value: `${stats.failedCount} / ${stats.retryCount}` },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-[#EEF2F6]">
            {t.nav.stats}
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#8B98A9]">
            {isTr
              ? 'Tüm istatistikler yalnızca yerel depolamada tutulur ve gerçek aktarım olaylarından hesaplanır.'
              : 'All metrics are stored locally and derived strictly from completed, failed, and retried transfer events.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/api/stats/export?format=json"
            download="mrz-statistics.json"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#C5CFDC] border border-slate-200 dark:border-[#222B38] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            {t.actions.exportJson}
          </a>
          <a
            href="/api/stats/export?format=csv"
            download="mrz-statistics.csv"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#C5CFDC] border border-slate-200 dark:border-[#222B38] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            {t.actions.exportCsv}
          </a>
          {confirmReset ? (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2.5 py-1.5 text-xs text-slate-600 dark:text-[#98A6B8] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg"
              >
                {t.actions.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  void onReset();
                  setConfirmReset(false);
                }}
                className="px-3 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-500 rounded-lg"
              >
                {isTr ? 'Sıfırlamayı Onayla' : 'Confirm Reset'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/50 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {t.actions.resetStats}
            </button>
          )}
        </div>
      </div>

      {/* Metrics grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => (
          <div
            key={card.label}
            className="p-4 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl"
          >
            <div className="text-xs text-slate-500 dark:text-[#8B98A9]">{card.label}</div>
            <div className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-[#EEF2F6]">
              {card.value}
            </div>
          </div>
        ))}
      </div>

      {/* Category breakdown */}
      <div className="p-5 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl space-y-4">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-[#EEF2F6]">
          {isTr ? 'Dosya Türlerine Göre Dağılım' : 'Distribution by Category'}
        </h3>
        {stats.byCategory.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-[#8B98A9]">
            {isTr
              ? 'Henüz tamamlanan indirme istatistiği bulunmuyor.'
              : 'No completed download statistics yet.'}
          </p>
        ) : (
          <div className="space-y-3">
            {stats.byCategory.map((row) => {
              const pct = Math.max(2, Math.round((row.bytes / maxCatBytes) * 100));
              return (
                <div key={row.category} className="space-y-1">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="font-medium text-slate-800 dark:text-[#DDE4EE]">
                      {localizeCategory(row.category, language)}
                    </span>
                    <span className="font-mono text-slate-500 dark:text-[#8B98A9]">
                      {row.count} {isTr ? 'dosya' : 'files'} · {formatBytes(row.bytes)}
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 dark:bg-[#1A222E] rounded-full overflow-hidden">
                    <div className="h-full bg-blue-500 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
