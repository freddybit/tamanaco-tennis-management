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
