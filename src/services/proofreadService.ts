export interface ProofreadResult {
  correctedText: string;
  changed: boolean;
}

export type ProofreadOutcome =
  | { ok: true; result: ProofreadResult }
  | { ok: false; code?: string; error?: string };

export async function proofreadObservationNote(text: string): Promise<ProofreadOutcome> {
  const trimmed = text.trim();
  if (trimmed.length < 3 || !/[a-zA-ZÀ-ÿ]/.test(trimmed)) {
    return { ok: true, result: { correctedText: trimmed, changed: false } };
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch('/api/proofread-note', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text: trimmed }),
      signal: controller.signal,
    });

    if (!response.ok) {
      let errPayload: { code?: unknown; error?: unknown } | null = null;
      try {
        errPayload = (await response.json()) as { code?: unknown; error?: unknown };
      } catch {
        errPayload = null;
      }
      return {
        ok: false,
        code: typeof errPayload?.code === 'string' ? errPayload.code : undefined,
        error: typeof errPayload?.error === 'string' ? errPayload.error : undefined,
      };
    }

    const data = (await response.json()) as {
      correctedText?: unknown;
      changed?: unknown;
    };

    if (typeof data.correctedText !== 'string' || !data.correctedText.trim()) {
      return { ok: false };
    }

    const correctedText = data.correctedText.trim();
    return {
      ok: true,
      result: {
        correctedText,
        changed: correctedText !== trimmed,
      },
    };
  } catch {
    return { ok: false };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export interface BatchProofreadInput {
  id: string;
  text: string;
}

export interface BatchProofreadItem {
  id: string;
  correctedText: string;
  changed: boolean;
}

export type BatchProofreadOutcome =
  | { ok: true; results: BatchProofreadItem[] }
  | { ok: false; code?: string; error?: string };

export async function proofreadObservationBatch(
  notes: BatchProofreadInput[]
): Promise<BatchProofreadOutcome> {
  if (notes.length === 0) {
    return { ok: true, results: [] };
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 30000);

  try {
    const response = await fetch('/api/proofread-batch', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ notes }),
      signal: controller.signal,
    });

    if (!response.ok) {
      let errPayload: { code?: unknown; error?: unknown } | null = null;
      try {
        errPayload = (await response.json()) as { code?: unknown; error?: unknown };
      } catch {
        errPayload = null;
      }
      return {
        ok: false,
        code: typeof errPayload?.code === 'string' ? errPayload.code : undefined,
        error: typeof errPayload?.error === 'string' ? errPayload.error : undefined,
      };
    }

    const data = (await response.json()) as { results?: unknown };
    const rawResults = Array.isArray(data.results) ? data.results : [];
    const results: BatchProofreadItem[] = [];
    for (const item of rawResults) {
      const rec = item as { id?: unknown; correctedText?: unknown; changed?: unknown };
      if (typeof rec?.id === 'string' && typeof rec?.correctedText === 'string') {
        const cleaned = rec.correctedText.trim();
        if (cleaned) {
          results.push({
            id: rec.id,
            correctedText: cleaned,
            changed: Boolean(rec.changed),
          });
        }
      }
    }

    return { ok: true, results };
  } catch {
    return { ok: false };
  } finally {
    window.clearTimeout(timeoutId);
  }
}
