import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiError,
  FinishReason,
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type GenerateContentResponse,
  type Schema,
} from '@google/genai';
import { buildAiPrompt } from './ai-prompt.js';
import {
  AiAnalysisError,
  parseAiAnalysis,
  type AiAnalysis,
  type AiPromptContext,
} from './ai.types.js';

const RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    colore: {
      type: Type.STRING,
      description: 'Colore dominante del capo in italiano, 1-3 parole',
    },
    tipoCapo: {
      type: Type.STRING,
      description: 'Categoria merceologica del capo in italiano, 1-3 parole',
    },
    sfondo: {
      type: Type.STRING,
      description: 'Ambiente o sfondo della fotografia in italiano, 1-3 parole',
    },
    descrizione: {
      type: Type.STRING,
      description:
        'Descrizione e-commerce professionale in italiano, 1-2 frasi, massimo 45 parole',
    },
  },
  required: ['colore', 'tipoCapo', 'sfondo', 'descrizione'],
  propertyOrdering: ['colore', 'tipoCapo', 'sfondo', 'descrizione'],
};

const THINKING_LEVELS: Record<string, ThinkingLevel> = {
  minimal: ThinkingLevel.MINIMAL,
  low: ThinkingLevel.LOW,
  medium: ThinkingLevel.MEDIUM,
  high: ThinkingLevel.HIGH,
};

/** Finish reason che indicano un blocco del contenuto, non un errore di rete. */
const BLOCKED_FINISH_REASONS = new Set([
  FinishReason.SAFETY,
  FinishReason.RECITATION,
  FinishReason.BLOCKLIST,
  FinishReason.PROHIBITED_CONTENT,
  FinishReason.SPII,
  FinishReason.IMAGE_SAFETY,
]);

export interface AiImageInput {
  buffer: Buffer;
  mimeType: string;
}

/**
 * Converte la risposta grezza in un'analisi validata, distinguendo un JSON
 * troncato (`MAX_TOKENS`) da un blocco di sicurezza e da una risposta vuota.
 */
export function parseGeminiResponse(
  response: GenerateContentResponse,
  maxOutputTokens: number,
): AiAnalysis {
  const finishReason = response.candidates?.[0]?.finishReason;

  if (finishReason === FinishReason.MAX_TOKENS) {
    throw new AiAnalysisError(
      'RESPONSE_TRUNCATED',
      `Risposta AI troncata: limite di ${maxOutputTokens} token raggiunto`,
    );
  }

  if (finishReason && BLOCKED_FINISH_REASONS.has(finishReason)) {
    throw new AiAnalysisError(
      'BLOCKED',
      `Risposta AI bloccata dal modello (${finishReason})`,
    );
  }

  return parseAiAnalysis(response.text);
}

/**
 * Wrapper sull'SDK ufficiale `@google/genai`.
 * Il client gestisce autonomamente timeout e retry con backoff su 429/5xx;
 * qui traduciamo gli errori in codici applicativi stabili.
 */
@Injectable()
export class GeminiService {
  private readonly logger = new Logger(GeminiService.name);
  private readonly client: GoogleGenAI | null;
  private readonly model: string;
  private readonly timeoutMs: number;
  private readonly maxOutputTokens: number;
  private readonly thinkingLevel: ThinkingLevel | null;

  constructor(configService: ConfigService) {
    const apiKey = configService.get<string>('GEMINI_API_KEY')?.trim();
    const timeout = configService.get<number>('GEMINI_TIMEOUT_MS', 45000);
    const configuredThinking = configService.get<string>(
      'GEMINI_THINKING_LEVEL',
      'minimal',
    );

    this.timeoutMs = timeout;
    this.model = configService.get<string>(
      'GEMINI_MODEL',
      'gemini-3.5-flash-lite',
    );
    this.maxOutputTokens = configService.get<number>(
      'GEMINI_MAX_OUTPUT_TOKENS',
      2048,
    );
    this.thinkingLevel =
      configuredThinking === 'off'
        ? null
        : (THINKING_LEVELS[configuredThinking] ?? ThinkingLevel.MINIMAL);

    this.client = apiKey
      ? new GoogleGenAI({
          apiKey,
          httpOptions: {
            timeout,
            retryOptions: {
              attempts: 3,
              initialDelay: 2,
              maxDelay: 10,
              jitter: 1,
              httpStatusCodes: [408, 429, 500, 502, 503, 504],
            },
          },
        })
      : null;

    if (!this.client) {
      this.logger.warn(
        'GEMINI_API_KEY non configurata: l’analisi AI resterà disattivata',
      );
    }
  }

