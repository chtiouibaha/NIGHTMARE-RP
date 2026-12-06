import { centsToDollars, dollarsToCents, formatPrice } from './money';

describe('formatPrice', () => {
  it('formats whole cents as a price', () => {
    expect(formatPrice(1499, 'USD')).toBe('$14.99');
    expect(formatPrice(7, 'USD')).toBe('$0.07');
    expect(formatPrice(0, 'USD')).toBe('$0.00');
    expect(formatPrice(1_000_000, 'USD')).toBe('$10000.00');
    expect(formatPrice(1499, 'EUR')).toBe('14.99 EUR');
  });

  it('never shows a wrong price for invalid amounts', () => {
    expect(formatPrice(-1, 'USD')).toBe('—');
    expect(formatPrice(14.5, 'USD')).toBe('—');
    expect(formatPrice(Number.NaN, 'USD')).toBe('—');
  });
});

describe('dollarsToCents', () => {
  it('converts dollar text to whole cents', () => {
    expect(dollarsToCents('14.99')).toBe(1499);
    expect(dollarsToCents('14.9')).toBe(1490);
    expect(dollarsToCents('14')).toBe(1400);
    expect(dollarsToCents('0.07')).toBe(7);
    expect(dollarsToCents('0')).toBe(0);
    expect(dollarsToCents(' 14.99 ')).toBe(1499);
    expect(dollarsToCents('10000')).toBe(1_000_000);
  });

  it('never gives a float for values that are inexact in floating point', () => {
    // 0.29 * 100 = 28.999999999999996 in floating point.
    expect(dollarsToCents('0.29')).toBe(29);
    expect(dollarsToCents('1.15')).toBe(115);
    expect(Number.isInteger(dollarsToCents('19.99'))).toBe(true);
  });

  it('rejects anything that is not a plain dollar amount', () => {
    for (const bad of ['', '14.999', '-1', '1e3', '14,99', '.99', '14.', 'abc', '10000.01', '100000']) {
      expect(dollarsToCents(bad)).toBeNull();
    }
  });
});

describe('centsToDollars', () => {
  it('formats cents with two decimals', () => {
    expect(centsToDollars(1499)).toBe('14.99');
    expect(centsToDollars(7)).toBe('0.07');
    expect(centsToDollars(1400)).toBe('14.00');
    expect(centsToDollars(0)).toBe('0.00');
  });

  it('round-trips with dollarsToCents', () => {
    for (const cents of [0, 1, 29, 115, 1499, 1_000_000]) {
      expect(dollarsToCents(centsToDollars(cents))).toBe(cents);
    }
  });
});
