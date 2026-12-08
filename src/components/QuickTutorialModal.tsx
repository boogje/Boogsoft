import { useEffect } from 'react';
import {
  CornerDownLeft,
  HelpCircle,
  Layers,
  MessageSquareText,
  Split,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import { ShortcutKey } from './ShortcutKey';

interface QuickTutorialModalProps {
  open: boolean;
  onClose: () => void;
  onDismissForever: () => void;
}

export function QuickTutorialModal({
  open,
  onClose,
  onDismissForever,
}: QuickTutorialModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tutorial-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <HelpCircle className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="tutorial-modal-title"
                className="font-display text-base font-bold text-slate-900 dark:text-slate-100"
              >
                Sneltoetsen op het keypad
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Bedien lesfases, lesdelen en observatienota&apos;s zonder muis
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Sluit uitleg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            {/* Left column: Lesdelen & Lesfases */}
            <div className="md:col-span-4 space-y-3">
              <div className="rounded-xl border border-violet-200 dark:border-violet-800/70 bg-violet-50/70 dark:bg-violet-950/25 p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-violet-900 dark:text-violet-200">
                  <Split className="w-3.5 h-3.5 shrink-0" />
                  <span>Lesdelen</span>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                  <li className="flex items-center gap-2">
                    <kbd className="w-6 h-6 rounded border border-b-2 border-violet-300 dark:border-violet-700 bg-white dark:bg-slate-900 font-mono-tabular font-bold text-violet-800 dark:text-violet-200 inline-flex items-center justify-center shrink-0">
                      /
                    </kbd>
                    <span>Nieuw lesdeel splitsen</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <kbd className="w-6 h-6 rounded border border-b-2 border-violet-300 dark:border-violet-700 bg-white dark:bg-slate-900 font-mono-tabular font-bold text-violet-800 dark:text-violet-200 inline-flex items-center justify-center shrink-0">
                      *
                    </kbd>
                    <span>Huidig lesdeel hernoemen</span>
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/25 p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-amber-900 dark:text-amber-200">
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  <span>Lesfases</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-700 dark:text-slate-300">
                  <div className="flex items-center gap-1.5">
                    <kbd className="w-5 h-5 rounded border border-b-2 border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 font-mono-tabular font-bold text-amber-800 dark:text-amber-200 inline-flex items-center justify-center shrink-0">
                      1
                    </kbd>
                    <span className="truncate">Organisatie</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <kbd className="w-5 h-5 rounded border border-b-2 border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 font-mono-tabular font-bold text-amber-800 dark:text-amber-200 inline-flex items-center justify-center shrink-0">
                      2
                    </kbd>
                    <span className="truncate">Instructie</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <kbd className="w-5 h-5 rounded border border-b-2 border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 font-mono-tabular font-bold text-amber-800 dark:text-amber-200 inline-flex items-center justify-center shrink-0">
                      3
                    </kbd>
                    <span className="truncate">Actief</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <kbd className="w-5 h-5 rounded border border-b-2 border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 font-mono-tabular font-bold text-amber-800 dark:text-amber-200 inline-flex items-center justify-center shrink-0">
                      0
                    </kbd>
                    <span className="truncate">Overig</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Center: Visual Keypad Diagram */}
            <div className="md:col-span-4 flex flex-col items-center">
              <div
                aria-label="Visueel schema van het numeriek keypad"
                className="w-full max-w-[216px] rounded-2xl border-2 border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-950 p-3 shadow-inner"
              >
                <div className="grid grid-cols-4 gap-1.5 text-xs font-mono-tabular font-bold select-none">
                  {/* Row 1: Num, /, *, - */}
                  <div className="h-9 rounded-lg border border-b-2 border-slate-300/70 dark:border-slate-800 bg-slate-200/70 dark:bg-slate-900/60 text-slate-400 dark:text-slate-600 flex items-center justify-center text-[10px]">
                    Num
                  </div>
                  <div
                    title="/ = Nieuw lesdeel"
                    className="h-9 rounded-lg border border-b-2 border-violet-400 dark:border-violet-600 bg-violet-100 dark:bg-violet-950/70 text-violet-900 dark:text-violet-200 flex items-center justify-center"
                  >
                    /
                  </div>
                  <div
                    title="* = Huidig lesdeel hernoemen"
                    className="h-9 rounded-lg border border-b-2 border-violet-400 dark:border-violet-600 bg-violet-100 dark:bg-violet-950/70 text-violet-900 dark:text-violet-200 flex items-center justify-center"
                  >
                    *
                  </div>
                  <div
                    title="- = Negatieve observatienota"
                    className="h-9 rounded-lg border border-b-2 border-rose-400 dark:border-rose-600 bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-200 flex items-center justify-center"
                  >
                    -
                  </div>

                  {/* Row 2 & 3: 7 8 9 | + (row-span-2), then 4 5 6 */}
                  <div className="h-9 rounded-lg border border-b-2 border-slate-300/60 dark:border-slate-800 bg-white/50 dark:bg-slate-900/40 text-slate-400 dark:text-slate-600 flex items-center justify-center">
                    7
                  </div>
                  <div className="h-9 rounded-lg border border-b-2 border-slate-300/60 dark:border-slate-800 bg-white/50 dark:bg-slate-900/40 text-slate-400 dark:text-slate-600 flex items-center justify-center">
                    8
                  </div>
                  <div className="h-9 rounded-lg border border-b-2 border-slate-300/60 dark:border-slate-800 bg-white/50 dark:bg-slate-900/40 text-slate-400 dark:text-slate-600 flex items-center justify-center">
                    9
                  </div>
                  <div
                    title="+ = Positieve observatienota"
                    className="row-span-2 rounded-lg border border-b-2 border-emerald-500 dark:border-emerald-600 bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200 flex items-center justify-center text-sm"
                  >
                    +
                  </div>

                  <div className="h-9 rounded-lg border border-b-2 border-slate-300/60 dark:border-slate-800 bg-white/50 dark:bg-slate-900/40 text-slate-400 dark:text-slate-600 flex items-center justify-center">
                    4
                  </div>
                  <div className="h-9 rounded-lg border border-b-2 border-slate-300/60 dark:border-slate-800 bg-white/50 dark:bg-slate-900/40 text-slate-400 dark:text-slate-600 flex items-center justify-center">
                    5
                  </div>
                  <div className="h-9 rounded-lg border border-b-2 border-slate-300/60 dark:border-slate-800 bg-white/50 dark:bg-slate-900/40 text-slate-400 dark:text-slate-600 flex items-center justify-center">
                    6
                  </div>

                  {/* Row 4 & 5: 1 2 3 | Enter (row-span-2), then 0 (col-span-2) . */}
                  <div
                    title="1 = Lesfase 1"
                    className="h-9 rounded-lg border border-b-2 border-amber-400 dark:border-amber-600 bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 flex items-center justify-center"
                  >
                    1
                  </div>
                  <div
                    title="2 = Lesfase 2"
                    className="h-9 rounded-lg border border-b-2 border-amber-400 dark:border-amber-600 bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 flex items-center justify-center"
                  >
                    2
                  </div>
                  <div
                    title="3 = Lesfase 3"
                    className="h-9 rounded-lg border border-b-2 border-amber-400 dark:border-amber-600 bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 flex items-center justify-center"
                  >
                    3
                  </div>
                  <div
                    title="Keypad Enter = Algemene nota"
                    className="row-span-2 rounded-lg border border-b-2 border-sky-400 dark:border-sky-600 bg-sky-100 dark:bg-sky-950/70 text-sky-900 dark:text-sky-200 flex flex-col items-center justify-center gap-0.5 text-[10px]"
                  >
                    <CornerDownLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Enter</span>
                  </div>

                  <div
                    title="0 = Overig / pauze"
                    className="col-span-2 h-9 rounded-lg border border-b-2 border-amber-400 dark:border-amber-600 bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 flex items-center justify-center"
                  >
                    0
                  </div>
                  <div className="h-9 rounded-lg border border-b-2 border-slate-300/60 dark:border-slate-800 bg-white/50 dark:bg-slate-900/40 text-slate-400 dark:text-slate-600 flex items-center justify-center">
                    .
                  </div>
                </div>
              </div>
              <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                <ShortcutKey label="Spatie" title="Start of pauzeer met Spatiebalk" />
                <span>Start / pauze</span>
              </div>
            </div>

            {/* Right column: Observatienota's */}
            <div className="md:col-span-4 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/20 p-3 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-emerald-900 dark:text-emerald-200">
                <MessageSquareText className="w-3.5 h-3.5 shrink-0" />
                <span>Observatienota&apos;s</span>
              </div>
              <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                <li className="flex items-center gap-2">
                  <kbd className="w-6 h-6 rounded border border-b-2 border-emerald-400 dark:border-emerald-700 bg-white dark:bg-slate-900 font-mono-tabular font-bold text-emerald-700 dark:text-emerald-300 inline-flex items-center justify-center shrink-0">
                    +
                  </kbd>
                  <ThumbsUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Positieve nota</span>
                </li>
                <li className="flex items-center gap-2">
                  <kbd className="w-6 h-6 rounded border border-b-2 border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 font-mono-tabular font-bold text-rose-700 dark:text-rose-300 inline-flex items-center justify-center shrink-0">
                    -
                  </kbd>
                  <ThumbsDown className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                  <span>Negatieve nota</span>
                </li>
                <li className="flex items-center gap-2">
                  <kbd className="px-1.5 h-6 rounded border border-b-2 border-sky-300 dark:border-sky-700 bg-white dark:bg-slate-900 font-mono-tabular font-bold text-sky-800 dark:text-sky-200 inline-flex items-center justify-center shrink-0 text-[10px]">
                    Enter
                  </kbd>
                  <span>Algemene nota</span>
                </li>
                <li className="pt-1 border-t border-emerald-200/70 dark:border-emerald-800/50 text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
                  <strong>Direct typen</strong>: neutrale nota op tijdstip (<kbd className="font-mono-tabular font-semibold">Enter</kbd> bewaart).
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-950/50 flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onDismissForever}
            className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
          >
            Niet meer automatisch tonen
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            Begrepen, ik kan starten
          </button>
        </div>
      </div>
    </div>
  );
}