  get isConfigured(): boolean {
    return this.client !== null;
  }

  get modelName(): string {
    return this.model;
  }

  async analyze(
    image: AiImageInput,
    context: AiPromptContext,
  ): Promise<AiAnalysis> {
    if (!this.client) {
      throw new AiAnalysisError(
        'NOT_CONFIGURED',
        'GEMINI_API_KEY non configurata',
      );
    }

    let response: GenerateContentResponse;
    const controller = new AbortController();
    // L'SDK può ritentare più a lungo del timeout; l'abort esplicito garantisce
    // che la coda AI non resti bloccata su una singola richiesta.
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      response = await this.client.models.generateContent({
        model: this.model,
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: image.mimeType,
                  data: image.buffer.toString('base64'),
                },
              },
              { text: buildAiPrompt(context) },
            ],
          },
        ],
        config: {
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          temperature: 0.35,
          maxOutputTokens: this.maxOutputTokens,
          // Gemini 3.5 non accetta più `thinkingBudget`: il livello `minimal`
          // riduce i token di ragionamento che altrimenti consumerrebbero il
          // budget di output, troncando il JSON.
          ...(this.thinkingLevel
            ? { thinkingConfig: { thinkingLevel: this.thinkingLevel } }
            : {}),
          abortSignal: controller.signal,
        },
      });
    } catch (error) {
      throw this.toAnalysisError(error);
    } finally {
      clearTimeout(timer);
    }

    const usage = response.usageMetadata;

    this.logger.debug(
      `Gemini ${this.model}: finish=${response.candidates?.[0]?.finishReason ?? 'n/d'} ` +
        `prompt=${usage?.promptTokenCount ?? '?'} ` +
        `output=${usage?.candidatesTokenCount ?? '?'} ` +
        `thoughts=${usage?.thoughtsTokenCount ?? '0'} ` +
        `maxOutput=${this.maxOutputTokens}`,
    );

    return parseGeminiResponse(response, this.maxOutputTokens);
  }

  private toAnalysisError(error: unknown): AiAnalysisError {
    if (error instanceof AiAnalysisError) {
      return error;
    }

    const message = error instanceof Error ? error.message : '';

    if (error instanceof ApiError) {
      // 429 può significare rate limit temporaneo oppure quota del piano
      // esaurita: il messaggio Google permette di distinguerli.
      if (error.status === 429) {
        const quotaExhausted = this.isQuotaExhausted(message);

        return new AiAnalysisError(
          quotaExhausted ? 'QUOTA_EXHAUSTED' : 'RATE_LIMITED',
          quotaExhausted
            ? 'Quota Gemini esaurita o limite del piano raggiunto'
            : 'Limite di richieste Gemini raggiunto',
          { cause: error },
        );
      }

      if (
        error.status === 503 ||
        /unavailable|high demand|overloaded/i.test(message)
      ) {
        return new AiAnalysisError(
          'OVERLOADED',
          'Modello Gemini sovraccarico (HTTP 503)',
          { cause: error },
        );
      }

      if (error.status === 401 || error.status === 403) {
        return new AiAnalysisError(
          'AUTH',
          'Chiave API Gemini non valida o non autorizzata',
          { cause: error },
        );
      }

      if (
        error.status === 400 &&
        /thinking level|thinking budget|not supported|invalid argument/i.test(
          message,
        )
      ) {
        return new AiAnalysisError(
          'CONFIG',
          'Configurazione Gemini non valida per il modello selezionato',
          { cause: error },
        );
      }

      return new AiAnalysisError(
        'SERVICE_ERROR',
        `Servizio Gemini non disponibile (HTTP ${error.status})`,
        { cause: error },
      );
    }

    if (
      /timeout|timed out|ETIMEDOUT|ECONNRESET|socket hang up|abort/i.test(
        message,
      )
    ) {
      return new AiAnalysisError(
        'TIMEOUT',
        'La richiesta a Gemini è andata in timeout',
        { cause: error },
      );
    }

    this.logger.error(
      `Errore Gemini non classificato: ${message || 'errore sconosciuto'}`,
    );

    return new AiAnalysisError('UNKNOWN', 'Analisi AI non riuscita', {
      cause: error,
    });
  }

  private isQuotaExhausted(message: string): boolean {
    const normalized = message.toLowerCase();

    if (/per minute|rate limit|too many requests|retry in/.test(normalized)) {
      return false;
    }

    return /quota|resource_exhausted|billing|daily|per day|free tier|exceeded your current quota/.test(
      normalized,
    );
  }
}
