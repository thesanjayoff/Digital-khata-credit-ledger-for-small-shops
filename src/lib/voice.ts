import type { Customer } from './types';
import { matchCustomer, normalizeSearch, transliterateTamil } from './text';
import { parseRupeesToPaise } from './money';

export type VoiceKind = 'credit' | 'payment' | 'discount' | 'writeoff';

export interface VoiceParseResult {
  raw: string;
  kind: VoiceKind | null;
  amountPaise: number | null;
  customer: Customer | null;
  ambiguousCustomers: Customer[];
  note: string;
  confidence: number;
  missing: ('kind' | 'amount' | 'customer')[];
}

const CREDIT_WORDS = [
  'credit', 'udhaar', 'udhar', 'udhaari', 'gave goods', 'sold on credit', 'lent', 'new credit', 'khata',
  'கடன்', 'கடன் கொடுத்தேன்', 'கொடுத்தேன்', 'சரக்கு கொடுத்தேன்', 'உதவி', 'வாங்கினான்'
];
const PAYMENT_WORDS = [
  'paid', 'payment', 'received', 'cash received', 'got money', 'settled', 'paid cash', 'upi received',
  'பணம்', 'பணம் வந்தது', 'கட்டினேன்', 'கட்டினான்', 'செலுத்தினேன்', 'செலுத்தினார்', 'வந்தது', 'திருப்பிச் செலுத்தினார்', 'பணம் கொடுத்தார்'
];
const DISCOUNT_WORDS = ['discount', 'thallupadi', 'rebate', 'தள்ளுபடி'];
const WRITEOFF_WORDS = ['write off', 'writeoff', 'waived', 'விட்டுவிடு', 'விட்டுவிட்டேன்', 'தள்ளுபடி செய்'];

const FILLER_WORDS = [
  'to', 'from', 'for', 'of', 'the', 'a', 'an', 'and', 'please', 'add', 'entry', 'rupees', 'rupee', 'rs', 'inr',
  'amount', 'paid', 'payment', 'credit', 'gave', 'goods', 'cash', 'upi', 'customer', 'name',
  'க்கு', 'இருந்து', 'என்று', 'ஒரு', 'செலுத்திய', 'கொடுத்த', 'பணம்', 'கடன்', 'தயவுசெய்து', 'பதிவு'
];

const ENGLISH_NUMBERS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90
};

const TAMIL_NUMBER_WORDS: [string, number][] = [
  ['தொண்ணூறு', 90], ['எண்பது', 80], ['எழுபது', 70], ['அறுபது', 60], ['ஐம்பது', 50], ['நாற்பது', 40],
  ['முப்பது', 30], ['இருபது', 20], ['பத்து', 10], ['தொள்ளாயிரம்', 900], ['எண்ணூறு', 800],
  ['எழுநூறு', 700], ['அறுநூறு', 600], ['ஐந்நூறு', 500], ['நானூறு', 400], ['முந்நூறு', 300],
  ['இருநூறு', 200], ['நூறு', 100], ['ஐயாயிரம்', 5000], ['நான்காயிரம்', 4000], ['மூவாயிரம்', 3000],
  ['இரண்டாயிரம்', 2000], ['ஆயிரம்', 1000]
];

export function parseAmountFromSpeech(text: string): number | null {
  const currency = /(?:₹|rs\.?|inr|rupees?|ரூபாய்|ரூ\.?)\s*([\d,]+(?:\.\d{1,2})?)|([\d,]+(?:\.\d{1,2})?)\s*(?:rupees?|ரூபாய்|ரூ\.?)/i.exec(text);
  if (currency) {
    const paise = parseRupeesToPaise((currency[1] ?? currency[2]).replace(/,/g, ''));
    if (paise && paise > 0 && paise <= 10_000_000_00) return paise;
  }
  const digits = /(?:^|\s)(\d{1,3}(?:,\d{2,3})*|\d{1,8})(?=\s|$|[.,])/g;
  let match: RegExpExecArray | null;
  while ((match = digits.exec(text))) {
    const raw = match[1].replace(/,/g, '');
    if (raw.length > 9) continue;
    const paise = parseRupeesToPaise(raw);
    if (paise && paise > 0 && paise <= 10_000_000_00) return paise;
  }
  for (const [word, value] of TAMIL_NUMBER_WORDS) {
    if (text.includes(word)) return value * 100;
  }
  const tokens = normalizeSearch(text).split(' ');
  let total = 0;
  let current = 0;
  let found = false;
  for (const token of tokens) {
    const value = ENGLISH_NUMBERS[token];
    if (value !== undefined) {
      current += value;
      found = true;
    } else if (token === 'hundred' && found) {
      current = (current || 1) * 100;
    } else if (token === 'thousand' && found) {
      total += (current || 1) * 1000;
      current = 0;
    } else if (token === 'lakh' && found) {
      total += (current || 1) * 100_000;
      current = 0;
    } else if (found && token !== 'and') {
      break;
    }
  }
  if (found && total + current > 0) return (total + current) * 100;
  return null;
}

function detectKind(text: string): VoiceKind | null {
  const lower = text.toLowerCase();
  if (WRITEOFF_WORDS.some((w) => lower.includes(w))) return 'writeoff';
  if (DISCOUNT_WORDS.some((w) => lower.includes(w))) return 'discount';
  const payment = PAYMENT_WORDS.some((w) => lower.includes(w));
  const credit = CREDIT_WORDS.some((w) => lower.includes(w));
  if (payment) return 'payment';
  if (credit) return 'credit';
  return null;
}

