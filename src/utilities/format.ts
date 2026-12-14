/** Number, money and percentage formatting shared across features. */

const CURRENCY_SYMBOLS: Record<string, string> = {
  AUD: '$', USD: '$', NZD: '$', CAD: '$', SGD: '$', HKD: '$', EUR: '€', GBP: '£', JPY: '¥', INR: '₹', CNY: '¥', KRW: '₩', ZAR: 'R', CHF: 'CHF ', SEK: 'kr ', NOK: 'kr ', DKK: 'kr ', BRL: 'R$', MXN: '$', PHP: '₱',
};

export const CURRENCIES = Object.keys(CURRENCY_SYMBOLS);

export function currencySymbol(code: string): string {
  return CURRENCY_SYMBOLS[code] ?? `${code} `;
}

/** 1234.5 → "1,234.5" (max `decimals` decimals, trailing zeros trimmed unless `fixed`). */
export function formatNumber(n: number, decimals = 1, fixed = false): string {
  if (!Number.isFinite(n)) return '0';
  const neg = n < 0;
  const abs = Math.abs(n);
  const factor = 10 ** decimals;
  const rounded = Math.round(abs * factor) / factor;
  let [int, frac = ''] = rounded.toFixed(decimals).split('.');
  int = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  if (!fixed) frac = frac.replace(/0+$/, '');
  return `${neg ? '-' : ''}${int}${frac ? '.' + frac : ''}`;
}

/** 1234.5 → "$1,234.50"; negative → "-$12.00". Whole numbers in compact mode → "$1,234". */
export function formatMoney(amount: number, currency = 'AUD', compact = false): string {
  const sym = currencySymbol(currency);
  const neg = amount < 0;
  const whole = compact && Math.abs(Math.round(amount) - amount) < 0.005;
  const body = formatNumber(Math.abs(amount), whole ? 0 : 2, !whole);
  return `${neg ? '-' : ''}${sym}${body}`;
}

export function formatPercent(ratio: number): string {
  if (!Number.isFinite(ratio)) return '0%';
  return `${Math.round(ratio * 100)}%`;
}

/** Parse user-typed numbers like "1,234.50" or "12,5". Returns null when not a number. */
export function parseNumber(text: string): number | null {
  const t = text.trim().replace(/\s/g, '');
  if (!t) return null;
  const normalised = /^\d+,\d{1,2}$/.test(t) ? t.replace(',', '.') : t.replace(/,/g, '');
  if (!/^-?\d*\.?\d+$/.test(normalised)) return null;
  const n = Number(normalised);
  return Number.isFinite(n) ? n : null;
}

export function sum(values: number[]): number {
  return values.reduce((a, b) => a + b, 0);
}

export function average(values: number[]): number | null {
  return values.length ? sum(values) / values.length : null;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

/** "1 workout" / "3 workouts" */
export function plural(n: number, word: string, pluralWord = word + 's'): string {
  return `${formatNumber(n, 0)} ${n === 1 ? word : pluralWord}`;
}
