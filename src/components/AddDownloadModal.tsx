import { useState, useEffect } from 'react';
import { X, Link2, ShieldCheck, FlaskConical, Play, Search, AlertTriangle } from 'lucide-react';
import type {
  DownloadProfile,
  DuplicateCheckResult,
  LinkAnalysisResult,
  QueueProfile,
  TestScenarioInfo,
} from '../types';
import type { Translations } from '../i18n';
import { formatBytes } from '../utils/format';

interface AddDownloadModalProps {
  open: boolean;
  initialUrl?: string;
  queues: QueueProfile[];
  profiles: DownloadProfile[];
  defaultConnections: number;
  scenarios: TestScenarioInfo[];
  language: 'en' | 'tr';
  t: Translations;
  onClose: () => void;
  onSubmit: (payload: {
    url: string;
    filename?: string;
    connections: number;
    queueId: string;
    profileId: string;
    priority: 'high' | 'normal' | 'low';
    expectedSha256?: string;
    perDownloadSpeedLimitKbps?: number;
    startImmediately: boolean;
    duplicateAction?: 'rename' | 'overwrite' | 'cancel';
  }) => Promise<void>;
}

export function AddDownloadModal({
  open,
  initialUrl = '',
  queues,
  profiles,
  defaultConnections,
  scenarios,
  language,
  t,
  onClose,
  onSubmit,
}: AddDownloadModalProps) {
  const isTr = language === 'tr';
  const [tab, setTab] = useState<'url' | 'tests'>('url');
  const [url, setUrl] = useState(initialUrl);
  const [filename, setFilename] = useState('');
  const [profileId, setProfileId] = useState(profiles[0]?.id || 'normal');
  const [connections, setConnections] = useState(defaultConnections);
  const [queueId, setQueueId] = useState('default');
  const [priority, setPriority] = useState<'high' | 'normal' | 'low'>('normal');
  const [expectedSha256, setExpectedSha256] = useState('');
  const [speedLimit, setSpeedLimit] = useState(0);
  const [startImmediately, setStartImmediately] = useState(true);
  const [analysis, setAnalysis] = useState<LinkAnalysisResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [duplicate, setDuplicate] = useState<DuplicateCheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setUrl(initialUrl);
      setAnalysis(null);
      setDuplicate(null);
      setError(null);
    }
  }, [open, initialUrl]);

  if (!open) return null;

  const handleProfileChange = (nextId: string) => {
    setProfileId(nextId);
    const prof = profiles.find((p) => p.id === nextId);
    if (prof) {
      setConnections(prof.connections);
      setSpeedLimit(prof.speedLimitKbps);
      if (prof.scheduleOnly) {
        setStartImmediately(false);
        if (queues.some((q) => q.id === 'scheduled')) setQueueId('scheduled');
      }
    }
  };

  const handleAnalyze = async () => {
    if (!url.trim()) return;
    setAnalyzing(true);
    setError(null);
    setAnalysis(null);
    try {
      const res = await fetch('/api/analyze-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim() }),
      });
      const data = (await res.json()) as LinkAnalysisResult;
      setAnalysis(data);
      if (data.filename && !filename) setFilename(data.filename);
      if (data.recommendedConnections) setConnections(data.recommendedConnections);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setAnalyzing(false);
    }
  };

  const submitWithAction = async (duplicateAction?: 'rename' | 'overwrite' | 'cancel') => {
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        url: url.trim(),
        filename: filename.trim() || undefined,
        connections,
        queueId,
        profileId,
        priority,
        expectedSha256: expectedSha256.trim() || undefined,
        perDownloadSpeedLimitKbps: speedLimit,
        startImmediately,
        duplicateAction,
      });
      setUrl('');
      setFilename('');
      setExpectedSha256('');
      setSpeedLimit(0);
      setAnalysis(null);
      setDuplicate(null);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!url.trim()) {
      setError(isTr ? 'Lütfen geçerli bir HTTP veya HTTPS adresi girin.' : 'Please enter a valid HTTP or HTTPS URL.');
      return;
    }

    const guessedName = filename.trim() || analysis?.filename || url.trim().split('/').pop()?.split('?')[0] || '';
    if (guessedName) {
      try {
        const res = await fetch('/api/duplicates/check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            filename: guessedName,
            totalBytes: analysis?.totalBytes ?? null,
            expectedSha256: expectedSha256.trim() || null,
          }),
        });
        if (res.ok) {
          const dup = (await res.json()) as DuplicateCheckResult;
          if (dup.hasDuplicate) {
            setDuplicate(dup);
            return;
          }
        }
      } catch {
        // Proceed if check fails
      }
    }
    await submitWithAction();
  };

  const handleRunScenario = async (scenario: TestScenarioInfo) => {
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit({
        url: scenario.url,
        connections: scenario.supportsRange ? defaultConnections : 1,
        queueId: 'default',
        profileId: 'normal',
        priority: 'normal',
        expectedSha256: scenario.expectedSha256,
        startImmediately: true,
        duplicateAction: 'rename',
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
      <div className="w-full max-w-2xl bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200 dark:border-[#222B38]">
          <div>
            <h2 id="mrz-add-dialog-title" className="text-lg font-semibold text-slate-900 dark:text-[#EEF2F6]">
              {t.modal.title}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-[#8B98A9]">{t.modal.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 dark:text-[#8B98A9] dark:hover:text-[#EEF2F6] rounded-lg hover:bg-slate-100 dark:hover:bg-[#1A222E]"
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
              className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                tab === 'url'
                  ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-[#EEF2F6] shadow-sm'
                  : 'text-slate-600 dark:text-[#8B98A9]'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              {t.modal.manualUrlTab}
            </button>
            <button
              type="button"
              onClick={() => setTab('tests')}
              className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                tab === 'tests'
                  ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-[#EEF2F6] shadow-sm'
                  : 'text-slate-600 dark:text-[#8B98A9]'
              }`}
            >
              <FlaskConical className="w-3.5 h-3.5" />
              {t.modal.testScenariosTab}
            </button>
          </div>
        </div>

        {error && (
          <div className="mx-6 mt-3 px-4 py-2 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-900/50 rounded-lg">
            {error}
          </div>
        )}

        <div className="overflow-y-auto flex-1">
          {tab === 'url' ? (
            <form onSubmit={handleManualSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-[#C5CFDC] mb-1.5">
                  {t.modal.urlLabel}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={url}
                    onChange={(e) => {
                      setUrl(e.target.value);
                      setDuplicate(null);
                    }}
                    placeholder={t.modal.urlPlaceholder}
                    className="flex-1 px-3.5 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
                    autoFocus
                  />
                  <button
                    type="button"
                    disabled={analyzing || !url.trim()}
                    onClick={() => void handleAnalyze()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-[#C5CFDC] border border-slate-200 dark:border-[#222B38] hover:bg-slate-100 dark:hover:bg-[#1A222E] disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0"
                  >
                    <Search className="w-3.5 h-3.5" />
                    {analyzing ? t.actions.analyzing : t.actions.analyzeLink}
                  </button>
                </div>
              </div>

              {/* Link Analysis Report */}
              {analysis && (
                <div className="p-3.5 bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg space-y-1.5 text-xs">
                  <div className="font-semibold text-slate-900 dark:text-[#EEF2F6]">
                    {t.modal.analysisTitle}
                  </div>
                  {analysis.error ? (
                    <div className="text-red-600 dark:text-red-400">{analysis.error}</div>
                  ) : (
                    <div className="font-mono tabular-nums text-slate-600 dark:text-[#98A6B8] space-y-0.5">
                      <div>HTTP {analysis.statusCode ?? '—'} · {analysis.mimeType} · {formatBytes(analysis.totalBytes)}</div>
                      <div>Range: {analysis.supportsRange ? 'Supported' : 'Not supported'} · Recommended connections: {analysis.recommendedConnections}</div>
                      {analysis.serverHeader && <div>Server: {analysis.serverHeader}</div>}
                      {analysis.etag && <div className="truncate">ETag: {analysis.etag}</div>}
                    </div>
                  )}
                  {analysis.warning && (
                    <div className="text-amber-600 dark:text-amber-400 flex items-center gap-1.5 pt-0.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      {analysis.warning}
                    </div>
                  )}
                </div>
              )}

              {/* Duplicate Detection Prompt */}
              {duplicate?.hasDuplicate && duplicate.existing && (
                <div className="p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-lg space-y-2.5 text-xs">
                  <div className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    {t.modal.duplicateTitle}: {duplicate.existing.filename}
                  </div>
                  <p className="text-amber-700 dark:text-amber-200/80">
                    {duplicate.matchType === 'filename_and_hash'
                      ? (isTr ? 'Dosya adı ve SHA-256 özeti mevcut dosyayla birebir aynı.' : 'Filename and SHA-256 checksum match an existing file.')
                      : duplicate.matchType === 'filename_and_size'
                        ? (isTr ? 'Dosya adı ve boyutu aynı; içerik farklı olabilir.' : 'Filename and size match; contents may still differ.')
                        : (isTr ? 'Aynı isimli dosya mevcut ancak boyut/özet doğrulanmadı.' : 'Same filename exists, but content was not verified identical.')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void submitWithAction('rename')}
                      className="px-3 py-1.5 font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md"
                    >
                      {t.actions.renameAndKeep} ({duplicate.suggestedFilename})
                    </button>
                    <button
                      type="button"
                      onClick={() => void submitWithAction('overwrite')}
                      className="px-3 py-1.5 font-medium text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/40 rounded-md"
                    >
                      {t.actions.overwriteExisting}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDuplicate(null)}
                      className="px-3 py-1.5 text-slate-600 dark:text-[#98A6B8] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-md"
                    >
                      {t.actions.cancel}
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-[#C5CFDC] mb-1.5">
                    {t.modal.filenameLabel}
                  </label>
                  <input
                    type="text"
                    value={filename}
                    onChange={(e) => {
                      setFilename(e.target.value);
                      setDuplicate(null);
                    }}
                    placeholder={t.modal.filenamePlaceholder}
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-[#C5CFDC] mb-1.5">
                    {t.modal.profileLabel}
                  </label>
                  <select
                    value={profileId}
                    onChange={(e) => handleProfileChange(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
                  >
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.connections} conn{p.speedLimitKbps > 0 ? ` · ${p.speedLimitKbps} KB/s` : ''})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-[#C5CFDC] mb-1.5">
                    {t.modal.queueLabel}
                  </label>
                  <select
                    value={queueId}
                    onChange={(e) => setQueueId(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
                  >
                    {queues.map((q) => (
                      <option key={q.id} value={q.id}>{q.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-[#C5CFDC] mb-1.5">
                    {t.modal.connectionsLabel}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={16}
                    value={connections}
                    onChange={(e) => setConnections(Math.max(1, Math.min(16, Number(e.target.value) || 1)))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-[#C5CFDC] mb-1.5">
                    {t.modal.priorityLabel}
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as 'high' | 'normal' | 'low')}
                    className="w-full px-2.5 py-2 text-sm bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
                  >
                    <option value="high">{t.modal.priorityHigh}</option>
                    <option value="normal">{t.modal.priorityNormal}</option>
                    <option value="low">{t.modal.priorityLow}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-[#C5CFDC] mb-1.5">
                    KB/s (0=∞)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={64}
                    value={speedLimit}
                    onChange={(e) => setSpeedLimit(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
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
                  className="w-full px-3.5 py-2 text-xs font-mono bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-[#C5CFDC] cursor-pointer">
                <input
                  type="checkbox"
                  checked={startImmediately}
                  onChange={(e) => setStartImmediately(e.target.checked)}
                  className="w-4 h-4 accent-blue-600"
                />
                {t.modal.startNowLabel}
              </label>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-[#222B38]">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-[#C5CFDC] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg"
                >
                  {t.actions.close}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-lg"
                >
                  {submitting ? t.modal.adding : t.modal.addButton}
                </button>
              </div>
            </form>
          ) : (
            <div className="p-6 divide-y divide-slate-200 dark:divide-[#222B38]">
              {scenarios.map((scenario) => (
                <div key={scenario.id} className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-[#EEF2F6]">{scenario.title}</div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-[#8B98A9] font-mono tabular-nums">
                      {scenario.filename} · {formatBytes(scenario.sizeBytes)} · {scenario.supportsRange ? 'HTTP 206 Range' : 'Single stream'}
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-[#98A6B8]">{scenario.behavior}</p>
                  </div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleRunScenario(scenario)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg whitespace-nowrap shrink-0"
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
    </div>
  );
}
