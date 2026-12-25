import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard } from './permissions.guard';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import {
  REQUIRED_ANY_PERMISSIONS_KEY,
  REQUIRED_PERMISSIONS_KEY,
} from '../decorators/require-permissions.decorator';

describe('PermissionsGuard (SPEC-014)', () => {
  let guard: PermissionsGuard;
  let reflector: jest.Mocked<Reflector>;

  const createContext = (permissions: string[] = []) =>
    ({
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({
        getRequest: () => ({
          user: { profileKey: 1, permissions },
        }),
      }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    reflector = {
      getAllAndOverride: jest.fn(),
    } as unknown as jest.Mocked<Reflector>;
    guard = new PermissionsGuard(reflector);
  });

  it('allows public routes', () => {
    reflector.getAllAndOverride.mockImplementation((key) => key === IS_PUBLIC_KEY);
    expect(guard.canActivate(createContext())).toBe(true);
  });

  it('allows when user has all required permissions (@RequirePermissions)', () => {
    reflector.getAllAndOverride.mockImplementation((key) =>
      key === REQUIRED_PERMISSIONS_KEY ? ['players:read', 'players:create'] : undefined,
    );
    expect(
      guard.canActivate(createContext(['backoffice:access', 'players:read', 'players:create'])),
    ).toBe(true);
  });

  it('throws 403 when STAFF lacks payments:create or accounts:read', () => {
    reflector.getAllAndOverride.mockImplementation((key) =>
      key === REQUIRED_PERMISSIONS_KEY ? ['payments:create'] : undefined,
    );
    expect(() =>
      guard.canActivate(createContext(['backoffice:access', 'payments:read', 'players:read'])),
    ).toThrow(ForbiddenException);
  });

  it('allows when user matches any permission in @RequireAnyPermission', () => {
    reflector.getAllAndOverride.mockImplementation((key) =>
      key === REQUIRED_ANY_PERMISSIONS_KEY ? ['players:read', 'players:read_self'] : undefined,
    );
    expect(guard.canActivate(createContext(['players:read_self']))).toBe(true);
  });

  it('throws 403 when user has none of the @RequireAnyPermission slugs', () => {
    reflector.getAllAndOverride.mockImplementation((key) =>
      key === REQUIRED_ANY_PERMISSIONS_KEY ? ['players:read', 'players:read_self'] : undefined,
    );
    expect(() => guard.canActivate(createContext(['tournaments:read']))).toThrow(ForbiddenException);
  });
});
