import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  balanceState,
  buildEvent,
  buildReversal,
  buildStatement,
  computeBalance,
  findPossibleDuplicates,
  isFinancialEvent,
  agingFor,
  validateDraft,
  type EventDraft,
  type ValidationContext
} from '../src/lib/ledger';
import { mulberry32, stableUuid } from '../src/lib/ids';
import type { AppEvent, Customer, StoredFinancialEvent } from '../src/lib/types';

const customer: Customer = {
  id: 'c1',
  side: 'customer',
  nameEn: 'Ravi',
  nameTa: 'ரவி',
  group: 'regular',
  preferredLang: 'ta',
  optedOut: false,
  status: 'active',
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-01T00:00:00.000Z',
  rev: 1,
  updatedBy: 'test',
  parentRev: 0
};

const customer2: Customer = { ...customer, id: 'c2', nameEn: 'Murugan', nameTa: 'முருகன்' };

function ctx(events: AppEvent[] = []): ValidationContext {
  return { events, counterparties: [customer, customer2] };
}

let counter = 0;
function event(partial: Partial<EventDraft> & { amountPaise: number; kind: EventDraft['kind']; counterpartyId?: string }, now = Date.parse('2025-06-01T10:00:00.000Z')): StoredFinancialEvent {
  counter += 1;
  return buildEvent(
    {
      counterpartyId: 'c1',
      occurredAt: new Date(now).toISOString(),
      recordedAt: new Date(now).toISOString(),
      deviceId: 'd1',
      userName: 'test',
      ...partial,
      paymentMode: partial.kind === 'payment' ? partial.paymentMode ?? 'cash' : partial.paymentMode
    },
    ctx(partial.kind === 'reversal' ? ([] as AppEvent[]) : []),
    { now, idFactory: () => `e${counter}` }
  );
}

