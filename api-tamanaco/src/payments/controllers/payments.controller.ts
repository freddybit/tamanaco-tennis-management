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
import { PaymentsService } from '../services/payments.service';
import { FinancesExportService } from '../services/finances-export.service';
import { CreatePaymentDto } from '../dto/create-payment.dto';
import { UpdatePaymentDto } from '../dto/update-payment.dto';
import {
  PaymentsExportQueryDto,
  PaymentsQueryDto,
} from '../dto/payments-query.dto';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { PaymentFilters } from '../repositories/payment.repository';
import { parseDateRange } from '../utils/date-range.util';

@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly paymentsService: PaymentsService,
    private readonly financesExportService: FinancesExportService,
  ) {}

  @RequirePermissions('payments:create')
  @Post()
  async create(@Body() createPaymentDto: CreatePaymentDto) {
    return await this.paymentsService.create(createPaymentDto);
  }

  @RequirePermissions('payments:read')
  @Get('export')
  async exportPayments(
    @Query() query: PaymentsExportQueryDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const file = await this.financesExportService.exportPayments(query);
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
  async findAll(@Query() query: PaymentsQueryDto) {
    const range = parseDateRange(query.fromDate, query.toDate);
    const filters: PaymentFilters = {
      accountKey: query.accountKey,
      paymentMethodKey: query.paymentMethodKey,
      badge: query.badge,
      fromDate: range.fromDate,
      toDate: range.toDate,
    };

    return await this.paymentsService.findAll(filters);
  }

  @RequirePermissions('payments:read')
  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number) {
    return await this.paymentsService.findOne(id);
  }

  @RequirePermissions('payments:update')
  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updatePaymentDto: UpdatePaymentDto,
  ) {
    return await this.paymentsService.update(id, updatePaymentDto);
  }

  @RequirePermissions('payments:delete')
  @Delete(':id')
  async remove(@Param('id', ParseIntPipe) id: number) {
    return await this.paymentsService.remove(id);
  }
}
