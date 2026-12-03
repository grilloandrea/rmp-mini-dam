import type { ConfigService } from '@nestjs/config';
import type { GenerateContentResponse } from '@google/genai';
import { GeminiService, parseGeminiResponse } from './gemini.service.js';
import { AiAnalysisError } from './ai.types.js';

function buildConfig(apiKey?: string): ConfigService {
  return {
    get: (key: string, defaultValue?: unknown) =>
      key === 'GEMINI_API_KEY' ? apiKey : defaultValue,
  } as unknown as ConfigService;
}

describe('GeminiService', () => {
  it('resta disattivato e risponde con un errore chiaro senza API key', async () => {
    const service = new GeminiService(buildConfig());

    expect(service.isConfigured).toBe(false);
    expect(service.modelName).toBe('gemini-3.5-flash-lite');

    await expect(
      service.analyze(
        { buffer: Buffer.from('img'), mimeType: 'image/jpeg' },
        { originalFilename: 'foto.jpg', lineListItem: null },
      ),
    ).rejects.toMatchObject({ code: 'NOT_CONFIGURED' });
  });

  it('si attiva quando la API key è presente', () => {
    const service = new GeminiService(buildConfig('test-key'));

    expect(service.isConfigured).toBe(true);
    expect(service.modelName).toBe('gemini-3.5-flash-lite');
  });
});

describe('parseGeminiResponse', () => {
  function response(
    finishReason: string,
    text?: string,
  ): GenerateContentResponse {
    return {
      candidates: [{ finishReason }],
      text,
    } as unknown as GenerateContentResponse;
  }

  it('segnala esplicitamente una risposta troncata per MAX_TOKENS', () => {
    expect(() =>
      parseGeminiResponse(response('MAX_TOKENS'), 2048),
    ).toThrowError(
      expect.objectContaining<Partial<AiAnalysisError>>({
        code: 'RESPONSE_TRUNCATED',
      }),
    );
  });

  it('segnala un blocco di sicurezza', () => {
    expect(() => parseGeminiResponse(response('SAFETY'), 2048)).toThrowError(
      expect.objectContaining<Partial<AiAnalysisError>>({ code: 'BLOCKED' }),
    );
  });

  it('valida il JSON quando la risposta è completa', () => {
    const result = parseGeminiResponse(
      response(
        'STOP',
        '{"colore":"blu","tipoCapo":"camicia","sfondo":"studio","descrizione":"Camicia blu."}',
      ),
      2048,
    );

    expect(result.colore).toBe('blu');
    expect(result.descrizione).toBe('Camicia blu.');
  });
});
