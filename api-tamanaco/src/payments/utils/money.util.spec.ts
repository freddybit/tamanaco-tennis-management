import { BadRequestException } from '@nestjs/common';
import {
  convertPaymentToUsd,
  fromCents,
  roundMoney,
  roundRate,
  toCents,
  toRateUnits,
} from './money.util';

describe('money.util (SPEC-016/017/026)', () => {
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

  it('scales and rounds exchange rates to 4 decimal places', () => {
    expect(toRateUnits('52.5342')).toBe(525342);
    expect(roundRate('1.0854')).toBe(1.0854);
    expect(roundRate('65.6250')).toBe(65.625);
    expect(roundRate(null)).toBe(0);
  });

  it('SPEC-026: converts USD payments normalizing rate to 1 and rejecting rates != 1', () => {
    expect(convertPaymentToUsd(50, 'USD')).toEqual({
      originalAmount: 50,
      badge: 'USD',
      bolivarExchange: 1,
      paymentAmount: 50,
    });
    expect(convertPaymentToUsd(100, 'USD', 1)).toEqual({
      originalAmount: 100,
      badge: 'USD',
      bolivarExchange: 1,
      paymentAmount: 100,
    });
    expect(() => convertPaymentToUsd(50, 'USD', 52.5)).toThrow(BadRequestException);
  });

  it('SPEC-026: converts VES payments by dividing originalAmount / rate', () => {
    expect(convertPaymentToUsd(2625, 'VES', 52.5)).toEqual({
      originalAmount: 2625,
      badge: 'VES',
      bolivarExchange: 52.5,
      paymentAmount: 50,
    });
    expect(convertPaymentToUsd(2625, 'VES', 65.625)).toEqual({
      originalAmount: 2625,
      badge: 'VES',
      bolivarExchange: 65.625,
      paymentAmount: 40,
    });
    expect(() => convertPaymentToUsd(2625, 'VES')).toThrow(BadRequestException);
    expect(() => convertPaymentToUsd(2625, 'VES', 0)).toThrow(BadRequestException);
  });

  it('SPEC-026: converts EUR payments by multiplying originalAmount * rate (half-up)', () => {
    expect(convertPaymentToUsd(50, 'EUR', 1.0854)).toEqual({
      originalAmount: 50,
      badge: 'EUR',
      bolivarExchange: 1.0854,
      paymentAmount: 54.27,
    });
    // Exact half-up check: 1.00 * 1.0050 = 1.005 -> 1.01
    expect(convertPaymentToUsd(1, 'EUR', 1.005).paymentAmount).toBe(1.01);
    expect(() => convertPaymentToUsd(50, 'EUR', null)).toThrow(BadRequestException);
  });

  it('SPEC-026: rejects conversions below $0.01 USD or above NUMERIC(10,2) max', () => {
    expect(() => convertPaymentToUsd(0.1, 'VES', 50)).toThrow(BadRequestException);
    expect(() => convertPaymentToUsd(99_999_999.99, 'EUR', 1.5)).toThrow(
      BadRequestException,
    );
  });
});
