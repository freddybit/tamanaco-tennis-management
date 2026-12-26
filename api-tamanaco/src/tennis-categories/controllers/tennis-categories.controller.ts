import { Controller, Get, Post, Body, Patch, Param, Delete } from '@nestjs/common';
import { TennisCategoriesService } from '../services/tennis-categories.service';
import type { CreateTennisCategoryDto } from '../dto/create-tennis-category.dto';
import type { UpdateTennisCategoryDto } from '../dto/update-tennis-category.dto';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';

@Controller('tennis-categories')
export class TennisCategoriesController {
  constructor(private readonly tennisCategoriesService: TennisCategoriesService) {}

  @RequirePermissions('categories:create')
  @Post()
  async create(@Body() createTennisCategoryDto: CreateTennisCategoryDto) {
    return this.tennisCategoriesService.create(createTennisCategoryDto);
  }

  @RequirePermissions('categories:read')
  @Get()
  async findAll() {
    return this.tennisCategoriesService.findAll();
  }

  @RequirePermissions('categories:read')
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.tennisCategoriesService.findOne(+id);
  }

  @RequirePermissions('categories:update')
  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() updateTennisCategoryDto: UpdateTennisCategoryDto,
  ) {
    return this.tennisCategoriesService.update(+id, updateTennisCategoryDto);
  }

  @RequirePermissions('categories:delete')
  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.tennisCategoriesService.remove(+id);
  }
}
