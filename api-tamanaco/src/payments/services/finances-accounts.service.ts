import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Account } from '../entities/account.entity';
import { AccountRepository } from '../repositories/account.repository';
import { FinancesLedgerService } from './finances-ledger.service';
import { UpdateFinanceAccountDto } from '../dto/update-finance-account.dto';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';
import {
  AccountMovementDto,
  AvailableParticipationDto,
  FinanceAccountDetailDto,
  FinanceAccountListItemDto,
  FinancesSummaryDto,
  PlayerAccountStatementDto,
  PlayerSelfAccountDto,
} from '../interfaces/finance.interfaces';
import { StatementQueryDto } from '../dto/statement-query.dto';
import { formatUtcDateIso, parseDateRange } from '../utils/date-range.util';
import {
  computeAvailableCredit,
  mapChargeDetail,
  mapPaymentDetail,
  mapPlayerBrief,
  resolveDelinquencyStatus,
} from '../utils/finance-mapper.util';
import { fromCents, roundMoney, toCents } from '../utils/money.util';
import { mapPgError } from '../utils/pg-error.util';

@Injectable()
export class FinancesAccountsService {
  constructor(
    private readonly accountRepository: AccountRepository,
    private readonly ledgerService: FinancesLedgerService,
    private readonly dataSource: DataSource,
  ) {}

  private buildListItem(account: Account): FinanceAccountListItemDto {
    const charges = account.charges ?? [];
    const payments = account.payments ?? [];
    const nonCancelledCharges = charges.filter((c) => c.chargeStatus !== 'CANCELLED');
    const openChargesCount = nonCancelledCharges.filter(
      (c) => c.chargeStatus === 'PENDING' || c.chargeStatus === 'PARTIAL',
    ).length;

    const totalChargedCents = nonCancelledCharges.reduce(
      (sum, c) => sum + toCents(c.chargeAmount),
      0,
    );
    const totalPaidCents = payments.reduce((sum, p) => sum + toCents(p.paymentAmount), 0);
    const balance = roundMoney(account.balance);
    const creditLimit = roundMoney(account.creditLimit);

    return {
      accountKey: account.accountKey,
      accountNumber: account.accountNumber,
      statusAccount: account.statusAccount,
      balance,
      creditLimit,
      availableCredit: computeAvailableCredit(balance, creditLimit),
      currency: account.currency,
      lastPaymentDate: account.lastPaymentDate,
      lastChargeDate: account.lastChargeDate,
      player: mapPlayerBrief(account.player),
      delinquencyStatus: resolveDelinquencyStatus(account),
      openChargesCount,
      totalCharged: fromCents(totalChargedCents),
      totalPaid: fromCents(totalPaidCents),
    };
  }

  private buildDetail(account: Account): FinanceAccountDetailDto {
    const base = this.buildListItem(account);
    const charges = [...(account.charges ?? [])]
      .sort((a, b) => {
        const diff = new Date(b.chargeDate).getTime() - new Date(a.chargeDate).getTime();
        return diff !== 0 ? diff : b.chargeKey - a.chargeKey;
      })
      .map((c) => mapChargeDetail(c));

    const payments = [...(account.payments ?? [])]
      .sort((a, b) => {
        const diff = new Date(b.paymentDate).getTime() - new Date(a.paymentDate).getTime();
        return diff !== 0 ? diff : b.paymentKey - a.paymentKey;
      })
      .map((p) => mapPaymentDetail(p));

    return {
      ...base,
      createdAt: account.createdAt,
      updatedAt: account.updatedAt,
      charges,
      payments,
    };
  }

  async getSummary(): Promise<FinancesSummaryDto> {
    const accounts = await this.accountRepository.findAllWithSummary();

    let totalReceivableCents = 0;
    let totalCreditCents = 0;
    let totalCollectedCents = 0;
    let delinquentPlayersCount = 0;
    let upToDatePlayersCount = 0;
    let openChargesCount = 0;

    for (const account of accounts) {
      const balanceCents = toCents(account.balance);
      if (balanceCents < 0) {
        totalReceivableCents += Math.abs(balanceCents);
      } else if (balanceCents > 0) {
        totalCreditCents += balanceCents;
      }

      const paymentsCents = (account.payments ?? []).reduce(
        (sum, p) => sum + toCents(p.paymentAmount),
        0,
      );
      totalCollectedCents += paymentsCents;

      const status = resolveDelinquencyStatus(account);
      if (status === 'Moroso') {
        delinquentPlayersCount += 1;
      } else {
        upToDatePlayersCount += 1;
      }

      openChargesCount += (account.charges ?? []).filter(
        (c) => c.chargeStatus === 'PENDING' || c.chargeStatus === 'PARTIAL',
      ).length;
    }

    return {
      totalReceivable: fromCents(totalReceivableCents),
      totalCreditBalance: fromCents(totalCreditCents),
      totalCollected: fromCents(totalCollectedCents),
      delinquentPlayersCount,
      upToDatePlayersCount,
      totalAccountsCount: accounts.length,
      openChargesCount,
      currency: 'USD',
    };
  }

