import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  GripVertical,
  Loader2,
  Pencil,
  Plus,
  ScrollText,
  SpellCheck2,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { CATEGORY_STYLES, DEFAULT_CATEGORIES } from '../constants/categories';
import {
  CategoryConfig,
  CategoryId,
  LessonPart,
  LogEntry,
  NoteSentiment,
  TimelineSegment,
} from '../types/observation';
import { fmt, getLessonPartDisplayName } from '../utils/format';
import { CategoryIcon } from './CategoryIcon';

interface LogbookPanelProps {
  logs: LogEntry[];
  lessonParts: LessonPart[];
  timelineSegments: TimelineSegment[];
  totalElapsed: number;
  categories?: CategoryConfig[];
  readOnly?: boolean;
  isStopped?: boolean;
  fullWidth?: boolean;
  checkingNoteIds?: Record<string, boolean>;
  isBatchSpellChecking?: boolean;
  onRunBatchSpellCheck?: () => void;
  onRenameLessonPart?: (partId: string, newLabel: string) => void;
  onAddGeneralNote?: (text: string, sentiment?: NoteSentiment) => void;
  onAddPartNote?: (partId: string, text: string, sentiment?: NoteSentiment) => void;
  onEditNote?: (noteId: string, newText: string, newSentiment?: NoteSentiment) => void;
  onToggleNoteCorrection?: (noteId: string) => void;
  onDeleteNote?: (noteId: string) => void;
  onReorderGeneralNotes?: (orderedIds: string[]) => void;
}

interface PartMiniSlice {
  id: string;
  cat: CategoryId;
  durationMs: number;
  start: number;
  end: number;
}

interface PartGroup {
  part: LessonPart;
  partEnd: number;
  partDuration: number;
  slices: PartMiniSlice[];
  catTotals: [number, number, number, number];
  entries: LogEntry[];
}

const isLifecycleKind = (kind: LogEntry['kind']) =>
  kind === 'start' || kind === 'pause' || kind === 'resume' || kind === 'stop';

function SentimentBadgeIcon({ sentiment }: { sentiment?: NoteSentiment }) {
  if (sentiment === 'positive') {
    return (
      <span title="Positieve nota" className="inline-flex shrink-0 self-center">
        <ThumbsUp
          className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400"
          aria-label="Positieve nota"
        />
      </span>
    );
  }
  if (sentiment === 'negative') {
    return (
      <span title="Negatieve nota" className="inline-flex shrink-0 self-center">
        <ThumbsDown
          className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400"
          aria-label="Negatieve nota"
        />
      </span>
    );
  }
  return null;
}

function CompactSentimentSelector({
  value,
  onChange,
}: {
  value: NoteSentiment;
  onChange: (next: NoteSentiment) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Notatype"
      className="inline-flex rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5 shrink-0"
    >
      <button
        type="button"
        onClick={() => onChange('neutral')}
        aria-pressed={value === 'neutral'}
        title="Neutrale nota"
        aria-label="Neutrale nota"
        className={`px-1.5 py-0.5 rounded text-[11px] font-medium transition-colors ${
          value === 'neutral'
            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
        }`}
      >
        •
      </button>
      <button
        type="button"
        onClick={() => onChange('positive')}
        aria-pressed={value === 'positive'}
        title="Positieve nota"
        aria-label="Positieve nota"
        className={`px-1.5 py-0.5 rounded inline-flex items-center justify-center transition-colors ${
          value === 'positive'
            ? 'bg-emerald-600 text-white shadow-xs'
            : 'text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
        }`}
      >
        <ThumbsUp className="w-3 h-3" />
      </button>
      <button
        type="button"
        onClick={() => onChange('negative')}
        aria-pressed={value === 'negative'}
        title="Negatieve nota"
        aria-label="Negatieve nota"
        className={`px-1.5 py-0.5 rounded inline-flex items-center justify-center transition-colors ${
          value === 'negative'
            ? 'bg-rose-600 text-white shadow-xs'
            : 'text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
        }`}
      >
        <ThumbsDown className="w-3 h-3" />
      </button>
    </div>
  );
}

