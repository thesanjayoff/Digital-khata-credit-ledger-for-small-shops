import { describe, expect, it } from 'vitest';
import type { Customer } from '../src/lib/types';
import { parseAmountFromSpeech, parseVoiceEntry } from '../src/lib/voice';

const base: Customer = {
  id: 'c1',
  side: 'customer',
  nameEn: 'Ramesh Kumar',
  nameTa: 'ரமேஷ் குமார்',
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

const sita: Customer = { ...base, id: 'c2', nameEn: 'Sita Devi', nameTa: 'சீதா தேவி', phone: '9000000000' };

describe('voice entry parsing', () => {
  it('parses digits with currency words', () => {
    expect(parseAmountFromSpeech('Ramesh 500 rupees credit')).toBe(50000);
    expect(parseAmountFromSpeech('ரூபாய் 1,250 ரமேஷ் கடன்')).toBe(125000);
  });

  it('parses English number words', () => {
    expect(parseAmountFromSpeech('two thousand five hundred')).toBe(250000);
    expect(parseAmountFromSpeech('five hundred')).toBe(50000);
  });

  it('parses Tamil number words', () => {
    expect(parseAmountFromSpeech('இருநூறு ரூபாய்')).toBe(20000);
  });

  it('parses a full English entry', () => {
    const result = parseVoiceEntry('Ramesh 500 credit', [base, sita]);
    expect(result.kind).toBe('credit');
    expect(result.amountPaise).toBe(50000);
    expect(result.customer?.id).toBe('c1');
    expect(result.missing).toEqual([]);
  });

  it('parses a Tamil payment entry', () => {
    const result = parseVoiceEntry('ரமேஷ் 250 பணம் வந்தது', [base, sita]);
    expect(result.kind).toBe('payment');
    expect(result.amountPaise).toBe(25000);
    expect(result.customer?.id).toBe('c1');
  });

  it('flags ambiguity instead of guessing', () => {
    const twin: Customer = { ...base, id: 'c3' };
    const result = parseVoiceEntry('Ramesh Kumar 500 credit', [base, twin]);
    expect(result.ambiguousCustomers.length).toBeGreaterThan(1);
    expect(result.customer).toBeNull();
  });

  it('reports missing pieces', () => {
    const result = parseVoiceEntry('Ramesh credit', [base]);
    expect(result.amountPaise).toBeNull();
    expect(result.missing).toContain('amount');
  });

  it('rejects phone numbers as amounts', () => {
    expect(parseAmountFromSpeech('call 9876543210')).toBeNull();
  });
});