  async listAccounts(filters?: {
    status?: string;
    search?: string;
  }): Promise<FinanceAccountListItemDto[]> {
    const accounts = await this.accountRepository.findAllWithSummary();
    let items = accounts.map((a) => this.buildListItem(a));

    if (filters?.status && (filters.status === 'Moroso' || filters.status === 'Al día')) {
      items = items.filter((item) => item.delinquencyStatus === filters.status);
    }

    if (filters?.search?.trim()) {
      const q = filters.search.trim().toLowerCase();
      items = items.filter(
        (item) =>
          item.player.fullName.toLowerCase().includes(q) ||
          (item.player.docNumber ?? '').toLowerCase().includes(q) ||
          String(item.accountNumber).includes(q),
      );
    }

    return items;
  }

  async getAccountById(accountKey: number): Promise<FinanceAccountDetailDto> {
    const account = await this.accountRepository.findDetailById(accountKey);
    if (!account) {
      throw new NotFoundException(`Cuenta financiera #${accountKey} no encontrada`);
    }
    return this.buildDetail(account);
  }

  async getAccountByPlayerKey(
    playerKey: number,
    user: AuthUserDto,
  ): Promise<FinanceAccountDetailDto> {
    const hasGlobalRead = user.permissions.includes('payments:read');
    if (!hasGlobalRead && user.playerKey !== playerKey) {
      throw new ForbiddenException(
        'No tienes permisos para consultar la cuenta financiera de otro jugador.',
      );
    }

    const account = await this.accountRepository.findDetailByPlayerKey(playerKey);
    if (!account) {
      throw new NotFoundException(
        `No se encontró cuenta financiera para el jugador #${playerKey}`,
      );
    }
    return this.buildDetail(account);
  }

  async getMyAccount(user: AuthUserDto): Promise<PlayerSelfAccountDto> {
    if (user.playerKey == null) {
      throw new NotFoundException(
        'El perfil autenticado no tiene un jugador vinculado.',
      );
    }

    const account = await this.accountRepository.findDetailByPlayerKey(user.playerKey);
    if (!account) {
      throw new NotFoundException(
        'No se encontró una cuenta financiera asociada a tu perfil de jugador.',
      );
    }

    const detail = this.buildDetail(account);
    const pendingCharges = detail.charges.filter(
      (c) => c.chargeStatus === 'PENDING' || c.chargeStatus === 'PARTIAL',
    );
    const completedCharges = detail.charges.filter((c) => c.chargeStatus === 'PAID');
    const totalPendingCents = pendingCharges.reduce(
      (sum, c) => sum + toCents(c.balanceRemaining),
      0,
    );

    return {
      account: {
        accountKey: detail.accountKey,
        accountNumber: detail.accountNumber,
        statusAccount: detail.statusAccount,
        balance: detail.balance,
        creditLimit: detail.creditLimit,
        availableCredit: detail.availableCredit,
        currency: detail.currency,
        lastPaymentDate: detail.lastPaymentDate,
        lastChargeDate: detail.lastChargeDate,
        createdAt: detail.createdAt,
        updatedAt: detail.updatedAt,
        player_profileKey: account.player_profileKey,
      },
      player: detail.player,
      delinquencyStatus: detail.delinquencyStatus,
      totalPending: fromCents(totalPendingCents),
      pendingCharges,
      completedCharges,
      payments: detail.payments,
    };
  }

