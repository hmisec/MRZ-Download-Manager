import { useState } from 'react';
import { Pause, Play, Plus, Clock } from 'lucide-react';
import type { DownloadItem, QueueProfile } from '../types';
import type { Translations } from '../i18n';

interface QueueViewProps {
  queues: QueueProfile[];
  downloads: DownloadItem[];
  t: Translations;
  onCreateQueue: (name: string, maxConcurrent: number, priorityMode: QueueProfile['priorityMode']) => Promise<void>;
  onUpdateQueue: (id: string, partial: Partial<QueueProfile>) => Promise<void>;
}

export function QueueView({ queues, downloads, t, onCreateQueue, onUpdateQueue }: QueueViewProps) {
  const [name, setName] = useState('');
  const [maxConcurrent, setMaxConcurrent] = useState(2);
  const [priorityMode, setPriorityMode] = useState<QueueProfile['priorityMode']>('fifo');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await onCreateQueue(name.trim(), maxConcurrent, priorityMode);
    setName('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900 dark:text-[#EEF2F6]">{t.queues.title}</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-[#8B98A9]">{t.queues.subtitle}</p>
      </div>

      {/* Create queue bar */}
      <form
        onSubmit={handleCreate}
        className="flex flex-col md:flex-row gap-3 p-4 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl"
      >
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t.queues.newQueuePlaceholder}
          className="flex-1 px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6] placeholder:text-slate-400 dark:placeholder:text-[#5B687A] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
        />
        <select
          value={priorityMode}
          onChange={(e) => setPriorityMode(e.target.value as QueueProfile['priorityMode'])}
          className="px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
        >
          <option value="fifo">{t.queues.fifo}</option>
          <option value="small_first">{t.queues.smallFirst}</option>
          <option value="large_first">{t.queues.largeFirst}</option>
          <option value="manual">{t.queues.manual}</option>
        </select>
        <input
          type="number"
          min={1}
          max={10}
          value={maxConcurrent}
          onChange={(e) => setMaxConcurrent(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
          aria-label={t.queues.maxConcurrent}
          className="w-24 px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          {t.actions.createQueue}
        </button>
      </form>

      {/* Queues list */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {queues.map((queue) => {
          const count = downloads.filter((d) => d.queueId === queue.id).length;
          return (
            <div
              key={queue.id}
              className="p-5 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-[#EEF2F6]">
                    {queue.name}
                  </h3>
                  <div className="mt-1 text-xs text-slate-500 dark:text-[#8B98A9] tabular-nums">
                    <span>{queue.paused ? t.queues.pausedLabel : t.queues.runningLabel}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{count} {t.queues.activeItems}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void onUpdateQueue(queue.id, { paused: !queue.paused })}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    queue.paused
                      ? 'text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-900/60 hover:bg-blue-50 dark:hover:bg-blue-950/30'
                      : 'text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                  }`}
                >
                  {queue.paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  {queue.paused ? t.actions.resume : t.actions.pause}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="block">
                  <span className="text-slate-500 dark:text-[#8B98A9] block mb-1">{t.queues.maxConcurrent}</span>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={queue.maxConcurrent}
                    onChange={(e) =>
                      void onUpdateQueue(queue.id, { maxConcurrent: Math.max(1, Math.min(10, Number(e.target.value) || 1)) })
                    }
                    className="w-full px-3 py-1.5 font-mono tabular-nums bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
                  />
                </label>

                <label className="block">
                  <span className="text-slate-500 dark:text-[#8B98A9] block mb-1">{t.queues.priorityMode}</span>
                  <select
                    value={queue.priorityMode}
                    onChange={(e) =>
                      void onUpdateQueue(queue.id, { priorityMode: e.target.value as QueueProfile['priorityMode'] })
                    }
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
                  >
                    <option value="fifo">{t.queues.fifo}</option>
                    <option value="small_first">{t.queues.smallFirst}</option>
                    <option value="large_first">{t.queues.largeFirst}</option>
                    <option value="manual">{t.queues.manual}</option>
                  </select>
                </label>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-[#222B38] flex flex-wrap items-center justify-between gap-3 text-xs">
                <label className="inline-flex items-center gap-2 text-slate-700 dark:text-[#C5CFDC] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={queue.scheduleEnabled}
                    onChange={(e) => void onUpdateQueue(queue.id, { scheduleEnabled: e.target.checked })}
                    className="w-3.5 h-3.5 accent-blue-600"
                  />
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  {t.queues.scheduleWindow}
                </label>
                {queue.scheduleEnabled && (
                  <div className="flex items-center gap-1.5 font-mono tabular-nums">
                    <input
                      type="time"
                      value={queue.scheduleStart}
                      onChange={(e) => void onUpdateQueue(queue.id, { scheduleStart: e.target.value })}
                      className="px-2 py-1 bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded text-slate-900 dark:text-[#EEF2F6]"
                    />
                    <span className="text-slate-400">–</span>
                    <input
                      type="time"
                      value={queue.scheduleEnd}
                      onChange={(e) => void onUpdateQueue(queue.id, { scheduleEnd: e.target.value })}
                      className="px-2 py-1 bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded text-slate-900 dark:text-[#EEF2F6]"
                    />
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
