import { Account } from '../entities/account.entity';
import { Charge } from '../entities/charge.entity';
import { Payment } from '../entities/payment.entity';
import { Player } from '../../players/entities/player.entity';
import {
  ChargeDetailDto,
  ChargeOriginType,
  ChargeStatus,
  DelinquencyStatus,
  PaymentAllocationSummaryDto,
  PaymentDetailDto,
  PlayerBriefDto,
} from '../interfaces/finance.interfaces';
import { fromCents, roundMoney, roundRate, toCents } from './money.util';

export function mapPlayerBrief(player?: Player | null): PlayerBriefDto {
  if (!player) {
    return {
      profileKey: 0,
      fullName: 'Jugador desconocido',
      docNumber: null,
      docType: null,
      clubs: [],
    };
  }
  const fullName = [
    player.firstName,
    player.secondName,
    player.firstLastname,
    player.secondLastname,
  ]
    .filter(Boolean)
    .join(' ')
    .trim();

  const clubs = Array.isArray(player.playerClubs)
    ? player.playerClubs
        .map((pc) => pc.club?.clubName)
        .filter((name): name is string => Boolean(name))
    : [];

  return {
    profileKey: player.profileKey,
    fullName,
    docNumber: player.identityDocument?.docNumber ?? null,
    docType: player.identityDocument?.type ?? null,
    clubs,
  };
}

export function resolveDelinquencyStatus(account: Account): DelinquencyStatus {
  const playerStatuses = account.player?.playerStatus ?? [];
  if (playerStatuses.length > 0) {
    const sorted = [...playerStatuses].sort((a, b) => {
      const dateDiff =
        new Date(b.playerStatusDate).getTime() - new Date(a.playerStatusDate).getTime();
      if (dateDiff !== 0) return dateDiff;
      return (b.playerStatusKey ?? 0) - (a.playerStatusKey ?? 0);
    });
    const latest = sorted[0]?.status?.statusName;
    if (latest === 'Moroso' || latest === 'Al día') {
      return latest;
    }
  }
  return toCents(account.balance) < -toCents(account.creditLimit) ? 'Moroso' : 'Al día';
}

export function computeAvailableCredit(balance: number | string, creditLimit: number | string): number {
  return fromCents(Math.max(0, toCents(balance) + toCents(creditLimit)));
}

export function computeVesEquivalent(
  paymentAmount: number | string,
  badge: string | null | undefined,
  bolivarExchange: number | string,
): number | null {
  if ((badge ?? '').toUpperCase() !== 'VES') {
    return null;
  }
  const rate = Number(bolivarExchange);
  if (!Number.isFinite(rate) || rate <= 0) {
    return null;
  }
  return fromCents(Math.round(toCents(paymentAmount) * rate));
}

export function resolveChargeOriginMeta(charge: Charge): {
  origin: 'product' | 'participation';
  originType: ChargeOriginType;
  originLabel: string;
  isDoublesSplit: boolean;
} {
  if (charge.product_productKey !== null && charge.product_productKey !== undefined) {
    return {
      origin: 'product',
      originType: 'product',
      originLabel: 'Producto',
      isDoublesSplit: false,
    };
  }
  const isDoubles =
    charge.participation?.double_doubleKey !== null &&
    charge.participation?.double_doubleKey !== undefined;
  if (isDoubles) {
    return {
      origin: 'participation',
      originType: 'tournament_doubles',
      originLabel: 'Torneo Dobles (50/50)',
      isDoublesSplit: true,
    };
  }
  return {
    origin: 'participation',
    originType: 'tournament_singles',
    originLabel: 'Torneo Singles',
    isDoublesSplit: false,
  };
}

