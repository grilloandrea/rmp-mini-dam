import { computed, Injectable, signal } from '@angular/core';
import type { AuthResponse, AuthUser } from './models';

const TOKEN_KEY = 'rmp.auth.token';
const USER_KEY = 'rmp.auth.user';

/**
 * Persistenza locale della sessione, separata da HttpClient per evitare
 * dipendenze circolari con l'interceptor.
 */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly tokenState = signal<string | null>(this.readToken());
  private readonly userState = signal<AuthUser | null>(this.readUser());

  readonly token = this.tokenState.asReadonly();
  readonly user = this.userState.asReadonly();
  readonly isAuthenticated = computed(() => this.tokenState() !== null);

  setSession(response: AuthResponse): void {
    this.tokenState.set(response.accessToken);
    this.userState.set(response.user);
    this.storage()?.setItem(TOKEN_KEY, response.accessToken);
    this.storage()?.setItem(USER_KEY, JSON.stringify(response.user));
  }

  clear(): void {
    this.tokenState.set(null);
    this.userState.set(null);
    this.storage()?.removeItem(TOKEN_KEY);
    this.storage()?.removeItem(USER_KEY);
  }

  private readToken(): string | null {
    return this.storage()?.getItem(TOKEN_KEY) ?? null;
  }

  private readUser(): AuthUser | null {
    const raw = this.storage()?.getItem(USER_KEY);

    if (!raw) {
      return null;
    }

    try {
      const parsed = JSON.parse(raw) as Partial<AuthUser>;
      return typeof parsed.id === 'string' && typeof parsed.email === 'string'
        ? { id: parsed.id, email: parsed.email }
        : null;
    } catch {
      return null;
    }
  }

  private storage(): Storage | null {
    try {
      return typeof window === 'undefined' ? null : window.localStorage;
    } catch {
      return null;
    }
  }
}
