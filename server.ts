import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_NOTE_LENGTH = 500;

const PROOFREAD_SYSTEM_INSTRUCTION = `Je bent een slimme Nederlandse spelling- en taalcorrector voor snelle, blind getypte lesobservatienotities (vaak in lichamelijke opvoeding / onderwijs).

Regels:
1. De observator typt heel snel en blind tijdens de les. Corrigeer ALLE typfouten, spelfouten, dt-fouten, verwisselde/ontbrekende/overbodige letters en aan elkaar geplakte woorden.
2. Herstel ook sterk verhaspelde of ingekorte woorden zodra de bedoelde Nederlandse betekenis uit de zin af te leiden is:
   - "tesqfgds vban de AI spellincheck" -> "test van de AI-spellingcheck"
   - "wrom doet hij nd zo vreemd?" -> "waarom doet hij nu zo vreemd?"
   - "hij chekt nog altijd nit heleaam zoals het zou moetn" -> "hij checkt nog altijd niet helemaal zoals het zou moeten"
   - "de lln luistren goef naar uitelg" -> "de lln luisteren goed naar uitleg"
3. Behoud de oorspronkelijke betekenis, feiten, toon en korte notitiestijl (inclusief telegramstijl zonder verplicht eindpunt of beginhoofdletter). Voeg geen nieuwe inhoud of extra zinnen toe.
4. Laat bewuste vakafkortingen (zoals "LO", "lln", "bv.", "obs", "min", "sec", "nr", "AI"), eigennamen en cijfers intact.
5. Geef enkel changed = false als de tekst al volledig zonder typ- of spelfouten geschreven is.`;

let geminiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return geminiClient;
}

function extractJsonObject(raw: string): { correctedText?: unknown; changed?: unknown } | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) return null;
  try {
    return JSON.parse(cleaned) as { correctedText?: unknown; changed?: unknown };
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as {
          correctedText?: unknown;
          changed?: unknown;
        };
      } catch {
        return null;
      }
    }
    return null;
  }
}

const MAX_CACHE_ENTRIES = 200;
const MODEL_COOLDOWN_MS = 5 * 60 * 1000;

interface ProofreadResultPayload {
  correctedText: string;
  changed: boolean;
}

interface ClassifiedError {
  httpStatus: number;
  code: 'QUOTA_EXHAUSTED' | 'API_KEY_ERROR' | 'UPSTREAM_ERROR';
  message: string;
  summary: string;
}

const proofreadCache = new Map<string, ProofreadResultPayload>();
const modelCooldownUntil = new Map<string, number>();

function getCachedProofread(key: string): ProofreadResultPayload | undefined {
  const hit = proofreadCache.get(key);
  if (!hit) return undefined;
  // Refresh insertion order
  proofreadCache.delete(key);
  proofreadCache.set(key, hit);
  return hit;
}

function setCachedProofread(key: string, value: ProofreadResultPayload): void {
  if (proofreadCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = proofreadCache.keys().next().value;
    if (oldestKey !== undefined) {
      proofreadCache.delete(oldestKey);
    }
  }
  proofreadCache.set(key, value);
}

function classifyGeminiError(err: unknown): ClassifiedError {
  const errObj = err as { status?: number; message?: string } | null;
  const rawMessage = typeof errObj?.message === 'string' ? errObj.message : String(err ?? '');
  const numericStatus = typeof errObj?.status === 'number' ? errObj.status : undefined;

  if (
    numericStatus === 429 ||
    rawMessage.includes('"code":429') ||
    rawMessage.includes('RESOURCE_EXHAUSTED')
  ) {
    return {
      httpStatus: 429,
      code: 'QUOTA_EXHAUSTED',
      message:
        'Daglimiet van de AI-spellingcontrole (Gemini API) bereikt. Schakel eventueel over naar een API-sleutel met facturatie in Settings > Secrets, of zet Spellingcheck tijdelijk uit.',
      summary: '429 RESOURCE_EXHAUSTED',
    };
  }

  if (
    numericStatus === 403 ||
    rawMessage.includes('PERMISSION_DENIED') ||
    rawMessage.includes('API_KEY_INVALID') ||
    rawMessage.includes('API key not valid')
  ) {
    return {
      httpStatus: 403,
      code: 'API_KEY_ERROR',
      message:
        'De Gemini API-sleutel voor spellingcontrole is ongeldig of heeft onvoldoende rechten. Controleer de sleutel in Settings > Secrets.',
      summary: `${numericStatus ?? 403} API_KEY_ERROR`,
    };
  }

  return {
    httpStatus: 502,
    code: 'UPSTREAM_ERROR',
    message: 'Spellingcontrole tijdelijk niet beschikbaar.',
    summary: rawMessage.slice(0, 180) || 'Onbekende fout',
  };
}

