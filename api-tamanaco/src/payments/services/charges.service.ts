import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Charge } from '../entities/charge.entity';
import { Product } from '../entities/product.entity';
import { Participation } from '../../tournaments/entities/participation.entity';
import { PaymentAllocation } from '../entities/payment-allocation.entity';
import { ChargeFilters, ChargeRepository } from '../repositories/charge.repository';
import { FinancesLedgerService } from './finances-ledger.service';
import { CreateChargeDto } from '../dto/create-charge.dto';
import { UpdateChargeDto } from '../dto/update-charge.dto';
import { ChargeDetailDto, LedgerMutationResultDto } from '../interfaces/finance.interfaces';
import { mapChargeDetail } from '../utils/finance-mapper.util';
import { roundMoney, toCents } from '../utils/money.util';
import { mapPgError } from '../utils/pg-error.util';

@Injectable()
export class ChargesService {
  constructor(
    private readonly chargeRepository: ChargeRepository,
    private readonly ledgerService: FinancesLedgerService,
    private readonly dataSource: DataSource,
  ) {}

  async create(dto: CreateChargeDto): Promise<ChargeDetailDto> {
    const hasProduct = dto.product_productKey !== null && dto.product_productKey !== undefined;
    const hasParticipation =
      dto.participation_parKey !== null && dto.participation_parKey !== undefined;

    if (hasProduct === hasParticipation) {
      throw new BadRequestException(
        'El cargo debe asociarse exactamente a un producto o a una participación, nunca ambos ni ninguno.',
      );
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    let savedChargeKey: number;

    try {
      const account = await this.ledgerService.lockAccount(
        queryRunner.manager,
        dto.account_accountKey,
      );

      if (account.statusAccount !== 'ACTIVE') {
        throw new ConflictException(
          `La cuenta #${account.accountKey} no está activa (${account.statusAccount}) y no admite nuevos cargos.`,
        );
      }

      let resolvedAmount: number;

      if (hasProduct) {
        const product = await queryRunner.manager.findOne(Product, {
          where: { productKey: dto.product_productKey! },
        });
        if (!product) {
          throw new NotFoundException(`Producto #${dto.product_productKey} no encontrado`);
        }
        resolvedAmount = roundMoney(dto.chargeAmount ?? product.productPrice);
      } else {
        const participation = await queryRunner.manager.findOne(Participation, {
          where: { partKey: dto.participation_parKey! },
          relations: { double: { playerDoubles: true } },
        });
        if (!participation) {
          throw new NotFoundException(
            `Participación #${dto.participation_parKey} no encontrada`,
          );
        }
        const belongsToAccountPlayer =
          participation.player_profileKey === account.player_profileKey ||
          (participation.double?.playerDoubles?.some(
            (pd) => pd.player_profileKey === account.player_profileKey,
          ) ??
            false);
        if (!belongsToAccountPlayer) {
          throw new BadRequestException(
            `La participación #${participation.partKey} no pertenece al jugador titular de la cuenta #${account.accountKey}.`,
          );
        }
        const existingCharge = await queryRunner.manager.findOne(Charge, {
          where: {
            participation_parKey: participation.partKey,
            account_accountKey: account.accountKey,
          },
        });
        if (existingCharge) {
          throw new ConflictException(
            `La participación #${participation.partKey} ya tiene un cargo asociado (#${existingCharge.chargeKey}) en la cuenta #${account.accountKey}.`,
          );
        }
        resolvedAmount = roundMoney(dto.chargeAmount ?? participation.tournamentAmount);
      }

      if (toCents(resolvedAmount) <= 0) {
        throw new BadRequestException('El monto del cargo debe ser mayor a 0.');
      }

      const charge = queryRunner.manager.create(Charge, {
        chargeAmount: resolvedAmount,
        chargeDate: dto.chargeDate ?? new Date(),
        chargeStatus: 'PENDING',
        paidAmount: 0,
        balanceRemaining: resolvedAmount,
        currency: 'USD',
        product_productKey: hasProduct ? dto.product_productKey! : null,
        participation_parKey: hasParticipation ? dto.participation_parKey! : null,
        account_accountKey: account.accountKey,
      });

      const savedCharge = await queryRunner.manager.save(Charge, charge);
      savedChargeKey = savedCharge.chargeKey;

      await this.ledgerService.applyAvailableCreditToCharge(
        queryRunner.manager,
        account.accountKey,
        savedCharge,
      );

      await this.ledgerService.recalculateAccountAndPlayerStatus(
        queryRunner.manager,
        account.accountKey,
      );

      await queryRunner.commitTransaction();
    } catch (error) {
      await queryRunner.rollbackTransaction();
      mapPgError(error, 'Error al crear el cargo');
    } finally {
      await queryRunner.release();
    }

    return await this.findOne(savedChargeKey);
  }

  async findAll(filters?: ChargeFilters): Promise<ChargeDetailDto[]> {
    const charges = await this.chargeRepository.findAll(filters);
    return charges.map((c) => mapChargeDetail(c, true));
  }

  async findOne(chargeKey: number): Promise<ChargeDetailDto> {
    const charge = await this.chargeRepository.findById(chargeKey);
    if (!charge) {
      throw new NotFoundException(`Cargo #${chargeKey} no encontrado`);
    }
    return mapChargeDetail(charge, true);
  }

  async update(chargeKey: number, dto: UpdateChargeDto): Promise<ChargeDetailDto> {
    const existing = await this.chargeRepository.findById(chargeKey);
    if (!existing) {
      throw new NotFoundException(`Cargo #${chargeKey} no encontrado`);
    }

    if (existing.chargeStatus === 'CANCELLED') {
      throw new BadRequestException(
        `El cargo #${chargeKey} ya está anulado (CANCELLED) y no puede modificarse.`,
      );
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      await this.ledgerService.lockAccount(queryRunner.manager, existing.account_accountKey);

      const charge = await queryRunner.manager.findOne(Charge, { where: { chargeKey } });
      if (!charge) {
        throw new NotFoundException(`Cargo #${chargeKey} no encontrado`);
      }

      if (charge.chargeStatus === 'CANCELLED') {
        throw new BadRequestException(
          `El cargo #${chargeKey} ya está anulado (CANCELLED) y no puede modificarse.`,
        );
      }

      if (dto.chargeStatus === 'CANCELLED') {
        await queryRunner.manager.delete(PaymentAllocation, { charge_chargeKey: chargeKey });
        charge.chargeStatus = 'CANCELLED';
        charge.paidAmount = 0;
        charge.balanceRemaining = 0;
        if (dto.chargeDate !== undefined) {
          charge.chargeDate = dto.chargeDate;
        }
        await queryRunner.manager.save(Charge, charge);
      } else {
        const previousAmountCents = toCents(charge.chargeAmount);
        const previousPaidCents = toCents(charge.paidAmount);

        if (dto.chargeDate !== undefined) {
          charge.chargeDate = dto.chargeDate;
        }
        if (dto.chargeAmount !== undefined) {
          const newAmount = roundMoney(dto.chargeAmount);
          if (toCents(newAmount) <= 0) {
            throw new BadRequestException('El monto del cargo debe ser mayor a 0.');
          }
          charge.chargeAmount = newAmount;
        }

        const savedCharge = await queryRunner.manager.save(Charge, charge);
        const newAmountCents = toCents(savedCharge.chargeAmount);

        if (dto.chargeAmount !== undefined && newAmountCents < previousPaidCents) {
          // Revert allocations on this charge and re-apply available credit cleanly up to the new lower amount
          await queryRunner.manager.delete(PaymentAllocation, { charge_chargeKey: chargeKey });
          await this.ledgerService.reconcileCharge(queryRunner.manager, chargeKey);
          await this.ledgerService.applyAvailableCreditToCharge(
            queryRunner.manager,
            savedCharge.account_accountKey,
            savedCharge,
          );
        } else if (dto.chargeAmount !== undefined && newAmountCents > previousAmountCents) {
          await this.ledgerService.reconcileCharge(queryRunner.manager, chargeKey);
          await this.ledgerService.applyAvailableCreditToCharge(
            queryRunner.manager,
            savedCharge.account_accountKey,
            savedCharge,
          );
        } else {
          await this.ledgerService.reconcileCharge(queryRunner.manager, chargeKey);
        }
      }

      await this.ledgerService.recalculateAccountAndPlayerStatus(
        queryRunner.manager,
        existing.account_accountKey,
      );

      await queryRunner.commitTransaction();
    } catch (error) {
      await queryRunner.rollbackTransaction();
      mapPgError(error, 'Error al actualizar el cargo');
    } finally {
      await queryRunner.release();
    }

    return await this.findOne(chargeKey);
  }

  async remove(chargeKey: number): Promise<LedgerMutationResultDto> {
    const existing = await this.chargeRepository.findById(chargeKey);
    if (!existing) {
      throw new NotFoundException(`Cargo #${chargeKey} no encontrado`);
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      await this.ledgerService.lockAccount(queryRunner.manager, existing.account_accountKey);

      const lockedCharge = await queryRunner.manager.findOne(Charge, {
        where: { chargeKey },
      });
      if (!lockedCharge) {
        throw new NotFoundException(`Cargo #${chargeKey} no encontrado`);
      }

      await queryRunner.manager.delete(PaymentAllocation, { charge_chargeKey: chargeKey });
      await queryRunner.manager.delete(Charge, { chargeKey });

      const { account, delinquencyStatus } =
        await this.ledgerService.recalculateAccountAndPlayerStatus(
          queryRunner.manager,
          existing.account_accountKey,
        );

      await queryRunner.commitTransaction();
      return {
        message: `Cargo #${chargeKey} eliminado exitosamente`,
        accountBalance: roundMoney(account.balance),
        delinquencyStatus,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      mapPgError(error, 'Error al eliminar el cargo');
    } finally {
      await queryRunner.release();
    }
  }
}
