import {
  DEFAULT_CATEGORIES,
  normalizeCategories,
  normalizeLogs,
} from '../constants/categories';
import { SharedObservationData } from '../services/observationsCloud';
import {
  CategoryConfig,
  CategoryId,
  LessonPart,
  LogEntry,
  SavedObservation,
  TimelineSegment,
} from '../types/observation';

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function compressDeflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream('deflate-raw');
  const writer = cs.writable.getWriter();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  await writer.write(copy);
  await writer.close();
  const buf = await new Response(cs.readable).arrayBuffer();
  return new Uint8Array(buf);
}

async function decompressDeflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  await writer.write(copy);
  await writer.close();
  const buf = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(buf);
}

export async function encodeObservationForUrl(obs: SavedObservation): Promise<string> {
  const payload = {
    v: 1,
    createdAt: obs.createdAt,
    updatedAt: obs.updatedAt ?? obs.createdAt,
    status: obs.status ?? 'stopped',
    lessonInfo: obs.lessonInfo,
    totalElapsed: obs.totalElapsed,
    accum: obs.accum,
    categories: obs.categories,
    timelineSegments: obs.timelineSegments,
    lessonParts: obs.lessonParts,
    logs: obs.logs.map((entry) => {
      if (entry.originalText === undefined && entry.correctedText === undefined) {
        return entry;
      }
      const clean = { ...entry };
      delete clean.originalText;
      delete clean.correctedText;
      return clean;
    }),
  };

  const jsonBytes = new TextEncoder().encode(JSON.stringify(payload));
  if (typeof CompressionStream !== 'undefined') {
    try {
      const compressed = await compressDeflateRaw(jsonBytes);
      return `z.${toBase64Url(compressed)}`;
    } catch {
      // Fallback to uncompressed encoding below
    }
  }
  return `u.${toBase64Url(jsonBytes)}`;
}

export async function decodeObservationFromUrl(
  encoded: string
): Promise<SharedObservationData | null> {
  try {
    let jsonBytes: Uint8Array;
    if (encoded.startsWith('z.')) {
      if (typeof DecompressionStream === 'undefined') return null;
      jsonBytes = await decompressDeflateRaw(fromBase64Url(encoded.slice(2)));
    } else if (encoded.startsWith('u.')) {
      jsonBytes = fromBase64Url(encoded.slice(2));
    } else {
      jsonBytes = fromBase64Url(encoded);
    }

    const parsed = JSON.parse(new TextDecoder().decode(jsonBytes)) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;

    const info = (parsed.lessonInfo ?? {}) as Record<string, unknown>;
    const rawCats = Array.isArray(parsed.categories) ? parsed.categories : [];
    const categories: CategoryConfig[] =
      rawCats.length === 4
        ? rawCats.map((c, idx) => {
            const item = (c ?? {}) as Record<string, unknown>;
            return {
              id: idx as CategoryId,
              name: String(item.name ?? DEFAULT_CATEGORIES[idx].name),
              description: String(item.description ?? DEFAULT_CATEGORIES[idx].description),
              colorHex: String(item.colorHex ?? DEFAULT_CATEGORIES[idx].colorHex),
              shortcut: String(item.shortcut ?? DEFAULT_CATEGORIES[idx].shortcut),
            };
          })
        : DEFAULT_CATEGORIES;

    const rawAccum = Array.isArray(parsed.accum) ? parsed.accum : [0, 0, 0, 0];

    return {
      id: 'url-shared',
      ownerId: '',
      createdAt: String(parsed.createdAt ?? new Date().toISOString()),
      updatedAt: String(parsed.updatedAt ?? parsed.createdAt ?? new Date().toISOString()),
      status:
        parsed.status === 'running' ||
        parsed.status === 'paused' ||
        parsed.status === 'stopped'
          ? parsed.status
          : 'stopped',
      lessonInfo: {
        title: String(info.title ?? 'Gedeelde lesobservatie'),
        teacher: String(info.teacher ?? 'Lesgever'),
        observer: String(info.observer ?? ''),
        location: String(info.location ?? ''),
        classGroup: String(info.classGroup ?? ''),
      },
      totalElapsed: Number(parsed.totalElapsed ?? 0),
      accum: [
        Number(rawAccum[0] ?? 0),
        Number(rawAccum[1] ?? 0),
        Number(rawAccum[2] ?? 0),
        Number(rawAccum[3] ?? 0),
      ],
      categories: normalizeCategories(categories),
      timelineSegments: Array.isArray(parsed.timelineSegments)
        ? (parsed.timelineSegments as TimelineSegment[])
        : [],
      lessonParts: Array.isArray(parsed.lessonParts)
        ? (parsed.lessonParts as LessonPart[])
        : [],
      logs: normalizeLogs(Array.isArray(parsed.logs) ? (parsed.logs as LogEntry[]) : []),
    };
  } catch {
    return null;
  }
}
