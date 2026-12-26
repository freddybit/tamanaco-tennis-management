import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, RouterStateSnapshot, UrlTree } from '@angular/router';
import { of, firstValueFrom, isObservable } from 'rxjs';
import { AuthService } from '../../features/auth/services/auth.service';
import { authGuard } from './auth.guard';
import { guestGuard } from './guest.guard';
import { permissionGuard } from './permission.guard';
import { playerSelfGuard } from './player-self.guard';

describe('Auth, Guest, Permission & PlayerSelf Guards (SPEC-015 & SPEC-018)', () => {
  let mockAuthService: {
    getToken: ReturnType<typeof vi.fn>;
    ensureSession: ReturnType<typeof vi.fn>;
    canAccessBackoffice: ReturnType<typeof vi.fn>;
    canAccessSelfProfile: ReturnType<typeof vi.fn>;
    clearSession: ReturnType<typeof vi.fn>;
    hasAllPermissions: ReturnType<typeof vi.fn>;
    hasPermission: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockAuthService = {
      getToken: vi.fn(),
      ensureSession: vi.fn(),
      canAccessBackoffice: vi.fn(),
      canAccessSelfProfile: vi.fn().mockReturnValue(false),
      clearSession: vi.fn(),
      hasAllPermissions: vi.fn(),
      hasPermission: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: mockAuthService },
      ],
    });
  });

  it('authGuard redirects unauthenticated users to /auth/login with returnUrl', async () => {
    mockAuthService.ensureSession.mockReturnValue(of(false));
    mockAuthService.canAccessBackoffice.mockReturnValue(false);

    const state = { url: '/backoffice/players' } as RouterStateSnapshot;
    const raw = TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, state),
    );
    const result = isObservable(raw) ? await firstValueFrom(raw) : raw;

    expect(result instanceof UrlTree).toBe(true);
    expect((result as UrlTree).toString()).toBe(
      '/auth/login?returnUrl=%2Fbackoffice%2Fplayers',
    );
  });

  it('authGuard redirects authenticated PLAYER to /my-profile without clearing session', async () => {
    mockAuthService.ensureSession.mockReturnValue(of(true));
    mockAuthService.canAccessBackoffice.mockReturnValue(false);
    mockAuthService.canAccessSelfProfile.mockReturnValue(true);

    const state = { url: '/backoffice/finances' } as RouterStateSnapshot;
    const raw = TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, state),
    );
    const result = isObservable(raw) ? await firstValueFrom(raw) : raw;

    expect(result instanceof UrlTree).toBe(true);
    expect((result as UrlTree).toString()).toBe('/my-profile');
    expect(mockAuthService.clearSession).not.toHaveBeenCalled();
  });

  it('authGuard allows users with valid session and backoffice:access', async () => {
    mockAuthService.ensureSession.mockReturnValue(of(true));
    mockAuthService.canAccessBackoffice.mockReturnValue(true);

    const state = { url: '/backoffice/players' } as RouterStateSnapshot;
    const raw = TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, state),
    );
    const result = isObservable(raw) ? await firstValueFrom(raw) : raw;

    expect(result).toBe(true);
  });

  it('playerSelfGuard allows PLAYER with self-profile access and redirects ADMIN to backoffice', async () => {
    mockAuthService.ensureSession.mockReturnValue(of(true));
    mockAuthService.canAccessSelfProfile.mockReturnValue(true);

    const rawPlayer = TestBed.runInInjectionContext(() =>
      playerSelfGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );
    expect(isObservable(rawPlayer) ? await firstValueFrom(rawPlayer) : rawPlayer).toBe(true);

    mockAuthService.canAccessSelfProfile.mockReturnValue(false);
    mockAuthService.canAccessBackoffice.mockReturnValue(true);
    const rawAdmin = TestBed.runInInjectionContext(() =>
      playerSelfGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );
    const adminRes = isObservable(rawAdmin) ? await firstValueFrom(rawAdmin) : rawAdmin;
    expect((adminRes as UrlTree).toString()).toBe('/backoffice/players');
  });

  it('guestGuard redirects authenticated backoffice and self-profile users appropriately', async () => {
    mockAuthService.getToken.mockReturnValue(null);
    const anonResult = TestBed.runInInjectionContext(() =>
      guestGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );
    expect(anonResult).toBe(true);

    mockAuthService.getToken.mockReturnValue('valid.jwt');
    mockAuthService.ensureSession.mockReturnValue(of(true));
    mockAuthService.canAccessBackoffice.mockReturnValue(true);

    const raw = TestBed.runInInjectionContext(() =>
      guestGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );
    const authResult = isObservable(raw) ? await firstValueFrom(raw) : raw;
    expect((authResult as UrlTree).toString()).toBe('/backoffice/players');

    mockAuthService.canAccessBackoffice.mockReturnValue(false);
    mockAuthService.canAccessSelfProfile.mockReturnValue(true);
    const rawSelf = TestBed.runInInjectionContext(() =>
      guestGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );
    const selfResult = isObservable(rawSelf) ? await firstValueFrom(rawSelf) : rawSelf;
    expect((selfResult as UrlTree).toString()).toBe('/my-profile');
  });

  it('permissionGuard blocks navigation when user lacks required route permissions', () => {
    mockAuthService.hasAllPermissions.mockReturnValue(false);
    mockAuthService.hasPermission.mockReturnValue(true);

    const route = { data: { permissions: ['accounts:manage'] } } as unknown as ActivatedRouteSnapshot;
    const result = TestBed.runInInjectionContext(() =>
      permissionGuard(route, {} as RouterStateSnapshot),
    );

    expect(result instanceof UrlTree).toBe(true);
    expect((result as UrlTree).toString()).toBe('/backoffice/players');
  });
});
