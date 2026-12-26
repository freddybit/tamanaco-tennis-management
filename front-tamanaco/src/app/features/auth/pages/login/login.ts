import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs';
import {
  AuthService,
  BACKOFFICE_ACCESS_PERMISSION,
  SELF_PROFILE_PERMISSIONS,
} from '../../services/auth.service';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly isSubmitting = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly loginForm = new FormGroup({
    identifier: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });

  private getSafeReturnUrl(): string {
    const raw = this.route.snapshot.queryParamMap.get('returnUrl')?.trim() ?? '';
    if (
      (raw === '/backoffice' || raw.startsWith('/backoffice/')) &&
      !raw.includes('//') &&
      !raw.includes('\\')
    ) {
      return raw;
    }
    return '/backoffice/players';
  }

  onLogin(): void {
    this.errorMessage.set(null);

    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      this.errorMessage.set('Ingresa tu correo electrónico o cédula y tu contraseña.');
      return;
    }

    const identifier = this.loginForm.controls.identifier.value.trim();
    const password = this.loginForm.controls.password.value;

    if (!identifier || !password) {
      this.errorMessage.set('Ingresa tu correo electrónico o cédula y tu contraseña.');
      return;
    }

    this.isSubmitting.set(true);

    this.authService
      .login({ identifier, password })
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: (response) => {
          const canAccessBackoffice = response.user.permissions.includes(
            BACKOFFICE_ACCESS_PERMISSION,
          );
          if (canAccessBackoffice) {
            void this.router.navigateByUrl(this.getSafeReturnUrl());
            return;
          }

          const canAccessSelfProfile =
            response.user.playerKey != null &&
            SELF_PROFILE_PERMISSIONS.some((slug) => response.user.permissions.includes(slug));
          if (canAccessSelfProfile) {
            void this.router.navigateByUrl('/my-profile');
            return;
          }

          this.errorMessage.set(
            'Tu cuenta no tiene permisos para acceder al panel administrativo.',
          );
        },
        error: (err: unknown) => {
          if (err instanceof HttpErrorResponse) {
            if (err.status === 401) {
              this.errorMessage.set('Credenciales inválidas. Verifica tus datos.');
              return;
            }
            if (err.status === 0) {
              this.errorMessage.set(
                'No se pudo conectar con el servidor. Intenta nuevamente.',
              );
              return;
            }
          }
          this.errorMessage.set('Ocurrió un error al iniciar sesión. Intenta nuevamente.');
        },
      });
  }
}
