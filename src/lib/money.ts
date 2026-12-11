const MAX_SAFE_PAISE = Number.MAX_SAFE_INTEGER;

/** Indian digit grouping for a non-negative integer string. */
export function groupIndian(intDigits: string): string {
  const clean = intDigits.replace(/^0+(?=\d)/, '');
  if (clean.length <= 3) return clean;
  const last3 = clean.slice(-3);
  let rest = clean.slice(0, -3);
  const groups: string[] = [];
  while (rest.length > 2) {
    groups.unshift(rest.slice(-2));
    rest = rest.slice(0, -2);
  }
  if (rest) groups.unshift(rest);
  return groups.join(',') + ',' + last3;
}

export function formatINR(paise: number, opts: { decimals?: 'auto' | 2 | 0; symbol?: boolean } = {}): string {
  if (!Number.isFinite(paise)) return '—';
  const neg = paise < 0;
  const abs = Math.abs(Math.trunc(paise));
  const rupees = Math.floor(abs / 100);
  const paisePart = abs % 100;
  const decimals = opts.decimals ?? 'auto';
  const showPaise = decimals === 2 || (decimals === 'auto' && paisePart !== 0);
  const body = groupIndian(String(rupees)) + (showPaise ? '.' + String(paisePart).padStart(2, '0') : '');
  const prefix = opts.symbol === false ? '' : '₹';
  return `${neg ? '-' : ''}${prefix}${body}`;
}

export function formatPaisePlain(paise: number): string {
  const abs = Math.abs(paise);
  return `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/**
 * Parse a user-entered rupee amount into integer paise.
 * Accepts "1,234.50", "₹ 1234", "1234.5" and rejects junk.
 * Returns null when invalid (never NaN) so callers can show a clear error.
 */
export function parseRupeesToPaise(input: string | number): number | null {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return null;
    const paise = Math.round(input * 100);
    return Number.isSafeInteger(paise) && paise >= 0 ? paise : null;
  }
  const s = input.replace(/[₹\s,_]/g, '').trim();
  if (!s) return null;
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  const [r, p = ''] = s.split('.');
  if (r.length > 13) return null;
  const paise = Number(r) * 100 + Number((p + '00').slice(0, 2));
  return Number.isSafeInteger(paise) && paise >= 0 && paise <= MAX_SAFE_PAISE ? paise : null;
}

/** Numeric keypad digits -> paise without floating point surprises. */
export function digitsToPaise(raw: string, decimals = 2): number {
  const digits = raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '') || '0';
  const padded = digits.padStart(decimals + 1, '0');
  const rupees = padded.slice(0, -decimals);
  const frac = padded.slice(-decimals);
  const paise = Number(rupees) * 100 + Number(frac);
  return Number.isSafeInteger(paise) ? paise : 0;
}

export function paiseToInput(paise: number): string {
  return formatPaisePlain(paise);
}

/** Sum paise with integer guards. Throws rather than silently losing money. */
export function sumPaise(values: number[]): number {
  let total = 0;
  for (const v of values) {
    if (!Number.isSafeInteger(v)) throw new Error('Non-integer paise amount');
    total += v;
    if (!Number.isSafeInteger(total)) throw new Error('Amount overflow');
  }
  return total;
}

export function clampPaise(paise: number): number {
  if (!Number.isFinite(paise)) return 0;
  return Math.max(0, Math.min(MAX_SAFE_PAISE, Math.trunc(paise)));
}
