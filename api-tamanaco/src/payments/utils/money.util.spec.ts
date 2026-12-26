import { fromCents, roundMoney, toCents } from './money.util';

describe('money.util (SPEC-016/017)', () => {
  it('converts floating-point decimals and PostgreSQL NUMERIC strings safely', () => {
    expect(toCents(0.1) + toCents(0.2)).toBe(30);
    expect(fromCents(toCents(0.1) + toCents(0.2))).toBe(0.3);
    expect(toCents('35.50')).toBe(3550);
    expect(toCents('-45.10')).toBe(-4510);
    expect(toCents(null)).toBe(0);
    expect(toCents(undefined)).toBe(0);
    expect(roundMoney('19.999')).toBe(20);
  });

  it('prevents string concatenation when summing mixed NUMERIC values', () => {
    const totalCents = toCents('10.25') + toCents('5.75');
    expect(fromCents(totalCents)).toBe(16);
  });
});