function stripWords(text: string, words: string[]): string {
  let out = text;
  for (const word of words) {
    out = out.replace(new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), ' ');
  }
  return out;
}

function nameMatches(transcript: string, customer: Customer): number {
  const hay = normalizeSearch(transcript);
  const candidates = [
    customer.nameEn,
    customer.nameTa,
    transliterateTamil(customer.nameTa),
    customer.area ?? ''
  ].filter(Boolean);
  let best = 0;
  for (const candidate of candidates) {
    const norm = normalizeSearch(candidate);
    if (!norm) continue;
    if (hay.includes(norm)) best = Math.max(best, norm.length);
    else {
      for (const token of norm.split(' ')) {
        if (token.length >= 4 && hay.includes(token)) best = Math.max(best, token.length);
      }
    }
  }
  return best;
}

export function matchSpokenCustomer(transcript: string, customers: Customer[]): Customer[] {
  const cleaned = stripWords(transcript, [...FILLER_WORDS, ...CREDIT_WORDS, ...PAYMENT_WORDS, ...DISCOUNT_WORDS, ...WRITEOFF_WORDS]);
  const scored = customers
    .map((customer) => ({ customer, score: nameMatches(transcript, customer) }))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score);
  if (scored.length) {
    const top = scored[0].score;
    return scored.filter((s) => s.score === top).map((s) => s.customer);
  }
  return matchCustomer(cleaned, customers).slice(0, 3);
}

export function parseVoiceEntry(transcript: string, customers: Customer[]): VoiceParseResult {
  const raw = transcript.trim();
  const kind = detectKind(raw);
  const amountPaise = parseAmountFromSpeech(raw);
  const matches = matchSpokenCustomer(raw, customers);
  const ambiguous = matches.slice(1, 4);
  const customer = matches[0] ?? null;

  let cleaned = stripWords(raw, [...FILLER_WORDS, ...CREDIT_WORDS, ...PAYMENT_WORDS, ...DISCOUNT_WORDS, ...WRITEOFF_WORDS]);
  cleaned = cleaned.replace(/(?:₹|rs\.?|inr|rupees?|ரூபாய்|ரூ\.?)?\s*[\d,]+(?:\.\d{1,2})?/gi, ' ');
  cleaned = cleaned.replace(/\b(?:hundred|thousand|lakh|and|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\b/gi, ' ');
  if (customer) {
    cleaned = cleaned.replace(new RegExp(customer.nameEn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), ' ');
    cleaned = cleaned.replace(new RegExp(customer.nameTa.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), ' ');
  }
  const note = cleaned.replace(/[.,;]+/g, ' ').replace(/\s+/g, ' ').trim();

  let confidence = 0;
  if (amountPaise) confidence += 0.4;
  if (kind) confidence += 0.3;
  if (customer) confidence += 0.3;

  const missing: VoiceParseResult['missing'] = [];
  if (!kind) missing.push('kind');
  if (!amountPaise) missing.push('amount');
  if (!customer) missing.push('customer');

  return {
    raw,
    kind,
    amountPaise,
    customer: ambiguous.length ? null : customer,
    ambiguousCustomers: matches,
    note: note.slice(0, 200),
    confidence,
    missing
  };
}

export function recognitionAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export interface VoiceCapture {
  stop: () => void;
  abort: () => void;
}

interface SpeechResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: { transcript: string };
}

interface SpeechEventLike {
  resultIndex: number;
  results: { length: number; [index: number]: SpeechResultLike };
}

interface RecognizerLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export function startVoiceCapture(
  lang: 'ta' | 'en',
  handlers: {
    onInterim?: (text: string) => void;
    onFinal: (text: string) => void;
    onError: (message: string) => void;
    onEnd?: () => void;
  }
): VoiceCapture | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => RecognizerLike;
    webkitSpeechRecognition?: new () => RecognizerLike;
  };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Ctor) return null;
  const recognizer = new Ctor();
  recognizer.lang = lang === 'ta' ? 'ta-IN' : 'en-IN';
  recognizer.continuous = false;
  recognizer.interimResults = true;
  recognizer.maxAlternatives = 1;
  let finalText = '';
  recognizer.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      const transcript = result[0]?.transcript ?? '';
      if (result.isFinal) finalText += transcript;
      else interim += transcript;
    }
    if (interim) handlers.onInterim?.(finalText + interim);
  };
  recognizer.onerror = (event) => {
    const map: Record<string, string> = {
      'not-allowed': 'mic_denied',
      'service-not-allowed': 'mic_denied',
      'no-speech': 'no_speech',
      'network': 'network',
      'audio-capture': 'no_mic'
    };
    handlers.onError(map[event.error] ?? event.error);
  };
  recognizer.onend = () => {
    if (finalText.trim()) handlers.onFinal(finalText.trim());
    handlers.onEnd?.();
  };
  try {
    recognizer.start();
  } catch {
    handlers.onError('start_failed');
    return null;
  }
  return { stop: () => recognizer.stop(), abort: () => recognizer.abort() };
}

export function speakFeedback(text: string, lang: 'ta' | 'en'): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang === 'ta' ? 'ta-IN' : 'en-IN';
    utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
  } catch {
    /* feedback is optional */
  }
}
