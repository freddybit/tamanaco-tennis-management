import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ChargesService } from './charges.service';
import { ChargeRepository } from '../repositories/charge.repository';
import { FinancesLedgerService } from './finances-ledger.service';
import { Product } from '../entities/product.entity';
import { Participation } from '../../tournaments/entities/participation.entity';
import { Charge } from '../entities/charge.entity';
import { PaymentAllocation } from '../entities/payment-allocation.entity';

describe('ChargesService (SPEC-017)', () => {
  let service: ChargesService;
  let chargeRepository: jest.Mocked<ChargeRepository>;
  let ledgerService: jest.Mocked<FinancesLedgerService>;
  let queryRunner: any;
  let dataSource: DataSource;

  beforeEach(() => {
    chargeRepository = {
      findById: jest.fn(),
      findAll: jest.fn(),
    } as unknown as jest.Mocked<ChargeRepository>;

    ledgerService = {
      lockAccount: jest.fn(),
      reconcileCharge: jest.fn(),
      applyAvailableCreditToCharge: jest.fn().mockResolvedValue(0),
      recalculateAccountAndPlayerStatus: jest.fn().mockResolvedValue({
        account: { balance: -35 },
        delinquencyStatus: 'Moroso',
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
        create: jest.fn((_e, data) => data),
        save: jest.fn().mockImplementation(async (_e, data) => ({ chargeKey: 100, ...data })),
        delete: jest.fn(),
      },
    };

    dataSource = {
      createQueryRunner: jest.fn(() => queryRunner),
    } as unknown as DataSource;

    service = new ChargesService(chargeRepository, ledgerService, dataSource);
  });

  it('rejects XOR violations (neither or both product and participation) with 400', async () => {
    await expect(service.create({ account_accountKey: 1 })).rejects.toThrow(
      BadRequestException,
    );
    await expect(
      service.create({
        account_accountKey: 1,
        product_productKey: 1,
        participation_parKey: 2,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects new charges on non-ACTIVE accounts with 409', async () => {
    ledgerService.lockAccount.mockResolvedValue({
      accountKey: 1,
      statusAccount: 'SUSPENDED',
    } as any);

    await expect(
      service.create({ account_accountKey: 1, product_productKey: 1 }),
    ).rejects.toThrow(ConflictException);
    expect(queryRunner.rollbackTransaction).toHaveBeenCalled();
  });

  it('allows overriding product base price without mutating Product.productPrice', async () => {
    const product = new Product({ productKey: 1, productDescription: 'Cancha', productPrice: 20 });
    ledgerService.lockAccount.mockResolvedValue({ accountKey: 1, statusAccount: 'ACTIVE' } as any);
    queryRunner.manager.findOne.mockImplementation(async (entity: any) => {
      if (entity === Product) return product;
      return null;
    });
    chargeRepository.findById.mockResolvedValue(
      new Charge({
        chargeKey: 100,
        chargeAmount: 35,
        chargeDate: new Date(),
        chargeStatus: 'PENDING',
        paidAmount: 0,
        balanceRemaining: 35,
        currency: 'USD',
        product_productKey: 1,
        participation_parKey: null,
        account_accountKey: 1,
        product,
        paymentAllocations: [],
      }),
    );

    const created = await service.create({
      account_accountKey: 1,
      product_productKey: 1,
      chargeAmount: 35,
    });

    expect(created.chargeAmount).toBe(35);
    expect(product.productPrice).toBe(20);
    expect(ledgerService.applyAvailableCreditToCharge).toHaveBeenCalled();
    expect(ledgerService.recalculateAccountAndPlayerStatus).toHaveBeenCalledWith(
      queryRunner.manager,
      1,
    );
  });

  it('rejects duplicate charge for the same participation and account with 409 Conflict', async () => {
    ledgerService.lockAccount.mockResolvedValue({
      accountKey: 1,
      statusAccount: 'ACTIVE',
      player_profileKey: 10,
    } as any);
    queryRunner.manager.findOne.mockImplementation(async (entity: any) => {
      if (entity === Participation) {
        return { partKey: 5, tournamentAmount: 50, player_profileKey: 10 };
      }
      if (entity === Charge) return { chargeKey: 99 };
      return null;
    });

    await expect(
      service.create({ account_accountKey: 1, participation_parKey: 5 }),
    ).rejects.toThrow(ConflictException);
  });

  it('allows creating a charge for a player belonging to a Doubles participation', async () => {
    ledgerService.lockAccount.mockResolvedValue({
      accountKey: 2,
      statusAccount: 'ACTIVE',
      player_profileKey: 20,
    } as any);
    queryRunner.manager.findOne.mockImplementation(async (entity: any) => {
      if (entity === Participation) {
        return {
          partKey: 7,
          tournamentAmount: 50,
          player_profileKey: null,
          double: { playerDoubles: [{ player_profileKey: 10 }, { player_profileKey: 20 }] },
        };
      }
      return null;
    });
    chargeRepository.findById.mockResolvedValue(
      new Charge({
        chargeKey: 100,
        chargeAmount: 25,
        chargeDate: new Date(),
        chargeStatus: 'PENDING',
        paidAmount: 0,
        balanceRemaining: 25,
        currency: 'USD',
        product_productKey: null,
        participation_parKey: 7,
        account_accountKey: 2,
        paymentAllocations: [],
      }),
    );

    const created = await service.create({
      account_accountKey: 2,
      participation_parKey: 7,
      chargeAmount: 25,
    });
    expect(created.chargeAmount).toBe(25);
    expect(created.account_accountKey).toBe(2);
  });

  it('cancels a charge atomically removing its allocations and recalculating account', async () => {
    const existing = new Charge({
      chargeKey: 5,
      chargeAmount: 30,
      chargeStatus: 'PAID',
      paidAmount: 30,
      balanceRemaining: 0,
      account_accountKey: 1,
      paymentAllocations: [],
    });
    chargeRepository.findById
      .mockResolvedValueOnce(existing)
      .mockResolvedValueOnce({ ...existing, chargeStatus: 'CANCELLED', paidAmount: 0, balanceRemaining: 0 });
    ledgerService.lockAccount.mockResolvedValue({ accountKey: 1, statusAccount: 'ACTIVE' } as any);
    queryRunner.manager.findOne.mockResolvedValue({ ...existing });

    const updated = await service.update(5, { chargeStatus: 'CANCELLED' });
    expect(queryRunner.manager.delete).toHaveBeenCalledWith(PaymentAllocation, {
      charge_chargeKey: 5,
    });
    expect(updated.chargeStatus).toBe('CANCELLED');
    expect(ledgerService.recalculateAccountAndPlayerStatus).toHaveBeenCalled();
  });

  it('throws 404 when deleting a non-existent charge', async () => {
    chargeRepository.findById.mockResolvedValue(null);
    await expect(service.remove(999)).rejects.toThrow(NotFoundException);
  });
});
