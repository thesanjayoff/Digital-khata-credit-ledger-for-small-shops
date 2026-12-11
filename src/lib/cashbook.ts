import type { AppState, CashBookDay } from './types';
import { isFinancialEvent } from './ledger';
import { formatPaisePlain } from './money';
import { addDays, toISODate } from './dates';
import { toCsv } from './csv';

export interface CashDaySuggestion {
  date: string;
  openingCashPaise: number;
  collectionsPaise: number;
  otherSalesPaise: number;
  expensesPaise: number;
  expectedClosingPaise: number;
  countedCashPaise?: number;
  differencePaise?: number;
  saved?: CashBookDay;
  previousDate?: string;
}

export function cashCollectionsOn(state: AppState, date: string): number {
  let total = 0;
  for (const event of state.events) {
    if (!isFinancialEvent(event) || event.kind !== 'payment') continue;
    if (event.occurredAt.slice(0, 10) !== date) continue;
    if ((event.paymentMode ?? 'cash') !== 'cash') continue;
    total += event.amountPaise;
  }
  return total;
}

function findDay(state: AppState, date: string): CashBookDay | undefined {
  return state.cashBook.find((d) => d.date === date);
}

function previousClosing(state: AppState, date: string): CashBookDay | undefined {
  const earlier = state.cashBook
    .filter((d) => d.date < date)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  return earlier[0];
}

export function cashDaySuggestion(state: AppState, date: string): CashDaySuggestion {
  const saved = findDay(state, date);
  const prev = previousClosing(state, date);
  const opening = saved?.openingCashPaise ?? prev?.closingCashPaise ?? 0;
  const collections = cashCollectionsOn(state, date);
  if (saved) {
    return {
      date,
      openingCashPaise: saved.openingCashPaise,
      collectionsPaise: collections,
      otherSalesPaise: Math.max(0, saved.salesPaise - collections),
      expensesPaise: saved.expensesPaise,
      expectedClosingPaise: saved.closingCashPaise,
      countedCashPaise: saved.countedCashPaise,
      differencePaise:
        saved.countedCashPaise !== undefined ? saved.countedCashPaise - saved.closingCashPaise : undefined,
      saved,
      previousDate: prev?.date
    };
  }
  return {
    date,
    openingCashPaise: opening,
    collectionsPaise: collections,
    otherSalesPaise: 0,
    expensesPaise: 0,
    expectedClosingPaise: opening + collections,
    previousDate: prev?.date
  };
}

export function saveCashDay(
  state: AppState,
  input: {
    date: string;
    openingCashPaise: number;
    salesPaise: number;
    expensesPaise: number;
    countedCashPaise?: number;
    note?: string;
    deviceId: string;
  },
  now = new Date()
): CashBookDay {
  const closing = input.openingCashPaise + input.salesPaise - input.expensesPaise;
  const day: CashBookDay = {
    date: input.date,
    openingCashPaise: input.openingCashPaise,
    salesPaise: input.salesPaise,
    expensesPaise: input.expensesPaise,
    closingCashPaise: closing,
    countedCashPaise: input.countedCashPaise,
    note: input.note?.trim() || undefined,
    updatedAt: now.toISOString(),
    deviceId: input.deviceId
  };
  const existing = state.cashBook.findIndex((d) => d.date === input.date);
  if (existing >= 0) state.cashBook[existing] = day;
  else state.cashBook.push(day);
  state.cashBook.sort((a, b) => (a.date < b.date ? -1 : 1));
  return day;
}

export function recentCashDays(state: AppState, days = 7, today = new Date()): CashDaySuggestion[] {
  const out: CashDaySuggestion[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = toISODate(addDays(today, -i));
    out.push(cashDaySuggestion(state, date));
  }
  return out;
}

export function cashDiscrepancies(state: AppState): CashDaySuggestion[] {
  return state.cashBook
    .map((day) => cashDaySuggestion(state, day.date))
    .filter((s) => typeof s.differencePaise === 'number' && s.differencePaise !== 0)
    .sort((a, b) => Math.abs(b.differencePaise ?? 0) - Math.abs(a.differencePaise ?? 0));
}

export function cashBookCsv(state: AppState): string {
  const rows: (string | number)[][] = [
    ['date', 'opening_inr', 'sales_inr', 'expenses_inr', 'closing_inr', 'counted_inr', 'difference_inr', 'note']
  ];
  for (const day of [...state.cashBook].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    rows.push([
      day.date,
      formatPaisePlain(day.openingCashPaise),
      formatPaisePlain(day.salesPaise),
      formatPaisePlain(day.expensesPaise),
      formatPaisePlain(day.closingCashPaise),
      day.countedCashPaise !== undefined ? formatPaisePlain(day.countedCashPaise) : '',
      day.countedCashPaise !== undefined ? formatPaisePlain(day.countedCashPaise - day.closingCashPaise) : '',
      day.note ?? ''
    ]);
  }
  return toCsv(rows);
}

export function cashSummary(state: AppState, month: string): { salesPaise: number; expensesPaise: number; netPaise: number; days: number } {
  let salesPaise = 0;
  let expensesPaise = 0;
  let days = 0;
  for (const day of state.cashBook) {
    if (!day.date.startsWith(month)) continue;
    days++;
    salesPaise += day.salesPaise;
    expensesPaise += day.expensesPaise;
  }
  return { salesPaise, expensesPaise, netPaise: salesPaise - expensesPaise, days };
}
