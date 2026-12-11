import { describe, expect, it } from 'vitest';
import { mapCustomerRows, parseCsv, toCsv } from '../src/lib/csv';

describe('CSV handling', () => {
  it('parses quoted commas, newlines and escaped quotes', () => {
    const rows = parseCsv('name,phone\n"Ramesh, K","9876543210"\n"Sita\nDevi",9000000000\n"Bob ""the"" shop",');
    expect(rows).toHaveLength(4);
    expect(rows[1][0]).toBe('Ramesh, K');
    expect(rows[2][0]).toBe('Sita\nDevi');
    expect(rows[3][0]).toBe('Bob "the" shop');
    expect(rows[2][1]).toBe('9000000000');
  });

  it('parses BOM-prefixed CSV', () => {
    const rows = parseCsv('\uFEFFname,phone\nRamesh,9876543210\n');
    expect(rows[0][0]).toBe('name');
  });

  it('quotes cells and protects against spreadsheet formulas', () => {
    const csv = toCsv([['=SUM(A1:A2)', 'hello, world', 'normal']]);
    expect(csv).toContain("'=SUM(A1:A2)");
    expect(csv).toContain('"hello, world"');
    expect(csv.startsWith('\uFEFF')).toBe(true);
  });

  it('maps flexible headers into customer inputs', () => {
    const rows = parseCsv(
      'Name,Phone,Area,Credit Limit,Language\nRamesh,9876543210,Gandhi Street,5000,Tamil\n,9000000000,Market,200,English\n'
    );
    const result = mapCustomerRows(rows);
    expect(result.inputs).toHaveLength(1);
    expect(result.invalid).toBe(1);
    expect(result.inputs[0].nameEn).toBe('Ramesh');
    expect(result.inputs[0].phone).toBe('9876543210');
    expect(result.inputs[0].area).toBe('Gandhi Street');
    expect(result.inputs[0].creditLimitPaise).toBe(500000);
    expect(result.inputs[0].preferredLang).toBe('ta');
  });

  it('uses Tamil headers too', () => {
    const rows = parseCsv('பெயர்,தொலைபேசி\nரமேஷ்,9876543210\n');
    expect(mapCustomerRows(rows).inputs).toHaveLength(0);
    const mapped = mapCustomerRows(parseCsv('name_ta,phone\nரமேஷ்,9876543210\n'));
    expect(mapped.inputs[0].nameTa).toBe('ரமேஷ்');
  });
});
