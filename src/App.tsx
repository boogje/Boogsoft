import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Calendar,
  Check,
  Copy,
  HelpCircle,
  Link2,
  Loader2,
  Pause,
  Play,
  Share2,
  Square,
  X,
} from 'lucide-react';
import { CategoryGrid } from './components/CategoryGrid';
import { CategoryIcon } from './components/CategoryIcon';
import { ConfirmModal } from './components/ConfirmModal';
import { HeaderBar } from './components/HeaderBar';
import { LogbookPanel } from './components/LogbookPanel';
import { NoteComposer } from './components/NoteComposer';
import { QuickTutorialModal } from './components/QuickTutorialModal';
import { ResultsSummary } from './components/ResultsSummary';
import { SetupScreen } from './components/SetupScreen';
import { SharedObservationView } from './components/SharedObservationView';
import { ShortcutKey } from './components/ShortcutKey';
import { TimelineBar } from './components/TimelineBar';
import {
  CATEGORY_STYLES,
  DEFAULT_CATEGORIES,
  normalizeCategories,
  normalizeLogs,
} from './constants/categories';
import { auth, googleProvider } from './firebase';
import {
  SharedObservationData,
  deleteObservationFromCloud,
  getSharedObservation,
  publishSharedObservation,
  saveObservationToCloud,
  subscribeUserObservations,
} from './services/observationsCloud';
import {
  deleteTemplateFromCloud,
  saveTemplateToCloud,
  subscribeUserTemplates,
} from './services/templatesCloud';
import {
  proofreadObservationBatch,
  proofreadObservationNote,
} from './services/proofreadService';
import {
  CategoryConfig,
  CategoryId,
  LessonInfo,
  LessonPart,
  LogEntry,
  NoteSentiment,
  ObservationTemplate,
  SavedObservation,
  SessionStatus,
  TimelineSegment,
} from './types/observation';
import {
  copyObservationReportToClipboard,
  fmt,
  getObservationStartLabel,
} from './utils/format';
import { decodeObservationFromUrl, encodeObservationForUrl } from './utils/shareCodec';

const STORAGE_HISTORY_KEY = 'lestimer_observatie_history_v1';
const STORAGE_TEMPLATES_KEY = 'lestimer_observatie_templates_v1';
const STORAGE_THEME_KEY = 'lestimer_observatie_theme_v1';
const STORAGE_TUTORIAL_HIDDEN_KEY = 'lestimer_observatie_tutorial_hidden_v1';
const STORAGE_SHARES_KEY = 'lestimer_observatie_shares_v1';
const STORAGE_VIEW_MODE_KEY = 'lestimer_observatie_view_mode_v1';
const STORAGE_SPELLCHECK_KEY = 'lestimer_observatie_auto_spellcheck_v1';

function loadShareIdMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(STORAGE_SHARES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveShareIdMapping(uid: string, obsId: string, shareId: string): void {
  try {
    const current = loadShareIdMap();
    current[`${uid}:${obsId}`] = shareId;
    localStorage.setItem(STORAGE_SHARES_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors
  }
}

type SharedRouteParam =
  | { mode: 'firestore'; value: string }
  | { mode: 'inline'; value: string };

function getInitialSharedRoute(): SharedRouteParam | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const shareId = params.get('share')?.trim();
    if (shareId) return { mode: 'firestore', value: shareId };
    const inlineObs = params.get('obs')?.trim();
    if (inlineObs) return { mode: 'inline', value: inlineObs };
    return null;
  } catch {
    return null;
  }
}

function getPublicShareOrigin(): string {
  const origin = window.location.origin;
  if (origin.startsWith('https://ais-dev-')) {
    return origin.replace('https://ais-dev-', 'https://ais-pre-');
  }
  return origin;
}

function createId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function loadSavedObservations(): SavedObservation[] {
  try {
    const raw = localStorage.getItem(STORAGE_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item: SavedObservation) => ({
      ...item,
      lessonInfo: {
        title: String(item.lessonInfo?.title ?? ''),
        teacher: String(item.lessonInfo?.teacher ?? ''),
        observer: String(item.lessonInfo?.observer ?? ''),
        location: String(item.lessonInfo?.location ?? ''),
        classGroup: String(item.lessonInfo?.classGroup ?? ''),
      },
      categories: normalizeCategories(Array.isArray(item.categories) ? item.categories : []),
      logs: normalizeLogs(Array.isArray(item.logs) ? item.logs : []),
    }));
  } catch {
    return [];
  }
}

