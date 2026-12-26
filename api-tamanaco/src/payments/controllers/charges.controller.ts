import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import { ChargesService } from '../services/charges.service';
import { FinancesExportService } from '../services/finances-export.service';
import { CreateChargeDto } from '../dto/create-charge.dto';
import { UpdateChargeDto } from '../dto/update-charge.dto';
import {
  ChargesExportQueryDto,
  ChargesQueryDto,
} from '../dto/charges-query.dto';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { ChargeFilters } from '../repositories/charge.repository';
import { parseDateRange } from '../utils/date-range.util';

@Controller('charges')
export class ChargesController {
  constructor(
    private readonly chargesService: ChargesService,
    private readonly financesExportService: FinancesExportService,
  ) {}

  @RequirePermissions('payments:create')
  @Post()
  async create(@Body() dto: CreateChargeDto) {
    return await this.chargesService.create(dto);
  }

  @RequirePermissions('payments:read')
  @Get('export')
  async exportCharges(
    @Query() query: ChargesExportQueryDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const file = await this.financesExportService.exportCharges(query);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.filename}"`,
    );
    res.setHeader('Cache-Control', 'no-store');
    return new StreamableFile(file.buffer);
  }

  @RequirePermissions('payments:read')
  @Get()
  async findAll(@Query() query: ChargesQueryDto) {
    const range = parseDateRange(query.fromDate, query.toDate);
    const filters: ChargeFilters = {
      accountKey: query.accountKey,
      chargeStatus: query.chargeStatus,
      origin: query.origin,
      fromDate: range.fromDate,
      toDate: range.toDate,
    };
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
