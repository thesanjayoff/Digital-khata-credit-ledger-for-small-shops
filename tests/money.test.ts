import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { digitsToPaise, formatINR, groupIndian, parseRupeesToPaise, sumPaise } from '../src/lib/money';

describe('Indian money formatting', () => {
  it('groups digits the Indian way', () => {
    expect(groupIndian('1')).toBe('1');
    expect(groupIndian('999')).toBe('999');
    expect(groupIndian('1000')).toBe('1,000');
    expect(groupIndian('123456')).toBe('1,23,456');
    expect(groupIndian('123456789')).toBe('12,34,56,789');
    expect(formatINR(123456789)).toBe('₹12,34,567.89');
    expect(formatINR(25000)).toBe('₹250');
    expect(formatINR(25050)).toBe('₹250.50');
    expect(formatINR(-25000)).toBe('-₹250');
    expect(formatINR(0)).toBe('₹0');
    expect(formatINR(123456789, { decimals: 2 })).toBe('₹12,34,567.89');
  });

  it('parses rupee input without floating point drift', () => {
    expect(parseRupeesToPaise('1,23,456.78')).toBe(12345678);
    expect(parseRupeesToPaise('₹ 250')).toBe(25000);
    expect(parseRupeesToPaise('250.5')).toBe(25050);
    expect(parseRupeesToPaise('0.01')).toBe(1);
    expect(parseRupeesToPaise('')).toBeNull();
    expect(parseRupeesToPaise('12.345')).toBeNull();
    expect(parseRupeesToPaise('-5')).toBeNull();
    expect(parseRupeesToPaise('abc')).toBeNull();
  });

  it('keypad digits convert exactly', () => {
    expect(digitsToPaise('25000')).toBe(25000);
    expect(digitsToPaise('25050')).toBe(25050);
    expect(digitsToPaise('1')).toBe(1);
    expect(digitsToPaise('')).toBe(0);
    expect(digitsToPaise('000250')).toBe(250);
  });

  it('never loses a paisa across random round trips', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 999_999_999_99 }), (paise) => {
        const text = `${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, '0')}`;
        return parseRupeesToPaise(text) === paise;
      }),
      { numRuns: 2000 }
    );
  });

  it('sums only safe integers', () => {
    expect(sumPaise([1, 2, 3])).toBe(6);
    expect(() => sumPaise([1.5])).toThrow();
    expect(() => sumPaise([Number.MAX_SAFE_INTEGER, 1])).toThrow();
  });
});
