import { ConflictException, NotFoundException } from '@nestjs/common';
import { PaymentMethodService } from './payment-method.service';
import { PaymentMethodRepository } from '../repositories/payment-method.repository';
import { PaymentMethod } from '../entities/payment-method.entity';

describe('PaymentMethodService (SPEC-016)', () => {
  let service: PaymentMethodService;
  let repository: jest.Mocked<PaymentMethodRepository>;

  beforeEach(() => {
    repository = {
      create: jest.fn(),
      findAll: jest.fn(),
      findById: jest.fn(),
      findByName: jest.fn(),
      update: jest.fn(),
      deleteById: jest.fn(),
    } as unknown as jest.Mocked<PaymentMethodRepository>;
    service = new PaymentMethodService(repository);
  });

  it('rejects duplicate payment method names with ConflictException', async () => {
    repository.findByName.mockResolvedValue(
      new PaymentMethod({ payMetKey: 1, typeMethod: 'Zelle' }),
    );

    await expect(service.create({ typeMethod: 'Zelle' })).rejects.toThrow(ConflictException);
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('throws ConflictException when deleting a method with associated payments', async () => {
    repository.findById.mockResolvedValue(
      new PaymentMethod({
        payMetKey: 1,
        typeMethod: 'Zelle',
        payments: [{ paymentKey: 5 }] as any,
      }),
    );

    await expect(service.delete(1)).rejects.toThrow(ConflictException);
    expect(repository.deleteById).not.toHaveBeenCalled();
  });

  it('throws NotFoundException for unknown method id', async () => {
    repository.findById.mockResolvedValue(null);
    await expect(service.findOne(999)).rejects.toThrow(NotFoundException);
  });
});
