import { Injectable } from "@nestjs/common";
import { ProductRepository } from "../repositories/product.repository";


@Injectable()
export class ProductService {

    private readonly productRepository: ProductRepository;

    constructor(productRepository: ProductRepository) {
        this.productRepository = productRepository;
    }

    async create(product: any) {
        if (!product) {
            throw new Error('El cuerpo de la petición no puede estar vacío');
        }
        return await this.productRepository.create(product);
    }

    async findAll() {
        return await this.productRepository.findAll();
    }

    async findOne(productKey: number) {
        const product = await this.productRepository.findById(productKey);
        if (!product) {
            throw new Error(`Producto con productKey ${productKey} no encontrado`);
        }
        return product;
    }

    async delete(productKey: number) {
        const product = await this.productRepository.findById(productKey);
        if (!product) {
            throw new Error(`Producto con productKey ${productKey} no encontrado`);
        }
        await this.productRepository.deleteById(productKey);
        return { message: `Producto con productKey ${productKey} eliminado exitosamente` };
    }

}