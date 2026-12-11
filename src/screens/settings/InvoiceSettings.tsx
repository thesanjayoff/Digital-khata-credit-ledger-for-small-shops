import { useMemo, useState } from 'react';
import { useApp } from '../../state/AppContext';
import { go } from '../../state/router';
import { Button, Card, Field, Input, Pill, Select } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { printHtml } from '../../lib/download';
import { formatDate } from '../../lib/dates';
import type { TFunction } from '../../i18n';
import { randomId } from '../../lib/ids';
import { displayName } from '../../lib/display';
import type { GstInvoice, GstInvoiceLine } from '../../lib/types';

const EMPTY_LINE: GstInvoiceLine = { description: '', quantity: 1, ratePaise: 0, gstRate: 0 };

export function InvoiceSettings() {
  const { state, t, store, lang } = useApp();
  const [lines, setLines] = useState<GstInvoiceLine[]>([{ ...EMPTY_LINE }]);
  const [customerId, setCustomerId] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [number, setNumber] = useState(nextNumber(state.invoices.length));
  const [saving, setSaving] = useState(false);

  const totals = useMemo(() => {
    let subtotal = 0;
    let tax = 0;
    for (const line of lines) {
      const base = Math.round(line.ratePaise * line.quantity);
      subtotal += base;
      tax += Math.round((base * line.gstRate) / 100);
    }
    return { subtotal, tax, grand: subtotal + tax };
  }, [lines]);

  const updateLine = (index: number, patch: Partial<GstInvoiceLine>) => {
    setLines((current) => current.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  };

  const save = async () => {
    const clean = lines.filter((line) => line.description.trim() && line.quantity > 0);
    if (!clean.length || !number.trim()) {
      store.toast(t('required'), 'warn');
      return;
    }
    setSaving(true);
    try {
      const invoice: GstInvoice = {
        id: randomId('inv'),
        number: number.trim(),
        customerId: customerId || undefined,
        date,
        lines: clean,
        createdAt: new Date().toISOString()
      };
      await store.saveInvoice(invoice);
      store.toast(t('invoice_saved'));
      setLines([{ ...EMPTY_LINE }]);
      setNumber(nextNumber(state.invoices.length + 1));
      setCustomerId('');
      setDate(new Date().toISOString().slice(0, 10));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="screen settings-screen">
      <SubHeader title={t('invoice_title')} />

      <Card className="padded">
        <div className="inline-alert inline-alert-info"><Icon name="info" size={17} /> {t('invoice_note')}</div>
        <div className="two-col">
          <Field label={t('invoice_number')} htmlFor="inv-number">
            <Input id="inv-number" value={number} onChange={(e) => setNumber(e.target.value)} />
          </Field>
          <Field label={t('entry_date_time')} htmlFor="inv-date">
            <Input id="inv-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <Field label={t('invoice_customer')} htmlFor="inv-customer" optional>
          <Select id="inv-customer" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
            <option value="">{t('none')}</option>
            {state.customers.filter((c) => !c.archivedAt).map((customer) => (
              <option key={customer.id} value={customer.id}>{displayName(customer, lang)}</option>
            ))}
          </Select>
        </Field>
      </Card>

      <Card className="list-card">
        <div className="invoice-lines-head">
          <span>{t('invoice_line')}</span>
          <span>{t('invoice_qty')}</span>
          <span>{t('invoice_rate')}</span>
          <span>{t('invoice_gst')}</span>
          <span />
        </div>
        {lines.map((line, index) => (
          <div key={index} className="invoice-line">
            <Input value={line.description} onChange={(e) => updateLine(index, { description: e.target.value })} placeholder={t('invoice_line')} />
            <Input type="number" min="0.01" step="0.01" value={line.quantity || ''} onChange={(e) => updateLine(index, { quantity: Number(e.target.value) || 0 })} />
            <Input type="number" min="0" step="0.01" value={line.ratePaise ? line.ratePaise / 100 : ''} onChange={(e) => updateLine(index, { ratePaise: Math.round((Number(e.target.value) || 0) * 100) })} />
            <Input type="number" min="0" max="28" step="0.5" value={line.gstRate || ''} onChange={(e) => updateLine(index, { gstRate: Number(e.target.value) || 0 })} />
            <button type="button" className="icon-btn icon-btn-ghost icon-btn-sm" onClick={() => setLines((current) => current.length > 1 ? current.filter((_, i) => i !== index) : current)} aria-label={t('delete')}>
              <Icon name="trash" size={16} />
            </button>
          </div>
        ))}
        <div className="invoice-lines-foot">
          <Button variant="ghost" icon="plus" onClick={() => setLines((current) => [...current, { ...EMPTY_LINE }])}>{t('invoice_add_line')}</Button>
        </div>
      </Card>

      <Card className="padded">
        <div className="invoice-totals">
          <div><span>{t('invoice_subtotal')}</span><strong>{formatPaise(totals.subtotal)}</strong></div>
          <div><span>{t('invoice_tax')}</span><strong>{formatPaise(totals.tax)}</strong></div>
          <div className="grand"><span>{t('invoice_grand')}</span><strong>{formatPaise(totals.grand)}</strong></div>
        </div>
        <p className="tiny muted">{t('invoice_no_gstin')}</p>
        <Button
          icon="receipt"
          full
          loading={saving}
          onClick={() => void save()}
        >
          {t('invoice_save')}
        </Button>
      </Card>

      <Card className="list-card">
        <div className="section-head padded compact"><h2>{t('invoice_title')}</h2><Pill>{state.invoices.length}</Pill></div>
        {state.invoices.length === 0 ? (
          <p className="padded tiny muted">{t('none')}</p>
        ) : (
          [...state.invoices].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((invoice) => (
            <div key={invoice.id} className="invoice-row">
              <div>
                <strong>{invoice.number}</strong>
                <span>{formatDate(invoice.date, lang)} · {invoiceTotal(invoice)}</span>
              </div>
              <Button variant="ghost" size="sm" icon="print" onClick={() => printInvoice(invoice, state, t, lang)}>{t('invoice_print')}</Button>
            </div>
          ))
        )}
      </Card>

      <Card className="padded">
        <p className="tiny muted">{t('invoice_basic')}</p>
        <p className="tiny muted">{t('invoice_note')}</p>
      </Card>
    </div>
  );
}

function nextNumber(count: number): string {
  const date = new Date();
  const stamp = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
  return `INV-${stamp}-${String(count + 1).padStart(3, '0')}`;
}

function formatPaise(paise: number): string {
  return `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function invoiceTotal(invoice: GstInvoice): string {
  const total = invoice.lines.reduce((sum, line) => {
    const base = Math.round(line.ratePaise * line.quantity);
    return sum + base + Math.round((base * line.gstRate) / 100);
  }, 0);
  return formatPaise(total);
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] ?? char));
}

function printInvoice(invoice: GstInvoice, state: { settings: { shopName: string; address: string; phone: string }; customers: { id: string; nameEn: string; nameTa: string }[] }, t: TFunction, lang: 'ta' | 'en') {
  const customer = invoice.customerId ? state.customers.find((c) => c.id === invoice.customerId) : undefined;
  const rows = invoice.lines.map((line) => {
    const base = Math.round(line.ratePaise * line.quantity);
    const tax = Math.round((base * line.gstRate) / 100);
    return `<tr><td>${escapeHtml(line.description)}</td><td>${line.quantity}</td><td>${formatPaise(line.ratePaise)}</td><td>${line.gstRate}%</td><td>${formatPaise(base + tax)}</td></tr>`;
  }).join('');
  const subtotal = invoice.lines.reduce((sum, line) => sum + Math.round(line.ratePaise * line.quantity), 0);
  const tax = invoice.lines.reduce((sum, line) => {
    const base = Math.round(line.ratePaise * line.quantity);
    return sum + Math.round((base * line.gstRate) / 100);
  }, 0);
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(invoice.number)}</title><style>
    body{font-family:system-ui,Arial,sans-serif;color:#1c211d;margin:32px;font-size:13px}
    .top{display:flex;justify-content:space-between;border-bottom:2px solid #176b4d;padding-bottom:14px}
    h1{font-size:22px;margin:0 0 4px;color:#176b4d}h2{font-size:15px;margin:0}
    .muted{color:#66706a}.box{margin-top:20px}
    table{width:100%;border-collapse:collapse;margin-top:18px}
    th,td{text-align:left;padding:8px;border-bottom:1px solid #dfe4df}
    th{background:#f2f6f3}.r{text-align:right}
    .totals{margin-left:auto;width:240px;margin-top:16px}
    .totals div{display:flex;justify-content:space-between;padding:5px 0}
    .totals .grand{border-top:2px solid #176b4d;font-weight:700;font-size:15px;margin-top:4px;padding-top:8px}
    .foot{margin-top:36px;border-top:1px solid #dfe4df;padding-top:10px;font-size:11px;color:#66706a}
  </style></head><body>
    <div class="top"><div><h1>${escapeHtml(state.settings.shopName || 'Kanakku')}</h1><div class="muted">${escapeHtml(state.settings.address)}</div><div class="muted">${escapeHtml(state.settings.phone)}</div></div>
    <div><h2>${t('invoice_title')}</h2><div class="muted">${t('invoice_number')}: ${escapeHtml(invoice.number)}</div><div class="muted">${formatDate(invoice.date, lang)}</div></div></div>
    <div class="box"><strong>${t('invoice_customer')}:</strong> ${customer ? escapeHtml(lang === 'ta' ? customer.nameTa || customer.nameEn : customer.nameEn || customer.nameTa) : '—'}</div>
    <table><thead><tr><th>${t('invoice_line')}</th><th>${t('invoice_qty')}</th><th>${t('invoice_rate')}</th><th>${t('invoice_gst')}</th><th class="r">${t('invoice_grand')}</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="totals"><div><span>${t('invoice_subtotal')}</span><span>${formatPaise(subtotal)}</span></div><div><span>${t('invoice_tax')}</span><span>${formatPaise(tax)}</span></div><div class="grand"><span>${t('invoice_grand')}</span><span>${formatPaise(subtotal + tax)}</span></div></div>
    <div class="foot">${t('invoice_no_gstin')}<br/>${t('invoice_note')}</div>
  </body></html>`;
  printHtml(html, invoice.number);
}

function SubHeader({ title }: { title: string }) {
  return (
    <header className="sub-header">
      <button type="button" className="icon-btn icon-btn-ghost icon-btn-md" onClick={() => go('/settings')} aria-label="Back">
        <Icon name="chevronLeft" size={24} />
      </button>
      <h1>{title}</h1>
      <span />
    </header>
  );
}
