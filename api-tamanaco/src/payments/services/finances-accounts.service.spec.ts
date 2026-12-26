import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { FinancesAccountsService } from './finances-accounts.service';
import { AccountRepository } from '../repositories/account.repository';
import { FinancesLedgerService } from './finances-ledger.service';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';

describe('FinancesAccountsService (SPEC-016)', () => {
  let service: FinancesAccountsService;
  let accountRepository: jest.Mocked<AccountRepository>;
  let ledgerService: jest.Mocked<FinancesLedgerService>;
  let queryRunner: any;
  let dataSource: DataSource;

  const makeAccount = (overrides: any = {}) => ({
    accountKey: 1,
    accountNumber: 100010,
    statusAccount: 'ACTIVE',
    balance: -45,
    creditLimit: 0,
    currency: 'USD',
    lastPaymentDate: new Date('2026-12-01T10:00:00Z'),
    lastChargeDate: new Date('2026-12-10T10:00:00Z'),
    createdAt: new Date('2026-11-01T10:00:00Z'),
    updatedAt: new Date('2026-12-10T10:00:00Z'),
    player_profileKey: 10,
    player: {
      profileKey: 10,
      firstName: 'Carlos',
      secondName: null,
      firstLastname: 'Mendoza',
      secondLastname: null,
      identityDocument: { type: 'V', docNumber: '28100201' },
      playerClubs: [{ club: { clubName: 'Club Tamanaco' } }],
      playerStatus: [
        {
          playerStatusKey: 1,
          playerStatusDate: new Date('2026-12-10T10:00:00Z'),
          status: { statusKey: 2, statusName: 'Moroso' },
        },
      ],
    },
    charges: [
      {
        chargeKey: 1,
        chargeAmount: 30,
        chargeDate: new Date('2026-12-05T10:00:00Z'),
        chargeStatus: 'PENDING',
        paidAmount: 0,
        balanceRemaining: 30,
        currency: 'USD',
        product_productKey: 1,
        participation_parKey: null,
        account_accountKey: 1,
        product: { productDescription: 'Cancha', productPrice: 30 },
        paymentAllocations: [],
      },
      {
        chargeKey: 2,
        chargeAmount: 15,
        chargeDate: new Date('2026-12-06T10:00:00Z'),
        chargeStatus: 'PARTIAL',
        paidAmount: 5,
        balanceRemaining: 10,
        currency: 'USD',
        product_productKey: 2,
        participation_parKey: null,
        account_accountKey: 1,
        product: { productDescription: 'Pelotas', productPrice: 15 },
        paymentAllocations: [],
      },
      {
        chargeKey: 3,
        chargeAmount: 20,
        chargeDate: new Date('2026-12-01T10:00:00Z'),
        chargeStatus: 'PAID',
        paidAmount: 20,
        balanceRemaining: 0,
        currency: 'USD',
        product_productKey: 3,
        participation_parKey: null,
        account_accountKey: 1,
        product: { productDescription: 'Mensualidad', productPrice: 20 },
        paymentAllocations: [],
      },
    ],
    payments: [
      {
        paymentKey: 1,
        paymentAmount: 20,
        paymentDate: new Date('2026-12-01T10:00:00Z'),
        bolivarExchange: 50,
        transmitter: 'Carlos',
        receptor: 'Club',
        badge: 'USD',
        paymentMethod_payMetKey: 1,
        paymentMethod: { typeMethod: 'Zelle' },
        account_accountKey: 1,
        paymentAllocations: [],
      },
    ],
    ...overrides,
  });

  const playerUser: AuthUserDto = {
    profileKey: 5,
    email: 'carlos@tamanaco.com',
    playerKey: 10,
    displayName: 'Carlos Mendoza',
    roles: ['PLAYER'],
    permissions: ['players:read_self', 'payments:read_self'],
    player: { profileKey: 10, firstName: 'Carlos', firstLastname: 'Mendoza' },
  };

  beforeEach(() => {
    accountRepository = {
      findAllWithSummary: jest.fn(),
      findDetailById: jest.fn(),
      findDetailByPlayerKey: jest.fn(),
      findAvailableParticipationsByPlayer: jest.fn(),
    } as unknown as jest.Mocked<AccountRepository>;

    ledgerService = {
      lockAccount: jest.fn(),
      recalculateAccountAndPlayerStatus: jest.fn(),
    } as unknown as jest.Mocked<FinancesLedgerService>;

    queryRunner = {
      connect: jest.fn(),
      startTransaction: jest.fn(),
      commitTransaction: jest.fn(),
      rollbackTransaction: jest.fn(),
      release: jest.fn(),
      manager: { save: jest.fn() },
    };

    dataSource = {
      createQueryRunner: jest.fn(() => queryRunner),
    } as unknown as DataSource;

    service = new FinancesAccountsService(accountRepository, ledgerService, dataSource);
  });

  it('computes summary KPIs accurately across delinquent and up-to-date accounts', async () => {
    accountRepository.findAllWithSummary.mockResolvedValue([
      makeAccount({ balance: -45, payments: [{ paymentAmount: '20.00' }] }),
      makeAccount({
        accountKey: 2,
        balance: 30,
        player: {
          ...makeAccount().player,
          profileKey: 11,
          playerStatus: [{ playerStatusKey: 2, playerStatusDate: new Date(), status: { statusName: 'Al día' } }],
        },
        charges: [],
        payments: [{ paymentAmount: '50.00' }],
      }),
    ] as any);

    const summary = await service.getSummary();
    expect(summary).toEqual({
      totalReceivable: 45,
      totalCreditBalance: 30,
      totalCollected: 70,
      delinquentPlayersCount: 1,
      upToDatePlayersCount: 1,
      totalAccountsCount: 2,
      openChargesCount: 2,
      currency: 'USD',
    });
  });

  it('blocks PLAYER from reading another player account with 403 Forbidden', async () => {
    await expect(service.getAccountByPlayerKey(11, playerUser)).rejects.toThrow(
      ForbiddenException,
    );
    expect(accountRepository.findDetailByPlayerKey).not.toHaveBeenCalled();
  });

  it('returns separated pending and completed charges on getMyAccount', async () => {
    accountRepository.findDetailByPlayerKey.mockResolvedValue(makeAccount() as any);

    const result = await service.getMyAccount(playerUser);
    expect(result.pendingCharges).toHaveLength(2);
    expect(result.completedCharges).toHaveLength(1);
    expect(result.totalPending).toBe(40);
    expect(result.delinquencyStatus).toBe('Moroso');
  });

  it('throws NotFoundException on getMyAccount when user has no linked player', async () => {
    await expect(
      service.getMyAccount({ ...playerUser, playerKey: null }),
    ).rejects.toThrow(NotFoundException);
  });

  it('updates creditLimit in transaction and triggers delinquency recalculation', async () => {
    const account = makeAccount({ creditLimit: 0 });
    ledgerService.lockAccount.mockResolvedValue(account as any);
    ledgerService.recalculateAccountAndPlayerStatus.mockResolvedValue({
      account: { ...account, creditLimit: 100 } as any,
      delinquencyStatus: 'Al día',
    });
    accountRepository.findDetailById.mockResolvedValue(
      makeAccount({
        creditLimit: 100,
        player: {
          ...makeAccount().player,
          playerStatus: [
            {
              playerStatusKey: 2,
              playerStatusDate: new Date(),
              status: { statusName: 'Al día' },
            },
          ],
        },
      }) as any,
    );

    const updated = await service.updateAccount(1, { creditLimit: 100 });
    expect(queryRunner.commitTransaction).toHaveBeenCalled();
    expect(ledgerService.recalculateAccountAndPlayerStatus).toHaveBeenCalledWith(
      queryRunner.manager,
      1,
    );
    expect(updated.creditLimit).toBe(100);
    expect(updated.delinquencyStatus).toBe('Al día');
  });

  it('SPEC-024: computes chronological runningBalance excluding CANCELLED charges', async () => {
    accountRepository.findDetailByPlayerKey.mockResolvedValue(
      makeAccount({
        balance: -10,
        charges: [
          {
            chargeKey: 1,
            chargeAmount: '25.00',
            chargeDate: new Date('2026-12-01T10:00:00Z'),
            chargeStatus: 'PARTIAL',
            paidAmount: '15.00',
            balanceRemaining: '10.00',
            currency: 'USD',
            product_productKey: null,
            participation_parKey: 7,
            account_accountKey: 1,
            participation: { partKey: 7, double_doubleKey: 3, tournament: { tourName: 'Copa Dobles' } },
            paymentAllocations: [],
          },
          {
            chargeKey: 2,
            chargeAmount: '40.00',
            chargeDate: new Date('2026-12-06T10:00:00Z'),
            chargeStatus: 'CANCELLED',
            paidAmount: '0.00',
            balanceRemaining: '0.00',
            currency: 'USD',
            product_productKey: 1,
            participation_parKey: null,
            account_accountKey: 1,
            product: { productDescription: 'Anulado', productPrice: '40.00' },
            paymentAllocations: [],
          },
        ],
        payments: [
          {
            paymentKey: 1,
            paymentAmount: '15.00',
            originalAmount: '787.50',
            paymentDate: new Date('2026-12-05T10:00:00Z'),
            bolivarExchange: '52.5000',
            transmitter: 'Carlos',
            receptor: 'Club',
            badge: 'VES',
            paymentMethod_payMetKey: 2,
            paymentMethod: { typeMethod: 'Pago Móvil' },
            account_accountKey: 1,
            paymentAllocations: [],
          },
        ],
      }) as any,
    );

    const stmt = await service.getMyStatement(playerUser);
    expect(accountRepository.findDetailByPlayerKey).toHaveBeenCalledWith(10);
    expect(stmt.period.openingBalance).toBe(0);
    expect(stmt.period.closingBalance).toBe(-10);
    expect(stmt.period.cancelledChargesCount).toBe(1);
    expect(stmt.totalPending).toBe(10);
    expect(stmt.movements.map((m) => m.runningBalance)).toEqual([-25, -10, -10]);
    expect(stmt.movements[0].originLabel).toBe('Torneo Dobles (50/50)');
    expect(stmt.movements[2].type).toBe('CHARGE_CANCELLED');
    expect(stmt.movements[2].debitUsd).toBe(0);
    expect(stmt.movements[2].originalChargeAmount).toBe(40);
    expect(stmt.payments[0].originalAmount).toBe(787.5);
    expect(stmt.payments[0].vesEquivalent).toBe(787.5);
    expect(stmt.movements[1].description).toBe(
      'Pago recibido: Bs. 787.50 (VES · tasa 52.5000)',
    );
  });

  it('SPEC-024: computes openingBalance and closingBalance for date range filter', async () => {
    accountRepository.findDetailByPlayerKey.mockResolvedValue(
      makeAccount({
        balance: 20,
        charges: [
          {
            chargeKey: 1,
            chargeAmount: '60.00',
            chargeDate: new Date('2026-11-10T10:00:00Z'),
            chargeStatus: 'PAID',
            paidAmount: '60.00',
            balanceRemaining: '0.00',
            currency: 'USD',
            product_productKey: 1,
            participation_parKey: null,
            account_accountKey: 1,
            product: { productDescription: 'Nov', productPrice: '60.00' },
            paymentAllocations: [],
          },
          {
            chargeKey: 2,
            chargeAmount: '20.00',
            chargeDate: new Date('2026-12-10T10:00:00Z'),
            chargeStatus: 'PENDING',
            paidAmount: '0.00',
            balanceRemaining: '20.00',
            currency: 'USD',
            product_productKey: 2,
            participation_parKey: null,
            account_accountKey: 1,
            product: { productDescription: 'Dic', productPrice: '20.00' },
            paymentAllocations: [],
          },
        ],
        payments: [
          {
            paymentKey: 1,
            paymentAmount: '100.00',
            paymentDate: new Date('2026-11-05T10:00:00Z'),
            bolivarExchange: '1.00',
            transmitter: 'Carlos',
            receptor: 'Club',
            badge: 'USD',
            paymentMethod_payMetKey: 1,
            paymentMethod: { typeMethod: 'Zelle' },
            account_accountKey: 1,
            paymentAllocations: [],
          },
        ],
      }) as any,
    );

    const stmt = await service.getMyStatement(playerUser, {
      fromDate: '2026-12-01',
      toDate: '2026-12-31',
    });
    expect(stmt.period.openingBalance).toBe(40);
    expect(stmt.period.totalChargesInPeriod).toBe(20);
    expect(stmt.period.totalPaymentsInPeriod).toBe(0);
    expect(stmt.period.closingBalance).toBe(20);
    expect(stmt.movements).toHaveLength(1);
    expect(stmt.movements[0].description).toBe('Dic');
  });

  it('SPEC-024: throws NotFoundException on getMyStatement when user has no linked player', async () => {
    await expect(
      service.getMyStatement({ ...playerUser, playerKey: null }),
    ).rejects.toThrow(NotFoundException);
  });
});
