import { Injectable, NotFoundException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { Account } from '../entities/account.entity';
import { Charge } from '../entities/charge.entity';
import { Payment } from '../entities/payment.entity';
import { PaymentAllocation } from '../entities/payment-allocation.entity';
import { PlayerStatus } from '../../shared/entities/player-status.entity';
import { Status } from '../../shared/entities/status.entity';
import { DelinquencyStatus } from '../interfaces/finance.interfaces';
import { fromCents, toCents } from '../utils/money.util';

@Injectable()
export class FinancesLedgerService {
  async lockAccount(manager: EntityManager, accountKey: number): Promise<Account> {
    const account = await manager.findOne(Account, {
      where: { accountKey },
      lock: { mode: 'pessimistic_write' },
    });
    if (!account) {
      throw new NotFoundException(`Cuenta financiera #${accountKey} no encontrada`);
    }
    return account;
  }

  async reconcileCharge(manager: EntityManager, chargeKey: number): Promise<Charge> {
    const charge = await manager.findOne(Charge, { where: { chargeKey } });
    if (!charge) {
      throw new NotFoundException(`Cargo #${chargeKey} no encontrado`);
    }

    if (charge.chargeStatus === 'CANCELLED') {
      charge.paidAmount = 0;
      charge.balanceRemaining = 0;
      return await manager.save(Charge, charge);
    }

    const allocations = await manager.find(PaymentAllocation, {
      where: { charge_chargeKey: chargeKey },
    });

    const chargeCents = toCents(charge.chargeAmount);
    const paidCents = allocations.reduce((sum, alloc) => sum + toCents(alloc.amountApplied), 0);
    const clampedPaidCents = Math.min(paidCents, chargeCents);
    const remainingCents = Math.max(0, chargeCents - clampedPaidCents);

    charge.paidAmount = fromCents(clampedPaidCents);
    charge.balanceRemaining = fromCents(remainingCents);
    if (remainingCents === 0 && chargeCents > 0) {
      charge.chargeStatus = 'PAID';
    } else if (clampedPaidCents > 0) {
      charge.chargeStatus = 'PARTIAL';
    } else {
      charge.chargeStatus = 'PENDING';
    }

    return await manager.save(Charge, charge);
  }

  /**
   * Auto-applies available unallocated credit from prior payments (FIFO: paymentDate ASC, paymentKey ASC)
   * to the specified charge. Returns the total amount applied in USD.
   */
  async applyAvailableCreditToCharge(
    manager: EntityManager,
    accountKey: number,
    charge: Charge,
  ): Promise<number> {
    if (charge.chargeStatus === 'CANCELLED') {
      return 0;
    }

    const currentAllocations = await manager.find(PaymentAllocation, {
      where: { charge_chargeKey: charge.chargeKey },
    });
    const alreadyAllocatedOnCharge = currentAllocations.reduce(
      (sum, a) => sum + toCents(a.amountApplied),
      0,
    );
    let remainingCents = Math.max(0, toCents(charge.chargeAmount) - alreadyAllocatedOnCharge);
    if (remainingCents <= 0) {
      await this.reconcileCharge(manager, charge.chargeKey);
      return 0;
    }

    const payments = await manager.find(Payment, {
      where: { account_accountKey: accountKey },
      relations: { paymentAllocations: true },
      order: { paymentDate: 'ASC', paymentKey: 'ASC' },
    });

    let totalAppliedCents = 0;

    for (const payment of payments) {
      if (remainingCents <= 0) break;

      const existingAllocs = payment.paymentAllocations ?? [];
      const usedCents = existingAllocs.reduce((sum, a) => sum + toCents(a.amountApplied), 0);
      const availableCents = Math.max(0, toCents(payment.paymentAmount) - usedCents);
      if (availableCents <= 0) continue;

      const applyCents = Math.min(availableCents, remainingCents);
      const existingPair = existingAllocs.find((a) => a.charge_chargeKey === charge.chargeKey);

      if (existingPair) {
        existingPair.amountApplied = fromCents(toCents(existingPair.amountApplied) + applyCents);
        await manager.save(PaymentAllocation, existingPair);
      } else {
        const newAlloc = manager.create(PaymentAllocation, {
          amountApplied: fromCents(applyCents),
          payment_paymentKey: payment.paymentKey,
          charge_chargeKey: charge.chargeKey,
        });
        await manager.save(PaymentAllocation, newAlloc);
      }

      remainingCents -= applyCents;
      totalAppliedCents += applyCents;
    }

    await this.reconcileCharge(manager, charge.chargeKey);
    return fromCents(totalAppliedCents);
  }

  /**
   * Authoritatively recalculates Account.balance, lastPaymentDate (falling back to createdAt
   * since it is NOT NULL in DDL), lastChargeDate, and inserts a new PlayerStatus row ONLY
   * when the effective delinquency status transitions between 'Al día' and 'Moroso'.
   */
  async recalculateAccountAndPlayerStatus(
    manager: EntityManager,
    accountKey: number,
  ): Promise<{ account: Account; delinquencyStatus: DelinquencyStatus }> {
    const account = await manager.findOne(Account, { where: { accountKey } });
    if (!account) {
      throw new NotFoundException(`Cuenta financiera #${accountKey} no encontrada`);
    }

    const [payments, charges] = await Promise.all([
      manager.find(Payment, {
        where: { account_accountKey: accountKey },
        order: { paymentDate: 'DESC', paymentKey: 'DESC' },
      }),
      manager.find(Charge, {
        where: { account_accountKey: accountKey },
        order: { chargeDate: 'DESC', chargeKey: 'DESC' },
      }),
    ]);

    const nonCancelledCharges = charges.filter((c) => c.chargeStatus !== 'CANCELLED');

    const totalPaymentsCents = payments.reduce((sum, p) => sum + toCents(p.paymentAmount), 0);
    const totalChargesCents = nonCancelledCharges.reduce(
      (sum, c) => sum + toCents(c.chargeAmount),
      0,
    );
    const balanceCents = totalPaymentsCents - totalChargesCents;

    const latestPaymentDate =
      payments.length > 0 ? new Date(payments[0].paymentDate) : new Date(account.createdAt);
    const latestChargeDate =
      nonCancelledCharges.length > 0 ? new Date(nonCancelledCharges[0].chargeDate) : null;

    account.balance = fromCents(balanceCents);
    account.lastPaymentDate = latestPaymentDate;
    account.lastChargeDate = latestChargeDate;
    account.updatedAt = new Date();
    const savedAccount = await manager.save(Account, account);

    const creditLimitCents = toCents(savedAccount.creditLimit);
    const delinquencyStatus: DelinquencyStatus =
      balanceCents < -creditLimitCents ? 'Moroso' : 'Al día';

    const latestPlayerStatus = await manager.findOne(PlayerStatus, {
      where: { Player_profileKey: savedAccount.player_profileKey },
      relations: { status: true },
      order: { playerStatusDate: 'DESC', playerStatusKey: 'DESC' },
    });

    const currentStatusName = latestPlayerStatus?.status?.statusName ?? null;

    if (currentStatusName !== delinquencyStatus) {
      const targetStatusRow =
        (await manager.findOne(Status, { where: { statusName: delinquencyStatus } })) ??
        (await manager.findOne(Status, {
          where: { statusKey: delinquencyStatus === 'Moroso' ? 2 : 1 },
        }));

      if (targetStatusRow) {
        const newStatus = manager.create(PlayerStatus, {
          playerStatusDate: new Date(),
          Player_profileKey: savedAccount.player_profileKey,
          Status_statusKey: targetStatusRow.statusKey,
        });
        await manager.save(PlayerStatus, newStatus);
      }
    }

    return { account: savedAccount, delinquencyStatus };
  }
}
