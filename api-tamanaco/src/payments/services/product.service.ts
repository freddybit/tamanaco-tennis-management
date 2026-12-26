import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ProductRepository } from '../repositories/product.repository';
import { CreateProductDto } from '../dto/create-product.dto';
import { UpdateProductDto } from '../dto/update-product.dto';
import { Product } from '../entities/product.entity';
import { roundMoney } from '../utils/money.util';
import { mapPgError } from '../utils/pg-error.util';

@Injectable()
export class ProductService {
  constructor(private readonly productRepository: ProductRepository) {}

  async create(dto: CreateProductDto): Promise<Product> {
    if (!dto) {
      throw new BadRequestException('El cuerpo de la petición no puede estar vacío');
    }
    try {
      const entity = new Product({
        productDescription: dto.productDescription.trim(),
        productObservation: dto.productObservation?.trim() || null,
        productDate: dto.productDate ?? new Date(),
        productPrice: roundMoney(dto.productPrice),
      });
      const saved = await this.productRepository.create(entity);
      return { ...saved, productPrice: roundMoney(saved.productPrice) };
    } catch (error) {
      mapPgError(error, 'Error al crear el producto');
    }
  }

  async findAll(): Promise<Product[]> {
    const products = await this.productRepository.findAll();
    return products.map((p) => ({ ...p, productPrice: roundMoney(p.productPrice) }));
  }

  async findOne(productKey: number): Promise<Product> {
    const product = await this.productRepository.findById(productKey);
    if (!product) {
      throw new NotFoundException(`Producto #${productKey} no encontrado`);
    }
    return { ...product, productPrice: roundMoney(product.productPrice) };
  }

  async update(productKey: number, dto: UpdateProductDto): Promise<Product> {
    const product = await this.productRepository.findById(productKey);
    if (!product) {
      throw new NotFoundException(`Producto #${productKey} no encontrado`);
    }

    try {
      if (dto.productDescription !== undefined) {
        if (dto.productDescription === null || !dto.productDescription.trim()) {
          throw new BadRequestException('La descripción del producto no puede ser vacía ni nula.');
        }
        product.productDescription = dto.productDescription.trim();
      }
      if (dto.productObservation !== undefined) {
        product.productObservation = dto.productObservation?.trim() || null;
      }
      if (dto.productDate !== undefined) {
        if (dto.productDate === null) {
          throw new BadRequestException('La fecha del producto no puede ser nula.');
        }
        product.productDate = dto.productDate;
      }
      if (dto.productPrice !== undefined) {
        if (dto.productPrice === null) {
          throw new BadRequestException('El precio del producto no puede ser nulo.');
        }
        product.productPrice = roundMoney(dto.productPrice);
      }

      const saved = await this.productRepository.update(product);
      return { ...saved, productPrice: roundMoney(saved.productPrice) };
    } catch (error) {
      mapPgError(error, 'Error al actualizar el producto');
    }
  }

  async delete(productKey: number): Promise<{ message: string }> {
    const product = await this.productRepository.findById(productKey);
    if (!product) {
      throw new NotFoundException(`Producto #${productKey} no encontrado`);
    }
    if (product.charges && product.charges.length > 0) {
      throw new ConflictException(
        `No se puede eliminar el producto #${productKey} porque tiene ${product.charges.length} cargo(s) asociado(s).`,
      );
    }
    await this.productRepository.deleteById(productKey);
    return { message: `Producto #${productKey} eliminado exitosamente` };
  }
}
