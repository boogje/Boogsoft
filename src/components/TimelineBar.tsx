import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Check, MessageSquareText, Pencil, Plus, ThumbsDown, ThumbsUp, X } from 'lucide-react';
import { CATEGORY_STYLES } from '../constants/categories';
import {
  CategoryConfig,
  LessonPart,
  LogEntry,
  SessionStatus,
  TimelineSegment,
} from '../types/observation';
import { fmt, getLessonPartDisplayName } from '../utils/format';
import { CategoryIcon } from './CategoryIcon';
import { ShortcutKey } from './ShortcutKey';

interface TimelineBarProps {
  totalElapsed: number;
  segments: TimelineSegment[];
  lessonParts: LessonPart[];
  categories: CategoryConfig[];
  logs?: LogEntry[];
  status: SessionStatus;
  readOnly?: boolean;
  compact?: boolean;
  renameActiveTrigger?: number;
  onRenameLessonPart?: (partId: string, newLabel: string) => void;
  onAddLessonPart?: () => void;
  children?: ReactNode;
}

function buildNotesByPartId(
  lessonParts: LessonPart[],
  logs: LogEntry[]
): Map<string, LogEntry[]> {
  const map = new Map<string, LogEntry[]>();
  for (const part of lessonParts) {
    map.set(part.id, []);
  }
  if (lessonParts.length === 0 || logs.length === 0) {
    return map;
  }

  let currentPartId: string = lessonParts[0].id;
  for (const entry of logs) {
    if (entry.kind === 'general_note') continue;

    if (entry.kind === 'lesson_part') {
      if (entry.lessonPartId && map.has(entry.lessonPartId)) {
        currentPartId = entry.lessonPartId;
      }
      continue;
    }

    if (entry.kind !== 'note') continue;

    const targetPartId =
      entry.lessonPartId && map.has(entry.lessonPartId)
        ? entry.lessonPartId
        : currentPartId;

    const bucket = map.get(targetPartId);
    if (bucket) {
      bucket.push(entry);
    }
  }

  return map;
}