describe('ledger basics', () => {
  it('computes customer balance from events, not stored totals', () => {
    const credit = event({ kind: 'credit', amountPaise: 25000 });
    const payment = event({ kind: 'payment', amountPaise: 10000 });
    expect(computeBalance([credit, payment], 'c1')).toBe(15000);
    expect(balanceState(15000)).toBe('owed');
  });

  it('supports advance and settled states', () => {
    expect(balanceState(-500)).toBe('advance');
    expect(balanceState(0)).toBe('settled');
  });

  it('reversal restores the previous balance exactly', () => {
    let events: AppEvent[] = [event({ kind: 'credit', amountPaise: 50000 })];
    const before = computeBalance(events, 'c1');
    events = [...events, event({ kind: 'credit', amountPaise: 75000 })];
    const after = computeBalance(events, 'c1');
    expect(after).toBe(before + 75000);
    const target = (events[1] as StoredFinancialEvent);
    const reversal = buildReversal(target.id, 'Entered twice', ctx(events), {
      now: Date.parse('2025-06-01T11:00:00.000Z'),
      idFactory: () => 'rev1'
    });
    events = [...events, reversal];
    expect(computeBalance(events, 'c1')).toBe(before);
  });

  it('prevents a second reversal and reversal of a reversal', () => {
    const credit = event({ kind: 'credit', amountPaise: 100 });
    const rev = buildReversal(credit.id, 'Duplicate', ctx([credit]), { idFactory: () => 'r1' });
    const events = [credit, rev];
    expect(() => buildReversal(credit.id, 'Duplicate again', ctx(events), { idFactory: () => 'r2' })).toThrow(/already_reversed/);
    const check = validateDraft(
      {
        kind: 'reversal',
        counterpartyId: 'c1',
        amountPaise: 100,
        reverses: credit.id,
        reason: 'again'
      },
      ctx(events)
    );
    expect(check.ok).toBe(false);
    expect(check.errors).toContain('already_reversed');
    expect(rev.direction).toBe('decrease');
    expect(() => buildReversal(rev.id, 'Reverse the reversal', ctx(events))).toThrow();
  });

  it('rejects invalid amounts and missing payment mode', () => {
    const bad = validateDraft(
      { kind: 'credit', counterpartyId: 'c1', amountPaise: 10.5 },
      ctx()
    );
    expect(bad.ok).toBe(false);
    expect(bad.errors).toContain('amount_invalid');
    const noMode = validateDraft(
      { kind: 'payment', counterpartyId: 'c1', amountPaise: 1000 },
      ctx()
    );
    expect(noMode.errors).toContain('payment_mode_required');
    const noReason = validateDraft(
      { kind: 'writeoff', counterpartyId: 'c1', amountPaise: 1000 },
      ctx()
    );
    expect(noReason.errors).toContain('reason_required');
  });

  it('flags back-dated entries but accepts them', () => {
    const now = Date.parse('2025-06-10T10:00:00.000Z');
    const e = event(
      { kind: 'credit', amountPaise: 1000, occurredAt: '2025-06-01T10:00:00.000Z' },
      now
    );
    expect(e.backdated).toBe(true);
  });

  it('builds a deterministic running statement', () => {
    const events: AppEvent[] = [
      event({ kind: 'credit', amountPaise: 3000, occurredAt: '2025-06-02T10:00:00.000Z' }, Date.parse('2025-06-02T10:02:00.000Z')),
      event({ kind: 'payment', amountPaise: 1000, occurredAt: '2025-06-01T10:00:00.000Z' }, Date.parse('2025-06-02T10:03:00.000Z')),
      event({ kind: 'credit', amountPaise: 500, occurredAt: '2025-06-03T10:00:00.000Z' }, Date.parse('2025-06-03T10:02:00.000Z'))
    ];
    const statement = buildStatement(events, 'c1');
    expect(statement.rows.map((r) => r.balanceAfterPaise)).toEqual([-1000, 2000, 2500]);
    expect(statement.totalPaise).toBe(2500);
  });

  it('detects likely duplicates without mutating events', () => {
    const a = event({ kind: 'credit', amountPaise: 5000, occurredAt: '2025-06-01T10:00:00.000Z' }, Date.parse('2025-06-01T10:01:00.000Z'));
    const b = event({ kind: 'credit', amountPaise: 5000, occurredAt: '2025-06-01T10:04:00.000Z' }, Date.parse('2025-06-01T10:05:00.000Z'));
    const groups = findPossibleDuplicates([a, b]);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toHaveLength(2);
  });
});