  private buildAccountStatement(
    account: Account,
    query?: StatementQueryDto,
  ): PlayerAccountStatementDto {
    const range = parseDateRange(query?.fromDate, query?.toDate);
    const detail = this.buildDetail(account);

    const allCharges = detail.charges;
    const allPayments = detail.payments;
    const fromTime = range.fromDate?.getTime() ?? null;
    const toTime = range.toDate?.getTime() ?? null;

    let openingBalanceCents = 0;
    if (fromTime !== null) {
      for (const p of allPayments) {
        if (new Date(p.paymentDate).getTime() < fromTime) {
          openingBalanceCents += toCents(p.paymentAmount);
        }
      }
      for (const c of allCharges) {
        if (c.chargeStatus !== 'CANCELLED' && new Date(c.chargeDate).getTime() < fromTime) {
          openingBalanceCents -= toCents(c.chargeAmount);
        }
      }
    }

    const inPeriod = (dateValue: Date | string): boolean => {
      const ts = new Date(dateValue).getTime();
      if (fromTime !== null && ts < fromTime) return false;
      if (toTime !== null && ts > toTime) return false;
      return true;
    };

    const chargesInPeriod = allCharges.filter((c) => inPeriod(c.chargeDate));
    const paymentsInPeriod = allPayments.filter((p) => inPeriod(p.paymentDate));

    type RawMovement = {
      timestamp: number;
      priority: number;
      entityKey: number;
      date: Date;
      type: AccountMovementDto['type'];
      reference: string;
      description: string;
      originLabel: string;
      amountCents: number;
      originalChargeAmount?: number;
      status: string;
    };

    const rawMovements: RawMovement[] = [];

    const chargeStatusLabelEs: Record<string, string> = {
      PENDING: 'Pendiente',
      PARTIAL: 'Abonado',
      PAID: 'Pagado',
      CANCELLED: 'Anulado',
    };

    for (const c of chargesInPeriod) {
      const isCancelled = c.chargeStatus === 'CANCELLED';
      rawMovements.push({
        timestamp: new Date(c.chargeDate).getTime(),
        priority: isCancelled ? 1 : 0,
        entityKey: c.chargeKey,
        date: new Date(c.chargeDate),
        type: isCancelled ? 'CHARGE_CANCELLED' : 'CHARGE',
        reference: `Cargo #${c.chargeKey}`,
        description: c.description,
        originLabel: c.originLabel,
        amountCents: toCents(c.chargeAmount),
        ...(isCancelled ? { originalChargeAmount: c.chargeAmount } : {}),
        status: chargeStatusLabelEs[c.chargeStatus] ?? c.chargeStatus,
      });
    }

    for (const p of paymentsInPeriod) {
      const upperBadge = (p.badge ?? '').toUpperCase();
      const description =
        upperBadge === 'VES'
          ? `Pago recibido: Bs. ${p.originalAmount.toFixed(2)} (VES · tasa ${p.bolivarExchange.toFixed(4)})`
          : upperBadge === 'EUR'
            ? `Pago recibido: €${p.originalAmount.toFixed(2)} (EUR · tasa ${p.bolivarExchange.toFixed(4)})`
            : `Pago recibido: $${p.originalAmount.toFixed(2)} (USD)`;

      rawMovements.push({
        timestamp: new Date(p.paymentDate).getTime(),
        priority: 2,
        entityKey: p.paymentKey,
        date: new Date(p.paymentDate),
        type: 'PAYMENT',
        reference: `Pago #${p.paymentKey}`,
        description,
        originLabel: p.paymentMethodName ?? 'Pago',
        amountCents: toCents(p.paymentAmount),
        status: p.unallocatedAmount > 0 ? 'Con saldo a favor' : 'Aplicado',
      });
    }

    rawMovements.sort((a, b) => {
      if (a.timestamp !== b.timestamp) return a.timestamp - b.timestamp;
      if (a.priority !== b.priority) return a.priority - b.priority;
      return a.entityKey - b.entityKey;
    });

    let runningCents = openingBalanceCents;
    let totalChargesCents = 0;
    let totalPaymentsCents = 0;
    let cancelledChargesCount = 0;

    const movements: AccountMovementDto[] = rawMovements.map((m) => {
      let debitUsd = 0;
      let creditUsd = 0;

      if (m.type === 'CHARGE') {
        debitUsd = fromCents(m.amountCents);
        runningCents -= m.amountCents;
        totalChargesCents += m.amountCents;
      } else if (m.type === 'PAYMENT') {
        creditUsd = fromCents(m.amountCents);
        runningCents += m.amountCents;
        totalPaymentsCents += m.amountCents;
      } else {
        cancelledChargesCount += 1;
      }

      return {
        date: m.date,
        type: m.type,
        reference: m.reference,
        description: m.description,
        originLabel: m.originLabel,
        debitUsd,
        creditUsd,
        ...(m.originalChargeAmount !== undefined
          ? { originalChargeAmount: m.originalChargeAmount }
          : {}),
        runningBalance: fromCents(runningCents),
        status: m.status,
      };
    });

    const totalPendingCents = allCharges
      .filter((c) => c.chargeStatus === 'PENDING' || c.chargeStatus === 'PARTIAL')
      .reduce((sum, c) => sum + toCents(c.balanceRemaining), 0);

    return {
      generatedAt: new Date(),
      account: {
        accountKey: detail.accountKey,
        accountNumber: detail.accountNumber,
        statusAccount: detail.statusAccount,
        balance: detail.balance,
        creditLimit: detail.creditLimit,
        availableCredit: detail.availableCredit,
        currency: detail.currency,
        lastPaymentDate: detail.lastPaymentDate,
        lastChargeDate: detail.lastChargeDate,
        createdAt: detail.createdAt,
        updatedAt: detail.updatedAt,
        player_profileKey: account.player_profileKey,
      },
      player: detail.player,
      delinquencyStatus: detail.delinquencyStatus,
      totalPending: fromCents(totalPendingCents),
      period: {
        fromDate: range.fromDate ? formatUtcDateIso(range.fromDate) : null,
        toDate: range.toDate ? formatUtcDateIso(range.toDate) : null,
        openingBalance: fromCents(openingBalanceCents),
        closingBalance: fromCents(runningCents),
        totalChargesInPeriod: fromCents(totalChargesCents),
        totalPaymentsInPeriod: fromCents(totalPaymentsCents),
        cancelledChargesCount,
      },
      charges: chargesInPeriod,
      payments: paymentsInPeriod,
      movements,
    };
  }

