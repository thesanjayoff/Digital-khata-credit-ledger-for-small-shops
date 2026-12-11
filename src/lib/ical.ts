import type { AppState, Customer } from './types';
import { formatINR } from './money';

function icsEscape(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function icsDate(date: string): string {
  return date.replace(/-/g, '');
}

function icsStamp(): string {
  return new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function foldLine(line: string): string {
  if (line.length <= 73) return line;
  const parts: string[] = [];
  let rest = line;
  parts.push(rest.slice(0, 73));
  rest = rest.slice(73);
  while (rest.length) {
    parts.push(' ' + rest.slice(0, 72));
    rest = rest.slice(72);
  }
  return parts.join('\r\n');
}

export function buildIcal(state: AppState, lang: 'ta' | 'en' = state.settings.language): string {
  const customers = new Map(state.customers.map((c) => [c.id, c]));
  const events: string[] = [];
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kanakku//Credit Ledger//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    foldLine(`X-WR-CALNAME:${icsEscape(lang === 'ta' ? 'கணக்கு நினைவூட்டல்கள்' : 'Kanakku reminders')}`)
  ];

  const now = icsStamp();

  for (const promise of state.promises) {
    if (promise.status !== 'open') continue;
    const customer = customers.get(promise.counterpartyId);
    if (!customer) continue;
    const name = lang === 'ta' ? customer.nameTa || customer.nameEn : customer.nameEn;
    const amount = promise.amountPaise ? ` ${formatINR(promise.amountPaise)}` : '';
    const summary = lang === 'ta' ? `வாக்குறுதி: ${name}${amount}` : `Promise: ${name}${amount}`;
    const description =
      lang === 'ta'
        ? `${name} இன்று ${formatINR(promise.amountPaise ?? 0)} செலுத்துவதாகக் கூறியுள்ளார்.${promise.note ? `\n${promise.note}` : ''}`
        : `${name} promised to pay${amount || ' the balance'} on this date.${promise.note ? `\n${promise.note}` : ''}`;
    events.push(
      [
        'BEGIN:VEVENT',
        foldLine(`UID:promise-${promise.id}@kanakku`),
        `DTSTAMP:${now}`,
        `DTSTART;VALUE=DATE:${icsDate(promise.date)}`,
        `DTEND;VALUE=DATE:${icsDate(nextDay(promise.date))}`,
        foldLine(`SUMMARY:${icsEscape(summary)}`),
        foldLine(`DESCRIPTION:${icsEscape(description)}`),
        'TRANSP:TRANSPARENT',
        'END:VEVENT'
      ].join('\r\n')
    );
  }

  for (const event of state.events) {
    if (event.kind !== 'credit' || !('dueDate' in event) || !event.dueDate) continue;
    const customer = customers.get(event.counterpartyId);
    if (!customer) continue;
    const name = lang === 'ta' ? customer.nameTa || customer.nameEn : customer.nameEn;
    const summary = lang === 'ta' ? `கடன் தவணை: ${name}` : `Credit due: ${name}`;
    events.push(
      [
        'BEGIN:VEVENT',
        foldLine(`UID:due-${event.id}@kanakku`),
        `DTSTAMP:${now}`,
        `DTSTART;VALUE=DATE:${icsDate(event.dueDate)}`,
        `DTEND;VALUE=DATE:${icsDate(nextDay(event.dueDate))}`,
        foldLine(`SUMMARY:${icsEscape(summary)}`),
        foldLine(
          `DESCRIPTION:${icsEscape(
            lang === 'ta'
              ? `${formatINR(event.amountPaise)} கடன் தவணை.`
              : `Credit of ${formatINR(event.amountPaise)} is due.`
          )}`
        ),
        'TRANSP:TRANSPARENT',
        'END:VEVENT'
      ].join('\r\n')
    );
  }

  lines.push(...events, 'END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

function nextDay(date: string): string {
  const d = new Date(date + 'T12:00:00');
  d.setDate(d.getDate() + 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function customerEventCount(state: AppState, customer: Customer): number {
  return state.events.filter((e) => e.counterpartyId === customer.id).length;
}
