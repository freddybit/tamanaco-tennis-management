import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { AuthBootstrapService } from './auth-bootstrap.service';
import { AuthService } from './auth.service';
import { Email } from '../../shared/entities/email.entity';
import { Profile } from '../../shared/entities/profile.entity';
import { ProfileRole } from '../../shared/entities/profile-role.entity';
import { Role } from '../../shared/entities/role.entity';

describe('AuthBootstrapService (SPEC-013)', () => {
  const createMockQueryRunner = (repos: Map<unknown, Record<string, jest.Mock>>) => ({
    connect: jest.fn(),
    startTransaction: jest.fn(),
    commitTransaction: jest.fn(),
    rollbackTransaction: jest.fn(),
    release: jest.fn(),
    manager: {
      getRepository: jest.fn((entity: unknown) => repos.get(entity)),
    },
  });

  it('skips bootstrap gracefully when ADMIN_EMAIL or ADMIN_PASSWORD is missing', async () => {
    const configService = { get: jest.fn(() => undefined) } as unknown as ConfigService;
    const dataSource = { createQueryRunner: jest.fn() } as unknown as DataSource;
    const authService = { hashPassword: jest.fn() } as unknown as AuthService;

    const service = new AuthBootstrapService(configService, dataSource, authService);
    await service.ensureInitialAdmin();

    expect(dataSource.createQueryRunner).not.toHaveBeenCalled();
  });

  it('creates Email, Profile (hashed) and ProfileRole(ADMIN) idempotently when absent', async () => {
    const emailQb = {
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(null),
    };
    const roleRepo = {
      findOne: jest.fn().mockResolvedValue({ roleKey: 1, roleName: 'ADMIN' }),
    };
    const emailRepo = {
      createQueryBuilder: jest.fn(() => emailQb),
      create: jest.fn((v) => v),
      save: jest.fn().mockResolvedValue({ emailKey: 10, address: 'admin@tamanaco.com', Player_profileKey: null }),
    };
    const profileRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((v) => v),
      save: jest.fn().mockResolvedValue({ profileKey: 5, email_emailKey: 10, player_profileKey: null }),
    };
    const profileRoleRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((v) => v),
      save: jest.fn().mockResolvedValue({ profileRoleKey: 1, profile_profileKey: 5, role_roleKey: 1 }),
    };

    const repos = new Map<unknown, Record<string, jest.Mock>>([
      [Role, roleRepo],
      [Email, emailRepo],
      [Profile, profileRepo],
      [ProfileRole, profileRoleRepo],
    ]);
    const qr = createMockQueryRunner(repos);

    const configService = {
      get: jest.fn((key: string) =>
        key === 'ADMIN_EMAIL' ? 'Admin@Tamanaco.com' : key === 'ADMIN_PASSWORD' ? 'AdminPass123!' : undefined,
      ),
    } as unknown as ConfigService;
    const dataSource = { createQueryRunner: jest.fn(() => qr) } as unknown as DataSource;
    const authService = {
      hashPassword: jest.fn().mockResolvedValue('$2a$10$hashedpassword'),
    } as unknown as AuthService;

    const service = new AuthBootstrapService(configService, dataSource, authService);
    await service.ensureInitialAdmin();

    expect(authService.hashPassword).toHaveBeenCalledWith('AdminPass123!');
    expect(emailRepo.save).toHaveBeenCalledWith({
      address: 'admin@tamanaco.com',
      Player_profileKey: null,
    });
    expect(profileRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        hashPassword: '$2a$10$hashedpassword',
        email_emailKey: 10,
        player_profileKey: null,
      }),
    );
    expect(profileRoleRepo.save).toHaveBeenCalledWith({
      profile_profileKey: 5,
      role_roleKey: 1,
    });
    expect(qr.commitTransaction).toHaveBeenCalledTimes(1);
    expect(qr.release).toHaveBeenCalledTimes(1);
  });

  it('does not recreate Profile or overwrite password on subsequent runs', async () => {
    const emailQb = {
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue({ emailKey: 10, address: 'admin@tamanaco.com' }),
    };
    const repos = new Map<unknown, Record<string, jest.Mock>>([
      [Role, { findOne: jest.fn().mockResolvedValue({ roleKey: 1, roleName: 'ADMIN' }) }],
      [Email, { createQueryBuilder: jest.fn(() => emailQb), create: jest.fn(), save: jest.fn() }],
      [Profile, { findOne: jest.fn().mockResolvedValue({ profileKey: 5 }), create: jest.fn(), save: jest.fn() }],
      [ProfileRole, { findOne: jest.fn().mockResolvedValue({ profileRoleKey: 1 }), create: jest.fn(), save: jest.fn() }],
    ]);
    const qr = createMockQueryRunner(repos);

    const configService = {
      get: jest.fn((key: string) =>
        key === 'ADMIN_EMAIL' ? 'admin@tamanaco.com' : key === 'ADMIN_PASSWORD' ? 'AdminPass123!' : undefined,
      ),
    } as unknown as ConfigService;
    const dataSource = { createQueryRunner: jest.fn(() => qr) } as unknown as DataSource;
    const authService = { hashPassword: jest.fn() } as unknown as AuthService;

    const service = new AuthBootstrapService(configService, dataSource, authService);
    await service.ensureInitialAdmin();

    expect(authService.hashPassword).not.toHaveBeenCalled();
    expect(repos.get(Profile)!.save).not.toHaveBeenCalled();
    expect(repos.get(ProfileRole)!.save).not.toHaveBeenCalled();
    expect(qr.commitTransaction).toHaveBeenCalledTimes(1);
  });
});
