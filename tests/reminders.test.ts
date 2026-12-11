import { describe, expect, it } from 'vitest';
import { defaultSettings, emptyState } from '../src/lib/defaults';
import { buildEvent } from '../src/lib/ledger';
import type { AppState, Customer, ReminderRule, PromiseRecord } from '../src/lib/types';
import {
  buildReminderMessage,
  canMessageNow,
  containsUnsafeLanguage,
  oldestUnpaidAgeDays,
  reminderCandidates,
  whatsappLink,
  averageDaysToPay
} from '../src/lib/reminders';

const DAY = 86_400_000;
const NOW = new Date('2026-12-11T10:00:00+05:30');

function customer(overrides: Partial<Customer> = {}): Customer {
  return {
    id: 'c1',
    side: 'customer',
    nameEn: 'Ramesh Kumar',
    nameTa: 'ரமேஷ் குமார்',
    phone: '9876543210',
    group: 'regular',
    preferredLang: 'ta',
    optedOut: false,
    status: 'active',
    createdAt: new Date(NOW.getTime() - 90 * DAY).toISOString(),
    updatedAt: new Date(NOW.getTime() - 90 * DAY).toISOString(),
    rev: 1,
    updatedBy: 'device',
    parentRev: 0,
    ...overrides
  };
}

const rule: ReminderRule = { id: 'r1', scope: 'all', overdueDays: 30, festivals: false, enabled: true };

function makeState(overrides: Partial<AppState> = {}): AppState {
  const settings = defaultSettings({ shopName: 'Sri Lakshmi Stores', shopNameTa: 'ஸ்ரீ லக்ஷ்மி ஸ்டோர்ஸ்' });
  const c = customer();
  const event = buildEvent(
    { kind: 'credit', counterpartyId: c.id, amountPaise: 100000, occurredAt: new Date(NOW.getTime() - 45 * DAY).toISOString(), deviceId: 'd' },
    { events: [], counterparties: [c] },
    { now: NOW.getTime(), idFactory: () => 'e1' }
  );
  return {
    ...emptyState(settings),
    customers: [c],
    events: [event],
    reminderRules: [rule],
    ...overrides
  };
}

describe('reminder guardrails', () => {
  it('lists customers who crossed the rule threshold', () => {
    const state = makeState();
    const candidates = reminderCandidates(state, NOW);
    expect(candidates).toHaveLength(1);
    expect(candidates[0].eligible).toBe(true);
    expect(candidates[0].balancePaise).toBe(100000);
    expect(candidates[0].oldestDueDays).toBeGreaterThan(40);
  });

  it('never reminds opted-out customers', () => {
    const c = customer({ optedOut: true });
    const state = makeState({ customers: [c] });
    const candidates = reminderCandidates(state, NOW);
    expect(candidates[0].blockedReason).toBe('optout');
    expect(candidates[0].eligible).toBe(false);
  });

  it('pauses reminders while a promise is open', () => {
    const promise: PromiseRecord = {
      id: 'p1',
      counterpartyId: 'c1',
      date: '2026-12-20',
      amountPaise: 100000,
      createdAt: NOW.toISOString(),
      status: 'open'
    };
    const state = makeState({ promises: [promise] });
    const candidates = reminderCandidates(state, NOW);
    expect(candidates[0].blockedReason).toBe('promise');
  });

  it('enforces the minimum gap and weekly cap', () => {
    const state = makeState({
      reminderLogs: [
        { id: 'l1', counterpartyId: 'c1', channel: 'whatsapp', templateId: 'friendly', tone: 'friendly', language: 'ta', at: new Date(NOW.getTime() - DAY).toISOString() }
      ]
    });
    const candidates = reminderCandidates(state, NOW);
    expect(candidates[0].eligible).toBe(false);
    expect(candidates[0].blockedReason).toBe('recent');
    expect(candidates[0].nextAllowedAt).toBeTruthy();
  });

  it('blocks quiet hours and festival days', () => {
    const settings = defaultSettings({ quietStart: '21:00', quietEnd: '08:00' });
    expect(canMessageNow(settings, new Date('2026-12-11T22:00:00+05:30')).reason).toBe('quiet');
    expect(canMessageNow(settings, new Date('2026-12-11T12:00:00+05:30')).ok).toBe(true);
    const festival = defaultSettings({
      quietStart: '21:00',
      quietEnd: '08:00',
      festivals: [{ date: '2026-12-11', label: 'Test festival' }]
    });
    expect(canMessageNow(festival, NOW).reason).toBe('festival');
    const off = defaultSettings({ globalRemindersEnabled: false });
    expect(canMessageNow(off, NOW).reason).toBe('global_off');
  });

  it('rejects threatening and shaming words in both languages', () => {
    expect(containsUnsafeLanguage('Pay or we will take legal action')).toBe(true);
    expect(containsUnsafeLanguage('We will tell everyone in the area')).toBe(true);
    expect(containsUnsafeLanguage('நீதிமன்றத்திற்கு போவோம்')).toBe(true);
    expect(containsUnsafeLanguage('வசதியானபோது செலுத்துங்கள், நன்றி')).toBe(false);
    expect(containsUnsafeLanguage('Namaskaram, please pay when convenient')).toBe(false);
  });

  it('renders a polite reminder with the balance in Indian format', () => {
    const state = makeState();
    const message = buildReminderMessage({
      customer: state.customers[0],
      balancePaise: 125050,
      settings: state.settings,
      tone: 'friendly'
    });
    expect(message).toContain('ரமேஷ் குமார்');
    expect(message).toContain('₹1,250.50');
    expect(containsUnsafeLanguage(message)).toBe(false);
  });

  it('creates a WhatsApp link with country code', () => {
    expect(whatsappLink('9876543210', 'hello')).toContain('https://wa.me/919876543210?text=hello');
    expect(whatsappLink(undefined, 'hello')).toContain('https://wa.me/?text=hello');
  });

  it('computes FIFO age and average payment days', () => {
    const state = makeState();
    const age = oldestUnpaidAgeDays(state.events, 'c1', NOW.getTime());
    expect(age).toBe(45);
    const avg = averageDaysToPay(state.events, 'c1');
    expect(avg).toBeNull();
  });
});
