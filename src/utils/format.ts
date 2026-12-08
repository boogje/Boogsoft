import {
  CategoryConfig,
  LessonInfo,
  LessonPart,
  LogEntry,
  TimelineSegment,
} from '../types/observation';

/** Format milliseconds as m:ss or h:mm:ss */
export function fmt(ms: number): string {
  const safeMs = Math.max(0, ms);
  const totalSeconds = Math.floor(safeMs / 1000);
  const totalMinutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');

  if (totalMinutes >= 60) {
    const hours = Math.floor(totalMinutes / 60);
    const minutes = String(totalMinutes % 60).padStart(2, '0');
    return `${hours}:${minutes}:${seconds}`;
  }
  return `${totalMinutes}:${seconds}`;
}

export function formatTimestamp(ms: number): string {
  return `[${fmt(ms)}]`;
}

export function getLessonPartDisplayName(part: LessonPart): string {
  const trimmed = part.label.trim();
  return trimmed.length > 0 ? trimmed : `Lesdeel ${part.index}`;
}

export function getObservationStartLabel(
  logs?: LogEntry[],
  createdAt?: string | null
): string | null {
  const startLog = logs?.find((l) => l.kind === 'start');
  const match = startLog?.text.match(/\((\d{2}\/\d{2}\/\d{4}\s+om\s+\d{2}:\d{2})\)/);
  if (match?.[1]) {
    return match[1];
  }

  if (!createdAt) return null;
  const d = new Date(createdAt);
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

function getSentimentPrefix(entry: LogEntry): string {
  if (entry.sentiment === 'positive') return '[+] ';
  if (entry.sentiment === 'negative') return '[-] ';
  return '';
}

export function formatLogLine(entry: LogEntry, lessonParts: LessonPart[]): string {
  const sentimentPrefix = getSentimentPrefix(entry);
  if (entry.omitTimestamp) {
    return `${sentimentPrefix}${entry.text}`;
  }
  const ts = formatTimestamp(entry.timestampMs);
  if (entry.kind === 'lesson_part' && entry.lessonPartId) {
    const part = lessonParts.find((p) => p.id === entry.lessonPartId);
    const label = part ? getLessonPartDisplayName(part).toUpperCase() : 'NIEUW LESDEEL';
    return `${ts} ${label}`;
  }
  return `${ts} ${sentimentPrefix}${entry.text}`;
}

export function slugifyFilename(title: string): string {
  const cleaned = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'les';
}

interface ExportPayload {
  lessonInfo: LessonInfo;
  totalElapsed: number;
  accum: [number, number, number, number];
  categories: CategoryConfig[];
  lessonParts: LessonPart[];
  timelineSegments: TimelineSegment[];
  logs: LogEntry[];
}

export function generateExportText(payload: ExportPayload): string {
  const { lessonInfo, totalElapsed, accum, categories, lessonParts, logs } = payload;
  const lines: string[] = [];
  const startLabel = getObservationStartLabel(logs);

  lines.push(`LES: ${lessonInfo.title}`);
  lines.push(`LESGEVER(S): ${lessonInfo.teacher}`);
  if (lessonInfo.observer?.trim()) {
    lines.push(`OBSERVATOR: ${lessonInfo.observer.trim()}`);
  }
  if (lessonInfo.location.trim()) {
    lines.push(`LOCATIE: ${lessonInfo.location.trim()}`);
  }
  if (lessonInfo.classGroup?.trim()) {
    lines.push(`KLASGROEP: ${lessonInfo.classGroup.trim()}`);
  }
  if (startLabel) {
    lines.push(`DATUM & STARTTIJD: ${startLabel}`);
  }
  lines.push('');
  lines.push(`TOTALE LESDUUR: ${fmt(totalElapsed)}`);
  lines.push('');
  lines.push('--- VERDELING PER LESFASE ---');

  categories.forEach((cat, idx) => {
    const ms = accum[idx] ?? 0;
    const pct = totalElapsed > 0 ? (ms / totalElapsed) * 100 : 0;
    lines.push(`${cat.name}: ${fmt(ms)} (${pct.toFixed(1)}%)`);
  });

  lines.push('');
  lines.push('--- LESDELEN ---');
  if (lessonParts.length === 0) {
    lines.push('Geen lesdelen geregistreerd.');
  } else {
    lessonParts.forEach((part) => {
      const end = part.end !== null ? part.end : totalElapsed;
      const dur = Math.max(0, end - part.start);
      const name = getLessonPartDisplayName(part).toUpperCase();
      lines.push(`${name}: ${fmt(dur)} (${fmt(part.start)} - ${fmt(end)})`);
    });
  }

  const generalNotes = logs.filter((entry) => entry.kind === 'general_note');
  const chronologicalLogs = logs.filter((entry) => entry.kind !== 'general_note');

  if (generalNotes.length > 0) {
    lines.push('');
    lines.push("--- ALGEMENE NOTA'S ---");
    generalNotes.forEach((entry) => {
      lines.push(`• ${getSentimentPrefix(entry)}${entry.text}`);
    });
  }

  lines.push('');
  lines.push("--- OBSERVATIENOTA'S ---");
  chronologicalLogs.forEach((entry) => {
    lines.push(formatLogLine(entry, lessonParts));
  });

  return lines.join('\n');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const DEFAULT_CAT_COLORS = ['#d97706', '#2563eb', '#059669', '#64748b'];

export function generateExportHtml(payload: ExportPayload): string {
  const { lessonInfo, totalElapsed, accum, categories, lessonParts, logs } = payload;
  const startLabel = getObservationStartLabel(logs);

  const metaItems: string[] = [
    `<strong>Lesgever(s):</strong> ${escapeHtml(lessonInfo.teacher)}`,
  ];
  if (lessonInfo.observer?.trim()) {
    metaItems.push(`<strong>Observator:</strong> ${escapeHtml(lessonInfo.observer.trim())}`);
  }
  if (lessonInfo.location.trim()) {
    metaItems.push(`<strong>Locatie:</strong> ${escapeHtml(lessonInfo.location.trim())}`);
  }
  if (lessonInfo.classGroup?.trim()) {
    metaItems.push(`<strong>Klasgroep:</strong> ${escapeHtml(lessonInfo.classGroup.trim())}`);
  }
  if (startLabel) {
    metaItems.push(`<strong>Datum &amp; starttijd:</strong> ${escapeHtml(startLabel)}`);
  }
  metaItems.push(`<strong>Totale lesduur:</strong> ${escapeHtml(fmt(totalElapsed))}`);

  const catRows = categories
    .map((cat, idx) => {
      const ms = accum[idx] ?? 0;
      const pct = totalElapsed > 0 ? (ms / totalElapsed) * 100 : 0;
      const color = cat.colorHex || DEFAULT_CAT_COLORS[idx] || '#475569';
      return `
        <tr>
          <td style="padding:7px 10px; border-bottom:1px solid #e2e8f0; color:#0f172a;">
            <span style="display:inline-block; width:10px; height:10px; border-radius:2px; background:${escapeHtml(color)}; margin-right:8px; vertical-align:middle;"></span>
            <span>${escapeHtml(cat.name)}</span>
          </td>
          <td style="padding:7px 10px; border-bottom:1px solid #e2e8f0; text-align:right; font-variant-numeric:tabular-nums; color:#0f172a; font-weight:600;">
            ${escapeHtml(fmt(ms))}
          </td>
          <td style="padding:7px 10px; border-bottom:1px solid #e2e8f0; text-align:right; font-variant-numeric:tabular-nums; color:#475569;">
            ${pct.toFixed(1)}%
          </td>
        </tr>`;
    })
    .join('');

  const partsSection =
    lessonParts.length > 0
      ? `
      <h3 style="margin:20px 0 8px 0; font-size:13px; font-weight:700; text-transform:uppercase; letter-spacing:0.04em; color:#475569;">
        Lesdelen
      </h3>
      <table style="width:100%; border-collapse:collapse; font-size:13px; border:1px solid #cbd5e1;">
        <thead>
          <tr style="background:#f1f5f9;">
            <th style="padding:7px 10px; text-align:left; border-bottom:1px solid #cbd5e1; color:#334155;">Lesdeel</th>
            <th style="padding:7px 10px; text-align:right; border-bottom:1px solid #cbd5e1; color:#334155;">Start</th>
            <th style="padding:7px 10px; text-align:right; border-bottom:1px solid #cbd5e1; color:#334155;">Einde</th>
            <th style="padding:7px 10px; text-align:right; border-bottom:1px solid #cbd5e1; color:#334155;">Duur</th>
          </tr>
        </thead>
        <tbody>
          ${lessonParts
            .map((part) => {
              const end = part.end !== null ? part.end : totalElapsed;
              const dur = Math.max(0, end - part.start);
              return `
              <tr>
                <td style="padding:7px 10px; border-bottom:1px solid #e2e8f0; font-weight:600; color:#0f172a;">
                  ${escapeHtml(getLessonPartDisplayName(part))}
                </td>
                <td style="padding:7px 10px; border-bottom:1px solid #e2e8f0; text-align:right; font-variant-numeric:tabular-nums; color:#475569;">
                  ${escapeHtml(fmt(part.start))}
                </td>
                <td style="padding:7px 10px; border-bottom:1px solid #e2e8f0; text-align:right; font-variant-numeric:tabular-nums; color:#475569;">
                  ${escapeHtml(fmt(end))}
                </td>
                <td style="padding:7px 10px; border-bottom:1px solid #e2e8f0; text-align:right; font-variant-numeric:tabular-nums; font-weight:600; color:#0f172a;">
                  ${escapeHtml(fmt(dur))}
                </td>
              </tr>`;
            })
            .join('')}
        </tbody>
      </table>`
      : '';

  const generalNotes = logs.filter((entry) => entry.kind === 'general_note');
  const chronologicalLogs = logs.filter((entry) => entry.kind !== 'general_note');

  const formatHtmlSentimentBadge = (entry: LogEntry) => {
    if (entry.sentiment === 'positive') {
      return '<span style="display:inline-block; padding:0 5px; margin-right:6px; border-radius:4px; background:#d1fae5; color:#065f46; font-weight:700; font-size:11px;">+</span>';
    }
    if (entry.sentiment === 'negative') {
      return '<span style="display:inline-block; padding:0 5px; margin-right:6px; border-radius:4px; background:#ffe4e6; color:#9f1239; font-weight:700; font-size:11px;">&minus;</span>';
    }
    return '';
  };

  const generalNotesSection =
    generalNotes.length > 0
      ? `
  <h3 style="margin:20px 0 8px 0; font-size:13px; font-weight:700; text-transform:uppercase; letter-spacing:0.04em; color:#0369a1;">
    Algemene nota&apos;s
  </h3>
  <ul style="margin:0; padding:10px 12px 10px 28px; background:#f0f9ff; border:1px solid #bae6fd; border-radius:6px; font-size:13px; color:#0f172a;">
    ${generalNotes.map((note) => `<li style="margin:4px 0;">${formatHtmlSentimentBadge(note)}${escapeHtml(note.text)}</li>`).join('')}
  </ul>`
      : '';

  const logRows = chronologicalLogs
    .map((entry) => {
      const ts = `[${fmt(entry.timestampMs)}]`;
      if (entry.level === 'L1') {
        const part =
          entry.kind === 'lesson_part' && entry.lessonPartId
            ? lessonParts.find((p) => p.id === entry.lessonPartId)
            : null;
        const label = part ? getLessonPartDisplayName(part).toUpperCase() : entry.text;
        return `<div style="margin-top:10px; font-weight:700; color:#0f172a;">
          <span style="font-family:monospace; color:#64748b; font-weight:600; margin-right:6px;">${escapeHtml(ts)}</span>${escapeHtml(label)}
        </div>`;
      }
      if (entry.level === 'L2') {
        return `<div style="margin-top:3px; padding-left:16px; color:#334155;">
          <span style="font-family:monospace; color:#64748b; margin-right:6px;">${escapeHtml(ts)}</span>${escapeHtml(entry.text)}
        </div>`;
      }
      if (entry.omitTimestamp) {
        return `<div style="margin-top:3px; padding-left:32px; color:#1e293b;">
        &rarr; ${formatHtmlSentimentBadge(entry)}${escapeHtml(entry.text)}
      </div>`;
      }
      return `<div style="margin-top:3px; padding-left:32px; color:#1e293b;">
        <span style="font-family:monospace; color:#64748b; margin-right:6px;">${escapeHtml(ts)}</span>&rarr; ${formatHtmlSentimentBadge(entry)}${escapeHtml(entry.text)}
      </div>`;
    })
    .join('');

  return `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; color:#0f172a; line-height:1.5; max-width:680px;">
  <h2 style="margin:0 0 6px 0; font-size:18px; font-weight:700; color:#0f172a;">
    Lesobservatie: ${escapeHtml(lessonInfo.title)}
  </h2>
  <p style="margin:0 0 16px 0; font-size:13px; color:#334155;">
    ${metaItems.join(' &nbsp;&middot;&nbsp; ')}
  </p>

  <h3 style="margin:16px 0 8px 0; font-size:13px; font-weight:700; text-transform:uppercase; letter-spacing:0.04em; color:#475569;">
    Verdeling per lesfase
  </h3>
  <table style="width:100%; border-collapse:collapse; font-size:13px; border:1px solid #cbd5e1;">
    <thead>
      <tr style="background:#f1f5f9;">
        <th style="padding:7px 10px; text-align:left; border-bottom:1px solid #cbd5e1; color:#334155;">Lesfase</th>
        <th style="padding:7px 10px; text-align:right; border-bottom:1px solid #cbd5e1; color:#334155;">Duur</th>
        <th style="padding:7px 10px; text-align:right; border-bottom:1px solid #cbd5e1; color:#334155;">Aandeel</th>
      </tr>
    </thead>
    <tbody>
      ${catRows}
    </tbody>
  </table>

  ${partsSection}
  ${generalNotesSection}

  <h3 style="margin:20px 0 8px 0; font-size:13px; font-weight:700; text-transform:uppercase; letter-spacing:0.04em; color:#475569;">
    Observatienota&apos;s
  </h3>
  <div style="font-size:13px; padding:10px 12px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:6px;">
    ${logRows || '<span style="color:#64748b;">Geen observatienota&apos;s geregistreerd.</span>'}
  </div>
</div>`;
}

export function generateExportCsv(payload: ExportPayload): string {
  const { lessonInfo, totalElapsed, categories, timelineSegments, lessonParts, logs } = payload;

  const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;

  const rows: string[] = [];
  rows.push(['Type', 'Start', 'Einde', 'Duur', 'Lesfase / Niveau', 'Detail'].map(escapeCsv).join(';'));

  rows.push(
    [
      'Lesgegevens',
      '0:00',
      fmt(totalElapsed),
      fmt(totalElapsed),
      lessonInfo.title,
      [
        lessonInfo.teacher,
        lessonInfo.observer?.trim() ? `Observator: ${lessonInfo.observer.trim()}` : '',
        lessonInfo.location.trim(),
        lessonInfo.classGroup?.trim() ? `Klasgroep: ${lessonInfo.classGroup.trim()}` : '',
      ]
        .filter(Boolean)
        .join(' · '),
    ]
      .map(escapeCsv)
      .join(';')
  );

  timelineSegments.forEach((seg) => {
    const end = seg.end !== null ? seg.end : totalElapsed;
    const catName = categories[seg.cat]?.name ?? `Lesfase ${seg.cat + 1}`;
    rows.push(
      ['Segment', fmt(seg.start), fmt(end), fmt(end - seg.start), catName, '']
        .map(escapeCsv)
        .join(';')
    );
  });

  lessonParts.forEach((part) => {
    const end = part.end !== null ? part.end : totalElapsed;
    rows.push(
      [
        'Lesdeel',
        fmt(part.start),
        fmt(end),
        fmt(end - part.start),
        getLessonPartDisplayName(part),
        '',
      ]
        .map(escapeCsv)
        .join(';')
    );
  });

  logs.forEach((entry) => {
    const sentimentPrefix = getSentimentPrefix(entry);
    if (entry.kind === 'general_note') {
      rows.push(
        ['Algemene nota', '', '', '', 'Overkoepelend', `${sentimentPrefix}${entry.text}`]
          .map(escapeCsv)
          .join(';')
      );
      return;
    }
    const ts = fmt(entry.timestampMs);
    const label =
      entry.kind === 'lesson_part' && entry.lessonPartId
        ? getLessonPartDisplayName(
            lessonParts.find((p) => p.id === entry.lessonPartId) ?? {
              id: '',
              index: 0,
              start: 0,
              end: null,
              label: '',
            }
          )
        : `${sentimentPrefix}${entry.text}`;
    rows.push(
      ['Observatienota', entry.omitTimestamp ? '' : ts, '', '', entry.level, label]
        .map(escapeCsv)
        .join(';')
    );
  });

  return rows.join('\n');
}

export async function copyObservationReportToClipboard(payload: ExportPayload): Promise<void> {
  const plainText = generateExportText(payload);
  const htmlText = generateExportHtml(payload);

  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    try {
      const item = new ClipboardItem({
        'text/html': new Blob([htmlText], { type: 'text/html' }),
        'text/plain': new Blob([plainText], { type: 'text/plain' }),
      });
      await navigator.clipboard.write([item]);
      return;
    } catch {
      // Fallback to plain text below
    }
  }

  await navigator.clipboard.writeText(plainText);
}
