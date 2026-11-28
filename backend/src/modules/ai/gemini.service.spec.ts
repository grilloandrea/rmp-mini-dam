import type { ConfigService } from '@nestjs/config';
import { GeminiService } from './gemini.service.js';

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
    expect(service.modelName).toBe('gemini-3.5-flash');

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
    expect(service.modelName).toBe('gemini-3.5-flash');
  });
});
