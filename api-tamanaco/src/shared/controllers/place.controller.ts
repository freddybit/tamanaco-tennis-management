import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post } from '@nestjs/common';
import { PlaceService } from '../services/place.service';
import type { CreatePlaceDto } from '../dto/create-place.dto';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';

@Controller('place')
export class PlaceController {
  constructor(private readonly placeService: PlaceService) {}

  @RequirePermissions('accounts:manage')
  @Post()
  async create(@Body() place: CreatePlaceDto) {
    return await this.placeService.create(place);
  }

  @RequirePermissions('backoffice:access')
  @Get()
  async findAll() {
    return await this.placeService.findAll();
  }

  @RequirePermissions('backoffice:access')
  @Get(':placeKey')
  async findById(@Param('placeKey', ParseIntPipe) placeKey: number) {
    return await this.placeService.findById(placeKey);
  }

  @RequirePermissions('backoffice:access')
  @Get('parent/:parentKey')
  async findByParent(@Param('parentKey', ParseIntPipe) parentKey: number) {
    return await this.placeService.findByParent(parentKey);
  }

  @RequirePermissions('accounts:manage')
  @Delete(':placeKey')
  async delete(@Param('placeKey', ParseIntPipe) placeKey: number) {
    return await this.placeService.deleteById(placeKey);
  }
}
