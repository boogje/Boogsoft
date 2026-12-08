import { FormEvent, RefObject, useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Clock,
  MessageSquarePlus,
  RefreshCw,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import { NoteSentiment, SessionStatus } from '../types/observation';
import { fmt } from '../utils/format';
import { ShortcutKey } from './ShortcutKey';

interface NoteComposerProps {
  status: SessionStatus;
  totalElapsed: number;
  sentiment: NoteSentiment;
  onSentimentChange: (sentiment: NoteSentiment) => void;
  lockTimestampTrigger?: number;
  onAddNote: (text: string, timestampMs: number, sentiment: NoteSentiment) => void;
  onAddGeneralNote: (text: string) => void;
  inputRef?: RefObject<HTMLInputElement | null>;
  generalInputRef?: RefObject<HTMLInputElement | null>;
}

export function NoteComposer({
  status,
  totalElapsed,
  sentiment,
  onSentimentChange,
  lockTimestampTrigger = 0,
  onAddNote,
  onAddGeneralNote,
  inputRef,
  generalInputRef,
}: NoteComposerProps) {
  const [text, setText] = useState('');
  const [lockedTimestampMs, setLockedTimestampMs] = useState<number | null>(null);
  const [generalText, setGeneralText] = useState('');
  const localRef = useRef<HTMLInputElement | null>(null);
  const localGeneralRef = useRef<HTMLInputElement | null>(null);
  const resolvedRef = inputRef ?? localRef;
  const resolvedGeneralRef = generalInputRef ?? localGeneralRef;
  const latestElapsedRef = useRef(totalElapsed);
  latestElapsedRef.current = totalElapsed;

  useEffect(() => {
    if (lockTimestampTrigger <= 0) return;
    setLockedTimestampMs((prev) => (prev !== null ? prev : latestElapsedRef.current));
  }, [lockTimestampTrigger]);

  const handleChange = (value: string) => {
    setText(value);
    if (value.trim().length > 0 && lockedTimestampMs === null) {
      setLockedTimestampMs(totalElapsed);
    } else if (value.trim().length === 0 && sentiment === 'neutral') {
      setLockedTimestampMs(null);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;

    const stamp = lockedTimestampMs !== null ? lockedTimestampMs : totalElapsed;
    onAddNote(trimmed, stamp, sentiment);
    setText('');
    setLockedTimestampMs(null);
    onSentimentChange('neutral');
    resolvedRef.current?.blur();
  };

  const handleGeneralSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = generalText.trim();
    if (!trimmed) return;

    onAddGeneralNote(trimmed);
    setGeneralText('');
    resolvedGeneralRef.current?.blur();
  };

  const isDisabled = status === 'idle';

  const inputAccentClass =
    sentiment === 'positive'
      ? 'border-emerald-500 dark:border-emerald-500 focus:ring-emerald-600'
      : sentiment === 'negative'
        ? 'border-rose-500 dark:border-rose-500 focus:ring-rose-600'
        : 'border-slate-300 dark:border-slate-700 focus:ring-emerald-600';

  const submitButtonClass =
    sentiment === 'positive'
      ? 'bg-emerald-600 hover:bg-emerald-700 text-white focus-visible:ring-emerald-600'
      : sentiment === 'negative'
        ? 'bg-rose-600 hover:bg-rose-700 text-white focus-visible:ring-rose-600'
        : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 focus-visible:ring-emerald-600';

  return (
    <section
      aria-label="Observatienotitie en algemene nota toevoegen"
      className="rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4 shadow-xs space-y-3"
    >
      {/* Timestamp-locked note */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor="observation-note-input"
              className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              Observatienota
            </label>

            {/* Sentiment segmented selector */}
            <div
              role="group"
              aria-label="Type observatienota"
              className="inline-flex rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/80 p-0.5 text-xs"
            >
              <button
                type="button"
                disabled={isDisabled}
                onClick={() => onSentimentChange('neutral')}
                aria-pressed={sentiment === 'neutral'}
                className={`px-2 py-1 rounded-md font-medium transition-colors disabled:opacity-50 ${
                  sentiment === 'neutral'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Neutraal
              </button>
              <button
                type="button"
                disabled={isDisabled}
                onClick={() => {
                  onSentimentChange('positive');
                  if (lockedTimestampMs === null) setLockedTimestampMs(totalElapsed);
                  resolvedRef.current?.focus();
                }}
                aria-pressed={sentiment === 'positive'}
                title="Positieve nota (sneltoets +)"
                className={`px-2 py-1 rounded-md font-medium inline-flex items-center gap-1 transition-colors disabled:opacity-50 ${
                  sentiment === 'positive'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50'
                }`}
              >
                <ThumbsUp className="w-3 h-3 shrink-0" />
                <span>+</span>
              </button>
              <button
                type="button"
                disabled={isDisabled}
                onClick={() => {
                  onSentimentChange('negative');
                  if (lockedTimestampMs === null) setLockedTimestampMs(totalElapsed);
                  resolvedRef.current?.focus();
                }}
                aria-pressed={sentiment === 'negative'}
                title="Negatieve nota (sneltoets -)"
                className={`px-2 py-1 rounded-md font-medium inline-flex items-center gap-1 transition-colors disabled:opacity-50 ${
                  sentiment === 'negative'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50'
                }`}
              >
                <ThumbsDown className="w-3 h-3 shrink-0" />
                <span>-</span>
              </button>
            </div>
          </div>

          {lockedTimestampMs !== null ? (
            <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span className="font-mono-tabular">
                Tijdstip vastgelegd op {fmt(lockedTimestampMs)}
              </span>
              <button
                type="button"
                onClick={() => setLockedTimestampMs(totalElapsed)}
                className="text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200 inline-flex items-center gap-1 underline underline-offset-2"
                title="Zet tijdstip op huidige lestijd"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Nu</span>
              </button>
            </div>
          ) : (
            <span className="text-xs text-slate-600 dark:text-slate-400 inline-flex flex-wrap items-center gap-1.5">
              <ShortcutKey label="+" tone="emerald" title="Positieve nota (+)" />
              <ShortcutKey label="-" tone="rose" title="Negatieve nota (-)" />
              <span>of typ direct ·</span>
              <ShortcutKey label="Enter" kind="enter" title="Bewaar nota met Enter" />
              <span>bewaart</span>
            </span>
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <input
            ref={resolvedRef}
            id="observation-note-input"
            type="text"
            value={text}
            onChange={(e) => handleChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                if (text.trim().length === 0) {
                  setLockedTimestampMs(null);
                  onSentimentChange('neutral');
                }
                resolvedRef.current?.blur();
              } else if (e.code === 'NumpadEnter' && text.trim().length === 0) {
                e.preventDefault();
                setLockedTimestampMs(null);
                onSentimentChange('neutral');
                resolvedGeneralRef.current?.focus();
              }
            }}
            disabled={isDisabled}
            placeholder={
              isDisabled
                ? "Start eerst de observatie om nota's toe te voegen…"
                : sentiment === 'positive'
                  ? 'Positieve nota… bv. Sterke feedback op houding, vlotte organisatie'
                  : sentiment === 'negative'
                    ? 'Negatieve nota / werkpunt… bv. Lange wachttijd bij wissel'
                    : 'Bv. Duidelijke feedback op houding, 4 groepjes snel gevormd…'
            }
            className={`flex-1 min-w-0 min-h-[44px] px-3.5 py-2.5 rounded-lg border bg-slate-100 dark:bg-slate-950 focus:bg-white dark:focus:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-500 disabled:opacity-50 focus:outline-none focus:ring-2 focus:border-transparent ${inputAccentClass}`}
          />
          <button
            type="submit"
            disabled={isDisabled || text.trim().length === 0}
            className={`min-h-[44px] px-4 py-2.5 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 ${submitButtonClass}`}
          >
            {sentiment === 'positive' ? (
              <ThumbsUp className="w-4 h-4" />
            ) : sentiment === 'negative' ? (
              <ThumbsDown className="w-4 h-4" />
            ) : (
              <MessageSquarePlus className="w-4 h-4" />
            )}
            <span>
              {sentiment === 'positive'
                ? 'Positieve nota'
                : sentiment === 'negative'
                  ? 'Negatieve nota'
                  : 'Nota toevoegen'}
            </span>
          </button>
        </form>
      </div>

      {/* General overarching note */}
      <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <label
            htmlFor="general-note-input"
            className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5"
          >
            <span>Algemene, overkoepelende nota</span>
          </label>

          <span className="text-xs text-slate-600 dark:text-slate-400 inline-flex flex-wrap items-center gap-1.5">
            <ShortcutKey
              label="Keypad Enter"
              kind="enter"
              tone="sky"
              title="Activeer dit tekstvak met Enter op het numeriek klavier"
            />
            <span>activeert,</span>
            <ShortcutKey label="Enter" kind="enter" title="Bewaar nota met Enter" />
            <span>bewaart</span>
          </span>
        </div>

        <form onSubmit={handleGeneralSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <input
            ref={resolvedGeneralRef}
            id="general-note-input"
            type="text"
            value={generalText}
            onChange={(e) => setGeneralText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                resolvedGeneralRef.current?.blur();
              }
            }}
            disabled={isDisabled}
            placeholder={
              isDisabled
                ? 'Start eerst de observatie om algemene nota’s toe te voegen…'
                : 'Bv. Sterk enthousiasme bij de leerlingen, veilige opstelling in de hele les…'
            }
            className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-950 focus:bg-white dark:focus:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-500 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-sky-600 focus:border-transparent"
          />
          <button
            type="submit"
            disabled={isDisabled || generalText.trim().length === 0}
            className="min-h-[44px] px-4 py-2.5 rounded-lg bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white disabled:opacity-40 disabled:cursor-not-allowed text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
          >
            <BookmarkPlus className="w-4 h-4" />
            <span>Algemene nota</span>
          </button>
        </form>
      </div>
    </section>
  );
}
