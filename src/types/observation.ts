export type CategoryId = 0 | 1 | 2 | 3;

export interface CategoryConfig {
  id: CategoryId;
  name: string;
  description: string;
  colorHex: string;
  shortcut: string;
}

export interface TimelineSegment {
  id: string;
  start: number;
  end: number | null;
  cat: CategoryId;
}

export interface LessonPart {
  id: string;
  index: number;
  start: number;
  end: number | null;
  label: string;
}

export type LogLevel = 'L1' | 'L2' | 'L3';

export type LogKind =
  | 'start'
  | 'stop'
  | 'pause'
  | 'resume'
  | 'lesson_part'
  | 'switch'
  | 'note'
  | 'general_note';

export type NoteSentiment = 'neutral' | 'positive' | 'negative';

export interface LogEntry {
  id: string;
  level: LogLevel;
  kind: LogKind;
  timestampMs: number;
  text: string;
  originalText?: string;
  correctedText?: string;
  cat?: CategoryId;
  durationMs?: number;
  lessonPartId?: string;
  omitTimestamp?: boolean;
  sentiment?: NoteSentiment;
}

export type SessionStatus = 'idle' | 'running' | 'paused' | 'stopped';

export interface LessonInfo {
  title: string;
  teacher: string;
  observer: string;
  location: string;
  classGroup: string;
}

export interface SavedObservation {
  id: string;
  createdAt: string;
  updatedAt?: string;
  status?: SessionStatus;
  lessonInfo: LessonInfo;
  totalElapsed: number;
  accum: [number, number, number, number];
  categories: CategoryConfig[];
  timelineSegments: TimelineSegment[];
  lessonParts: LessonPart[];
  logs: LogEntry[];
}

export interface ObservationTemplate {
  id: string;
  name: string;
  lessonInfo: LessonInfo;
  categories: CategoryConfig[];
  createdAt: string;
  updatedAt?: string;
}
