import {
  exchangeRateLabel,
  formatExchangeRate,
  formatOriginalCurrency,
  originalAmountLabel,
  previewUsdConversion,
} from './currency-conversion.util';

describe('currency-conversion.util (SPEC-026)', () => {
  it('previews USD, VES, and EUR conversions matching backend BigInt half-up rules', () => {
    expect(previewUsdConversion(50, 'USD', 1)).toBe(50);
    expect(previewUsdConversion(2625, 'VES', 52.5)).toBe(50);
    expect(previewUsdConversion(2625, 'VES', 65.625)).toBe(40);
    expect(previewUsdConversion(50, 'EUR', 1.0854)).toBe(54.27);
    expect(previewUsdConversion(1, 'EUR', 1.005)).toBe(1.01);
    expect(previewUsdConversion(0.1, 'VES', 50)).toBe(0);
    expect(previewUsdConversion(0, 'VES', 52.5)).toBeNull();
    expect(previewUsdConversion(100, 'VES', 0)).toBeNull();
  });

  it('formats original currencies, 4-decimal rates, and dynamic field labels', () => {
    expect(formatOriginalCurrency(100, 'USD')).toBe('$100.00');
    expect(formatOriginalCurrency(2625, 'VES')).toBe('Bs. 2,625.00');
    expect(formatOriginalCurrency(50, 'EUR')).toBe('€50.00');

    expect(formatExchangeRate(1, 'USD')).toBe('1');
    expect(formatExchangeRate(52.5, 'VES')).toBe('52.5000');
    expect(formatExchangeRate(1.0854, 'EUR')).toBe('1.0854');

    expect(originalAmountLabel('USD')).toContain('USD');
    expect(originalAmountLabel('VES')).toContain('Bs.');
    expect(originalAmountLabel('EUR')).toContain('EUR');
    expect(exchangeRateLabel('VES')).toContain('Bs. por 1 USD');
    expect(exchangeRateLabel('EUR')).toContain('USD por 1 EUR');
  });
});
