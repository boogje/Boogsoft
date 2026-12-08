import {
  DocumentData,
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { normalizeCategories, normalizeLogs } from '../constants/categories';
import { OperationType, db, handleFirestoreError } from '../firebase';
import {
  CategoryConfig,
  CategoryId,
  LessonPart,
  LogEntry,
  SavedObservation,
  SessionStatus,
  TimelineSegment,
} from '../types/observation';

const VALID_SHARE_ID_RE = /^[a-zA-Z0-9_-]{16,128}$/;

export interface SharedObservationData extends SavedObservation {
  ownerId: string;
}

function sanitizeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.slice(0, maxLen);
}

function sanitizeCategory(cat: CategoryConfig, fallbackId: CategoryId): CategoryConfig {
  return {
    id: (typeof cat.id === 'number' && cat.id >= 0 && cat.id <= 3 ? cat.id : fallbackId) as CategoryId,
    name: sanitizeString(cat.name, 80) || `Lesfase ${fallbackId + 1}`,
    description: sanitizeString(cat.description, 200),
    colorHex: sanitizeString(cat.colorHex, 20),
    shortcut: sanitizeString(cat.shortcut, 4),
  };
}

function sanitizeSegment(seg: TimelineSegment): Record<string, unknown> {
  return {
    id: sanitizeString(seg.id, 128),
    start: Math.max(0, Math.round(seg.start)),
    end: seg.end !== null ? Math.max(0, Math.round(seg.end)) : null,
    cat: seg.cat,
  };
}

function sanitizeLessonPart(part: LessonPart): Record<string, unknown> {
  return {
    id: sanitizeString(part.id, 128),
    index: Math.max(1, Math.round(part.index)),
    start: Math.max(0, Math.round(part.start)),
    end: part.end !== null ? Math.max(0, Math.round(part.end)) : null,
    label: sanitizeString(part.label, 120),
  };
}

function sanitizeLogEntry(entry: LogEntry, includeAiHistory = true): Record<string, unknown> {
  const clean: Record<string, unknown> = {
    id: sanitizeString(entry.id, 128),
    level: entry.level,
    kind: entry.kind,
    timestampMs: Math.max(0, Math.round(entry.timestampMs)),
    text: sanitizeString(entry.text, 500),
  };
  if (entry.cat !== undefined) clean.cat = entry.cat;
  if (entry.durationMs !== undefined) clean.durationMs = Math.max(0, Math.round(entry.durationMs));
  if (entry.lessonPartId !== undefined) clean.lessonPartId = sanitizeString(entry.lessonPartId, 128);
  if (entry.omitTimestamp) clean.omitTimestamp = true;
  if (includeAiHistory) {
    if (typeof entry.originalText === 'string' && entry.originalText.trim().length > 0) {
      clean.originalText = sanitizeString(entry.originalText, 500);
    }
    if (typeof entry.correctedText === 'string' && entry.correctedText.trim().length > 0) {
      clean.correctedText = sanitizeString(entry.correctedText, 500);
    }
  }
  if (entry.sentiment === 'positive' || entry.sentiment === 'negative') {
    clean.sentiment = entry.sentiment;
  }
  return clean;
}