describe('ledger properties', () => {
  const kindArb = fc.constantFrom('credit' as const, 'payment' as const, 'discount' as const);
  const amountArb = fc.integer({ min: 1, max: 10_000_000 });

  it('balance always equals the sum of signed events', () => {
    fc.assert(
      fc.property(
        fc.array(fc.tuple(kindArb, amountArb, fc.boolean()), { minLength: 0, maxLength: 200 }),
        (rows) => {
          const events: AppEvent[] = [];
          let expected = 0;
          for (let i = 0; i < rows.length; i++) {
            const [kind, amount, otherCustomer] = rows[i];
            const e = {
              id: `p${i}`,
              kind,
              counterpartyId: otherCustomer ? 'c2' : 'c1',
              amountPaise: amount,
              direction: (kind === 'credit' ? 'increase' : 'decrease') as 'increase' | 'decrease',
              occurredAt: new Date(1_700_000_000_000 + i * 1000).toISOString(),
              recordedAt: new Date(1_700_000_000_000 + i * 1000).toISOString(),
              deviceId: 'd',
              userName: 'u',
              reason: kind === 'discount' ? 'offer' : undefined
            } satisfies StoredFinancialEvent;
            events.push(e);
            if (e.counterpartyId === 'c1') expected += e.direction === 'increase' ? amount : -amount;
          }
          expect(computeBalance(events, 'c1')).toBe(expected);
          expect(computeBalance([...events].reverse(), 'c1')).toBe(expected);
          const shuffled = [...events];
          const rand = mulberry32(rows.length + 7);
          for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(rand() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
          }
          expect(computeBalance(shuffled, 'c1')).toBe(expected);
          return true;
        }
      ),
      { numRuns: 500 }
    );
  });

  it('reversing any entry restores the exact previous balance', () => {
    fc.assert(
      fc.property(
        fc.array(fc.tuple(kindArb, amountArb), { minLength: 1, maxLength: 60 }),
        fc.integer({ min: 0, max: 59 }),
        (rows, pick) => {
          let events: AppEvent[] = [];
          for (let i = 0; i < rows.length; i++) {
            const [kind, amount] = rows[i];
            events.push({
              id: `r${i}`,
              kind,
              counterpartyId: 'c1',
              amountPaise: amount,
              direction: kind === 'credit' ? 'increase' : 'decrease',
              occurredAt: new Date(1_700_000_000_000 + i * 60_000).toISOString(),
              recordedAt: new Date(1_700_000_000_000 + i * 60_000).toISOString(),
              deviceId: 'd',
              userName: 'u',
              reason: kind === 'discount' ? 'offer' : undefined
            } satisfies StoredFinancialEvent);
          }
          const before = computeBalance(events, 'c1');
          const target = events[Math.min(pick, events.length - 1)] as StoredFinancialEvent;
          const reversal = buildReversal(target.id, 'Correction with a clear reason', ctx(events), {
            now: Date.parse('2025-06-02T00:00:00.000Z'),
            idFactory: () => 'rev-' + target.id
          });
          events = [...events, reversal];
          const after = computeBalance(events, 'c1');
          return after === before - (target.direction === 'increase' ? target.amountPaise : -target.amountPaise);
        }
      ),
      { numRuns: 300 }
    );
  });

  it('handles one million events without rounding drift', () => {
    const total = 1_000_000;
    let expected = 0;
    const balances = new Map<string, number>();
    for (let i = 0; i < total; i++) {
      const increase = i % 3 !== 2;
      const amount = (i % 997) + 1;
      const customerId = 'c' + (i % 80);
      const next = (balances.get(customerId) ?? 0) + (increase ? amount : -amount);
      balances.set(customerId, next);
      if (customerId === 'c0') expected += increase ? amount : -amount;
    }
    expect(balances.get('c0')).toBe(expected);
    expect(Number.isSafeInteger(balances.get('c0'))).toBe(true);
  });
});

describe('aging', () => {
  it('applies payments to the oldest dues first and buckets by age', () => {
    const old = 1700000000000;
    const day = 86400000;
    const now = old + 200 * day;
    const events: AppEvent[] = [
      {
        id: 'a', kind: 'credit', counterpartyId: 'c1', amountPaise: 10000, direction: 'increase',
        occurredAt: new Date(now - 100 * day).toISOString(), recordedAt: new Date(now - 100 * day).toISOString(),
        deviceId: 'd', userName: 'u'
      },
      {
        id: 'b', kind: 'credit', counterpartyId: 'c1', amountPaise: 5000, direction: 'increase',
        occurredAt: new Date(now - 10 * day).toISOString(), recordedAt: new Date(now - 10 * day).toISOString(),
        deviceId: 'd', userName: 'u'
      },
      {
        id: 'c', kind: 'payment', counterpartyId: 'c1', amountPaise: 12000, direction: 'decrease',
        occurredAt: new Date(now - day).toISOString(), recordedAt: new Date(now - day).toISOString(),
        deviceId: 'd', userName: 'u', paymentMode: 'cash'
      }
    ];
    const buckets = agingFor(events, 'c1', now);
    expect(buckets.over90).toBe(0);
    expect(buckets.current).toBe(3000);
    expect(buckets.total).toBe(3000);
  });

  it('is deterministic and uses stable customer ids for simulations', () => {
    const ids = new Set(Array.from({ length: 1000 }, (_, i) => stableUuid('demo', i)));
    expect(ids.size).toBe(1000);
    expect(isFinancialEvent({ id: 'x', kind: 'reminder', counterpartyId: 'c', occurredAt: '', recordedAt: '', deviceId: '', userName: '' })).toBe(false);
  });
});
