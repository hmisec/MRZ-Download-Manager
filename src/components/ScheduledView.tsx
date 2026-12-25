import { useState } from 'react';
import { Clock, Power, Play, Pause, Info } from 'lucide-react';
import type { DownloadItem, QueueProfile } from '../types';
import type { Translations } from '../i18n';

interface ScheduledViewProps {
  queues: QueueProfile[];
  downloads: DownloadItem[];
  language: 'en' | 'tr';
  t: Translations;
  onUpdateQueue: (id: string, partial: Partial<QueueProfile>) => Promise<void>;
}

export function ScheduledView({ queues, downloads, language, t, onUpdateQueue }: ScheduledViewProps) {
  const [confirmShutdownQueueId, setConfirmShutdownQueueId] = useState<string | null>(null);
  const isTr = language === 'tr';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900 dark:text-[#EEF2F6]">
          {t.nav.scheduled}
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-[#8B98A9]">
          {isTr
            ? 'İndirmelerin belirli saat aralıklarında otomatik başlamasını ve durdurulmasını yapılandırın.'
            : 'Configure start and stop time windows so queued downloads run on your schedule.'}
        </p>
      </div>

      <div className="p-4 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl flex items-start gap-3">
        <Info className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />
        <p className="text-xs leading-relaxed text-slate-600 dark:text-[#98A6B8]">
          {isTr
            ? 'Zaman penceresi dışında bekleyen kuyruk indirmeleri otomatik olarak bekletilir. Tamamlandığında bilgisayarı kapatma tercihi yalnızca yerel Windows Tauri masaüstü sürümünde ve açık kullanıcı onayıyla çalışır.'
            : 'Queued downloads stay paused outside their active schedule window. Post-completion computer shutdown runs only in the native Windows Tauri desktop build after explicit confirmation.'}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {queues.map((q) => {
          const queuedItems = downloads.filter((d) => d.queueId === q.id && d.status === 'Pending').length;
          return (
            <div
              key={q.id}
              className="p-5 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-[#EEF2F6] inline-flex items-center gap-2">
                    <Clock className="w-4 h-4 text-blue-500" />
                    {q.name}
                  </h3>
                  <div className="mt-1 text-xs text-slate-500 dark:text-[#8B98A9] font-mono tabular-nums">
                    {q.scheduleEnabled ? `${q.scheduleStart} – ${q.scheduleEnd}` : (isTr ? 'Zamanlama kapalı' : 'Always active')} · {queuedItems} {isTr ? 'bekleyen' : 'pending'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void onUpdateQueue(q.id, { paused: !q.paused })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#C5CFDC] border border-slate-200 dark:border-[#222B38] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg whitespace-nowrap shrink-0"
                >
                  {q.paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  {q.paused ? t.actions.resume : t.actions.pause}
                </button>
              </div>

              <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-[#C5CFDC] cursor-pointer">
                <input
                  type="checkbox"
                  checked={q.scheduleEnabled}
                  onChange={(e) => void onUpdateQueue(q.id, { scheduleEnabled: e.target.checked })}
                  className="w-4 h-4 accent-blue-600"
                />
                {isTr ? 'Zaman penceresini etkinleştir' : 'Enable schedule window'}
              </label>

              <div className="grid grid-cols-2 gap-3 text-xs font-mono tabular-nums">
                <label className="block">
                  <span className="text-slate-500 dark:text-[#8B98A9] block mb-1">
                    {isTr ? 'Başlangıç Saati' : 'Start Time'}
                  </span>
                  <input
                    type="time"
                    value={q.scheduleStart}
                    disabled={!q.scheduleEnabled}
                    onChange={(e) => void onUpdateQueue(q.id, { scheduleStart: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6] disabled:opacity-50"
                  />
                </label>
                <label className="block">
                  <span className="text-slate-500 dark:text-[#8B98A9] block mb-1">
                    {isTr ? 'Durdurma Saati' : 'Stop Time'}
                  </span>
                  <input
                    type="time"
                    value={q.scheduleEnd}
                    disabled={!q.scheduleEnabled}
                    onChange={(e) => void onUpdateQueue(q.id, { scheduleEnd: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6] disabled:opacity-50"
                  />
                </label>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-[#222B38]">
                {confirmShutdownQueueId === q.id ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-amber-700 dark:text-amber-400">
                      {isTr
                        ? 'Kuyruk bittiğinde kapatma işaretini onaylıyor musunuz?'
                        : 'Confirm saving shutdown-after-complete preference?'}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmShutdownQueueId(null)}
                        className="px-2.5 py-1 text-slate-600 dark:text-[#98A6B8] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded"
                      >
                        {t.actions.cancel}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void onUpdateQueue(q.id, { shutdownAfterComplete: true });
                          setConfirmShutdownQueueId(null);
                        }}
                        className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded"
                      >
                        {isTr ? 'Onayla' : 'Confirm'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (q.shutdownAfterComplete) {
                        void onUpdateQueue(q.id, { shutdownAfterComplete: false });
                      } else {
                        setConfirmShutdownQueueId(q.id);
                      }
                    }}
                    className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-[#98A6B8] hover:text-slate-900 dark:hover:text-[#EEF2F6]"
                  >
                    <Power className={`w-3.5 h-3.5 ${q.shutdownAfterComplete ? 'text-amber-500' : ''}`} />
                    <span>
                      {q.shutdownAfterComplete
                        ? (isTr ? 'Tamamlandığında kapat: Etkin (İptal etmek için tıkla)' : 'Shutdown after complete: Enabled (click to disable)')
                        : t.queues.shutdownOption}
                    </span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
