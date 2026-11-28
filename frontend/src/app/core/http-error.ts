import { HttpErrorResponse } from '@angular/common/http';

/** Estrae un messaggio leggibile dalle risposte NestJS/Zod. */
export function apiErrorMessage(
  error: unknown,
  fallback = 'Operazione non riuscita. Riprova.',
): string {
  if (!(error instanceof HttpErrorResponse)) {
    return fallback;
  }

  if (error.status === 0) {
    return 'Server non raggiungibile. Verifica che il backend sia avviato.';
  }

  const payload = error.error as { message?: unknown } | null;
  const message = payload?.message;

  if (Array.isArray(message)) {
    return message.filter((item) => typeof item === 'string').join(', ');
  }

  return typeof message === 'string' && message.trim().length > 0 ? message : fallback;
}
