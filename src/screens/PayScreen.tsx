import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { useApp } from '../state/AppContext';
import { go, back } from '../state/router';
import { Button, Card, EmptyState, Field, Input } from '../components/ui';
import { Icon } from '../components/Icon';
import { displayName } from '../lib/display';
import { parseRupeesToPaise } from '../lib/money';
import { buildUpiUri, isValidUpiId } from '../lib/upi';
import { printHtml } from '../lib/download';
import { APP_NAME } from '../config';

export function PayScreen({ id }: { id: string }) {
  const { state, t, store, lang, fmt, pushUndo } = useApp();
  const customer = state.customers.find((c) => c.id === id);
  const balance = store.balanceOf(id);
  const [amount, setAmount] = useState(balance > 0 ? (balance / 100).toFixed(2) : '');
  const [qr, setQr] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const paise = parseRupeesToPaise(amount) ?? 0;
  const upiId = state.settings.upiId;
  const validUpi = isValidUpiId(upiId);

  const uri = useMemo(() => {
    if (!validUpi || !paise) return '';
    try {
      return buildUpiUri({
        pa: upiId,
        pn: state.settings.upiName || state.settings.shopName,
        amPaise: paise,
        tn: customer ? `Khata ${displayName(customer, 'en')}`.slice(0, 50) : undefined
      });
    } catch {
      return '';
    }
  }, [validUpi, upiId, state.settings.upiName, state.settings.shopName, paise, customer]);

  useEffect(() => {
    let active = true;
    if (!uri) {
      setQr('');
      return;
    }
    QRCode.toDataURL(uri, { width: 640, margin: 2, color: { dark: '#15352a', light: '#ffffff' } })
      .then((url) => { if (active) setQr(url); })
      .catch(() => { if (active) setQr(''); });
    return () => { active = false; };
  }, [uri]);

  if (!customer) {
    return (
      <div className="screen">
        <EmptyState icon="user" title={t('customers_no_results')} action={<Button onClick={() => go('/customers')}>{t('customers_title')}</Button>} />
      </div>
    );
  }

  if (!validUpi) {
    return (
      <div className="screen pay-screen">
        <SubHeader />
        <EmptyState
          icon="upi"
          title={t('upi_no_upi')}
          body={t('upi_id_hint')}
          action={<Button icon="settings" onClick={() => go('/settings/shop')}>{t('settings_shop')}</Button>}
        />
      </div>
    );
  }

  const confirm = async () => {
    if (!paise) {
      setError(t('entry_amount_invalid'));
      return;
    }
    setBusy(true);
    try {
      const event = await store.addEntry({
        kind: 'payment',
        counterpartyId: customer.id,
        amountPaise: paise,
        paymentMode: 'upi',
        note: t('upi_confirm_payment')
      });
      pushUndo({ entryId: event.id, label: t('payment') });
      store.toast(t('upi_payment_recorded'));
      go(`/customers/${customer.id}`);
    } catch (err) {
      store.toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const poster = () => {
    if (!qr) return;
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${state.settings.shopName}</title><style>
      body{font-family:system-ui,Arial,sans-serif;text-align:center;margin:0;padding:36px;color:#15352a}
      .card{max-width:520px;margin:0 auto;border:2px solid #176b4d;border-radius:22px;padding:28px}
      h1{font-size:28px;margin:0 0 4px}img{width:340px;height:340px;display:block;margin:18px auto}
      .name{font-size:18px;font-weight:700}.vpa{font-family:monospace;font-size:16px;margin-top:6px}
      .note{font-size:12px;color:#66706a;margin-top:18px}
    </style></head><body><div class="card"><h1>${escape(state.settings.shopName || APP_NAME)}</h1>
    <div class="name">${escape(state.settings.upiName || '')}</div><img src="${qr}" alt="UPI QR"/>
    <div class="vpa">${escape(upiId)}</div><div class="note">Scan with any UPI app. Check the name before paying.</div>
    <div class="note">${escape(t('upi_check_id'))}</div></div></body></html>`;
    printHtml(html, `UPI - ${state.settings.shopName}`);
  };

  return (
    <div className="screen pay-screen">
      <SubHeader />
      <Card className="padded pay-head">
        <p className="eyebrow">{t('upi_title')}</p>
        <h2>{displayName(customer, lang)}</h2>
        <span className="tiny muted">{t('statement_total', { date: new Date().toLocaleDateString() })}: {fmt(Math.max(0, balance))}</span>
      </Card>

      <Card className="padded pay-card">
        <Field label={t('upi_amount')} htmlFor="pay-amount" hint={t('upi_amount_optional')}>
          <Input id="pay-amount" inputMode="decimal" value={amount} onChange={(e) => { setAmount(e.target.value); setError(''); }} placeholder="0.00" />
        </Field>
        {qr ? <img className="upi-qr" src={qr} alt={t('upi_qr')} width={260} height={260} /> : null}
        <div className="upi-vpa"><Icon name="upi" size={18} /> <span>{upiId}</span></div>
        <p className="tiny muted">{t('upi_check_id')}</p>
        <div className="two-col">
          <Button icon="copy" variant="secondary" disabled={!uri} onClick={async () => { await navigator.clipboard.writeText(uri); store.toast(t('copied')); }}>{t('upi_copy_link')}</Button>
          <Button icon="share" variant="ghost" disabled={!uri} onClick={() => { const p = navigator.share?.({ title: t('upi_title'), text: `${t('upi_amount')}: ${amount}`, url: uri }); if (p) void p.catch(() => undefined); }}>{t('upi_share')}</Button>
        </div>
        <Button variant="ghost" icon="print" onClick={poster} disabled={!qr}>{t('upi_poster')}</Button>
      </Card>

      <Card className="padded">
        <div className="section-head compact"><h2>{t('upi_confirm_payment')}</h2></div>
        <p className="tiny muted">{t('upi_confirm_hint').replace(/\{app\}/g, APP_NAME)}</p>
        {error ? <p className="field-error">{error}</p> : null}
        <Button icon="check" variant="secondary" full loading={busy} onClick={() => void confirm()}>{t('upi_confirm_payment')}</Button>
        <p className="tiny muted">{t('upi_never_pin').replace(/\{app\}/g, APP_NAME)}</p>
      </Card>
    </div>
  );
}

function SubHeader() {
  const { t } = useApp();
  return (
    <header className="sub-header">
      <button type="button" className="icon-btn icon-btn-ghost icon-btn-md" onClick={() => back('/customers')} aria-label={t('back')}>
        <Icon name="chevronLeft" size={24} />
      </button>
      <h1>{t('upi_title')}</h1>
      <span />
    </header>
  );
}

function escape(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] ?? char));
}

