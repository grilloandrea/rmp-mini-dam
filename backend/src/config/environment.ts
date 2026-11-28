import { z } from 'zod';

/**
 * Validazione "fail fast" delle variabili d'ambiente.
 * I valori non vengono mai stampati nei log: in caso di errore riportiamo solo
 * il nome della variabile non valida.
 */
const environmentSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(3000),

  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z
    .string()
    .min(32, 'JWT_SECRET deve contenere almeno 32 caratteri'),
  JWT_EXPIRES_IN_SECONDS: z.coerce.number().int().positive().default(28800),

  DEMO_EMAIL: z.string().email(),
  DEMO_PASSWORD: z.string().min(8),

  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash'),
  // Pausa tra due chiamate AI consecutive: il piano gratuito ha un limite RPM.
  GEMINI_REQUEST_DELAY_MS: z.coerce.number().int().min(0).default(1500),
  GEMINI_TIMEOUT_MS: z.coerce.number().int().positive().default(45000),

  STORAGE_DRIVER: z.enum(['local', 'supabase']).default('local'),
  LOCAL_UPLOAD_DIR: z.string().default('uploads'),
  SUPABASE_URL: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  SUPABASE_BUCKET: z.string().optional(),

  CORS_ORIGIN: z.string().default('http://localhost:4200'),
});

export type Environment = z.infer<typeof environmentSchema>;

export function validateEnvironment(
  values: Record<string, unknown>,
): Environment {
  const result = environmentSchema.safeParse(values);

  if (!result.success) {
    const invalidKeys = [
      ...new Set(result.error.issues.map((issue) => issue.path.join('.'))),
    ];
    throw new Error(
      `Configurazione ambiente non valida. Variabili da verificare: ${invalidKeys.join(', ')}`,
    );
  }

  return result.data;
}
