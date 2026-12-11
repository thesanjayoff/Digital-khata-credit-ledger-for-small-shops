import type { AppState, Customer, StoredFinancialEvent } from './types';
import { isFinancialEvent } from './ledger';
import { formatPaisePlain, parseRupeesToPaise } from './money';
import { safeSpreadsheetCell, sanitizeText } from './text';
import { addMonths, monthKey, toISODate } from './dates';
import { computeBalance } from './ledger';
import type { CustomerInput } from '../state/store';

export function toCsv(rows: (string | number)[][], protectFormula = true): string {
  const body = rows
    .map((row) =>
      row
        .map((cell) => {
          let value = String(cell ?? '');
          if (protectFormula) value = safeSpreadsheetCell(value);
          if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
          return value;
        })
        .join(',')
    )
    .join('\r\n');
  return '\uFEFF' + body + '\r\n';
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const input = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quoted) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\r') {
      if (input[i + 1] === '\n') continue;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/\s+/g, '_');
}

const HEADER_MAP: Record<string, keyof CustomerInput | 'credit_limit'> = {
  name_en: 'nameEn',
  name_english: 'nameEn',
  name: 'nameEn',
  name_ta: 'nameTa',
  name_tamil: 'nameTa',
  tamil_name: 'nameTa',
  phone: 'phone',
  phone_number: 'phone',
  mobile: 'phone',
  area: 'area',
  address: 'area',
  group: 'group',
  tag: 'group',
  credit_limit: 'credit_limit',
  limit: 'credit_limit',
  notes: 'notes',
  note: 'notes',
  language: 'preferredLang'
};

export interface ImportResult {
  inputs: CustomerInput[];
  invalid: number;
  rows: number;
}

export function mapCustomerRows(rows: string[][]): ImportResult {
  if (rows.length < 2) return { inputs: [], invalid: 0, rows: 0 };
  const headers = rows[0].map(normalizeHeader);
  const inputs: CustomerInput[] = [];
  let invalid = 0;
  for (const raw of rows.slice(1)) {
    if (raw.every((c) => !c.trim())) continue;
    const input: CustomerInput = { nameEn: '', nameTa: '' };
    let hasName = false;
    for (let i = 0; i < headers.length; i++) {
      const key = HEADER_MAP[headers[i]];
      if (!key) continue;
      const value = sanitizeText(raw[i] ?? '', 2000);
      if (!value) continue;
      if (key === 'credit_limit') {
        const paise = parseRupeesToPaise(value);
        if (paise !== null) input.creditLimitPaise = paise;
      } else if (key === 'preferredLang') {
        input.preferredLang = /^t/i.test(value) || /தமிழ்/i.test(value) ? 'ta' : 'en';
      } else {
        (input as unknown as Record<string, unknown>)[key] = value;
        if (key === 'nameEn' || key === 'nameTa') hasName = true;
      }
    }
    if (!hasName) {
      invalid++;
      continue;
    }
    inputs.push(input);
  }
  return { inputs, invalid, rows: rows.length - 1 };
}

export function entriesCsv(state: AppState, customerId?: string): string {
  const customers = new Map(state.customers.map((c) => [c.id, c]));
  const rows: (string | number)[][] = [
    [
      'entry_id', 'type', 'date_time', 'customer_id', 'customer_name', 'phone', 'amount_inr',
      'effect', 'payment_mode', 'note', 'reason', 'due_date', 'tags', 'reversal_of', 'backdated',
      'recorded_at', 'device_id', 'recorded_by'
    ]
  ];
  for (const event of state.events) {
    if (!isFinancialEvent(event)) continue;
    if (customerId && event.counterpartyId !== customerId) continue;
    const customer = customers.get(event.counterpartyId);
    rows.push([
      event.id,
      event.kind,
      event.occurredAt,
      event.counterpartyId,
      customer?.nameEn ?? '',
      customer?.phone ?? '',
      formatPaisePlain(event.amountPaise),
      event.direction === 'increase' ? 'debit' : 'credit',
      event.paymentMode ?? '',
      event.note ?? '',
      event.reason ?? '',
      event.dueDate ?? '',
      (event.tags ?? []).join('|'),
      event.reverses ?? '',
      event.backdated ? 'yes' : '',
      event.recordedAt,
      event.deviceId,
      event.userName
    ]);
  }
  return toCsv(rows);
}

export function customersCsv(state: AppState): string {
  const rows: (string | number)[][] = [
    ['customer_id', 'name_en', 'name_ta', 'phone', 'area', 'group', 'credit_limit_inr', 'balance_inr', 'language', 'opted_out', 'status', 'side']
  ];
  for (const customer of state.customers) {
    rows.push([
      customer.id,
      customer.nameEn,
      customer.nameTa,
      customer.phone ?? '',
      customer.area ?? '',
      customer.group,
      customer.creditLimitPaise ? formatPaisePlain(customer.creditLimitPaise) : '',
      formatPaisePlain(computeBalance(state.events, customer.id)),
      customer.preferredLang,
      customer.optedOut ? 'yes' : 'no',
      customer.status,
      customer.side
    ]);
  }
  return toCsv(rows);
}

export interface MonthTotalsRow {
  month: string;
  credit: number;
  payments: number;
}

export function monthlyTotalsCsv(state: AppState, months = 12, now = new Date()): string {
  const rows: (string | number)[][] = [['month', 'credit_given_inr', 'payments_received_inr']];
  for (let i = months - 1; i >= 0; i--) {
    const key = monthKey(toISODate(addMonths(now, -i)));
    rows.push([key, 0, 0]);
  }
  const index = new Map(rows.slice(1).map((r, i) => [String(r[0]), i + 1]));
  for (const event of state.events) {
    if (!isFinancialEvent(event)) continue;
    const idx = index.get(monthKey(event.occurredAt));
    if (idx === undefined) continue;
    if (event.kind === 'credit' || (event.kind === 'reversal' && event.direction === 'increase')) {
      rows[idx][1] = Number(rows[idx][1]) + event.amountPaise / 100;
    }
    if (event.kind === 'payment' || (event.kind === 'reversal' && event.direction === 'decrease')) {
      rows[idx][2] = Number(rows[idx][2]) + event.amountPaise / 100;
    }
  }
  return toCsv(rows);
}

export function agingCsv(state: AppState): string {
  const rows: (string | number)[][] = [['customer_id', 'name', 'balance_inr', 'phone']];
  for (const customer of state.customers) {
    if (customer.side !== 'customer') continue;
    rows.push([customer.id, customer.nameEn, formatPaisePlain(computeBalance(state.events, customer.id)), customer.phone ?? '']);
  }
  return toCsv(rows);
}

export function financialEvents(state: AppState): StoredFinancialEvent[] {
  return state.events.filter(isFinancialEvent);
}

export function customerExportJson(state: AppState, customer: Customer): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      customer: {
        id: customer.id,
        nameEn: customer.nameEn,
        nameTa: customer.nameTa,
        phone: customer.phone,
        area: customer.area,
        group: customer.group,
        notes: customer.notes,
        preferredLang: customer.preferredLang
      },
      events: state.events.filter((e) => e.counterpartyId === customer.id),
      promises: state.promises.filter((p) => p.counterpartyId === customer.id),
      responses: state.responses.filter((r) => r.counterpartyId === customer.id),
      reminders: state.reminderLogs.filter((r) => r.counterpartyId === customer.id)
    },
    null,
    2
  );
}
