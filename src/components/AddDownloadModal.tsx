import { useState } from 'react';
import { X, Link2, ShieldCheck, FlaskConical, Play } from 'lucide-react';
import type { QueueProfile, TestScenarioInfo } from '../types';
import type { Translations } from '../i18n';
import { formatBytes } from '../utils/format';

interface AddDownloadModalProps {
  open: boolean;
  initialUrl?: string;
  queues: QueueProfile[];
  defaultConnections: number;
  scenarios: TestScenarioInfo[];
  t: Translations;
  onClose: () => void;
  onSubmit: (payload: {
    url: string;
    filename?: string;
    connections: number;
    queueId: string;
    priority: 'high' | 'normal' | 'low';
    expectedSha256?: string;
    perDownloadSpeedLimitKbps?: number;
    startImmediately: boolean;
  }) => Promise<void>;
}

export function AddDownloadModal({
  open,
  initialUrl = '',
  queues,
  defaultConnections,
  scenarios,
  t,
  onClose,
  onSubmit,
}: AddDownloadModalProps) {
  const [tab, setTab] = useState<'url' | 'tests'>(initialUrl ? 'url' : 'url');
  const [url, setUrl] = useState(initialUrl);
  const [filename, setFilename] = useState('');
  const [connections, setConnections] = useState(defaultConnections);
  const [queueId, setQueueId] = useState('default');
  const [priority, setPriority] = useState<'high' | 'normal' | 'low'>('normal');
  const [expectedSha256, setExpectedSha256] = useState('');
  const [speedLimit, setSpeedLimit] = useState(0);
  const [startImmediately, setStartImmediately] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!url.trim()) {
      setError('Please enter a valid HTTP or HTTPS download URL.');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({
        url: url.trim(),
        filename: filename.trim() || undefined,
        connections,
        queueId,
        priority,
        expectedSha256: expectedSha256.trim() || undefined,
        perDownloadSpeedLimitKbps: speedLimit,
        startImmediately,
      });
      setUrl('');
      setFilename('');
      setExpectedSha256('');
      setSpeedLimit(0);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRunScenario = async (scenario: TestScenarioInfo) => {
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit({
        url: scenario.url,
        connections: scenario.supportsRange ? defaultConnections : 1,
        queueId: 'default',
        priority: 'normal',
        expectedSha256: scenario.expectedSha256,
        startImmediately: true,
      });
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mrz-add-dialog-title"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-200 dark:border-[#222B38]">
          <div>
            <h2 id="mrz-add-dialog-title" className="text-lg font-semibold text-slate-900 dark:text-[#EEF2F6]">
              {t.modal.title}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-[#8B98A9]">
              {t.modal.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 dark:text-[#8B98A9] dark:hover:text-[#EEF2F6] rounded-lg hover:bg-slate-100 dark:hover:bg-[#1A222E] transition-colors"
            aria-label={t.actions.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pt-4">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0B0F14] rounded-lg border border-slate-200 dark:border-[#222B38]">
            <button
              type="button"
              onClick={() => setTab('url')}
              className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === 'url'
                  ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-[#EEF2F6] shadow-sm'
                  : 'text-slate-600 dark:text-[#8B98A9] hover:text-slate-900 dark:hover:text-[#EEF2F6]'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              {t.modal.manualUrlTab}
            </button>
            <button
              type="button"
              onClick={() => setTab('tests')}
              className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === 'tests'
                  ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-[#EEF2F6] shadow-sm'
                  : 'text-slate-600 dark:text-[#8B98A9] hover:text-slate-900 dark:hover:text-[#EEF2F6]'
              }`}
            >
              <FlaskConical className="w-3.5 h-3.5" />
              {t.modal.testScenariosTab}
            </button>
          </div>
        </div>

        {error && (
          <div className="mx-6 mt-4 px-4 py-2.5 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-900/50 rounded-lg">
            {error}
          </div>
        )}

        {tab === 'url' ? (
          <form onSubmit={handleManualSubmit} className="p-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#C5CFDC] mb-1.5">
                {t.modal.urlLabel}
              </label>
              <input
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder={t.modal.urlPlaceholder}
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6] placeholder:text-slate-400 dark:placeholder:text-[#5B687A] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                autoFocus
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-[#C5CFDC] mb-1.5">
                  {t.modal.filenameLabel}
                </label>
                <input
                  type="text"
                  value={filename}
                  onChange={(e) => setFilename(e.target.value)}
                  placeholder={t.modal.filenamePlaceholder}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6] placeholder:text-slate-400 dark:placeholder:text-[#5B687A] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-[#C5CFDC] mb-1.5">
                  {t.modal.queueLabel}
                </label>
                <select
                  value={queueId}
                  onChange={(e) => setQueueId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                >
                  {queues.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-[#C5CFDC] mb-1.5">
                  {t.modal.connectionsLabel} (1–16)
                </label>
                <input
                  type="number"
                  min={1}
                  max={16}
                  value={connections}
                  onChange={(e) => setConnections(Math.max(1, Math.min(16, Number(e.target.value) || 1)))}
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-[#C5CFDC] mb-1.5">
                  {t.modal.priorityLabel}
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as 'high' | 'normal' | 'low')}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                >
                  <option value="high">{t.modal.priorityHigh}</option>
                  <option value="normal">{t.modal.priorityNormal}</option>
                  <option value="low">{t.modal.priorityLow}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-[#C5CFDC] mb-1.5">
                  {t.modal.speedLimitLabel}
                </label>
                <input
                  type="number"
                  min={0}
                  step={64}
                  value={speedLimit}
                  onChange={(e) => setSpeedLimit(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
              </div>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-[#C5CFDC] mb-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-blue-500" />
                {t.modal.expectedShaLabel}
              </label>
              <input
                type="text"
                value={expectedSha256}
                onChange={(e) => setExpectedSha256(e.target.value)}
                placeholder={t.modal.expectedShaPlaceholder}
                className="w-full px-3.5 py-2 text-xs font-mono bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6] placeholder:text-slate-400 dark:placeholder:text-[#5B687A] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-[#C5CFDC] cursor-pointer">
              <input
                type="checkbox"
                checked={startImmediately}
                onChange={(e) => setStartImmediately(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 dark:border-[#334155] accent-blue-600"
              />
              {t.modal.startNowLabel}
            </label>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-[#222B38]">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-[#C5CFDC] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {t.actions.close}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {submitting ? t.modal.adding : t.modal.addButton}
              </button>
            </div>
          </form>
        ) : (
          <div className="p-6 max-h-[65vh] overflow-y-auto divide-y divide-slate-200 dark:divide-[#222B38]">
            {scenarios.map((scenario) => (
              <div key={scenario.id} className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-[#EEF2F6]">
                    {scenario.title}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-[#8B98A9] font-mono tabular-nums">
                    {scenario.filename} · {formatBytes(scenario.sizeBytes)} · {scenario.supportsRange ? 'HTTP 206 Range' : 'Single stream'}
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-[#98A6B8]">
                    {scenario.behavior}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleRunScenario(scenario)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Play className="w-3.5 h-3.5" />
                  {t.actions.runTest}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
