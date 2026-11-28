import type { ConfigService } from '@nestjs/config';
import { vi } from 'vitest';
import { AiQueueService } from './ai-queue.service.js';

function buildConfig(): ConfigService {
  return {
    get: (key: string, defaultValue?: unknown) => {
      if (key === 'GEMINI_REQUEST_DELAY_MS') return 0;
      if (key === 'NODE_ENV') return 'test';
      return defaultValue;
    },
  } as unknown as ConfigService;
}

function buildQueue(analyze: ReturnType<typeof vi.fn>) {
  return new AiQueueService(
    buildConfig(),
    { photo: { findMany: vi.fn(), updateMany: vi.fn() } } as never,
    { analyze } as never,
  );
}

describe('AiQueueService', () => {
  it('processa le foto in sequenza e risolve gli waiter', async () => {
    const analyze = vi.fn(async (photoId: string) => ({
      photoId,
      status: 'READY' as const,
      photo: null,
      error: null,
    }));
    const queue = buildQueue(analyze);

    const [first, second] = await Promise.all([
      queue.enqueueAndWait('photo-a'),
      queue.enqueueAndWait('photo-b'),
    ]);

    expect(analyze.mock.calls.map((call) => call[0])).toEqual([
      'photo-a',
      'photo-b',
    ]);
    expect(first).toMatchObject({ photoId: 'photo-a', status: 'READY' });
    expect(second).toMatchObject({ photoId: 'photo-b', status: 'READY' });

    queue.onModuleDestroy();
  });

  it('continua la coda quando una foto va in errore', async () => {
    const analyze = vi
      .fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({
        photoId: 'photo-b',
        status: 'READY',
        photo: null,
        error: null,
      });
    const queue = buildQueue(analyze);

    const [first, second] = await Promise.all([
      queue.enqueueAndWait('photo-a'),
      queue.enqueueAndWait('photo-b'),
    ]);

    expect(first.status).toBe('FAILED');
    expect(second.status).toBe('READY');
    expect(analyze).toHaveBeenCalledTimes(2);

    queue.onModuleDestroy();
  });
});
