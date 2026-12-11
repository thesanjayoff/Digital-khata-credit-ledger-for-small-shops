import type { AppState, Customer, StoredFinancialEvent } from './types';
import { buildStatement } from './ledger';
import { escapeHtml } from './text';
import { formatDate, formatDateTime, formatTime } from './dates';
import { formatINR } from './money';

export interface StatementData {
  customer: Customer;
  rows: { event: StoredFinancialEvent; effectPaise: number; balanceAfterPaise: number }[];
  totalPaise: number;
  from?: string;
  to?: string;
}

export function statementFor(state: AppState, customerId: string, from?: string, to?: string): StatementData {
  const customer = state.customers.find((c) => c.id === customerId);
  if (!customer) throw new Error('customer_missing');
  const statement = buildStatement(state.events, customerId);
  const rows = statement.rows.filter((row) => {
    const date = row.event.occurredAt.slice(0, 10);
    if (from && date < from) return false;
    if (to && date > to) return false;
    return true;
  });
  const totalPaise = rows.length ? rows[rows.length - 1].balanceAfterPaise : 0;
  return { customer, rows, totalPaise, from, to };
}

function kindLabel(event: StoredFinancialEvent, lang: 'ta' | 'en'): string {
  if (event.kind === 'credit' || event.kind === 'opening') return lang === 'ta' ? 'கடன்' : 'Credit';
  if (event.kind === 'payment') return lang === 'ta' ? 'பணம்' : 'Payment';
  if (event.kind === 'discount') return lang === 'ta' ? 'தள்ளுபடி' : 'Discount';
  if (event.kind === 'writeoff') return lang === 'ta' ? 'விட்டுவிடல்' : 'Written off';
  return lang === 'ta' ? 'திருத்தம்' : 'Correction';
}

