import type { AppState, Customer, MessageTone, PromiseRecord, ReminderLog, ReminderRule, StoredFinancialEvent } from './types';
import { isFinancialEvent } from './ledger';
import { computeBalance, compareEvents } from './ledger';
import { formatDate, isQuietHours, todayISODate } from './dates';
import { formatINR } from './money';

export const DEFAULT_TEMPLATES: Record<MessageTone, { en: string; ta: string }> = {
  friendly: {
    en: 'Namaskaram {name}, a small reminder from {shop}. Your balance is {amount}. Whenever it is convenient, please pay. If you have already paid, kindly ignore this message. Thank you.',
    ta: 'வணக்கம் {name}, {shop}-இலிருந்து ஒரு சிறு நினைவூட்டல். உங்கள் இருப்பு {amount}. வசதியானபோது தயவுசெய்து செலுத்துங்கள். ஏற்கனவே செலுத்தியிருந்தால் இதைப் புறக்கணியுங்கள். நன்றி.'
  },
  neutral: {
    en: 'Hello {name}, this is {shop}. Your outstanding balance is {amount}. Please let us know when you plan to pay. Thank you.',
    ta: 'வணக்கம் {name}, இது {shop}. உங்கள் நிலுவை {amount}. எப்போது செலுத்துவீர்கள் என்று தெரிவிக்கவும். நன்றி.'
  },
  firm: {
    en: 'Hello {name}, this is a polite follow-up from {shop}. Your balance of {amount} is still pending. Please pay at your earliest convenience, or tell us a date so we can note it. Thank you.',
    ta: 'வணக்கம் {name}, {shop}-இலிருந்து மரியாதையான நினைவூட்டல். உங்கள் {amount} இருப்பு இன்னும் நிலுவையில் உள்ளது. விரைவில் செலுத்துங்கள் அல்லது ஒரு தேதி சொல்லுங்கள், குறித்துக்கொள்கிறோம். நன்றி.'
  }
};

const UNSAFE_PATTERNS = [
  /\bcourt\b/i,
  /\bpolice\b/i,
  /\barrest\b/i,
  /\bsue\b/i,
  /\blegal action\b/i,
  /\bdefaulter\b/i,
  /\bblacklist\b/i,
  /\bshame\b/i,
  /\bpublic(ly)?\b/i,
  /\btell everyone\b/i,
  /\beveryone\b.*\b(know|tell)\b/i,
  /\b(tell|show)\b.*\b(street|area|village|town)\b/i,
  /\beveryone will know\b/i,
  /\bwhat will people say\b/i,
  /\bwe will come\b/i,
  /\bpay or else\b/i,
  /நீதிமன்ற/i,
  /போலீ[ஸச]/i,
  /காவல்/i,
  /வழக்கு/i,
  /அவமான/i,
  /வெளியே சொல்/i,
  /ஊருக்கு தெரிய/i,
  /பொது.*பட்டிய/i,
  /கட்டாயம்/i
];

export function containsUnsafeLanguage(text: string): boolean {
  return UNSAFE_PATTERNS.some((pattern) => pattern.test(text));
}

export interface TemplateVars {
  name: string;
  amount: string;
  shop: string;
  upi?: string;
  date?: string;
  app?: string;
}

export function renderTemplate(template: string, vars: TemplateVars): string {
  let output = template;
  for (const [key, value] of Object.entries(vars)) {
    output = output.split(`{${key}}`).join(value ?? '');
  }
  return output;
}

export function todayIsFestival(settings: { festivals: { date: string; label: string }[] }, now = new Date()): string | undefined {
  const today = todayISODate(now);
  return settings.festivals.find((f) => f.date === today)?.label;
}

export function quietNow(settings: { quietStart: string; quietEnd: string }, now = new Date()): boolean {
  return isQuietHours(now, settings.quietStart, settings.quietEnd);
}

export function canMessageNow(
  settings: AppState['settings'],
  now = new Date()
): { ok: boolean; reason?: 'quiet' | 'festival' | 'global_off'; festival?: string } {
  if (!settings.globalRemindersEnabled) return { ok: false, reason: 'global_off' };
  const festival = todayIsFestival(settings, now);
  if (festival) return { ok: false, reason: 'festival', festival };
  if (quietNow(settings, now)) return { ok: false, reason: 'quiet' };
  return { ok: true };
}

