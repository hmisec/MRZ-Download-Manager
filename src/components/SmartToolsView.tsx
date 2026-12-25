import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ListPlus,
  Globe,
  CopyCheck,
  Upload,
  Search,
  Trash2,
  CheckSquare,
  Square,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
import type { DuplicateGroup, GrabbedLink, LinkGrabResult, QueueProfile } from '../types';
import { localizeCategory } from '../i18n';
import { formatBytes } from '../utils/format';

interface SmartToolsViewProps {
  queues: QueueProfile[];
  language: 'en' | 'tr';
  onRefreshState: () => Promise<void>;
  onNotify: (msg: string, kind?: 'info' | 'error') => void;
}

type ToolTab = 'bulk' | 'grabber' | 'duplicates';

interface BulkResultSummary {
  addedCount: number;
  skippedCount: number;
  invalid: { url: string; reason: string }[];
}

export function SmartToolsView({ queues, language, onRefreshState, onNotify }: SmartToolsViewProps) {
  const isTr = language === 'tr';
  const [tab, setTab] = useState<ToolTab>('bulk');

  // --- Bulk URL state ---
  const [bulkText, setBulkText] = useState('');
  const [bulkQueueId, setBulkQueueId] = useState(queues[0]?.id || 'default');
  const [bulkPriority, setBulkPriority] = useState<'high' | 'normal' | 'low'>('normal');
  const [bulkStartNow, setBulkStartNow] = useState(false);
  const [bulkSubmitting, setBulkSubmitting] = useState(false);
  const [bulkSummary, setBulkSummary] = useState<BulkResultSummary | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // --- Link Grabber state ---
  const [pageUrl, setPageUrl] = useState('');
  const [grabLoading, setGrabLoading] = useState(false);
  const [grabResult, setGrabResult] = useState<LinkGrabResult | null>(null);
  const [grabSearch, setGrabSearch] = useState('');
  const [grabCategory, setGrabCategory] = useState('ALL');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [grabAdding, setGrabAdding] = useState(false);

  // --- Duplicates state ---
  const [dupGroups, setDupGroups] = useState<DuplicateGroup[]>([]);
  const [dupLoading, setDupLoading] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadDuplicateGroups = async () => {
    setDupLoading(true);
    try {
      const res = await fetch('/api/duplicates/groups', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { groups: DuplicateGroup[] };
        setDupGroups(Array.isArray(data.groups) ? data.groups : []);
      }
    } finally {
      setDupLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 'duplicates') {
      void loadDuplicateGroups();
    }
  }, [tab]);

  const parsedBulkPreview = useMemo(() => {
    const rawLines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const seen = new Set<string>();
    let validCount = 0;
    let duplicateCount = 0;
    let malformedCount = 0;
    const entries: { url: string; filename?: string }[] = [];

    for (const line of rawLines) {
      const parts = line.split(/[,;\t]/).map((p) => p.trim());
      const candidateUrl = parts[0] || '';
      const candidateFile = parts[1] || undefined;
      if (!candidateUrl || candidateUrl.toLowerCase() === 'url') continue;
      if (!/^(https?:\/\/|mrz-test:\/\/)/i.test(candidateUrl)) {
        malformedCount += 1;
        continue;
      }
      if (seen.has(candidateUrl)) {
        duplicateCount += 1;
        continue;
      }
      seen.add(candidateUrl);
      validCount += 1;
      entries.push({ url: candidateUrl, filename: candidateFile });
    }
    return { totalLines: rawLines.length, validCount, duplicateCount, malformedCount, entries };
  }, [bulkText]);

  const handleBulkFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setBulkText((prev) => (prev ? `${prev}\n${text}` : text));
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleBulkSubmit = async () => {
    if (parsedBulkPreview.entries.length === 0) return;
    setBulkSubmitting(true);
    setBulkSummary(null);
    try {
      const res = await fetch('/api/downloads/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entries: parsedBulkPreview.entries.map((entry) => ({
            ...entry,
            queueId: bulkQueueId,
            priority: bulkPriority,
            startImmediately: bulkStartNow,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Bulk import failed.');
      setBulkSummary({
        addedCount: Array.isArray(data.added) ? data.added.length : 0,
        skippedCount: Array.isArray(data.skippedDuplicates) ? data.skippedDuplicates.length : 0,
        invalid: Array.isArray(data.invalid) ? data.invalid : [],
      });
      await onRefreshState();
      onNotify(
        isTr
          ? `${data.added?.length || 0} indirme kuyruğa eklendi.`
          : `Added ${data.added?.length || 0} downloads to queue.`
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setBulkSubmitting(false);
    }
  };

  const handleGrab = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pageUrl.trim()) return;
    setGrabLoading(true);
    setGrabResult(null);
    setSelectedIds(new Set());
    try {
      const res = await fetch('/api/link-grabber', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: pageUrl.trim() }),
      });
      const data = (await res.json()) as LinkGrabResult;
      setGrabResult(data);
      if (data.links.length > 0) {
        setSelectedIds(new Set(data.links.map((l) => l.id)));
      }
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setGrabLoading(false);
    }
  };

  const filteredGrabLinks = useMemo<GrabbedLink[]>(() => {
    if (!grabResult) return [];
    const q = grabSearch.trim().toLowerCase();
    return grabResult.links.filter((link) => {
      if (grabCategory !== 'ALL' && link.category !== grabCategory) return false;
      if (q && !link.filename.toLowerCase().includes(q) && !link.url.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [grabResult, grabSearch, grabCategory]);

  const grabCategories = useMemo(() => {
    if (!grabResult) return [];
    return Array.from(new Set(grabResult.links.map((l) => l.category)));
  }, [grabResult]);

  const toggleSelectAllGrab = () => {
    const allFilteredSelected = filteredGrabLinks.length > 0 && filteredGrabLinks.every((l) => selectedIds.has(l.id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const l of filteredGrabLinks) {
        if (allFilteredSelected) next.delete(l.id);
        else next.add(l.id);
      }
      return next;
    });
  };

  const handleAddGrabbed = async () => {
    if (!grabResult) return;
    const chosen = grabResult.links.filter((l) => selectedIds.has(l.id));
    if (chosen.length === 0) return;
    setGrabAdding(true);
    try {
      const res = await fetch('/api/downloads/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entries: chosen.map((l) => ({
            url: l.url,
            filename: l.filename,
            queueId: bulkQueueId,
            priority: 'normal',
            startImmediately: false,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to queue selected links.');
      await onRefreshState();
      onNotify(
        isTr
          ? `${data.added?.length || 0} bağlantı kuyruğa eklendi.`
          : `Queued ${data.added?.length || 0} grabbed links.`
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setGrabAdding(false);
    }
  };

  const handleDeleteDuplicateFile = async (id: string) => {
    const res = await fetch(`/api/downloads/${encodeURIComponent(id)}?deleteFile=true`, { method: 'DELETE' });
    if (res.ok) {
      setConfirmDeleteId(null);
      await loadDuplicateGroups();
      await onRefreshState();
      onNotify(isTr ? 'Dosya ve kayıt kaldırıldı.' : 'Duplicate file removed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-[#EEF2F6]">
            {isTr ? 'Akıllı Araçlar' : 'Smart Tools'}
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#8B98A9]">
            {isTr
              ? 'Toplu bağlantı içe aktarma, açık web sayfası bağlantı tarayıcı ve SHA-256 yinelenen dosya grupları.'
              : 'Bulk URL importer, public webpage link grabber, and SHA-256 duplicate file detector.'}
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-[#151C26] rounded-lg">
          {[
            { id: 'bulk' as const, label: isTr ? 'Toplu URL' : 'Bulk URLs', Icon: ListPlus },
            { id: 'grabber' as const, label: isTr ? 'Link Yakalayıcı' : 'Link Grabber', Icon: Globe },
            { id: 'duplicates' as const, label: isTr ? 'Yinelenen Dosyalar' : 'Duplicate Files', Icon: CopyCheck },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                tab === id
                  ? 'bg-white dark:bg-[#222B38] text-slate-900 dark:text-[#EEF2F6]'
                  : 'text-slate-600 dark:text-[#8B98A9]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Bulk URL Downloader */}
      {tab === 'bulk' && (
        <section className="p-5 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm font-medium text-slate-900 dark:text-[#EEF2F6]">
              {isTr ? 'Bağlantıları yapıştırın veya TXT / CSV yükleyin' : 'Paste URLs or upload TXT / CSV'}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#C5CFDC] border border-slate-200 dark:border-[#222B38] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                {isTr ? 'TXT / CSV Seç' : 'Import TXT / CSV'}
              </button>
              <input ref={fileRef} type="file" accept=".txt,.csv,text/plain,text/csv" onChange={(e) => void handleBulkFile(e)} className="hidden" />
            </div>
          </div>

          <textarea
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            rows={7}
            placeholder={
              isTr
                ? 'Her satıra bir URL (isteğe bağlı: URL,dosya-adi.zip)\nhttps://example.com/file1.zip\nhttps://example.com/file2.pdf,rapor.pdf'
                : 'One URL per line (optional: URL,custom-name.zip)\nhttps://example.com/file1.zip\nhttps://example.com/file2.pdf,report.pdf'
            }
            className="w-full px-3 py-2.5 text-xs font-mono bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6] focus:outline-none focus:border-blue-500"
          />

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <label className="block">
              <span className="text-slate-500 dark:text-[#8B98A9] block mb-1">{isTr ? 'Hedef kuyruk' : 'Target queue'}</span>
              <select value={bulkQueueId} onChange={(e) => setBulkQueueId(e.target.value)} className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]">
                {queues.map((q) => (
                  <option key={q.id} value={q.id}>{q.name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-slate-500 dark:text-[#8B98A9] block mb-1">{isTr ? 'Öncelik' : 'Priority'}</span>
              <select value={bulkPriority} onChange={(e) => setBulkPriority(e.target.value as 'high' | 'normal' | 'low')} className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]">
                <option value="high">{isTr ? 'Yüksek' : 'High'}</option>
                <option value="normal">{isTr ? 'Normal' : 'Normal'}</option>
                <option value="low">{isTr ? 'Düşük' : 'Low'}</option>
              </select>
            </label>
            <label className="inline-flex items-center gap-2 pt-5 text-slate-700 dark:text-[#C5CFDC] cursor-pointer">
              <input type="checkbox" checked={bulkStartNow} onChange={(e) => setBulkStartNow(e.target.checked)} className="w-4 h-4 accent-blue-600" />
              {isTr ? 'Hemen başlat' : 'Start immediately'}
            </label>
            <div className="flex items-end justify-end">
              <button
                type="button"
                disabled={bulkSubmitting || parsedBulkPreview.entries.length === 0}
                onClick={() => void handleBulkSubmit()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0"
              >
                {bulkSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {isTr ? `Kuyruğa Ekle (${parsedBulkPreview.validCount})` : `Add to Queue (${parsedBulkPreview.validCount})`}
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-[#222B38] flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-slate-500 dark:text-[#8B98A9]">
            <span>{isTr ? 'Geçerli' : 'Valid'}: {parsedBulkPreview.validCount}</span>
            <span aria-hidden="true">·</span>
            <span>{isTr ? 'Yinelenen' : 'Duplicates'}: {parsedBulkPreview.duplicateCount}</span>
            <span aria-hidden="true">·</span>
            <span>{isTr ? 'Geçersiz' : 'Malformed'}: {parsedBulkPreview.malformedCount}</span>
          </div>

          {bulkSummary && (
            <div className="p-3.5 bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg space-y-2 text-xs">
              <div className="font-medium text-slate-900 dark:text-[#EEF2F6]">
                {isTr ? 'İçe Aktarma Özeti' : 'Import Summary'}: {bulkSummary.addedCount} {isTr ? 'eklendi' : 'added'} · {bulkSummary.skippedCount} {isTr ? 'yinelendi' : 'skipped'} · {bulkSummary.invalid.length} {isTr ? 'hatalı' : 'blocked/invalid'}
              </div>
              {bulkSummary.invalid.slice(0, 8).map((inv, idx) => (
                <div key={idx} className="text-red-600 dark:text-red-400 font-mono truncate">
                  {inv.url} — {inv.reason}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Link Grabber */}
      {tab === 'grabber' && (
        <section className="p-5 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl space-y-4">
          <div className="text-xs text-slate-500 dark:text-[#8B98A9] leading-relaxed">
            {isTr
              ? 'Yalnızca herkese açık HTTP/HTTPS sayfalarını analiz eder. robots.txt kurallarına uyar, 401/403 kimlik doğrulama sınırlarını ve DRM korumalarını asla aşmaz.'
              : 'Analyzes public HTTP/HTTPS webpages only. Respects robots.txt policies and never bypasses 401/403 authentication walls or DRM.'}
          </div>

          <form onSubmit={handleGrab} className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={pageUrl}
              onChange={(e) => setPageUrl(e.target.value)}
              placeholder="https://example.com/downloads/"
              className="flex-1 px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
            />
            <button
              type="submit"
              disabled={grabLoading || !pageUrl.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0"
            >
              {grabLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {isTr ? 'Sayfayı Tara' : 'Analyze Webpage'}
            </button>
          </form>

          {grabResult && (
            <div className="space-y-3">
              {grabResult.robotsNotice && (
                <div className="text-xs text-slate-500 dark:text-[#8B98A9]">{grabResult.robotsNotice}</div>
              )}
              {grabResult.error && (
                <div className="p-3 text-xs text-red-600 dark:text-red-400 bg-red-50/70 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-lg">
                  {grabResult.error}
                </div>
              )}

              {grabResult.links.length > 0 && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-[#222B38]">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={grabSearch}
                          onChange={(e) => setGrabSearch(e.target.value)}
                          placeholder={isTr ? 'Bağlantı filtrele…' : 'Filter links…'}
                          className="pl-8 pr-2.5 py-1 text-xs bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
                        />
                      </div>
                      <select value={grabCategory} onChange={(e) => setGrabCategory(e.target.value)} className="px-2.5 py-1 text-xs bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]">
                        <option value="ALL">{isTr ? 'Tüm kategoriler' : 'All categories'}</option>
                        {grabCategories.map((c) => (
                          <option key={c} value={c}>{localizeCategory(c, language)}</option>
                        ))}
                      </select>
                      <button type="button" onClick={toggleSelectAllGrab} className="text-xs text-blue-600 dark:text-blue-400 hover:underline px-1">
                        {isTr ? 'Tümünü seç / kaldır' : 'Toggle all'}
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={grabAdding || selectedIds.size === 0}
                      onClick={() => void handleAddGrabbed()}
                      className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0"
                    >
                      {isTr ? `Seçilenleri Ekle (${selectedIds.size})` : `Add Selected (${selectedIds.size})`}
                    </button>
                  </div>

                  <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-[#8B98A9]">
                    {grabResult.totalFound} {isTr ? 'bağlantı bulundu' : 'links found'} · {grabResult.duplicatesRemoved} {isTr ? 'yinelenen kaldırıldı' : 'duplicates removed'}
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-200 dark:divide-[#222B38] border border-slate-200 dark:border-[#222B38] rounded-lg">
                    {filteredGrabLinks.map((link) => {
                      const checked = selectedIds.has(link.id);
                      return (
                        <button
                          key={link.id}
                          type="button"
                          onClick={() =>
                            setSelectedIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(link.id)) next.delete(link.id);
                              else next.add(link.id);
                              return next;
                            })
                          }
                          className="w-full text-left px-3 py-2.5 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-[#161C25] text-xs"
                        >
                          {checked ? (
                            <CheckSquare className="w-4 h-4 text-blue-500 shrink-0" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="font-medium text-slate-900 dark:text-[#EEF2F6] truncate">{link.filename}</div>
                            <div className="text-[11px] font-mono text-slate-500 truncate">{link.url}</div>
                          </div>
                          <div className="text-[11px] text-slate-500 shrink-0 whitespace-nowrap">
                            {localizeCategory(link.category, language)} · .{link.extension}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}
        </section>
      )}

      {/* SHA-256 Duplicate Groups */}
      {tab === 'duplicates' && (
        <section className="p-5 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-500 dark:text-[#8B98A9]">
              {isTr
                ? 'Yalnızca birebir aynı gerçek SHA-256 özetine sahip tamamlanmış dosyalar gruplanır. Hiçbir dosya otomatik silinmez.'
                : 'Groups completed downloads sharing an identical actual SHA-256 digest. MRZ never auto-deletes files.'}
            </div>
            <button
              type="button"
              onClick={() => void loadDuplicateGroups()}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#C5CFDC] border border-slate-200 dark:border-[#222B38] hover:bg-slate-100 dark:hover:bg-[#1A222E] rounded-lg whitespace-nowrap shrink-0"
            >
              {isTr ? 'Yeniden Tara' : 'Rescan'}
            </button>
          </div>

          {dupLoading ? (
            <div className="py-8 text-center text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
              {isTr ? 'SHA-256 grupları yükleniyor…' : 'Loading SHA-256 groups…'}
            </div>
          ) : dupGroups.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500 dark:text-[#8B98A9]">
              {isTr ? 'Aynı SHA-256 özetine sahip yinelenen tamamlanmış dosya bulunamadı.' : 'No duplicate completed files with matching SHA-256 digests.'}
            </div>
          ) : (
            <div className="space-y-4">
              {dupGroups.map((group) => (
                <div key={group.sha256} className="p-4 bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
                    <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-medium">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {group.files.length} {isTr ? 'kopya' : 'identical copies'} · {formatBytes(group.fileSizeBytes)}
                    </span>
                    <span className="text-slate-500 truncate max-w-md" title={group.sha256}>
                      SHA-256: {group.sha256.slice(0, 20)}…
                    </span>
                  </div>
                  <div className="divide-y divide-slate-200 dark:divide-[#222B38]">
                    {group.files.map((file) => (
                      <div key={file.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 dark:text-[#EEF2F6] truncate">{file.filename}</div>
                          <div className="text-[11px] font-mono text-slate-500 truncate">
                            {file.destinationPath || file.sourceDomain} · {localizeCategory(file.category, language)}
                          </div>
                        </div>
                        {confirmDeleteId === file.id ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleDeleteDuplicateFile(file.id)}
                              className="px-2.5 py-1 text-xs font-medium text-white bg-red-600 hover:bg-red-500 rounded-md whitespace-nowrap"
                            >
                              {isTr ? 'Silmeyi Onayla' : 'Confirm Delete'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-xs text-slate-500 hover:bg-slate-200 dark:hover:bg-[#1A222E] rounded-md"
                            >
                              {isTr ? 'Vazgeç' : 'Cancel'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(file.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs text-slate-600 dark:text-[#98A6B8] hover:text-red-600 hover:bg-slate-200/70 dark:hover:bg-[#1A222E] rounded-md shrink-0 whitespace-nowrap"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            {isTr ? 'Dosyayı Sil' : 'Delete Copy'}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
