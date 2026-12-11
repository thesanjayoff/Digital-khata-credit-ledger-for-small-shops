import { parseRupeesToPaise } from './money';
import { sanitizeText } from './text';

export interface UpiPayParams {
  pa: string;
  pn: string;
  amPaise?: number;
  tn?: string;
  tr?: string;
  cu?: string;
}

const VPA_RE = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9.\-_]{1,63}$/;

export function isValidUpiId(vpa: string): boolean {
  const trimmed = (vpa ?? '').trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  if (trimmed.includes('://')) return false;
  if (trimmed.length > 320) return false;
  return VPA_RE.test(trimmed);
}

/** NPCI UPI deep link (upi://pay) used for both buttons and QR payloads. */
export function buildUpiUri(params: UpiPayParams): string {
  const pa = sanitizeText(params.pa, 320);
  if (!isValidUpiId(pa)) throw new Error('invalid_upi_id');
  const pn = sanitizeText(params.pn || 'Shop', 100) || 'Shop';
  if (params.amPaise !== undefined && (!Number.isSafeInteger(params.amPaise) || params.amPaise <= 0)) {
    throw new Error('invalid_amount');
  }
  const query: string[] = [`pa=${encodeURIComponent(pa)}`, `pn=${encodeURIComponent(pn)}`, `cu=${params.cu ?? 'INR'}`];
  if (params.amPaise !== undefined && params.amPaise > 0) {
    query.push(`am=${(params.amPaise / 100).toFixed(2)}`);
  }
  const tn = params.tn ? sanitizeText(params.tn, 50).replace(/[&?#=]/g, ' ') : '';
  if (tn) query.push(`tn=${encodeURIComponent(tn)}`);
  if (params.tr) {
    const tr = sanitizeText(params.tr, 35).replace(/[^A-Za-z0-9]/g, '');
    if (tr) query.push(`tr=${encodeURIComponent(tr)}`);
  }
  return `upi://pay?${query.join('&')}`;
}

export interface ParsedUpiMessage {
  amountPaise: number;
  payerName?: string;
  reference?: string;
}

/**
 * Parse a UPI confirmation the shopkeeper pastes in.
 * This runs only on text they explicitly paste; the app never reads SMS.
 */
export function parseUpiConfirmation(text: string): ParsedUpiMessage | null {
  if (!text || text.length > 4000) return null;
  const clean = text.replace(/\r/g, ' ').replace(/\s+/g, ' ').trim();
  const patterns = [
    /(?:₹|rs\.?|inr|ரூபாய்|ரூ\.?)\s*([\d,]+(?:\.\d{1,2})?)/i,
    /([\d,]+(?:\.\d{1,2})?)\s*(?:rupees|ரூபாய்|ரூ\.?)/i
  ];
  let amountPaise: number | null = null;
  for (const pattern of patterns) {
    const match = pattern.exec(clean);
    if (match) {
      amountPaise = parseRupeesToPaise(match[1]);
      if (amountPaise && amountPaise > 0) break;
    }
  }
  if (!amountPaise || amountPaise <= 0) return null;
  if (amountPaise > 10_000_000_00) return null;

  let payerName: string | undefined;
  const fromMatch = /\b(?:from|by)\s+([A-Za-z][A-Za-z .]{2,40}?)(?=\s+(?:has|paid|sent|on|to|via|using|UPI|Ref)\b|[.,]|$)/i.exec(clean);
  if (fromMatch) payerName = fromMatch[1].trim();

  let reference: string | undefined;
  const refMatch = /(?:upi\s*ref(?:erence)?|ref(?:erence)?|utr)\s*(?:no\.?|number)?\s*[:#-]?\s*([A-Za-z0-9]{6,})/i.exec(clean);
  if (refMatch) reference = refMatch[1];

  return { amountPaise, payerName, reference };
}

export function buildPaymentMessage(input: {
  shopName: string;
  name: string;
  amountPaise: number;
  upiUri?: string;
  language: 'ta' | 'en';
}): string {
  const amount = `₹${(input.amountPaise / 100).toFixed(2)}`;
  if (input.language === 'ta') {
    return `வணக்கம் ${input.name}, ${input.shopName}-க்கு ${amount} செலுத்த இந்த UPI இணைப்பைப் பயன்படுத்தலாம்:\n${input.upiUri ?? ''}\nஇது உங்கள் சொந்த UPI செயலியில் செலுத்தப்படும்.`;
  }
  return `Hello ${input.name}, you can pay ${amount} to ${input.shopName} using this UPI link:\n${input.upiUri ?? ''}\nPayment happens in your own UPI app.`;
}
