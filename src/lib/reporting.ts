import type { AppState, Customer, StoredFinancialEvent } from './types';
import { agingAll, computeBalances, computeBalance, isFinancialEvent } from './ledger';
import { addMonths, monthKey, monthLabel, toISODate } from './dates';
import { averageDaysToPay, oldestUnpaidAgeDays } from './reminders';

export interface OutstandingSummary {
  duesPaise: number;
  advancePaise: number;
  customersWithDues: number;
  activeCustomers: number;
  supplierPayablePaise: number;
}

export function outstandingSummary(state: AppState): OutstandingSummary {
  const balances = computeBalances(state.events);
  let dues = 0;
  let advances = 0;
  let duesCount = 0;
  let active = 0;
  let supplier = 0;
  for (const customer of state.customers) {
    if (customer.archivedAt) continue;
    const balance = balances.get(customer.id) ?? 0;
    if (customer.side === 'supplier') {
      if (balance > 0) supplier += balance;
      continue;
    }
    if (customer.status === 'active') active++;
    if (balance > 0) {
      dues += balance;
      duesCount++;
    } else if (balance < 0) {
      advances += -balance;
    }
  }
  return { duesPaise: dues, advancePaise: advances, customersWithDues: duesCount, activeCustomers: active, supplierPayablePaise: supplier };
}

export interface AgingReport {
  current: number;
  days31to60: number;
  days61to90: number;
  over90: number;
  total: number;
  advance: number;
}

export function agingReport(state: AppState, now = Date.now()): AgingReport {
  const ids = state.customers.filter((c) => c.side === 'customer' && !c.archivedAt).map((c) => c.id);
  return agingAll(state.events, ids, now);
}

export interface FlowPoint {
  key: string;
  label: string;
  creditPaise: number;
  paymentPaise: number;
  collectionRate: number | null;
}

export function monthlyFlow(state: AppState, months = 6, now = new Date()): FlowPoint[] {
  const points: FlowPoint[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = addMonths(now, -i);
    const key = monthKey(toISODate(d));
    points.push({
      key,
      label: monthLabel(key, state.settings.language),
      creditPaise: 0,
      paymentPaise: 0,
      collectionRate: null
    });
  }
  const map = new Map(points.map((p) => [p.key, p]));
  for (const event of state.events) {
    if (!isFinancialEvent(event)) continue;
    const point = map.get(monthKey(event.occurredAt));
    if (!point) continue;
    if (event.kind === 'credit' || event.kind === 'opening') point.creditPaise += event.amountPaise;
    if (event.kind === 'payment') point.paymentPaise += event.amountPaise;
    if (event.kind === 'reversal') {
      if (event.direction === 'increase') point.creditPaise += event.amountPaise;
      else point.paymentPaise += event.amountPaise;
    }
  }
  for (const point of points) {
    point.collectionRate = point.creditPaise > 0 ? Math.min(1, point.paymentPaise / point.creditPaise) : null;
  }
  return points;
}

export interface DebtorRow {
  customer: Customer;
  balancePaise: number;
  oldestDays: number;
  lastActivity?: string;
}

export function topDebtors(state: AppState, limit = 10): DebtorRow[] {
  const rows: DebtorRow[] = [];
  for (const customer of state.customers) {
    if (customer.side !== 'customer' || customer.archivedAt) continue;
    const balancePaise = computeBalance(state.events, customer.id);
    if (balancePaise <= 0) continue;
    rows.push({
      customer,
      balancePaise,
      oldestDays: oldestUnpaidAgeDays(state.events, customer.id)
    });
  }
  return rows.sort((a, b) => b.balancePaise - a.balancePaise).slice(0, limit);
}

export function inactiveCustomers(state: AppState, days = 60, now = Date.now()): DebtorRow[] {
  const out: DebtorRow[] = [];
  for (const customer of state.customers) {
    if (customer.side !== 'customer' || customer.archivedAt) continue;
    let latest = 0;
    for (const event of state.events) {
      if (event.counterpartyId !== customer.id) continue;
      latest = Math.max(latest, Date.parse(event.occurredAt) || 0);
    }
    if (latest && now - latest > days * 86_400_000) {
      out.push({
        customer,
        balancePaise: computeBalance(state.events, customer.id),
        oldestDays: Math.floor((now - latest) / 86_400_000),
        lastActivity: new Date(latest).toISOString()
      });
    }
  }
  return out.sort((a, b) => b.oldestDays - a.oldestDays);
}