  async getMyStatement(
    user: AuthUserDto,
    query?: StatementQueryDto,
  ): Promise<PlayerAccountStatementDto> {
    if (user.playerKey == null) {
      throw new NotFoundException(
        'El perfil autenticado no tiene un jugador vinculado.',
      );
    }

    const account = await this.accountRepository.findDetailByPlayerKey(user.playerKey);
    if (!account) {
      throw new NotFoundException(
        'No se encontró una cuenta financiera asociada a tu perfil de jugador.',
      );
    }

    return this.buildAccountStatement(account, query);
  }

  async getAccountStatementById(
    accountKey: number,
    query?: StatementQueryDto,
  ): Promise<PlayerAccountStatementDto> {
    const account = await this.accountRepository.findDetailById(accountKey);
    if (!account) {
      throw new NotFoundException(`Cuenta financiera #${accountKey} no encontrada`);
    }

    return this.buildAccountStatement(account, query);
  }

  async getAvailableParticipations(accountKey: number): Promise<AvailableParticipationDto[]> {
    const account = await this.accountRepository.findDetailById(accountKey);
    if (!account) {
      throw new NotFoundException(`Cuenta financiera #${accountKey} no encontrada`);
    }

    const participations = await this.accountRepository.findAvailableParticipationsByPlayer(
      account.player_profileKey,
    );

    return participations.map((p) => ({
      partKey: p.partKey,
      tournamentName: p.tournament?.tourName ?? `Torneo #${p.tournament_tourKey}`,
      tournamentAmount: roundMoney(p.tournamentAmount),
      startDate: p.startDate,
    }));
  }

  async updateAccount(
    accountKey: number,
    dto: UpdateFinanceAccountDto,
  ): Promise<FinanceAccountDetailDto> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const account = await this.ledgerService.lockAccount(queryRunner.manager, accountKey);

      if (dto.creditLimit !== undefined) {
        account.creditLimit = roundMoney(dto.creditLimit);
      }
      if (dto.statusAccount !== undefined) {
        account.statusAccount = dto.statusAccount;
      }
      account.updatedAt = new Date();
      await queryRunner.manager.save(Account, account);

      await this.ledgerService.recalculateAccountAndPlayerStatus(
        queryRunner.manager,
        accountKey,
      );

      await queryRunner.commitTransaction();
    } catch (error) {
      await queryRunner.rollbackTransaction();
      mapPgError(error, 'Error al actualizar la cuenta financiera');
    } finally {
      await queryRunner.release();
    }

    return await this.getAccountById(accountKey);
  }
}