export function TimelineBar({
  totalElapsed,
  segments,
  lessonParts,
  categories,
  logs = [],
  status,
  readOnly = false,
  compact = false,
  renameActiveTrigger = 0,
  onRenameLessonPart,
  onAddLessonPart,
  children,
}: TimelineBarProps) {
  const [editingPartId, setEditingPartId] = useState<string | null>(null);
  const [draftLabel, setDraftLabel] = useState('');
  const [hoveredPartId, setHoveredPartId] = useState<string | null>(null);
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [hoveredSegmentId, setHoveredSegmentId] = useState<string | null>(null);
  const renameInputRef = useRef<HTMLInputElement | null>(null);
  const lessonPartsRef = useRef(lessonParts);
  lessonPartsRef.current = lessonParts;
  const onRenameRef = useRef(onRenameLessonPart);
  onRenameRef.current = onRenameLessonPart;
  const prevRenameTriggerRef = useRef(renameActiveTrigger);

  const allowHoverPreview = status === 'stopped';
  const safeTotal = totalElapsed > 0 ? totalElapsed : 1;

  useEffect(() => {
    if (!allowHoverPreview) {
      setHoveredPartId(null);
      setSelectedPartId(null);
      setHoveredSegmentId(null);
    }
  }, [allowHoverPreview]);

  useEffect(() => {
    if (renameActiveTrigger === prevRenameTriggerRef.current) return;
    prevRenameTriggerRef.current = renameActiveTrigger;
    if (renameActiveTrigger <= 0 || readOnly || !onRenameRef.current) return;

    const latestPart = lessonPartsRef.current[lessonPartsRef.current.length - 1];
    if (!latestPart) return;
    setEditingPartId(latestPart.id);
    setDraftLabel(latestPart.label);
  }, [renameActiveTrigger, readOnly]);

  useEffect(() => {
    if (!editingPartId) return;
    const raf = requestAnimationFrame(() => {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    });
    return () => cancelAnimationFrame(raf);
  }, [editingPartId]);

  const notesByPartId = useMemo(
    () => buildNotesByPartId(lessonParts, logs),
    [lessonParts, logs]
  );

  const beginEdit = (part: LessonPart) => {
    if (readOnly || !onRenameLessonPart) return;
    setEditingPartId(part.id);
    setDraftLabel(part.label);
  };

  const commitEdit = () => {
    if (editingPartId && onRenameLessonPart) {
      onRenameLessonPart(editingPartId, draftLabel);
      setEditingPartId(null);
      setDraftLabel('');
    }
  };

  const activePartId = allowHoverPreview ? (hoveredPartId ?? selectedPartId) : null;
  const activePart = activePartId
    ? lessonParts.find((part) => part.id === activePartId) ?? null
    : null;
  const activePartNotes = activePart
    ? notesByPartId.get(activePart.id) ?? []
    : [];
  const activePartEnd = activePart
    ? activePart.end !== null
      ? activePart.end
      : totalElapsed
    : 0;
  const activePartDuration = activePart
    ? Math.max(0, activePartEnd - activePart.start)
    : 0;
  const isPinned = allowHoverPreview && !!activePart && selectedPartId === activePart.id;

  const hoveredSegment =
    allowHoverPreview && hoveredSegmentId
      ? segments.find((seg) => seg.id === hoveredSegmentId) ?? null
      : null;
  const hoveredSegmentEnd = hoveredSegment
    ? hoveredSegment.end !== null
      ? hoveredSegment.end
      : totalElapsed
    : 0;
  const hoveredSegmentDuration = hoveredSegment
    ? Math.max(0, hoveredSegmentEnd - hoveredSegment.start)
    : 0;

  return (
    <section
      aria-label="Lestijdlijn en lesdelen"
      className={`rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs ${
        compact ? 'p-3' : 'p-4 sm:p-5'
      }`}
    >
      <div className={`flex flex-wrap items-center justify-between gap-2 ${compact ? 'mb-2' : 'mb-3'}`}>
        <div className="flex items-center gap-2.5">
          <h2 className="font-display text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
            Tijdlijn &amp; lesdelen
          </h2>
          {lessonParts.length > 0 && (
            <span className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 font-mono-tabular">
              {lessonParts.length} {lessonParts.length === 1 ? 'lesdeel' : 'lesdelen'}
            </span>
          )}
        </div>

        {!readOnly && onAddLessonPart && (status === 'running' || status === 'paused') && (
          <button
            type="button"
            onClick={onAddLessonPart}
            className={`px-2.5 sm:px-3 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              compact ? 'min-h-[32px]' : 'min-h-[36px]'
            }`}
            title="Splits handmatig een nieuw lesdeel op het huidige tijdstip (sneltoets /)"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nieuw lesdeel</span>
            {!compact && <ShortcutKey label="/" title="Sneltoets /" />}
          </button>
        )}
      </div>

      {/* Lesdelen labels track (hover/click preview enabled only in reporting screen) */}
      {lessonParts.length > 0 ? (
        <div
          className={`flex w-full gap-0.5 ${compact ? 'mb-1 min-h-[24px]' : 'mb-1.5 min-h-[32px]'}`}
          onMouseLeave={allowHoverPreview ? () => setHoveredPartId(null) : undefined}
        >
          {lessonParts.map((part, partIdx) => {
            const partEnd = part.end !== null ? part.end : totalElapsed;
            const partDuration = Math.max(0, partEnd - part.start);
            const widthPct = Math.max(0, (partDuration / safeTotal) * 100);
            const displayName = getLessonPartDisplayName(part);
            const partNotes = notesByPartId.get(part.id) ?? [];
            const isSelected = allowHoverPreview && !compact && selectedPartId === part.id;
            const isLatestPart = partIdx === lessonParts.length - 1;
            const noteCountLabel =
              partNotes.length === 1
                ? '1 notitie'
                : partNotes.length > 1
                  ? `${partNotes.length} notities`
                  : 'geen notities';

            if (compact) {
              return (
                <button
                  key={part.id}
                  type="button"
                  onClick={() => beginEdit(part)}
                  onMouseEnter={allowHoverPreview ? () => setHoveredPartId(part.id) : undefined}
                  style={{ width: `${widthPct}%` }}
                  className={`min-w-[28px] h-6 px-1.5 rounded-md border border-slate-300/80 dark:border-slate-700 bg-slate-200/80 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-[11px] font-medium flex items-center justify-center gap-1 overflow-hidden transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                    readOnly
                      ? 'cursor-default'
                      : 'hover:bg-slate-300/80 dark:hover:bg-slate-700'
                  }`}
                  title={
                    readOnly
                      ? `${displayName} · Duur ${fmt(partDuration)} (${fmt(part.start)} – ${fmt(partEnd)})`
                      : `${displayName} · Duur ${fmt(partDuration)} (${fmt(part.start)} – ${fmt(partEnd)}) — Klik om te hernoemen`
                  }
                >
                  <span className="truncate">{displayName}</span>
                  {widthPct >= 10 && (
                    <span className="font-mono-tabular text-[10px] text-slate-600 dark:text-slate-400 shrink-0">
                      {fmt(partDuration)}
                    </span>
                  )}
                </button>
              );
            }

            return (
              <div
                key={part.id}
                style={{ width: `${widthPct}%` }}
                className={`group relative min-w-[32px] h-8 rounded-md border flex items-center overflow-hidden transition-all ${
                  isSelected
                    ? 'border-slate-800 dark:border-slate-200 bg-slate-300/90 dark:bg-slate-700 ring-1 ring-slate-800/40 dark:ring-slate-200/50'
                    : allowHoverPreview
                      ? 'border-slate-300/80 dark:border-slate-700 bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300/75 dark:hover:bg-slate-700/80'
                      : 'border-slate-300/80 dark:border-slate-700 bg-slate-200/80 dark:bg-slate-800'
                }`}
              >
                {allowHoverPreview ? (
                  <button
                    type="button"
                    onMouseEnter={() => setHoveredPartId(part.id)}
                    onFocus={() => setHoveredPartId(part.id)}
                    onBlur={() =>
                      setHoveredPartId((prev) => (prev === part.id ? null : prev))
                    }
                    onClick={() =>
                      setSelectedPartId((prev) => (prev === part.id ? null : part.id))
                    }
                    aria-pressed={isSelected}
                    className="flex-1 min-w-0 h-full px-2 text-xs font-medium text-slate-800 dark:text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600"
                    title={`${displayName} · Duur ${fmt(partDuration)} (${fmt(part.start)} – ${fmt(partEnd)}) · ${noteCountLabel} — Klik om vast te zetten`}
                    aria-label={`${displayName}: ${fmt(partDuration)}, ${noteCountLabel}`}
                  >
                    <span className="truncate">{displayName}</span>
                    {widthPct >= 10 && (
                      <span className="font-mono-tabular text-[11px] text-slate-600 dark:text-slate-400 shrink-0">
                        {fmt(partDuration)}
                      </span>
                    )}
                    {partNotes.length > 0 && widthPct >= 14 && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-mono-tabular font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                        <MessageSquareText className="w-3 h-3" aria-hidden="true" />
                        <span>{partNotes.length}</span>
                      </span>
                    )}
                    {partNotes.length > 0 && widthPct < 14 && widthPct >= 3 && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                ) : (
                  <div
                    className="flex-1 min-w-0 h-full px-2 text-xs font-medium text-slate-800 dark:text-slate-200 flex items-center justify-center gap-1.5 select-none"
                    aria-label={`${displayName}: ${fmt(partDuration)}`}
                  >
                    <span className="truncate">{displayName}</span>
                    {widthPct >= 10 && (
                      <span className="font-mono-tabular text-[11px] text-slate-600 dark:text-slate-400 shrink-0">
                        {fmt(partDuration)}
                      </span>
                    )}
                  </div>
                )}

                {!readOnly && onRenameLessonPart && (
                  <button
                    type="button"
                    onClick={() => beginEdit(part)}
                    className="h-full px-1.5 text-slate-600 dark:text-slate-400 opacity-50 group-hover:opacity-100 hover:bg-slate-300 dark:hover:bg-slate-600 hover:text-slate-900 dark:hover:text-slate-100 transition-opacity shrink-0 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600"
                    title={
                      isLatestPart
                        ? `${displayName} hernoemen (sneltoets *)`
                        : `${displayName} hernoemen`
                    }
                    aria-label={`${displayName} hernoemen`}
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div
          className={`rounded-md border border-slate-300/70 dark:border-slate-800 bg-slate-200/70 dark:bg-slate-800/60 flex items-center justify-center text-slate-600 dark:text-slate-400 ${
            compact ? 'h-6 mb-1 text-[11px]' : 'h-8 mb-1.5 text-xs'
          }`}
        >
          Lesdelen verschijnen hier zodra de observatie start
        </div>
      )}

      {/* Inline rename bar when a lesdeel pencil or * shortcut is triggered */}
      {!readOnly && editingPartId && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            commitEdit();
          }}
          className="mb-3 p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/80 flex items-center gap-2"
        >
          <label
            htmlFor="lesdeel-rename-input"
            className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap"
          >
            Naam lesdeel:
          </label>
          <input
            ref={renameInputRef}
            id="lesdeel-rename-input"
            type="text"
            value={draftLabel}
            onChange={(e) => setDraftLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                setEditingPartId(null);
              }
            }}
            placeholder="Bv. Opwarming, Kern 1, Spelvorm..."
            autoFocus
            className="flex-1 min-w-0 px-2.5 py-1.5 text-sm rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
          <button
            type="submit"
            className="min-h-[34px] px-3 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Bewaar</span>
          </button>
          <button
            type="button"
            onClick={() => setEditingPartId(null)}
            className="min-h-[34px] px-2.5 py-1 rounded-md text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            Annuleer
          </button>
        </form>
      )}

      {/* Chronological color-coded segments */}
      <div
        className={`w-full rounded-lg overflow-hidden bg-slate-200 dark:bg-slate-800 flex border border-slate-300 dark:border-slate-700/80 ${
          compact ? 'h-7' : 'h-9'
        }`}
        onMouseLeave={allowHoverPreview ? () => setHoveredSegmentId(null) : undefined}
      >
        {segments.length === 0 ? (
          <div className="w-full h-full flex items-center justify-center text-[11px] text-slate-500 dark:text-slate-400">
            Nog geen tijd geregistreerd
          </div>
        ) : (
          segments.map((seg) => {
            const segEnd = seg.end !== null ? seg.end : totalElapsed;
            const segDuration = Math.max(0, segEnd - seg.start);
            const widthPct = Math.max(0, (segDuration / safeTotal) * 100);
            const styles = CATEGORY_STYLES[seg.cat];

            return (
              <div
                key={seg.id}
                onMouseEnter={allowHoverPreview ? () => setHoveredSegmentId(seg.id) : undefined}
                style={{ width: `${widthPct}%` }}
                className={`relative h-full ${styles.barBg} border-r border-white/30 dark:border-slate-900/35 last:border-r-0 flex items-center justify-center gap-1 px-1 overflow-hidden ${
                  allowHoverPreview ? 'transition-opacity hover:opacity-95' : ''
                }`}
                title={
                  allowHoverPreview
                    ? `${categories[seg.cat]?.name} · Duur ${fmt(segDuration)} (${fmt(seg.start)} – ${fmt(segEnd)})`
                    : undefined
                }
              >
                {widthPct >= 2.8 && (
                  <CategoryIcon
                    catId={seg.cat}
                    className="w-3.5 h-3.5 text-white dark:text-slate-950 shrink-0"
                  />
                )}
                {widthPct >= 7.5 && (
                  <span className="font-mono-tabular text-[11px] font-semibold text-white dark:text-slate-950 leading-none shrink-0">
                    {fmt(segDuration)}
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Hover segment / lesdeel detail (reporting only) or legend */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 text-slate-600 dark:text-slate-400 ${
          compact ? 'mt-1.5 min-h-[16px] text-[11px]' : 'mt-2.5 min-h-[20px] text-xs'
        }`}
      >
        {hoveredSegment ? (
          <div className="flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
            <CategoryIcon
              catId={hoveredSegment.cat}
              className={`w-3.5 h-3.5 shrink-0 ${CATEGORY_STYLES[hoveredSegment.cat].textAccent}`}
            />
            <span>{categories[hoveredSegment.cat]?.name}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">
              {fmt(hoveredSegment.start)} – {fmt(hoveredSegmentEnd)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">Duur {fmt(hoveredSegmentDuration)}</span>
          </div>
        ) : activePart ? (
          <div className="flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
            <span>{getLessonPartDisplayName(activePart)}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">
              {fmt(activePart.start)} – {fmt(activePartEnd)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">Duur {fmt(activePartDuration)}</span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {categories.map((cat) => (
              <div key={cat.id} className="inline-flex items-center gap-1.5">
                <CategoryIcon
                  catId={cat.id}
                  className={`w-3.5 h-3.5 shrink-0 ${CATEGORY_STYLES[cat.id].textAccent}`}
                />
                <span>{cat.name}</span>
              </div>
            ))}
          </div>
        )}
        {!compact && lessonParts.length > 0 && (
          <span className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
            {allowHoverPreview ? (
              readOnly ? (
                'Hover of klik op een lesdeel voor notities'
              ) : (
                'Hover of klik op een lesdeel voor notities · Klik op potloodje om te hernoemen'
              )
            ) : !readOnly ? (
              <>
                <ShortcutKey label="*" title="Sneltoets * om huidig lesdeel te hernoemen" />
                <span>huidig lesdeel hernoemen</span>
              </>
            ) : null}
          </span>
        )}
      </div>

      {/* Lesdeel notes preview / pinned panel (reporting screen only) */}
      {allowHoverPreview && !compact && activePart && (
        <div
          aria-live="polite"
          className="mt-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 overflow-hidden"
        >
          <div className="px-3 py-2 border-b border-slate-200/80 dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-2 bg-white/80 dark:bg-slate-900/80">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-900 dark:text-slate-100">
              <span>Notities in {getLessonPartDisplayName(activePart)}</span>
              <span className="font-mono-tabular text-slate-600 dark:text-slate-400">
                ({fmt(activePart.start)} – {fmt(activePartEnd)})
              </span>
              <span className="font-mono-tabular text-slate-600 dark:text-slate-400">
                · {activePartNotes.length}{' '}
                {activePartNotes.length === 1 ? 'notitie' : 'notities'}
              </span>
            </div>

            {isPinned && (
              <button
                type="button"
                onClick={() => setSelectedPartId(null)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-3 h-3" />
                <span>Sluiten</span>
              </button>
            )}
          </div>

          <div className="px-3 py-2.5 text-xs sm:text-[13px]">
            {activePartNotes.length === 0 ? (
              <p className="text-slate-600 dark:text-slate-400 italic">
                Geen notities vastgelegd in dit lesdeel.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {activePartNotes.map((note) => (
                  <li
                    key={note.id}
                    className="text-slate-800 dark:text-slate-200 leading-snug flex items-baseline gap-2"
                  >
                    {!note.omitTimestamp && (
                      <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400 shrink-0">
                        [{fmt(note.timestampMs)}]
                      </span>
                    )}
                    {note.sentiment === 'positive' && (
                      <ThumbsUp
                        className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 self-center"
                        aria-label="Positieve nota"
                      />
                    )}
                    {note.sentiment === 'negative' && (
                      <ThumbsDown
                        className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0 self-center"
                        aria-label="Negatieve nota"
                      />
                    )}
                    <span>{note.text}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {children && (
        <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-800 space-y-6">
          {children}
        </div>
      )}
    </section>
  );
}