export function LogbookPanel({
  logs,
  lessonParts,
  timelineSegments,
  totalElapsed,
  categories = DEFAULT_CATEGORIES,
  readOnly = false,
  isStopped = false,
  fullWidth = false,
  checkingNoteIds,
  isBatchSpellChecking = false,
  onRunBatchSpellCheck,
  onRenameLessonPart,
  onAddGeneralNote,
  onAddPartNote,
  onEditNote,
  onToggleNoteCorrection,
  onDeleteNote,
  onReorderGeneralNotes,
}: LogbookPanelProps) {
  const [expandedPartIds, setExpandedPartIds] = useState<Record<string, boolean>>({});
  const [editingPartId, setEditingPartId] = useState<string | null>(null);
  const [draftLabel, setDraftLabel] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [draftNoteText, setDraftNoteText] = useState('');
  const [draftNoteSentiment, setDraftNoteSentiment] = useState<NoteSentiment>('neutral');
  const [draftGeneralNote, setDraftGeneralNote] = useState('');
  const [draftGeneralSentiment, setDraftGeneralSentiment] = useState<NoteSentiment>('neutral');
  const [draftPartNotes, setDraftPartNotes] = useState<Record<string, string>>({});
  const [draftPartSentiments, setDraftPartSentiments] = useState<Record<string, NoteSentiment>>({});
  const [draggedGeneralId, setDraggedGeneralId] = useState<string | null>(null);
  const [dragOverGeneralId, setDragOverGeneralId] = useState<string | null>(null);
  const [hoveredNote, setHoveredNote] = useState<{
    partId: string;
    id: string;
    timestampMs: number;
  } | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const generalNotes = useMemo(
    () => logs.filter((entry) => entry.kind === 'general_note'),
    [logs]
  );
  const chronologicalLogs = useMemo(
    () => logs.filter((entry) => entry.kind !== 'general_note'),
    [logs]
  );
  const manualNotesCount = useMemo(
    () => logs.filter((entry) => entry.kind === 'note' || entry.kind === 'general_note').length,
    [logs]
  );

  const prevLiveLenRef = useRef(chronologicalLogs.length);
  useEffect(() => {
    if (!isStopped && !fullWidth && chronologicalLogs.length > prevLiveLenRef.current) {
      const container = scrollContainerRef.current;
      if (container) {
        container.scrollTop = container.scrollHeight;
      }
    }
    prevLiveLenRef.current = chronologicalLogs.length;
  }, [chronologicalLogs.length, isStopped, fullWidth]);

  const partGroups: PartGroup[] = useMemo(() => {
    if (lessonParts.length === 0) return [];

    const entriesByPartId = new Map<string, LogEntry[]>();
    for (const part of lessonParts) {
      entriesByPartId.set(part.id, []);
    }

    let currentPartId: string = lessonParts[0].id;
    for (const entry of chronologicalLogs) {
      if (entry.kind === 'lesson_part') {
        if (entry.lessonPartId && entriesByPartId.has(entry.lessonPartId)) {
          currentPartId = entry.lessonPartId;
        }
        continue;
      }

      const targetPartId =
        entry.kind === 'note' && entry.lessonPartId && entriesByPartId.has(entry.lessonPartId)
          ? entry.lessonPartId
          : currentPartId;

      const bucket = entriesByPartId.get(targetPartId);
      if (bucket) {
        bucket.push(entry);
      }
    }

    return lessonParts.map((part) => {
      const partEnd = part.end !== null ? part.end : totalElapsed;
      const partDuration = Math.max(0, partEnd - part.start);
      const catTotals: [number, number, number, number] = [0, 0, 0, 0];
      const slices: PartMiniSlice[] = [];

      for (const seg of timelineSegments) {
        const segEnd = seg.end !== null ? seg.end : totalElapsed;
        const overlapStart = Math.max(part.start, seg.start);
        const overlapEnd = Math.min(partEnd, segEnd);
        const dur = Math.max(0, overlapEnd - overlapStart);
        if (dur > 0) {
          slices.push({
            id: `${part.id}-${seg.id}`,
            cat: seg.cat,
            durationMs: dur,
            start: overlapStart,
            end: overlapEnd,
          });
          catTotals[seg.cat] += dur;
        }
      }

      return {
        part,
        partEnd,
        partDuration,
        slices,
        catTotals,
        entries: entriesByPartId.get(part.id) ?? [],
      };
    });
  }, [lessonParts, chronologicalLogs, timelineSegments, totalElapsed]);

  const startRename = (partId: string) => {
    if (readOnly || !onRenameLessonPart) return;
    const part = lessonParts.find((p) => p.id === partId);
    setEditingPartId(partId);
    setDraftLabel(part?.label ?? '');
  };

  const commitRename = () => {
    if (editingPartId && onRenameLessonPart) {
      onRenameLessonPart(editingPartId, draftLabel);
      setEditingPartId(null);
      setDraftLabel('');
    }
  };

  const startEditNote = (entry: LogEntry) => {
    if (readOnly || !onEditNote) return;
    setEditingNoteId(entry.id);
    setDraftNoteText(entry.text);
    setDraftNoteSentiment(entry.sentiment ?? 'neutral');
  };

  const cancelEditNote = () => {
    setEditingNoteId(null);
    setDraftNoteText('');
    setDraftNoteSentiment('neutral');
  };

  const commitEditNote = () => {
    if (!editingNoteId || !onEditNote) return;
    const cleaned = draftNoteText.trim();
    if (!cleaned) return;
    onEditNote(editingNoteId, cleaned, draftNoteSentiment);
    cancelEditNote();
  };

  const togglePartFullLog = (partId: string) => {
    setExpandedPartIds((prev) => ({
      ...prev,
      [partId]: !prev[partId],
    }));
  };

  const handleSubmitGeneralNote = () => {
    if (!onAddGeneralNote) return;
    const cleaned = draftGeneralNote.trim();
    if (!cleaned) return;
    onAddGeneralNote(cleaned, draftGeneralSentiment);
    setDraftGeneralNote('');
    setDraftGeneralSentiment('neutral');
  };

  const handleSubmitPartNote = (partId: string) => {
    if (!onAddPartNote) return;
    const cleaned = (draftPartNotes[partId] ?? '').trim();
    if (!cleaned) return;
    const sentiment = draftPartSentiments[partId] ?? 'neutral';
    onAddPartNote(partId, cleaned, sentiment);
    setDraftPartNotes((prev) => ({ ...prev, [partId]: '' }));
    setDraftPartSentiments((prev) => ({ ...prev, [partId]: 'neutral' }));
  };

  const handleGeneralDrop = (targetId: string) => {
    if (!draggedGeneralId || draggedGeneralId === targetId || !onReorderGeneralNotes) {
      setDraggedGeneralId(null);
      setDragOverGeneralId(null);
      return;
    }

    const ids = generalNotes.map((n) => n.id);
    const fromIdx = ids.indexOf(draggedGeneralId);
    const toIdx = ids.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) {
      setDraggedGeneralId(null);
      setDragOverGeneralId(null);
      return;
    }

    const nextIds = [...ids];
    const [moved] = nextIds.splice(fromIdx, 1);
    nextIds.splice(toIdx, 0, moved);

    onReorderGeneralNotes(nextIds);
    setDraggedGeneralId(null);
    setDragOverGeneralId(null);
  };

  const canEditNotes = !readOnly && !!onEditNote;
  const canEditNotesAfterStop = !readOnly && isStopped;
  const showGeneralSection =
    generalNotes.length > 0 || (canEditNotesAfterStop && !!onAddGeneralNote);

  return (
    <aside
      aria-label="Observatienota's"
      className={`rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs flex flex-col ${
        fullWidth ? '' : 'lg:h-[calc(100vh-5.5rem)] lg:sticky lg:top-[4.5rem]'
      }`}
    >
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          Observatienota&apos;s
        </h2>
        <div className="flex items-center gap-2">
          {isStopped && !readOnly && onRunBatchSpellCheck && manualNotesCount > 0 && (
            <button
              type="button"
              onClick={onRunBatchSpellCheck}
              disabled={isBatchSpellChecking}
              title="Voer een gebundelde AI-spellingcontrole uit over alle nota's (1 verzoek)"
              className="px-2.5 py-1 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 disabled:opacity-60 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              {isBatchSpellChecking ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <SpellCheck2 className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{isBatchSpellChecking ? 'AI-controle…' : 'AI-controle'}</span>
            </button>
          )}
          <span className="text-xs font-mono-tabular text-slate-600 dark:text-slate-400">
            {manualNotesCount} {manualNotesCount === 1 ? 'nota' : "nota's"}
          </span>
        </div>
      </div>

      {showGeneralSection && (
        <div
          aria-label="Algemene, overkoepelende nota's"
          className={`px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 space-y-2.5 shrink-0 ${
            fullWidth ? '' : 'max-h-60 overflow-y-auto'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
              <Bookmark className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 shrink-0" />
              <span>Algemene nota&apos;s</span>
            </h3>
            <span className="text-[11px] font-mono-tabular font-semibold text-slate-600 dark:text-slate-400">
              {generalNotes.length}
            </span>
          </div>

          {generalNotes.length > 0 && (
            <ul className="space-y-1.5">
              {generalNotes.map((note) => {
                const isEditingThisNote = canEditNotes && editingNoteId === note.id;
                const canDrag =
                  canEditNotesAfterStop &&
                  !isEditingThisNote &&
                  !!onReorderGeneralNotes &&
                  generalNotes.length > 1;
                const isDragging = draggedGeneralId === note.id;
                const isDragOver = dragOverGeneralId === note.id && draggedGeneralId !== note.id;

                if (isEditingThisNote) {
                  return (
                    <li
                      key={note.id}
                      className="bg-white dark:bg-slate-900 border border-emerald-500 rounded-md px-2 py-1.5"
                    >
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          commitEditNote();
                        }}
                        className="flex flex-wrap items-center gap-1.5"
                      >
                        <CompactSentimentSelector
                          value={draftNoteSentiment}
                          onChange={setDraftNoteSentiment}
                        />
                        <input
                          type="text"
                          value={draftNoteText}
                          onChange={(e) => setDraftNoteText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                              e.preventDefault();
                              cancelEditNote();
                            }
                          }}
                          autoFocus
                          aria-label="Algemene nota bewerken"
                          className="flex-1 min-w-[140px] px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                        <button
                          type="submit"
                          disabled={!draftNoteText.trim()}
                          className="p-1.5 rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white"
                          aria-label="Wijziging opslaan"
                          title="Opslaan"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={cancelEditNote}
                          className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                          aria-label="Bewerken annuleren"
                          title="Annuleren"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    </li>
                  );
                }

                return (
                  <li
                    key={note.id}
                    draggable={canDrag}
                    onDragStart={(e) => {
                      if (!canDrag) return;
                      setDraggedGeneralId(note.id);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', note.id);
                    }}
                    onDragOver={(e) => {
                      if (!canDrag || !draggedGeneralId) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverGeneralId !== note.id) {
                        setDragOverGeneralId(note.id);
                      }
                    }}
                    onDragLeave={() => {
                      if (dragOverGeneralId === note.id) {
                        setDragOverGeneralId(null);
                      }
                    }}
                    onDrop={(e) => {
                      if (!canDrag) return;
                      e.preventDefault();
                      handleGeneralDrop(note.id);
                    }}
                    onDragEnd={() => {
                      setDraggedGeneralId(null);
                      setDragOverGeneralId(null);
                    }}
                    className={`group flex items-center gap-2 text-xs sm:text-[13px] leading-snug text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border rounded-md px-2.5 py-1.5 transition-all ${
                      isDragOver
                        ? 'border-emerald-500 ring-2 ring-emerald-500/40'
                        : note.sentiment === 'positive'
                          ? 'border-emerald-300/80 dark:border-emerald-800/70'
                          : note.sentiment === 'negative'
                            ? 'border-rose-300/80 dark:border-rose-800/70'
                            : 'border-slate-200 dark:border-slate-700'
                    } ${isDragging ? 'opacity-50' : ''}`}
                  >
                    {canDrag && (
                      <span
                        className="text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300 cursor-grab active:cursor-grabbing shrink-0"
                        title="Versleep om volgorde te wijzigen"
                        aria-hidden="true"
                      >
                        <GripVertical className="w-3.5 h-3.5" />
                      </span>
                    )}
                    <SentimentBadgeIcon sentiment={note.sentiment} />
                    <span className="flex-1 min-w-0 break-words">{note.text}</span>
                    {!readOnly && checkingNoteIds?.[note.id] && (
                      <span
                        title="Spelling controleren…"
                        className="inline-flex shrink-0 text-slate-400 dark:text-slate-500"
                      >
                        <Loader2 className="w-3 h-3 animate-spin" aria-label="Spelling controleren" />
                      </span>
                    )}
                    {(canEditNotes || (canEditNotesAfterStop && onDeleteNote) || (!readOnly && !!onToggleNoteCorrection && !!note.originalText)) && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        {canEditNotes && (
                          <div className="hidden group-hover:inline-flex group-focus-within:inline-flex items-center mr-0.5 shrink-0">
                            <CompactSentimentSelector
                              value={note.sentiment ?? 'neutral'}
                              onChange={(next) => {
                                if ((note.sentiment ?? 'neutral') !== next) {
                                  onEditNote!(note.id, note.text, next);
                                }
                              }}
                            />
                          </div>
                        )}
                        {(() => {
                          if (readOnly || !onToggleNoteCorrection || !note.originalText) {
                            return null;
                          }
                          const orig = note.originalText;
                          const corr =
                            note.correctedText ?? (orig !== note.text ? note.text : undefined);
                          if (!corr || orig === corr) return null;
                          const showingCorrected = note.text === corr;
                          return (
                            <button
                              type="button"
                              onClick={() => onToggleNoteCorrection(note.id)}
                              aria-pressed={showingCorrected}
                              className={`p-1 rounded transition-colors shrink-0 ${
                                showingCorrected
                                  ? 'text-emerald-600 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-200 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/70'
                                  : 'text-slate-400 hover:text-emerald-700 dark:text-slate-500 dark:hover:text-emerald-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`}
                              aria-label={
                                showingCorrected
                                  ? 'Wissel naar originele tekst'
                                  : 'Wissel naar verbeterde tekst'
                              }
                              title={
                                showingCorrected
                                  ? `Verbeterd met spellingcheck (origineel: "${orig}") — Klik om origineel te tonen`
                                  : `Origineel actief (verbeterd: "${corr}") — Klik om verbetering toe te passen`
                              }
                            >
                              <SpellCheck2 className="w-3.5 h-3.5" />
                            </button>
                          );
                        })()}
                        {canEditNotes && (
                          <button
                            type="button"
                            onClick={() => startEditNote(note)}
                            className="p-1 rounded text-slate-400 hover:text-slate-800 dark:text-slate-500 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                            aria-label="Bewerk algemene nota"
                            title="Nota bewerken"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canEditNotesAfterStop && onDeleteNote && (
                          <button
                            type="button"
                            onClick={() => onDeleteNote(note.id)}
                            className="p-1 rounded text-slate-400 hover:text-rose-600 dark:text-slate-500 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                            aria-label="Verwijder algemene nota"
                            title="Verwijder nota"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {canEditNotesAfterStop && onAddGeneralNote && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSubmitGeneralNote();
              }}
              className="flex items-center gap-1.5 pt-0.5"
            >
              <CompactSentimentSelector
                value={draftGeneralSentiment}
                onChange={setDraftGeneralSentiment}
              />
              <input
                type="text"
                value={draftGeneralNote}
                onChange={(e) => setDraftGeneralNote(e.target.value)}
                placeholder="Algemene nota toevoegen..."
                aria-label="Algemene nota toevoegen"
                className="flex-1 min-w-0 min-h-[34px] px-2.5 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <button
                type="submit"
                disabled={!draftGeneralNote.trim()}
                aria-label="Algemene nota toevoegen"
                title="Nota toevoegen"
                className="min-h-[34px] min-w-[34px] px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 disabled:hover:bg-emerald-600 text-white inline-flex items-center justify-center transition-colors shrink-0"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      )}

      <div
        ref={scrollContainerRef}
        className={`p-4 text-xs sm:text-[13px] leading-relaxed space-y-3 ${
          fullWidth ? '' : 'flex-1 overflow-y-auto min-h-[260px] max-h-[520px] lg:max-h-none'
        }`}
      >
        {partGroups.length === 0 ? (
          <div className="h-full min-h-[160px] flex flex-col items-center justify-center text-center px-4 text-slate-600 dark:text-slate-400">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-300">
              Nog geen gebeurtenissen vastgelegd
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Start de timer om lesdelen, tijdsverdeling en notities per lesdeel te volgen.
            </p>
          </div>
        ) : (
          partGroups.map((group) => {
            const { part, partEnd, partDuration, slices, catTotals, entries } = group;
            const totalSliceMs = slices.reduce((sum, s) => sum + s.durationMs, 0);
            const safePartTotal = Math.max(partDuration, totalSliceMs, 1);
            const partDisplayName = getLessonPartDisplayName(part);
            const isEditingThis = !readOnly && editingPartId === part.id;
            const isExpanded = !!expandedPartIds[part.id];
            const visibleEntries = isExpanded
              ? entries
              : entries.filter((entry) => entry.kind === 'note');
            const partDraft = draftPartNotes[part.id] ?? '';
            const partDraftSentiment = draftPartSentiments[part.id] ?? 'neutral';
            const hoveredMarkerPct =
              hoveredNote && hoveredNote.partId === part.id && partDuration > 0
                ? Math.min(
                    100,
                    Math.max(
                      0,
                      ((hoveredNote.timestampMs - part.start) / safePartTotal) * 100
                    )
                  )
                : null;

            return (
              <section
                key={part.id}
                aria-label={partDisplayName}
                className="rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
              >
                {/* Lesson part header + mini-timeline */}
                <div className="px-3 py-2.5 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 space-y-2">
                  {isEditingThis ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        commitRename();
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        value={draftLabel}
                        onChange={(e) => setDraftLabel(e.target.value)}
                        autoFocus
                        placeholder="Naam lesdeel"
                        className="flex-1 min-w-0 px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                      <button
                        type="submit"
                        className="p-1.5 rounded bg-emerald-600 text-white hover:bg-emerald-700"
                        aria-label="Opslaan"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  ) : (
                    <div className="flex items-center justify-between gap-2 group">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <h3 className="font-display text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {partDisplayName}
                        </h3>
                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() => startRename(part.id)}
                            className="opacity-60 group-hover:opacity-100 p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-400 transition-opacity shrink-0"
                            title="Lesdeel hernoemen"
                            aria-label={`${partDisplayName} hernoemen`}
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      <div className="font-mono-tabular text-[11px] text-slate-600 dark:text-slate-400 shrink-0">
                        <span>
                          {fmt(part.start)}–{fmt(partEnd)}
                        </span>
                        <span className="mx-1" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {fmt(partDuration)}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Mini-timeline bar for this lesson part */}
                  <div className="relative">
                    <div
                      className="w-full h-3 rounded-md overflow-hidden bg-slate-200 dark:bg-slate-800 flex border border-slate-300/70 dark:border-slate-700/70"
                      aria-label={`Mini-tijdlijn voor ${partDisplayName}`}
                    >
                      {slices.length === 0 ? (
                        <div className="w-full h-full bg-slate-200 dark:bg-slate-800" />
                      ) : (
                        slices.map((slice) => {
                          const widthPct = Math.max(
                            0,
                            (slice.durationMs / safePartTotal) * 100
                          );
                          const pctLabel = Math.round(
                            (slice.durationMs / safePartTotal) * 100
                          );
                          const catName = categories[slice.cat]?.name ?? '';
                          return (
                            <div
                              key={slice.id}
                              style={{ width: `${widthPct}%` }}
                              className={`h-full ${CATEGORY_STYLES[slice.cat].barBg} border-r border-white/30 dark:border-slate-900/35 last:border-r-0`}
                              title={`${catName}: ${fmt(slice.durationMs)} (${pctLabel}%) · ${fmt(slice.start)}–${fmt(slice.end)}`}
                            />
                          );
                        })
                      )}
                    </div>

                    {hoveredMarkerPct !== null && (
                      <div
                        className="pointer-events-none absolute -top-1.5 -bottom-1.5 z-10 -translate-x-1/2 flex flex-col items-center"
                        style={{ left: `${hoveredMarkerPct}%` }}
                        aria-hidden="true"
                      >
                        <span className="w-2.5 h-2.5 rounded-full bg-slate-950 dark:bg-white border-2 border-white dark:border-slate-950 shadow-sm shrink-0" />
                        <span className="w-[2.5px] flex-1 bg-slate-950 dark:bg-white shadow-[0_0_0_1px_rgba(255,255,255,0.9)] dark:shadow-[0_0_0_1px_rgba(2,6,23,0.9)] rounded-full -mt-0.5" />
                      </div>
                    )}
                  </div>

                  {/* Lesfase distribution + icon toggle on the right below mini-timeline */}
                  <div className="flex items-start justify-between gap-2">
                    {totalSliceMs > 0 ? (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-700 dark:text-slate-300">
                        {categories.map((cat) => {
                          const catMs = catTotals[cat.id] ?? 0;
                          if (catMs <= 0) return null;
                          const pct = Math.round((catMs / safePartTotal) * 100);
                          return (
                            <div
                              key={cat.id}
                              className="inline-flex items-center gap-1"
                            >
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${CATEGORY_STYLES[cat.id].dotBg}`}
                                aria-hidden="true"
                              />
                              <span className="font-medium">{cat.name}</span>
                              <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                                {fmt(catMs)} ({pct}%)
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                        00:00 geregistreerd
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => togglePartFullLog(part.id)}
                      aria-pressed={isExpanded}
                      aria-label={
                        isExpanded
                          ? `Toon enkel handmatige nota's voor ${partDisplayName}`
                          : `Toon volledig verloop voor ${partDisplayName}`
                      }
                      title={
                        isExpanded
                          ? 'Toon enkel handmatige nota’s'
                          : 'Toon volledig verloop (wissels & pauzes)'
                      }
                      className={`p-1.5 rounded-md border text-xs inline-flex items-center justify-center transition-colors shrink-0 ${
                        isExpanded
                          ? 'border-emerald-500/70 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-300/80 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <ScrollText className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Log entries & notes for this lesson part */}
                <div className="px-3 py-2.5 bg-white dark:bg-slate-900 space-y-2">
                  {visibleEntries.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                      {isExpanded
                        ? 'Geen gebeurtenissen vastgelegd in dit lesdeel.'
                        : "Geen handmatige nota's in dit lesdeel."}
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {visibleEntries.map((entry) => {
                        const ts = `[${fmt(entry.timestampMs)}]`;

                        if (isLifecycleKind(entry.kind)) {
                          const softText =
                            entry.text.charAt(0).toUpperCase() +
                            entry.text.slice(1).toLowerCase();
                          return (
                            <div
                              key={entry.id}
                              className="text-[11px] text-slate-500 dark:text-slate-400 flex items-baseline gap-1.5"
                            >
                              <span className="font-mono-tabular text-slate-400 dark:text-slate-500 shrink-0">
                                {ts}
                              </span>
                              <span className="italic">{softText}</span>
                            </div>
                          );
                        }

                        if (entry.kind === 'switch') {
                          const catStyle =
                            entry.cat !== undefined
                              ? CATEGORY_STYLES[entry.cat]
                              : null;
                          return (
                            <div
                              key={entry.id}
                              className="text-xs text-slate-700 dark:text-slate-300 flex items-start gap-1.5 pt-1 first:pt-0"
                            >
                              <span className="font-mono-tabular text-slate-400 dark:text-slate-500 shrink-0">
                                {ts}
                              </span>
                              {entry.cat !== undefined && catStyle && (
                                <CategoryIcon
                                  catId={entry.cat}
                                  className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${catStyle.textAccent}`}
                                />
                              )}
                              <span className="font-medium">{entry.text}</span>
                            </div>
                          );
                        }

                        const isEditingThisNote = canEditNotes && editingNoteId === entry.id;
                        const noteCatName =
                          !entry.omitTimestamp && entry.cat !== undefined
                            ? categories[entry.cat]?.name
                            : undefined;
                        const canShowTimelineMarker =
                          !entry.omitTimestamp && partDuration > 0;
                        const isHovered =
                          canShowTimelineMarker && hoveredNote?.id === entry.id;

                        if (isEditingThisNote) {
                          return (
                            <form
                              key={entry.id}
                              onSubmit={(e) => {
                                e.preventDefault();
                                commitEditNote();
                              }}
                              className="pl-2 border-l-2 border-emerald-500 bg-slate-50 dark:bg-slate-800/60 rounded-r p-1.5 flex flex-wrap items-center gap-1.5"
                            >
                              {!entry.omitTimestamp && (
                                <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400 shrink-0">
                                  {ts}
                                </span>
                              )}
                              <CompactSentimentSelector
                                value={draftNoteSentiment}
                                onChange={setDraftNoteSentiment}
                              />
                              <input
                                type="text"
                                value={draftNoteText}
                                onChange={(e) => setDraftNoteText(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Escape') {
                                    e.preventDefault();
                                    cancelEditNote();
                                  }
                                }}
                                autoFocus
                                aria-label="Observatienota bewerken"
                                className="flex-1 min-w-[140px] px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                              />
                              <button
                                type="submit"
                                disabled={!draftNoteText.trim()}
                                className="p-1.5 rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white"
                                aria-label="Wijziging opslaan"
                                title="Opslaan"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={cancelEditNote}
                                className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700"
                                aria-label="Bewerken annuleren"
                                title="Annuleren"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </form>
                          );
                        }

                        const borderAccent = isHovered
                          ? 'border-slate-900 dark:border-white bg-slate-100/80 dark:bg-slate-800/70 rounded-r pr-1'
                          : entry.sentiment === 'positive'
                            ? 'border-emerald-500/80 dark:border-emerald-500/70'
                            : entry.sentiment === 'negative'
                              ? 'border-rose-500/80 dark:border-rose-500/70'
                              : 'border-slate-200 dark:border-slate-700';

                        return (
                          <div
                            key={entry.id}
                            onMouseEnter={
                              canShowTimelineMarker
                                ? () =>
                                    setHoveredNote({
                                      partId: part.id,
                                      id: entry.id,
                                      timestampMs: entry.timestampMs,
                                    })
                                : undefined
                            }
                            onMouseLeave={
                              canShowTimelineMarker
                                ? () =>
                                    setHoveredNote((prev) =>
                                      prev?.id === entry.id ? null : prev
                                    )
                                : undefined
                            }
                            className={`group pl-2 border-l-2 text-slate-800 dark:text-slate-200 leading-snug py-0.5 flex items-center justify-between gap-2 transition-colors ${borderAccent}`}
                          >
                            <div className="flex items-baseline gap-1.5 min-w-0 flex-1">
                              {!entry.omitTimestamp && (
                                <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400 shrink-0">
                                  {ts}
                                </span>
                              )}
                              {noteCatName && (
                                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                                  ({noteCatName})
                                </span>
                              )}
                              <SentimentBadgeIcon sentiment={entry.sentiment} />
                              <span className="text-slate-900 dark:text-slate-100 break-words">
                                {entry.text}
                              </span>
                            </div>

                            {!readOnly && checkingNoteIds?.[entry.id] && (
                              <span
                                title="Spelling controleren…"
                                className="inline-flex shrink-0 text-slate-400 dark:text-slate-500"
                              >
                                <Loader2
                                  className="w-3 h-3 animate-spin"
                                  aria-label="Spelling controleren"
                                />
                              </span>
                            )}

                            {(canEditNotes || (canEditNotesAfterStop && onDeleteNote) || (!readOnly && !!onToggleNoteCorrection && !!entry.originalText)) && (
                              <div className="flex items-center gap-0.5 shrink-0">
                                {canEditNotes && (
                                  <div className="hidden group-hover:inline-flex group-focus-within:inline-flex items-center mr-0.5 shrink-0">
                                    <CompactSentimentSelector
                                      value={entry.sentiment ?? 'neutral'}
                                      onChange={(next) => {
                                        if ((entry.sentiment ?? 'neutral') !== next) {
                                          onEditNote!(entry.id, entry.text, next);
                                        }
                                      }}
                                    />
                                  </div>
                                )}
                                {(() => {
                                  if (readOnly || !onToggleNoteCorrection || !entry.originalText) {
                                    return null;
                                  }
                                  const orig = entry.originalText;
                                  const corr =
                                    entry.correctedText ??
                                    (orig !== entry.text ? entry.text : undefined);
                                  if (!corr || orig === corr) return null;
                                  const showingCorrected = entry.text === corr;
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => onToggleNoteCorrection(entry.id)}
                                      aria-pressed={showingCorrected}
                                      className={`p-1 rounded transition-colors shrink-0 ${
                                        showingCorrected
                                          ? 'text-emerald-600 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-200 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/70'
                                          : 'text-slate-400 hover:text-emerald-700 dark:text-slate-500 dark:hover:text-emerald-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                      }`}
                                      aria-label={
                                        showingCorrected
                                          ? 'Wissel naar originele tekst'
                                          : 'Wissel naar verbeterde tekst'
                                      }
                                      title={
                                        showingCorrected
                                          ? `Verbeterd met spellingcheck (origineel: "${orig}") — Klik om origineel te tonen`
                                          : `Origineel actief (verbeterd: "${corr}") — Klik om verbetering toe te passen`
                                      }
                                    >
                                      <SpellCheck2 className="w-3.5 h-3.5" />
                                    </button>
                                  );
                                })()}
                                {canEditNotes && (
                                  <button
                                    type="button"
                                    onClick={() => startEditNote(entry)}
                                    className="p-1 rounded text-slate-400 hover:text-slate-800 dark:text-slate-500 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                                    aria-label="Bewerk nota"
                                    title="Nota bewerken"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {canEditNotesAfterStop && onDeleteNote && (
                                  <button
                                    type="button"
                                    onClick={() => onDeleteNote(entry.id)}
                                    className="p-1 rounded text-slate-400 hover:text-rose-600 dark:text-slate-500 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                                    aria-label="Verwijder nota"
                                    title="Verwijder nota"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {canEditNotesAfterStop && onAddPartNote && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleSubmitPartNote(part.id);
                      }}
                      className="flex items-center gap-1.5 pt-1"
                    >
                      <CompactSentimentSelector
                        value={partDraftSentiment}
                        onChange={(next) =>
                          setDraftPartSentiments((prev) => ({
                            ...prev,
                            [part.id]: next,
                          }))
                        }
                      />
                      <input
                        type="text"
                        value={partDraft}
                        onChange={(e) =>
                          setDraftPartNotes((prev) => ({
                            ...prev,
                            [part.id]: e.target.value,
                          }))
                        }
                        placeholder="Nota toevoegen aan dit lesdeel..."
                        aria-label={`Nota toevoegen aan ${partDisplayName}`}
                        className="flex-1 min-w-0 min-h-[32px] px-2.5 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white dark:focus:bg-slate-900"
                      />
                      <button
                        type="submit"
                        disabled={!partDraft.trim()}
                        aria-label={`Nota toevoegen aan ${partDisplayName}`}
                        title="Nota toevoegen"
                        className="min-h-[32px] min-w-[32px] px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 disabled:hover:bg-emerald-600 text-white inline-flex items-center justify-center transition-colors shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  )}
                </div>
              </section>
            );
          })
        )}
      </div>
    </aside>
  );
}
