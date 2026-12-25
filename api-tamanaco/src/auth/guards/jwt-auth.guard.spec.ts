import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { JwtAuthGuard } from './jwt-auth.guard';
import { AuthService } from '../services/auth.service';
import type { AuthUserDto } from '../interfaces/auth.interfaces';

describe('JwtAuthGuard (SPEC-014)', () => {
  let guard: JwtAuthGuard;
  let reflector: jest.Mocked<Reflector>;
  let jwtService: jest.Mocked<JwtService>;
  let authService: jest.Mocked<AuthService>;

  const createContext = (authHeader?: string) => {
    const request: { headers: { authorization?: string }; user?: AuthUserDto } = {
      headers: { authorization: authHeader },
    };
    const context = {
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as unknown as ExecutionContext;
    return { context, request };
  };

  beforeEach(() => {
    reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(false),
    } as unknown as jest.Mocked<Reflector>;
    jwtService = {
      verifyAsync: jest.fn(),
    } as unknown as jest.Mocked<JwtService>;
    authService = {
      getActiveUserByProfileKey: jest.fn(),
    } as unknown as jest.Mocked<AuthService>;

    guard = new JwtAuthGuard(reflector, jwtService, authService);
  });

  it('allows routes marked with @Public() without token', async () => {
    reflector.getAllAndOverride.mockReturnValue(true);
    const { context } = createContext();

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(jwtService.verifyAsync).not.toHaveBeenCalled();
  });

  it('throws 401 when Authorization header is missing or malformed', async () => {
    const { context } = createContext();
    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);

    const { context: badScheme } = createContext('Basic abc123');
    await expect(guard.canActivate(badScheme)).rejects.toThrow(UnauthorizedException);
  });

  it('throws 401 when JWT verification fails', async () => {
    jwtService.verifyAsync.mockRejectedValue(new Error('expired'));
    const { context } = createContext('Bearer expired.token');

    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
  });

  it('throws 401 when profile no longer exists in DB', async () => {
    jwtService.verifyAsync.mockResolvedValue({ sub: 99 } as never);
    authService.getActiveUserByProfileKey.mockResolvedValue(null);
    const { context } = createContext('Bearer valid.token');

    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
  });

  it('attaches hydrated active user to request.user when valid', async () => {
    const activeUser: AuthUserDto = {
      profileKey: 1,
      email: 'admin@tamanaco.com',
      playerKey: null,
      displayName: 'admin',
      roles: ['ADMIN'],
      permissions: ['backoffice:access', 'players:read'],
      player: null,
    };
    jwtService.verifyAsync.mockResolvedValue({ sub: 1 } as never);
    authService.getActiveUserByProfileKey.mockResolvedValue(activeUser);
    const { context, request } = createContext('Bearer valid.token');

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.user).toEqual(activeUser);
  });
});
