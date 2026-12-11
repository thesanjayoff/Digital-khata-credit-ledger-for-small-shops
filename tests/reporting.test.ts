import { describe, expect, it } from 'vitest';
import { defaultSettings, emptyState } from '../src/lib/defaults';
import { buildEvent } from '../src/lib/ledger';
import type { AppState, Customer } from '../src/lib/types';
import { agingReport, expectedCollections, monthlyFlow, outstandingSummary, topDebtors, customerInsight, creditLimitRows } from '../src/lib/reporting';

const DAY = 86_400_000;
const NOW = new Date('2026-12-11T10:00:00+05:30');

const customer: Customer = {
  id: 'c1',
  side: 'customer',
  nameEn: 'Ramesh',
  nameTa: 'ரமேஷ்',
  group: 'regular',
  preferredLang: 'ta',
  optedOut: false,
  status: 'active',
  createdAt: new Date(NOW.getTime() - 120 * DAY).toISOString(),
  updatedAt: new Date(NOW.getTime() - 120 * DAY).toISOString(),
  rev: 1,
  updatedBy: 'd',
  parentRev: 0,
  creditLimitPaise: 500000
};

function state(): AppState {
  const ctx = { events: [], counterparties: [customer] };
  const credit = buildEvent(
    {
      kind: 'credit',
      counterpartyId: 'c1',
      amountPaise: 100000,
      occurredAt: new Date(NOW.getTime() - 10 * DAY).toISOString(),
      deviceId: 'd'
    },
    ctx,
    { now: NOW.getTime(), idFactory: () => 'e1' }
  );
  const payment = buildEvent(
    {
      kind: 'payment',
      counterpartyId: 'c1',
      amountPaise: 40000,
      occurredAt: new Date(NOW.getTime() - 5 * DAY).toISOString(),
      deviceId: 'd',
      paymentMode: 'cash'
    },
    { ...ctx, events: [credit] },
    { now: NOW.getTime(), idFactory: () => 'e2' }
  );
  return {
    ...emptyState(defaultSettings({ shopName: 'Shop' })),
    customers: [customer, { ...customer, id: 'c2', nameEn: 'Sita', nameTa: 'சீதா', creditLimitPaise: 100000 }],
    events: [credit, payment],
    promises: [
      { id: 'p1', counterpartyId: 'c1', date: '2026-12-20', amountPaise: 60000, createdAt: NOW.toISOString(), status: 'open' }
    ],
    reminderRules: [{ id: 'r', scope: 'all', overdueDays: 0, festivals: false, enabled: true }]
  };
}

describe('reporting', () => {
  it('summarises outstanding and advances', () => {
    const summary = outstandingSummary(state());
    expect(summary.duesPaise).toBe(60000);
    expect(summary.customersWithDues).toBe(1);
  });

  it('builds FIFO aging buckets', () => {
    const aging = agingReport(state(), NOW.getTime());
    expect(aging.current).toBe(60000);
    expect(aging.total).toBe(60000);
  });

  it('summarises monthly flow', () => {
    const flow = monthlyFlow(state(), 6, NOW);
    const december = flow[flow.length - 1];
    expect(december.key).toBe('2026-12');
    expect(december.creditPaise).toBe(100000);
    expect(december.paymentPaise).toBe(40000);
    expect(december.collectionRate).toBeCloseTo(0.4, 5);
  });

  it('ranks debtors and shows insights', () => {
    const debtors = topDebtors(state());
    expect(debtors[0].customer.id).toBe('c1');
    expect(debtors[0].balancePaise).toBe(60000);
    expect(debtors[0].oldestDays).toBe(10);
    const insight = customerInsight(state(), 'c1');
    expect(insight.creditPaise).toBe(100000);
    expect(insight.paymentPaise).toBe(40000);
    expect(insight.avgDays).toBe(5);
  });

  it('estimates expected collections', () => {
    const expected = expectedCollections(state(), NOW);
    expect(expected.promisePaise).toBe(60000);
    expect(expected.historyPaise).toBeGreaterThan(0);
  });

  it('flags near and over credit limits', () => {
    const s = state();
    s.customers[0].creditLimitPaise = 65000;
    const rows = creditLimitRows(s);
    expect(rows.find((r) => r.customer.id === 'c1')?.status).toBe('near');
  });
});
