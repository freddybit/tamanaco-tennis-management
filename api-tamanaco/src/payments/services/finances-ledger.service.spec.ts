import { FinancesLedgerService } from './finances-ledger.service';
import { Account } from '../entities/account.entity';
import { Charge } from '../entities/charge.entity';
import { Payment } from '../entities/payment.entity';
import { PaymentAllocation } from '../entities/payment-allocation.entity';
import { PlayerStatus } from '../../shared/entities/player-status.entity';
import { Status } from '../../shared/entities/status.entity';

describe('FinancesLedgerService (SPEC-017)', () => {
  let service: FinancesLedgerService;

  beforeEach(() => {
    service = new FinancesLedgerService();
  });

  it('reconciles a charge across PENDING, PARTIAL, and PAID states using integer cents', async () => {
    const charge = new Charge({
      chargeKey: 1,
      chargeAmount: '30.00' as unknown as number,
      chargeStatus: 'PENDING',
      paidAmount: 0,
      balanceRemaining: 30,
    });

    const manager: any = {
      findOne: jest.fn().mockResolvedValue(charge),
      find: jest
        .fn()
        .mockResolvedValueOnce([{ amountApplied: '10.10' }, { amountApplied: '5.20' }])
        .mockResolvedValueOnce([{ amountApplied: '30.00' }]),
      save: jest.fn().mockImplementation(async (_e, data) => data),
    };

    const partial = await service.reconcileCharge(manager, 1);
    expect(partial.paidAmount).toBe(15.3);
    expect(partial.balanceRemaining).toBe(14.7);
    expect(partial.chargeStatus).toBe('PARTIAL');

    const paid = await service.reconcileCharge(manager, 1);
    expect(paid.paidAmount).toBe(30);
    expect(paid.balanceRemaining).toBe(0);
    expect(paid.chargeStatus).toBe('PAID');
  });

  it('auto-applies unallocated credit from prior payments in FIFO order', async () => {
    const charge = new Charge({
      chargeKey: 10,
      chargeAmount: 40,
      chargeStatus: 'PENDING',
      paidAmount: 0,
      balanceRemaining: 40,
      account_accountKey: 1,
    });

    const savedAllocs: any[] = [];
    const manager: any = {
      find: jest.fn().mockImplementation(async (entity) => {
        if (entity === PaymentAllocation) return savedAllocs;
        if (entity === Payment) {
          return [
            {
              paymentKey: 1,
              paymentAmount: 50,
              paymentDate: new Date('2026-12-01'),
              paymentAllocations: [{ amountApplied: 20, charge_chargeKey: 1 }],
            },
            {
              paymentKey: 2,
              paymentAmount: 25,
              paymentDate: new Date('2026-12-02'),
              paymentAllocations: [],
            },
          ];
        }
        return [];
      }),
      findOne: jest.fn().mockResolvedValue(charge),
      create: jest.fn((_e, data) => data),
      save: jest.fn().mockImplementation(async (entity, data) => {
        if (entity === PaymentAllocation) savedAllocs.push(data);
        return data;
      }),
    };

    const applied = await service.applyAvailableCreditToCharge(manager, 1, charge);
    expect(applied).toBe(40);
    expect(savedAllocs).toHaveLength(2);
    expect(savedAllocs[0]).toMatchObject({ payment_paymentKey: 1, amountApplied: 30 });
    expect(savedAllocs[1]).toMatchObject({ payment_paymentKey: 2, amountApplied: 10 });
    expect(charge.chargeStatus).toBe('PAID');
  });

  it('recalculates balance, falls back lastPaymentDate to createdAt, and inserts PlayerStatus only on transition', async () => {
    const createdAt = new Date('2026-11-01T00:00:00Z');
    const account = new Account({
      accountKey: 1,
      balance: 0,
      creditLimit: 0,
      createdAt,
      player_profileKey: 10,
      lastPaymentDate: new Date('2026-12-05T00:00:00Z'),
      lastChargeDate: null,
    });

    const savedEntities: Array<{ entity: any; data: any }> = [];
    const manager: any = {
      findOne: jest.fn().mockImplementation(async (entity) => {
        if (entity === Account) return account;
        if (entity === PlayerStatus) {
          return { status: { statusName: 'Al día' } };
        }
        if (entity === Status) {
          return { statusKey: 2, statusName: 'Moroso' };
        }
        return null;
      }),
      find: jest.fn().mockImplementation(async (entity) => {
        if (entity === Payment) return [];
        if (entity === Charge) {
          return [
            { chargeKey: 1, chargeAmount: '35.00', chargeDate: new Date('2026-12-10'), chargeStatus: 'PENDING' },
            { chargeKey: 2, chargeAmount: '100.00', chargeDate: new Date('2026-12-12'), chargeStatus: 'CANCELLED' },
          ];
        }
        return [];
      }),
      create: jest.fn((_e, data) => data),
      save: jest.fn().mockImplementation(async (entity, data) => {
        savedEntities.push({ entity, data });
        return data;
      }),
    };

    const result = await service.recalculateAccountAndPlayerStatus(manager, 1);
    expect(result.account.balance).toBe(-35);
    expect(result.account.lastPaymentDate).toEqual(createdAt);
    expect(result.delinquencyStatus).toBe('Moroso');
    expect(savedEntities.some((x) => x.entity === PlayerStatus)).toBe(true);
  });

  it('keeps player Al día when debt is within creditLimit', async () => {
    const account = new Account({
      accountKey: 1,
      balance: 0,
      creditLimit: 100,
      createdAt: new Date('2026-11-01T00:00:00Z'),
      player_profileKey: 10,
      lastPaymentDate: new Date('2026-11-01T00:00:00Z'),
      lastChargeDate: null,
    });

    const savedStatus = jest.fn();
    const manager: any = {
      findOne: jest.fn().mockImplementation(async (entity) => {
        if (entity === Account) return account;
        if (entity === PlayerStatus) return { status: { statusName: 'Al día' } };
        return null;
      }),
      find: jest.fn().mockImplementation(async (entity) => {
        if (entity === Payment) return [];
        if (entity === Charge) {
          return [{ chargeKey: 1, chargeAmount: '45.00', chargeDate: new Date('2026-12-10'), chargeStatus: 'PENDING' }];
        }
        return [];
      }),
      create: jest.fn((_e, data) => data),
      save: jest.fn().mockImplementation(async (entity, data) => {
        if (entity === PlayerStatus) savedStatus(data);
        return data;
      }),
    };

    const result = await service.recalculateAccountAndPlayerStatus(manager, 1);
    expect(result.account.balance).toBe(-45);
    expect(result.delinquencyStatus).toBe('Al día');
    expect(savedStatus).not.toHaveBeenCalled();
  });
});
