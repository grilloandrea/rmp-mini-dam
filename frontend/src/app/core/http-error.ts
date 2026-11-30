import { HttpErrorResponse } from '@angular/common/http';

/** Messaggi chiari per gli errori HTTP che non hanno un payload utile. */
const STATUS_MESSAGES: Record<number, string> = {
  401: 'Sessione scaduta o non valida. Accedi di nuovo.',
  403: 'Non hai i permessi per eseguire questa operazione.',
  404: 'Risorsa non trovata o non più disponibile.',
  413: 'Il file è troppo grande per essere caricato.',
  429: 'Troppe richieste in poco tempo. Attendi qualche istante e riprova.',
  500: 'Errore interno del server. Riprova tra poco.',
  502: 'Server temporaneamente non disponibile. Riprova tra poco.',
  503: 'Servizio temporaneamente non disponibile. Riprova tra poco.',
  504: 'Il server ha impiegato troppo tempo a rispondere. Riprova.',
};

/** Estrae un messaggio leggibile dalle risposte NestJS/Zod. */
export function apiErrorMessage(
  error: unknown,
  fallback = 'Operazione non riuscita. Riprova.',
): string {
  if (!(error instanceof HttpErrorResponse)) {
    return fallback;
  }

  if (error.status === 0) {
    return 'Server non raggiungibile. Verifica la connessione e che il backend sia avviato.';
  }

  const payload = error.error as { message?: unknown } | null;
  const message = payload?.message;

  if (Array.isArray(message)) {
    return message.filter((item) => typeof item === 'string').join(', ');
  }

  if (typeof message === 'string' && message.trim().length > 0 && !message.startsWith('Cannot ')) {
    return message;
  }

  return STATUS_MESSAGES[error.status] ?? fallback;
}
