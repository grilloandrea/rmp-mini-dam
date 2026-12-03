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
    expect(result.GEMINI_MODEL).toBe('gemini-3.5-flash-lite');
    expect(result.GEMINI_THINKING_LEVEL).toBe('minimal');
    expect(result.GEMINI_MAX_OUTPUT_TOKENS).toBe(2048);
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

  it('disattiva CORS quando non è configurato', () => {
    const result = validateEnvironment(validEnvironment);

    expect(result.CORS_ORIGIN).toBe('');
  });

  it('in produzione richiede storage Supabase e credenziali complete', () => {
    expect(() =>
      validateEnvironment({
        ...validEnvironment,
        NODE_ENV: 'production',
        STORAGE_DRIVER: 'local',
      }),
    ).toThrowError(/STORAGE_DRIVER/);

    expect(() =>
      validateEnvironment({
        ...validEnvironment,
        NODE_ENV: 'production',
        STORAGE_DRIVER: 'supabase',
        SUPABASE_URL: 'https://example.supabase.co',
        SUPABASE_BUCKET: 'dam-photos',
      }),
    ).toThrowError(/SUPABASE_SERVICE_ROLE_KEY/);
  });

  it('accetta una configurazione di produzione completa', () => {
    const result = validateEnvironment({
      ...validEnvironment,
      NODE_ENV: 'production',
      STORAGE_DRIVER: 'supabase',
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_BUCKET: 'dam-photos',
      SUPABASE_SERVICE_ROLE_KEY: 'service-role-key',
    });

    expect(result.NODE_ENV).toBe('production');
    expect(result.STORAGE_DRIVER).toBe('supabase');
  });
});