function buildObservationPayload(
  uid: string,
  obs: SavedObservation,
  includeAiHistory = true
) {
  const safeStatus: SessionStatus =
    obs.status === 'running' || obs.status === 'paused' || obs.status === 'stopped'
      ? obs.status
      : 'stopped';

  return {
    ownerId: uid,
    status: safeStatus,
    totalElapsed: Math.min(86400000, Math.max(0, Math.round(obs.totalElapsed))),
    lessonInfo: {
      title: sanitizeString(obs.lessonInfo.title, 160) || 'Lesobservatie',
      teacher: sanitizeString(obs.lessonInfo.teacher, 160) || 'Lesgever',
      observer: sanitizeString(obs.lessonInfo.observer ?? '', 160),
      location: sanitizeString(obs.lessonInfo.location ?? '', 160),
      classGroup: sanitizeString(obs.lessonInfo.classGroup ?? '', 160),
    },
    accum: [
      Math.max(0, Math.round(obs.accum[0] ?? 0)),
      Math.max(0, Math.round(obs.accum[1] ?? 0)),
      Math.max(0, Math.round(obs.accum[2] ?? 0)),
      Math.max(0, Math.round(obs.accum[3] ?? 0)),
    ],
    categories: [0, 1, 2, 3].map((idx) =>
      sanitizeCategory(obs.categories[idx], idx as CategoryId)
    ),
    timelineSegments: obs.timelineSegments.slice(0, 500).map(sanitizeSegment),
    lessonParts: obs.lessonParts.slice(0, 200).map(sanitizeLessonPart),
    logs: obs.logs
      .slice(0, 1000)
      .map((entry) => sanitizeLogEntry(entry, includeAiHistory)),
  };
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function parseObservationDoc(id: string, d: DocumentData): SavedObservation {
  return {
    id,
    createdAt: toIsoString(d.createdAt),
    updatedAt: toIsoString(d.updatedAt),
    status:
      d.status === 'running' || d.status === 'paused' || d.status === 'stopped'
        ? d.status
        : 'stopped',
    lessonInfo: {
      title: String(d.lessonInfo?.title ?? ''),
      teacher: String(d.lessonInfo?.teacher ?? ''),
      observer: String(d.lessonInfo?.observer ?? ''),
      location: String(d.lessonInfo?.location ?? ''),
      classGroup: String(d.lessonInfo?.classGroup ?? ''),
    },
    totalElapsed: Number(d.totalElapsed ?? 0),
    accum: [
      Number(d.accum?.[0] ?? 0),
      Number(d.accum?.[1] ?? 0),
      Number(d.accum?.[2] ?? 0),
      Number(d.accum?.[3] ?? 0),
    ],
    categories: normalizeCategories(
      Array.isArray(d.categories) ? (d.categories as CategoryConfig[]) : []
    ),
    timelineSegments: Array.isArray(d.timelineSegments)
      ? (d.timelineSegments as TimelineSegment[])
      : [],
    lessonParts: Array.isArray(d.lessonParts) ? (d.lessonParts as LessonPart[]) : [],
    logs: normalizeLogs(Array.isArray(d.logs) ? (d.logs as LogEntry[]) : []),
  };
}

export function subscribeUserObservations(
  uid: string,
  onData: (items: SavedObservation[]) => void,
  onAsyncError: (err: Error) => void
): () => void {
  const path = `users/${uid}/observations`;
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: SavedObservation[] = snapshot.docs.map((docSnap) =>
        parseObservationDoc(docSnap.id, docSnap.data())
      );

      items.sort((a, b) => {
        const tA = new Date(a.updatedAt ?? a.createdAt).getTime();
        const tB = new Date(b.updatedAt ?? b.createdAt).getTime();
        return tB - tA;
      });

      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onAsyncError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveObservationToCloud(
  uid: string,
  obs: SavedObservation,
  existsInCloud: boolean
): Promise<void> {
  const path = `users/${uid}/observations/${obs.id}`;
  const ref = doc(db, 'users', uid, 'observations', obs.id);
  const payload = buildObservationPayload(uid, obs);

  if (existsInCloud) {
    try {
      await updateDoc(ref, {
        status: payload.status,
        updatedAt: serverTimestamp(),
        totalElapsed: payload.totalElapsed,
        lessonInfo: payload.lessonInfo,
        accum: payload.accum,
        categories: payload.categories,
        timelineSegments: payload.timelineSegments,
        lessonParts: payload.lessonParts,
        logs: payload.logs,
      });
      return;
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code !== 'not-found') {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    }
  }

  try {
    await setDoc(ref, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteObservationFromCloud(uid: string, obsId: string): Promise<void> {
  const path = `users/${uid}/observations/${obsId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'observations', obsId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function publishSharedObservation(
  uid: string,
  shareId: string,
  obs: SavedObservation,
  existsAlready: boolean
): Promise<void> {
  const path = `sharedObservations/${shareId}`;
  const ref = doc(db, 'sharedObservations', shareId);
  const payload = buildObservationPayload(uid, obs, false);

  if (existsAlready) {
    try {
      await updateDoc(ref, {
        status: payload.status,
        updatedAt: serverTimestamp(),
        totalElapsed: payload.totalElapsed,
        lessonInfo: payload.lessonInfo,
        accum: payload.accum,
        categories: payload.categories,
        timelineSegments: payload.timelineSegments,
        lessonParts: payload.lessonParts,
        logs: payload.logs,
      });
      return;
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code !== 'not-found') {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    }
  }

  try {
    await setDoc(ref, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function getSharedObservation(
  shareId: string
): Promise<SharedObservationData | null> {
  if (!VALID_SHARE_ID_RE.test(shareId)) {
    return null;
  }
  const path = `sharedObservations/${shareId}`;
  try {
    const snap = await getDoc(doc(db, 'sharedObservations', shareId));
    if (!snap.exists()) {
      return null;
    }
    const data = snap.data();
    return {
      ...parseObservationDoc(snap.id, data),
      ownerId: String(data.ownerId ?? ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}