function writeLocalObservations(items: SavedObservation[]): void {
  try {
    const trimmed = items.slice(0, 25);
    if (trimmed.length === 0) {
      localStorage.removeItem(STORAGE_HISTORY_KEY);
    } else {
      localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(trimmed));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function removeLocalObservationIds(ids: string[]): void {
  if (ids.length === 0) return;
  const idSet = new Set(ids);
  const current = loadSavedObservations();
  const remaining = current.filter((item) => !idSet.has(item.id));
  if (remaining.length !== current.length) {
    writeLocalObservations(remaining);
  }
}

function loadSavedTemplates(): ObservationTemplate[] {
  try {
    const raw = localStorage.getItem(STORAGE_TEMPLATES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item: ObservationTemplate) => ({
      ...item,
      lessonInfo: {
        title: String(item.lessonInfo?.title ?? ''),
        teacher: String(item.lessonInfo?.teacher ?? ''),
        observer: String(item.lessonInfo?.observer ?? ''),
        location: String(item.lessonInfo?.location ?? ''),
        classGroup: String(item.lessonInfo?.classGroup ?? ''),
      },
      categories: normalizeCategories(Array.isArray(item.categories) ? item.categories : []),
    }));
  } catch {
    return [];
  }
}

function writeLocalTemplates(items: ObservationTemplate[]): void {
  try {
    const trimmed = items.slice(0, 50);
    if (trimmed.length === 0) {
      localStorage.removeItem(STORAGE_TEMPLATES_KEY);
    } else {
      localStorage.setItem(STORAGE_TEMPLATES_KEY, JSON.stringify(trimmed));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function removeLocalTemplateIds(ids: string[]): void {
  if (ids.length === 0) return;
  const idSet = new Set(ids);
  const current = loadSavedTemplates();
  const remaining = current.filter((item) => !idSet.has(item.id));
  if (remaining.length !== current.length) {
    writeLocalTemplates(remaining);
  }
}

function formatRealClock(ms: number): string {
  return new Date(ms).toLocaleTimeString('nl-BE', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_THEME_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage write failures
    }
  }, [isDark]);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [spellCheckError, setSpellCheckError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'mobile' | 'full'>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_VIEW_MODE_KEY);
      if (saved === 'mobile' || saved === 'full') return saved;
    } catch {
      // Ignore storage read failures
    }
    return typeof window !== 'undefined' && window.innerWidth < 768 ? 'mobile' : 'full';
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_VIEW_MODE_KEY, viewMode);
    } catch {
      // Ignore storage write failures
    }
  }, [viewMode]);

  const [screen, setScreen] = useState<'setup' | 'workspace'>('setup');
  const [lessonInfo, setLessonInfo] = useState<LessonInfo>({
    title: '',
    teacher: '',
    observer: '',
    location: '',
    classGroup: '',
  });
  const [categories, setCategories] = useState<CategoryConfig[]>(DEFAULT_CATEGORIES);
  const [activeCat, setActiveCat] = useState<CategoryId>(0);
  const [status, setStatus] = useState<SessionStatus>('idle');

  const [totalElapsed, setTotalElapsed] = useState<number>(0);
  const [accum, setAccum] = useState<[number, number, number, number]>([0, 0, 0, 0]);
  const [timelineSegments, setTimelineSegments] = useState<TimelineSegment[]>([]);
  const [lessonParts, setLessonParts] = useState<LessonPart[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);

  const [savedObservations, setSavedObservations] = useState<SavedObservation[]>(() =>
    loadSavedObservations()
  );
  const [templates, setTemplates] = useState<ObservationTemplate[]>(() => loadSavedTemplates());
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);

  const [sharedRoute, setSharedRoute] = useState<SharedRouteParam | null>(() =>
    getInitialSharedRoute()
  );
  const [sharedLoading, setSharedLoading] = useState<boolean>(() => !!getInitialSharedRoute());
  const [sharedError, setSharedError] = useState<string | null>(null);
  const [sharedObs, setSharedObs] = useState<SharedObservationData | null>(null);
  const [isSavingSharedCopy, setIsSavingSharedCopy] = useState(false);
  const [savedSharedCopyId, setSavedSharedCopyId] = useState<string | null>(null);
  const [shareUrlsByObsId, setShareUrlsByObsId] = useState<Record<string, string>>({});
  const [isSharingCurrent, setIsSharingCurrent] = useState(false);
  const [reportCopyState, setReportCopyState] = useState<'idle' | 'copied' | 'error'>('idle');
  const [linkCopyState, setLinkCopyState] = useState<'idle' | 'copied' | 'error'>('idle');
  const [startedAtIso, setStartedAtIso] = useState<string | null>(null);
  const [noteSentiment, setNoteSentiment] = useState<NoteSentiment>('neutral');
  const [noteLockNowTrigger, setNoteLockNowTrigger] = useState(0);
  const [renameActivePartTrigger, setRenameActivePartTrigger] = useState(0);
  const [autoSpellCheck, setAutoSpellCheck] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_SPELLCHECK_KEY);
      if (saved === '0') return false;
      return true;
    } catch {
      return true;
    }
  });
  const [checkingNoteIds, setCheckingNoteIds] = useState<Record<string, boolean>>({});
  const [isBatchSpellChecking, setIsBatchSpellChecking] = useState(false);
  const autoSpellCheckRef = useRef<boolean>(autoSpellCheck);

  useEffect(() => {
    autoSpellCheckRef.current = autoSpellCheck;
    try {
      localStorage.setItem(STORAGE_SPELLCHECK_KEY, autoSpellCheck ? '1' : '0');
    } catch {
      // Ignore storage write failures
    }
  }, [autoSpellCheck]);

  // Authoritative mutable timing & sync refs to prevent drift or stale closures
  const statusRef = useRef<SessionStatus>('idle');
  const activeCatRef = useRef<CategoryId>(0);
  const totalRef = useRef<number>(0);
  const accumRef = useRef<[number, number, number, number]>([0, 0, 0, 0]);
  const lastTickRef = useRef<number | null>(null);
  const pausedAtMsRef = useRef<number | null>(null);
  const currentSavedIdRef = useRef<string | null>(null);
  const createdAtRef = useRef<string | null>(null);
  const noteInputRef = useRef<HTMLInputElement | null>(null);
  const generalNoteInputRef = useRef<HTMLInputElement | null>(null);
  const lessonInfoRef = useRef<LessonInfo>(lessonInfo);
  const categoriesRef = useRef<CategoryConfig[]>(categories);
  const segmentsRef = useRef<TimelineSegment[]>([]);
  const partsRef = useRef<LessonPart[]>([]);
  const logsRef = useRef<LogEntry[]>([]);
  const savedObservationsRef = useRef<SavedObservation[]>(savedObservations);
  const templatesRef = useRef<ObservationTemplate[]>(templates);
  const userRef = useRef<User | null>(null);
  const cloudDocIdsRef = useRef<Set<string>>(new Set());
  const cloudTemplateIdsRef = useRef<Set<string>>(new Set());
  const lastCloudSaveMsRef = useRef<number>(0);
  const migratedLocalForUidRef = useRef<string | null>(null);
  const migratedTemplatesForUidRef = useRef<string | null>(null);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    activeCatRef.current = activeCat;
  }, [activeCat]);

  useEffect(() => {
    lessonInfoRef.current = lessonInfo;
  }, [lessonInfo]);

  useEffect(() => {
    categoriesRef.current = categories;
  }, [categories]);

  useEffect(() => {
    savedObservationsRef.current = savedObservations;
  }, [savedObservations]);

  useEffect(() => {
    templatesRef.current = templates;
  }, [templates]);

  const persistHistory = useCallback((items: SavedObservation[], writeToLocal = true) => {
    const trimmed = items.slice(0, 25);
    savedObservationsRef.current = trimmed;
    setSavedObservations(trimmed);
    if (writeToLocal) {
      writeLocalObservations(trimmed);
    }
  }, []);

  const saveSessionSnapshot = useCallback(
    (statusOverride?: SessionStatus, syncCloud = true) => {
      const sessionId = currentSavedIdRef.current;
      const effectiveStatus = statusOverride ?? statusRef.current;
      if (!sessionId || effectiveStatus === 'idle') return;

      const nowIso = new Date().toISOString();
      if (!createdAtRef.current) {
        createdAtRef.current = nowIso;
      }

      const record: SavedObservation = {
        id: sessionId,
        createdAt: createdAtRef.current,
        updatedAt: nowIso,
        status: effectiveStatus,
        lessonInfo: lessonInfoRef.current,
        totalElapsed: totalRef.current,
        accum: [...accumRef.current] as [number, number, number, number],
        categories: categoriesRef.current,
        timelineSegments: segmentsRef.current,
        lessonParts: partsRef.current,
        logs: logsRef.current,
      };

      const activeUser = userRef.current;
      const others = savedObservationsRef.current.filter((item) => item.id !== sessionId);

      // Update React state and keep a local backup until cloud sync confirms success
      persistHistory([record, ...others], !activeUser?.uid);
      if (activeUser?.uid) {
        const localBackups = loadSavedObservations().filter((item) => item.id !== sessionId);
        writeLocalObservations([record, ...localBackups]);
      }

      if (activeUser?.uid && syncCloud) {
        lastCloudSaveMsRef.current = Date.now();
        const exists = cloudDocIdsRef.current.has(record.id);
        void saveObservationToCloud(activeUser.uid, record, exists)
          .then(() => {
            cloudDocIdsRef.current.add(record.id);
            removeLocalObservationIds([record.id]);
          })
          .catch((err) => {
            console.error('Fout bij online opslaan:', err);
            setCloudError(
              'Online synchronisatie mislukt. De observatie is wel lokaal op dit toestel bewaard.'
            );
          });
      }
    },
    [persistHistory]
  );

  // Firebase Authentication listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      userRef.current = nextUser;
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        migratedLocalForUidRef.current = null;
        migratedTemplatesForUidRef.current = null;
        cloudDocIdsRef.current.clear();
        cloudTemplateIdsRef.current.clear();
        const localItems = loadSavedObservations();
        savedObservationsRef.current = localItems;
        setSavedObservations(localItems);
        const localTpls = loadSavedTemplates();
        templatesRef.current = localTpls;
        setTemplates(localTpls);
      } else if (currentSavedIdRef.current && statusRef.current !== 'idle') {
        saveSessionSnapshot(undefined, true);
      }
    });
    return () => unsub();
  }, [saveSessionSnapshot]);

  // Firestore real-time subscription + automatic migration of existing local observations on login
  useEffect(() => {
    if (!authReady || !user?.uid) return;
    const uid = user.uid;

    const unsub = subscribeUserObservations(
      uid,
      (cloudItems) => {
        const cloudIds = new Set(cloudItems.map((item) => item.id));
        cloudDocIdsRef.current = cloudIds;

        if (migratedLocalForUidRef.current !== uid) {
          migratedLocalForUidRef.current = uid;
          const localItems = loadSavedObservations();
          const toMigrate = localItems.filter((item) => !cloudIds.has(item.id));
          const alreadyInCloudIds = localItems
            .filter((item) => cloudIds.has(item.id))
            .map((item) => item.id);

          if (alreadyInCloudIds.length > 0) {
            removeLocalObservationIds(alreadyInCloudIds);
          }

          if (toMigrate.length > 0) {
            const merged = [...toMigrate, ...cloudItems].sort((a, b) => {
              const tA = new Date(a.updatedAt ?? a.createdAt).getTime();
              const tB = new Date(b.updatedAt ?? b.createdAt).getTime();
              return tB - tA;
            });
            savedObservationsRef.current = merged;
            setSavedObservations(merged);

            void Promise.all(
              toMigrate.map(async (obs) => {
                await saveObservationToCloud(uid, obs, false);
                cloudDocIdsRef.current.add(obs.id);
                return obs.id;
              })
            )
              .then((migratedIds) => {
                removeLocalObservationIds(migratedIds);
                setCloudError(null);
              })
              .catch((err) => {
                console.error('Overzetten van lokale observaties mislukt:', err);
                setCloudError(
                  'Niet alle lokale observaties konden online worden overgezet. Probeer later opnieuw.'
                );
              });
            return;
          }
        }

        savedObservationsRef.current = cloudItems;
        setSavedObservations(cloudItems);
        setCloudError(null);
      },
      (err) => {
        console.error('Fout bij laden online observaties:', err);
        setCloudError(
          'Kon online observaties niet ophalen. Controleer je internetverbinding of probeer opnieuw.'
        );
      }
    );

    const unsubTemplates = subscribeUserTemplates(
      uid,
      (cloudTpls) => {
        const cloudIds = new Set(cloudTpls.map((item) => item.id));
        cloudTemplateIdsRef.current = cloudIds;

        if (migratedTemplatesForUidRef.current !== uid) {
          migratedTemplatesForUidRef.current = uid;
          const localTpls = loadSavedTemplates();
          const toMigrate = localTpls.filter((item) => !cloudIds.has(item.id));
          const alreadyInCloudIds = localTpls
            .filter((item) => cloudIds.has(item.id))
            .map((item) => item.id);

          if (alreadyInCloudIds.length > 0) {
            removeLocalTemplateIds(alreadyInCloudIds);
          }

          if (toMigrate.length > 0) {
            const merged = [...toMigrate, ...cloudTpls].sort((a, b) => {
              const tA = new Date(a.updatedAt ?? a.createdAt).getTime();
              const tB = new Date(b.updatedAt ?? b.createdAt).getTime();
              return tB - tA;
            });
            templatesRef.current = merged;
            setTemplates(merged);

            void Promise.all(
              toMigrate.map(async (tpl) => {
                await saveTemplateToCloud(uid, tpl, false);
                cloudTemplateIdsRef.current.add(tpl.id);
                return tpl.id;
              })
            )
              .then((migratedIds) => {
                removeLocalTemplateIds(migratedIds);
              })
              .catch((err) => {
                console.error('Overzetten van lokale sjablonen mislukt:', err);
                setCloudError(
                  'Niet alle lokale sjablonen konden online in je profiel worden bewaard.'
                );
              });
            return;
          }
        }

        templatesRef.current = cloudTpls;
        setTemplates(cloudTpls);
      },
      (err) => {
        console.error('Fout bij laden online sjablonen:', err);
        setCloudError(
          'Kon opgeslagen sjablonen niet ophalen uit je profiel.'
        );
      }
    );

    return () => {
      unsub();
      unsubTemplates();
    };
  }, [authReady, user?.uid]);

  const handleSignIn = useCallback(async () => {
    try {
      setCloudError(null);
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      console.error('Inloggen mislukt:', err);
      setCloudError('Inloggen met Google is mislukt. Probeer opnieuw.');
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    try {
      await signOut(auth);
      setCloudError(null);
    } catch (err) {
      console.error('Uitloggen mislukt:', err);
    }
  }, []);

  // Load shared observation whenever ?share=<shareId> or ?obs=<encoded> is active
  useEffect(() => {
    if (!sharedRoute) {
      setSharedLoading(false);
      setSharedError(null);
      setSharedObs(null);
      setSavedSharedCopyId(null);
      return;
    }

    let cancelled = false;
    setSharedLoading(true);
    setSharedError(null);
    setSavedSharedCopyId(null);

    const loadPromise =
      sharedRoute.mode === 'firestore'
        ? getSharedObservation(sharedRoute.value)
        : decodeObservationFromUrl(sharedRoute.value);

    void loadPromise
      .then((data) => {
        if (cancelled) return;
        if (!data) {
          setSharedObs(null);
          setSharedError(
            'Deze gedeelde observatie bestaat niet of is niet langer beschikbaar.'
          );
        } else {
          setSharedObs(data);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Fout bij ophalen gedeelde observatie:', err);
        setSharedObs(null);
        setSharedError(
          'De gedeelde observatie kon niet worden opgehaald. Controleer de link en probeer opnieuw.'
        );
      })
      .finally(() => {
        if (!cancelled) {
          setSharedLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [sharedRoute]);

  const ensureSignedInForAction = useCallback(async (): Promise<User | null> => {
    if (userRef.current) {
      return userRef.current;
    }
    try {
      setCloudError(null);
      const cred = await signInWithPopup(auth, googleProvider);
      userRef.current = cred.user;
      setUser(cred.user);
      return cred.user;
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return null;
      }
      console.error('Inloggen mislukt:', err);
      setCloudError('Inloggen met Google is mislukt. Probeer opnieuw.');
      return null;
    }
  }, []);

  const handleGenerateShareLinkForObservation = useCallback(
    async (obs: SavedObservation): Promise<string | null> => {
      const publicOrigin = getPublicShareOrigin();
      const activeUser = userRef.current;

      if (activeUser?.uid) {
        const cache = loadShareIdMap();
        const cacheKey = `${activeUser.uid}:${obs.id}`;
        const existingShareId = cache[cacheKey];
        const shareId = existingShareId || createId();

        try {
          setCloudError(null);
          await publishSharedObservation(activeUser.uid, shareId, obs, !!existingShareId);
          saveShareIdMapping(activeUser.uid, obs.id, shareId);
          const shareUrl = `${publicOrigin}${window.location.pathname}?share=${encodeURIComponent(shareId)}`;
          setShareUrlsByObsId((prev) => ({ ...prev, [obs.id]: shareUrl }));
          return shareUrl;
        } catch (err) {
          console.error('Online deellink aanmaken mislukt, val terug op directe link:', err);
        }
      }

      try {
        setCloudError(null);
        const encoded = await encodeObservationForUrl(obs);
        const shareUrl = `${publicOrigin}${window.location.pathname}?obs=${encodeURIComponent(encoded)}`;
        setShareUrlsByObsId((prev) => ({ ...prev, [obs.id]: shareUrl }));
        return shareUrl;
      } catch (err) {
        console.error('Deellink aanmaken mislukt:', err);
        setCloudError('Kon geen deellink aanmaken. Probeer het opnieuw.');
        return null;
      }
    },
    []
  );

  const handleShareCurrentObservation = useCallback(async (): Promise<string | null> => {
    if (statusRef.current === 'idle') return null;
    if (!currentSavedIdRef.current) {
      currentSavedIdRef.current = createId();
    }
    const nowIso = new Date().toISOString();
    const obsSnapshot: SavedObservation = {
      id: currentSavedIdRef.current,
      createdAt: createdAtRef.current ?? nowIso,
      updatedAt: nowIso,
      status: statusRef.current,
      lessonInfo: lessonInfoRef.current,
      totalElapsed: totalRef.current,
      accum: [...accumRef.current] as [number, number, number, number],
      categories: categoriesRef.current,
      timelineSegments: segmentsRef.current,
      lessonParts: partsRef.current,
      logs: logsRef.current,
    };

    setIsSharingCurrent(true);
    try {
      return await handleGenerateShareLinkForObservation(obsSnapshot);
    } finally {
      setIsSharingCurrent(false);
    }
  }, [handleGenerateShareLinkForObservation]);

  const handleExitSharedView = useCallback(() => {
    if (window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    setSharedRoute(null);
    setScreen('setup');
  }, []);

  const handleSaveSharedToAccount = useCallback(async () => {
    if (!sharedObs || isSavingSharedCopy) return;
    setIsSavingSharedCopy(true);
    try {
      const activeUser = await ensureSignedInForAction();
      if (!activeUser?.uid) return;

      const newId = createId();
      const nowIso = new Date().toISOString();
      const copyRecord: SavedObservation = {
        id: newId,
        createdAt: nowIso,
        updatedAt: nowIso,
        status: sharedObs.status ?? 'stopped',
        lessonInfo: sharedObs.lessonInfo,
        totalElapsed: sharedObs.totalElapsed,
        accum: [...sharedObs.accum] as [number, number, number, number],
        categories: normalizeCategories(sharedObs.categories),
        timelineSegments: sharedObs.timelineSegments,
        lessonParts: sharedObs.lessonParts,
        logs: normalizeLogs(sharedObs.logs),
      };

      await saveObservationToCloud(activeUser.uid, copyRecord, false);
      cloudDocIdsRef.current.add(newId);
      const updated = [
        copyRecord,
        ...savedObservationsRef.current.filter((item) => item.id !== newId),
      ];
      savedObservationsRef.current = updated;
      setSavedObservations(updated);
      setSavedSharedCopyId(newId);
    } finally {
      setIsSavingSharedCopy(false);
    }
  }, [sharedObs, isSavingSharedCopy, ensureSignedInForAction]);

  const flushTick = useCallback((): { total: number; accum: [number, number, number, number] } => {
    if (statusRef.current !== 'running' || lastTickRef.current === null) {
      return { total: totalRef.current, accum: accumRef.current };
    }
    const now = Date.now();
    const delta = Math.max(0, now - lastTickRef.current);
    lastTickRef.current = now;

    if (delta > 0) {
      const nextTotal = totalRef.current + delta;
      const nextAccum: [number, number, number, number] = [...accumRef.current] as [
        number,
        number,
        number,
        number,
      ];
      nextAccum[activeCatRef.current] += delta;

      totalRef.current = nextTotal;
      accumRef.current = nextAccum;

      setTotalElapsed(nextTotal);
      setAccum(nextAccum);
    }

    return { total: totalRef.current, accum: accumRef.current };
  }, []);

  // Main UI tick loop while running
  useEffect(() => {
    if (status !== 'running') return;
    const intervalId = window.setInterval(() => {
      flushTick();
    }, 100);
    return () => window.clearInterval(intervalId);
  }, [status, flushTick]);

  // Periodic local auto-save every 2s + throttled cloud sync every 15s while running
  useEffect(() => {
    if (status !== 'running') return;
    const saveId = window.setInterval(() => {
      flushTick();
      const shouldSyncCloud = Date.now() - lastCloudSaveMsRef.current >= 15000;
      saveSessionSnapshot('running', shouldSyncCloud);
    }, 2000);
    return () => window.clearInterval(saveId);
  }, [status, flushTick, saveSessionSnapshot]);

  useEffect(() => {
    const handleVisibilityOrUnload = () => {
      if (statusRef.current === 'running') {
        flushTick();
        saveSessionSnapshot('running', true);
      } else if (statusRef.current === 'paused') {
        saveSessionSnapshot('paused', true);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handleVisibilityOrUnload();
      }
    };

    window.addEventListener('beforeunload', handleVisibilityOrUnload);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('beforeunload', handleVisibilityOrUnload);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [flushTick, saveSessionSnapshot]);

  const handleBeginWorkspace = (
    info: LessonInfo,
    configuredCategories: CategoryConfig[]
  ) => {
    const defaultStartCat: CategoryId = 0; // Organisatie
    lessonInfoRef.current = info;
    categoriesRef.current = configuredCategories;
    setLessonInfo(info);
    setCategories(configuredCategories);
    setActiveCat(defaultStartCat);
    activeCatRef.current = defaultStartCat;

    statusRef.current = 'idle';
    totalRef.current = 0;
    accumRef.current = [0, 0, 0, 0];
    lastTickRef.current = null;
    pausedAtMsRef.current = null;
    currentSavedIdRef.current = null;
    createdAtRef.current = null;
    segmentsRef.current = [];
    partsRef.current = [];
    logsRef.current = [];

    setStatus('idle');
    setTotalElapsed(0);
    setAccum([0, 0, 0, 0]);
    setTimelineSegments([]);
    setLessonParts([]);
    setLogs([]);
    setStartedAtIso(null);
    setScreen('workspace');

    try {
      if (localStorage.getItem(STORAGE_TUTORIAL_HIDDEN_KEY) !== '1') {
        setTutorialOpen(true);
      }
    } catch {
      setTutorialOpen(true);
    }
  };

  const handleStartObservation = useCallback(() => {
    if (statusRef.current !== 'idle') return;

    const now = Date.now();
    const startedDate = new Date(now);
    const realDate = startedDate.toLocaleDateString('nl-BE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
    const realTime = startedDate.toLocaleTimeString('nl-BE', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const initialCat = activeCatRef.current;
    const partId = createId();
    const sessionId = createId();

    currentSavedIdRef.current = sessionId;
    createdAtRef.current = startedDate.toISOString();
    setStartedAtIso(createdAtRef.current);
    totalRef.current = 0;
    accumRef.current = [0, 0, 0, 0];
    lastTickRef.current = now;
    pausedAtMsRef.current = null;
    statusRef.current = 'running';

    const initSegments: TimelineSegment[] = [
      {
        id: createId(),
        start: 0,
        end: null,
        cat: initialCat,
      },
    ];
    const initParts: LessonPart[] = [
      {
        id: partId,
        index: 1,
        start: 0,
        end: null,
        label: '',
      },
    ];
    const initLogs: LogEntry[] = [
      {
        id: createId(),
        level: 'L1',
        kind: 'start',
        timestampMs: 0,
        text: `OBSERVATIE GESTART (${realDate} om ${realTime})`,
      },
      {
        id: createId(),
        level: 'L2',
        kind: 'switch',
        timestampMs: 0,
        cat: initialCat,
        text: `→ ${categoriesRef.current[initialCat].name}`,
      },
    ];

    segmentsRef.current = initSegments;
    partsRef.current = initParts;
    logsRef.current = initLogs;

    setTotalElapsed(0);
    setAccum([0, 0, 0, 0]);
    setStatus('running');
    setTimelineSegments(initSegments);
    setLessonParts(initParts);
    setLogs(initLogs);
    saveSessionSnapshot('running', true);
  }, [saveSessionSnapshot]);

  const handleTogglePause = useCallback(() => {
    if (statusRef.current === 'running') {
      const { total } = flushTick();
      const nowMs = Date.now();
      pausedAtMsRef.current = nowMs;
      lastTickRef.current = null;
      statusRef.current = 'paused';
      setStatus('paused');

      const nextLogs: LogEntry[] = [
        ...logsRef.current,
        {
          id: createId(),
          level: 'L1',
          kind: 'pause',
          timestampMs: total,
          text: `OBSERVATIE GEPAUZEERD (${formatRealClock(nowMs)})`,
        },
      ];
      logsRef.current = nextLogs;
      setLogs(nextLogs);
      saveSessionSnapshot('paused', true);
    } else if (statusRef.current === 'paused') {
      const nowMs = Date.now();
      const pauseDurationMs =
        pausedAtMsRef.current !== null ? Math.max(0, nowMs - pausedAtMsRef.current) : null;
      pausedAtMsRef.current = null;
      lastTickRef.current = nowMs;
      statusRef.current = 'running';
      setStatus('running');

      const resumeText =
        pauseDurationMs !== null
          ? `OBSERVATIE HERVAT (${formatRealClock(nowMs)} · pauzeduur: ${fmt(pauseDurationMs)})`
          : `OBSERVATIE HERVAT (${formatRealClock(nowMs)})`;

      const nextLogs: LogEntry[] = [
        ...logsRef.current,
        {
          id: createId(),
          level: 'L1',
          kind: 'resume',
          timestampMs: totalRef.current,
          text: resumeText,
        },
      ];
      logsRef.current = nextLogs;
      setLogs(nextLogs);
      saveSessionSnapshot('running', true);
    }
  }, [flushTick, saveSessionSnapshot]);

  const handleSelectCategory = useCallback(
    (newCat: CategoryId) => {
      if (statusRef.current === 'stopped') return;

      if (statusRef.current === 'idle') {
        activeCatRef.current = newCat;
        setActiveCat(newCat);
        return;
      }

      if (newCat === activeCatRef.current) return;

      const { total } = flushTick();
      const prevCat = activeCatRef.current;
      activeCatRef.current = newCat;
      setActiveCat(newCat);

      let prevSegmentDuration = 0;
      const prevSegments = segmentsRef.current;
      let nextSegments: TimelineSegment[];

      if (prevSegments.length === 0) {
        nextSegments = [{ id: createId(), start: total, end: null, cat: newCat }];
      } else {
        const updated = [...prevSegments];
        const last = updated[updated.length - 1];
        prevSegmentDuration = Math.max(0, total - last.start);
        updated[updated.length - 1] = { ...last, end: total };
        updated.push({ id: createId(), start: total, end: null, cat: newCat });
        nextSegments = updated;
      }

      segmentsRef.current = nextSegments;
      setTimelineSegments(nextSegments);

      const nextLogs: LogEntry[] = [
        ...logsRef.current,
        {
          id: createId(),
          level: 'L2',
          kind: 'switch',
          timestampMs: total,
          cat: newCat,
          durationMs: prevSegmentDuration,
          text: `→ ${categoriesRef.current[newCat].name} (${categoriesRef.current[prevCat].name}: ${fmt(prevSegmentDuration)})`,
        },
      ];
      logsRef.current = nextLogs;
      setLogs(nextLogs);
      saveSessionSnapshot(undefined, true);
    },
    [flushTick, saveSessionSnapshot]
  );

  const handleAddManualLessonPart = useCallback(() => {
    if (statusRef.current !== 'running' && statusRef.current !== 'paused') return;
    const { total } = flushTick();
    const newPartId = createId();

    const prevParts = partsRef.current;
    const nextParts = prevParts.map((part, idx) =>
      idx === prevParts.length - 1 ? { ...part, end: total } : part
    );
    nextParts.push({
      id: newPartId,
      index: prevParts.length + 1,
      start: total,
      end: null,
      label: '',
    });
    partsRef.current = nextParts;
    setLessonParts(nextParts);

    const instructieCat: CategoryId = 1;
    const prevCat = activeCatRef.current;
    const needsCatSwitch = prevCat !== instructieCat;
    let prevSegmentDuration = 0;

    if (needsCatSwitch) {
      activeCatRef.current = instructieCat;
      setActiveCat(instructieCat);

      const prevSegments = segmentsRef.current;
      let nextSegments: TimelineSegment[];
      if (prevSegments.length === 0) {
        nextSegments = [{ id: createId(), start: total, end: null, cat: instructieCat }];
      } else {
        const updated = [...prevSegments];
        const last = updated[updated.length - 1];
        prevSegmentDuration = Math.max(0, total - last.start);
        updated[updated.length - 1] = { ...last, end: total };
        updated.push({ id: createId(), start: total, end: null, cat: instructieCat });
        nextSegments = updated;
      }
      segmentsRef.current = nextSegments;
      setTimelineSegments(nextSegments);
    }

    const nextLogs: LogEntry[] = [
      ...logsRef.current,
      {
        id: createId(),
        level: 'L1',
        kind: 'lesson_part',
        timestampMs: total,
        lessonPartId: newPartId,
        text: 'NIEUW LESDEEL',
      },
      ...(needsCatSwitch
        ? [
            {
              id: createId(),
              level: 'L2' as const,
              kind: 'switch' as const,
              timestampMs: total,
              cat: instructieCat,
              durationMs: prevSegmentDuration,
              text: `→ ${categoriesRef.current[instructieCat].name} (${categoriesRef.current[prevCat].name}: ${fmt(prevSegmentDuration)})`,
            },
          ]
        : []),
    ];
    logsRef.current = nextLogs;
    setLogs(nextLogs);
    saveSessionSnapshot(undefined, true);
  }, [flushTick, saveSessionSnapshot]);

  const handleRenameLessonPart = useCallback(
    (partId: string, newLabel: string) => {
      const cleaned = newLabel.trim();
      const nextParts = partsRef.current.map((part) =>
        part.id === partId ? { ...part, label: cleaned } : part
      );
      partsRef.current = nextParts;
      setLessonParts(nextParts);
      saveSessionSnapshot(undefined, true);
    },
    [saveSessionSnapshot]
  );

  const runBackgroundSpellCheck = useCallback(
    async (noteId: string, submittedText: string) => {
      if (!autoSpellCheckRef.current) return;
      const trimmed = submittedText.trim();
      if (trimmed.length < 3 || !/[a-zA-ZÀ-ÿ]/.test(trimmed)) return;

      setCheckingNoteIds((prev) => ({ ...prev, [noteId]: true }));
      try {
        const outcome = await proofreadObservationNote(trimmed);
        if (!outcome.ok) {
          if (
            outcome.error &&
            (outcome.code === 'QUOTA_EXHAUSTED' ||
              outcome.code === 'API_KEY_ERROR' ||
              outcome.code === 'MISSING_KEY')
          ) {
            setSpellCheckError(outcome.error);
          }
          return;
        }
        setSpellCheckError(null);
        const result = outcome.result;
        if (!result.changed || result.correctedText === trimmed) {
          return;
        }

        let updated = false;
        const nextLogs = logsRef.current.map((entry) => {
          if (entry.id !== noteId) return entry;
          // Guard against overwriting manual edits made while spellcheck was in flight
          if (entry.text !== trimmed) return entry;
          updated = true;
          return {
            ...entry,
            text: result.correctedText,
            originalText: trimmed,
            correctedText: result.correctedText,
          };
        });

        if (!updated) return;
        logsRef.current = nextLogs;
        setLogs(nextLogs);
        saveSessionSnapshot(undefined, true);
      } finally {
        setCheckingNoteIds((prev) => {
          if (!prev[noteId]) return prev;
          const next = { ...prev };
          delete next[noteId];
          return next;
        });
      }
    },
    [saveSessionSnapshot]
  );

  const runBatchSpellCheck = useCallback(
    async (sourceLogs?: LogEntry[]) => {
      const candidateLogs = sourceLogs ?? logsRef.current;
      const eligible = candidateLogs.filter((entry) => {
        if (entry.kind !== 'note' && entry.kind !== 'general_note') return false;
        const raw = (entry.originalText ?? entry.text).trim();
        if (raw.length < 3 || !/[a-zA-ZÀ-ÿ]/.test(raw)) return false;
        const userRevertedToOriginal = Boolean(
          entry.originalText &&
            entry.correctedText &&
            entry.originalText !== entry.correctedText &&
            entry.text === entry.originalText
        );
        return !userRevertedToOriginal;
      });

      if (eligible.length === 0) return;

      const expectedCurrentById = new Map<string, string>();
      const trueOriginalById = new Map<string, string>();
      const batchInput = eligible.map((entry) => {
        const raw = (entry.originalText ?? entry.text).trim();
        expectedCurrentById.set(entry.id, entry.text);
        trueOriginalById.set(entry.id, raw);
        return { id: entry.id, text: raw };
      });

      setIsBatchSpellChecking(true);
      setCheckingNoteIds((prev) => {
        const next = { ...prev };
        for (const item of batchInput) {
          next[item.id] = true;
        }
        return next;
      });

      try {
        const outcome = await proofreadObservationBatch(batchInput);
        if (!outcome.ok) {
          if (
            outcome.error &&
            (outcome.code === 'QUOTA_EXHAUSTED' ||
              outcome.code === 'API_KEY_ERROR' ||
              outcome.code === 'MISSING_KEY')
          ) {
            setSpellCheckError(outcome.error);
          }
          return;
        }

        setSpellCheckError(null);
        const resultById = new Map(outcome.results.map((r) => [r.id, r]));

        let anyUpdated = false;
        const nextLogs = logsRef.current.map((entry) => {
          const res = resultById.get(entry.id);
          if (!res) return entry;

          // Respect edits made while batch spellcheck was in flight
          const expectedCurrent = expectedCurrentById.get(entry.id);
          if (expectedCurrent !== undefined && entry.text !== expectedCurrent) {
            return entry;
          }

          const trueOriginal = trueOriginalById.get(entry.id) ?? entry.text;
          const aiText = res.correctedText;
          if (aiText === entry.text) return entry;

          if (aiText !== trueOriginal) {
            anyUpdated = true;
            return {
              ...entry,
              text: aiText,
              originalText: trueOriginal,
              correctedText: aiText,
            };
          }

          return entry;
        });

        if (!anyUpdated) return;
        logsRef.current = nextLogs;
        setLogs(nextLogs);
        saveSessionSnapshot(undefined, true);
      } finally {
        setIsBatchSpellChecking(false);
        setCheckingNoteIds((prev) => {
          const next = { ...prev };
          let changed = false;
          for (const item of batchInput) {
            if (next[item.id]) {
              delete next[item.id];
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      }
    },
    [saveSessionSnapshot]
  );

  const handleAddNote = useCallback(
    (text: string, timestampMs: number, sentiment: NoteSentiment = 'neutral') => {
      const noteId = createId();
      const nextEntry: LogEntry = {
        id: noteId,
        level: 'L3',
        kind: 'note',
        timestampMs,
        cat: activeCatRef.current,
        text,
      };
      if (sentiment === 'positive' || sentiment === 'negative') {
        nextEntry.sentiment = sentiment;
      }
      const nextLogs: LogEntry[] = [...logsRef.current, nextEntry];
      logsRef.current = nextLogs;
      setLogs(nextLogs);
      saveSessionSnapshot(undefined, true);
      void runBackgroundSpellCheck(noteId, text);
    },
    [runBackgroundSpellCheck, saveSessionSnapshot]
  );

  const handleAddGeneralNote = useCallback(
    (text: string, sentiment: NoteSentiment = 'neutral') => {
      const noteId = createId();
      const nextEntry: LogEntry = {
        id: noteId,
        level: 'L3',
        kind: 'general_note',
        timestampMs: totalRef.current,
        text,
      };
      if (sentiment === 'positive' || sentiment === 'negative') {
        nextEntry.sentiment = sentiment;
      }
      const nextLogs: LogEntry[] = [...logsRef.current, nextEntry];
      logsRef.current = nextLogs;
      setLogs(nextLogs);
      saveSessionSnapshot(undefined, true);
      void runBackgroundSpellCheck(noteId, text);
    },
    [runBackgroundSpellCheck, saveSessionSnapshot]
  );

  const handleAddPostStopPartNote = useCallback(
    (partId: string, text: string, sentiment: NoteSentiment = 'neutral') => {
      const partIdx = partsRef.current.findIndex((p) => p.id === partId);
      const part = partIdx >= 0 ? partsRef.current[partIdx] : undefined;
      if (!part) return;

      const noteId = createId();
      const newEntry: LogEntry = {
        id: noteId,
        level: 'L3',
        kind: 'note',
        timestampMs: part.start,
        lessonPartId: partId,
        omitTimestamp: true,
        text,
      };
      if (sentiment === 'positive' || sentiment === 'negative') {
        newEntry.sentiment = sentiment;
      }

      const prevLogs = logsRef.current;
      let startSearchIdx = 0;
      if (partIdx > 0) {
        const partMarkerIdx = prevLogs.findIndex(
          (entry) => entry.kind === 'lesson_part' && entry.lessonPartId === partId
        );
        startSearchIdx = partMarkerIdx >= 0 ? partMarkerIdx + 1 : prevLogs.length;
      }

      let insertIdx = prevLogs.length;
      for (let i = startSearchIdx; i < prevLogs.length; i++) {
        if (prevLogs[i].kind === 'lesson_part' || prevLogs[i].kind === 'stop') {
          insertIdx = i;
          break;
        }
      }

      const nextLogs = [
        ...prevLogs.slice(0, insertIdx),
        newEntry,
        ...prevLogs.slice(insertIdx),
      ];
      logsRef.current = nextLogs;
      setLogs(nextLogs);
      saveSessionSnapshot(undefined, true);
      void runBackgroundSpellCheck(noteId, text);
    },
    [runBackgroundSpellCheck, saveSessionSnapshot]
  );

  const handleEditLogNote = useCallback(
    (noteId: string, newText: string, newSentiment?: NoteSentiment) => {
      const cleaned = newText.trim();
      if (!cleaned) return;
      let changed = false;
      let textChanged = false;
      const nextLogs = logsRef.current.map((entry) => {
        if (entry.id !== noteId) return entry;
        changed = true;
        textChanged = entry.text !== cleaned;
        const updated: LogEntry = { ...entry, text: cleaned };
        if (textChanged) {
          delete updated.originalText;
          delete updated.correctedText;
        }
        if (newSentiment === 'positive' || newSentiment === 'negative') {
          updated.sentiment = newSentiment;
        } else if (newSentiment === 'neutral') {
          delete updated.sentiment;
        }
        return updated;
      });
      if (!changed) return;
      logsRef.current = nextLogs;
      setLogs(nextLogs);
      saveSessionSnapshot(undefined, true);
      if (textChanged) {
        void runBackgroundSpellCheck(noteId, cleaned);
      }
    },
    [runBackgroundSpellCheck, saveSessionSnapshot]
  );

  const handleToggleNoteCorrection = useCallback(
    (noteId: string) => {
      let changed = false;
      const nextLogs = logsRef.current.map((entry) => {
        if (entry.id !== noteId || !entry.originalText) return entry;
        const orig = entry.originalText;
        const corr = entry.correctedText ?? (orig !== entry.text ? entry.text : undefined);
        if (!corr || orig === corr) return entry;

        changed = true;
        const showingCorrected = entry.text === corr;
        return {
          ...entry,
          text: showingCorrected ? orig : corr,
          originalText: orig,
          correctedText: corr,
        };
      });
      if (!changed) return;
      logsRef.current = nextLogs;
      setLogs(nextLogs);
      saveSessionSnapshot(undefined, true);
    },
    [saveSessionSnapshot]
  );

  const handleDeleteLogNote = useCallback(
    (noteId: string) => {
      const nextLogs = logsRef.current.filter((entry) => entry.id !== noteId);
      if (nextLogs.length === logsRef.current.length) return;
      logsRef.current = nextLogs;
      setLogs(nextLogs);
      saveSessionSnapshot(undefined, true);
    },
    [saveSessionSnapshot]
  );

  const handleReorderGeneralNotes = useCallback(
    (orderedIds: string[]) => {
      const prevLogs = logsRef.current;
      const generalById = new Map<string, LogEntry>();
      for (const entry of prevLogs) {
        if (entry.kind === 'general_note') {
          generalById.set(entry.id, entry);
        }
      }

      const reorderedGeneral: LogEntry[] = [];
      const usedIds = new Set<string>();
      for (const id of orderedIds) {
        const found = generalById.get(id);
        if (found) {
          reorderedGeneral.push(found);
          usedIds.add(id);
        }
      }
      for (const entry of prevLogs) {
        if (entry.kind === 'general_note' && !usedIds.has(entry.id)) {
          reorderedGeneral.push(entry);
        }
      }

      const nonGeneral = prevLogs.filter((entry) => entry.kind !== 'general_note');
      const nextLogs = [...nonGeneral, ...reorderedGeneral];
      logsRef.current = nextLogs;
      setLogs(nextLogs);
      saveSessionSnapshot(undefined, true);
    },
    [saveSessionSnapshot]
  );

  const handleCopyCurrentReport = useCallback(async () => {
    try {
      await copyObservationReportToClipboard({
        lessonInfo: lessonInfoRef.current,
        totalElapsed: totalRef.current,
        accum: accumRef.current,
        categories: categoriesRef.current,
        lessonParts: partsRef.current,
        timelineSegments: segmentsRef.current,
        logs: logsRef.current,
      });
      setReportCopyState('copied');
      setTimeout(() => setReportCopyState('idle'), 2500);
    } catch {
      setReportCopyState('error');
      setTimeout(() => setReportCopyState('idle'), 3000);
    }
  }, []);

  const handleShareAndCopyCurrent = useCallback(async () => {
    if (isSharingCurrent) return;
    const url = await handleShareCurrentObservation();
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setLinkCopyState('copied');
      setTimeout(() => setLinkCopyState('idle'), 3000);
    } catch {
      setLinkCopyState('idle');
    }
  }, [handleShareCurrentObservation, isSharingCurrent]);

  const handleCopyCurrentShareUrl = useCallback(async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setLinkCopyState('copied');
      setTimeout(() => setLinkCopyState('idle'), 2500);
    } catch {
      setLinkCopyState('error');
      setTimeout(() => setLinkCopyState('idle'), 3000);
    }
  }, []);

  const handleStopObservation = useCallback(() => {
    if (statusRef.current !== 'running' && statusRef.current !== 'paused') return;

    const { total } = flushTick();
    lastTickRef.current = null;
    pausedAtMsRef.current = null;
    statusRef.current = 'stopped';
    setStatus('stopped');

    const closedSegments = segmentsRef.current.map((seg, idx) =>
      idx === segmentsRef.current.length - 1 ? { ...seg, end: total } : seg
    );
    const closedParts = partsRef.current.map((part, idx) =>
      idx === partsRef.current.length - 1 ? { ...part, end: total } : part
    );
    const stopEntry: LogEntry = {
      id: createId(),
      level: 'L1',
      kind: 'stop',
      timestampMs: total,
      text: 'OBSERVATIE BEËINDIGD',
    };
    const finalLogs = [...logsRef.current, stopEntry];

    segmentsRef.current = closedSegments;
    partsRef.current = closedParts;
    logsRef.current = finalLogs;

    setTimelineSegments(closedSegments);
    setLessonParts(closedParts);
    setLogs(finalLogs);

    if (!currentSavedIdRef.current) {
      currentSavedIdRef.current = createId();
    }
    saveSessionSnapshot('stopped', true);
    if (autoSpellCheckRef.current) {
      void runBatchSpellCheck(finalLogs);
    }
  }, [flushTick, runBatchSpellCheck, saveSessionSnapshot]);

  const handleContinueObservation = useCallback(() => {
    if (statusRef.current !== 'stopped') return;

    const currentTotal = totalRef.current;
    const currentCat = activeCatRef.current;
    const nowMs = Date.now();

    const nextSegments: TimelineSegment[] =
      segmentsRef.current.length > 0
        ? segmentsRef.current.map((seg, idx) =>
            idx === segmentsRef.current.length - 1 ? { ...seg, end: null } : seg
          )
        : [{ id: createId(), start: currentTotal, end: null, cat: currentCat }];

    const nextParts: LessonPart[] =
      partsRef.current.length > 0
        ? partsRef.current.map((part, idx) =>
            idx === partsRef.current.length - 1 ? { ...part, end: null } : part
          )
        : [{ id: createId(), index: 1, start: currentTotal, end: null, label: '' }];

    const nextLogs: LogEntry[] = [
      ...logsRef.current,
      {
        id: createId(),
        level: 'L1',
        kind: 'resume',
        timestampMs: currentTotal,
        text: `OBSERVATIE VERDERGEZET (${formatRealClock(nowMs)})`,
      },
    ];

    segmentsRef.current = nextSegments;
    partsRef.current = nextParts;
    logsRef.current = nextLogs;
    lastTickRef.current = nowMs;
    pausedAtMsRef.current = null;
    statusRef.current = 'running';

    setTimelineSegments(nextSegments);
    setLessonParts(nextParts);
    setLogs(nextLogs);
    setStatus('running');
    saveSessionSnapshot('running', true);
  }, [saveSessionSnapshot]);

  const handleConfirmReset = () => {
    if (statusRef.current === 'running' || statusRef.current === 'paused') {
      flushTick();
      lastTickRef.current = null;
      statusRef.current = 'paused';
      saveSessionSnapshot('paused', true);
    }

    setConfirmResetOpen(false);
    lastTickRef.current = null;
    pausedAtMsRef.current = null;
    currentSavedIdRef.current = null;
    createdAtRef.current = null;
    statusRef.current = 'idle';
    totalRef.current = 0;
    accumRef.current = [0, 0, 0, 0];
    segmentsRef.current = [];
    partsRef.current = [];
    logsRef.current = [];

    setStatus('idle');
    setTotalElapsed(0);
    setAccum([0, 0, 0, 0]);
    setTimelineSegments([]);
    setLessonParts([]);
    setLogs([]);
    setStartedAtIso(null);
    setScreen('setup');
  };

  const handleOpenSavedObservation = (obs: SavedObservation) => {
    const nextStatus: SessionStatus = 'stopped';
    const lastSegCat =
      obs.timelineSegments[obs.timelineSegments.length - 1]?.cat ?? 0;

    const closedSegments = obs.timelineSegments.map((seg, idx) =>
      idx === obs.timelineSegments.length - 1 && seg.end === null
        ? { ...seg, end: obs.totalElapsed }
        : seg
    );
    const closedParts = obs.lessonParts.map((part, idx) =>
      idx === obs.lessonParts.length - 1 && part.end === null
        ? { ...part, end: obs.totalElapsed }
        : part
    );

    lastTickRef.current = null;
    pausedAtMsRef.current = null;
    currentSavedIdRef.current = obs.id;
    createdAtRef.current = obs.createdAt;
    statusRef.current = nextStatus;
    activeCatRef.current = lastSegCat;
    totalRef.current = obs.totalElapsed;
    accumRef.current = [...obs.accum] as [number, number, number, number];
    const normalizedCategories = normalizeCategories(obs.categories);
    const normalizedLogs = normalizeLogs(obs.logs);

    const normalizedLessonInfo: LessonInfo = {
      title: obs.lessonInfo.title ?? '',
      teacher: obs.lessonInfo.teacher ?? '',
      observer: obs.lessonInfo.observer ?? '',
      location: obs.lessonInfo.location ?? '',
      classGroup: obs.lessonInfo.classGroup ?? '',
    };

    lessonInfoRef.current = normalizedLessonInfo;
    categoriesRef.current = normalizedCategories;
    segmentsRef.current = closedSegments;
    partsRef.current = closedParts;
    logsRef.current = normalizedLogs;

    setLessonInfo(normalizedLessonInfo);
    setCategories(normalizedCategories);
    setActiveCat(lastSegCat);
    setTotalElapsed(obs.totalElapsed);
    setAccum([...obs.accum] as [number, number, number, number]);
    setTimelineSegments(closedSegments);
    setLessonParts(closedParts);
    setLogs(normalizedLogs);
    setStartedAtIso(obs.createdAt);
    setStatus(nextStatus);
    setScreen('workspace');
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  };

  const handleDeleteSavedObservation = (id: string) => {
    const activeUser = userRef.current;
    persistHistory(
      savedObservationsRef.current.filter((item) => item.id !== id),
      !activeUser?.uid
    );
    removeLocalObservationIds([id]);
    if (activeUser?.uid && cloudDocIdsRef.current.has(id)) {
      cloudDocIdsRef.current.delete(id);
      void deleteObservationFromCloud(activeUser.uid, id).catch((err) => {
        console.error('Verwijderen uit cloud mislukt:', err);
        setCloudError('Verwijderen van de online observatie is mislukt.');
      });
    }
  };

  const handleSaveTemplate = useCallback(
    async (input: {
      id?: string;
      name: string;
      lessonInfo: LessonInfo;
      categories: CategoryConfig[];
    }): Promise<ObservationTemplate> => {
      const nowIso = new Date().toISOString();
      const targetId = input.id ?? createId();
      const existing = templatesRef.current.find((t) => t.id === targetId);
      const record: ObservationTemplate = {
        id: targetId,
        name: input.name.trim(),
        lessonInfo: {
          title: input.lessonInfo.title.trim(),
          teacher: input.lessonInfo.teacher.trim(),
          observer: input.lessonInfo.observer.trim(),
          location: input.lessonInfo.location.trim(),
          classGroup: input.lessonInfo.classGroup.trim(),
        },
        categories: normalizeCategories(input.categories),
        createdAt: existing?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };

      const nextList = [
        record,
        ...templatesRef.current.filter((item) => item.id !== record.id),
      ].slice(0, 50);
      templatesRef.current = nextList;
      setTemplates(nextList);

      const activeUser = userRef.current;
      if (activeUser?.uid) {
        const exists = cloudTemplateIdsRef.current.has(record.id);
        try {
          setCloudError(null);
          await saveTemplateToCloud(activeUser.uid, record, exists);
          cloudTemplateIdsRef.current.add(record.id);
          removeLocalTemplateIds([record.id]);
        } catch (err) {
          console.error('Sjabloon online opslaan mislukt:', err);
          writeLocalTemplates(nextList);
          setCloudError(
            'Sjabloon kon niet online in je profiel worden bewaard, maar staat wel lokaal op dit toestel.'
          );
        }
      } else {
        writeLocalTemplates(nextList);
      }

      return record;
    },
    []
  );

  const handleDeleteTemplate = useCallback((id: string) => {
    const nextList = templatesRef.current.filter((item) => item.id !== id);
    templatesRef.current = nextList;
    setTemplates(nextList);

    const activeUser = userRef.current;
    if (!activeUser?.uid) {
      writeLocalTemplates(nextList);
    } else {
      removeLocalTemplateIds([id]);
    }

    if (activeUser?.uid && cloudTemplateIdsRef.current.has(id)) {
      cloudTemplateIdsRef.current.delete(id);
      void deleteTemplateFromCloud(activeUser.uid, id).catch((err) => {
        console.error('Sjabloon verwijderen uit profiel mislukt:', err);
        setCloudError('Verwijderen van het sjabloon uit je profiel is mislukt.');
      });
    }
  }, []);

  // Keypad shortcuts (1, 2, 3, 0 for lesfases, / new lesson part, * rename active part, + positive note, - negative note, NumpadEnter general note, Space start/pause)
  useEffect(() => {
    if (sharedRoute || screen !== 'workspace' || tutorialOpen || confirmResetOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditableTarget =
        !!target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.code === 'NumpadEnter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const isEmptyTimestampNote =
          target === noteInputRef.current &&
          !(target as HTMLInputElement).value.trim();

        if (!isEditableTarget || isEmptyTimestampNote) {
          if (
            statusRef.current !== 'idle' &&
            generalNoteInputRef.current &&
            !generalNoteInputRef.current.disabled
          ) {
            e.preventDefault();
            generalNoteInputRef.current.focus();
          }
          return;
        }
      }

      if (isEditableTarget) {
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }

      if (e.key === '1') handleSelectCategory(0);
      else if (e.key === '2') handleSelectCategory(1);
      else if (e.key === '3') handleSelectCategory(2);
      else if (e.key === '0' || e.code === 'Numpad0') handleSelectCategory(3);
      else if (e.key === '/' || e.code === 'NumpadDivide') {
        if (statusRef.current === 'running' || statusRef.current === 'paused') {
          e.preventDefault();
          handleAddManualLessonPart();
        }
      } else if (e.key === '*' || e.code === 'NumpadMultiply') {
        if (
          statusRef.current !== 'idle' &&
          partsRef.current.length > 0 &&
          viewMode !== 'mobile'
        ) {
          e.preventDefault();
          setRenameActivePartTrigger((n) => n + 1);
        }
      } else if (e.key === '+' || e.code === 'NumpadAdd') {
        if (
          statusRef.current !== 'idle' &&
          noteInputRef.current &&
          !noteInputRef.current.disabled
        ) {
          e.preventDefault();
          setNoteSentiment('positive');
          setNoteLockNowTrigger((n) => n + 1);
          noteInputRef.current.focus();
        }
      } else if (e.key === '-' || e.code === 'NumpadSubtract') {
        if (
          statusRef.current !== 'idle' &&
          noteInputRef.current &&
          !noteInputRef.current.disabled
        ) {
          e.preventDefault();
          setNoteSentiment('negative');
          setNoteLockNowTrigger((n) => n + 1);
          noteInputRef.current.focus();
        }
      } else if (e.code === 'Space') {
        if (statusRef.current === 'idle') {
          e.preventDefault();
          handleStartObservation();
        } else if (statusRef.current === 'running' || statusRef.current === 'paused') {
          e.preventDefault();
          handleTogglePause();
        }
      } else if (
        statusRef.current !== 'idle' &&
        e.key.length === 1 &&
        noteInputRef.current &&
        !noteInputRef.current.disabled
      ) {
        noteInputRef.current.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    sharedRoute,
    screen,
    tutorialOpen,
    confirmResetOpen,
    viewMode,
    handleSelectCategory,
    handleStartObservation,
    handleTogglePause,
    handleAddManualLessonPart,
  ]);

  const handleOpenSavedSharedCopy = (obsId: string) => {
    const found = savedObservationsRef.current.find((item) => item.id === obsId);
    if (window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    setSharedRoute(null);
    if (found) {
      handleOpenSavedObservation(found);
    } else {
      setScreen('setup');
    }
  };

  const statusMeta: Record<SessionStatus, { label: string; className: string }> = {
    idle: {
      label: 'Gereed om te starten',
      className: 'text-slate-700 dark:text-slate-400',
    },
    running: {
      label: 'Observatie loopt',
      className: 'text-emerald-700 dark:text-emerald-400',
    },
    paused: {
      label: 'Gepauzeerd',
      className: 'text-amber-700 dark:text-amber-400',
    },
    stopped: {
      label: 'Observatie afgerond',
      className: 'text-slate-700 dark:text-slate-400',
    },
  };

  const startLabel = getObservationStartLabel(logs, startedAtIso);
  const isCompactMobile = screen === 'workspace' && !sharedRoute && viewMode === 'mobile';
  const lockViewportNoScroll = isCompactMobile && status !== 'stopped';
  const isStoppedReportView = screen === 'workspace' && status === 'stopped';

  useLayoutEffect(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    const raf = requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    });
    return () => cancelAnimationFrame(raf);
  }, [screen, sharedRoute, isStoppedReportView]);

  return (
    <div
      className={`${
        lockViewportNoScroll ? 'h-[100dvh] overflow-hidden' : 'min-h-screen'
      } flex flex-col bg-slate-200 dark:bg-slate-950 text-slate-900 dark:text-slate-100`}
    >
      <HeaderBar
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        onOpenTutorial={!sharedRoute ? () => setTutorialOpen(true) : undefined}
        userEmail={user?.email ?? null}
        authReady={authReady}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        viewMode={!sharedRoute ? viewMode : undefined}
        onToggleViewMode={
          !sharedRoute
            ? () => setViewMode((m) => (m === 'mobile' ? 'full' : 'mobile'))
            : undefined
        }
        autoSpellCheck={!sharedRoute ? autoSpellCheck : undefined}
        onToggleAutoSpellCheck={
          !sharedRoute
            ? () => {
                setAutoSpellCheck((prev) => {
                  const next = !prev;
                  if (!next) setSpellCheckError(null);
                  return next;
                });
              }
            : undefined
        }
        onRequestReset={
          sharedRoute
            ? handleExitSharedView
            : screen === 'workspace'
              ? () => {
                  if (status === 'idle' || status === 'stopped') {
                    handleConfirmReset();
                  } else {
                    setConfirmResetOpen(true);
                  }
                }
              : undefined
        }
      />

      {cloudError && (
        <div
          role="alert"
          className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-3 shrink-0"
        >
          <div className="px-4 py-2.5 rounded-lg border border-amber-400 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-xs sm:text-sm flex items-center justify-between gap-3">
            <span>{cloudError}</span>
            <button
              type="button"
              onClick={() => setCloudError(null)}
              className="p-1 rounded hover:bg-amber-200/60 dark:hover:bg-amber-900/60"
              aria-label="Sluit melding"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {spellCheckError && !sharedRoute && (
        <div
          role="status"
          className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-3 shrink-0"
        >
          <div className="px-4 py-2.5 rounded-lg border border-amber-400 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-xs sm:text-sm flex items-center justify-between gap-3">
            <span>{spellCheckError}</span>
            <button
              type="button"
              onClick={() => setSpellCheckError(null)}
              className="p-1 rounded hover:bg-amber-200/60 dark:hover:bg-amber-900/60 shrink-0"
              aria-label="Sluit spellingcheck-melding"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {sharedRoute ? (
        <main className="flex-1">
          <SharedObservationView
            shareId={sharedRoute.mode === 'firestore' ? sharedRoute.value : 'directe deellink'}
            loading={sharedLoading}
            error={sharedError}
            observation={sharedObs}
            userEmail={user?.email ?? null}
            authReady={authReady}
            isSavingCopy={isSavingSharedCopy}
            savedCopyId={savedSharedCopyId}
            onSaveToAccount={handleSaveSharedToAccount}
            onOpenSavedCopy={handleOpenSavedSharedCopy}
            onExitSharedView={handleExitSharedView}
          />
        </main>
      ) : screen === 'setup' ? (
        <main className="flex-1">
          <SetupScreen
            initialLessonInfo={lessonInfo}
            initialCategories={categories}
            savedObservations={savedObservations}
            templates={templates}
            userEmail={user?.email ?? null}
            authReady={authReady}
            onSignIn={handleSignIn}
            onBeginWorkspace={handleBeginWorkspace}
            onOpenSavedObservation={handleOpenSavedObservation}
            onDeleteSavedObservation={handleDeleteSavedObservation}
            onShareSavedObservation={handleGenerateShareLinkForObservation}
            onSaveTemplate={handleSaveTemplate}
            onDeleteTemplate={handleDeleteTemplate}
          />
        </main>
      ) : isCompactMobile && status === 'stopped' ? (
        <main className="flex-1 max-w-2xl w-full mx-auto px-3 py-4 space-y-4">
          {(() => {
            const currentShareUrl = currentSavedIdRef.current
              ? (shareUrlsByObsId[currentSavedIdRef.current] ?? null)
              : null;
            return (
              <>
                {/* Bovenste frame (mobile): status, totale tijd, deel-picto, kopieer-picto, hervatknop */}
                <section
                  aria-label="Samenvatting observatie"
                  className="rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs font-semibold text-slate-700 dark:text-slate-400">
                        Observatie afgerond
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                        <div className="font-mono-tabular text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-none shrink-0">
                          {fmt(totalElapsed)}
                        </div>
                        <div className="min-w-0 sm:border-l sm:border-slate-200 dark:sm:border-slate-700/80 sm:pl-3 space-y-0.5">
                          <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {lessonInfo.title}
                          </div>
                          <div className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>Lesgever: {lessonInfo.teacher}</span>
                            {lessonInfo.observer?.trim() && (
                              <span>· Obs: {lessonInfo.observer}</span>
                            )}
                            {lessonInfo.location.trim() && (
                              <span>· {lessonInfo.location}</span>
                            )}
                            {lessonInfo.classGroup?.trim() && (
                              <span>· Klas: {lessonInfo.classGroup}</span>
                            )}
                            {startLabel && (
                              <span className="inline-flex items-center gap-1 font-mono-tabular">
                                <Calendar className="w-3 h-3 shrink-0" aria-hidden="true" />
                                <span>{startLabel}</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleShareAndCopyCurrent}
                        disabled={isSharingCurrent}
                        aria-label={
                          isSharingCurrent
                            ? 'Link maken'
                            : linkCopyState === 'copied'
                              ? 'Link gekopieerd'
                              : currentShareUrl
                                ? 'Deellink bijwerken'
                                : 'Deel via link'
                        }
                        title={
                          isSharingCurrent
                            ? 'Link maken…'
                            : linkCopyState === 'copied'
                              ? 'Link gekopieerd'
                              : currentShareUrl
                                ? 'Deellink bijwerken'
                                : 'Deel via link'
                        }
                        className="min-h-[42px] min-w-[42px] px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-60 text-slate-900 dark:text-slate-100 inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                      >
                        {isSharingCurrent ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : linkCopyState === 'copied' ? (
                          <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Share2 className="w-4 h-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleCopyCurrentReport}
                        aria-label={
                          reportCopyState === 'copied'
                            ? 'Gekopieerd'
                            : reportCopyState === 'error'
                              ? 'Kopiëren mislukt'
                              : 'Kopieer naar klembord'
                        }
                        title={
                          reportCopyState === 'copied'
                            ? 'Gekopieerd naar klembord'
                            : reportCopyState === 'error'
                              ? 'Kopiëren mislukt'
                              : 'Kopieer naar klembord'
                        }
                        className="min-h-[42px] min-w-[42px] px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                      >
                        {reportCopyState === 'copied' ? (
                          <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleContinueObservation}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        <span>Hervatten</span>
                      </button>
                    </div>
                  </div>

                  {currentShareUrl && (
                    <div className="rounded-lg border border-emerald-300/80 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 p-2.5 flex items-center gap-2">
                      <Link2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300 shrink-0" />
                      <input
                        type="text"
                        readOnly
                        value={currentShareUrl}
                        onFocus={(e) => e.currentTarget.select()}
                        aria-label="Deelbare observatielink"
                        className="flex-1 min-w-0 px-2 py-1 rounded border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 text-xs font-mono-tabular text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus-visible:ring-emerald-600"
                      />
                      <button
                        type="button"
                        onClick={() => handleCopyCurrentShareUrl(currentShareUrl)}
                        aria-label="Kopieer link"
                        title="Kopieer link"
                        className="min-h-[32px] min-w-[32px] px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center justify-center shrink-0 transition-colors"
                      >
                        {linkCopyState === 'copied' ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  )}
                </section>

                {/* Tweede frame (mobile): tijdlijn, lesdelen, verdeling per categorie & overzicht lesdelen */}
                <TimelineBar
                  totalElapsed={totalElapsed}
                  segments={timelineSegments}
                  lessonParts={lessonParts}
                  categories={categories}
                  logs={logs}
                  status={status}
                  readOnly
                  compact
                >
                  <ResultsSummary
                    lessonInfo={lessonInfo}
                    totalElapsed={totalElapsed}
                    accum={accum}
                    categories={categories}
                    lessonParts={lessonParts}
                    timelineSegments={timelineSegments}
                    logs={logs}
                    embedded
                  />
                </TimelineBar>
              </>
            );
          })()}
        </main>
      ) : isCompactMobile ? (
        <main className="flex-1 min-h-0 max-w-2xl w-full mx-auto px-2.5 py-2.5 flex flex-col gap-2.5 overflow-hidden">
          {/* Compact Master Timer & Controls */}
          <section
            aria-label="Hoofdtimer en bediening"
            className="shrink-0 rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-medium truncate">
                  <span className={statusMeta[status].className}>
                    {statusMeta[status].label}
                  </span>
                  <span aria-hidden="true" className="text-slate-400 dark:text-slate-700">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-400 truncate">
                    <CategoryIcon
                      catId={activeCat}
                      className={`w-3 h-3 shrink-0 ${CATEGORY_STYLES[activeCat].textAccent}`}
                    />
                    <span className="truncate">{categories[activeCat]?.name}</span>
                  </span>
                </div>

                <div className="font-mono-tabular text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                  {fmt(totalElapsed)}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {status === 'idle' && (
                  <button
                    type="button"
                    onClick={handleStartObservation}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Start</span>
                  </button>
                )}

                {(status === 'running' || status === 'paused') && (
                  <>
                    <button
                      type="button"
                      onClick={handleTogglePause}
                      aria-label={status === 'running' ? 'Pauzeren' : 'Hervatten'}
                      title={status === 'running' ? 'Pauzeren' : 'Hervatten'}
                      className={`min-h-[42px] min-w-[42px] px-3 py-2 rounded-xl inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                        status === 'running'
                          ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      }`}
                    >
                      {status === 'running' ? (
                        <Pause className="w-4 h-4 fill-current" />
                      ) : (
                        <Play className="w-4 h-4 fill-current" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleStopObservation}
                      aria-label="Stop en bekijk resultaten"
                      title="Stop & resultaten"
                      className="min-h-[42px] min-w-[42px] px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-slate-200 text-white dark:text-slate-900 inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                    >
                      <Square className="w-4 h-4 fill-current" />
                    </button>
                  </>
                )}
              </div>
            </div>
          </section>

          {/* Compact Timeline & Nieuw lesdeel */}
          <div className="shrink-0">
            <TimelineBar
              totalElapsed={totalElapsed}
              segments={timelineSegments}
              lessonParts={lessonParts}
              categories={categories}
              logs={logs}
              status={status}
              compact
              onRenameLessonPart={handleRenameLessonPart}
              onAddLessonPart={handleAddManualLessonPart}
            />
          </div>

          {/* 2x2 Category Grid filling remaining viewport */}
          <div className="flex-1 min-h-0">
            <CategoryGrid
              categories={categories}
              accum={accum}
              totalElapsed={totalElapsed}
              activeCat={activeCat}
              status={status}
              compact
              onSelectCategory={handleSelectCategory}
            />
          </div>
        </main>
      ) : (
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-4 space-y-4">
          {/* Bovenste frame: status, totale tijd, lesinfo en acties */}
          {(() => {
            const currentShareUrl = currentSavedIdRef.current
              ? (shareUrlsByObsId[currentSavedIdRef.current] ?? null)
              : null;

            return (
              <section
                aria-label="Hoofdtimer en bediening"
                className="rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs font-medium">
                      <span className={statusMeta[status].className}>
                        {statusMeta[status].label}
                      </span>
                      {status !== 'stopped' && (
                        <>
                          <span aria-hidden="true" className="text-slate-400 dark:text-slate-700">
                            ·
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-400">
                            <CategoryIcon
                              catId={activeCat}
                              className={`w-3.5 h-3.5 shrink-0 ${CATEGORY_STYLES[activeCat].textAccent}`}
                            />
                            <span>{categories[activeCat]?.name}</span>
                          </span>
                        </>
                      )}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-6 gap-y-2">
                      <div className="font-mono-tabular text-5xl sm:text-6xl font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-none shrink-0">
                        {fmt(totalElapsed)}
                      </div>

                      <div className="min-w-0 sm:border-l sm:border-slate-200 dark:sm:border-slate-700/80 sm:pl-5 space-y-0.5">
                        <div className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {lessonInfo.title}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs sm:text-[13px] text-slate-600 dark:text-slate-400">
                          <span>Lesgever: {lessonInfo.teacher}</span>
                          {lessonInfo.observer?.trim() && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Observator: {lessonInfo.observer}</span>
                            </>
                          )}
                          {lessonInfo.location.trim() && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{lessonInfo.location}</span>
                            </>
                          )}
                          {lessonInfo.classGroup?.trim() && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Klasgroep: {lessonInfo.classGroup}</span>
                            </>
                          )}
                          {startLabel && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 font-mono-tabular">
                                <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>{startLabel}</span>
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {status === 'idle' && (
                      <>
                        <button
                          type="button"
                          onClick={handleStartObservation}
                          className="min-h-[48px] px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm sm:text-base font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                        >
                          <Play className="w-4 h-4 fill-current" />
                          <span>Start observatie</span>
                          <span className="hidden sm:inline-flex">
                            <ShortcutKey label="Spatie" tone="emerald" title="Sneltoets Spatiebalk" />
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setTutorialOpen(true)}
                          className="min-h-[48px] px-3.5 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                          title="Korte uitleg voor nieuwe observatoren"
                        >
                          <HelpCircle className="w-4 h-4" />
                          <span>Korte uitleg</span>
                        </button>
                      </>
                    )}

                    {(status === 'running' || status === 'paused') && (
                      <>
                        <button
                          type="button"
                          onClick={handleTogglePause}
                          aria-label={status === 'running' ? 'Pauzeren (Spatie)' : 'Hervatten (Spatie)'}
                          title={status === 'running' ? 'Pauzeren (Spatie)' : 'Hervatten (Spatie)'}
                          className={`min-h-[48px] min-w-[48px] px-3.5 py-3 rounded-xl inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                            status === 'running'
                              ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                              : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          }`}
                        >
                          {status === 'running' ? (
                            <Pause className="w-5 h-5 fill-current" />
                          ) : (
                            <Play className="w-5 h-5 fill-current" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={handleStopObservation}
                          aria-label="Stop en bekijk resultaten"
                          title="Stop & resultaten"
                          className="min-h-[48px] min-w-[48px] px-3.5 py-3 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-slate-200 text-white dark:text-slate-900 inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                        >
                          <Square className="w-5 h-5 fill-current" />
                        </button>
                      </>
                    )}

                    {status === 'stopped' && (
                      <>
                        <button
                          type="button"
                          onClick={handleShareAndCopyCurrent}
                          disabled={isSharingCurrent}
                          aria-label={
                            isSharingCurrent
                              ? 'Link maken'
                              : linkCopyState === 'copied'
                                ? 'Link gekopieerd'
                                : currentShareUrl
                                  ? 'Deellink bijwerken'
                                  : 'Deel via link'
                          }
                          title={
                            isSharingCurrent
                              ? 'Link maken…'
                              : linkCopyState === 'copied'
                                ? 'Link gekopieerd'
                                : currentShareUrl
                                  ? 'Deellink bijwerken'
                                  : 'Deel via link'
                          }
                          className="min-h-[44px] min-w-[44px] px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-60 text-slate-900 dark:text-slate-100 inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                        >
                          {isSharingCurrent ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : linkCopyState === 'copied' ? (
                            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Share2 className="w-4 h-4" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={handleCopyCurrentReport}
                          aria-label={
                            reportCopyState === 'copied'
                              ? 'Gekopieerd'
                              : reportCopyState === 'error'
                                ? 'Kopiëren mislukt'
                                : 'Kopieer naar klembord'
                          }
                          title={
                            reportCopyState === 'copied'
                              ? 'Gekopieerd naar klembord'
                              : reportCopyState === 'error'
                                ? 'Kopiëren mislukt'
                                : 'Kopieer naar klembord'
                          }
                          className="min-h-[44px] min-w-[44px] px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                        >
                          {reportCopyState === 'copied' ? (
                            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={handleContinueObservation}
                          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm sm:text-base font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                        >
                          <Play className="w-4 h-4 fill-current" />
                          <span>Hervatten</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {status === 'stopped' && currentShareUrl && (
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
                        value={currentShareUrl}
                        onFocus={(e) => e.currentTarget.select()}
                        aria-label="Deelbare observatielink"
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 text-xs font-mono-tabular text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                      <button
                        type="button"
                        onClick={() => handleCopyCurrentShareUrl(currentShareUrl)}
                        aria-label="Kopieer link"
                        title="Kopieer link"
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
              </section>
            );
          })()}

          {status === 'stopped' ? (
            <>
              {/* Tweede frame: tijdlijn & lesdelen + overzicht verdeling per lesfase + overzicht lesdelen (enkel tijdsduren) */}
              <TimelineBar
                totalElapsed={totalElapsed}
                segments={timelineSegments}
                lessonParts={lessonParts}
                categories={categories}
                logs={logs}
                status={status}
                renameActiveTrigger={renameActivePartTrigger}
                onRenameLessonPart={handleRenameLessonPart}
                onAddLessonPart={handleAddManualLessonPart}
              >
                <ResultsSummary
                  lessonInfo={lessonInfo}
                  totalElapsed={totalElapsed}
                  accum={accum}
                  categories={categories}
                  lessonParts={lessonParts}
                  timelineSegments={timelineSegments}
                  logs={logs}
                  embedded
                />
              </TimelineBar>

              {/* Derde frame: observatienota's met nota-beheer */}
              <LogbookPanel
                logs={logs}
                lessonParts={lessonParts}
                timelineSegments={timelineSegments}
                totalElapsed={totalElapsed}
                categories={categories}
                isStopped
                fullWidth
                checkingNoteIds={checkingNoteIds}
                isBatchSpellChecking={isBatchSpellChecking}
                onRunBatchSpellCheck={() => void runBatchSpellCheck()}
                onRenameLessonPart={handleRenameLessonPart}
                onAddGeneralNote={handleAddGeneralNote}
                onAddPartNote={handleAddPostStopPartNote}
                onEditNote={handleEditLogNote}
                onToggleNoteCorrection={handleToggleNoteCorrection}
                onDeleteNote={handleDeleteLogNote}
                onReorderGeneralNotes={handleReorderGeneralNotes}
              />
            </>
          ) : (
            <>
              {/* Full-width Chronological Timeline & Lesdelen */}
              <TimelineBar
                totalElapsed={totalElapsed}
                segments={timelineSegments}
                lessonParts={lessonParts}
                categories={categories}
                logs={logs}
                status={status}
                renameActiveTrigger={renameActivePartTrigger}
                onRenameLessonPart={handleRenameLessonPart}
                onAddLessonPart={handleAddManualLessonPart}
              />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Main Stage (left 8 cols) */}
                <div className="lg:col-span-8 space-y-4">
                  {/* 2x2 Interactive Lesfase Grid */}
                  <CategoryGrid
                    categories={categories}
                    accum={accum}
                    totalElapsed={totalElapsed}
                    activeCat={activeCat}
                    status={status}
                    onSelectCategory={handleSelectCategory}
                  />

                  {/* Timestamp-Locked & General Note Composer */}
                  <NoteComposer
                    status={status}
                    totalElapsed={totalElapsed}
                    sentiment={noteSentiment}
                    onSentimentChange={setNoteSentiment}
                    lockTimestampTrigger={noteLockNowTrigger}
                    onAddNote={handleAddNote}
                    onAddGeneralNote={handleAddGeneralNote}
                    inputRef={noteInputRef}
                    generalInputRef={generalNoteInputRef}
                  />
                </div>

                {/* Hierarchical Observatienota's (right 4 cols, positioned below full-width timeline) */}
                <div className="lg:col-span-4">
                  <LogbookPanel
                    logs={logs}
                    lessonParts={lessonParts}
                    timelineSegments={timelineSegments}
                    totalElapsed={totalElapsed}
                    categories={categories}
                    checkingNoteIds={checkingNoteIds}
                    onRenameLessonPart={handleRenameLessonPart}
                    onEditNote={handleEditLogNote}
                    onToggleNoteCorrection={handleToggleNoteCorrection}
                  />
                </div>
              </div>
            </>
          )}
        </main>
      )}

      <ConfirmModal
        open={confirmResetOpen}
        title="Observatie pauzeren en terug naar start?"
        description="De voortgang van deze observatie wordt automatisch bewaard onder 'Eerdere observaties', zodat je ze later opnieuw kunt openen en verderzetten."
        confirmLabel="Bewaren & naar start"
        cancelLabel="Terug naar observatie"
        onConfirm={handleConfirmReset}
        onCancel={() => setConfirmResetOpen(false)}
      />

      <QuickTutorialModal
        open={tutorialOpen}
        onClose={() => setTutorialOpen(false)}
        onDismissForever={() => {
          try {
            localStorage.setItem(STORAGE_TUTORIAL_HIDDEN_KEY, '1');
          } catch {
            // Ignore storage errors
          }
          setTutorialOpen(false);
        }}
      />
    </div>
  );
}
