import { useEffect, useState } from 'react';
import {
  X,
  Cpu,
  History,
  Server,
  Eye,
  FileCode2,
  Plus,
  RefreshCw,
  ArrowRightLeft,
  ShieldAlert,
  Loader2,
} from 'lucide-react';
import type { AppMode, DownloadItem } from '../types';
import { localizeCategory, type Translations } from '../i18n';
import { formatBytes } from '../utils/format';

interface DownloadDetailsDrawerProps {
  item: DownloadItem | null;
  appMode: AppMode;
  language: 'en' | 'tr';
  t: Translations;
  onClose: () => void;
  onRefreshState: () => Promise<void>;
  onNotify: (msg: string, kind?: 'info' | 'error') => void;
}

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif']);
const TEXT_EXTS = new Set(['txt', 'md', 'csv', 'json', 'log']);

function getExt(filename: string): string {
  const idx = filename.lastIndexOf('.');
  return idx >= 0 ? filename.slice(idx + 1).toLowerCase() : '';
}

export function DownloadDetailsDrawer({
  item,
  appMode,
  language,
  t,
  onClose,
  onRefreshState,
  onNotify,
}: DownloadDetailsDrawerProps) {
  const isTr = language === 'tr';
  const [mirrorUrl, setMirrorUrl] = useState('');
  const [mirrorBusy, setMirrorBusy] = useState(false);
  const [textPreview, setTextPreview] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  useEffect(() => {
    setShowPreview(false);
    setTextPreview(null);
    setPreviewError(null);
    setMirrorUrl('');
  }, [item?.id]);

  useEffect(() => {
    if (!item) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  if (!item) return null;

  const ext = getExt(item.filename);
  const previewKind =
    item.status !== 'Completed'
      ? 'unavailable'
      : IMAGE_EXTS.has(ext)
        ? 'image'
        : ext === 'pdf'
          ? 'pdf'
          : TEXT_EXTS.has(ext)
            ? 'text'
            : 'blocked';
  const previewUrl = `/api/downloads/${encodeURIComponent(item.id)}/preview`;

  const loadPreview = async () => {
    setShowPreview(true);
    if (previewKind !== 'text') return;
    setPreviewLoading(true);
    setPreviewError(null);
    try {
      const res = await fetch(previewUrl);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setPreviewError(data.error || 'Preview unavailable.');
      } else {
        const txt = await res.text();
        setTextPreview(txt.slice(0, 64_000));
      }
    } catch (err) {
      setPreviewError((err as Error).message);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleAddMirror = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mirrorUrl.trim()) return;
    setMirrorBusy(true);
    try {
      const res = await fetch(`/api/downloads/${encodeURIComponent(item.id)}/mirrors`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: mirrorUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not add mirror.');
      setMirrorUrl('');
      await onRefreshState();
      onNotify(isTr ? 'Ayna sunucu eklendi.' : 'Mirror added.');
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setMirrorBusy(false);
    }
  };

  const handleEvaluateMirrors = async () => {
    setMirrorBusy(true);
    try {
      const res = await fetch(`/api/downloads/${encodeURIComponent(item.id)}/mirrors/evaluate`, {
        method: 'POST',
      });
      if (!res.ok) throw new Error('Mirror evaluation failed.');
      await onRefreshState();
      onNotify(isTr ? 'Ayna sunucular test edildi.' : 'Mirrors evaluated.');
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setMirrorBusy(false);
    }
  };

  const handleSwitchMirror = async (mirrorId: string) => {
    setMirrorBusy(true);
    try {
      const res = await fetch(`/api/downloads/${encodeURIComponent(item.id)}/mirrors/switch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mirrorId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Cannot switch mirror.');
      await onRefreshState();
      onNotify(isTr ? 'Aktif sunucu değiştirildi.' : 'Switched active mirror.');
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setMirrorBusy(false);
    }
  };

  const decision = item.smartDecision;
  const timeline = item.timeline || [];
  const mirrors = item.mirrors || [];
  const headers = item.responseHeaders || {};

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/45" onClick={onClose} />
      <aside className="relative z-10 w-full max-w-xl bg-white dark:bg-[#0F141B] border-l border-slate-200 dark:border-[#222B38] h-full flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#222B38] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-slate-900 dark:text-[#EEF2F6] truncate">{item.filename}</h3>
            <div className="mt-1 text-xs font-mono tabular-nums text-slate-500 dark:text-[#8B98A9] truncate">
              {t.status[item.status]} · {formatBytes(item.downloadedBytes)} / {formatBytes(item.totalBytes)} · {localizeCategory(item.category, language)}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-[#EEF2F6] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg"
            aria-label="Close details"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Smart Engine Decision */}
          {decision && (
            <section className="space-y-2.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-[#EEF2F6]">
                <Cpu className="w-4 h-4 text-blue-500" />
                {isTr ? 'MRZ Akıllı Motor Kararı' : 'Why did MRZ choose this download strategy?'}
              </div>
              <div className="p-3.5 bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg space-y-2 text-xs">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums text-slate-700 dark:text-[#C5CFDC]">
                  <span>{isTr ? 'Strateji' : 'Strategy'}: {decision.strategy}</span>
                  <span aria-hidden="true">·</span>
                  <span>{decision.recommendedConnections} conn</span>
                  <span aria-hidden="true">·</span>
                  <span>{decision.retryMaxAttempts} retries</span>
                  <span aria-hidden="true">·</span>
                  <span>{decision.queuePriority} priority</span>
                </div>
                <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-[#98A6B8]">
                  {decision.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            </section>
          )}

          {/* Mirrors & Smart Server Selection */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-[#EEF2F6]">
                <Server className="w-4 h-4 text-blue-500" />
                {isTr ? 'Ayna Sunucular (Mirrors)' : 'Mirrors & Smart Server Selection'}
              </div>
              {mirrors.length > 0 && (
                <button
                  type="button"
                  disabled={mirrorBusy}
                  onClick={() => void handleEvaluateMirrors()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-[#C5CFDC] border border-slate-200 dark:border-[#222B38] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-md"
                >
                  <RefreshCw className={`w-3 h-3 ${mirrorBusy ? 'animate-spin' : ''}`} />
                  {isTr ? 'Hız & Range Testi' : 'Test Mirrors'}
                </button>
              )}
            </div>

            <form onSubmit={handleAddMirror} className="flex gap-2">
              <input
                type="url"
                value={mirrorUrl}
                onChange={(e) => setMirrorUrl(e.target.value)}
                placeholder="https://mirror.example.com/file.zip"
                className="flex-1 px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
              />
              <button
                type="submit"
                disabled={mirrorBusy || !mirrorUrl.trim()}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                {isTr ? 'Ekle' : 'Add'}
              </button>
            </form>

            {mirrors.length > 0 && (
              <div className="divide-y divide-slate-200 dark:divide-[#222B38] border border-slate-200 dark:border-[#222B38] rounded-lg">
                {mirrors.map((m) => (
                  <div key={m.id} className="p-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-mono text-slate-900 dark:text-[#EEF2F6] truncate">{m.hostname}</div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-500">
                        {m.reachable === null
                          ? isTr ? 'Test edilmedi' : 'Not tested'
                          : m.reachable
                            ? `${m.latencyMs ?? 0} ms · HTTP ${m.statusCode} · ${m.supportsRange ? 'Range' : 'Single'}`
                            : m.error || 'Unreachable'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={mirrorBusy || item.url === m.url}
                      onClick={() => void handleSwitchMirror(m.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 disabled:opacity-40 rounded-md whitespace-nowrap shrink-0"
                    >
                      <ArrowRightLeft className="w-3 h-3" />
                      {item.url === m.url ? (isTr ? 'Aktif' : 'Active') : (isTr ? 'Geçiş Yap' : 'Switch')}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Safe Sandboxed File Preview */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-[#EEF2F6]">
                <Eye className="w-4 h-4 text-blue-500" />
                {isTr ? 'Güvenli Dosya Önizleme (Sandbox)' : 'Safe Sandboxed File Preview'}
              </div>
              {previewKind !== 'unavailable' && previewKind !== 'blocked' && !showPreview && (
                <button
                  type="button"
                  onClick={() => void loadPreview()}
                  className="px-2.5 py-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 border border-slate-200 dark:border-[#222B38] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-md"
                >
                  {isTr ? 'Önizlemeyi Yükle' : 'Load Preview'}
                </button>
              )}
            </div>

            {previewKind === 'unavailable' && (
              <div className="text-xs text-slate-500 dark:text-[#8B98A9]">
                {isTr ? 'Önizleme yalnızca tamamlanmış indirmeler için kullanılabilir.' : 'Preview is available after download completes.'}
              </div>
            )}
            {previewKind === 'blocked' && (
              <div className="p-3 text-xs text-amber-700 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-lg inline-flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {isTr
                    ? 'Güvenlik nedeniyle yalnızca görseller (PNG/JPG/WEBP/GIF), PDF ve düz metin önizlenebilir. HTML, SVG ve çalıştırılabilir dosyalar engellenir.'
                    : 'For safety, only PNG/JPG/WEBP/GIF images, PDF, and plain text can be previewed. HTML, SVG, and executables are blocked.'}
                </span>
              </div>
            )}

            {showPreview && previewKind === 'image' && (
              <img src={previewUrl} alt={item.filename} className="max-h-72 w-auto rounded-lg border border-slate-200 dark:border-[#222B38] bg-slate-50 dark:bg-[#0B0F14]" />
            )}
            {showPreview && previewKind === 'pdf' && (
              <iframe title={item.filename} src={previewUrl} sandbox="" className="w-full h-80 rounded-lg border border-slate-200 dark:border-[#222B38] bg-white" />
            )}
            {showPreview && previewKind === 'text' && (
              previewLoading ? (
                <div className="text-xs text-slate-500"><Loader2 className="w-3.5 h-3.5 animate-spin inline mr-1" /> Loading…</div>
              ) : previewError ? (
                <div className="text-xs text-red-500">{previewError}</div>
              ) : (
                <pre className="p-3 text-[11px] font-mono bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg overflow-auto max-h-64 whitespace-pre-wrap break-words text-slate-800 dark:text-[#C5CFDC]">
                  {textPreview}
                </pre>
              )
            )}
          </section>

          {/* Timeline */}
          <section className="space-y-2.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-[#EEF2F6]">
              <History className="w-4 h-4 text-blue-500" />
              {isTr ? 'İndirme Zaman Çizelgesi' : 'Download Timeline'}
            </div>
            {timeline.length === 0 ? (
              <div className="text-xs text-slate-500 dark:text-[#8B98A9]">
                {isTr ? 'Henüz olay kaydı yok.' : 'No timeline events recorded yet.'}
              </div>
            ) : (
              <div className="space-y-2 border-l border-slate-200 dark:border-[#222B38] pl-3 ml-1">
                {timeline.map((ev) => (
                  <div key={ev.id} className="text-xs">
                    <div className="text-slate-800 dark:text-[#D3DCE6]">{ev.message}</div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500">
                      {ev.type} · {new Date(ev.timestamp).toLocaleTimeString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Expert Diagnostics & Response Headers */}
          {appMode === 'expert' && (
            <section className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-[#222B38]">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-[#EEF2F6]">
                <FileCode2 className="w-4 h-4 text-blue-500" />
                {isTr ? 'Uzman Tanılama ve HTTP Başlıkları' : 'Expert Diagnostics & Response Headers'}
              </div>
              <div className="p-3 bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg space-y-1.5 text-[11px] font-mono break-all text-slate-600 dark:text-[#98A6B8]">
                <div>URL: {item.url}</div>
                {item.destinationPath && <div>Path: {item.destinationPath}</div>}
                {item.etag && <div>ETag: {item.etag}</div>}
                {item.lastModified && <div>Last-Modified: {item.lastModified}</div>}
                {item.actualSha256 && <div>SHA-256: {item.actualSha256}</div>}
                {item.actualSha512 && <div>SHA-512: {item.actualSha512}</div>}
                {Object.keys(headers).length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-[#222B38] space-y-0.5">
                    {Object.entries(headers).map(([k, v]) => (
                      <div key={k}><span className="text-slate-900 dark:text-[#EEF2F6]">{k}:</span> {v}</div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}
