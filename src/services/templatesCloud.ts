import {
  DocumentData,
  Timestamp,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { DEFAULT_CATEGORIES, normalizeCategories } from '../constants/categories';
import { OperationType, db, handleFirestoreError } from '../firebase';
import {
  CategoryConfig,
  CategoryId,
  ObservationTemplate,
} from '../types/observation';

function sanitizeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function sanitizeCategory(cat: CategoryConfig | undefined, fallbackId: CategoryId): CategoryConfig {
  const fallback = DEFAULT_CATEGORIES[fallbackId];
  return {
    id: (cat && typeof cat.id === 'number' && cat.id >= 0 && cat.id <= 3
      ? cat.id
      : fallbackId) as CategoryId,
    name: sanitizeString(cat?.name, 80) || fallback.name,
    description: sanitizeString(cat?.description, 200),
    colorHex: sanitizeString(cat?.colorHex, 20) || fallback.colorHex,
    shortcut: sanitizeString(cat?.shortcut, 4) || fallback.shortcut,
  };
}

function buildTemplatePayload(uid: string, tpl: ObservationTemplate) {
  const normalizedCats = normalizeCategories(tpl.categories);
  return {
    ownerId: uid,
    name: sanitizeString(tpl.name, 120) || 'Sjabloon',
    lessonInfo: {
      title: sanitizeString(tpl.lessonInfo.title, 160),
      teacher: sanitizeString(tpl.lessonInfo.teacher, 160),
      observer: sanitizeString(tpl.lessonInfo.observer, 160),
      location: sanitizeString(tpl.lessonInfo.location, 160),
      classGroup: sanitizeString(tpl.lessonInfo.classGroup, 160),
    },
    categories: [0, 1, 2, 3].map((idx) =>
      sanitizeCategory(normalizedCats[idx], idx as CategoryId)
    ),
  };
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function parseTemplateDoc(id: string, d: DocumentData): ObservationTemplate {
  return {
    id,
    name: String(d.name ?? 'Sjabloon'),
    createdAt: toIsoString(d.createdAt),
    updatedAt: toIsoString(d.updatedAt),
    lessonInfo: {
      title: String(d.lessonInfo?.title ?? ''),
      teacher: String(d.lessonInfo?.teacher ?? ''),
      observer: String(d.lessonInfo?.observer ?? ''),
      location: String(d.lessonInfo?.location ?? ''),
      classGroup: String(d.lessonInfo?.classGroup ?? ''),
    },
    categories: normalizeCategories(
      Array.isArray(d.categories) ? (d.categories as CategoryConfig[]) : []
    ),
  };
}

export function subscribeUserTemplates(
  uid: string,
  onData: (items: ObservationTemplate[]) => void,
  onAsyncError: (err: Error) => void
): () => void {
  const path = `users/${uid}/templates`;
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: ObservationTemplate[] = snapshot.docs.map((docSnap) =>
        parseTemplateDoc(docSnap.id, docSnap.data())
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

export async function saveTemplateToCloud(
  uid: string,
  tpl: ObservationTemplate,
  existsInCloud: boolean
): Promise<void> {
  const path = `users/${uid}/templates/${tpl.id}`;
  const ref = doc(db, 'users', uid, 'templates', tpl.id);
  const payload = buildTemplatePayload(uid, tpl);

  if (existsInCloud) {
    try {
      await updateDoc(ref, {
        name: payload.name,
        lessonInfo: payload.lessonInfo,
        categories: payload.categories,
        updatedAt: serverTimestamp(),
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

export async function deleteTemplateFromCloud(
  uid: string,
  templateId: string
): Promise<void> {
  const path = `users/${uid}/templates/${templateId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'templates', templateId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
