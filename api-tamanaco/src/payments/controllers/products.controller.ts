import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ProductService } from '../services/product.service';
import { CreateProductDto } from '../dto/create-product.dto';
import { UpdateProductDto } from '../dto/update-product.dto';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';

@Controller('products')
export class ProductsController {
  constructor(private readonly productService: ProductService) {}

  @RequirePermissions('payments:create')
  @Post()
  async create(@Body() dto: CreateProductDto) {
    return await this.productService.create(dto);
  }

  @RequirePermissions('payments:read')
  @Get()
  async findAll() {
    return await this.productService.findAll();
  }

  @RequirePermissions('payments:read')
  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number) {
    return await this.productService.findOne(id);
  }

  @RequirePermissions('payments:update')
  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateProductDto,
  ) {
    return await this.productService.update(id, dto);
  }

  @RequirePermissions('payments:delete')
  @Delete(':id')
  async delete(@Param('id', ParseIntPipe) id: number) {
    return await this.productService.delete(id);
  }
}
