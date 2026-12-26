import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PaymentsService } from './payments.service';
import { PaymentRepository } from '../repositories/payment.repository';
import { FinancesLedgerService } from './finances-ledger.service';
import { PaymentMethod } from '../entities/payment-method.entity';
import { Charge } from '../entities/charge.entity';
import { Payment } from '../entities/payment.entity';
import { PaymentAllocation } from '../entities/payment-allocation.entity';

describe('PaymentsService (SPEC-017 & SPEC-026)', () => {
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

  it('SPEC-026 Esc.1: registers USD payment with fixed rate 1', async () => {
    let persistedPayment: any;
    ledgerService.lockAccount.mockResolvedValue({ accountKey: 1 } as any);
    queryRunner.manager.findOne.mockResolvedValue({ payMetKey: 1, typeMethod: 'Zelle' });
    queryRunner.manager.find.mockResolvedValue([
      { chargeKey: 1, balanceRemaining: '50.00', chargeDate: new Date('2026-12-01') },
    ]);
    queryRunner.manager.save.mockImplementation(async (entity: any, data: any) => {
      if (entity === Payment) {
        persistedPayment = data;
        return { paymentKey: 51, ...data };
      }
      return data;
    });
    paymentRepository.findById.mockResolvedValue(
      new Payment({
        paymentKey: 51,
        paymentAmount: 50,
        originalAmount: 50,
        paymentDate: new Date('2026-12-10'),
        bolivarExchange: 1,
        transmitter: 'Carlos',
        receptor: 'Club',
        badge: 'USD',
        paymentMethod_payMetKey: 1,
        paymentMethod: { payMetKey: 1, typeMethod: 'Zelle' } as PaymentMethod,
        account_accountKey: 1,
        paymentAllocations: [],
      }),
    );

    const result = await service.create({
      account_accountKey: 1,
      paymentMethod_payMetKey: 1,
      originalAmount: 50,
      badge: 'USD',
      transmitter: 'Carlos',
      receptor: 'Club',
    });

    expect(persistedPayment).toMatchObject({
      originalAmount: 50,
      bolivarExchange: 1,
      paymentAmount: 50,
      badge: 'USD',
    });
    expect(result.originalAmount).toBe(50);
    expect(result.vesEquivalent).toBeNull();
  });

  it('SPEC-026 Esc.2: converts VES payment (2625 / 52.50 = 50 USD) and allocates FIFO', async () => {
    const savedAllocs: any[] = [];
    let persistedPayment: any;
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
      if (entity === Payment) {
        persistedPayment = data;
        return { paymentKey: 50, ...data };
      }
      if (entity === PaymentAllocation) savedAllocs.push(data);
      return data;
    });
    paymentRepository.findById.mockResolvedValue(
      new Payment({
        paymentKey: 50,
        paymentAmount: 50,
        originalAmount: 2625,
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
      originalAmount: 2625,
      bolivarExchange: 52.5,
      badge: 'VES',
      transmitter: 'Carlos',
      receptor: 'Club',
    });

    expect(persistedPayment).toMatchObject({
      originalAmount: 2625,
      bolivarExchange: 52.5,
      paymentAmount: 50,
      badge: 'VES',
    });
    expect(savedAllocs).toEqual([
      expect.objectContaining({ charge_chargeKey: 1, amountApplied: 20 }),
      expect.objectContaining({ charge_chargeKey: 2, amountApplied: 30 }),
    ]);
    expect(ledgerService.reconcileCharge).toHaveBeenCalledTimes(2);
    expect(result.badge).toBe('VES');
    expect(result.originalAmount).toBe(2625);
    expect(result.vesEquivalent).toBe(2625);
    expect(result.bolivarExchange).toBe(52.5);
  });

  it('SPEC-026 Esc.3: converts EUR payment with 4-decimal rate (50 * 1.0854 = 54.27 USD)', async () => {
    let persistedPayment: any;
    ledgerService.lockAccount.mockResolvedValue({ accountKey: 1 } as any);
    queryRunner.manager.findOne.mockResolvedValue({ payMetKey: 3, typeMethod: 'Efectivo' });
    queryRunner.manager.find.mockResolvedValue([]);
    queryRunner.manager.save.mockImplementation(async (entity: any, data: any) => {
      if (entity === Payment) {
        persistedPayment = data;
        return { paymentKey: 52, ...data };
      }
      return data;
    });
    paymentRepository.findById.mockResolvedValue(
      new Payment({
        paymentKey: 52,
        paymentAmount: 54.27,
        originalAmount: 50,
        paymentDate: new Date('2026-12-10'),
        bolivarExchange: 1.0854,
        transmitter: 'Carlos',
        receptor: 'Club',
        badge: 'EUR',
        paymentMethod_payMetKey: 3,
        paymentMethod: { payMetKey: 3, typeMethod: 'Efectivo' } as PaymentMethod,
        account_accountKey: 1,
        paymentAllocations: [],
      }),
    );

    const result = await service.create({
      account_accountKey: 1,
      paymentMethod_payMetKey: 3,
      originalAmount: 50,
      bolivarExchange: 1.0854,
      badge: 'EUR',
      transmitter: 'Carlos',
      receptor: 'Club',
    });

    expect(persistedPayment).toMatchObject({
      originalAmount: 50,
      bolivarExchange: 1.0854,
      paymentAmount: 54.27,
      badge: 'EUR',
    });
    expect(result.bolivarExchange).toBe(1.0854);
    expect(result.paymentAmount).toBe(54.27);
  });

  it('SPEC-026 Esc.4: rejects manual allocations exceeding converted USD amount or referencing another account', async () => {
    ledgerService.lockAccount.mockResolvedValue({ accountKey: 1 } as any);
    queryRunner.manager.findOne.mockResolvedValue({ payMetKey: 1, typeMethod: 'Pago Móvil' });

    await expect(
      service.create({
        account_accountKey: 1,
        paymentMethod_payMetKey: 1,
        originalAmount: 2625,
        bolivarExchange: 52.5,
        badge: 'VES',
        transmitter: 'Carlos',
        receptor: 'Club',
        allocations: [{ chargeKey: 2, amountApplied: 60 }],
      }),
    ).rejects.toThrow(/\$50\.00 USD/);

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
        originalAmount: 30,
        bolivarExchange: 1,
        badge: 'USD',
        transmitter: 'Carlos',
        receptor: 'Club',
        allocations: [{ chargeKey: 2, amountApplied: 20 }],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('SPEC-026 Esc.5: recalculates USD and reallocates atomically when PATCH updates rate', async () => {
    const existing = new Payment({
      paymentKey: 50,
      account_accountKey: 1,
      paymentAmount: 50,
      originalAmount: 2625,
      bolivarExchange: 52.5,
      badge: 'VES',
      transmitter: 'Carlos',
      receptor: 'Club',
      paymentMethod_payMetKey: 1,
    });
    paymentRepository.findById.mockResolvedValue(existing);
    ledgerService.lockAccount.mockResolvedValue({ accountKey: 1 } as any);
    queryRunner.manager.findOne.mockResolvedValue(existing);
    queryRunner.manager.find
      .mockResolvedValueOnce([{ charge_chargeKey: 1, amountApplied: 50 }])
      .mockResolvedValueOnce([
        { chargeKey: 1, balanceRemaining: '50.00', chargeDate: new Date('2026-12-01') },
      ]);
    const savedAllocs: any[] = [];
    queryRunner.manager.save.mockImplementation(async (entity: any, data: any) => {
      if (entity === PaymentAllocation) savedAllocs.push(data);
      return data;
    });

    await service.update(50, { bolivarExchange: 65.625 });

    expect(existing.paymentAmount).toBe(40);
    expect(existing.bolivarExchange).toBe(65.625);
    expect(queryRunner.manager.delete).toHaveBeenCalledWith(PaymentAllocation, {
      payment_paymentKey: 50,
    });
    expect(savedAllocs).toEqual([
      expect.objectContaining({ charge_chargeKey: 1, amountApplied: 40 }),
    ]);
    expect(ledgerService.recalculateAccountAndPlayerStatus).toHaveBeenCalledWith(
      queryRunner.manager,
      1,
    );
  });

  it('SPEC-026 RN-10: rejects PATCH changing badge to VES/EUR without rate, and normalizes to 1 when switching to USD', async () => {
    const usdPayment = new Payment({
      paymentKey: 60,
      account_accountKey: 1,
      paymentAmount: 50,
      originalAmount: 50,
      bolivarExchange: 1,
      badge: 'USD',
    });
    paymentRepository.findById.mockResolvedValue(usdPayment);
    ledgerService.lockAccount.mockResolvedValue({ accountKey: 1 } as any);
    queryRunner.manager.findOne.mockResolvedValue(usdPayment);

    await expect(service.update(60, { badge: 'VES' })).rejects.toThrow(BadRequestException);

    await expect(
      service.create({
        account_accountKey: 1,
        paymentMethod_payMetKey: 1,
        originalAmount: 50,
        badge: 'USD',
        bolivarExchange: 52.5,
        transmitter: 'Carlos',
        receptor: 'Club',
      }),
    ).rejects.toThrow(BadRequestException);

    const vesPayment = new Payment({
      paymentKey: 61,
      account_accountKey: 1,
      paymentAmount: 50,
      originalAmount: 2625,
      bolivarExchange: 52.5,
      badge: 'VES',
    });
    paymentRepository.findById.mockResolvedValue(vesPayment);
    queryRunner.manager.findOne.mockResolvedValue(vesPayment);
    queryRunner.manager.find.mockResolvedValue([]);

    await expect(service.update(61, { badge: 'EUR' })).rejects.toThrow(BadRequestException);

    await service.update(61, { badge: 'USD' });
    expect(vesPayment.bolivarExchange).toBe(1);
    expect(vesPayment.paymentAmount).toBe(2625);
  });

  it('SPEC-026 Esc.6: rejects payment when converted USD is below $0.01', async () => {
    ledgerService.lockAccount.mockResolvedValue({ accountKey: 1 } as any);
    queryRunner.manager.findOne.mockResolvedValue({ payMetKey: 1, typeMethod: 'Pago Móvil' });

    await expect(
      service.create({
        account_accountKey: 1,
        paymentMethod_payMetKey: 1,
        originalAmount: 0.1,
        bolivarExchange: 50,
        badge: 'VES',
        transmitter: 'Carlos',
        receptor: 'Club',
      }),
    ).rejects.toThrow(/\$0\.01/);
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
