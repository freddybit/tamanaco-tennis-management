import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';
import { AuthRepository } from '../repositories/auth.repository';
import { Profile } from '../../shared/entities/profile.entity';

describe('AuthService (SPEC-013)', () => {
  let service: AuthService;
  let authRepository: jest.Mocked<AuthRepository>;
  let jwtService: jest.Mocked<JwtService>;
  let configService: jest.Mocked<ConfigService>;

  const buildProfile = (overrides: Partial<Profile> = {}): Profile =>
    ({
      profileKey: 1,
      hashPassword: bcrypt.hashSync('Secret123!', 4),
      profileCreationDate: new Date('2026-12-25T00:00:00Z'),
      email_emailKey: 10,
      player_profileKey: null,
      email: { emailKey: 10, address: 'admin@tamanaco.com', Player_profileKey: null },
      player: null,
      profileRoles: [
        {
          profileRoleKey: 1,
          profile_profileKey: 1,
          role_roleKey: 1,
          role: {
            roleKey: 1,
            roleName: 'ADMIN',
            roleDescription: 'Admin',
            rolePermissions: [
              {
                rolePermissionKey: 1,
                role_roleKey: 1,
                permission_permissionKey: 1,
                permission: {
                  permissionKey: 1,
                  module: 'backoffice',
                  slug: 'backoffice:access',
                  description: 'Access',
                },
              },
              {
                rolePermissionKey: 2,
                role_roleKey: 1,
                permission_permissionKey: 2,
                permission: {
                  permissionKey: 2,
                  module: 'players',
                  slug: 'players:read',
                  description: 'Read players',
                },
              },
            ],
          },
        },
      ],
      ...overrides,
    }) as Profile;

  beforeEach(() => {
    authRepository = {
      findProfileById: jest.fn(),
      findProfileByEmail: jest.fn(),
      findProfilesByDocNumber: jest.fn(),
      findAllProfiles: jest.fn(),
      findRoleByName: jest.fn(),
      findRolesByNames: jest.fn(),
      findAllRolesWithPermissions: jest.fn(),
      countProfilesWithRole: jest.fn(),
    } as unknown as jest.Mocked<AuthRepository>;

    jwtService = {
      signAsync: jest.fn().mockResolvedValue('signed.jwt.token'),
    } as unknown as jest.Mocked<JwtService>;

    configService = {
      get: jest.fn((key: string) => (key === 'JWT_EXPIRES_IN' ? '8h' : undefined)),
    } as unknown as jest.Mocked<ConfigService>;

    service = new AuthService(authRepository, jwtService, configService);
  });

  it('authenticates an ADMIN by email (case-insensitive) without exposing hashPassword', async () => {
    const profile = buildProfile();
    authRepository.findProfileByEmail.mockResolvedValue(profile);

    const res = await service.login({
      identifier: '  ADMIN@Tamanaco.com ',
      password: 'Secret123!',
    });

    expect(authRepository.findProfileByEmail).toHaveBeenCalledWith('admin@tamanaco.com');
    expect(res.accessToken).toBe('signed.jwt.token');
    expect(res.expiresIn).toBe('8h');
    expect(res.user).toEqual({
      profileKey: 1,
      email: 'admin@tamanaco.com',
      playerKey: null,
      displayName: 'admin',
      roles: ['ADMIN'],
      permissions: ['backoffice:access', 'players:read'],
      player: null,
    });
    expect((res.user as unknown as Record<string, unknown>).hashPassword).toBeUndefined();
  });

  it('authenticates a PLAYER by identity document number', async () => {
    const playerProfile = buildProfile({
      profileKey: 2,
      player_profileKey: 42,
      email: { emailKey: 20, address: 'juan@tamanaco.com', Player_profileKey: 42 } as Profile['email'],
      player: {
        profileKey: 42,
        firstName: 'Juan',
        firstLastname: 'Perez',
      } as Profile['player'],
      profileRoles: [
        {
          profileRoleKey: 2,
          profile_profileKey: 2,
          role_roleKey: 3,
          role: {
            roleKey: 3,
            roleName: 'PLAYER',
            roleDescription: 'Player',
            rolePermissions: [
              {
                rolePermissionKey: 3,
                role_roleKey: 3,
                permission_permissionKey: 3,
                permission: {
                  permissionKey: 3,
                  module: 'players',
                  slug: 'players:read_self',
                  description: 'Self read',
                },
              },
            ],
          },
        },
      ] as Profile['profileRoles'],
    });
    authRepository.findProfilesByDocNumber.mockResolvedValue([playerProfile]);

    const res = await service.login({
      identifier: '28123456',
      password: 'Secret123!',
    });

    expect(authRepository.findProfilesByDocNumber).toHaveBeenCalledWith('28123456');
    expect(res.user.playerKey).toBe(42);
    expect(res.user.displayName).toBe('Juan Perez');
    expect(res.user.roles).toEqual(['PLAYER']);
    expect(res.user.permissions).toEqual(['players:read_self']);
  });

  it('rejects with 401 when password is wrong', async () => {
    authRepository.findProfileByEmail.mockResolvedValue(buildProfile());

    await expect(
      service.login({ identifier: 'admin@tamanaco.com', password: 'WrongPassword' }),
    ).rejects.toThrow(new UnauthorizedException('Credenciales inválidas'));
  });

  it('rejects with 401 when document number matches multiple profiles (ambiguity guard)', async () => {
    authRepository.findProfilesByDocNumber.mockResolvedValue([
      buildProfile({ profileKey: 2 }),
      buildProfile({ profileKey: 3 }),
    ]);

    await expect(
      service.login({ identifier: '12345678', password: 'Secret123!' }),
    ).rejects.toThrow(new UnauthorizedException('Credenciales inválidas'));
  });

  it('rejects with 401 when no profile exists for identifier', async () => {
    authRepository.findProfileByEmail.mockResolvedValue(null);

    await expect(
      service.login({ identifier: 'nobody@tamanaco.com', password: 'Secret123!' }),
    ).rejects.toThrow(new UnauthorizedException('Credenciales inválidas'));
  });

  it('returns fresh profile on getMe and throws 401 if profile was deleted', async () => {
    authRepository.findProfileById.mockResolvedValueOnce(buildProfile());
    const user = await service.getMe(1);
    expect(user.profileKey).toBe(1);
    expect(user.roles).toEqual(['ADMIN']);

    authRepository.findProfileById.mockResolvedValueOnce(null);
    await expect(service.getMe(999)).rejects.toThrow(UnauthorizedException);
  });
});
