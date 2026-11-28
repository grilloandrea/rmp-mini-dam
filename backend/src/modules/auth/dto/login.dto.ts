import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Inserisci un indirizzo email valido'),
  password: z.string().min(1, 'Inserisci la password'),
});

export type LoginDto = z.infer<typeof loginSchema>;
