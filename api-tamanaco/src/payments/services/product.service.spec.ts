import { ConflictException, NotFoundException } from '@nestjs/common';
import { ProductService } from './product.service';
import { ProductRepository } from '../repositories/product.repository';
import { Product } from '../entities/product.entity';

describe('ProductService (SPEC-016)', () => {
  let service: ProductService;
  let repository: jest.Mocked<ProductRepository>;

  beforeEach(() => {
    repository = {
      create: jest.fn(),
      findById: jest.fn(),
      findAll: jest.fn(),
      update: jest.fn(),
      deleteById: jest.fn(),
    } as unknown as jest.Mocked<ProductRepository>;
    service = new ProductService(repository);
  });

  it('creates a product normalizing price to 2 decimals', async () => {
    repository.create.mockResolvedValue(
      new Product({
        productKey: 1,
        productDescription: 'Alquiler de cancha',
        productObservation: null,
        productDate: new Date('2026-12-25T10:00:00Z'),
        productPrice: '20.00' as unknown as number,
      }),
    );

    const result = await service.create({
      productDescription: '  Alquiler de cancha  ',
      productPrice: 20,
    });

    expect(result.productPrice).toBe(20);
    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        productDescription: 'Alquiler de cancha',
        productPrice: 20,
      }),
    );
  });

  it('throws NotFoundException when product does not exist', async () => {
    repository.findById.mockResolvedValue(null);
    await expect(service.findOne(999)).rejects.toThrow(NotFoundException);
    await expect(service.update(999, { productPrice: 30 })).rejects.toThrow(NotFoundException);
    await expect(service.delete(999)).rejects.toThrow(NotFoundException);
  });

  it('throws ConflictException when deleting a product referenced by charges', async () => {
    repository.findById.mockResolvedValue(
      new Product({
        productKey: 2,
        productDescription: 'Pelotas Babolat',
        charges: [{ chargeKey: 10 }] as any,
      }),
    );

    await expect(service.delete(2)).rejects.toThrow(ConflictException);
    expect(repository.deleteById).not.toHaveBeenCalled();
  });

  it('updates a product price cleanly', async () => {
    const existing = new Product({
      productKey: 1,
      productDescription: 'Mensualidad',
      productObservation: null,
      productDate: new Date(),
      productPrice: 50,
      charges: [],
    });
    repository.findById.mockResolvedValue(existing);
    repository.update.mockResolvedValue({ ...existing, productPrice: 60 });

    const updated = await service.update(1, { productPrice: 60 });
    expect(updated.productPrice).toBe(60);
  });
});
