import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Er trad een onverwachte fout op.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Er is een probleem opgetreden bij het verbinden of opslaan.';
      if (this.state.message.includes('Missing or insufficient permissions')) {
        friendly = 'Geen toegang tot de online observatiegegevens. Controleer of je bent aangemeld met het juiste Google-account.';
      } else if (this.state.message.includes('Quota exceeded')) {
        friendly = 'Het dagelijkse gratis gebruikslimiet van de database is bereikt. Morgen wordt dit automatisch gereset.';
      }

      return (
        <div className="min-h-screen flex items-center justify-center p-4 bg-slate-200 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
          <div className="max-w-md w-full rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <h1 className="font-display text-lg font-bold">
                Er ging iets mis
              </h1>
            </div>
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {friendly}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[42px] px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-medium inline-flex items-center gap-2 hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Pagina herladen</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
