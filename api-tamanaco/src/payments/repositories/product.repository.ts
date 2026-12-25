import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Product } from "../entities/product.entity";
import { Repository } from "typeorm";

@Injectable()
export class ProductRepository {

    private readonly typeOrmRepository: Repository<Product>;

    constructor(
        @InjectRepository(Product)
        typeOrmRepository: Repository<Product>
    ) {
        this.typeOrmRepository = typeOrmRepository;
    }

    async create(product: Product) {
        const newProduct = this.typeOrmRepository.create(product);
        return await this.typeOrmRepository.save(newProduct);
    }

    async findById(productKey: number): Promise<Product | null> {
        return await this.typeOrmRepository.findOne({
            where: { productKey },
            relations: {
                charges: true
            }
        });
    }

    async findAll(): Promise<Product[]> {
        return await this.typeOrmRepository.find();
    }

    async update(updateProduct: Product) {
        await this.typeOrmRepository.update(
            { productKey: updateProduct.productKey },
            {
                productDescription: updateProduct.productDescription,
                productObservation: updateProduct.productObservation,
                productPrice: updateProduct.productPrice,
                productDate: updateProduct.productDate
            }
        );
    }

    async deleteById(productKey: number) {
        await this.typeOrmRepository.delete({ productKey });
    }

}