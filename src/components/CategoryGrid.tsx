import { CheckCircle2 } from 'lucide-react';
import { CATEGORY_STYLES } from '../constants/categories';
import { CategoryConfig, CategoryId, SessionStatus } from '../types/observation';
import { fmt } from '../utils/format';
import { CategoryIcon } from './CategoryIcon';
import { ShortcutKey } from './ShortcutKey';

interface CategoryGridProps {
  categories: CategoryConfig[];
  accum: [number, number, number, number];
  totalElapsed: number;
  activeCat: CategoryId;
  status: SessionStatus;
  compact?: boolean;
  onSelectCategory: (catId: CategoryId) => void;
}

export function CategoryGrid({
  categories,
  accum,
  totalElapsed,
  activeCat,
  status,
  compact = false,
  onSelectCategory,
}: CategoryGridProps) {
  const safeTotal = totalElapsed > 0 ? totalElapsed : 1;
  const isInteractive = status === 'running' || status === 'idle';

  return (
    <section
      aria-label="Observatielesfases"
      className={
        compact
          ? 'grid grid-cols-2 grid-rows-2 gap-2.5 h-full min-h-0'
          : 'grid grid-cols-1 sm:grid-cols-2 gap-3.5'
      }
    >
      {categories.map((cat) => {
        const isActive = activeCat === cat.id;
        const ms = accum[cat.id] ?? 0;
        const pct = totalElapsed > 0 ? (ms / safeTotal) * 100 : 0;
        const styles = CATEGORY_STYLES[cat.id];
        const hasDescription = Boolean(cat.description?.trim());

        return (
          <button
            key={cat.id}
            type="button"
            onClick={() => onSelectCategory(cat.id)}
            disabled={!isInteractive && status !== 'paused'}
            aria-pressed={isActive}
            className={`group relative text-left rounded-xl overflow-hidden transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
              isActive ? 'border-[6px]' : 'border-2'
            } ${
              compact
                ? `${isActive ? 'p-2' : 'p-3'} h-full min-h-[124px]`
                : `${isActive ? 'p-3' : 'p-4'} min-h-[164px]`
            } ${
              isActive
                ? `${styles.surfaceActive} ${styles.borderActive} shadow-md`
                : `${styles.surfaceIdle} ${styles.borderIdle} shadow-xs`
            } ${status === 'stopped' ? 'opacity-90 cursor-default' : 'cursor-pointer active:scale-[0.99]'}`}
          >
            {/* Proportional fill indicator */}
            <div
              className={`absolute inset-y-0 left-0 ${styles.fillBg} pointer-events-none transition-[width] duration-200`}
              style={{ width: `${Math.min(100, pct)}%` }}
              aria-hidden="true"
            />

            {!compact && (
              <div className="absolute top-3 right-3 z-10">
                <ShortcutKey label={cat.shortcut} title={`Sneltoets ${cat.shortcut}`} />
              </div>
            )}

            {/* Hover-only extra explanation */}
            {!compact && hasDescription && (
              <div
                className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150 absolute inset-x-3 top-2.5 z-20 rounded-lg border border-slate-300/90 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs px-3 py-1.5 shadow-md text-xs text-slate-700 dark:text-slate-200 text-center leading-snug"
              >
                {cat.description}
              </div>
            )}

            <div
              className={`relative z-10 flex flex-col justify-between h-full ${
                compact ? 'gap-2' : 'gap-3'
              }`}
            >
              {/* Centered large icon + title below */}
              <div
                className={`flex-1 flex flex-col items-center justify-center text-center ${
                  compact ? 'gap-1.5 pt-0.5' : 'gap-2.5 pt-1'
                }`}
              >
                <div
                  className={`rounded-2xl flex items-center justify-center shrink-0 shadow-xs border border-white/60 dark:border-slate-950/40 bg-white/75 dark:bg-slate-900/70 ${styles.textAccent} ${
                    compact ? 'w-14 h-14 sm:w-16 sm:h-16' : 'w-18 h-18 sm:w-20 sm:h-20'
                  }`}
                >
                  <CategoryIcon
                    catId={cat.id}
                    className={compact ? 'w-8 h-8 sm:w-9 sm:h-9' : 'w-9 h-9 sm:w-11 sm:h-11'}
                  />
                </div>
                <div
                  className={`font-display font-semibold text-slate-900 dark:text-slate-100 leading-tight px-1 ${
                    compact ? 'text-sm sm:text-base line-clamp-2' : 'text-base sm:text-lg'
                  }`}
                >
                  {cat.name}
                </div>
                {compact && hasDescription && (
                  <span className="sr-only">{cat.description}</span>
                )}
              </div>

              {/* Bottom metrics row */}
              <div className="flex items-end justify-between gap-2 pt-0.5">
                <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium">
                  <span className="font-mono-tabular text-slate-800 dark:text-slate-200">
                    {pct.toFixed(1)}%
                  </span>
                  {isActive && status !== 'stopped' && (
                    <span className={`inline-flex items-center gap-1 ${styles.textAccent}`}>
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      {!compact && (
                        <span>{status === 'paused' ? 'Geselecteerd' : 'Actief'}</span>
                      )}
                    </span>
                  )}
                </div>

                <div
                  className={`font-mono-tabular font-bold tracking-tight text-slate-900 dark:text-slate-100 ${
                    compact ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'
                  }`}
                >
                  {fmt(ms)}
                </div>
              </div>
            </div>
          </button>
        );
      })}
    </section>
  );
}
