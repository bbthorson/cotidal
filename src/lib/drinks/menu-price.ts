/**
 * A menu's prices: as a bar types them ("$14", "€12.50"), as a record holds
 * them (minor units and an ISO 4217 code, `app.cotidal.defs#price`), and as a
 * page shows them. One currency symbol is several currencies, so what "$"
 * means comes from the country the bar is in.
 */

export interface MenuPrice {
  /** Minor units: cents. */
  amount: number;
  currency: string;
}

const DOLLARS: Record<string, string> = { AU: 'AUD', CA: 'CAD', HK: 'HKD', MX: 'MXN', NZ: 'NZD', SG: 'SGD', TW: 'TWD' };

const minorUnits = (currency: string) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;

/** A price as `extractMenuPrice` finds it on a line; null when it isn't one. */
export function readPrice(text: string, country = ''): MenuPrice | null {
  const m = /^([$€£])\s*(\d+(?:\.\d{1,2})?)$/.exec(text.trim());
  if (!m) return null;
  const currency = m[1] === '€' ? 'EUR' : m[1] === '£' ? 'GBP' : (DOLLARS[country.trim().toUpperCase()] ?? 'USD');
  return { amount: Math.round(Number(m[2]) * 10 ** minorUnits(currency)), currency };
}

/** A price as a menu prints it, "$14" or "$14.50"; null for a currency nobody knows. */
export function showPrice({ amount, currency }: MenuPrice): string | null {
  if (!/^[A-Z]{3}$/.test(currency)) return null;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    trailingZeroDisplay: 'stripIfInteger',
  }).format(amount / 10 ** minorUnits(currency));
}
