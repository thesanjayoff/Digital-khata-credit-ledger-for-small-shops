import type { Customer, AppEvent, StoredFinancialEvent } from './types';
import { isFinancialEvent } from './ledger';
import type { TFunction } from '../i18n';

export function displayName(customer: Customer | undefined, lang: 'ta' | 'en'): string {
  if (!customer) return '—';
  if (lang === 'ta') return customer.nameTa || customer.nameEn;
  return customer.nameEn || customer.nameTa;
}

export function otherName(customer: Customer | undefined, lang: 'ta' | 'en'): string {
  if (!customer) return '';
  if (lang === 'ta') return customer.nameEn || customer.nameTa;
  return customer.nameTa || customer.nameEn;
}

export function eventTitle(event: AppEvent, t: TFunction): string {
  if (!isFinancialEvent(event)) {
    const map: Record<string, Parameters<TFunction>[0]> = {
      reminder: 'timeline_reminder',
      confirmation: 'timeline_confirmation',
      dispute: 'timeline_dispute',
      dispute_resolved: 'timeline_dispute',
      promise: 'timeline_promise',
      promise_kept: 'timeline_promise',
      promise_broken: 'timeline_promise',
      optout: 'timeline_optout',
      optin: 'timeline_optout',
      note: 'timeline_note',
      statement_shared: 'statement'
    };
    return t(map[event.kind] ?? 'timeline_note');
  }
  const map: Record<StoredFinancialEvent['kind'], Parameters<TFunction>[0]> = {
    credit: 'timeline_credit',
    payment: 'timeline_payment',
    discount: 'timeline_discount',
    writeoff: 'timeline_writeoff',
    opening: 'timeline_opening',
    reversal: 'timeline_reversal'
  };
  return t(map[event.kind]);
}

export function relativeTime(iso: string, t: TFunction): string {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return '';
  const diff = Date.now() - then;
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return t('time_just_now');
  if (minutes < 60) return t('time_minutes_ago', { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('time_hours_ago', { n: hours });
  const days = Math.floor(hours / 24);
  if (days < 30) return t('time_days_ago', { n: days });
  return new Date(then).toLocaleDateString();
}

export function sortByRecent(a: AppEvent, b: AppEvent): number {
  return (b.occurredAt || b.recordedAt).localeCompare(a.occurredAt || a.recordedAt);
}

export function isDemoCustomer(customer: Customer | undefined): boolean {
  return Boolean(customer?.id.startsWith('demo-'));
}

export function phoneDigits(phone: string | undefined): string {
  return (phone ?? '').replace(/\D/g, '');
}