class ProofreadHttpError extends Error {
  readonly classified: ClassifiedError;
  constructor(classified: ClassifiedError) {
    super(classified.message);
    this.classified = classified;
  }
}

const LANGUAGETOOL_URL =
  process.env.LANGUAGETOOL_URL?.trim() || 'https://api.languagetool.org/v2/check';
const LANGUAGETOOL_TIMEOUT_MS = 6000;
const MAX_BATCH_NOTES = 100;

const ABBREVIATIONS_TO_KEEP = new Set([
  'lln',
  'lo',
  'obs',
  'ai',
  'min',
  'sec',
  'nr',
  'bv',
  'evt',
  'ong',
  'max',
  'vb',
  'id',
  'ok',
  'tv',
  'pc',
  'gs',
  'km',
  'cm',
  'mm',
]);

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) dp[j] = j;
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

function isAcceptableLanguageToolSuggestion(
  originalWord: string,
  suggestion: string,
  ruleId: string
): boolean {
  const orig = originalWord.trim();
  const sug = suggestion.trim();
  if (!orig || !sug || orig === sug) return false;
  if (orig.length <= 2) return false;
  if (/[0-9/.]/.test(orig)) return false;

  const origLower = orig.toLowerCase();
  if (ABBREVIATIONS_TO_KEEP.has(origLower)) return false;

  const origStartsLower = /^[a-zà-ÿ]/.test(orig);
  const sugStartsUpper = /^[A-ZÀ-Ÿ]/.test(sug);
  if (origStartsLower && sugStartsUpper) {
    return false;
  }

  const sugLower = sug.toLowerCase();

  // Accept simple word splits/merges (e.g. "naarbeneden" -> "naar beneden")
  if (sugLower.replace(/\s+/g, '') === origLower) {
    return true;
  }
  if (sug.includes(' ')) {
    return levenshtein(origLower, sugLower.replace(/\s+/g, '')) <= 1;
  }

  // Known deterministic Dutch grammar / replacement rules (e.g. "nit" -> "niet", dt-rules)
  if (ruleId.startsWith('NL_SIMPLE_REPLACE') && levenshtein(origLower, sugLower) <= 2) {
    return true;
  }

  const dist = levenshtein(origLower, sugLower);
  if (origLower.length <= 4) {
    return dist <= 1;
  }
  if (origLower.length <= 8) {
    return dist <= 2 && origLower[0] === sugLower[0];
  }
  return dist <= 3;
}

interface LanguageToolMatch {
  offset?: unknown;
  length?: unknown;
  replacements?: Array<{ value?: unknown }>;
  rule?: { id?: unknown };
}

