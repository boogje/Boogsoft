import { CornerDownLeft } from 'lucide-react';

interface ShortcutKeyProps {
  label: string;
  kind?: 'keypad' | 'keyboard' | 'enter';
  tone?: 'neutral' | 'emerald' | 'amber' | 'rose' | 'sky';
  title?: string;
}

function KeypadIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="2" y="1.5" width="12" height="13" rx="2" />
      <rect x="4.1" y="3.6" width="1.8" height="1.8" rx="0.4" fill="currentColor" stroke="none" />
      <rect x="7.1" y="3.6" width="1.8" height="1.8" rx="0.4" fill="currentColor" stroke="none" />
      <rect x="10.1" y="3.6" width="1.8" height="1.8" rx="0.4" fill="currentColor" stroke="none" />
      <rect x="4.1" y="6.6" width="1.8" height="1.8" rx="0.4" fill="currentColor" stroke="none" />
      <rect x="7.1" y="6.6" width="1.8" height="1.8" rx="0.4" fill="currentColor" stroke="none" />
      <rect x="10.1" y="6.6" width="1.8" height="1.8" rx="0.4" fill="currentColor" stroke="none" />
      <rect x="4.1" y="9.6" width="1.8" height="1.8" rx="0.4" fill="currentColor" stroke="none" />
      <rect x="7.1" y="9.6" width="1.8" height="1.8" rx="0.4" fill="currentColor" stroke="none" />
      <rect x="10.1" y="9.6" width="1.8" height="2.8" rx="0.4" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function ShortcutKey({
  label,
  kind = 'keypad',
  tone = 'neutral',
  title,
}: ShortcutKeyProps) {
  const toneClasses = {
    neutral:
      'border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200',
    emerald:
      'border-emerald-400/50 bg-emerald-700/60 text-emerald-50',
    amber:
      'border-amber-700/35 bg-amber-600/35 text-slate-950',
    rose:
      'border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-200',
    sky:
      'border-sky-300 dark:border-sky-700 bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-200',
  }[tone];

  return (
    <kbd
      title={title ?? `Sneltoets: ${label}`}
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-b-2 text-[11px] font-mono-tabular font-semibold leading-none shrink-0 ${toneClasses}`}
    >
      {kind === 'enter' ? (
        <CornerDownLeft className="w-3 h-3 opacity-80 shrink-0" aria-hidden="true" />
      ) : (
        <KeypadIcon className="w-3.5 h-3.5 opacity-85 shrink-0" />
      )}
      <span>{label}</span>
    </kbd>
  );
}
