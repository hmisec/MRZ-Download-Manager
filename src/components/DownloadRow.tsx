import { useState } from 'react';
import {
  Pause,
  Play,
  RotateCcw,
  Trash2,
  X,
  Download,
  ShieldCheck,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Loader2,
  Layers,
} from 'lucide-react';
import type { DownloadItem } from '../types';
import type { Translations } from '../i18n';
import { formatBytes, formatEta, formatSpeed } from '../utils/format';

interface DownloadRowProps {
  item: DownloadItem;
  compact: boolean;
  t: Translations;
  onPause: (id: string) => void;
  onResume: (id: string, restartFresh?: boolean) => void;
  onCancel: (id: string) => void;
  onRemove: (id: string) => void;
  onVerify: (id: string) => void;
  onRefreshUrl: (id: string, url: string) => Promise<void>;
}

export function DownloadRow({
  item,
  compact,
  t,
  onPause,
  onResume,
  onCancel,
  onRemove,
  onVerify,
  onRefreshUrl,
}: DownloadRowProps) {
  const [expanded, setExpanded] = useState(false);
  const [showRefresh, setShowRefresh] = useState(false);
  const [newUrl, setNewUrl] = useState('');
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const progress =
    item.totalBytes && item.totalBytes > 0
      ? Math.min(100, Math.round((item.downloadedBytes / item.totalBytes) * 1000) / 10)
      : item.status === 'Completed'
        ? 100
        : 0;

  const isRunning =
    item.status === 'Downloading' ||
    item.status === 'Connecting' ||
    item.status === 'Recovering' ||
    item.status === 'Verifying';

  const statusMeta = (() => {
    switch (item.status) {
      case 'Completed':
        return { Icon: CheckCircle2, color: 'text-emerald-600 dark:text-emerald-400', bar: 'bg-emerald-500' };
      case 'Downloading':
      case 'Recovering':
      case 'Connecting':
      case 'Verifying':
        return { Icon: Loader2, color: 'text-blue-600 dark:text-blue-400', bar: 'bg-blue-500', spin: true };
      case 'Paused':
        return { Icon: Pause, color: 'text-amber-600 dark:text-amber-400', bar: 'bg-amber-500' };
      case 'Interrupted':
        return { Icon: AlertTriangle, color: 'text-amber-600 dark:text-amber-400', bar: 'bg-amber-500' };
      case 'Failed':
        return { Icon: XCircle, color: 'text-red-600 dark:text-red-400', bar: 'bg-red-500' };
      case 'Cancelled':
        return { Icon: X, color: 'text-slate-500 dark:text-slate-400', bar: 'bg-slate-400' };
      default:
        return { Icon: Clock, color: 'text-slate-500 dark:text-slate-400', bar: 'bg-slate-400' };
    }
  })();

  const handleRefreshSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRefreshError(null);
    try {
      await onRefreshUrl(item.id, newUrl.trim());
      setShowRefresh(false);
      setNewUrl('');
    } catch (err) {
      setRefreshError((err as Error).message);
    }
  };

  const StatusIcon = statusMeta.Icon;

  return (
    <div className="bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl transition-colors hover:border-slate-300 dark:hover:border-[#303C4E]">
      <div className={compact ? 'px-4 py-2.5' : 'px-5 py-4'}>
        <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-3">
          {/* Primary file identity */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-sm font-medium text-slate-900 dark:text-[#EEF2F6] truncate">
                {item.filename}
              </span>
              {item.isExecutableWarning && (
                <AlertTriangle
                  className="w-3.5 h-3.5 text-amber-500 shrink-0"
                  aria-label="Executable file warning"
                />
              )}
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-[#8B98A9] tabular-nums">
              <span className={`inline-flex items-center gap-1 font-medium ${statusMeta.color}`}>
                <StatusIcon className={`w-3.5 h-3.5 ${statusMeta.spin ? 'animate-spin' : ''}`} />
                {t.status[item.status]}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{formatBytes(item.downloadedBytes)} / {formatBytes(item.totalBytes)}</span>
              <span aria-hidden="true">·</span>
              <span>{item.sourceDomain}</span>
              <span aria-hidden="true">·</span>
              <span>{t.categories[item.category]}</span>
              {item.supportsRange === false && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Single stream</span>
                </>
              )}
              {item.verificationStatus !== 'unverified' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      item.verificationStatus === 'verified'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : item.verificationStatus === 'mismatch'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-slate-600 dark:text-[#98A6B8]'
                    }
                  >
                    {t.verification[item.verificationStatus]}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Numeric telemetry */}
          <div className="flex items-center gap-5 shrink-0 font-mono tabular-nums text-xs">
            <div className="text-right min-w-[78px]">
              <div className="text-slate-900 dark:text-[#EEF2F6] font-medium">
                {isRunning ? formatSpeed(item.speedBps) : `${progress.toFixed(compact ? 0 : 1)}%`}
              </div>
              {!compact && (
                <div className="text-slate-500 dark:text-[#7A889A]">
                  {isRunning ? formatEta(item.etaSeconds) : `${item.segments.length || 1} conn`}
                </div>
              )}
            </div>

            {/* Action buttons */}
            <div className="flex items-center gap-1">
              {isRunning ? (
                <button
                  type="button"
                  onClick={() => onPause(item.id)}
                  className="p-2 text-slate-600 dark:text-[#98A6B8] hover:text-amber-600 dark:hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg transition-colors"
                  title={t.actions.pause}
                  aria-label={t.actions.pause}
                >
                  <Pause className="w-4 h-4" />
                </button>
              ) : item.status === 'Paused' || item.status === 'Interrupted' || item.status === 'Pending' ? (
                <button
                  type="button"
                  onClick={() => onResume(item.id, false)}
                  className="p-2 text-slate-600 dark:text-[#98A6B8] hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg transition-colors"
                  title={t.actions.resume}
                  aria-label={t.actions.resume}
                >
                  <Play className="w-4 h-4" />
                </button>
              ) : null}

              {item.status === 'Failed' && (
                <>
                  <button
                    type="button"
                    onClick={() => onResume(item.id, true)}
                    className="p-2 text-slate-600 dark:text-[#98A6B8] hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg transition-colors"
                    title={t.actions.restartFresh}
                    aria-label={t.actions.restartFresh}
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRefresh((v) => !v)}
                    className="p-2 text-slate-600 dark:text-[#98A6B8] hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg transition-colors"
                    title={t.actions.refreshLink}
                    aria-label={t.actions.refreshLink}
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </>
              )}

              {item.status === 'Completed' && (
                <>
                  <a
                    href={`/api/downloads/${encodeURIComponent(item.id)}/file`}
                    download={item.filename}
                    className="p-2 text-emerald-600 dark:text-emerald-400 hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg transition-colors"
                    title={t.actions.saveFile}
                    aria-label={t.actions.saveFile}
                  >
                    <Download className="w-4 h-4" />
                  </a>
                  <button
                    type="button"
                    onClick={() => onVerify(item.id)}
                    className="p-2 text-slate-600 dark:text-[#98A6B8] hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg transition-colors"
                    title={t.actions.verify}
                    aria-label={t.actions.verify}
                  >
                    <ShieldCheck className="w-4 h-4" />
                  </button>
                </>
              )}

              {(isRunning || item.status === 'Paused' || item.status === 'Interrupted' || item.status === 'Pending') && (
                <button
                  type="button"
                  onClick={() => onCancel(item.id)}
                  className="p-2 text-slate-500 dark:text-[#7A889A] hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg transition-colors"
                  title={t.actions.cancel}
                  aria-label={t.actions.cancel}
                >
                  <X className="w-4 h-4" />
                </button>
              )}

              {item.segments.length > 0 && (
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  className="p-2 text-slate-500 dark:text-[#7A889A] hover:text-slate-900 dark:hover:text-[#EEF2F6] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg transition-colors"
                  title={expanded ? t.actions.hideDetails : t.actions.details}
                  aria-label={t.actions.details}
                >
                  {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
              )}

              {!isRunning && (
                <button
                  type="button"
                  onClick={() => onRemove(item.id)}
                  className="p-2 text-slate-400 dark:text-[#64748B] hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg transition-colors"
                  title={t.actions.remove}
                  aria-label={t.actions.remove}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Progress track */}
        <div className="mt-2.5 h-1.5 w-full bg-slate-100 dark:bg-[#1A222E] rounded-full overflow-hidden">
          <div
            className={`h-full transition-[width] duration-200 ${statusMeta.bar}`}
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* Honest error / recovery message */}
        {item.errorMessage && (
          <p className="mt-2 text-xs text-red-600 dark:text-red-400 leading-relaxed">
            {item.errorMessage}
          </p>
        )}

        {/* Refresh link inline form */}
        {showRefresh && (
          <form onSubmit={handleRefreshSubmit} className="mt-3 flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder="https://example.com/refreshed-link.bin"
              className="flex-1 px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
            />
            <button
              type="submit"
              className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg whitespace-nowrap shrink-0"
            >
              {t.actions.apply}
            </button>
          </form>
        )}
        {refreshError && <p className="mt-1 text-xs text-red-500">{refreshError}</p>}

        {/* Expandable segment inspector */}
        {expanded && item.segments.length > 0 && (
          <div className="mt-3 pt-3 border-t border-slate-200 dark:border-[#222B38]">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-[#8B98A9] mb-2">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-[#C5CFDC]">
                <Layers className="w-3.5 h-3.5" />
                HTTP Range Segments ({item.segments.length})
              </span>
              {item.etag && <span className="font-mono truncate max-w-[260px]">ETag: {item.etag}</span>}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {item.segments.map((seg) => {
                const segTotal = seg.endByte >= seg.startByte ? seg.endByte - seg.startByte + 1 : 0;
                const segPct = segTotal > 0 ? Math.min(100, Math.round((seg.downloadedBytes / segTotal) * 100)) : seg.status === 'completed' ? 100 : 0;
                return (
                  <div key={seg.index} className="text-[11px] font-mono tabular-nums">
                    <div className="flex justify-between text-slate-600 dark:text-[#98A6B8] mb-1">
                      <span>Part {seg.index + 1}</span>
                      <span>{segPct}%</span>
                    </div>
                    <div className="h-1 bg-slate-100 dark:bg-[#1A222E] rounded-full overflow-hidden">
                      <div
                        className={`h-full ${seg.status === 'completed' ? 'bg-emerald-500' : seg.status === 'active' ? 'bg-blue-500' : 'bg-amber-500'}`}
                        style={{ width: `${segPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            {item.actualSha256 && (
              <div className="mt-2.5 text-[11px] font-mono text-slate-500 dark:text-[#8B98A9] break-all">
                SHA-256: <span className="text-slate-700 dark:text-[#C5CFDC]">{item.actualSha256}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
