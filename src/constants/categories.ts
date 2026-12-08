import { CategoryConfig, CategoryId, LogEntry } from '../types/observation';

export const DEFAULT_CATEGORIES: CategoryConfig[] = [
  {
    id: 0,
    name: 'Organisatie',
    description: 'Opstelling, materiaal klaarzetten, groepjes verdelen en wissels.',
    colorHex: '#D97706',
    shortcut: '1',
  },
  {
    id: 1,
    name: 'Instructie',
    description: 'Klassikale uitleg, demonstratie en gerichte bijsturing.',
    colorHex: '#7C3AED',
    shortcut: '2',
  },
  {
    id: 2,
    name: 'Actieve leertijd',
    description: 'Leerlingen zijn effectief in beweging, oefenen of spelen.',
    colorHex: '#059669',
    shortcut: '3',
  },
  {
    id: 3,
    name: 'Overig / pauze',
    description: 'Drinkpauze, wachttijd, blessure of niet-lesgebonden momenten.',
    colorHex: '#475569',
    shortcut: '0',
  },
];

export function normalizeLegacyCategoryText(text: string): string {
  return text
    .replace(/\bOrganisatie\s+(?:en|&)\s+beheer\b/g, 'Organisatie')
    .replace(/\borganisatie\s+(?:en|&)\s+beheer\b/gi, 'organisatie')
    .replace(/\bInstructie\s+(?:en|&)\s+uitleg\b/g, 'Instructie')
    .replace(/\binstructie\s+(?:en|&)\s+uitleg\b/gi, 'instructie');
}

export function normalizeCategories(categories: CategoryConfig[]): CategoryConfig[] {
  if (categories.length !== 4) {
    return DEFAULT_CATEGORIES;
  }
  return categories.map((cat, idx) => {
    const fallback = DEFAULT_CATEGORIES[idx];
    const normalizedName = normalizeLegacyCategoryText(cat.name ?? '').trim();
    return {
      ...cat,
      id: (typeof cat.id === 'number' && cat.id >= 0 && cat.id <= 3
        ? cat.id
        : fallback.id) as CategoryId,
      name: normalizedName || fallback.name,
      shortcut: fallback.shortcut,
    };
  });
}

export function normalizeLogs(logs: LogEntry[]): LogEntry[] {
  return logs.map((entry) => {
    if (entry.kind === 'note' || entry.kind === 'general_note') {
      return entry;
    }
    const normalizedText = normalizeLegacyCategoryText(entry.text ?? '');
    return normalizedText === entry.text ? entry : { ...entry, text: normalizedText };
  });
}

export interface CategoryStyleTokens {
  surfaceIdle: string;
  surfaceActive: string;
  borderIdle: string;
  borderActive: string;
  fillBg: string;
  barBg: string;
  dotBg: string;
  textAccent: string;
  logFrameBorder: string;
  logNotesBg: string;
}

export const CATEGORY_STYLES: Record<CategoryId, CategoryStyleTokens> = {
  0: {
    surfaceIdle: 'bg-amber-50/85 dark:bg-amber-950/25 hover:bg-amber-100/75 dark:hover:bg-amber-950/40',
    surfaceActive: 'bg-amber-100 dark:bg-amber-950/55',
    borderIdle: 'border-amber-400/90 dark:border-amber-600/75 hover:border-amber-500 dark:hover:border-amber-500',
    borderActive: 'border-amber-600 dark:border-amber-400 ring-4 ring-amber-500/45 dark:ring-amber-400/40',
    fillBg: 'bg-amber-500/20 dark:bg-amber-400/15',
    barBg: 'bg-amber-600 dark:bg-amber-400',
    dotBg: 'bg-amber-600 dark:bg-amber-400',
    textAccent: 'text-amber-800 dark:text-amber-300',
    logFrameBorder: 'border-amber-600/45 dark:border-amber-400/45',
    logNotesBg: 'bg-amber-50/90 dark:bg-amber-950/35',
  },
  1: {
    surfaceIdle: 'bg-violet-50/85 dark:bg-violet-950/25 hover:bg-violet-100/75 dark:hover:bg-violet-950/40',
    surfaceActive: 'bg-violet-100 dark:bg-violet-950/55',
    borderIdle: 'border-violet-400/90 dark:border-violet-600/75 hover:border-violet-500 dark:hover:border-violet-500',
    borderActive: 'border-violet-600 dark:border-violet-400 ring-4 ring-violet-500/45 dark:ring-violet-400/40',
    fillBg: 'bg-violet-500/20 dark:bg-violet-400/15',
    barBg: 'bg-violet-600 dark:bg-violet-400',
    dotBg: 'bg-violet-600 dark:bg-violet-400',
    textAccent: 'text-violet-800 dark:text-violet-300',
    logFrameBorder: 'border-violet-600/45 dark:border-violet-400/45',
    logNotesBg: 'bg-violet-50/90 dark:bg-violet-950/35',
  },
  2: {
    surfaceIdle: 'bg-emerald-50/85 dark:bg-emerald-950/25 hover:bg-emerald-100/75 dark:hover:bg-emerald-950/40',
    surfaceActive: 'bg-emerald-100 dark:bg-emerald-950/55',
    borderIdle: 'border-emerald-500/80 dark:border-emerald-600/75 hover:border-emerald-600 dark:hover:border-emerald-500',
    borderActive: 'border-emerald-700 dark:border-emerald-400 ring-4 ring-emerald-500/45 dark:ring-emerald-400/40',
    fillBg: 'bg-emerald-500/20 dark:bg-emerald-400/15',
    barBg: 'bg-emerald-600 dark:bg-emerald-400',
    dotBg: 'bg-emerald-600 dark:bg-emerald-400',
    textAccent: 'text-emerald-800 dark:text-emerald-300',
    logFrameBorder: 'border-emerald-600/45 dark:border-emerald-400/45',
    logNotesBg: 'bg-emerald-50/90 dark:bg-emerald-950/35',
  },
  3: {
    surfaceIdle: 'bg-slate-100/95 dark:bg-slate-800/50 hover:bg-slate-200/75 dark:hover:bg-slate-800/75',
    surfaceActive: 'bg-slate-200 dark:bg-slate-800/90',
    borderIdle: 'border-slate-400/90 dark:border-slate-600/80 hover:border-slate-500 dark:hover:border-slate-500',
    borderActive: 'border-slate-700 dark:border-slate-300 ring-4 ring-slate-500/45 dark:ring-slate-300/40',
    fillBg: 'bg-slate-500/20 dark:bg-slate-400/15',
    barBg: 'bg-slate-600 dark:bg-slate-400',
    dotBg: 'bg-slate-600 dark:bg-slate-400',
    textAccent: 'text-slate-800 dark:text-slate-300',
    logFrameBorder: 'border-slate-500/45 dark:border-slate-400/45',
    logNotesBg: 'bg-slate-100 dark:bg-slate-800/70',
  },
};
