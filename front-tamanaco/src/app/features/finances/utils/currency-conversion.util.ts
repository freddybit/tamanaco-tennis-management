import type { CurrencyBadge } from '../../../shared/models/finance.model';

function toCents(value: number): number {
  const scaled = value * 100;
  return Math.round(scaled + (scaled >= 0 ? Number.EPSILON : -Number.EPSILON));
}

function toRateUnits(value: number): number {
  const scaled = value * 10_000;
  return Math.round(scaled + (scaled >= 0 ? Number.EPSILON : -Number.EPSILON));
}

function roundHalfUpDiv(numerator: bigint, denominator: bigint): bigint {
  return (numerator * 2n + denominator) / (denominator * 2n);
}

/**
 * Mirrors the backend authoritative BigInt conversion to preview the USD ledger amount.
 * - USD: rate fixed at 1 -> originalAmount
 * - VES: rate = Bs per 1 USD -> round(originalAmount / rate, 2)
 * - EUR: rate = USD per 1 EUR -> round(originalAmount * rate, 2)
 */
export function previewUsdConversion(
  originalAmount: number | string | null | undefined,
  badge: CurrencyBadge | string,
  bolivarExchange: number | string | null | undefined,
): number | null {
  const amount = Number(originalAmount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return null;
  }
  const originalCents = toCents(amount);
  if (originalCents <= 0) {
    return null;
  }

  const normalizedBadge = (badge ?? 'USD').toUpperCase();
  if (normalizedBadge === 'USD') {
    return Number((originalCents / 100).toFixed(2));
  }

  const rate = Number(bolivarExchange);
  if (!Number.isFinite(rate) || rate <= 0) {
    return null;
  }
  const rateUnits = toRateUnits(rate);
  if (rateUnits <= 0) {
    return null;
  }

  const usdCents =
    normalizedBadge === 'VES'
      ? roundHalfUpDiv(BigInt(originalCents) * 10_000n, BigInt(rateUnits))
      : normalizedBadge === 'EUR'
        ? roundHalfUpDiv(BigInt(originalCents) * BigInt(rateUnits), 10_000n)
        : null;

  if (usdCents === null) {
    return null;
  }
  return Number((Number(usdCents) / 100).toFixed(2));
}

export function formatOriginalCurrency(amount: number, badge: string): string {
  const formatted = Number(amount ?? 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const upper = (badge ?? 'USD').toUpperCase();
  if (upper === 'VES') return `Bs. ${formatted}`;
  if (upper === 'EUR') return `€${formatted}`;
  return `$${formatted}`;
}

export function formatExchangeRate(rate: number, badge: string): string {
  const upper = (badge ?? 'USD').toUpperCase();
  if (upper === 'USD') return '1';
  const numeric = Number(rate ?? 0);
  if (!Number.isFinite(numeric) || numeric <= 0) return '—';
  return numeric.toFixed(4);
}

export function originalAmountLabel(badge: CurrencyBadge): string {
  if (badge === 'VES') return 'Monto recibido (Bs.) *';
  if (badge === 'EUR') return 'Monto recibido (EUR) *';
  return 'Monto recibido (USD) *';
}

export function exchangeRateLabel(badge: CurrencyBadge): string {
  if (badge === 'VES') return 'Tasa (Bs. por 1 USD) *';
  if (badge === 'EUR') return 'Tasa (USD por 1 EUR) *';
  return 'Tasa de cambio (fija en USD)';
}
