import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { TournamentsService } from './tournaments.service';
import { TournamentRepository } from '../repositories/tournament.repository';
import { Tournament } from '../entities/tournament.entity';
import { Match } from '../entities/match.entity';

describe('TournamentsService (SPEC-019)', () => {
  let service: TournamentsService;
  let repo: jest.Mocked<TournamentRepository>;
  let matchRepo: jest.Mocked<Repository<Match>>;

  const baseTournament = (overrides: Partial<Tournament> = {}): Tournament =>
    new Tournament({
      tourKey: 1,
      tourName: 'Copa Tamanaco',
      tourDescription: 'Torneo anual',
      startDate: new Date('2026-12-20T00:00:00Z'),
      endDate: new Date('2026-12-28T00:00:00Z'),
      status: 'DRAFT',
      modality: 'DOUBLES',
      defaultFee: 50,
      tennisCategory_catKey: 2,
      participations: [],
      TournamentStages: [],
      ...overrides,
    });

  beforeEach(() => {
    repo = {
      create: jest.fn(),
      findById: jest.fn(),
      findAll: jest.fn(),
      save: jest.fn(),
      remove: jest.fn(),
    } as unknown as jest.Mocked<TournamentRepository>;

    matchRepo = {
      find: jest.fn().mockResolvedValue([]),
    } as unknown as jest.Mocked<Repository<Match>>;

    service = new TournamentsService(repo, matchRepo);
  });

  it('rejects endDate before startDate with 400 BadRequest', async () => {
    await expect(
      service.create({
        tourName: 'Inválido',
        modality: 'SINGLES',
        categoryKey: 1,
        startDate: new Date('2026-12-28T00:00:00Z'),
        endDate: new Date('2026-12-20T00:00:00Z'),
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('creates and returns a validated tournament detail', async () => {
    const t = baseTournament();
    repo.create.mockResolvedValue(t);
    repo.findById.mockResolvedValue(t);

    const created = await service.create({
      tourName: 'Copa Tamanaco',
      modality: 'DOUBLES',
      categoryKey: 2,
      defaultFee: 50,
      startDate: new Date('2026-12-20T00:00:00Z'),
      endDate: new Date('2026-12-28T00:00:00Z'),
    });

    expect(created.tourKey).toBe(1);
    expect(created.status).toBe('DRAFT');
    expect(created.modality).toBe('DOUBLES');
  });

  it('prevents changing modality when tournament already has participations', async () => {
    repo.findById.mockResolvedValue(
      baseTournament({ participations: [{ partKey: 10 } as any] }),
    );
    await expect(service.update(1, { modality: 'SINGLES' })).rejects.toThrow(
      ConflictException,
    );
  });

  it('throws 404 when finding or deleting a missing tournament', async () => {
    repo.findById.mockResolvedValue(null);
    await expect(service.findOne(999)).rejects.toThrow(NotFoundException);
    await expect(service.remove(999)).rejects.toThrow(NotFoundException);
  });

  it('blocks deletion with 409 if tournament has played matches', async () => {
    repo.findById.mockResolvedValue(baseTournament());
    matchRepo.find.mockResolvedValue([
      {
        matchKey: 5,
        recordStatusMatches: [
          {
            recordStatusMatchKey: 1,
            dateRecordStatusMatch: new Date(),
            matchStatus: { statusName: 'COMPLETED' },
          },
        ],
      } as any,
    ]);
    await expect(service.remove(1)).rejects.toThrow(ConflictException);
  });
});
