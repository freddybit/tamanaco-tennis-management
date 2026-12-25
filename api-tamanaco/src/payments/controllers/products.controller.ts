import { Body, Controller, Delete, Get, Injectable, Param, Post } from "@nestjs/common";
import { ProductService } from "../services/product.service";

@Controller('products')
export class ProductsController {
    
    private readonly productService: ProductService;

    constructor(productService: ProductService) {
        this.productService = productService;
    }

    @Post()
    async create(@Body() product: any) {
        return await this.productService.create(product);
    }

    @Get()
    async findAll() {
        return await this.productService.findAll();
    }

    @Get(':id')
    async findOne(@Param('id') id: string) {
        return await this.productService.findOne(+id);
    }

    @Delete(':id')
    async delete(@Param('id') id: string) {
        return await this.productService.delete(+id);
    }
}