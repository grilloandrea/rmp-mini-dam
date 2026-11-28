import { describe, expect, it } from 'vitest';
import { validateEnvironment } from './environment.js';

const validEnvironment = {
  DATABASE_URL: 'postgresql://user:password@localhost:5432/test',
  JWT_SECRET: 'a'.repeat(64),
  DEMO_EMAIL: 'demo@example.com',
  DEMO_PASSWORD: 'password-demo',
};

describe('validateEnvironment', () => {
  it('applica i default sicuri', () => {
    const result = validateEnvironment(validEnvironment);

    expect(result.PORT).toBe(3000);
    expect(result.STORAGE_DRIVER).toBe('local');
    expect(result.JWT_EXPIRES_IN_SECONDS).toBe(28_800);
    expect(result.GEMINI_MODEL).toBe('gemini-3.5-flash');
    expect(result.GEMINI_REQUEST_DELAY_MS).toBe(1500);
  });

  it('converte PORT da stringa a numero', () => {
    const result = validateEnvironment({
      ...validEnvironment,
      PORT: '4100',
    });

    expect(result.PORT).toBe(4100);
  });

  it('rifiuta un JWT_SECRET troppo corto senza esporne il valore', () => {
    expect(() =>
      validateEnvironment({ ...validEnvironment, JWT_SECRET: 'corto' }),
    ).toThrowError(/JWT_SECRET/);
  });
});