export function renderStatementHtml(
  data: StatementData,
  settings: AppState['settings'],
  lang: 'ta' | 'en',
  opts: { generatedAt?: string; allowPrint?: boolean } = {}
): string {
  const shop = lang === 'ta' ? settings.shopNameTa || settings.shopName : settings.shopName;
  const title = lang === 'ta' ? 'கணக்கு அறிக்கை' : 'Account statement';
  const generatedAt = opts.generatedAt ?? new Date().toISOString();
  const period =
    data.from || data.to
      ? `${data.from ? formatDate(data.from + 'T12:00:00', lang) : '…'} – ${data.to ? formatDate(data.to + 'T12:00:00', lang) : '…'}`
      : lang === 'ta'
        ? 'அனைத்து பதிவுகள்'
        : 'All entries';
  const rows = data.rows
    .map((row) => {
      const event = row.event;
      const note = event.note ? escapeHtml(event.note) : '';
      const mode = event.paymentMode ? escapeHtml(event.paymentMode) : '';
      return `<tr>
<td class="date">${escapeHtml(formatDate(event.occurredAt, lang))}<br><span class="time">${escapeHtml(formatTime(event.occurredAt, lang))}</span></td>
<td>${escapeHtml(kindLabel(event, lang))}${mode ? `<br><span class="meta">${mode}</span>` : ''}${note ? `<br><span class="meta">${note}</span>` : ''}</td>
<td class="num ${row.effectPaise >= 0 ? 'debit' : 'credit'}">${row.effectPaise >= 0 ? '+' : '−'}${escapeHtml(formatINR(Math.abs(row.effectPaise)))}</td>
<td class="num">${escapeHtml(formatINR(row.balanceAfterPaise))}</td>
</tr>`;
    })
    .join('');

  const balanceLabel =
    data.totalPaise > 0
      ? lang === 'ta'
        ? 'நீங்கள் செலுத்த வேண்டியது'
        : 'Balance due'
      : data.totalPaise < 0
        ? lang === 'ta'
          ? 'முன்பணம்'
          : 'Advance with shop'
        : lang === 'ta'
          ? 'கணக்கு தீர்ந்தது'
          : 'Settled';

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<title>${escapeHtml(title)} – ${escapeHtml(data.customer.nameEn)}</title>
<style>
:root { color-scheme: light; }
* { box-sizing: border-box; }
body { font-family: -apple-system, "Segoe UI", Roboto, "Noto Sans Tamil", sans-serif; margin: 0; padding: 28px; color: #1c1917; background: #fff; }
header { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; border-bottom: 2px solid #1c1917; padding-bottom: 12px; }
h1 { font-size: 22px; margin: 0 0 4px; }
.shop { font-size: 18px; font-weight: 700; }
.muted { color: #57534e; font-size: 13px; }
.meta { color: #57534e; font-size: 12px; }
.customer { margin: 18px 0; }
.customer strong { font-size: 17px; }
table { width: 100%; border-collapse: collapse; font-size: 13px; }
th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: .04em; color: #57534e; border-bottom: 1px solid #d6d3d1; padding: 8px 6px; }
td { border-bottom: 1px solid #f1f0ee; padding: 8px 6px; vertical-align: top; }
.num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.debit { color: #9a3412; }
.credit { color: #166534; }
.date { white-space: nowrap; }
.time { color: #78716c; font-size: 11px; }
.summary { margin-top: 18px; display: flex; justify-content: flex-end; }
.summary-box { border: 1px solid #d6d3d1; border-radius: 10px; padding: 12px 16px; min-width: 230px; }
.summary-label { font-size: 12px; color: #57534e; }
.summary-amount { font-size: 22px; font-weight: 700; margin-top: 2px; }
footer { margin-top: 28px; border-top: 1px solid #e7e5e4; padding-top: 12px; color: #57534e; font-size: 11px; line-height: 1.5; }
.paid { color: #166534; font-weight: 600; }
@media print { body { padding: 0; } .noprint { display: none !important; } }
</style>
</head>
<body>
<header>
  <div>
    <div class="shop">${escapeHtml(shop)}</div>
    <div class="muted">${escapeHtml(settings.phone || '')}</div>
    ${settings.address ? `<div class="muted">${escapeHtml(settings.address)}</div>` : ''}
  </div>
  <div style="text-align:right">
    <h1>${escapeHtml(title)}</h1>
    <div class="muted">${escapeHtml(period)}</div>
    <div class="meta">${escapeHtml(formatDateTime(generatedAt, lang))}</div>
  </div>
</header>
<div class="customer">
  <div class="meta">${lang === 'ta' ? 'வாடிக்கையாளர்' : 'Customer'}</div>
  <strong>${escapeHtml(lang === 'ta' ? data.customer.nameTa || data.customer.nameEn : data.customer.nameEn)}</strong>
  ${data.customer.area ? `<div class="muted">${escapeHtml(data.customer.area)}</div>` : ''}
  ${data.customer.phone ? `<div class="muted">${escapeHtml(data.customer.phone)}</div>` : ''}
</div>
<table>
<thead><tr>
<th>${lang === 'ta' ? 'தேதி' : 'Date'}</th>
<th>${lang === 'ta' ? 'விவரம்' : 'Description'}</th>
<th class="num">${lang === 'ta' ? 'தொகை' : 'Amount'}</th>
<th class="num">${lang === 'ta' ? 'இருப்பு' : 'Balance'}</th>
</tr></thead>
<tbody>${rows || `<tr><td colspan="4" class="muted">${lang === 'ta' ? 'பதிவுகள் இல்லை' : 'No entries'}</td></tr>`}</tbody>
</table>
<div class="summary">
  <div class="summary-box">
    <div class="summary-label">${escapeHtml(balanceLabel)}</div>
    <div class="summary-amount">${escapeHtml(formatINR(Math.abs(data.totalPaise)))}${data.totalPaise !== 0 ? `<span class="paid">${data.totalPaise < 0 ? (lang === 'ta' ? ' (முன்பணம்)' : ' (advance)') : ''}</span>` : ''}</div>
  </div>
</div>
<footer>
  ${lang === 'ta'
    ? 'இந்த அறிக்கை உங்கள் கணக்கின் பதிவுகளின் அடிப்படையில் உருவாக்கப்பட்டது. ஏதேனும் தவறு இருந்தால் கடைக்காரரைத் தொடர்பு கொள்ளுங்கள். இது வரி விலைப்பட்டியல் அல்ல.'
    : 'This statement is generated from the ledger entries of your account. If something looks wrong, please contact the shop. This is not a tax invoice.'}
  <br>${lang === 'ta' ? 'கணக்கு எண்' : 'Reference'}: ${escapeHtml(data.customer.id.slice(-8).toUpperCase())}
</footer>
</body>
</html>`;
}

export function printStatement(html: string): boolean {
  const win = window.open('', '_blank', 'noopener,noreferrer,width=820,height=900');
  if (!win) return false;
  win.document.write(html);
  win.document.close();
  win.focus();
  win.addEventListener('load', () => win.print());
  return true;
}

export function statementSummaryText(data: StatementData, lang: 'ta' | 'en', shop: string): string {
  const name = lang === 'ta' ? data.customer.nameTa || data.customer.nameEn : data.customer.nameEn;
  const amount = formatINR(Math.abs(data.totalPaise));
  if (lang === 'ta') {
    return `வணக்கம் ${name}, ${shop} கணக்குப்படி உங்கள் இருப்பு ${amount} (${formatDate(new Date().toISOString(), lang)}). விவரங்களுக்கு கடையைத் தொடர்பு கொள்ளுங்கள்.`;
  }
  return `Hello ${name}, as per ${shop} records your balance is ${amount} on ${formatDate(new Date().toISOString(), lang)}. Contact the shop for details.`;
}
