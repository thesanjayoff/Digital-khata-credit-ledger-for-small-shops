import { describe, expect, it } from 'vitest';
import { defaultSettings, emptyState } from '../src/lib/defaults';
import { buildEvent } from '../src/lib/ledger';
import type { AppState, Customer } from '../src/lib/types';
import { renderStatementHtml, statementFor, statementSummaryText } from '../src/lib/statement';
import { buildIcal } from '../src/lib/ical';
import { cashDaySuggestion, saveCashDay, cashDiscrepancies, cashBookCsv } from '../src/lib/cashbook';

const NOW = new Date('2026-12-11T10:00:00+05:30');
const customer: Customer = {
  id: 'c1',
  side: 'customer',
  nameEn: 'Ramesh',
  nameTa: 'ரமேஷ்',
  phone: '9876543210',
  area: 'Gandhi Street',
  group: 'regular',
  preferredLang: 'ta',
  optedOut: false,
  status: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  rev: 1,
  updatedBy: 'd',
  parentRev: 0
};

function state(): AppState {
  const credit = buildEvent(
    {
      kind: 'credit',
      counterpartyId: 'c1',
      amountPaise: 125050,
      occurredAt: '2026-12-01T10:00:00.000Z',
      deviceId: 'd',
      note: '<script>alert(1)</script>'
    },
    { events: [], counterparties: [customer] },
    { now: NOW.getTime(), idFactory: () => 'e1' }
  );
  const payment = buildEvent(
    {
      kind: 'payment',
      counterpartyId: 'c1',
      amountPaise: 50000,
      occurredAt: '2026-12-05T10:00:00.000Z',
      deviceId: 'd',
      paymentMode: 'cash'
    },
    { events: [credit], counterparties: [customer] },
    { now: NOW.getTime(), idFactory: () => 'e2' }
  );
  return {
    ...emptyState(defaultSettings({ shopName: '<b>Sri</b> Lakshmi', shopNameTa: 'ஸ்ரீ லக்ஷ்மி', phone: '9876543210' })),
    customers: [customer],
    events: [credit, payment]
  };
}

describe('customer statements', () => {
  it('builds a private statement with running balance', () => {
    const data = statementFor(state(), 'c1');
    expect(data.rows).toHaveLength(2);
    expect(data.totalPaise).toBe(75050);
    expect(data.rows[1].balanceAfterPaise).toBe(75050);
  });

  it('escapes shop and note content in printable HTML', () => {
    const html = renderStatementHtml(statementFor(state(), 'c1'), state().settings, 'en');
    expect(html).not.toContain('<script>alert');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&lt;b&gt;Sri&lt;/b&gt;');
    expect(html).toContain('₹750.50');
    expect(html).toContain('Content-Security-Policy');
  });

  it('produces a short share summary without entry details', () => {
    const text = statementSummaryText(statementFor(state(), 'c1'), 'ta', 'ஸ்ரீ லக்ஷ்மி');
    expect(text).toContain('₹750.50');
    expect(text).not.toContain('script');
  });

  it('exports calendar events for promises and due dates', () => {
    const s = state();
    s.promises.push({ id: 'p1', counterpartyId: 'c1', date: '2026-12-20', amountPaise: 75050, createdAt: NOW.toISOString(), status: 'open' });
    const ics = buildIcal(s, 'en');
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261220');
    expect(ics).toContain('SUMMARY:Promise: Ramesh');
    expect(ics).toContain('END:VCALENDAR');
  });
});

describe('cash book', () => {
  it('suggests opening cash and cash collections', () => {
    const suggestion = cashDaySuggestion(state(), '2026-12-05');
    expect(suggestion.collectionsPaise).toBe(50000);
    expect(suggestion.expectedClosingPaise).toBe(50000);
  });

  it('records a day and finds differences', () => {
    const s = state();
    saveCashDay(
      s,
      { date: '2026-12-05', openingCashPaise: 0, salesPaise: 50000, expensesPaise: 0, countedCashPaise: 49500, deviceId: 'd' },
      NOW
    );
    expect(s.cashBook).toHaveLength(1);
    expect(cashDiscrepancies(s)).toHaveLength(1);
    expect(cashDiscrepancies(s)[0].differencePaise).toBe(-500);
    expect(cashBookCsv(s)).toContain('2026-12-05');
  });

  it('does not count UPI as cash', () => {
    const s = state();
    const payment = s.events[1];
    if (payment.kind === 'payment') (payment as unknown as { paymentMode: string }).paymentMode = 'upi';
    expect(cashDaySuggestion(s, '2026-12-05').collectionsPaise).toBe(0);
  });
});
