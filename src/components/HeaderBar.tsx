import { useEffect, useRef, useState } from 'react';
import {
  Check,
  HelpCircle,
  LayoutPanelTop,
  LogIn,
  LogOut,
  Moon,
  RotateCcw,
  Smartphone,
  SpellCheck2,
  Sun,
  User,
} from 'lucide-react';

interface HeaderBarProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenTutorial?: () => void;
  onRequestReset?: () => void;
  userEmail: string | null;
  authReady: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  viewMode?: 'mobile' | 'full';
  onToggleViewMode?: () => void;
  autoSpellCheck?: boolean;
  onToggleAutoSpellCheck?: () => void;
}

export function HeaderBar({
  isDark,
  onToggleTheme,
  onOpenTutorial,
  onRequestReset,
  userEmail,
  authReady,
  onSignIn,
  onSignOut,
  viewMode,
  onToggleViewMode,
  autoSpellCheck,
  onToggleAutoSpellCheck,
}: HeaderBarProps) {
  const isCompact = viewMode === 'mobile';
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!userEmail) {
      setAccountOpen(false);
    }
  }, [userEmail]);

  useEffect(() => {
    if (!accountOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAccountOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [accountOpen]);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-300 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm shadow-xs shrink-0">
      <div
        className={`max-w-7xl mx-auto px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-6 ${
          isCompact ? 'h-12 sm:h-14' : 'h-14'
        }`}
      >
        <div className="font-display text-sm sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
          <span className="sm:hidden">Lestimer</span>
          <span className="hidden sm:inline">Lestimer Observatie</span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {onToggleAutoSpellCheck && typeof autoSpellCheck === 'boolean' && (
            <button
              type="button"
              onClick={onToggleAutoSpellCheck}
              aria-pressed={autoSpellCheck}
              aria-label={
                autoSpellCheck
                  ? 'Automatische spellingcheck voor alle nota’s staat aan'
                  : 'Automatische spellingcheck voor alle nota’s staat uit'
              }
              title={
                autoSpellCheck
                  ? 'Automatische spellingcheck staat aan: snelle controle tijdens de les + gebundelde AI-eindcontrole bij stoppen'
                  : 'Automatische spellingcheck voor alle nota’s staat uit (klik om in te schakelen)'
              }
              className={`px-2.5 py-1.5 rounded-lg border text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                isCompact
                  ? 'min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px]'
                  : 'min-h-[40px] min-w-[40px]'
              } ${
                autoSpellCheck
                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/60'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <SpellCheck2 className="w-4 h-4 shrink-0" />
              <span className={isCompact ? 'hidden' : 'hidden lg:inline'}>Spellingcheck</span>
            </button>
          )}

          {onToggleViewMode && viewMode && (
            <button
              type="button"
              onClick={onToggleViewMode}
              className={`px-2.5 py-1.5 rounded-lg border text-xs sm:text-sm font-medium inline-flex items-center justify-center transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                isCompact ? 'min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px]' : 'min-h-[40px] min-w-[40px]'
              } border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700`}
              aria-label={
                isCompact
                  ? 'Schakel naar volledige versie'
                  : 'Schakel naar eenvoudige mobiele versie'
              }
              title={
                isCompact
                  ? "Schakel naar volledige versie (inclusief notities, observatienota's en bewerken)"
                  : 'Schakel naar eenvoudige mobiele versie'
              }
            >
              {isCompact ? (
                <LayoutPanelTop className="w-4 h-4 shrink-0" />
              ) : (
                <Smartphone className="w-4 h-4 shrink-0" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            className={`px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs sm:text-sm font-medium inline-flex items-center justify-center transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
              isCompact ? 'min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px]' : 'min-h-[40px] min-w-[40px]'
            }`}
            aria-label={isDark ? 'Schakel naar lichte modus' : 'Schakel naar donkere modus'}
            title={isDark ? 'Lichte modus' : 'Donkere modus'}
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {onOpenTutorial && (
            <button
              type="button"
              onClick={onOpenTutorial}
              className={`px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs sm:text-sm font-medium inline-flex items-center justify-center transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                isCompact ? 'min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px]' : 'min-h-[40px] min-w-[40px]'
              }`}
              aria-label="Hoe werkt het? Open uitleg en sneltoetsen"
              title="Hoe werkt het?"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          )}

          {onRequestReset && (
            <button
              type="button"
              onClick={onRequestReset}
              className={`px-2.5 sm:px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                isCompact ? 'min-h-[36px] sm:min-h-[40px]' : 'min-h-[40px]'
              }`}
              aria-label="Nieuwe les"
              title="Nieuwe les"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className={isCompact ? 'hidden sm:inline' : ''}>Nieuwe les</span>
            </button>
          )}

          {!isCompact && authReady && (
            <div className="ml-2 sm:ml-3 pl-2.5 sm:pl-3.5 border-l border-slate-200 dark:border-slate-800 flex items-center shrink-0">
              {userEmail ? (
                <div className="relative" ref={accountRef}>
                  <button
                    type="button"
                    onClick={() => setAccountOpen((prev) => !prev)}
                    aria-expanded={accountOpen}
                    aria-haspopup="menu"
                    aria-label={`Account aangemeld (${userEmail})`}
                    title={`Aangemeld als ${userEmail}`}
                    className={`min-h-[40px] min-w-[40px] px-2.5 py-1.5 rounded-lg border text-xs sm:text-sm font-medium inline-flex items-center justify-center transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                      accountOpen
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <span className="relative inline-flex items-center justify-center">
                      <User className="w-4 h-4 shrink-0" />
                      <span
                        className="absolute -right-1.5 -bottom-1.5 w-3.5 h-3.5 rounded-full bg-emerald-600 text-white ring-2 ring-slate-100 dark:ring-slate-800 flex items-center justify-center"
                        aria-hidden="true"
                      >
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                    </span>
                  </button>

                  {accountOpen && (
                    <div
                      role="menu"
                      aria-label="Accountmenu"
                      className="absolute right-0 mt-2 w-64 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg p-3 space-y-2.5 z-50"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                          <Check className="w-3 h-3 shrink-0" />
                          <span>Aangemeld</span>
                        </div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 break-all">
                          {userEmail}
                        </div>
                      </div>

                      <div className="border-t border-slate-200 dark:border-slate-800 pt-2">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setAccountOpen(false);
                            onSignOut();
                          }}
                          className="w-full min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-2 transition-colors"
                        >
                          <LogOut className="w-4 h-4 shrink-0 text-slate-500 dark:text-slate-400" />
                          <span>Uitloggen</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Inloggen</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
