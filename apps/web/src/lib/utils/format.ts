/**
 * Format a money value (number or Prisma Decimal) as currency, e.g. 25 -> "$25.00".
 * Falls back to a plain number if the currency code is not recognised.
 */
export function formatMoney(value: { toString(): string }, currency = "USD"): string {
  const amount = Number(value.toString());
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}