function ruleMatches(
  rule: ReminderRule,
  customer: Customer,
  balancePaise: number,
  oldestDueDays: number,
  now: Date,
  festivals: { date: string; label: string }[]
): boolean {
  if (!rule.enabled) return false;
  if (rule.scope === 'group' && customer.group !== rule.target) return false;
  if (rule.scope === 'customer' && customer.id !== rule.target) return false;
  if (rule.minBalancePaise && balancePaise < rule.minBalancePaise) return false;
  if (rule.overdueDays !== undefined && oldestDueDays < rule.overdueDays) return false;
  if (rule.dayOfMonth !== undefined && now.getDate() !== rule.dayOfMonth) return false;
  if (rule.festivals) {
    const soon = festivals.some((f) => {
      const days = (Date.parse(f.date + 'T12:00:00') - now.getTime()) / 86_400_000;
      return days >= 0 && days <= 14;
    });
    if (!soon) return false;
  }
  return true;
}

export function oldestUnpaidAgeDays(events: AppState['events'], counterpartyId: string, now = Date.now()): number {
  const sorted = events
    .filter((e): e is StoredFinancialEvent => isFinancialEvent(e) && e.counterpartyId === counterpartyId)
    .sort(compareEvents);
  const lots: { at: string; remaining: number }[] = [];
  for (const event of sorted) {
    if (event.direction === 'increase') {
      lots.push({ at: event.occurredAt, remaining: event.amountPaise });
    } else {
      let left = event.amountPaise;
      while (left > 0 && lots.length) {
        const lot = lots[0];
        const take = Math.min(lot.remaining, left);
        lot.remaining -= take;
        left -= take;
        if (lot.remaining === 0) lots.shift();
      }
    }
  }
  if (!lots.length) return 0;
  return Math.max(0, Math.floor((now - Date.parse(lots[0].at)) / 86_400_000));
}

export interface ReminderCandidate {
  customer: Customer;
  balancePaise: number;
  oldestDueDays: number;
  promise?: PromiseRecord;
  promiseBroken: boolean;
  eligible: boolean;
  blockedReason?: 'optout' | 'recent' | 'promise' | 'no_rule' | 'settled';
  nextAllowedAt?: string;
  lastReminderAt?: string;
}

export function reminderCandidates(
  state: AppState,
  now = new Date()
): ReminderCandidate[] {
  const logByCustomer = new Map<string, ReminderLog[]>();
  for (const log of state.reminderLogs) {
    const list = logByCustomer.get(log.counterpartyId) ?? [];
    list.push(log);
    logByCustomer.set(log.counterpartyId, list);
  }
  const openPromises = new Map<string, PromiseRecord>();
  for (const promise of state.promises) {
    if (promise.status === 'open') openPromises.set(promise.counterpartyId, promise);
  }
  const results: ReminderCandidate[] = [];
  const rules: ReminderRule[] = state.reminderRules.length
    ? state.reminderRules
    : [{ id: 'fallback', scope: 'all', enabled: true, festivals: false, overdueDays: 0 }];
  for (const customer of state.customers) {
    if (customer.side !== 'customer' || customer.archivedAt) continue;
    const balancePaise = computeBalance(state.events, customer.id);
    const oldestDueDays = oldestUnpaidAgeDays(state.events, customer.id, now.getTime());
    const matched = rules.some((rule) =>
      ruleMatches(rule, customer, balancePaise, oldestDueDays, now, state.settings.festivals)
    );
    if (!matched && !openPromises.has(customer.id)) continue;
    const promise = openPromises.get(customer.id);
    const logs = logByCustomer.get(customer.id) ?? [];
    const last = logs.sort((a, b) => (a.at < b.at ? 1 : -1))[0];
    const promiseBroken = Boolean(promise && Date.parse(promise.date) < now.getTime());
    let eligible = true;
    let blockedReason: ReminderCandidate['blockedReason'];
    if (balancePaise <= 0) {
      eligible = false;
      blockedReason = 'settled';
    } else if (customer.optedOut) {
      eligible = false;
      blockedReason = 'optout';
    } else if (promise && !promiseBroken) {
      eligible = false;
      blockedReason = 'promise';
    } else if (!state.settings.globalRemindersEnabled) {
      eligible = false;
      blockedReason = 'no_rule';
    }
    let lastReminderAt: string | undefined;
    if (last) {
      lastReminderAt = last.at;
      const days = (now.getTime() - Date.parse(last.at)) / 86_400_000;
      const weekCount = logs.filter((l) => now.getTime() - Date.parse(l.at) < 7 * 86_400_000).length;
      if (days < state.settings.reminderCapDays || weekCount >= state.settings.reminderMaxPerWeek) {
        eligible = false;
        blockedReason = 'recent';
        const next = new Date(now.getTime() + Math.max(0, state.settings.reminderCapDays - days) * 86_400_000);
        results.push({
          customer,
          balancePaise,
          oldestDueDays,
          promise,
          promiseBroken,
          eligible,
          blockedReason,
          nextAllowedAt: next.toISOString(),
          lastReminderAt
        });
        continue;
      }
    }
    results.push({
      customer,
      balancePaise,
      oldestDueDays,
      promise,
      promiseBroken,
      eligible,
      blockedReason,
      lastReminderAt
    });
  }
  return results.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    if (b.balancePaise !== a.balancePaise) return b.balancePaise - a.balancePaise;
    return b.oldestDueDays - a.oldestDueDays;
  });
}