async function runLanguageToolProofread(inputText: string): Promise<ProofreadResultPayload> {
  const cacheKey = `lt:${inputText}`;
  const cached = getCachedProofread(cacheKey);
  if (cached) {
    return cached;
  }

  const response = await fetch(LANGUAGETOOL_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: new URLSearchParams({
      language: 'nl',
      text: inputText,
      disabledRules: 'UPPERCASE_SENTENCE_START',
    }),
    signal: AbortSignal.timeout(LANGUAGETOOL_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`LanguageTool HTTP ${response.status}`);
  }

  const data = (await response.json()) as { matches?: LanguageToolMatch[] };
  const matches = Array.isArray(data.matches) ? data.matches : [];

  const edits: Array<{ start: number; end: number; replacement: string }> = [];
  for (const match of matches) {
    if (typeof match.offset !== 'number' || typeof match.length !== 'number') continue;
    const start = match.offset;
    const end = start + match.length;
    if (start < 0 || end > inputText.length || end <= start) continue;

    const ruleId = typeof match.rule?.id === 'string' ? match.rule.id : '';
    if (ruleId === 'UPPERCASE_SENTENCE_START') continue;

    const originalWord = inputText.slice(start, end);
    const replacements = Array.isArray(match.replacements) ? match.replacements : [];

    let chosen: string | null = null;
    for (const candidate of replacements.slice(0, 4)) {
      if (typeof candidate?.value !== 'string') continue;
      if (isAcceptableLanguageToolSuggestion(originalWord, candidate.value, ruleId)) {
        chosen = candidate.value;
        break;
      }
    }

    if (chosen) {
      edits.push({ start, end, replacement: chosen });
    }
  }

  // Apply non-overlapping edits from right to left
  edits.sort((a, b) => b.start - a.start);
  let output = inputText;
  let lastAppliedStart = Number.POSITIVE_INFINITY;
  for (const edit of edits) {
    if (edit.end > lastAppliedStart) continue;
    output = output.slice(0, edit.start) + edit.replacement + output.slice(edit.end);
    lastAppliedStart = edit.start;
  }

  const finalText = output.trim().slice(0, MAX_NOTE_LENGTH) || inputText;
  const result = {
    correctedText: finalText,
    changed: finalText !== inputText,
  };
  setCachedProofread(cacheKey, result);
  return result;
}

