import { describe, expect, it } from 'vitest';
import { buildUpiUri, buildPaymentMessage, isValidUpiId, parseUpiConfirmation } from '../src/lib/upi';

describe('UPI links', () => {
  it('accepts valid VPAs and rejects junk', () => {
    expect(isValidUpiId('srilakshmi@okhdfcbank')).toBe(true);
    expect(isValidUpiId('shop.123@ybl')).toBe(true);
    expect(isValidUpiId('not a vpa@bank')).toBe(false);
    expect(isValidUpiId('https://evil.example')).toBe(false);
    expect(isValidUpiId('@bank')).toBe(false);
    expect(isValidUpiId('shop@')).toBe(false);
  });

  it('builds an encoded NPCI payment URI', () => {
    const uri = buildUpiUri({
      pa: 'srilakshmi@okhdfcbank',
      pn: 'Sri Lakshmi & Sons',
      amPaise: 125050,
      tn: 'Rice & biscuits #12',
      tr: 'INV-2026-001'
    });
    expect(uri.startsWith('upi://pay?')).toBe(true);
    expect(uri).toContain('pa=srilakshmi%40okhdfcbank');
    expect(uri).toContain('am=1250.50');
    expect(uri).toContain('cu=INR');
    expect(uri).toContain('pn=Sri%20Lakshmi%20%26%20Sons');
    expect(uri).not.toContain('#');
    expect(uri).toContain('tr=INV2026001');
  });

  it('rejects invalid amount and VPA', () => {
    expect(() => buildUpiUri({ pa: 'bad', pn: 'Shop', amPaise: 100 })).toThrow('invalid_upi_id');
    expect(() => buildUpiUri({ pa: 'shop@bank', pn: 'Shop', amPaise: 0 })).toThrow('invalid_amount');
    expect(() => buildUpiUri({ pa: 'shop@bank', pn: 'Shop', amPaise: 10.5 })).toThrow('invalid_amount');
  });

  it('parses pasted English confirmations without reading SMS', () => {
    const parsed = parseUpiConfirmation(
      'Rs.1,250.50 paid to Sri Lakshmi Stores from Ramesh Kumar via UPI Ref 123456789012 on 11 Dec'
    );
    expect(parsed).not.toBeNull();
    expect(parsed?.amountPaise).toBe(125050);
    expect(parsed?.payerName).toBe('Ramesh Kumar');
    expect(parsed?.reference).toBe('123456789012');
  });

  it('parses Tamil confirmation text', () => {
    const parsed = parseUpiConfirmation('ரூபாய் 500 ரமேஷ் செலுத்தினார் UTR 998877665544');
    expect(parsed?.amountPaise).toBe(50000);
    expect(parsed?.reference).toBe('998877665544');
  });

  it('returns null when no amount is present', () => {
    expect(parseUpiConfirmation('Payment successful from Ramesh')).toBeNull();
    expect(parseUpiConfirmation('')).toBeNull();
  });

  it('builds a customer payment message', () => {
    const message = buildPaymentMessage({
      shopName: 'Sri Lakshmi Stores',
      name: 'Ramesh',
      amountPaise: 25000,
      upiUri: 'upi://pay?pa=shop%40bank&pn=Shop&cu=INR&am=250.00',
      language: 'en'
    });
    expect(message).toContain('₹250.00');
    expect(message).toContain('upi://pay');
    expect(message).toContain('your own UPI app');
  });
});
