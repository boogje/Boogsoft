import { useState } from 'react';
import {
  ArrowRight,
  BookmarkCheck,
  Calendar,
  Check,
  Copy,
  FolderPlus,
  Loader2,
  LogIn,
  MapPin,
  Share2,
  User as UserIcon,
} from 'lucide-react';
import { normalizeCategories, normalizeLogs } from '../constants/categories';
import { SharedObservationData } from '../services/observationsCloud';
import { copyObservationReportToClipboard, fmt } from '../utils/format';
import { LogbookPanel } from './LogbookPanel';
import { ResultsSummary } from './ResultsSummary';
import { TimelineBar } from './TimelineBar';

interface SharedObservationViewProps {
  shareId: string;
  loading: boolean;
  error: string | null;
  observation: SharedObservationData | null;
  userEmail: string | null;
  authReady: boolean;
  isSavingCopy: boolean;
  savedCopyId: string | null;
  onSaveToAccount: () => Promise<void>;
  onOpenSavedCopy: (obsId: string) => void;
  onExitSharedView: () => void;
}

function formatSharedStartDate(obs: SharedObservationData): string | null {
  const startLog = obs.logs?.find((l) => l.kind === 'start');
  const match = startLog?.text.match(/\((\d{2}\/\d{2}\/\d{4}\s+om\s+\d{2}:\d{2})\)/);
  if (match?.[1]) {
    return match[1];
  }
  const d = new Date(obs.createdAt);
  if (Number.isNaN(d.getTime())) return null;
  const datePart = d.toLocaleDateString('nl-BE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const timePart = d.toLocaleTimeString('nl-BE', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${datePart} om ${timePart}`;
}

export function SharedObservationView({
  shareId,
  loading,
  error,
  observation,
  userEmail,
  authReady,
  isSavingCopy,
  savedCopyId,
  onSaveToAccount,
  onOpenSavedCopy,
  onExitSharedView,
}: SharedObservationViewProps) {
  const [actionError, setActionError] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-3 shadow-xs">
          <Loader2 className="w-7 h-7 animate-spin text-emerald-600 mx-auto" />
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            Gedeelde observatie laden…
          </p>
        </div>
      </div>
    );
  }

  if (error || !observation) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-14">
        <div className="rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 text-center space-y-4 shadow-xs">
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
            Observatie niet gevonden
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {error ??
              `De opgevraagde deellink (${shareId}) bestaat niet of is niet langer beschikbaar.`}
          </p>
          <button
            type="button"
            onClick={onExitSharedView}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
          >
            <span>Naar Lestimer Observatie</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  const resolvedCategories = normalizeCategories(observation.categories);
  const resolvedLogs = normalizeLogs(observation.logs);
  const startLabel = formatSharedStartDate(observation);

  const handleSaveClick = async () => {
    setActionError(null);
    try {
      await onSaveToAccount();
    } catch {
      setActionError('Opslaan in je account is mislukt. Probeer het opnieuw.');
    }
  };

  const handleCopyReport = async () => {
    try {
      await copyObservationReportToClipboard({
        lessonInfo: observation.lessonInfo,
        totalElapsed: observation.totalElapsed,
        accum: observation.accum,
        categories: resolvedCategories,
        lessonParts: observation.lessonParts,
        timelineSegments: observation.timelineSegments,
        logs: resolvedLogs,
      });
      setCopyState('copied');
      setTimeout(() => setCopyState('idle'), 2500);
    } catch {
      setCopyState('error');
      setTimeout(() => setCopyState('idle'), 3000);
    }
  };

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5">
      {/* Shared observation context + Save to own account bar */}
      <section
        aria-label="Gedeelde observatie"
        className="rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs"
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <Share2 className="w-3.5 h-3.5 shrink-0" />
              <span>Gedeelde lesobservatie · Alleen-lezen</span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 truncate">
              {observation.lessonInfo.title}
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <UserIcon className="w-3.5 h-3.5 shrink-0" />
                <span>Lesgever: {observation.lessonInfo.teacher}</span>
              </span>
              {observation.lessonInfo.observer?.trim() && (
                <span>Observator: {observation.lessonInfo.observer}</span>
              )}
              {observation.lessonInfo.location?.trim() && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>{observation.lessonInfo.location}</span>
                </span>
              )}
              {observation.lessonInfo.classGroup?.trim() && (
                <span>Klasgroep: {observation.lessonInfo.classGroup}</span>
              )}
              {startLabel && (
                <span className="inline-flex items-center gap-1 font-mono-tabular">
                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                  <span>{startLabel}</span>
                </span>
              )}
              <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                Duur: {fmt(observation.totalElapsed)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {authReady &&
              (savedCopyId ? (
                <>
                  <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-xs sm:text-sm font-medium text-emerald-800 dark:text-emerald-200">
                    <BookmarkCheck className="w-4 h-4 shrink-0" />
                    <span>Opgeslagen in je account</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenSavedCopy(savedCopyId)}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <span>Open mijn kopie</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </>
              ) : userEmail ? (
                <button
                  type="button"
                  onClick={handleSaveClick}
                  disabled={isSavingCopy}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  {isSavingCopy ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Opslaan…</span>
                    </>
                  ) : (
                    <>
                      <FolderPlus className="w-4 h-4" />
                      <span>Opslaan in mijn account</span>
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSaveClick}
                  disabled={isSavingCopy}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-slate-200 disabled:opacity-60 text-white dark:text-slate-900 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  {isSavingCopy ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Inloggen &amp; opslaan…</span>
                    </>
                  ) : (
                    <>
                      <LogIn className="w-4 h-4" />
                      <span>Inloggen &amp; opslaan in account</span>
                    </>
                  )}
                </button>
              ))}

            <button
              type="button"
              onClick={handleCopyReport}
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
              className="min-h-[42px] min-w-[42px] px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 inline-flex items-center justify-center transition-colors"
            >
              {copyState === 'copied' ? (
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={onExitSharedView}
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
            >
              Eigen observatie starten
            </button>
          </div>
        </div>

        {actionError && (
          <div
            role="alert"
            className="mt-3 px-3 py-2 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-800 dark:text-rose-200"
          >
            {actionError}
          </div>
        )}
      </section>

      <TimelineBar
        totalElapsed={observation.totalElapsed}
        segments={observation.timelineSegments}
        lessonParts={observation.lessonParts}
        categories={resolvedCategories}
        logs={resolvedLogs}
        status={observation.status ?? 'stopped'}
        readOnly
      >
        <ResultsSummary
          lessonInfo={observation.lessonInfo}
          totalElapsed={observation.totalElapsed}
          accum={observation.accum}
          categories={resolvedCategories}
          lessonParts={observation.lessonParts}
          timelineSegments={observation.timelineSegments}
          logs={resolvedLogs}
          embedded
        />
      </TimelineBar>

      <LogbookPanel
        logs={resolvedLogs}
        lessonParts={observation.lessonParts}
        timelineSegments={observation.timelineSegments}
        totalElapsed={observation.totalElapsed}
        categories={resolvedCategories}
        readOnly
        isStopped
        fullWidth
      />
    </div>
  );
}
