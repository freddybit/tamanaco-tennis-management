import { Module } from '@nestjs/common';
import { PaymentsService } from './services/payments.service';
import { PaymentsController } from './controllers/payments.controller';
import { Payment } from './entities/payment.entity';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PaymentMethod } from './entities/payment-method.entity';
import { Product } from './entities/product.entity';
import { Account } from './entities/account.entity';
import { Charge } from './entities/charge.entity';
import { PaymentAllocation } from './entities/payment-allocation.entity';
import { ProductsController } from './controllers/products.controller';
import { ProductRepository } from './repositories/product.repository';
import { PaymentRepository } from './repositories/payment.repository';
import { ProductService } from './services/product.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Payment,
      PaymentMethod,
      Product,
      Account,
      Charge,
      PaymentAllocation,
    ]),
  ],
  controllers: [PaymentsController, ProductsController],
  providers: [PaymentsService, ProductService, PaymentRepository, ProductRepository],
})
export class PaymentsModule {}
