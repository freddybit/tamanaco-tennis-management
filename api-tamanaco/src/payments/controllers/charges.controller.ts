import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ChargesService } from '../services/charges.service';
import { CreateChargeDto } from '../dto/create-charge.dto';
import { UpdateChargeDto } from '../dto/update-charge.dto';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { ChargeFilters } from '../repositories/charge.repository';

@Controller('charges')
export class ChargesController {
  constructor(private readonly chargesService: ChargesService) {}

  @RequirePermissions('payments:create')
  @Post()
  async create(@Body() dto: CreateChargeDto) {
    return await this.chargesService.create(dto);
  }

  @RequirePermissions('payments:read')
  @Get()
  async findAll(
    @Query('accountKey') accountKeyRaw?: string,
    @Query('chargeStatus') chargeStatus?: string,
    @Query('origin') originRaw?: string,
    @Query('fromDate') fromDateRaw?: string,
    @Query('toDate') toDateRaw?: string,
  ) {
    const filters: ChargeFilters = {};
    if (accountKeyRaw !== undefined && accountKeyRaw !== '') {
      const parsed = Number(accountKeyRaw);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        throw new BadRequestException('accountKey debe ser un entero positivo.');
      }
      filters.accountKey = parsed;
    }
    if (chargeStatus) {
      filters.chargeStatus = chargeStatus;
    }
    if (originRaw === 'product' || originRaw === 'participation') {
      filters.origin = originRaw;
    }
    if (fromDateRaw) {
      const fromDate = new Date(fromDateRaw);
      if (Number.isNaN(fromDate.getTime())) {
        throw new BadRequestException('fromDate inválida.');
      }
      filters.fromDate = fromDate;
    }
    if (toDateRaw) {
      const toDate = new Date(toDateRaw);
      if (Number.isNaN(toDate.getTime())) {
        throw new BadRequestException('toDate inválida.');
      }
      filters.toDate = toDate;
    }
    return await this.chargesService.findAll(filters);
  }

  @RequirePermissions('payments:read')
  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number) {
    return await this.chargesService.findOne(id);
  }

  @RequirePermissions('payments:update')
  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateChargeDto,
  ) {
    return await this.chargesService.update(id, dto);
  }

  @RequirePermissions('payments:delete')
  @Delete(':id')
  async remove(@Param('id', ParseIntPipe) id: number) {
    return await this.chargesService.remove(id);
  }
}