export function mapChargeDetail(charge: Charge, includePlayer = false): ChargeDetailDto {
  const { origin, originType, originLabel, isDoublesSplit } =
    resolveChargeOriginMeta(charge);

  const description =
    origin === 'product'
      ? (charge.product?.productDescription ?? `Producto #${charge.product_productKey}`)
      : `Inscripción ${charge.participation?.tournament?.tourName ?? `#${charge.participation_parKey}`}`;

  const allocations: PaymentAllocationSummaryDto[] = (charge.paymentAllocations ?? []).map(
    (alloc) => ({
      paymentAllocationKey: alloc.paymentAllocationKey,
      amountApplied: roundMoney(alloc.amountApplied),
      payment_paymentKey: alloc.payment_paymentKey,
      charge_chargeKey: alloc.charge_chargeKey,
      paymentDate: alloc.payment?.paymentDate,
      badge: alloc.payment?.badge,
      originalAmount:
        alloc.payment?.originalAmount != null
          ? roundMoney(alloc.payment.originalAmount)
          : undefined,
      bolivarExchange: alloc.payment ? roundRate(alloc.payment.bolivarExchange) : undefined,
      paymentMethodName: alloc.payment?.paymentMethod?.typeMethod ?? null,
    }),
  );

  return {
    chargeKey: charge.chargeKey,
    chargeAmount: roundMoney(charge.chargeAmount),
    chargeDate: charge.chargeDate,
    chargeStatus: charge.chargeStatus as ChargeStatus,
    paidAmount: roundMoney(charge.paidAmount),
    balanceRemaining: roundMoney(charge.balanceRemaining),
    currency: charge.currency,
    product_productKey: charge.product_productKey,
    participation_parKey: charge.participation_parKey,
    account_accountKey: charge.account_accountKey,
    ...(charge.account?.accountNumber !== undefined
      ? { accountNumber: charge.account.accountNumber }
      : {}),
    origin,
    originType,
    originLabel,
    isDoublesSplit,
    description,
    productBasePrice:
      origin === 'product' && charge.product ? roundMoney(charge.product.productPrice) : null,
    allocations,
    ...(includePlayer && charge.account?.player
      ? { player: mapPlayerBrief(charge.account.player) }
      : {}),
  };
}

export function mapPaymentDetail(payment: Payment, includePlayer = false): PaymentDetailDto {
  const rawAllocs = payment.paymentAllocations ?? [];
  const allocatedCents = rawAllocs.reduce((sum, a) => sum + toCents(a.amountApplied), 0);
  const paymentCents = toCents(payment.paymentAmount);

  const allocations: PaymentAllocationSummaryDto[] = rawAllocs.map((alloc) => {
    let chargeDescription: string | null = null;
    if (alloc.charge) {
      chargeDescription =
        alloc.charge.product_productKey != null
          ? (alloc.charge.product?.productDescription ?? `Producto #${alloc.charge.product_productKey}`)
          : `Inscripción ${alloc.charge.participation?.tournament?.tourName ?? `#${alloc.charge.participation_parKey}`}`;
    }
    return {
      paymentAllocationKey: alloc.paymentAllocationKey,
      amountApplied: roundMoney(alloc.amountApplied),
      payment_paymentKey: alloc.payment_paymentKey,
      charge_chargeKey: alloc.charge_chargeKey,
      chargeDescription,
    };
  });

  const paymentAmount = fromCents(paymentCents);
  const originalAmount =
    payment.originalAmount != null
      ? roundMoney(payment.originalAmount)
      : (payment.badge ?? '').toUpperCase() === 'VES'
        ? (computeVesEquivalent(paymentAmount, payment.badge, payment.bolivarExchange) ??
          paymentAmount)
        : paymentAmount;
  const bolivarExchange = roundRate(payment.bolivarExchange);

  return {
    paymentKey: payment.paymentKey,
    paymentAmount,
    originalAmount,
    paymentDate: payment.paymentDate,
    bolivarExchange,
    vesEquivalent: (payment.badge ?? '').toUpperCase() === 'VES' ? originalAmount : null,
    transmitter: payment.transmitter,
    receptor: payment.receptor,
    badge: payment.badge,
    paymentMethod_payMetKey: payment.paymentMethod_payMetKey,
    paymentMethodName: payment.paymentMethod?.typeMethod ?? null,
    account_accountKey: payment.account_accountKey,
    ...(payment.account?.accountNumber !== undefined
      ? { accountNumber: payment.account.accountNumber }
      : {}),
    allocatedAmount: fromCents(allocatedCents),
    unallocatedAmount: fromCents(Math.max(0, paymentCents - allocatedCents)),
    allocations,
    ...(includePlayer && payment.account?.player
      ? { player: mapPlayerBrief(payment.account.player) }
      : {}),
  };
}
