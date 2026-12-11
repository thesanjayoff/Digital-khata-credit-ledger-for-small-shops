const TAMIL_CONS: Record<string, string> = {
  க: 'ka', ங: 'nga', ச: 'cha', ஜ: 'ja', ட: 'ta', ண: 'na', த: 'tha', ந: 'na',
  ப: 'pa', ம: 'ma', ய: 'ya', ர: 'ra', ல: 'la', வ: 'va', ழ: 'zha', ள: 'la',
  ற: 'ra', ன: 'na', ஶ: 'sha', ஷ: 'sha', ஸ: 'sa', ஹ: 'ha', ஃ: 'h'
};
const TAMIL_VOWELS: Record<string, string> = {
  அ: 'a', ஆ: 'aa', இ: 'i', ஈ: 'ee', உ: 'u', ஊ: 'oo', எ: 'e', ஏ: 'ae', ஐ: 'ai',
  ஒ: 'o', ஓ: 'o', ஔ: 'au'
};
const TAMIL_SIGNS: Record<string, string> = {
  'ா': 'aa', 'ி': 'i', 'ீ': 'ee', 'ு': 'u', 'ூ': 'oo', 'ெ': 'e', 'ே': 'ae',
  'ை': 'ai', 'ொ': 'o', 'ோ': 'o', 'ௌ': 'au', '்': ''
};
const TAMIL_DIGITS = '௦௧௨௩௪௫௬௭௮௯';

/** Rough transliteration so Tamil names can be found with a Latin keyboard. */
export function transliterateTamil(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === 'ஸ' && input[i + 1] === '்' && input[i + 2] === 'ர' && input[i + 3] === 'ீ') {
      out += 'sri';
      i += 3;
      continue;
    }
    const digit = TAMIL_DIGITS.indexOf(ch);
    if (digit >= 0) {
      out += String(digit);
      continue;
    }
    if (TAMIL_CONS[ch]) {
      const base = TAMIL_CONS[ch];
      const next = input[i + 1];
      if (next && TAMIL_SIGNS[next] !== undefined) {
        out += base.slice(0, -1) + TAMIL_SIGNS[next];
        i++;
      } else {
        out += base;
      }
      continue;
    }
    if (TAMIL_VOWELS[ch] !== undefined) {
      out += TAMIL_VOWELS[ch];
      continue;
    }
    if (TAMIL_SIGNS[ch] !== undefined) {
      out += TAMIL_SIGNS[ch];
      continue;
    }
    out += ch;
  }
  return out;
}

export function normalizeSearch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function searchable(text: string): string {
  return normalizeSearch(`${text} ${transliterateTamil(text)}`);
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(
        prev[j] + 1,
        row[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    prev = row;
  }
  return prev[b.length];
}

export function similarity(a: string, b: string): number {
  const x = searchable(a);
  const y = searchable(b);
  if (!x || !y) return 0;
  const dist = levenshtein(x, y);
  return 1 - dist / Math.max(x.length, y.length);
}

export function matchCustomer<T extends { nameEn: string; nameTa: string; phone?: string; area?: string }>(
  query: string,
  customers: T[]
): T[] {
  const q = normalizeSearch(query);
  if (!q) return [];
  const qTa = transliterateTamil(query);
  const qTokens = normalizeSearch(`${query} ${qTa}`).split(' ').filter(Boolean);
  const scored: { c: T; score: number }[] = [];
  for (const c of customers) {
    const hay = searchable(`${c.nameEn} ${c.nameTa} ${c.area ?? ''} ${c.phone ?? ''}`);
    let score = hay.includes(q) || hay.includes(normalizeSearch(qTa)) ? 2 : 0;
    for (const token of qTokens) {
      if (token.length >= 2 && hay.includes(token)) score += 0.5;
    }
    if (!score) {
      const s = Math.max(similarity(query, c.nameEn), similarity(query, c.nameTa), similarity(qTa, c.nameEn));
      if (s > 0.62) score = s;
    }
    if (score > 0) scored.push({ c, score });
  }
  return scored.sort((a, b) => b.score - a.score).map((s) => s.c);
}

const DANGEROUS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

export function sanitizeText(input: string, maxLength = 500): string {
  return input.replace(DANGEROUS, '').replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Prevent spreadsheet formula injection in exported CSV/XLSX cells. */
export function safeSpreadsheetCell(value: string): string {
  const trimmed = value.replace(DANGEROUS, '');
  return /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
}

export function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 13;
}

export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return '+91' + digits;
  if (digits.length === 11 && digits.startsWith('0')) return '+91' + digits.slice(1);
  if (digits.length === 12 && digits.startsWith('91')) return '+' + digits;
  return digits ? '+' + digits : '';
}