export function creditLimitRows(state: AppState): { customer: Customer; balancePaise: number; status: 'near' | 'over' }[] {
  const rows: { customer: Customer; balancePaise: number; status: 'near' | 'over' }[] = [];
  for (const customer of state.customers) {
    if (customer.side !== 'customer' || customer.archivedAt || !customer.creditLimitPaise) continue;
    const balance = computeBalance(state.events, customer.id);
    if (balance > customer.creditLimitPaise) rows.push({ customer, balancePaise: balance, status: 'over' });
    else if (balance >= customer.creditLimitPaise * 0.9) rows.push({ customer, balancePaise: balance, status: 'near' });
  }
  return rows.sort((a, b) => b.balancePaise - a.balancePaise);
}

export function healthOverdueShare(state: AppState, now = Date.now()): { overdue60Paise: number; pct: number } {
  const aging = agingReport(state, now);
  const overdue60 = aging.days61to90 + aging.over90;
  const total = aging.total;
  return { overdue60Paise: overdue60, pct: total > 0 ? Math.round((overdue60 / total) * 100) : 0 };
}

export interface ExpectedCollections {
  promisePaise: number;
  historyPaise: number;
  totalPaise: number;
  basisDays: number;
}

export function expectedCollections(state: AppState, now = new Date()): ExpectedCollections {
  const today = now.getTime();
  let promisePaise = 0;
  for (const promise of state.promises) {
    if (promise.status !== 'open') continue;
    const at = Date.parse(promise.date + 'T12:00:00');
    if (at >= today && at <= today + 30 * 86_400_000) {
      const balance = computeBalance(state.events, promise.counterpartyId);
      promisePaise += Math.min(promise.amountPaise ?? balance, Math.max(0, balance));
    }
  }
  let paid90 = 0;
  for (const event of state.events) {
    if (!isFinancialEvent(event) || event.kind !== 'payment') continue;
    if (today - Date.parse(event.occurredAt) <= 90 * 86_400_000) paid90 += event.amountPaise;
  }
  const daily = paid90 / 90;
  const historyPaise = Math.round(daily * 30);
  return {
    promisePaise,
    historyPaise,
    totalPaise: promisePaise + historyPaise,
    basisDays: 90
  };
}

export interface CustomerInsight {
  balancePaise: number;
  avgDays: number | null;
  creditPaise: number;
  paymentPaise: number;
  entries: number;
  lastActivity?: string;
}

export function customerInsight(state: AppState, customerId: string): CustomerInsight {
  let creditPaise = 0;
  let paymentPaise = 0;
  let entries = 0;
  let lastActivity: string | undefined;
  for (const event of state.events) {
    if (event.counterpartyId !== customerId) continue;
    entries++;
    if (!lastActivity || event.occurredAt > lastActivity) lastActivity = event.occurredAt;
    if (!isFinancialEvent(event)) continue;
    if (event.direction === 'increase') creditPaise += event.amountPaise;
    else paymentPaise += event.amountPaise;
  }
  return {
    balancePaise: computeBalance(state.events, customerId),
    avgDays: averageDaysToPay(state.events, customerId),
    creditPaise,
    paymentPaise,
    entries,
    lastActivity
  };
}

export function balanceRows(state: AppState): { customer: Customer; balancePaise: number }[] {
  return state.customers
    .filter((c) => c.side === 'customer' && !c.archivedAt)
    .map((customer) => ({ customer, balancePaise: computeBalance(state.events, customer.id) }));
}

export function entriesFor(state: AppState, customerId: string): StoredFinancialEvent[] {
  return state.events
    .filter((e): e is StoredFinancialEvent => isFinancialEvent(e) && e.counterpartyId === customerId)
    .sort((a, b) => (a.occurredAt === b.occurredAt ? (a.id < b.id ? -1 : 1) : a.occurredAt < b.occurredAt ? -1 : 1));
}
