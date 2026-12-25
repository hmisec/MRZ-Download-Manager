import { useState } from 'react';
import { ShieldCheck, AlertTriangle, CheckCircle2, XCircle, Info } from 'lucide-react';
import type { DownloadItem, VerificationRecord } from '../types';
import type { Translations } from '../i18n';
import { formatBytes, formatShortDate } from '../utils/format';

interface SecurityCenterViewProps {
  downloads: DownloadItem[];
  verifications: VerificationRecord[];
  language: 'en' | 'tr';
  t: Translations;
  onVerify: (id: string, expectedChecksum?: string) => Promise<void>;
}

export function SecurityCenterView({
  downloads,
  verifications,
  language,
  t,
  onVerify,
}: SecurityCenterViewProps) {
  const isTr = language === 'tr';
  const completed = downloads.filter((d) => d.status === 'Completed');
  const [selectedId, setSelectedId] = useState(completed[0]?.id || '');
  const [expectedHex, setExpectedHex] = useState('');
  const [busy, setBusy] = useState(false);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = selectedId || completed[0]?.id;
    if (!targetId) return;
    setBusy(true);
    try {
      await onVerify(targetId, expectedHex.trim() || undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900 dark:text-[#EEF2F6]">{t.security.title}</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-[#8B98A9]">{t.security.subtitle}</p>
      </div>

      <div className="p-4 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl flex items-start gap-3">
        <Info className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />
        <div className="text-xs leading-relaxed text-slate-600 dark:text-[#98A6B8]">
          <span className="font-semibold text-slate-900 dark:text-[#EEF2F6]">{t.security.noticeTitle}: </span>
          {t.security.noticeBody}
        </div>
      </div>

      <div className="p-5 bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl space-y-4">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-[#EEF2F6] inline-flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-blue-500" />
          {t.security.checkFileTitle}
        </h3>

        {completed.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-[#8B98A9]">{t.security.noCompleted}</p>
        ) : (
          <form onSubmit={handleVerify} className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <select
              value={selectedId || completed[0]?.id}
              onChange={(e) => setSelectedId(e.target.value)}
              className="lg:col-span-4 px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
            >
              {completed.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.filename} ({formatBytes(d.totalBytes)})
                </option>
              ))}
            </select>
            <input
              type="text"
              value={expectedHex}
              onChange={(e) => setExpectedHex(e.target.value)}
              placeholder={t.security.expectedChecksum}
              className="lg:col-span-6 px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-[#0B0F14] border border-slate-200 dark:border-[#222B38] rounded-lg text-slate-900 dark:text-[#EEF2F6]"
            />
            <button
              type="submit"
              disabled={busy}
              className="lg:col-span-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0"
            >
              {t.security.verifyButton}
            </button>
          </form>
        )}
      </div>

      <div className="bg-white dark:bg-[#11161E] border border-slate-200 dark:border-[#222B38] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#222B38]">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-[#EEF2F6]">{t.security.historyTitle}</h3>
        </div>
        {verifications.length === 0 ? (
          <div className="p-6 text-sm text-slate-500 dark:text-[#8B98A9]">{t.security.noHistory}</div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-[#222B38]">
            {verifications.map((rec) => {
              const isVerified = rec.status === 'verified';
              const isMismatch = rec.status === 'mismatch';
              const isWarn = rec.status === 'warning' || rec.isExecutableWarning || rec.mimeMismatchWarning;
              return (
                <div key={rec.id} className="p-5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-medium text-slate-900 dark:text-[#EEF2F6] truncate">
                      {rec.filename}
                    </div>
                    <div
                      className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                        isMismatch
                          ? 'text-red-600 dark:text-red-400'
                          : isVerified
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : isWarn
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-600 dark:text-[#98A6B8]'
                      }`}
                    >
                      {isMismatch ? (
                        <XCircle className="w-3.5 h-3.5" />
                      ) : isVerified ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : isWarn ? (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      ) : (
                        <ShieldCheck className="w-3.5 h-3.5" />
                      )}
                      {t.verification[rec.status]}
                    </div>
                  </div>

                  <div className="text-xs text-slate-500 dark:text-[#8B98A9] font-mono tabular-nums">
                    {formatBytes(rec.fileSizeBytes)} · {rec.sourceDomain} · {formatShortDate(rec.checkedAt, language)}
                    {rec.detectedSignature ? ` · ${rec.detectedSignature}` : ''}
                  </div>

                  <div className="text-[11px] text-slate-500 dark:text-[#8B98A9]">
                    {isTr ? 'Dijital İmza:' : 'Digital Signature:'}{' '}
                    <span>{isTr ? 'Windows yerel derlemesinde kontrol edilir' : 'Checked in native Windows build'}</span>
                    <span aria-hidden="true"> · </span>
                    {isTr ? 'Antivirüs:' : 'Antivirus:'}{' '}
                    <span>{isTr ? 'Bu önizlemede taranmadı' : 'Not scanned in preview'}</span>
                  </div>

                  {rec.mimeMismatchWarning && (
                    <div className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      {isTr
                        ? `Uzantı ile tespit edilen dosya türü uyuşmuyor (${rec.detectedMime}).`
                        : `File extension does not match detected content type (${rec.detectedMime}).`}
                    </div>
                  )}

                  {rec.sha256 && (
                    <div className="text-[11px] font-mono text-slate-600 dark:text-[#98A6B8] break-all">
                      SHA-256: {rec.sha256}
                    </div>
                  )}
                  {rec.sha512 && (
                    <div className="text-[11px] font-mono text-slate-500 dark:text-[#7A889A] break-all">
                      SHA-512: {rec.sha512}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