async function runProofreadModel(
  ai: GoogleGenAI,
  inputText: string
): Promise<ProofreadResultPayload> {
  const cacheKey = `gm:${inputText}`;
  const cached = getCachedProofread(cacheKey);
  if (cached) {
    return cached;
  }

  const attempts: Array<{ model: string; thinkingLevel: ThinkingLevel }> = [
    { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
  ];

  const now = Date.now();
  let lastClassified: ClassifiedError | null = null;
  let anyAttemptMade = false;

  for (const attempt of attempts) {
    const cooldownEnd = modelCooldownUntil.get(attempt.model) ?? 0;
    if (cooldownEnd > now) {
      lastClassified = {
        httpStatus: 429,
        code: 'QUOTA_EXHAUSTED',
        message:
          'Daglimiet van de AI-spellingcontrole (Gemini API) bereikt. Schakel eventueel over naar een API-sleutel met facturatie in Settings > Secrets, of zet Spellingcheck tijdelijk uit.',
        summary: '429 COOLDOWN_ACTIVE',
      };
      continue;
    }

    anyAttemptMade = true;
    try {
      const response = await ai.models.generateContent({
        model: attempt.model,
        contents: `Corrigeer alle typ-, spel-, snelheids- en dt-fouten (ook verhaspelde of afgekorte woorden waarvan de bedoeling duidelijk is) zonder de betekenis of toon te wijzigen:\n\n${inputText}`,
        config: {
          systemInstruction: PROOFREAD_SYSTEM_INSTRUCTION,
          thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              correctedText: {
                type: Type.STRING,
                description: 'De opgeschoonde tekst met gecorrigeerde typ- en spelfouten.',
              },
              changed: {
                type: Type.BOOLEAN,
                description: 'True als er effectief typ- of spelfouten verbeterd zijn.',
              },
            },
            required: ['correctedText', 'changed'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        const result = { correctedText: inputText, changed: false };
        setCachedProofread(cacheKey, result);
        return result;
      }

      const parsed = extractJsonObject(rawText);
      if (!parsed) {
        console.warn(`Ongeldig JSON-antwoord van ${attempt.model}:`, rawText);
        continue;
      }

      const candidate =
        typeof parsed.correctedText === 'string'
          ? parsed.correctedText.trim().slice(0, MAX_NOTE_LENGTH)
          : inputText;

      const finalText = candidate.length > 0 ? candidate : inputText;
      const result = {
        correctedText: finalText,
        changed: finalText !== inputText,
      };
      setCachedProofread(cacheKey, result);
      return result;
    } catch (err) {
      const classified = classifyGeminiError(err);
      lastClassified = classified;
      if (classified.code === 'QUOTA_EXHAUSTED') {
        modelCooldownUntil.set(attempt.model, Date.now() + MODEL_COOLDOWN_MS);
      }
      console.warn(`Spellingcontrole (${attempt.model}) overgeslagen: ${classified.summary}`);
      if (classified.code === 'API_KEY_ERROR') {
        break;
      }
    }
  }

  if (!anyAttemptMade && lastClassified) {
    throw new ProofreadHttpError(lastClassified);
  }

  throw new ProofreadHttpError(
    lastClassified ?? {
      httpStatus: 502,
      code: 'UPSTREAM_ERROR',
      message: 'Spellingcontrole tijdelijk niet beschikbaar.',
      summary: 'Geen geldig antwoord',
    }
  );
}

function extractJsonArray(raw: string): Array<{ id?: unknown; correctedText?: unknown }> | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) return null;
  try {
    const parsed = JSON.parse(cleaned);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    const start = cleaned.indexOf('[');
    const end = cleaned.lastIndexOf(']');
    if (start >= 0 && end > start) {
      try {
        const parsed = JSON.parse(cleaned.slice(start, end + 1));
        return Array.isArray(parsed) ? parsed : null;
      } catch {
        return null;
      }
    }
    return null;
  }
}

interface BatchNoteInput {
  id: string;
  text: string;
}

interface BatchNoteOutput {
  id: string;
  correctedText: string;
  changed: boolean;
}

async function runBatchProofreadModel(
  ai: GoogleGenAI,
  notes: BatchNoteInput[]
): Promise<BatchNoteOutput[]> {
  const attempts: Array<{ model: string; thinkingLevel: ThinkingLevel }> = [
    { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.LOW },
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
  ];

  const now = Date.now();
  let lastClassified: ClassifiedError | null = null;
  let anyAttemptMade = false;

  const payload = notes.map((n) => ({ id: n.id, text: n.text }));

  for (const attempt of attempts) {
    const cooldownEnd = modelCooldownUntil.get(attempt.model) ?? 0;
    if (cooldownEnd > now) {
      lastClassified = {
        httpStatus: 429,
        code: 'QUOTA_EXHAUSTED',
        message:
          'Daglimiet van de AI-eindcontrole (Gemini API) bereikt. De snelle spellingcontrole via LanguageTool blijft actief; voor AI-eindcontrole kun je in Settings > Secrets een sleutel met facturatie kiezen.',
        summary: '429 COOLDOWN_ACTIVE',
      };
      continue;
    }

    anyAttemptMade = true;
    try {
      const response = await ai.models.generateContent({
        model: attempt.model,
        contents: `Hier zijn alle observatienota's van één les in JSON. Corrigeer per nota alle typ-, spel-, dt- en snelheidsfouten (ook sterk verhaspelde of ingekorte woorden waarvan de bedoeling uit de zin/lescontext duidelijk is), zonder de betekenis, feiten, toon of telegramstijl te wijzigen. Geef voor elke nota hetzelfde id terug:\n\n${JSON.stringify(payload)}`,
        config: {
          systemInstruction: PROOFREAD_SYSTEM_INSTRUCTION,
          thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: {
                  type: Type.STRING,
                  description: 'Exact hetzelfde id als in de invoer.',
                },
                correctedText: {
                  type: Type.STRING,
                  description: 'De verbeterde tekst voor deze nota.',
                },
              },
              required: ['id', 'correctedText'],
            },
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        return notes.map((n) => ({ id: n.id, correctedText: n.text, changed: false }));
      }

      const parsed = extractJsonArray(rawText);
      if (!parsed) {
        console.warn(`Ongeldig JSON-batchantwoord van ${attempt.model}:`, rawText);
        continue;
      }

      const byId = new Map<string, string>();
      for (const item of parsed) {
        if (typeof item?.id === 'string' && typeof item?.correctedText === 'string') {
          const cleaned = item.correctedText.trim().slice(0, MAX_NOTE_LENGTH);
          if (cleaned) {
            byId.set(item.id, cleaned);
          }
        }
      }

      return notes.map((n) => {
        const finalText = byId.get(n.id) ?? n.text;
        return {
          id: n.id,
          correctedText: finalText,
          changed: finalText !== n.text,
        };
      });
    } catch (err) {
      const classified = classifyGeminiError(err);
      lastClassified = classified;
      if (classified.code === 'QUOTA_EXHAUSTED') {
        modelCooldownUntil.set(attempt.model, Date.now() + MODEL_COOLDOWN_MS);
      }
      console.warn(`Batch-spellingcontrole (${attempt.model}) overgeslagen: ${classified.summary}`);
      if (classified.code === 'API_KEY_ERROR') {
        break;
      }
    }
  }

  if (!anyAttemptMade && lastClassified) {
    throw new ProofreadHttpError(lastClassified);
  }

  throw new ProofreadHttpError(
    lastClassified ?? {
      httpStatus: 502,
      code: 'UPSTREAM_ERROR',
      message: 'AI-eindcontrole tijdelijk niet beschikbaar.',
      summary: 'Geen geldig batch-antwoord',
    }
  );
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.post('/api/proofread-note', async (req: Request, res: Response) => {
    const rawText = req.body?.text;
    if (typeof rawText !== 'string') {
      res.status(400).json({ error: 'Ongeldige notitietekst.' });
      return;
    }

    const inputText = rawText.trim();
    if (!inputText || inputText.length > MAX_NOTE_LENGTH) {
      res.status(400).json({ error: 'Notitietekst ontbreekt of is te lang.' });
      return;
    }

    // Skip trivial tokens without letters (e.g., pure numbers or symbols)
    if (inputText.length < 3 || !/[a-zA-ZÀ-ÿ]/.test(inputText)) {
      res.json({ correctedText: inputText, changed: false, provider: 'none' });
      return;
    }

    // Primary: fast free LanguageTool check during live observation
    try {
      const ltResult = await runLanguageToolProofread(inputText);
      res.json({ ...ltResult, provider: 'languagetool' });
      return;
    } catch (ltErr) {
      console.warn(
        'LanguageTool overgeslagen, probeer Gemini-fallback:',
        ltErr instanceof Error ? ltErr.message : String(ltErr)
      );
    }

    // Fallback: Gemini if LanguageTool is temporarily unreachable or rate-limited
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'MISSING_KEY',
        error: 'Spellingcontrole tijdelijk niet beschikbaar.',
      });
      return;
    }

    try {
      const result = await runProofreadModel(ai, inputText);
      res.json({ ...result, provider: 'gemini' });
    } catch (error) {
      if (error instanceof ProofreadHttpError) {
        res.status(error.classified.httpStatus).json({
          code: error.classified.code,
          error: error.classified.message,
        });
        return;
      }
      const classified = classifyGeminiError(error);
      res.status(classified.httpStatus).json({
        code: classified.code,
        error: classified.message,
      });
    }
  });

  app.post('/api/proofread-batch', async (req: Request, res: Response) => {
    const rawNotes = req.body?.notes;
    if (!Array.isArray(rawNotes)) {
      res.status(400).json({ error: 'Ongeldige notitielijst.' });
      return;
    }

    const validNotes: BatchNoteInput[] = [];
    for (const item of rawNotes.slice(0, MAX_BATCH_NOTES)) {
      if (typeof item?.id !== 'string' || typeof item?.text !== 'string') continue;
      const cleaned = item.text.trim();
      if (cleaned.length < 3 || cleaned.length > MAX_NOTE_LENGTH || !/[a-zA-ZÀ-ÿ]/.test(cleaned)) {
        continue;
      }
      validNotes.push({ id: item.id, text: cleaned });
    }

    if (validNotes.length === 0) {
      res.json({ results: [] });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'MISSING_KEY',
        error:
          'AI-eindcontrole is niet geconfigureerd (ontbrekende Gemini API-sleutel in Settings > Secrets).',
      });
      return;
    }

    try {
      const results = await runBatchProofreadModel(ai, validNotes);
      res.json({ results });
    } catch (error) {
      if (error instanceof ProofreadHttpError) {
        res.status(error.classified.httpStatus).json({
          code: error.classified.code,
          error: error.classified.message,
        });
        return;
      }
      const classified = classifyGeminiError(error);
      res.status(classified.httpStatus).json({
        code: classified.code,
        error: classified.message,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      if (fs.existsSync(indexHtmlPath)) {
        res.sendFile(indexHtmlPath);
      } else {
        res.status(404).send('Not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
