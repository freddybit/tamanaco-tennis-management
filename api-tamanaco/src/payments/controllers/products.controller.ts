import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ProductService } from '../services/product.service';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';

@Controller('products')
export class ProductsController {
  private readonly productService: ProductService;

  constructor(productService: ProductService) {
    this.productService = productService;
  }

  @RequirePermissions('payments:create')
  @Post()
  async create(@Body() product: any) {
    return await this.productService.create(product);
  }

  @RequirePermissions('payments:read')
  @Get()
  async findAll() {
    return await this.productService.findAll();
  }

  @RequirePermissions('payments:read')
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return await this.productService.findOne(+id);
  }

  @RequirePermissions('payments:delete')
  @Delete(':id')
  async delete(@Param('id') id: string) {
    return await this.productService.delete(+id);
  }
}
