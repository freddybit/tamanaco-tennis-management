import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, finalize, map, Observable, of, shareReplay, tap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import type { AuthUser, LoginRequest, LoginResponse } from '../../../shared/models/auth.model';

export const AUTH_TOKEN_KEY = 'tamanaco_access_token';
export const BACKOFFICE_ACCESS_PERMISSION = 'backoffice:access';
export const SELF_PROFILE_PERMISSIONS = ['players:read_self', 'payments:read_self'] as const;

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);

  private readonly _currentUser = signal<AuthUser | null>(null);
  private pendingSession$: Observable<boolean> | null = null;

  readonly currentUser = this._currentUser.asReadonly();
  readonly isAuthenticated = computed(() => this._currentUser() !== null);
  readonly roles = computed(() => this._currentUser()?.roles ?? []);
  readonly permissions = computed(() => this._currentUser()?.permissions ?? []);
  readonly canAccessBackoffice = computed(() =>
    this.permissions().includes(BACKOFFICE_ACCESS_PERMISSION),
  );
  readonly canAccessSelfProfile = computed(() => {
    const user = this._currentUser();
    if (!user || user.playerKey == null) return false;
    return SELF_PROFILE_PERMISSIONS.some((slug) => user.permissions.includes(slug));
  });
  readonly displayName = computed(
    () => this._currentUser()?.displayName || this._currentUser()?.email || 'Usuario',
  );
  readonly primaryRole = computed(() => {
    const userRoles = this.roles();
    if (userRoles.includes('ADMIN')) return 'Administrador';
    if (userRoles.includes('STAFF')) return 'Staff';
    if (userRoles.includes('PLAYER')) return 'Jugador';
    return userRoles[0] ?? 'Sin rol';
  });

  getToken(): string | null {
    if (!isPlatformBrowser(this.platformId)) {
      return null;
    }
    try {
      return window.localStorage.getItem(AUTH_TOKEN_KEY);
    } catch {
      return null;
    }
  }

  private setToken(token: string): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    try {
      window.localStorage.setItem(AUTH_TOKEN_KEY, token);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }

  private removeToken(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    try {
      window.localStorage.removeItem(AUTH_TOKEN_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  hasPermission(slug: string): boolean {
    return this.permissions().includes(slug);
  }

  hasAllPermissions(slugs: string[]): boolean {
    const current = this.permissions();
    return slugs.every((slug) => current.includes(slug));
  }

  hasRole(roleName: string): boolean {
    return this.roles().includes(roleName);
  }

  login(payload: LoginRequest): Observable<LoginResponse> {
    return this.http
      .post<LoginResponse>(`${environment.apiUrl}/auth/login`, payload)
      .pipe(
        tap((response) => {
          const hasBackofficeAccess = response.user.permissions.includes(
            BACKOFFICE_ACCESS_PERMISSION,
          );
          const hasSelfProfileAccess =
            response.user.playerKey != null &&
            SELF_PROFILE_PERMISSIONS.some((slug) => response.user.permissions.includes(slug));

          if (hasBackofficeAccess || hasSelfProfileAccess) {
            this.setToken(response.accessToken);
            this._currentUser.set(response.user);
          } else {
            this.clearSession();
          }
        }),
      );
  }

  ensureSession(): Observable<boolean> {
    if (this._currentUser() !== null) {
      return of(true);
    }

    const token = this.getToken();
    if (!token) {
      return of(false);
    }

    if (this.pendingSession$) {
      return this.pendingSession$;
    }

    this.pendingSession$ = this.http
      .get<AuthUser>(`${environment.apiUrl}/auth/me`)
      .pipe(
        tap((user) => this._currentUser.set(user)),
        map(() => true),
        catchError(() => {
          this.clearSession();
          return of(false);
        }),
        finalize(() => {
          this.pendingSession$ = null;
        }),
        shareReplay(1),
      );

    return this.pendingSession$;
  }

  clearSession(): void {
    this.removeToken();
    this._currentUser.set(null);
  }

  logout(): void {
    this.clearSession();
    void this.router.navigate(['/auth/login']);
  }
}
