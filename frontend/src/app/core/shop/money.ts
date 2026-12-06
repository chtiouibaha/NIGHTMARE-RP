// Money is always handled as a whole number of cents (1499 = $14.99).
// These helpers work on text and integers only: no floating-point maths.

// Same limit as the server (1 000 000 cents = $10,000.00).
export const MAX_PRICE_CENTS = 1_000_000;

// "14.99" -> 1499, "14.9" -> 1490, "14" -> 1400, "0.07" -> 7.
// Returns null for anything else: negative, 3 decimals, comma, exponent, too big.
export function dollarsToCents(text: string): number | null {
  const match = /^(\d{1,5})(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;

  const dollars = Number.parseInt(match[1], 10);
  const cents = Number.parseInt((match[2] ?? '').padEnd(2, '0'), 10);
  const total = dollars * 100 + cents;

  return total <= MAX_PRICE_CENTS ? total : null;
}

// 1499 -> "14.99", 7 -> "0.07", 1400 -> "14.00".
export function centsToDollars(cents: number): string {
  const whole = Math.trunc(cents / 100);
  const rest = cents % 100;
  return `${whole}.${String(rest).padStart(2, '0')}`;
}

// 1499 + "USD" -> "$14.99"; another currency -> "14.99 EUR".
// Anything that is not a whole number of cents >= 0 shows "—" instead of a wrong price.
export function formatPrice(cents: number, currency: string): string {
  if (!Number.isInteger(cents) || cents < 0) return '—';
  const amount = centsToDollars(cents);
  return currency === 'USD' ? `$${amount}` : `${amount} ${currency}`;
}
