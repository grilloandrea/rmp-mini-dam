import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { tap, type Observable } from 'rxjs';
import { API_BASE_URL } from './api.config';
import type { AuthConfig, AuthResponse, DemoCredentials } from './models';
import { SessionService } from './session.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionService);

  login(email: string, password: string): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${API_BASE_URL}/auth/login`, { email, password })
      .pipe(tap((response) => this.session.setSession(response)));
  }

  /**
   * Le credenziali demo sono servite dal backend solo fuori produzione:
   * in questo modo nessuna password viene salvata nel bundle Angular.
   */
  demoCredentials(): Observable<DemoCredentials> {
    return this.http.get<DemoCredentials>(`${API_BASE_URL}/auth/demo`);
  }

  /** Indica se il pulsante demo deve essere mostrato (solo fuori produzione). */
  config(): Observable<AuthConfig> {
    return this.http.get<AuthConfig>(`${API_BASE_URL}/auth/config`);
  }

  logout(): void {
    this.session.clear();
  }
}
