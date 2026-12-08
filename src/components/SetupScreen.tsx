import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  BookmarkPlus,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eraser,
  History,
  Link2,
  Loader2,
  LogIn,
  RotateCcw,
  Settings,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { CATEGORY_STYLES, DEFAULT_CATEGORIES } from '../constants/categories';
import {
  CategoryConfig,
  CategoryId,
  LessonInfo,
  ObservationTemplate,
  SavedObservation,
} from '../types/observation';
import { fmt } from '../utils/format';
import { CategoryIcon } from './CategoryIcon';

function getObservationStartLabel(obs: SavedObservation): string | null {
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

function areCategoriesDefault(cats: CategoryConfig[]): boolean {
  if (cats.length !== DEFAULT_CATEGORIES.length) return false;
  return cats.every((c, idx) => {
    const def = DEFAULT_CATEGORIES[idx];
    return c.name.trim() === def.name && c.description.trim() === def.description;
  });
}

function getTemplateFieldBadges(tpl: ObservationTemplate): string[] {
  const parts: string[] = [];
  if (tpl.lessonInfo.title.trim()) parts.push(`Onderwerp: ${tpl.lessonInfo.title.trim()}`);
  if (tpl.lessonInfo.teacher.trim()) parts.push(`Lesgever: ${tpl.lessonInfo.teacher.trim()}`);
  if (tpl.lessonInfo.observer.trim()) parts.push(`Obs: ${tpl.lessonInfo.observer.trim()}`);
  if (tpl.lessonInfo.location.trim()) parts.push(`Locatie: ${tpl.lessonInfo.location.trim()}`);
  if (tpl.lessonInfo.classGroup?.trim()) parts.push(`Klas: ${tpl.lessonInfo.classGroup.trim()}`);
  if (!areCategoriesDefault(tpl.categories)) parts.push('Aangepaste lesfases');
  return parts;
}

interface SetupScreenProps {
  initialLessonInfo: LessonInfo;
  initialCategories: CategoryConfig[];
  savedObservations: SavedObservation[];
  templates: ObservationTemplate[];
  userEmail: string | null;
  authReady: boolean;
  onSignIn: () => void;
  onBeginWorkspace: (lessonInfo: LessonInfo, categories: CategoryConfig[]) => void;
  onOpenSavedObservation: (obs: SavedObservation) => void;
  onDeleteSavedObservation: (id: string) => void;
  onShareSavedObservation?: (obs: SavedObservation) => Promise<string | null>;
  onSaveTemplate: (input: {
    id?: string;
    name: string;
    lessonInfo: LessonInfo;
    categories: CategoryConfig[];
  }) => Promise<ObservationTemplate>;
  onDeleteTemplate: (id: string) => void;
}

export function SetupScreen({
  initialLessonInfo,
  initialCategories,
  savedObservations,
  templates,
  userEmail,
  authReady,
  onSignIn,
  onBeginWorkspace,
  onOpenSavedObservation,
  onDeleteSavedObservation,
  onShareSavedObservation,
  onSaveTemplate,
  onDeleteTemplate,
}: SetupScreenProps) {
  const [title, setTitle] = useState(initialLessonInfo.title);
  const [teacher, setTeacher] = useState(initialLessonInfo.teacher);
  const [observer, setObserver] = useState(initialLessonInfo.observer || '');
  const [location, setLocation] = useState(initialLessonInfo.location);
  const [classGroup, setClassGroup] = useState(initialLessonInfo.classGroup || '');
  const [categories, setCategories] = useState<CategoryConfig[]>(initialCategories);
  const [showCustomize, setShowCustomize] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sharingObsId, setSharingObsId] = useState<string | null>(null);
  const [sharedBanner, setSharedBanner] = useState<{
    title: string;
    url: string;
    copied: boolean;
  } | null>(null);

  const [showSaveTemplate, setShowSaveTemplate] = useState(false);
  const [showTemplatesMenu, setShowTemplatesMenu] = useState(false);
  const [showSavedObservations, setShowSavedObservations] = useState(false);
  const [showAllObservations, setShowAllObservations] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [templateNotice, setTemplateNotice] = useState<string | null>(null);
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const [appliedTemplateId, setAppliedTemplateId] = useState<string | null>(null);
  const templatesPopoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!showTemplatesMenu) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        templatesPopoverRef.current &&
        !templatesPopoverRef.current.contains(e.target as Node)
      ) {
        setShowTemplatesMenu(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowTemplatesMenu(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showTemplatesMenu]);

  const handleShareItem = async (obs: SavedObservation) => {
    if (!onShareSavedObservation || sharingObsId) return;
    setSharingObsId(obs.id);
    try {
      const url = await onShareSavedObservation(obs);
      if (!url) return;
      let copied = false;
      try {
        await navigator.clipboard.writeText(url);
        copied = true;
      } catch {
        copied = false;
      }
      setSharedBanner({
        title: obs.lessonInfo.title || 'Lesobservatie',
        url,
        copied,
      });
    } finally {
      setSharingObsId(null);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanTeacher = teacher.trim();
    const cleanObserver = observer.trim();
    const cleanLocation = location.trim();
    const cleanClassGroup = classGroup.trim();

    if (!cleanTitle) {
      setErrorMsg('Vul een lesonderwerp of titel in om te starten.');
      return;
    }
    if (!cleanTeacher) {
      setErrorMsg('Vul de naam van de lesgever(s) in.');
      return;
    }

    setErrorMsg(null);
    onBeginWorkspace(
      {
        title: cleanTitle,
        teacher: cleanTeacher,
        observer: cleanObserver,
        location: cleanLocation,
        classGroup: cleanClassGroup,
      },
      categories
    );
  };

  const updateCategoryField = (
    id: CategoryId,
    field: 'name' | 'description',
    value: string
  ) => {
    setCategories((prev) =>
      prev.map((c) => (c.id === id ? { ...c, [field]: value } : c))
    );
  };

  const hasAnyFieldValue = Boolean(
    title.trim() || teacher.trim() || observer.trim() || location.trim() || classGroup.trim()
  );
  const hasCustomCategories = !areCategoriesDefault(categories);

  const handleClearFields = () => {
    setTitle('');
    setTeacher('');
    setObserver('');
    setLocation('');
    setClassGroup('');
    setAppliedTemplateId(null);
    setErrorMsg(null);
  };

  const handleToggleSaveDrawer = () => {
    setTemplateError(null);
    setTemplateNotice(null);
    setShowSaveTemplate((prev) => {
      const next = !prev;
      if (next && !templateName.trim()) {
        const parts = [
          title.trim(),
          classGroup.trim(),
          location.trim(),
          teacher.trim(),
          observer.trim(),
        ].filter(Boolean);
        setTemplateName(
          parts.length > 0
            ? parts.slice(0, 2).join(' · ')
            : hasCustomCategories
              ? 'Aangepaste lesfases'
              : ''
        );
      }
      return next;
    });
  };

  const handleSaveCurrentAsTemplate = async () => {
    const cleanName = templateName.trim();
    if (!cleanName) {
      setTemplateError('Geef dit sjabloon eerst een herkenbare naam.');
      return;
    }

    const cleanLessonInfo: LessonInfo = {
      title: title.trim(),
      teacher: teacher.trim(),
      observer: observer.trim(),
      location: location.trim(),
      classGroup: classGroup.trim(),
    };

    const hasAnyLessonField = Boolean(
      cleanLessonInfo.title ||
        cleanLessonInfo.teacher ||
        cleanLessonInfo.observer ||
        cleanLessonInfo.location ||
        cleanLessonInfo.classGroup
    );

    if (!hasAnyLessonField && !hasCustomCategories) {
      setTemplateError(
        'Vul minstens één veld in (of pas een lesfase aan) om als sjabloon op te slaan.'
      );
      return;
    }

    setTemplateError(null);
    setIsSavingTemplate(true);
    try {
      const saved = await onSaveTemplate({
        name: cleanName,
        lessonInfo: cleanLessonInfo,
        categories,
      });
      setTemplateName('');
      setShowSaveTemplate(false);
      setAppliedTemplateId(saved.id);
      setTemplateNotice(
        userEmail
          ? `Sjabloon "${saved.name}" opgeslagen in je profiel.`
          : `Sjabloon "${saved.name}" lokaal bewaard op dit toestel.`
      );
      setTimeout(() => setTemplateNotice(null), 3500);
    } finally {
      setIsSavingTemplate(false);
    }
  };

  const handleApplyTemplate = (tpl: ObservationTemplate) => {
    if (tpl.lessonInfo.title.trim()) setTitle(tpl.lessonInfo.title);
    if (tpl.lessonInfo.teacher.trim()) setTeacher(tpl.lessonInfo.teacher);
    if (tpl.lessonInfo.observer.trim()) setObserver(tpl.lessonInfo.observer);
    if (tpl.lessonInfo.location.trim()) setLocation(tpl.lessonInfo.location);
    if (tpl.lessonInfo.classGroup?.trim()) setClassGroup(tpl.lessonInfo.classGroup);
    if (!areCategoriesDefault(tpl.categories)) {
      setCategories(tpl.categories);
    }
    setErrorMsg(null);
    setTemplateNotice(null);
    setAppliedTemplateId(tpl.id);
    setShowTemplatesMenu(false);
  };

  const appliedTemplate = templates.find((t) => t.id === appliedTemplateId) ?? null;
  const visibleObservations = showAllObservations
    ? savedObservations
    : savedObservations.slice(0, 3);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-7 sm:py-10 space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            Sportles &amp; microteaching observatie
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
            Meet nauwkeurig hoeveel lestijd gaat naar organisatie, instructie, actieve leertijd en
            overige momenten. Leg automatisch lesdelen en getimede observatienotities vast.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCustomize((v) => !v)}
          aria-expanded={showCustomize}
          aria-label="Opties: lesfases aanpassen"
          title="Opties: lesfases aanpassen"
          className={`min-h-[40px] min-w-[40px] shrink-0 rounded-xl border flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
            showCustomize
              ? 'border-slate-900 dark:border-slate-100 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
              : 'border-slate-300/80 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/70 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:border-slate-400 dark:hover:border-slate-700'
          }`}
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>

      {/* Main focal card: Lesgegevens instellen */}
      <section
        aria-label="Lesgegevens instellen"
        className="rounded-2xl border border-slate-300 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 sm:p-7 space-y-5 shadow-md ring-1 ring-slate-900/5 dark:ring-white/5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5 pb-1 border-b border-slate-200/80 dark:border-slate-800">
          <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
            Lesgegevens instellen
          </h2>

          <div className="flex flex-wrap items-center gap-1.5">
            {hasAnyFieldValue && (
              <button
                type="button"
                onClick={handleClearFields}
                className="min-h-[34px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors"
                title="Ingevulde velden wissen"
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>Wissen</span>
              </button>
            )}

            {/* Compact Sjablonen dropdown */}
            <div className="relative" ref={templatesPopoverRef}>
              <button
                type="button"
                onClick={() => {
                  setShowTemplatesMenu((v) => !v);
                  setShowSaveTemplate(false);
                }}
                aria-expanded={showTemplatesMenu}
                aria-haspopup="true"
                className={`min-h-[34px] px-2.5 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  showTemplatesMenu
                    ? 'border-slate-400 dark:border-slate-600 bg-slate-200/80 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
                title="Kies een opgeslagen sjabloon"
              >
                <Bookmark className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                <span className="max-w-[130px] truncate">
                  {appliedTemplate ? appliedTemplate.name : 'Sjablonen'}
                </span>
                <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                  ({templates.length})
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
              </button>

              {showTemplatesMenu && (
                <div className="absolute right-0 mt-2 w-72 sm:w-80 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg p-3 space-y-2.5 z-30">
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200 dark:border-slate-800">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Opgeslagen sjablonen
                    </span>
                    {authReady && !userEmail && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowTemplatesMenu(false);
                          onSignIn();
                        }}
                        className="text-[11px] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 underline inline-flex items-center gap-1"
                      >
                        <LogIn className="w-3 h-3" />
                        <span>Inloggen</span>
                      </button>
                    )}
                  </div>

                  {templates.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 py-1 leading-relaxed">
                      Nog geen sjablonen. Gebruik{' '}
                      <strong className="font-medium text-slate-700 dark:text-slate-300">
                        Bewaar sjabloon
                      </strong>{' '}
                      om vaste lesgegevens snel opnieuw te gebruiken.
                    </p>
                  ) : (
                    <div className="max-h-60 overflow-y-auto divide-y divide-slate-200/80 dark:divide-slate-800">
                      {templates.map((tpl) => {
                        const badges = getTemplateFieldBadges(tpl);
                        const isApplied = appliedTemplateId === tpl.id;
                        return (
                          <div
                            key={tpl.id}
                            className="py-1.5 first:pt-0 last:pb-0 flex items-center justify-between gap-1.5"
                          >
                            <button
                              type="button"
                              onClick={() => handleApplyTemplate(tpl)}
                              className={`min-w-0 flex-1 text-left rounded-lg px-2 py-1.5 transition-colors space-y-0.5 ${
                                isApplied
                                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                                  {tpl.name}
                                </span>
                                {isApplied && (
                                  <Check className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300 shrink-0" />
                                )}
                              </div>
                              {badges.length > 0 && (
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {badges.join(' · ')}
                                </div>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                if (appliedTemplateId === tpl.id) setAppliedTemplateId(null);
                                onDeleteTemplate(tpl.id);
                              }}
                              className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors shrink-0"
                              aria-label={`Verwijder sjabloon ${tpl.name}`}
                              title="Verwijder sjabloon"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setShowTemplatesMenu(false);
                handleToggleSaveDrawer();
              }}
              aria-expanded={showSaveTemplate}
              className={`min-h-[34px] px-2.5 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                showSaveTemplate
                  ? 'border-slate-400 dark:border-slate-600 bg-slate-200/80 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
              title="Huidige lesgegevens opslaan als sjabloon"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span className="hidden sm:inline">Bewaar sjabloon</span>
              <span className="sm:hidden">Bewaar</span>
            </button>
          </div>
        </div>

        {templateNotice && (
          <div className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/70 text-xs text-slate-700 dark:text-slate-300 flex items-center gap-2">
            <Check className="w-3.5 h-3.5 shrink-0 text-slate-600 dark:text-slate-300" />
            <span>{templateNotice}</span>
          </div>
        )}

        {showSaveTemplate && (
          <div className="p-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
                <BookmarkPlus className="w-3.5 h-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
                <span>
                  {userEmail ? 'Sjabloon bewaren in je profiel' : 'Sjabloon bewaren'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowSaveTemplate(false);
                  setTemplateError(null);
                }}
                className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
                aria-label="Sluit sjabloonpaneel"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={templateName}
                onChange={(e) => {
                  setTemplateName(e.target.value);
                  if (templateError) setTemplateError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    e.stopPropagation();
                    void handleSaveCurrentAsTemplate();
                  }
                }}
                placeholder="Naam sjabloon (bv. Sporthal Zuid – Obs. Pieter)"
                aria-label="Naam van het sjabloon"
                className="flex-1 min-w-0 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <button
                type="button"
                onClick={() => void handleSaveCurrentAsTemplate()}
                disabled={isSavingTemplate}
                className="min-h-[38px] px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-slate-200 disabled:opacity-60 text-white dark:text-slate-900 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors shrink-0"
              >
                {isSavingTemplate ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                <span>Opslaan</span>
              </button>
            </div>

            {templateError && (
              <p role="alert" className="text-xs text-rose-700 dark:text-rose-300 font-medium">
                {templateError}
              </p>
            )}

            <div className="space-y-1.5">
              <div className="flex flex-wrap gap-1.5">
                {title.trim() && (
                  <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300/80 dark:border-slate-700 text-[11px] text-slate-700 dark:text-slate-300">
                    Onderwerp: {title.trim()}
                  </span>
                )}
                {teacher.trim() && (
                  <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300/80 dark:border-slate-700 text-[11px] text-slate-700 dark:text-slate-300">
                    Lesgever: {teacher.trim()}
                  </span>
                )}
                {observer.trim() && (
                  <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300/80 dark:border-slate-700 text-[11px] text-slate-700 dark:text-slate-300">
                    Obs: {observer.trim()}
                  </span>
                )}
                {location.trim() && (
                  <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300/80 dark:border-slate-700 text-[11px] text-slate-700 dark:text-slate-300">
                    Locatie: {location.trim()}
                  </span>
                )}
                {classGroup.trim() && (
                  <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300/80 dark:border-slate-700 text-[11px] text-slate-700 dark:text-slate-300">
                    Klasgroep: {classGroup.trim()}
                  </span>
                )}
                {hasCustomCategories && (
                  <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300/80 dark:border-slate-700 text-[11px] text-slate-700 dark:text-slate-300">
                    Aangepaste lesfases
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Niet alle velden hoeven ingevuld te zijn: alleen ingevulde gegevens worden
                bewaard en bij het openen ingevuld.
              </p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-lg border border-rose-300 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-sm text-rose-800 dark:text-rose-200"
            >
              {errorMsg}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label
                htmlFor="cfg-title"
                className="block text-sm font-medium text-slate-800 dark:text-slate-300 mb-1.5"
              >
                Lesonderwerp / titel <span className="text-rose-600">*</span>
              </label>
              <input
                id="cfg-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Bv. Handbal – passing en vangen"
                className="w-full min-h-[46px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:bg-white dark:focus:bg-slate-950 text-sm sm:text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="cfg-teacher"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-300 mb-1.5"
                >
                  Lesgever(s) <span className="text-rose-600">*</span>
                </label>
                <input
                  id="cfg-teacher"
                  type="text"
                  value={teacher}
                  onChange={(e) => setTeacher(e.target.value)}
                  placeholder="Bv. Juf Annelies"
                  className="w-full min-h-[46px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:bg-white dark:focus:bg-slate-950 text-sm sm:text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label
                  htmlFor="cfg-observer"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-300 mb-1.5"
                >
                  Naam observator{' '}
                  <span className="text-slate-500 dark:text-slate-400 font-normal">(optioneel)</span>
                </label>
                <input
                  id="cfg-observer"
                  type="text"
                  value={observer}
                  onChange={(e) => setObserver(e.target.value)}
                  placeholder="Bv. Meester Pieter"
                  className="w-full min-h-[46px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:bg-white dark:focus:bg-slate-950 text-sm sm:text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="cfg-location"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-300 mb-1.5"
                >
                  Locatie{' '}
                  <span className="text-slate-500 dark:text-slate-400 font-normal">(optioneel)</span>
                </label>
                <input
                  id="cfg-location"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Bv. Sporthal Zuid"
                  className="w-full min-h-[46px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:bg-white dark:focus:bg-slate-950 text-sm sm:text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label
                  htmlFor="cfg-classgroup"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-300 mb-1.5"
                >
                  Klasgroep{' '}
                  <span className="text-slate-500 dark:text-slate-400 font-normal">(optioneel)</span>
                </label>
                <input
                  id="cfg-classgroup"
                  type="text"
                  value={classGroup}
                  onChange={(e) => setClassGroup(e.target.value)}
                  placeholder="Bv. 5de leerjaar / 3B"
                  className="w-full min-h-[46px] px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:bg-white dark:focus:bg-slate-950 text-sm sm:text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[50px] px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm sm:text-base font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
          >
            <span>Ga naar observatiescherm</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </section>

      {showCustomize && (
        <section
          aria-label="Opties: lesfases aanpassen"
          className="rounded-xl border border-slate-300/80 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/70 p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Opties: lesfases aanpassen
            </h2>
            <button
              type="button"
              onClick={() => setShowCustomize(false)}
              className="min-h-[32px] min-w-[32px] -mr-1 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
              aria-label="Sluit opties"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-600 dark:text-slate-400">
              Pas namen of omschrijvingen aan voor deze sessie
            </span>
            <button
              type="button"
              onClick={() => setCategories(DEFAULT_CATEGORIES)}
              className="text-xs font-medium text-slate-700 dark:text-slate-300 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Standaardwaarden</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-950/70 border border-slate-300/70 dark:border-slate-800 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <CategoryIcon
                    catId={cat.id}
                    className={`w-4 h-4 shrink-0 ${CATEGORY_STYLES[cat.id].textAccent}`}
                  />
                  <input
                    type="text"
                    value={cat.name}
                    onChange={(e) => updateCategoryField(cat.id, 'name', e.target.value)}
                    aria-label={`Naam lesfase ${cat.id + 1}`}
                    className="flex-1 min-w-0 px-2.5 py-1.5 text-xs sm:text-sm font-medium rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <input
                  type="text"
                  value={cat.description}
                  onChange={(e) =>
                    updateCategoryField(cat.id, 'description', e.target.value)
                  }
                  aria-label={`Omschrijving lesfase ${cat.id + 1}`}
                  className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300"
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Quiet, collapsed-by-default Eerdere observaties bar */}
      <section
        aria-label="Eerdere observaties"
        className="rounded-xl border border-slate-300/60 dark:border-slate-800/80 bg-slate-100/70 dark:bg-slate-900/45 overflow-hidden"
      >
        <button
          type="button"
          onClick={() => setShowSavedObservations((v) => !v)}
          aria-expanded={showSavedObservations}
          className="w-full px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-200/50 dark:hover:bg-slate-800/50 transition-colors"
        >
          <div className="flex items-center gap-2 min-w-0">
            <History className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
            <span className="font-display text-sm font-medium text-slate-700 dark:text-slate-300">
              Eerdere observaties
            </span>
            <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
              ({savedObservations.length})
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0 text-xs text-slate-500 dark:text-slate-400">
            {authReady && (
              <span className="hidden sm:inline truncate max-w-[200px]">
                {userEmail ? 'Online bewaard' : 'Lokaal bewaard'}
              </span>
            )}
            {showSavedObservations ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </div>
        </button>

        {showSavedObservations && (
          <div className="px-4 sm:px-5 pb-4 pt-1 border-t border-slate-200/70 dark:border-slate-800/70 space-y-3">
            {authReady && !userEmail && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-200/50 dark:bg-slate-800/50 text-xs text-slate-600 dark:text-slate-400">
                <span>
                  Log in met Google om observaties online te bewaren en op elk toestel te openen.
                </span>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="font-medium text-slate-800 dark:text-slate-200 hover:underline inline-flex items-center gap-1 shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Inloggen</span>
                </button>
              </div>
            )}

            {sharedBanner && (
              <div className="p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-800 dark:text-slate-200">
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <Link2 className="w-3.5 h-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
                    <span className="truncate">Deellink: {sharedBanner.title}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setSharedBanner(null)}
                    className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800"
                    aria-label="Sluit deellink"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    readOnly
                    value={sharedBanner.url}
                    onFocus={(e) => e.currentTarget.select()}
                    aria-label="Gegenereerde deellink"
                    className="flex-1 min-w-0 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px] font-mono-tabular text-slate-700 dark:text-slate-300"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(sharedBanner.url);
                        setSharedBanner((prev) => (prev ? { ...prev, copied: true } : prev));
                      } catch {
                        // Ignore clipboard failures
                      }
                    }}
                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 dark:bg-slate-200 dark:hover:bg-slate-300 text-white dark:text-slate-900 text-[11px] font-medium inline-flex items-center gap-1 shrink-0"
                  >
                    {sharedBanner.copied ? (
                      <>
                        <Check className="w-3 h-3" />
                        <span>Gekopieerd</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Kopieer</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {savedObservations.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-1">
                Lopende en afgeronde observaties worden automatisch bewaard zodat je ze later
                kunt heropenen.
              </p>
            ) : (
              <>
                <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {visibleObservations.map((obs) => {
                    const isUnfinished = obs.status === 'running' || obs.status === 'paused';
                    const startLabel = getObservationStartLabel(obs);
                    const isSharingThis = sharingObsId === obs.id;
                    return (
                      <div
                        key={obs.id}
                        className="py-2 first:pt-1 last:pb-0 flex items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenSavedObservation(obs)}
                          className="min-w-0 flex-1 text-left group space-y-0.5"
                        >
                          <div className="text-sm font-medium text-slate-800 dark:text-slate-200 group-hover:text-slate-950 dark:group-hover:text-white truncate transition-colors">
                            {obs.lessonInfo.title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                            {startLabel && (
                              <span className="inline-flex items-center gap-1 font-mono-tabular">
                                <Calendar className="w-3 h-3 shrink-0" aria-hidden="true" />
                                <span>{startLabel}</span>
                              </span>
                            )}
                            {startLabel && <span aria-hidden="true">·</span>}
                            <span className="truncate">{obs.lessonInfo.teacher}</span>
                            {obs.lessonInfo.classGroup?.trim() && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate">{obs.lessonInfo.classGroup}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span className="shrink-0">
                              {isUnfinished ? 'Onderbroken' : 'Afgerond'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular shrink-0">
                              {fmt(obs.totalElapsed)}
                            </span>
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          {onShareSavedObservation && (
                            <button
                              type="button"
                              onClick={() => void handleShareItem(obs)}
                              disabled={!!sharingObsId}
                              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
                              title="Deel observatie via link"
                              aria-label={`Deel ${obs.lessonInfo.title} via link`}
                            >
                              {isSharingThis ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Share2 className="w-4 h-4" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteSavedObservation(obs.id)}
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                            aria-label={`Verwijder ${obs.lessonInfo.title}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {savedObservations.length > 3 && (
                  <button
                    type="button"
                    onClick={() => setShowAllObservations((v) => !v)}
                    className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 underline underline-offset-2 pt-1"
                  >
                    {showAllObservations
                      ? 'Minder tonen'
                      : `Toon alle (${savedObservations.length})`}
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