export function buildReminderMessage(input: {
  customer: Customer;
  balancePaise: number;
  settings: AppState['settings'];
  tone: MessageTone;
  template?: string;
  upiUri?: string;
  language?: 'ta' | 'en';
}): string {
  const lang = input.language ?? input.customer.preferredLang;
  const template =
    input.template ??
    input.settings.messageTemplates?.[input.tone]?.[lang] ??
    DEFAULT_TEMPLATES[input.tone][lang];
  const shop = lang === 'ta' ? input.settings.shopNameTa || input.settings.shopName : input.settings.shopName;
  let message = renderTemplate(template, {
    name: input.customer.nameTa || input.customer.nameEn,
    amount: formatINR(input.balancePaise),
    shop,
    upi: input.upiUri ?? '',
    date: formatDate(new Date().toISOString(), lang),
    app: ''
  });
  if (input.upiUri && !message.includes(input.upiUri)) {
    message += lang === 'ta' ? `\nUPI: ${input.upiUri}` : `\nUPI: ${input.upiUri}`;
  }
  return message;
}

export function whatsappLink(phone: string | undefined, message: string): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  const target = digits ? (digits.length === 10 ? `91${digits}` : digits) : '';
  return `https://wa.me/${target}?text=${encodeURIComponent(message)}`;
}

export function smsLink(phone: string | undefined, message: string): string {
  const target = (phone ?? '').replace(/\s/g, '');
  return `sms:${target}?body=${encodeURIComponent(message)}`;
}

export function telLink(phone: string | undefined): string {
  return `tel:${(phone ?? '').replace(/\s/g, '')}`;
}

/** Average days a customer takes to pay. Private insight, not a score. */
export function averageDaysToPay(events: AppState['events'], counterpartyId: string): number | null {
  const sorted = events
    .filter((e): e is StoredFinancialEvent => isFinancialEvent(e) && e.counterpartyId === counterpartyId)
    .sort(compareEvents);
  const lots: { at: number; remaining: number }[] = [];
  let totalDays = 0;
  let counted = 0;
  for (const event of sorted) {
    if (event.direction === 'increase') {
      lots.push({ at: Date.parse(event.occurredAt), remaining: event.amountPaise });
    } else {
      let left = event.amountPaise;
      while (left > 0 && lots.length) {
        const lot = lots[0];
        const take = Math.min(lot.remaining, left);
        const days = Math.max(0, (Date.parse(event.occurredAt) - lot.at) / 86_400_000);
        totalDays += days * take;
        counted += take;
        lot.remaining -= take;
        left -= take;
        if (lot.remaining === 0) lots.shift();
      }
    }
  }
  if (!counted) return null;
  return Math.round((totalDays / counted) * 10) / 10;
}

export function promisesFor(state: AppState, customerId?: string): PromiseRecord[] {
  return state.promises.filter((p) => (customerId ? p.counterpartyId === customerId : true));
}
