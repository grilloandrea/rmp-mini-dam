import { z } from 'zod';
import type { LineListItem } from '../../generated/prisma/client.js';

/** Contesto di catalogo passato a Gemini per rendere coerenti i tag. */
export interface AiPromptContext {
  originalFilename: string;
  lineListItem: LineListItem | null;
}

export interface AiAnalysis {
  colore: string;
  tipoCapo: string;
  sfondo: string;
  descrizione: string;
}

export type AiErrorCode =
  | 'NOT_CONFIGURED'
  | 'RATE_LIMITED'
  | 'QUOTA_EXHAUSTED'
  | 'OVERLOADED'
  | 'TIMEOUT'
  | 'AUTH'
  | 'CONFIG'
  | 'SERVICE_ERROR'
  | 'RESPONSE_TRUNCATED'
  | 'BLOCKED'
  | 'INVALID_RESPONSE'
  | 'IMAGE_UNAVAILABLE'
  | 'UNKNOWN';

export class AiAnalysisError extends Error {
  constructor(
    readonly code: AiErrorCode,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = 'AiAnalysisError';
  }
}

const rawAnalysisSchema = z.object({
  colore: z.string().min(1).max(200),
  tipoCapo: z.string().min(1).max(200),
  sfondo: z.string().min(1).max(200),
  descrizione: z.string().min(1).max(2000),
});

const MAX_DESCRIPTION_LENGTH = 600;

/**
 * Estrae il JSON dalla risposta del modello, lo valida e normalizza i valori.
 * Gemini a volte aggiunge code fence markdown nonostante `responseMimeType`.
 */
export function parseAiAnalysis(text: string | null | undefined): AiAnalysis {
  const content = text?.trim();

  if (!content) {
    throw new AiAnalysisError('INVALID_RESPONSE', 'La risposta AI è vuota');
  }

  let payload: unknown;

  try {
    payload = JSON.parse(extractJsonObject(content));
  } catch {
    throw new AiAnalysisError(
      'INVALID_RESPONSE',
      'La risposta AI non contiene JSON valido',
    );
  }

  const parsed = rawAnalysisSchema.safeParse(payload);

  if (!parsed.success) {
    throw new AiAnalysisError(
      'INVALID_RESPONSE',
      'La risposta AI non rispetta lo schema richiesto',
    );
  }

  return {
    colore: normalizeTag(parsed.data.colore),
    tipoCapo: normalizeTag(parsed.data.tipoCapo),
    sfondo: normalizeTag(parsed.data.sfondo),
    descrizione: limitDescription(
      parsed.data.descrizione.replace(/\s+/g, ' ').trim(),
    ),
  };
}

function normalizeTag(value: string): string {
  const normalized = value
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('it-IT');

  if (normalized.length === 0) {
    throw new AiAnalysisError(
      'INVALID_RESPONSE',
      'La risposta AI contiene un tag vuoto',
    );
  }

  return normalized;
}

function limitDescription(value: string): string {
  if (value.length <= MAX_DESCRIPTION_LENGTH) {
    return value;
  }

  const truncated = value.slice(0, MAX_DESCRIPTION_LENGTH);
  const lastStop = Math.max(
    truncated.lastIndexOf('.'),
    truncated.lastIndexOf('!'),
    truncated.lastIndexOf('?'),
  );

  return lastStop > 200
    ? truncated.slice(0, lastStop + 1).trim()
    : `${truncated.trimEnd()}…`;
}

function extractJsonObject(text: string): string {
  const fenced = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');

  return start >= 0 && end > start
    ? candidate.slice(start, end + 1)
    : candidate;
}
