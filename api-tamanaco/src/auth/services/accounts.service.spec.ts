import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AccountsService } from './accounts.service';
import { AuthRepository } from '../repositories/auth.repository';
import { AuthService } from './auth.service';
import { Email } from '../../shared/entities/email.entity';
import { Player } from '../../players/entities/player.entity';
import { Profile } from '../../shared/entities/profile.entity';
import { ProfileRole } from '../../shared/entities/profile-role.entity';

describe('AccountsService (SPEC-014)', () => {
  let service: AccountsService;
  let authRepository: jest.Mocked<AuthRepository>;
  let authService: jest.Mocked<AuthService>;
  let dataSource: { createQueryRunner: jest.Mock };

  const makeQueryRunner = (repos: Map<unknown, Record<string, jest.Mock>>) => ({
    connect: jest.fn(),
    startTransaction: jest.fn(),
    commitTransaction: jest.fn(),
    rollbackTransaction: jest.fn(),
    release: jest.fn(),
    manager: {
      getRepository: jest.fn((entity: unknown) => repos.get(entity)),
    },
  });

  beforeEach(() => {
    authRepository = {
      findAllProfiles: jest.fn(),
      findAllRolesWithPermissions: jest.fn(),
      findRolesByNames: jest.fn(),
      findProfileById: jest.fn(),
      countProfilesWithRole: jest.fn(),
    } as unknown as jest.Mocked<AuthRepository>;

    authService = {
      hashPassword: jest.fn().mockResolvedValue('$2a$10$hashed'),
      toAuthUser: jest.fn((p: Profile) => ({
        profileKey: p.profileKey,
        email: p.email?.address ?? '',
        playerKey: p.player_profileKey ?? null,
        displayName: p.player
          ? `${p.player.firstName} ${p.player.firstLastname}`
          : (p.email?.address ?? '').split('@')[0],
        roles: (p.profileRoles ?? []).map((pr) => pr.role?.roleName).filter(Boolean),
        permissions: [],
        player: p.player
          ? {
              profileKey: p.player.profileKey,
              firstName: p.player.firstName,
              firstLastname: p.player.firstLastname,
            }
          : null,
      })),
    } as unknown as jest.Mocked<AuthService>;

    dataSource = { createQueryRunner: jest.fn() };

    service = new AccountsService(
      authRepository,
      authService,
      dataSource as unknown as DataSource,
    );
  });

  it('creates a STAFF account without Player (Player_profileKey = NULL)', async () => {
    authRepository.findRolesByNames.mockResolvedValue([
      { roleKey: 2, roleName: 'STAFF' } as never,
    ]);

    const emailQb = {
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(null),
    };
    const emailRepo = {
      createQueryBuilder: jest.fn(() => emailQb),
      create: jest.fn((v) => v),
      save: jest.fn().mockResolvedValue({ emailKey: 20, address: 'staff@tamanaco.com', Player_profileKey: null }),
    };
    const profileRepo = {
      create: jest.fn((v) => v),
      save: jest.fn().mockResolvedValue({ profileKey: 7, email_emailKey: 20, player_profileKey: null }),
    };
    const profileRoleRepo = {
      create: jest.fn((v) => v),
      save: jest.fn().mockResolvedValue({ profileRoleKey: 1 }),
    };
    const qr = makeQueryRunner(
      new Map<unknown, Record<string, jest.Mock>>([
        [Email, emailRepo],
        [Player, {}],
        [Profile, profileRepo],
        [ProfileRole, profileRoleRepo],
      ]),
    );
    dataSource.createQueryRunner.mockReturnValue(qr);

    authRepository.findProfileById.mockResolvedValue({
      profileKey: 7,
      profileCreationDate: new Date(),
      player_profileKey: null,
      email: { emailKey: 20, address: 'staff@tamanaco.com' },
      player: null,
      profileRoles: [{ role: { roleName: 'STAFF' } }],
    } as unknown as Profile);

    const created = await service.createProfile({
      email: 'STAFF@tamanaco.com',
      password: 'Password123!',
      roleNames: ['staff'],
    });

    expect(created.profileKey).toBe(7);
    expect(created.playerKey).toBeNull();
    expect(created.roles).toEqual(['STAFF']);
    expect((created as unknown as Record<string, unknown>).hashPassword).toBeUndefined();
    expect(qr.commitTransaction).toHaveBeenCalledTimes(1);
  });

  it('activates a Profile linked to an existing Player reusing their unique Email', async () => {
    authRepository.findRolesByNames.mockResolvedValue([
      { roleKey: 3, roleName: 'PLAYER' } as never,
    ]);

    const playerRepo = {
      findOne: jest.fn().mockResolvedValue({
        profileKey: 10,
        firstName: 'Luis',
        firstLastname: 'Gomez',
        emails: [{ emailKey: 33, address: 'luis@tamanaco.com', Player_profileKey: 10 }],
        profile: null,
      }),
    };
    const profileRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((v) => v),
      save: jest.fn().mockResolvedValue({ profileKey: 8, email_emailKey: 33, player_profileKey: 10 }),
    };
    const profileRoleRepo = {
      create: jest.fn((v) => v),
      save: jest.fn().mockResolvedValue({ profileRoleKey: 2 }),
    };
    const qr = makeQueryRunner(
      new Map<unknown, Record<string, jest.Mock>>([
        [Email, {}],
        [Player, playerRepo],
        [Profile, profileRepo],
        [ProfileRole, profileRoleRepo],
      ]),
    );
    dataSource.createQueryRunner.mockReturnValue(qr);

    authRepository.findProfileById.mockResolvedValue({
      profileKey: 8,
      profileCreationDate: new Date(),
      player_profileKey: 10,
      email: { emailKey: 33, address: 'luis@tamanaco.com' },
      player: { profileKey: 10, firstName: 'Luis', firstLastname: 'Gomez' },
      profileRoles: [{ role: { roleName: 'PLAYER' } }],
    } as unknown as Profile);

    const created = await service.createProfile({
      playerKey: 10,
      password: 'Password123!',
    });

    expect(created.playerKey).toBe(10);
    expect(created.roles).toEqual(['PLAYER']);
    expect(qr.commitTransaction).toHaveBeenCalledTimes(1);
  });

  it('rejects activating a Profile when Player already has one (409 Conflict)', async () => {
    authRepository.findRolesByNames.mockResolvedValue([
      { roleKey: 3, roleName: 'PLAYER' } as never,
    ]);
    const qr = makeQueryRunner(
      new Map<unknown, Record<string, jest.Mock>>([
        [Email, {}],
        [
          Player,
          {
            findOne: jest.fn().mockResolvedValue({
              profileKey: 10,
              profile: { profileKey: 8 },
              emails: [],
            }),
          },
        ],
        [Profile, {}],
        [ProfileRole, {}],
      ]),
    );
    dataSource.createQueryRunner.mockReturnValue(qr);

    await expect(
      service.createProfile({ playerKey: 10, password: 'Password123!' }),
    ).rejects.toThrow(ConflictException);
    expect(qr.rollbackTransaction).toHaveBeenCalledTimes(1);
  });

  it('rejects activating a Profile for non-existent Player (404 Not Found)', async () => {
    authRepository.findRolesByNames.mockResolvedValue([
      { roleKey: 3, roleName: 'PLAYER' } as never,
    ]);
    const qr = makeQueryRunner(
      new Map<unknown, Record<string, jest.Mock>>([
        [Email, {}],
        [Player, { findOne: jest.fn().mockResolvedValue(null) }],
        [Profile, {}],
        [ProfileRole, {}],
      ]),
    );
    dataSource.createQueryRunner.mockReturnValue(qr);

    await expect(
      service.createProfile({ playerKey: 999, password: 'Password123!' }),
    ).rejects.toThrow(NotFoundException);
  });

  it('blocks removing ADMIN role from the last active ADMIN (anti-lockout 400)', async () => {
    authRepository.findProfileById.mockResolvedValue({
      profileKey: 1,
      profileRoles: [{ role: { roleName: 'ADMIN' } }],
    } as unknown as Profile);
    authRepository.findRolesByNames.mockResolvedValue([
      { roleKey: 2, roleName: 'STAFF' } as never,
    ]);
    authRepository.countProfilesWithRole.mockResolvedValue(1);

    await expect(
      service.updateProfileRoles(1, { roleNames: ['STAFF'] }),
    ).rejects.toThrow(BadRequestException);
    expect(dataSource.createQueryRunner).not.toHaveBeenCalled();
  });

  it('replaces profile roles transactionally on updateProfileRoles() happy path', async () => {
    authRepository.findProfileById
      .mockResolvedValueOnce({
        profileKey: 2,
        profileRoles: [{ role: { roleName: 'PLAYER' } }],
      } as unknown as Profile)
      .mockResolvedValueOnce({
        profileKey: 2,
        profileCreationDate: new Date(),
        player_profileKey: null,
        email: { emailKey: 20, address: 'staff@tamanaco.com' },
        player: null,
        profileRoles: [{ role: { roleName: 'STAFF' } }],
      } as unknown as Profile);
    authRepository.findRolesByNames.mockResolvedValue([
      { roleKey: 2, roleName: 'STAFF' } as never,
    ]);

    const profileRoleRepo = {
      delete: jest.fn().mockResolvedValue({ affected: 1 }),
      create: jest.fn((v) => v),
      save: jest.fn().mockResolvedValue({ profileRoleKey: 10 }),
    };
    const qr = makeQueryRunner(new Map<unknown, Record<string, jest.Mock>>([[ProfileRole, profileRoleRepo]]));
    dataSource.createQueryRunner.mockReturnValue(qr);

    const updated = await service.updateProfileRoles(2, { roleNames: ['staff'] });

    expect(profileRoleRepo.delete).toHaveBeenCalledWith({ profile_profileKey: 2 });
    expect(profileRoleRepo.save).toHaveBeenCalledWith({ profile_profileKey: 2, role_roleKey: 2 });
    expect(qr.commitTransaction).toHaveBeenCalledTimes(1);
    expect(updated.roles).toEqual(['STAFF']);
  });
});
