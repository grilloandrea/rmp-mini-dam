import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { apiErrorMessage } from '../../core/http-error';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly formBuilder = inject(FormBuilder);

  protected readonly form = this.formBuilder.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  protected readonly submitting = signal(false);
  protected readonly demoLoading = signal(false);
  protected readonly showPassword = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly demoMessage = signal<string | null>(null);
  protected readonly demoEnabled = signal(false);
  protected readonly year = new Date().getFullYear();

  ngOnInit(): void {
    this.auth.config().subscribe({
      next: (config) => this.demoEnabled.set(config.demoEnabled),
      // In caso di errore il pulsante resta nascosto: nessuna credenziale
      // viene mai inclusa nel bundle Angular.
      error: () => this.demoEnabled.set(false),
    });
  }

  onSubmit(): void {
    if (this.submitting()) {
      return;
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { email, password } = this.form.getRawValue();
    this.submitting.set(true);
    this.error.set(null);

    this.auth.login(email, password).subscribe({
      next: () => {
        this.submitting.set(false);
        void this.router.navigate(['/']);
      },
      error: (error: unknown) => {
        this.submitting.set(false);
        this.error.set(apiErrorMessage(error, 'Email o password non validi.'));
      },
    });
  }

  /**
   * Il backend restituisce le credenziali demo solo fuori produzione.
   * Nessuna password è quindi salvata nel codice o nel bundle Angular.
   */
  fillDemo(): void {
    if (this.demoLoading()) {
      return;
    }

    this.demoLoading.set(true);
    this.error.set(null);
    this.demoMessage.set(null);

    this.auth.demoCredentials().subscribe({
      next: (credentials) => {
        this.form.patchValue({
          email: credentials.email,
          password: credentials.password,
        });
        this.form.markAsPristine();
        this.demoLoading.set(false);
        this.demoMessage.set('Credenziali demo inserite. Premi “Accedi” per entrare.');
      },
      error: (error: unknown) => {
        this.demoLoading.set(false);
        this.error.set(
          apiErrorMessage(error, 'Credenziali demo non disponibili. Inseriscile manualmente.'),
        );
      },
    });
  }
}
