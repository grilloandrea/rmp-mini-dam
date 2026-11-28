import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiError,
  GoogleGenAI,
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

export interface AiImageInput {
  buffer: Buffer;
  mimeType: string;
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

  constructor(configService: ConfigService) {
    const apiKey = configService.get<string>('GEMINI_API_KEY')?.trim();
    const timeout = configService.get<number>('GEMINI_TIMEOUT_MS', 45000);

    this.timeoutMs = timeout;
    this.model = configService.get<string>('GEMINI_MODEL', 'gemini-3.5-flash');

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
          maxOutputTokens: 1024,
          abortSignal: controller.signal,
        },
      });
    } catch (error) {
      throw this.toAnalysisError(error);
    } finally {
      clearTimeout(timer);
    }

    return parseAiAnalysis(response.text);
  }

  private toAnalysisError(error: unknown): AiAnalysisError {
    if (error instanceof AiAnalysisError) {
      return error;
    }

    if (error instanceof ApiError) {
      if (error.status === 429) {
        return new AiAnalysisError(
          'RATE_LIMITED',
          'Limite di richieste Gemini raggiunto',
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

      return new AiAnalysisError(
        'SERVICE_ERROR',
        `Servizio Gemini non disponibile (HTTP ${error.status})`,
        { cause: error },
      );
    }

    const message = error instanceof Error ? error.message : '';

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
}
