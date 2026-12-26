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
import { PaymentsService } from '../services/payments.service';
import { CreatePaymentDto } from '../dto/create-payment.dto';
import { UpdatePaymentDto } from '../dto/update-payment.dto';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { PaymentFilters } from '../repositories/payment.repository';

@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @RequirePermissions('payments:create')
  @Post()
  async create(@Body() createPaymentDto: CreatePaymentDto) {
    return await this.paymentsService.create(createPaymentDto);
  }

  @RequirePermissions('payments:read')
  @Get()
  async findAll(
    @Query('accountKey') accountKeyRaw?: string,
    @Query('paymentMethodKey') paymentMethodKeyRaw?: string,
    @Query('badge') badge?: string,
    @Query('fromDate') fromDateRaw?: string,
    @Query('toDate') toDateRaw?: string,
  ) {
    const filters: PaymentFilters = {};
    if (accountKeyRaw !== undefined && accountKeyRaw !== '') {
      const parsed = Number(accountKeyRaw);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        throw new BadRequestException('accountKey debe ser un entero positivo.');
      }
      filters.accountKey = parsed;
    }
    if (paymentMethodKeyRaw !== undefined && paymentMethodKeyRaw !== '') {
      const parsed = Number(paymentMethodKeyRaw);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        throw new BadRequestException('paymentMethodKey debe ser un entero positivo.');
      }
      filters.paymentMethodKey = parsed;
    }
    if (badge) {
      filters.badge = badge;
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
