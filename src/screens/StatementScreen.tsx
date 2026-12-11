import { useMemo, useState } from 'react';
import { useApp } from '../state/AppContext';
import { go } from '../state/router';
import { Button, Card, EmptyState, Field, Input, Pill } from '../components/ui';
import { Icon } from '../components/Icon';
import { displayName } from '../lib/display';
import { formatDate } from '../lib/dates';
import { statementFor, renderStatementHtml } from '../lib/statement';
import { printHtml } from '../lib/download';
import { APP_NAME } from '../config';
import type { StatementShare } from '../lib/types';

function makeToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function StatementScreen({ id }: { id: string }) {
  const { state, t, store, lang, fmt } = useApp();
  const customer = state.customers.find((c) => c.id === id);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [shares, setShares] = useState<StatementShare[]>([]);
  const [busy, setBusy] = useState(false);

  const data = useMemo(() => {
    if (!customer) return null;
    try {
      return statementFor(state, id, from || undefined, to || undefined);
    } catch {
      return null;
    }
  }, [state, id, from, to, customer]);

  if (!customer || !data) {
    return (
      <div className="screen">
        <EmptyState icon="receipt" title={t('customers_no_results')} action={<Button onClick={() => go('/customers')}>{t('customers_title')}</Button>} />
      </div>
    );
  }

  const name = displayName(customer, lang);
  const base = (state.settings.statementPublicUrl || state.settings.syncUrl).replace(/\/+$/, '');
  const allShares = [...state.statements.filter((s) => s.counterpartyId === id && !s.revokedAt), ...shares];

  const createLink = async () => {
    if (!base) {
      store.toast(t('statement_needs_server'), 'warn');
      return;
    }
    setBusy(true);
    try {
      const token = makeToken();
      const expiresAt = new Date(Date.now() + 14 * 86400000).toISOString();
      const share = await store.addStatementShare({
        token,
        counterpartyId: id,
        expiresAt,
        url: `${base}/s/${token}`
      });
      setShares((current) => [...current, share]);
      await navigator.clipboard.writeText(share.url ?? '');
      store.toast(t('statement_copy'));
    } catch {
      store.toast(t('error'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const print = () => {
    printHtml(renderStatementHtml(data, state.settings, lang, { allowPrint: true }), `${t('statement_title')} - ${name}`);
  };

  const latest = allShares.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const responses = latest ? state.responses.filter((r) => r.token === latest.token) : [];

  return (
    <div className="screen statement-screen">
      <header className="sub-header">
        <button type="button" className="icon-btn icon-btn-ghost icon-btn-md" onClick={() => go(`/customers/${id}`)} aria-label={t('back')}>
          <Icon name="chevronLeft" size={24} />
        </button>
        <h1>{t('statement_title')}</h1>
        <button type="button" className="icon-btn icon-btn-ghost icon-btn-md" onClick={print} aria-label={t('print')}><Icon name="print" size={21} /></button>
      </header>

      <Card className="padded statement-head">
        <div>
          <p className="eyebrow">{t('statement_for', { name })}</p>
          <h2>{state.settings.shopName}</h2>
        </div>
        <div className="statement-total">
          <span>{t('statement_total', { date: formatDate(new Date().toISOString(), lang) })}</span>
          <strong>{fmt(data.totalPaise)}</strong>
        </div>
      </Card>

      <Card className="padded">
        <div className="two-col">
          <Field label={t('from')} htmlFor="stmt-from" optional>
            <Input id="stmt-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label={t('to')} htmlFor="stmt-to" optional>
            <Input id="stmt-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </Field>
        </div>
        <div className="action-row">
          <Button icon="print" onClick={print}>{t('print')}</Button>
          <Button variant="secondary" icon="link" loading={busy} onClick={() => void createLink()}>{t('statement_create')}</Button>
          <Button variant="ghost" icon="share" onClick={() => { const p = navigator.share?.({ title: t('statement_title'), text: t('statement_for', { name }), url: latest?.url }); if (p) void p.catch(() => undefined); }}>{t('share')}</Button>
        </div>
        <p className="tiny muted">{t('statement_needs_server')}</p>
      </Card>

      <Card className="list-card">
        <div className="section-head padded compact"><h2>{t('statement_title')}</h2><Pill>{data.rows.length}</Pill></div>
        {data.rows.length === 0 ? (
          <p className="padded tiny muted">{t('statement_no_entries')}</p>
        ) : (
          <div className="statement-table">
            <div className="statement-row statement-row-head">
              <span>{t('date')}</span>
              <span>{t('note')}</span>
              <span>{t('amount')}</span>
              <span>{t('balance')}</span>
            </div>
            {data.rows.map((row) => (
              <div key={row.event.id} className="statement-row">
                <span>{formatDate(row.event.occurredAt, lang)}</span>
                <span className="statement-note">{row.event.note || t(row.event.kind)}</span>
                <span className={row.effectPaise > 0 ? 'amount-due' : 'amount-advance'}>
                  {row.effectPaise > 0 ? '+' : ''}{fmt(row.effectPaise)}
                </span>
                <span>{fmt(row.balanceAfterPaise)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="padded">
        <div className="section-head compact">
          <h2>{t('statement_share_link')}</h2>
          <Pill tone={latest ? 'ok' : 'neutral'}>{allShares.length}</Pill>
        </div>
        {latest ? (
          <div className="shared-link">
            <div>
              <strong>{t('statement_expires', { date: formatDate(latest.expiresAt, lang) })}</strong>
              <span className="tiny muted">{latest.url}</span>
            </div>
            <div className="action-row">
              <Button variant="secondary" size="sm" icon="copy" onClick={async () => { await navigator.clipboard.writeText(latest.url ?? ''); store.toast(t('copied')); }}>{t('statement_copy')}</Button>
              <Button variant="ghost" size="sm" icon="close" onClick={async () => { await store.revokeStatement(latest.id); store.toast(t('statement_revoked')); }}>{t('statement_revoke')}</Button>
            </div>
          </div>
        ) : (
          <p className="tiny muted">{t('statement_verified')}</p>
        )}
        <p className="tiny muted">{t('statement_not_legal')}</p>
      </Card>

      {responses.length > 0 ? (
        <Card className="padded">
          <div className="section-head compact"><h2>{t('statement_responses')}</h2></div>
          {responses.map((response) => (
            <div key={response.id} className="response-row">
              <Pill tone={response.kind === 'confirmation' ? 'ok' : 'warn'} icon={response.kind === 'confirmation' ? 'check' : 'alert'}>
                {response.kind === 'confirmation' ? t('statement_confirmed') : t('statement_disputed')}
              </Pill>
              <span className="tiny muted">{response.message}</span>
            </div>
          ))}
        </Card>
      ) : null}

      <Card className="padded statement-footer">
        <p className="tiny muted">{t('statement_powered', { app: APP_NAME })}</p>
        <Button variant="ghost" size="sm" icon="settings" onClick={() => go('/settings/sync')}>
          {t('sync_statement_server')}
        </Button>
      </Card>
    </div>
  );
}

