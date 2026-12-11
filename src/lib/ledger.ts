import type { AppEvent, Customer, FinancialKind, LedgerEvent, StoredFinancialEvent } from './types';
import { sumPaise } from './money';
import { randomId } from './ids';

const DAY_MS = 24 * 60 * 60 * 1000;
const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;
const BACKDATE_TOLERANCE_MS = 5 * 60 * 1000;

const KIND_DIRECTION: Record<Exclude<FinancialKind, 'reversal'>, LedgerEvent['direction']> = {
  credit: 'increase',
  opening: 'increase',
  payment: 'decrease',
  discount: 'decrease',
  writeoff: 'decrease'
};

export function isFinancialEvent(event: AppEvent): event is StoredFinancialEvent {
  return (
    event.kind === 'credit' ||
    event.kind === 'payment' ||
    event.kind === 'discount' ||
    event.kind === 'writeoff' ||
    event.kind === 'opening' ||
    event.kind === 'reversal'
  );
}

export function effectOf(event: StoredFinancialEvent): number {
  return event.direction === 'increase' ? event.amountPaise : -event.amountPaise;
}

export function compareEvents(a: AppEvent, b: AppEvent): number {
  const ao = a.occurredAt || a.recordedAt;
  const bo = b.occurredAt || b.recordedAt;
  if (ao !== bo) return ao < bo ? -1 : 1;
  if (a.recordedAt !== b.recordedAt) return a.recordedAt < b.recordedAt ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export interface EventDraft {
  kind: FinancialKind;
  counterpartyId: string;
  amountPaise: number;
  occurredAt?: string;
  recordedAt?: string;
  deviceId?: string;
  userName?: string;
  note?: string;
  reason?: string;
  dueDate?: string;
  tags?: string[];
  paymentMode?: LedgerEvent['paymentMode'];
  billPhoto?: string;
  reverses?: string;
  id?: string;
  backdated?: boolean;
}

export interface ValidationContext {
  events: AppEvent[];
  counterparties: Pick<Customer, 'id' | 'archivedAt'>[];
  maxAmountPaise?: number;
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

function isValidIso(value: string | undefined): boolean {
  if (!value) return false;
  const t = Date.parse(value);
  return Number.isFinite(t) && /^\d{4}-\d{2}-\d{2}T/.test(value);
}

export function validateDraft(draft: EventDraft, ctx: ValidationContext, now = Date.now()): ValidationResult {
  const errors: string[] = [];
  if (!Number.isSafeInteger(draft.amountPaise) || draft.amountPaise <= 0) {
    errors.push('amount_invalid');
  }
  if ((draft.amountPaise ?? 0) > (ctx.maxAmountPaise ?? 10_000_000_00)) {
    errors.push('amount_too_large');
  }
  if (draft.kind === 'reversal') {
    const target = ctx.events.find((e) => e.id === draft.reverses);
    if (!target || !isFinancialEvent(target)) {
      errors.push('reversal_target_missing');
    } else {
      if (target.kind === 'reversal') errors.push('cannot_reverse_reversal');
      if (target.counterpartyId !== draft.counterpartyId) errors.push('reversal_mismatch');
      if (target.amountPaise !== draft.amountPaise) errors.push('reversal_amount_mismatch');
      const already = ctx.events.some(
        (e) => isFinancialEvent(e) && e.kind === 'reversal' && e.reverses === target.id
      );
      if (already) errors.push('already_reversed');
      const expected = target.direction === 'increase' ? 'decrease' : 'increase';
      if (draftDirection(draft, target) !== expected) errors.push('reversal_direction');
    }
    if (!draft.reason || draft.reason.trim().length < 3) errors.push('reason_required');
  } else {
    const expected = KIND_DIRECTION[draft.kind as Exclude<FinancialKind, 'reversal'>];
    if (draft.kind && expected && (draft as StoredFinancialEvent).direction && (draft as StoredFinancialEvent).direction !== expected) {
      errors.push('direction_mismatch');
    }
    if ((draft.kind === 'discount' || draft.kind === 'writeoff') && (!draft.reason || draft.reason.trim().length < 3)) {
      errors.push('reason_required');
    }
    if (draft.kind === 'payment' && !draft.paymentMode) errors.push('payment_mode_required');
  }
  if (!ctx.counterparties.some((c) => c.id === draft.counterpartyId && !c.archivedAt)) {
    errors.push('counterparty_missing');
  }
  const occurred = draft.occurredAt ?? new Date(now).toISOString();
  if (!isValidIso(occurred)) errors.push('occurred_at_invalid');
  else if (Date.parse(occurred) > now + FUTURE_TOLERANCE_MS) errors.push('occurred_at_future');
  if (draft.dueDate && !isValidIso(draft.dueDate)) errors.push('due_date_invalid');
  if ((draft.note?.length ?? 0) > 2000) errors.push('note_too_long');
  if ((draft.reason?.length ?? 0) > 500) errors.push('reason_too_long');
  if ((draft.tags?.length ?? 0) > 20) errors.push('too_many_tags');
  return { ok: errors.length === 0, errors };
}

function draftDirection(draft: EventDraft, target?: StoredFinancialEvent): LedgerEvent['direction'] {
  if (draft.kind === 'reversal') {
    if (!target) return 'decrease';
    return target.direction === 'increase' ? 'decrease' : 'increase';
  }
  return KIND_DIRECTION[draft.kind as Exclude<FinancialKind, 'reversal'>];
}

/**
 * Build a validated, immutable financial event. Corrections are always
 * represented as new events (reversals), never by mutating an old one.
 */
export function buildEvent(
  draft: EventDraft,
  ctx: ValidationContext,
  opts: { now?: number; idFactory?: () => string } = {}
): StoredFinancialEvent {
  const now = opts.now ?? Date.now();
  const idFactory = opts.idFactory ?? randomId;
  const target = draft.kind === 'reversal' ? ctx.events.find((e) => e.id === draft.reverses) : undefined;
  const occurredAt = draft.occurredAt ?? new Date(now).toISOString();
  const recordedAt = draft.recordedAt ?? new Date(now).toISOString();
  const direction = draftDirection(draft, target && isFinancialEvent(target) ? target : undefined);
  const normalized: EventDraft = { ...draft, direction } as EventDraft;
  const result = validateDraft(normalized, ctx, now);
  if (!result.ok) throw new Error(`Invalid ledger entry: ${result.errors.join(', ')}`);
  return {
    id: draft.id ?? idFactory(),
    kind: draft.kind,
    counterpartyId: draft.counterpartyId,
    amountPaise: draft.amountPaise,
    direction,
    occurredAt,
    recordedAt,
    deviceId: draft.deviceId ?? 'device-local',
    userName: draft.userName ?? 'shopkeeper',
    note: draft.note?.trim() || undefined,
    reason: draft.reason?.trim() || undefined,
    dueDate: draft.dueDate,
    tags: draft.tags,
    paymentMode: draft.paymentMode,
    billPhoto: draft.billPhoto,
    reverses: draft.reverses,
    backdated:
      draft.backdated ??
      (Date.parse(occurredAt) < Date.parse(recordedAt) - BACKDATE_TOLERANCE_MS)
  };
}

export function buildReversal(
  targetId: string,
  reason: string,
  ctx: ValidationContext,
  opts: { now?: number; idFactory?: () => string; userName?: string; deviceId?: string } = {}
): StoredFinancialEvent {
  const target = ctx.events.find((e) => e.id === targetId);
  if (!target || !isFinancialEvent(target)) throw new Error('Reversal target not found');
  return buildEvent(
    {
      kind: 'reversal',
      counterpartyId: target.counterpartyId,
      amountPaise: target.amountPaise,
      reverses: targetId,
      reason,
      occurredAt: new Date(opts.now ?? Date.now()).toISOString(),
      deviceId: opts.deviceId,
      userName: opts.userName
    },
    ctx,
    opts
  );
}

export function computeBalance(events: AppEvent[], counterpartyId: string): number {
  return sumPaise(
    events
      .filter((e): e is StoredFinancialEvent => isFinancialEvent(e) && e.counterpartyId === counterpartyId)
      .map(effectOf)
  );
}

/** Balances for every counterparty in one pass. Order has no effect on the sum. */
export function computeBalances(events: AppEvent[]): Map<string, number> {
  const totals = new Map<string, number>();
  for (const e of events) {
    if (!isFinancialEvent(e)) continue;
    const next = (totals.get(e.counterpartyId) ?? 0) + effectOf(e);
    if (!Number.isSafeInteger(next)) throw new Error('Balance overflow');
    totals.set(e.counterpartyId, next);
  }
  return totals;
}

export function balanceState(balancePaise: number): 'owed' | 'advance' | 'settled' {
  if (balancePaise > 0) return 'owed';
  if (balancePaise < 0) return 'advance';
  return 'settled';
}

export interface StatementRow {
  event: StoredFinancialEvent;
  effectPaise: number;
  balanceAfterPaise: number;
}

export function buildStatement(events: AppEvent[], counterpartyId: string) {
  const rows: StatementRow[] = [];
  let balance = 0;
  const sorted = events
    .filter((e): e is StoredFinancialEvent => isFinancialEvent(e) && e.counterpartyId === counterpartyId)
    .sort(compareEvents);
  for (const event of sorted) {
    const effectPaise = effectOf(event);
    balance += effectPaise;
    rows.push({ event, effectPaise, balanceAfterPaise: balance });
  }
  return { rows, totalPaise: balance };
}

export function lastActivityAt(events: AppEvent[], counterpartyId: string): string | undefined {
  let latest: string | undefined;
  for (const e of events) {
    if (e.counterpartyId !== counterpartyId) continue;
    const at = e.occurredAt || e.recordedAt;
    if (!latest || at > latest) latest = at;
  }
  return latest;
}

export function ageInDays(iso: string, now = Date.now()): number {
  return Math.max(0, Math.floor((now - Date.parse(iso)) / DAY_MS));
}

export interface AgingBuckets {
  current: number;
  days31to60: number;
  days61to90: number;
  over90: number;
  advance: number;
  total: number;
}

export const emptyAging = (): AgingBuckets => ({
  current: 0,
  days31to60: 0,
  days61to90: 0,
  over90: 0,
  advance: 0,
  total: 0
});

/**
 * FIFO ageing: payments are applied to the oldest outstanding amounts first.
 * This is a factual, private insight for the shopkeeper, not a credit score.
 */
export function agingFor(events: AppEvent[], counterpartyId: string, now = Date.now()): AgingBuckets {
  const sorted = events
    .filter((e): e is StoredFinancialEvent => isFinancialEvent(e) && e.counterpartyId === counterpartyId)
    .sort(compareEvents);
  const lots: { at: string; remaining: number }[] = [];
  for (const event of sorted) {
    if (event.direction === 'increase') {
      lots.push({ at: event.occurredAt, remaining: event.amountPaise });
    } else {
      let left = event.amountPaise;
      while (left > 0 && lots.length > 0) {
        const lot = lots[0];
        const take = Math.min(lot.remaining, left);
        lot.remaining -= take;
        left -= take;
        if (lot.remaining === 0) lots.shift();
      }
    }
  }
  const buckets = emptyAging();
  for (const lot of lots) {
    if (lot.remaining <= 0) continue;
    const age = ageInDays(lot.at, now);
    if (age <= 30) buckets.current += lot.remaining;
    else if (age <= 60) buckets.days31to60 += lot.remaining;
    else if (age <= 90) buckets.days61to90 += lot.remaining;
    else buckets.over90 += lot.remaining;
  }
  const total = buckets.current + buckets.days31to60 + buckets.days61to90 + buckets.over90;
  buckets.total = total;
  const balance = computeBalance(events, counterpartyId);
  buckets.advance = balance < 0 ? -balance : 0;
  return buckets;
}

export function agingAll(
  events: AppEvent[],
  counterpartyIds: string[],
  now = Date.now()
): AgingBuckets {
  const total = emptyAging();
  for (const id of counterpartyIds) {
    const b = agingFor(events, id, now);
    total.current += b.current;
    total.days31to60 += b.days31to60;
    total.days61to90 += b.days61to90;
    total.over90 += b.over90;
    total.advance += b.advance;
  }
  total.total = total.current + total.days31to60 + total.days61to90 + total.over90;
  return total;
}

export function findPossibleDuplicates(events: AppEvent[], windowMs = 10 * 60 * 1000): StoredFinancialEvent[][] {
  const financial = events.filter(isFinancialEvent).sort(compareEvents);
  const groups: StoredFinancialEvent[][] = [];
  for (let i = 0; i < financial.length; i++) {
    const a = financial[i];
    const group = [a];
    for (let j = i + 1; j < financial.length; j++) {
      const b = financial[j];
      if (Date.parse(b.occurredAt) - Date.parse(a.occurredAt) > windowMs) break;
      if (
        a.counterpartyId === b.counterpartyId &&
        a.kind === b.kind &&
        a.amountPaise === b.amountPaise &&
        a.kind !== 'reversal'
      ) {
        group.push(b);
      }
    }
    if (group.length > 1) {
      groups.push(group);
      i += group.length - 1;
    }
  }
  return groups;
}

export function lastReversibleEntry(events: AppEvent[]): StoredFinancialEvent | undefined {
  const reversedIds = new Set(
    events.filter((e) => isFinancialEvent(e) && e.kind === 'reversal').map((e) => (e as StoredFinancialEvent).reverses)
  );
  const candidates = events
    .filter(isFinancialEvent)
    .filter((e) => e.kind !== 'reversal' && !reversedIds.has(e.id))
    .sort(compareEvents);
  return candidates[candidates.length - 1];
}

export function creditLimitStatus(customer: Customer, balancePaise: number): 'ok' | 'near' | 'over' | 'none' {
  if (!customer.creditLimitPaise || customer.creditLimitPaise <= 0) return 'none';
  if (balancePaise > customer.creditLimitPaise) return 'over';
  if (balancePaise >= customer.creditLimitPaise * 0.9) return 'near';
  return 'ok';
}
