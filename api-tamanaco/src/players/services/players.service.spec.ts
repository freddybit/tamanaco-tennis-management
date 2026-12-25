import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, QueryFailedError } from 'typeorm';
import { PlayersService } from './players.service';
import { PlayerRepository } from '../repositories/player.repository';
import { IdentityDocumentService } from '../../shared/services/identity-document.service';
import { EmailService } from '../../shared/services/email.service';
import { PhoneService } from '../../shared/services/phone.service';
import { StatsService } from '../../shared/services/stats.service';
import { Player } from '../entities/player.entity';
import { PlayerTennisCategory } from '../../tennis-categories/entities/player-tennis-category.entity';
import { Account } from '../../payments/entities/account.entity';
import { Status } from '../../shared/entities/status.entity';
import { PlayerStatus } from '../../shared/entities/player-status.entity';
import { PlayerClub } from '../../shared/entities/player-club.entity';

describe('PlayersService (SPEC-001 to SPEC-006)', () => {
  let service: PlayersService;
  let playerRepository: jest.Mocked<PlayerRepository>;
  let identityDocumentService: jest.Mocked<IdentityDocumentService>;
  let emailService: jest.Mocked<EmailService>;
  let phoneService: jest.Mocked<PhoneService>;
  let statsService: jest.Mocked<StatsService>;
  let queryRunner: {
    connect: jest.Mock;
    startTransaction: jest.Mock;
    commitTransaction: jest.Mock;
    rollbackTransaction: jest.Mock;
    release: jest.Mock;
    manager: {
      save: jest.Mock;
      findOne: jest.Mock;
      find: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
  };
  let dataSource: jest.Mocked<DataSource>;

  beforeEach(() => {
    queryRunner = {
      connect: jest.fn().mockResolvedValue(undefined),
      startTransaction: jest.fn().mockResolvedValue(undefined),
      commitTransaction: jest.fn().mockResolvedValue(undefined),
      rollbackTransaction: jest.fn().mockResolvedValue(undefined),
      release: jest.fn().mockResolvedValue(undefined),
      manager: {
        save: jest.fn().mockImplementation(async (entity, data) => {
          if (entity === Player) {
            return { ...data, profileKey: 42 };
          }
          return data;
        }),
        findOne: jest.fn().mockImplementation(async (entity) => {
          if (entity === Status) {
            return { statusKey: 1, statusName: 'Al día' };
          }
          return null;
        }),
        find: jest.fn().mockResolvedValue([]),
        update: jest.fn().mockResolvedValue({ affected: 1 }),
        delete: jest.fn().mockResolvedValue({ affected: 1 }),
      },
    };

    dataSource = {
      createQueryRunner: jest.fn().mockReturnValue(queryRunner),
    } as unknown as jest.Mocked<DataSource>;

    playerRepository = {
      create: jest.fn(),
      findById: jest.fn(),
      findAll: jest.fn(),
      findAllWithRelations: jest.fn(),
      update: jest.fn(),
      deleteById: jest.fn(),
    } as unknown as jest.Mocked<PlayerRepository>;

    identityDocumentService = {
      createWithRunner: jest.fn().mockResolvedValue({}),
    } as unknown as jest.Mocked<IdentityDocumentService>;

    emailService = {
      createWithRunner: jest.fn().mockResolvedValue({}),
    } as unknown as jest.Mocked<EmailService>;

    phoneService = {
      createWithRunner: jest.fn().mockResolvedValue({}),
    } as unknown as jest.Mocked<PhoneService>;

    statsService = {
      createWithRunner: jest.fn().mockResolvedValue({}),
    } as unknown as jest.Mocked<StatsService>;

    service = new PlayersService(
      playerRepository,
      identityDocumentService,
      emailService,
      phoneService,
      statsService,
      dataSource,
    );
  });

  it('SPEC-001 & SPEC-002: creates Player with deduplicated PlayerTennisCategory (rankingPosition=0, lastUpdate), Account and initial PlayerStatus', async () => {
    const result = await service.create({
      firstName: 'Carlos',
      firstLastname: 'Mendoza',
      sex: 'M',
      place_placeKey: 2,
      tennisCategoriesKeys: [3, 3, 5],
      clubsKeys: [1, 1],
      emails: [{ address: 'carlos@tamanaco.com' }],
    });

    expect(result.profileKey).toBe(42);
    expect(queryRunner.commitTransaction).toHaveBeenCalledTimes(1);

    const categorySaves = queryRunner.manager.save.mock.calls.filter(
      ([entity]) => entity === PlayerTennisCategory,
    );
    expect(categorySaves).toHaveLength(2);
    expect(categorySaves[0][1]).toMatchObject({
      player_profileKey: 42,
      tennisCategory_catKey: 3,
      rankingPosition: 0,
    });
    expect(categorySaves[0][1].lastUpdate).toBeInstanceOf(Date);

    const clubSaves = queryRunner.manager.save.mock.calls.filter(
      ([entity]) => entity === PlayerClub,
    );
    expect(clubSaves).toHaveLength(1);

    const accountSaves = queryRunner.manager.save.mock.calls.filter(
      ([entity]) => entity === Account,
    );
    expect(accountSaves).toHaveLength(1);
    expect(accountSaves[0][1]).toMatchObject({
      accountNumber: 100042,
      statusAccount: 'ACTIVE',
      balance: 0,
      currency: 'USD',
      player_profileKey: 42,
    });

    const statusSaves = queryRunner.manager.save.mock.calls.filter(
      ([entity]) => entity === PlayerStatus,
    );
    expect(statusSaves).toHaveLength(1);
    expect(statusSaves[0][1]).toMatchObject({
      Player_profileKey: 42,
      Status_statusKey: 1,
    });
  });

  it('SPEC-003: maps PostgreSQL unique violation (23505) on email to 409 Conflict and rolls back', async () => {
    emailService.createWithRunner.mockRejectedValueOnce(
      new QueryFailedError('INSERT INTO email ...', [], {
        code: '23505',
        constraint: 'email_address_uq',
      } as unknown as Error),
    );

    await expect(
      service.create({
        firstName: 'Ana',
        firstLastname: 'Perez',
        sex: 'F',
        place_placeKey: 2,
        emails: [{ address: 'dup@tamanaco.com' }],
      }),
    ).rejects.toThrow(ConflictException);

    expect(queryRunner.rollbackTransaction).toHaveBeenCalledTimes(1);
    expect(queryRunner.release).toHaveBeenCalledTimes(1);
  });

  it('SPEC-003: maps PostgreSQL foreign key violation (23503) to 400 BadRequest', async () => {
    queryRunner.manager.save.mockRejectedValueOnce(
      new QueryFailedError('INSERT INTO player ...', [], {
        code: '23503',
        detail: 'Key (place_placekey)=(9999) is not present in table "place".',
      } as unknown as Error),
    );

    await expect(
      service.create({
        firstName: 'Ana',
        firstLastname: 'Perez',
        sex: 'F',
        place_placeKey: 9999,
      }),
    ).rejects.toThrow(BadRequestException);

    expect(queryRunner.rollbackTransaction).toHaveBeenCalledTimes(1);
  });

  it('SPEC-004: updates scalar fields including sex and syncs relations returning updated player', async () => {
    const existing = { profileKey: 42, firstName: 'Carlos', sex: 'M' } as Player;
    const updated = { profileKey: 42, firstName: 'Carlos', sex: 'F' } as Player;
    playerRepository.findById
      .mockResolvedValueOnce(existing)
      .mockResolvedValueOnce(updated);

    const res = await service.update(42, {
      sex: 'F',
      clubsKeys: [7],
      tennisCategoriesKeys: [9],
    });

    expect(queryRunner.manager.update).toHaveBeenCalledWith(
      Player,
      { profileKey: 42 },
      { sex: 'F' },
    );
    expect(queryRunner.commitTransaction).toHaveBeenCalledTimes(1);
    expect(res).toEqual(updated);
  });

  it('SPEC-002: rolls back when initial status "Al día" seed is missing', async () => {
    queryRunner.manager.findOne.mockResolvedValue(null);

    await expect(
      service.create({
        firstName: 'Luis',
        firstLastname: 'Gomez',
        sex: 'M',
        place_placeKey: 2,
      }),
    ).rejects.toThrow('No se encontró el estado inicial "Al día"');

    expect(queryRunner.rollbackTransaction).toHaveBeenCalledTimes(1);
    expect(queryRunner.commitTransaction).not.toHaveBeenCalled();
  });

  it('SPEC-004: throws NotFoundException when updating non-existent player', async () => {
    playerRepository.findById.mockRejectedValueOnce(new NotFoundException('Not found'));

    await expect(service.update(999999, { sex: 'F' })).rejects.toThrow(NotFoundException);
    expect(dataSource.createQueryRunner).not.toHaveBeenCalled();
  });

  it('SPEC-004: preserves existing rankingPosition and adds only new categories on update', async () => {
    const existing = { profileKey: 42, firstName: 'Carlos', sex: 'M' } as Player;
    const updated = { profileKey: 42, firstName: 'Carlos', sex: 'M' } as Player;
    playerRepository.findById
      .mockResolvedValueOnce(existing)
      .mockResolvedValueOnce(updated);

    queryRunner.manager.find.mockResolvedValueOnce([
      { plaTenCatKey: 10, player_profileKey: 42, tennisCategory_catKey: 3, rankingPosition: 15 },
      { plaTenCatKey: 11, player_profileKey: 42, tennisCategory_catKey: 4, rankingPosition: 8 },
    ]);

    await service.update(42, { tennisCategoriesKeys: [3, 9] });

    // Removed category 4 (plaTenCatKey: 11), kept category 3 (rankingPosition: 15 untouched), added category 9
    expect(queryRunner.manager.delete).toHaveBeenCalledWith(PlayerTennisCategory, {
      plaTenCatKey: 11,
    });
    const addedCatCalls = queryRunner.manager.save.mock.calls.filter(
      ([entity]) => entity === PlayerTennisCategory,
    );
    expect(addedCatCalls).toHaveLength(1);
    expect(addedCatCalls[0][1]).toMatchObject({
      player_profileKey: 42,
      tennisCategory_catKey: 9,
      rankingPosition: 0,
    });
  });

  it('SPEC-004: rejects null on NOT NULL scalar fields in update with 400 BadRequest', async () => {
    playerRepository.findById.mockResolvedValueOnce({ profileKey: 42 } as Player);

    await expect(
      service.update(42, { firstName: null as unknown as string }),
    ).rejects.toThrow(BadRequestException);

    expect(queryRunner.rollbackTransaction).toHaveBeenCalledTimes(1);
  });

  it('SPEC-005: throws NotFoundException (404) when deleting non-existent player', async () => {
    playerRepository.deleteById.mockResolvedValueOnce({ raw: [], affected: 0 });
    await expect(service.deleteById(9999)).rejects.toThrow(NotFoundException);
  });

  it('SPEC-005: returns deleted confirmation when player exists', async () => {
    playerRepository.deleteById.mockResolvedValueOnce({ raw: [], affected: 1 });
    await expect(service.deleteById(42)).resolves.toEqual({
      deleted: true,
      profileKey: 42,
    });
  });
});
