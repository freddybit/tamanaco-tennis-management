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
import { PaymentMethodService } from '../services/payment-method.service';
import { CreatePaymentMethodDto } from '../dto/create-payment-method.dto';
import { UpdatePaymentMethodDto } from '../dto/update-payment-method.dto';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';

@Controller('payment-methods')
export class PaymentMethodsController {
  constructor(private readonly paymentMethodService: PaymentMethodService) {}

  @RequirePermissions('payments:create')
  @Post()
  async create(@Body() dto: CreatePaymentMethodDto) {
    return await this.paymentMethodService.create(dto);
  }

  @RequirePermissions('payments:read')
  @Get()
  async findAll() {
    return await this.paymentMethodService.findAll();
  }

  @RequirePermissions('payments:read')
  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number) {
    return await this.paymentMethodService.findOne(id);
  }

  @RequirePermissions('payments:update')
  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePaymentMethodDto,
  ) {
    return await this.paymentMethodService.update(id, dto);
  }

  @RequirePermissions('payments:delete')
  @Delete(':id')
  async delete(@Param('id', ParseIntPipe) id: number) {
    return await this.paymentMethodService.delete(id);
  }
}
