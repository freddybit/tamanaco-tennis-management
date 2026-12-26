import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { CreatePaymentDto } from '../dto/create-payment.dto';
import { UpdatePaymentDto } from '../dto/update-payment.dto';
import { PaymentAllocationInputDto } from '../dto/payment-allocation-input.dto';
import { PaymentFilters, PaymentRepository } from '../repositories/payment.repository';
import { FinancesLedgerService } from './finances-ledger.service';
import { Payment } from '../entities/payment.entity';
import { PaymentMethod } from '../entities/payment-method.entity';
import { Charge } from '../entities/charge.entity';
import { PaymentAllocation } from '../entities/payment-allocation.entity';
import {
  CurrencyBadge,
  LedgerMutationResultDto,
  PaymentDetailDto,
} from '../interfaces/finance.interfaces';
import { mapPaymentDetail } from '../utils/finance-mapper.util';
import {
  convertPaymentToUsd,
  fromCents,
  roundMoney,
  roundRate,
  toCents,
} from '../utils/money.util';
import { mapPgError } from '../utils/pg-error.util';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly paymentRepository: PaymentRepository,
    private readonly ledgerService: FinancesLedgerService,
    private readonly dataSource: DataSource,
  ) {}

  private async applyManualAllocations(
    manager: EntityManager,
    payment: Payment,
    allocations: PaymentAllocationInputDto[],
  ): Promise<number[]> {
    const paymentCents = toCents(payment.paymentAmount);
    const seenKeys = new Set<number>();
    let totalAppliedCents = 0;

    for (const item of allocations) {
      if (seenKeys.has(item.chargeKey)) {
        throw new BadRequestException(
          `El cargo #${item.chargeKey} está duplicado en la lista de imputaciones.`,
        );
      }
      seenKeys.add(item.chargeKey);
      const amountCents = toCents(item.amountApplied);
      if (amountCents <= 0) {
        throw new BadRequestException(
          `El monto imputado al cargo #${item.chargeKey} debe ser mayor a 0.`,
        );
      }
      totalAppliedCents += amountCents;
    }

    if (totalAppliedCents > paymentCents) {
      throw new BadRequestException(
        `La suma de las imputaciones manuales excede el monto convertido del pago ($${fromCents(paymentCents).toFixed(2)} USD).`,
      );
    }

    const chargeKeys = Array.from(seenKeys);
    const charges = await manager.find(Charge, {
      where: { chargeKey: In(chargeKeys) },
    });
    const chargeMap = new Map(charges.map((c) => [c.chargeKey, c]));

    const touchedChargeKeys: number[] = [];

    for (const item of allocations) {
      const charge = chargeMap.get(item.chargeKey);
      if (!charge) {
        throw new NotFoundException(`Cargo #${item.chargeKey} no encontrado`);
      }
      if (charge.account_accountKey !== payment.account_accountKey) {
        throw new BadRequestException(
          `El cargo #${item.chargeKey} no pertenece a la cuenta #${payment.account_accountKey}.`,
        );
      }
      if (charge.chargeStatus === 'CANCELLED' || charge.chargeStatus === 'PAID') {
        throw new BadRequestException(
          `El cargo #${item.chargeKey} está en estado ${charge.chargeStatus} y no admite imputaciones.`,
        );
      }
      if (toCents(item.amountApplied) > toCents(charge.balanceRemaining)) {
        throw new BadRequestException(
          `El monto imputado (${roundMoney(item.amountApplied)}) supera el saldo pendiente (${roundMoney(charge.balanceRemaining)}) del cargo #${item.chargeKey}.`,
        );
      }

      const newAlloc = manager.create(PaymentAllocation, {
        amountApplied: roundMoney(item.amountApplied),
        payment_paymentKey: payment.paymentKey,
        charge_chargeKey: charge.chargeKey,
      });
      await manager.save(PaymentAllocation, newAlloc);
      touchedChargeKeys.push(charge.chargeKey);
    }

    for (const key of touchedChargeKeys) {
      await this.ledgerService.reconcileCharge(manager, key);
    }

    return touchedChargeKeys;
  }

  private async applyFifoAllocations(
    manager: EntityManager,
    payment: Payment,
  ): Promise<number[]> {
    let remainingCents = toCents(payment.paymentAmount);
    if (remainingCents <= 0) {
      return [];
    }

    const openCharges = await manager.find(Charge, {
      where: {
        account_accountKey: payment.account_accountKey,
        chargeStatus: In(['PENDING', 'PARTIAL']),
      },
      order: { chargeDate: 'ASC', chargeKey: 'ASC' },
    });

    const touchedChargeKeys: number[] = [];

    for (const charge of openCharges) {
      if (remainingCents <= 0) break;

      const chargeRemainingCents = toCents(charge.balanceRemaining);
      if (chargeRemainingCents <= 0) continue;

      const applyCents = Math.min(remainingCents, chargeRemainingCents);
      const alloc = manager.create(PaymentAllocation, {
        amountApplied: fromCents(applyCents),
        payment_paymentKey: payment.paymentKey,
        charge_chargeKey: charge.chargeKey,
      });
      await manager.save(PaymentAllocation, alloc);
      touchedChargeKeys.push(charge.chargeKey);
      remainingCents -= applyCents;
    }

    for (const key of touchedChargeKeys) {
      await this.ledgerService.reconcileCharge(manager, key);
    }

    return touchedChargeKeys;
  }

  async create(dto: CreatePaymentDto): Promise<PaymentDetailDto> {
    if (!dto) {
      throw new BadRequestException('El cuerpo de la petición no puede estar vacío');
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    let savedPaymentKey: number;

    try {
      const account = await this.ledgerService.lockAccount(
        queryRunner.manager,
        dto.account_accountKey,
      );

      const method = await queryRunner.manager.findOne(PaymentMethod, {
        where: { payMetKey: dto.paymentMethod_payMetKey },
      });
      if (!method) {
        throw new NotFoundException(
          `Método de pago #${dto.paymentMethod_payMetKey} no encontrado`,
        );
      }

      const converted = convertPaymentToUsd(
        dto.originalAmount,
        dto.badge,
        dto.bolivarExchange,
      );

      const payment = queryRunner.manager.create(Payment, {
        paymentAmount: converted.paymentAmount,
        originalAmount: converted.originalAmount,
        paymentDate: dto.paymentDate ?? new Date(),
        bolivarExchange: converted.bolivarExchange,
        transmitter: dto.transmitter.trim(),
        receptor: dto.receptor.trim(),
        badge: converted.badge,
        paymentMethod_payMetKey: method.payMetKey,
        account_accountKey: account.accountKey,
      });

      const savedPayment = await queryRunner.manager.save(Payment, payment);
      savedPaymentKey = savedPayment.paymentKey;

      if (dto.allocations && dto.allocations.length > 0) {
        await this.applyManualAllocations(queryRunner.manager, savedPayment, dto.allocations);
      } else {
        await this.applyFifoAllocations(queryRunner.manager, savedPayment);
      }

      await this.ledgerService.recalculateAccountAndPlayerStatus(
        queryRunner.manager,
        account.accountKey,
      );

      await queryRunner.commitTransaction();
    } catch (error) {
      await queryRunner.rollbackTransaction();
      mapPgError(error, 'Error al registrar el pago');
    } finally {
      await queryRunner.release();
    }

    return await this.findOne(savedPaymentKey);
  }

  async findAll(filters?: PaymentFilters): Promise<PaymentDetailDto[]> {
    const payments = await this.paymentRepository.findAll(filters);
    return payments.map((p) => mapPaymentDetail(p, true));
  }

  async findOne(paymentKey: number): Promise<PaymentDetailDto> {
    const payment = await this.paymentRepository.findById(paymentKey);
    if (!payment) {
      throw new NotFoundException(`Pago #${paymentKey} no encontrado`);
    }
    return mapPaymentDetail(payment, true);
  }

  async update(paymentKey: number, dto: UpdatePaymentDto): Promise<PaymentDetailDto> {
    const existing = await this.paymentRepository.findById(paymentKey);
    if (!existing) {
      throw new NotFoundException(`Pago #${paymentKey} no encontrado`);
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      await this.ledgerService.lockAccount(queryRunner.manager, existing.account_accountKey);

      const payment = await queryRunner.manager.findOne(Payment, { where: { paymentKey } });
      if (!payment) {
        throw new NotFoundException(`Pago #${paymentKey} no encontrado`);
      }

      if (dto.paymentMethod_payMetKey !== undefined) {
        const method = await queryRunner.manager.findOne(PaymentMethod, {
          where: { payMetKey: dto.paymentMethod_payMetKey },
        });
        if (!method) {
          throw new NotFoundException(
            `Método de pago #${dto.paymentMethod_payMetKey} no encontrado`,
          );
        }
        payment.paymentMethod_payMetKey = method.payMetKey;
      }

      if (dto.originalAmount !== undefined && dto.originalAmount === null) {
        throw new BadRequestException('El monto recibido no puede ser nulo.');
      }
      if (dto.badge !== undefined && dto.badge === null) {
        throw new BadRequestException('La divisa (badge) no puede ser nula.');
      }
      if (dto.bolivarExchange !== undefined && dto.bolivarExchange === null) {
        throw new BadRequestException('La tasa de cambio no puede ser nula.');
      }
      if (dto.paymentDate !== undefined && dto.paymentDate === null) {
        throw new BadRequestException('La fecha del pago no puede ser nula.');
      }
      if (dto.transmitter !== undefined && (dto.transmitter === null || !dto.transmitter.trim())) {
        throw new BadRequestException('El emisor no puede ser vacío ni nulo.');
      }
      if (dto.receptor !== undefined && (dto.receptor === null || !dto.receptor.trim())) {
        throw new BadRequestException('El receptor no puede ser vacío ni nulo.');
      }

      const currentBadge = (payment.badge ?? '').toUpperCase() as CurrencyBadge;
      const nextBadge = dto.badge ?? currentBadge;
      const badgeChanged = dto.badge !== undefined && dto.badge !== currentBadge;

      if (
        badgeChanged &&
        (nextBadge === 'VES' || nextBadge === 'EUR') &&
        dto.bolivarExchange === undefined
      ) {
        throw new BadRequestException(
          'Debes indicar la nueva tasa de cambio al cambiar la divisa del pago.',
        );
      }

      const nextOriginal =
        dto.originalAmount !== undefined
          ? dto.originalAmount
          : roundMoney(payment.originalAmount);
      const nextRate =
        nextBadge === 'USD'
          ? dto.bolivarExchange !== undefined
            ? dto.bolivarExchange
            : 1
          : dto.bolivarExchange !== undefined
            ? dto.bolivarExchange
            : roundRate(payment.bolivarExchange);

      const converted = convertPaymentToUsd(nextOriginal, nextBadge, nextRate);

      const amountChanged =
        toCents(converted.paymentAmount) !== toCents(payment.paymentAmount);
      const shouldReallocate = amountChanged || dto.allocations !== undefined;

      if (shouldReallocate) {
        const previousAllocs = await queryRunner.manager.find(PaymentAllocation, {
          where: { payment_paymentKey: paymentKey },
        });
        const prevChargeKeys = Array.from(
          new Set(previousAllocs.map((a) => a.charge_chargeKey)),
        );
        await queryRunner.manager.delete(PaymentAllocation, { payment_paymentKey: paymentKey });
        for (const chargeKey of prevChargeKeys) {
          await this.ledgerService.reconcileCharge(queryRunner.manager, chargeKey);
        }
      }

      payment.originalAmount = converted.originalAmount;
      payment.paymentAmount = converted.paymentAmount;
      payment.bolivarExchange = converted.bolivarExchange;
      payment.badge = converted.badge;

      if (dto.paymentDate !== undefined) {
        payment.paymentDate = dto.paymentDate;
      }
      if (dto.transmitter !== undefined) {
        payment.transmitter = dto.transmitter.trim();
      }
      if (dto.receptor !== undefined) {
        payment.receptor = dto.receptor.trim();
      }

      const savedPayment = await queryRunner.manager.save(Payment, payment);

      if (shouldReallocate) {
        if (dto.allocations && dto.allocations.length > 0) {
          await this.applyManualAllocations(queryRunner.manager, savedPayment, dto.allocations);
        } else {
          await this.applyFifoAllocations(queryRunner.manager, savedPayment);
        }
      }

      await this.ledgerService.recalculateAccountAndPlayerStatus(
        queryRunner.manager,
        existing.account_accountKey,
      );

      await queryRunner.commitTransaction();
    } catch (error) {
      await queryRunner.rollbackTransaction();
      mapPgError(error, 'Error al actualizar el pago');
    } finally {
      await queryRunner.release();
    }

    return await this.findOne(paymentKey);
  }

  async remove(paymentKey: number): Promise<LedgerMutationResultDto> {
    const existing = await this.paymentRepository.findById(paymentKey);
    if (!existing) {
      throw new NotFoundException(`Pago #${paymentKey} no encontrado`);
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      await this.ledgerService.lockAccount(queryRunner.manager, existing.account_accountKey);

      const lockedPayment = await queryRunner.manager.findOne(Payment, {
        where: { paymentKey },
      });
      if (!lockedPayment) {
        throw new NotFoundException(`Pago #${paymentKey} no encontrado`);
      }

      const previousAllocs = await queryRunner.manager.find(PaymentAllocation, {
        where: { payment_paymentKey: paymentKey },
      });
      const affectedChargeKeys = Array.from(
        new Set(previousAllocs.map((a) => a.charge_chargeKey)),
      );

      await queryRunner.manager.delete(PaymentAllocation, { payment_paymentKey: paymentKey });
      await queryRunner.manager.delete(Payment, { paymentKey });

      for (const chargeKey of affectedChargeKeys) {
        await this.ledgerService.reconcileCharge(queryRunner.manager, chargeKey);
      }

      const { account, delinquencyStatus } =
        await this.ledgerService.recalculateAccountAndPlayerStatus(
          queryRunner.manager,
          existing.account_accountKey,
        );

      await queryRunner.commitTransaction();
      return {
        message: `Pago #${paymentKey} eliminado exitosamente`,
        accountBalance: roundMoney(account.balance),
        delinquencyStatus,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      mapPgError(error, 'Error al eliminar el pago');
    } finally {
      await queryRunner.release();
    }
  }
}
