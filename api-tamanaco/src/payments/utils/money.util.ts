import { BadRequestException } from '@nestjs/common';
import type { CurrencyBadge } from '../interfaces/finance.interfaces';

export const MAX_PAYMENT_USD_CENTS = 9_999_999_999n;
export const MAX_ORIGINAL_AMOUNT_CENTS = 999_999_999_999;

export interface ConvertedPaymentResult {
  originalAmount: number;
  badge: CurrencyBadge;
  bolivarExchange: number;
  paymentAmount: number;
}

/**
 * Exact integer-cent arithmetic helpers to avoid floating-point drift and
 * PostgreSQL NUMERIC string concatenation ("10.00" + "5.00" === "10.005.00").
 */
export function toCents(value: number | string | null | undefined): number {
  const numeric = Number(value ?? 0);
  if (!Number.isFinite(numeric)) {
    return 0;
  }
  const scaled = numeric * 100;
  const epsilon = scaled >= 0 ? Number.EPSILON : -Number.EPSILON;
  return Math.round(scaled + epsilon);
}

export function fromCents(cents: number): number {
  return Number((cents / 100).toFixed(2));
}

export function roundMoney(value: number | string | null | undefined): number {
  return fromCents(toCents(value));
}

export function toRateUnits(value: number | string | null | undefined): number {
  const numeric = Number(value ?? 0);
  if (!Number.isFinite(numeric)) {
    return 0;
  }
  const scaled = numeric * 10_000;
  const epsilon = scaled >= 0 ? Number.EPSILON : -Number.EPSILON;
  return Math.round(scaled + epsilon);
}

export function fromRateUnits(units: number): number {
  return Number((units / 10_000).toFixed(4));
}

export function roundRate(value: number | string | null | undefined): number {
  return fromRateUnits(toRateUnits(value));
}

/**
 * Positive integer division rounded half-up (0.5 -> 1) using exact BigInt math.
 */
export function roundHalfUpDiv(numerator: bigint, denominator: bigint): bigint {
  return (numerator * 2n + denominator) / (denominator * 2n);
}

/**
 * Authoritative server-side payment conversion to USD ledger amount.
 * - USD: fixed rate 1 (paymentAmount = originalAmount)
 * - VES: rate = Bs per 1 USD (paymentAmount = round(originalAmount / rate, 2))
 * - EUR: rate = USD per 1 EUR (paymentAmount = round(originalAmount * rate, 2))
 */
export function convertPaymentToUsd(
  originalAmount: number,
  badge: CurrencyBadge,
  bolivarExchange?: number | null,
): ConvertedPaymentResult {
  if (!Number.isFinite(Number(originalAmount))) {
    throw new BadRequestException('El monto recibido no es válido.');
  }
  const originalCents = toCents(originalAmount);
  if (originalCents <= 0) {
    throw new BadRequestException('El monto recibido debe ser mayor a 0.');
  }
  if (originalCents > MAX_ORIGINAL_AMOUNT_CENTS) {
    throw new BadRequestException(
      'El monto recibido excede el límite permitido (9,999,999,999.99).',
    );
  }

  let rateUnits: number;
  let usdCents: bigint;

  if (badge === 'USD') {
    if (bolivarExchange !== undefined && bolivarExchange !== null) {
      const providedRate = Number(bolivarExchange);
      if (!Number.isFinite(providedRate) || toRateUnits(providedRate) !== 10_000) {
        throw new BadRequestException('Para pagos en USD la tasa de cambio debe ser 1.');
      }
    }
    rateUnits = 10_000;
    usdCents = BigInt(originalCents);
  } else if (badge === 'VES' || badge === 'EUR') {
    if (bolivarExchange === undefined || bolivarExchange === null) {
      throw new BadRequestException(
        `La tasa de cambio es obligatoria para pagos en ${badge}.`,
      );
    }
    const providedRate = Number(bolivarExchange);
    if (!Number.isFinite(providedRate)) {
      throw new BadRequestException('La tasa de cambio no es válida.');
    }
    rateUnits = toRateUnits(providedRate);
    if (rateUnits <= 0) {
      throw new BadRequestException('La tasa de cambio debe ser mayor a 0.');
    }
    if (rateUnits > 999_999_999_999) {
      throw new BadRequestException(
        'La tasa de cambio excede el límite permitido (99,999,999.9999).',
      );
    }
    usdCents =
      badge === 'VES'
        ? roundHalfUpDiv(BigInt(originalCents) * 10_000n, BigInt(rateUnits))
        : roundHalfUpDiv(BigInt(originalCents) * BigInt(rateUnits), 10_000n);
  } else {
    throw new BadRequestException(`Divisa no soportada: ${String(badge)}.`);
  }

  if (usdCents < 1n) {
    throw new BadRequestException(
      'El monto convertido a USD debe ser al menos $0.01.',
    );
  }
  if (usdCents > MAX_PAYMENT_USD_CENTS) {
    throw new BadRequestException(
      'El monto convertido a USD excede el límite contable permitido ($99,999,999.99).',
    );
  }

  return {
    originalAmount: fromCents(originalCents),
    badge,
    bolivarExchange: fromRateUnits(rateUnits),
    paymentAmount: fromCents(Number(usdCents)),
  };
}
