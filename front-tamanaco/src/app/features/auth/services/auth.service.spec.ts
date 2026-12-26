import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { AUTH_TOKEN_KEY, AuthService } from './auth.service';
import { environment } from '../../../../environments/environment';
import type { AuthUser, LoginResponse } from '../../../shared/models/auth.model';

describe('AuthService (SPEC-015 & SPEC-018)', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;
  let router: Router;

  const adminUser: AuthUser = {
    profileKey: 1,
    email: 'admin@tamanaco.com',
    playerKey: null,
    displayName: 'Admin Tamanaco',
    roles: ['ADMIN'],
    permissions: ['backoffice:access', 'players:read', 'accounts:manage'],
    player: null,
  };

  const playerUser: AuthUser = {
    profileKey: 2,
    email: 'jugador@tamanaco.com',
    playerKey: 10,
    displayName: 'Juan Perez',
    roles: ['PLAYER'],
    permissions: ['players:read_self', 'payments:read_self'],
    player: { profileKey: 10, firstName: 'Juan', firstLastname: 'Perez' },
  };

  const restrictedUser: AuthUser = {
    profileKey: 3,
    email: 'sinrol@tamanaco.com',
    playerKey: null,
    displayName: 'Sin Permisos',
    roles: [],
    permissions: [],
    player: null,
  };

  beforeEach(() => {
    window.localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    httpMock.verify();
    window.localStorage.clear();
  });

  it('persists token and sets signals when ADMIN logs in', () => {
    const response: LoginResponse = {
      accessToken: 'jwt-admin-token',
      expiresIn: '8h',
      user: adminUser,
    };

    service.login({ identifier: 'admin@tamanaco.com', password: 'Password123!' }).subscribe();

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/login`);
    expect(req.request.method).toBe('POST');
    req.flush(response);

    expect(window.localStorage.getItem(AUTH_TOKEN_KEY)).toBe('jwt-admin-token');
    expect(service.isAuthenticated()).toBe(true);
    expect(service.canAccessBackoffice()).toBe(true);
    expect(service.primaryRole()).toBe('Administrador');
    expect(service.hasPermission('players:read')).toBe(true);
  });

  it('persists session for PLAYER with self-profile permissions while blocking backoffice access', () => {
    const response: LoginResponse = {
      accessToken: 'jwt-player-token',
      expiresIn: '8h',
      user: playerUser,
    };

    service.login({ identifier: '28123456', password: 'Password123!' }).subscribe();
    httpMock.expectOne(`${environment.apiUrl}/auth/login`).flush(response);

    expect(window.localStorage.getItem(AUTH_TOKEN_KEY)).toBe('jwt-player-token');
    expect(service.isAuthenticated()).toBe(true);
    expect(service.canAccessBackoffice()).toBe(false);
    expect(service.canAccessSelfProfile()).toBe(true);
  });

  it('does NOT persist session when user has neither backoffice nor self-profile permissions', () => {
    const response: LoginResponse = {
      accessToken: 'jwt-empty-token',
      expiresIn: '8h',
      user: restrictedUser,
    };

    service.login({ identifier: 'sinrol@tamanaco.com', password: 'Password123!' }).subscribe();
    httpMock.expectOne(`${environment.apiUrl}/auth/login`).flush(response);

    expect(window.localStorage.getItem(AUTH_TOKEN_KEY)).toBeNull();
    expect(service.isAuthenticated()).toBe(false);
    expect(service.canAccessBackoffice()).toBe(false);
    expect(service.canAccessSelfProfile()).toBe(false);
  });

  it('rehydrates session via GET /auth/me on ensureSession()', () => {
    window.localStorage.setItem(AUTH_TOKEN_KEY, 'stored-token');
    let result = false;

    service.ensureSession().subscribe((ok) => (result = ok));

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/me`);
    expect(req.request.method).toBe('GET');
    req.flush({
      ...adminUser,
      roles: ['STAFF'],
      permissions: ['backoffice:access', 'players:read'],
    });

    expect(result).toBe(true);
    expect(service.primaryRole()).toBe('Staff');
    expect(service.hasPermission('accounts:manage')).toBe(false);
  });

  it('clears token and navigates to /auth/login on logout()', () => {
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    window.localStorage.setItem(AUTH_TOKEN_KEY, 'stored-token');

    service.logout();

    expect(window.localStorage.getItem(AUTH_TOKEN_KEY)).toBeNull();
    expect(service.isAuthenticated()).toBe(false);
    expect(navSpy).toHaveBeenCalledWith(['/auth/login']);
  });
});
