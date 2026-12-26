import { BadRequestException, ConflictException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ParticipationsService } from './participations.service';
import { FinancesLedgerService } from '../../payments/services/finances-ledger.service';
import { Tournament } from '../entities/tournament.entity';
import { Participation } from '../entities/participation.entity';
import { Player } from '../../players/entities/player.entity';
import { PlayerDouble } from '../../players/entities/player-double.entity';
import { Double } from '../../players/entities/double.entity';
import { Account } from '../../payments/entities/account.entity';
import { Charge } from '../../payments/entities/charge.entity';
import { Match } from '../entities/match.entity';
import { splitDoublesFee } from '../utils/tournament-helpers.util';

describe('ParticipationsService (SPEC-019)', () => {
  let service: ParticipationsService;
  let ledgerService: jest.Mocked<FinancesLedgerService>;
  let queryRunner: any;
  let dataSource: DataSource;

  beforeEach(() => {
    ledgerService = {
      lockAccount: jest.fn(),
      applyAvailableCreditToCharge: jest.fn().mockResolvedValue(0),
      recalculateAccountAndPlayerStatus: jest.fn().mockResolvedValue({}),
      reconcileCharge: jest.fn(),
    } as unknown as jest.Mocked<FinancesLedgerService>;

    queryRunner = {
      connect: jest.fn(),
      startTransaction: jest.fn(),
      commitTransaction: jest.fn(),
      rollbackTransaction: jest.fn(),
      release: jest.fn(),
      manager: {
        findOne: jest.fn(),
        find: jest.fn().mockResolvedValue([]),
        create: jest.fn((_e, data) => data),
        save: jest.fn(async (_e, data) => {
          if (Array.isArray(data)) return data;
          if (_e === Double) return { doubleKey: 77, ...data };
          if (_e === Participation) return { partKey: 55, ...data };
          if (_e === Charge) return { chargeKey: Math.floor(Math.random() * 1000) + 1, ...data };
          return data;
        }),
        delete: jest.fn(),
      },
    };

    dataSource = {
      createQueryRunner: jest.fn(() => queryRunner),
      manager: queryRunner.manager,
    } as unknown as DataSource;

    service = new ParticipationsService(dataSource, ledgerService);
  });

  it('splits odd Doubles fees exactly in cents with remainder assigned to Player 1', () => {
    expect(splitDoublesFee(50.01)).toEqual([25.01, 25]);
    expect(splitDoublesFee(40)).toEqual([20, 20]);
  });

  it('registers Singles with auto-charge and emits non-blocking warning for Moroso', async () => {
    const tour = new Tournament({
      tourKey: 1,
      modality: 'SINGLES',
      defaultFee: 40,
      tennisCategory_catKey: 1,
    });
    const player = new Player({
      profileKey: 10,
      firstName: 'Carlos',
      firstLastname: 'Mendoza',
      playerStatus: [
        {
          playerStatusKey: 1,
          playerStatusDate: new Date(),
          status: { statusName: 'Moroso' },
        } as any,
      ],
    });
    const account = new Account({ accountKey: 2, player_profileKey: 10, balance: -20 });

    queryRunner.manager.findOne.mockImplementation(async (entity: any) => {
      if (entity === Tournament) return tour;
      if (entity === Player) return player;
      if (entity === Participation) return null;
      if (entity === Account) return account;
      return null;
    });
    // Override last findOne call for loadParticipationDetail
    let participationCalls = 0;
    queryRunner.manager.findOne.mockImplementation(async (entity: any) => {
      if (entity === Tournament) return tour;
      if (entity === Player) return player;
      if (entity === Account) return account;
      if (entity === Participation) {
        participationCalls += 1;
        if (participationCalls === 1) return null;
        return {
          partKey: 55,
          tournament_tourKey: 1,
          tournamentAmount: 40,
          player_profileKey: 10,
          double_doubleKey: null,
          tournament: tour,
          player,
          charges: [
            {
              chargeKey: 101,
              account_accountKey: 2,
              chargeAmount: 40,
              paidAmount: 0,
              balanceRemaining: 40,
              chargeStatus: 'PENDING',
            },
          ],
        };
      }
      return null;
    });

    const result = await service.register(1, { playerKey: 10 });

    expect(result.charges).toHaveLength(1);
    expect(result.charges[0].chargeAmount).toBe(40);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0].code).toBe('PLAYER_DELINQUENT');
    expect(ledgerService.lockAccount).toHaveBeenCalledWith(queryRunner.manager, 2);
    expect(ledgerService.applyAvailableCreditToCharge).toHaveBeenCalled();
    expect(ledgerService.recalculateAccountAndPlayerStatus).toHaveBeenCalledWith(
      queryRunner.manager,
      2,
    );
  });

  it('registers Doubles creating 2 charges 50/50 exact and locking accounts in ascending order', async () => {
    const tour = new Tournament({
      tourKey: 2,
      modality: 'DOUBLES',
      defaultFee: 50.01,
      tennisCategory_catKey: 1,
    });
    const p1 = new Player({ profileKey: 1, firstName: 'Ana', firstLastname: 'Gil', playerStatus: [] });
    const p2 = new Player({ profileKey: 2, firstName: 'Luis', firstLastname: 'Paz', playerStatus: [] });
    const acc1 = new Account({ accountKey: 90, player_profileKey: 1 });
    const acc2 = new Account({ accountKey: 12, player_profileKey: 2 });

    const createdCharges: any[] = [];
    queryRunner.manager.save.mockImplementation(async (entity: any, data: any) => {
      if (entity === Double) return { doubleKey: 77 };
      if (entity === Participation) return { partKey: 88, ...data };
      if (entity === Charge) {
        const ch = { chargeKey: createdCharges.length + 1, ...data };
        createdCharges.push(ch);
        return ch;
      }
      return data;
    });

    queryRunner.manager.find.mockImplementation(async (entity: any) => {
      if (entity === PlayerDouble) return [];
      return [];
    });

    let partCalls = 0;
    queryRunner.manager.findOne.mockImplementation(async (entity: any, opts: any) => {
      if (entity === Tournament) return tour;
      if (entity === Player) return opts.where.profileKey === 1 ? p1 : p2;
      if (entity === Account) return opts.where.player_profileKey === 1 ? acc1 : acc2;
      if (entity === Participation) {
        partCalls += 1;
        if (partCalls === 1) return null;
        return {
          partKey: 88,
          tournament_tourKey: 2,
          tournamentAmount: 50.01,
          player_profileKey: null,
          double_doubleKey: 77,
          tournament: tour,
          double: { playerDoubles: [{ player: p1 }, { player: p2 }] },
          charges: createdCharges,
        };
      }
      return null;
    });

    const result = await service.register(2, { playerOneKey: 1, playerTwoKey: 2 });

    expect(result.charges.map((c: any) => c.chargeAmount)).toEqual([25.01, 25]);
    expect(ledgerService.lockAccount.mock.calls.map((c) => c[1])).toEqual([12, 90]);
  });

  it('rejects incompatible modality and duplicate player cleanly', async () => {
    queryRunner.manager.findOne.mockImplementation(async (entity: any) => {
      if (entity === Tournament) return new Tournament({ tourKey: 1, modality: 'SINGLES' });
      return null;
    });
    await expect(
      service.register(1, { playerOneKey: 1, playerTwoKey: 2 }),
    ).rejects.toThrow(BadRequestException);

    queryRunner.manager.findOne.mockImplementation(async (entity: any) => {
      if (entity === Tournament) return new Tournament({ tourKey: 1, modality: 'SINGLES' });
      if (entity === Player) return new Player({ profileKey: 10, firstName: 'A', firstLastname: 'B' });
      if (entity === Participation) return { partKey: 5 };
      return null;
    });
    await expect(service.register(1, { playerKey: 10 })).rejects.toThrow(ConflictException);
  });

  it('blocks deletion with 409 if participation already has a played match', async () => {
    queryRunner.manager.findOne.mockResolvedValue({
      partKey: 5,
      tournament_tourKey: 1,
      player_profileKey: 10,
      double_doubleKey: null,
      charges: [],
    });
    queryRunner.manager.find.mockImplementation(async (entity: any) => {
      if (entity === Match) {
        return [
          {
            matchKey: 99,
            winnerParticipationKey: 5,
            playerMatches: [],
            recordStatusMatches: [
              { recordStatusMatchKey: 1, dateRecordStatusMatch: new Date(), matchStatus: { statusName: 'COMPLETED' } },
            ],
          },
        ];
      }
      return [];
    });

    await expect(service.remove(1, 5)).rejects.toThrow(ConflictException);
  });
});
