import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PaymentsService } from './payments.service';
import { PaymentRepository } from '../repositories/payment.repository';
import { FinancesLedgerService } from './finances-ledger.service';
import { PaymentMethod } from '../entities/payment-method.entity';
import { Charge } from '../entities/charge.entity';
import { Payment } from '../entities/payment.entity';
import { PaymentAllocation } from '../entities/payment-allocation.entity';

describe('PaymentsService (SPEC-017)', () => {
  let service: PaymentsService;
  let paymentRepository: jest.Mocked<PaymentRepository>;
  let ledgerService: jest.Mocked<FinancesLedgerService>;
  let queryRunner: any;
  let dataSource: DataSource;

  beforeEach(() => {
    paymentRepository = {
      findById: jest.fn(),
      findAll: jest.fn(),
    } as unknown as jest.Mocked<PaymentRepository>;

    ledgerService = {
      lockAccount: jest.fn(),
      reconcileCharge: jest.fn(),
      recalculateAccountAndPlayerStatus: jest.fn().mockResolvedValue({
        account: { balance: 0 },
        delinquencyStatus: 'Al día',
      }),
    } as unknown as jest.Mocked<FinancesLedgerService>;

    queryRunner = {
      connect: jest.fn(),
      startTransaction: jest.fn(),
      commitTransaction: jest.fn(),
      rollbackTransaction: jest.fn(),
      release: jest.fn(),
      manager: {
        findOne: jest.fn(),
        find: jest.fn(),
        create: jest.fn((_e, data) => data),
        save: jest.fn().mockImplementation(async (entity, data) => {
          if (entity === Payment) return { paymentKey: 50, ...data };
          return data;
        }),
        delete: jest.fn(),
      },
    };

    dataSource = {
      createQueryRunner: jest.fn(() => queryRunner),
    } as unknown as DataSource;

    service = new PaymentsService(paymentRepository, ledgerService, dataSource);
  });

  it('allocates payment automatically in FIFO order when allocations are omitted', async () => {
    const savedAllocs: any[] = [];
    ledgerService.lockAccount.mockResolvedValue({ accountKey: 1 } as any);
    queryRunner.manager.findOne.mockImplementation(async (entity: any) => {
      if (entity === PaymentMethod) return { payMetKey: 1, typeMethod: 'Pago Móvil' };
      return null;
    });
    queryRunner.manager.find.mockResolvedValue([
      { chargeKey: 1, balanceRemaining: '20.00', chargeDate: new Date('2026-12-01') },
      { chargeKey: 2, balanceRemaining: '30.00', chargeDate: new Date('2026-12-05') },
    ]);
    queryRunner.manager.save.mockImplementation(async (entity: any, data: any) => {
      if (entity === Payment) return { paymentKey: 50, ...data };
      if (entity === PaymentAllocation) savedAllocs.push(data);
      return data;
    });
    paymentRepository.findById.mockResolvedValue(
      new Payment({
        paymentKey: 50,
        paymentAmount: 50,
        paymentDate: new Date('2026-12-10'),
        bolivarExchange: 52.5,
        transmitter: 'Carlos',
        receptor: 'Club',
        badge: 'VES',
        paymentMethod_payMetKey: 1,
        paymentMethod: { payMetKey: 1, typeMethod: 'Pago Móvil' } as PaymentMethod,
        account_accountKey: 1,
        paymentAllocations: [],
      }),
    );

    const result = await service.create({
      account_accountKey: 1,
      paymentMethod_payMetKey: 1,
      paymentAmount: 50,
      bolivarExchange: 52.5,
      badge: 'VES',
      transmitter: 'Carlos',
      receptor: 'Club',
    });

    expect(savedAllocs).toEqual([
      expect.objectContaining({ charge_chargeKey: 1, amountApplied: 20 }),
      expect.objectContaining({ charge_chargeKey: 2, amountApplied: 30 }),
    ]);
    expect(ledgerService.reconcileCharge).toHaveBeenCalledTimes(2);
    expect(result.badge).toBe('VES');
    expect(result.bolivarExchange).toBe(52.5);
  });

  it('rejects manual allocations exceeding paymentAmount or referencing another account', async () => {
    ledgerService.lockAccount.mockResolvedValue({ accountKey: 1 } as any);
    queryRunner.manager.findOne.mockResolvedValue({ payMetKey: 1, typeMethod: 'Zelle' });

    await expect(
      service.create({
        account_accountKey: 1,
        paymentMethod_payMetKey: 1,
        paymentAmount: 20,
        bolivarExchange: 1,
        badge: 'USD',
        transmitter: 'Carlos',
        receptor: 'Club',
        allocations: [{ chargeKey: 2, amountApplied: 25 }],
      }),
    ).rejects.toThrow(BadRequestException);

    queryRunner.manager.find.mockResolvedValue([
      new Charge({
        chargeKey: 2,
        account_accountKey: 99,
        chargeStatus: 'PENDING',
        balanceRemaining: 30,
      }),
    ]);

    await expect(
      service.create({
        account_accountKey: 1,
        paymentMethod_payMetKey: 1,
        paymentAmount: 30,
        bolivarExchange: 1,
        badge: 'USD',
        transmitter: 'Carlos',
        receptor: 'Club',
        allocations: [{ chargeKey: 2, amountApplied: 20 }],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('reverses allocations atomically and recalculates account when deleting a payment', async () => {
    paymentRepository.findById.mockResolvedValue(
      new Payment({ paymentKey: 50, account_accountKey: 1 }),
    );
    ledgerService.lockAccount.mockResolvedValue({ accountKey: 1 } as any);
    queryRunner.manager.findOne.mockResolvedValue({ paymentKey: 50, account_accountKey: 1 });
    queryRunner.manager.find.mockResolvedValue([{ charge_chargeKey: 1, amountApplied: 40 }]);
    ledgerService.recalculateAccountAndPlayerStatus.mockResolvedValue({
      account: { balance: -40 } as any,
      delinquencyStatus: 'Moroso',
    });

    const result = await service.remove(50);
    expect(queryRunner.manager.delete).toHaveBeenCalledWith(PaymentAllocation, {
      payment_paymentKey: 50,
    });
    expect(queryRunner.manager.delete).toHaveBeenCalledWith(Payment, { paymentKey: 50 });
    expect(ledgerService.reconcileCharge).toHaveBeenCalledWith(queryRunner.manager, 1);
    expect(result.accountBalance).toBe(-40);
    expect(result.delinquencyStatus).toBe('Moroso');
  });

  it('throws 404 when updating or deleting a missing payment', async () => {
    paymentRepository.findById.mockResolvedValue(null);
    await expect(service.update(999, { badge: 'USD' })).rejects.toThrow(NotFoundException);
    await expect(service.remove(999)).rejects.toThrow(NotFoundException);
  });
});
