import { useState } from 'react';
import { Check, Copy, Link2, Loader2, Share2 } from 'lucide-react';
import { CATEGORY_STYLES } from '../constants/categories';
import {
  CategoryConfig,
  LessonInfo,
  LessonPart,
  LogEntry,
  TimelineSegment,
} from '../types/observation';
import {
  copyObservationReportToClipboard,
  fmt,
  getLessonPartDisplayName,
} from '../utils/format';
import { CategoryIcon } from './CategoryIcon';

interface ResultsSummaryProps {
  lessonInfo: LessonInfo;
  totalElapsed: number;
  accum: [number, number, number, number];
  categories: CategoryConfig[];
  lessonParts: LessonPart[];
  timelineSegments: TimelineSegment[];
  logs: LogEntry[];
  shareUrl?: string | null;
  isSharing?: boolean;
  onGenerateShareLink?: () => Promise<string | null>;
  embedded?: boolean;
}

export function ResultsSummary({
  lessonInfo,
  totalElapsed,
  accum,
  categories,
  lessonParts,
  timelineSegments,
  logs,
  shareUrl = null,
  isSharing = false,
  onGenerateShareLink,
  embedded = false,
}: ResultsSummaryProps) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');
  const [linkCopyState, setLinkCopyState] = useState<'idle' | 'copied' | 'error'>('idle');

  const payload = {
    lessonInfo,
    totalElapsed,
    accum,
    categories,
    lessonParts,
    timelineSegments,
    logs,
  };

  const handleCopy = async () => {
    try {
      await copyObservationReportToClipboard(payload);
      setCopyState('copied');
      setTimeout(() => setCopyState('idle'), 2500);
    } catch {
      setCopyState('error');
      setTimeout(() => setCopyState('idle'), 3000);
    }
  };

  const handleShare = async () => {
    if (!onGenerateShareLink || isSharing) return;
    const url = await onGenerateShareLink();
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setLinkCopyState('copied');
      setTimeout(() => setLinkCopyState('idle'), 3000);
    } catch {
      setLinkCopyState('idle');
    }
  };

  const handleCopyShareUrl = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setLinkCopyState('copied');
      setTimeout(() => setLinkCopyState('idle'), 2500);
    } catch {
      setLinkCopyState('error');
      setTimeout(() => setLinkCopyState('idle'), 3000);
    }
  };

  const safeTotal = totalElapsed > 0 ? totalElapsed : 1;

  const overviewContent = (
    <>
      {/* Category breakdown */}
      <div className="space-y-3">
        <h3 className="text-xs font-semibold tracking-wide text-slate-600 dark:text-slate-400">
          Verdeling per lesfase
        </h3>
        <div className="space-y-2.5">
          {categories.map((cat, idx) => {
            const ms = accum[idx] ?? 0;
            const pct = totalElapsed > 0 ? (ms / safeTotal) * 100 : 0;
            const styles = CATEGORY_STYLES[cat.id];

            return (
              <div key={cat.id} className="space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200">
                    <CategoryIcon
                      catId={cat.id}
                      className={`w-4 h-4 shrink-0 ${styles.textAccent}`}
                    />
                    <span>{cat.name}</span>
                  </div>
                  <div className="font-mono-tabular text-slate-800 dark:text-slate-300">
                    <span>{fmt(ms)}</span>
                    <span className="text-slate-500 dark:text-slate-400 ml-2">
                      ({pct.toFixed(1)}%)
                    </span>
                  </div>
                </div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full ${styles.barBg}`}
                    style={{ width: `${Math.min(100, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Lesson parts table (restricted to durations) */}
      {lessonParts.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-xs font-semibold tracking-wide text-slate-600 dark:text-slate-400">
            Overzicht lesdelen
          </h3>
          <div className="overflow-x-auto border border-slate-300 dark:border-slate-800 rounded-lg">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-100 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-400 border-b border-slate-300 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Lesdeel</th>
                  <th className="py-2.5 px-3 font-medium text-right">Duur</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {lessonParts.map((part) => {
                  const end = part.end !== null ? part.end : totalElapsed;
                  const dur = Math.max(0, end - part.start);
                  return (
                    <tr key={part.id} className="text-slate-800 dark:text-slate-200">
                      <td className="py-2.5 px-3 font-medium">
                        {getLessonPartDisplayName(part)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-tabular font-semibold">
                        {fmt(dur)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );

  if (embedded) {
    return <div className="space-y-6">{overviewContent}</div>;
  }

  return (
    <section
      aria-label="Resultaten en export"
      className="rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-6 shadow-xs"
    >
      <div className="space-y-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              Resultaten &amp; rapportage
            </h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              Totale geregistreerde lesduur:{' '}
              <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                {fmt(totalElapsed)}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onGenerateShareLink && (
              <button
                type="button"
                onClick={handleShare}
                disabled={isSharing}
                aria-label={
                  isSharing
                    ? 'Link maken'
                    : linkCopyState === 'copied'
                      ? 'Link gekopieerd'
                      : shareUrl
                        ? 'Deellink bijwerken'
                        : 'Deel via link'
                }
                title={
                  isSharing
                    ? 'Link maken…'
                    : linkCopyState === 'copied'
                      ? 'Link gekopieerd'
                      : shareUrl
                        ? 'Deellink bijwerken'
                        : 'Deel via link'
                }
                className="min-h-[40px] min-w-[40px] px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-60 text-slate-900 dark:text-slate-100 inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                {isSharing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : linkCopyState === 'copied' ? (
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Share2 className="w-4 h-4" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleCopy}
              aria-label={
                copyState === 'copied'
                  ? 'Gekopieerd'
                  : copyState === 'error'
                    ? 'Kopiëren mislukt'
                    : 'Kopieer naar klembord'
              }
              title={
                copyState === 'copied'
                  ? 'Gekopieerd naar klembord'
                  : copyState === 'error'
                    ? 'Kopiëren mislukt'
                    : 'Kopieer naar klembord'
              }
              className="min-h-[40px] min-w-[40px] px-2.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              {copyState === 'copied' ? (
                <Check className="w-4 h-4" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {shareUrl && (
          <div className="rounded-lg border border-emerald-300/80 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-emerald-900 dark:text-emerald-200 inline-flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 shrink-0" />
                <span>Deelbare link klaar</span>
              </span>
              <span className="text-[11px] text-emerald-800/90 dark:text-emerald-300/90">
                Wie de link opent kan de info bekijken en (indien ingelogd) opslaan in eigen account.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Deelbare observatielink"
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 text-xs font-mono-tabular text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <button
                type="button"
                onClick={handleCopyShareUrl}
                aria-label={linkCopyState === 'copied' ? 'Link gekopieerd' : 'Kopieer link'}
                title={linkCopyState === 'copied' ? 'Link gekopieerd' : 'Kopieer link'}
                className="min-h-[34px] min-w-[34px] px-2.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center justify-center shrink-0 transition-colors"
              >
                {linkCopyState === 'copied' ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        )}
      </div>

      {overviewContent}
    </section>
  );
}
