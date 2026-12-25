import { NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { PlayerRepository } from './player.repository';
import { Player } from '../entities/player.entity';

describe('PlayerRepository (SPEC-005 & SPEC-006)', () => {
  let repository: PlayerRepository;
  let typeOrmRepo: jest.Mocked<Repository<Player>>;

  beforeEach(() => {
    typeOrmRepo = {
      create: jest.fn(),
      save: jest.fn(),
      findOne: jest.fn(),
      find: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    } as unknown as jest.Mocked<Repository<Player>>;

    repository = new PlayerRepository(typeOrmRepo);
  });

  it('SPEC-006: findAllWithRelations loads playerStatus.status and account', async () => {
    typeOrmRepo.find.mockResolvedValueOnce([]);
    await repository.findAllWithRelations();

    expect(typeOrmRepo.find).toHaveBeenCalledWith(
      expect.objectContaining({
        relations: expect.objectContaining({
          account: true,
          playerStatus: { status: true },
          identityDocument: true,
          emails: true,
          phones: true,
          playerClubs: { club: true },
          playerTennisCategories: { tennisCategory: true },
        }),
      }),
    );
  });

  it('SPEC-006: findById loads account, place hierarchy and tennisCategory.ranking', async () => {
    const fakePlayer = { profileKey: 7, firstName: 'Ana' } as Player;
    typeOrmRepo.findOne.mockResolvedValueOnce(fakePlayer);

    const result = await repository.findById(7);
    expect(result).toEqual(fakePlayer);
    expect(typeOrmRepo.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { profileKey: 7 },
        relations: expect.objectContaining({
          account: true,
          place: { place: { place: true } },
          playerTennisCategories: { tennisCategory: { ranking: true } },
          playerStatus: { status: true },
        }),
      }),
    );
  });

  it('SPEC-006: findById throws NotFoundException when player does not exist', async () => {
    typeOrmRepo.findOne.mockResolvedValueOnce(null);
    await expect(repository.findById(999)).rejects.toThrow(NotFoundException);
  });

  it('SPEC-005: deleteById returns DeleteResult directly', async () => {
    typeOrmRepo.delete.mockResolvedValueOnce({ raw: [], affected: 1 });
    const res = await repository.deleteById(7);
    expect(res.affected).toBe(1);
    expect(typeOrmRepo.delete).toHaveBeenCalledWith({ profileKey: 7 });
  });
});
