import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PaymentsService } from './services/payments.service';
import { PaymentsController } from './controllers/payments.controller';
import { Payment } from './entities/payment.entity';
import { PaymentMethod } from './entities/payment-method.entity';
import { Product } from './entities/product.entity';
import { Account } from './entities/account.entity';
import { Charge } from './entities/charge.entity';
import { PaymentAllocation } from './entities/payment-allocation.entity';
import { Participation } from '../tournaments/entities/participation.entity';
import { PlayerStatus } from '../shared/entities/player-status.entity';
import { Status } from '../shared/entities/status.entity';
import { Player } from '../players/entities/player.entity';
import { ProductsController } from './controllers/products.controller';
import { PaymentMethodsController } from './controllers/payment-methods.controller';
import { FinancesAccountsController } from './controllers/finances-accounts.controller';
import { ChargesController } from './controllers/charges.controller';
import { ProductRepository } from './repositories/product.repository';
import { PaymentRepository } from './repositories/payment.repository';
import { PaymentMethodRepository } from './repositories/payment-method.repository';
import { AccountRepository } from './repositories/account.repository';
import { ChargeRepository } from './repositories/charge.repository';
import { PaymentAllocationRepository } from './repositories/payment-allocation.repository';
import { ProductService } from './services/product.service';
import { PaymentMethodService } from './services/payment-method.service';
import { FinancesAccountsService } from './services/finances-accounts.service';
import { FinancesLedgerService } from './services/finances-ledger.service';
import { FinancesExportService } from './services/finances-export.service';
import { StatementExportService } from './services/statement-export.service';
import { ChargesService } from './services/charges.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Payment,
      PaymentMethod,
      Product,
      Account,
      Charge,
      PaymentAllocation,
      Participation,
      PlayerStatus,
      Status,
      Player,
    ]),
  ],
  controllers: [
    PaymentsController,
    ChargesController,
    ProductsController,
    PaymentMethodsController,
    FinancesAccountsController,
  ],
  providers: [
    PaymentsService,
    ChargesService,
    ProductService,
    PaymentMethodService,
    FinancesAccountsService,
    FinancesLedgerService,
    FinancesExportService,
    StatementExportService,
    PaymentRepository,
    ChargeRepository,
    PaymentAllocationRepository,
    ProductRepository,
    PaymentMethodRepository,
    AccountRepository,
  ],
  exports: [FinancesLedgerService],
})
export class PaymentsModule {}
