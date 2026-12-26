import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Product } from '../entities/product.entity';

@Injectable()
export class ProductRepository {
  constructor(
    @InjectRepository(Product)
    private readonly typeOrmRepository: Repository<Product>,
  ) {}

  async create(product: Product): Promise<Product> {
    const newProduct = this.typeOrmRepository.create(product);
    return await this.typeOrmRepository.save(newProduct);
  }

  async findById(productKey: number): Promise<Product | null> {
    return await this.typeOrmRepository.findOne({
      where: { productKey },
      relations: {
        charges: true,
      },
    });
  }

  async findAll(): Promise<Product[]> {
    return await this.typeOrmRepository.find({
      order: { productKey: 'DESC' },
    });
  }

  async update(product: Product): Promise<Product> {
    return await this.typeOrmRepository.save(product);
  }

  async deleteById(productKey: number): Promise<void> {
    await this.typeOrmRepository.delete({ productKey });
  }
}
