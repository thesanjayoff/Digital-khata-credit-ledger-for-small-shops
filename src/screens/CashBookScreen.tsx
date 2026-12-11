import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../state/AppContext';
import { Button, Card, Field, Input, Money, Pill, Section } from '../components/ui';
import { Icon } from '../components/Icon';
import { cashDaySuggestion, cashDiscrepancies, cashSummary, recentCashDays } from '../lib/cashbook';
import { downloadText, todayStamp } from '../lib/download';
import { cashBookCsv } from '../lib/cashbook';
import { parseRupeesToPaise, paiseToInput } from '../lib/money';
import { formatDate, todayISODate } from '../lib/dates';
import type { CashBookDay } from '../lib/types';

export function CashBookScreen() {
  const { state, t, lang, fmt, store } = useApp();
  const [date, setDate] = useState(todayISODate());
  const suggestion = useMemo(() => cashDaySuggestion(state, date), [state, date]);
  const [opening, setOpening] = useState('');
  const [sales, setSales] = useState('');
  const [expenses, setExpenses] = useState('');
  const [counted, setCounted] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    const current = cashDaySuggestion(state, date);
    setOpening(paiseToInput(current.openingCashPaise));
    setSales(current.otherSalesPaise ? paiseToInput(current.otherSalesPaise) : '');
    setExpenses(current.expensesPaise ? paiseToInput(current.expensesPaise) : '');
    setCounted(current.countedCashPaise !== undefined ? paiseToInput(current.countedCashPaise) : '');
    setNote(current.saved?.note ?? '');
  }, [date, state.cashBook, state.events, state]);

  const openingPaise = parseRupeesToPaise(opening || '0') ?? 0;
  const salesPaise = parseRupeesToPaise(sales || '0') ?? 0;
  const expensesPaise = parseRupeesToPaise(expenses || '0') ?? 0;
  const countedPaise = counted.trim() ? parseRupeesToPaise(counted) : null;
  const closing = openingPaise + suggestion.collectionsPaise + salesPaise - expensesPaise;
  const difference = countedPaise !== null ? countedPaise - closing : null;

  const save = async () => {
    if (countedPaise !== null && countedPaise < 0) {
      store.toast(t('entry_amount_invalid'), 'warn');
      return;
    }
    const day: CashBookDay = {
      date,
      openingCashPaise: openingPaise,
      salesPaise: suggestion.collectionsPaise + salesPaise,
      expensesPaise,
      closingCashPaise: closing,
      countedCashPaise: countedPaise ?? undefined,
      note: note.trim() || undefined,
      updatedAt: new Date().toISOString(),
      deviceId: state.settings.deviceId
    };
    await store.saveCashBook(day);
    store.toast(t('cashbook_saved'));
  };

  const recent = recentCashDays(state, 7);
  const discrepancies = cashDiscrepancies(state);
  const monthSummary = cashSummary(state, date.slice(0, 7));

  return (
    <div className="screen cashbook-screen">
      <header className="screen-head">
        <div>
          <h1>{t('cashbook_title')}</h1>
          <p className="subtitle">{t('cashbook_hint')}</p>
        </div>
        <Button variant="secondary" icon="download" onClick={() => downloadText(cashBookCsv(state), `kanakku-cashbook-${todayStamp()}.csv`)}>{t('export')}</Button>
      </header>

      <Card className="padded cashbook-form">
        <Field label={t('cashbook_date')} htmlFor="cash-date">
          <Input id="cash-date" type="date" value={date} max={todayISODate()} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <div className="cashbook-grid">
          <div className="cashbook-stat">
            <span>{t('cashbook_opening')}</span>
            <strong>{fmt(openingPaise)}</strong>
            <small>{suggestion.previousDate ? formatDate(suggestion.previousDate + 'T12:00:00', lang) : t('cashbook_auto')}</small>
          </div>
          <div className="cashbook-stat cashbook-collections">
            <span>{t('cashbook_received')}</span>
            <strong>{fmt(suggestion.collectionsPaise)}</strong>
            <small>{t('cashbook_credit')}</small>
          </div>
        </div>
        <div className="two-col">
          <Field label={t('cashbook_sales')} htmlFor="cash-sales" hint={t('cashbook_auto')}>
            <Input id="cash-sales" inputMode="decimal" value={sales} onChange={(e) => setSales(e.target.value)} placeholder="0" />
          </Field>
          <Field label={t('cashbook_expenses')} htmlFor="cash-expenses">
            <Input id="cash-expenses" inputMode="decimal" value={expenses} onChange={(e) => setExpenses(e.target.value)} placeholder="0" />
          </Field>
        </div>
        <div className="cashbook-closing">
          <span>{t('cashbook_closing')}</span>
          <strong>{fmt(closing)}</strong>
        </div>
        <Field label={t('cashbook_counted')} htmlFor="cash-counted" optional>
          <Input id="cash-counted" inputMode="decimal" value={counted} onChange={(e) => setCounted(e.target.value)} placeholder={String(closing / 100)} />
        </Field>
        {difference !== null ? (
          <div className={`cash-diff ${difference === 0 ? 'diff-ok' : 'diff-bad'}`}>
            <Icon name={difference === 0 ? 'check' : 'alert'} size={20} />
            <span>
              <strong>{difference === 0 ? t('cashbook_diff') + ': 0' : `${t('cashbook_diff')}: ${fmt(Math.abs(difference))}`}</strong>
              <small>{difference === 0 ? t('cashbook_diff') : t('cashbook_diff_alert')}</small>
            </span>
          </div>
        ) : null}
        <Field label={t('note')} htmlFor="cash-note" optional>
          <Input id="cash-note" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <Button icon="check" full onClick={() => void save()}>{t('cashbook_save')}</Button>
      </Card>

      <div className="cashbook-summary">
        <div><span>{t('this_month')}</span><strong>{fmt(monthSummary.netPaise)}</strong></div>
        <div><span>{t('cashbook_sales')}</span><strong>{fmt(monthSummary.salesPaise)}</strong></div>
        <div><span>{t('cashbook_expenses')}</span><strong>{fmt(monthSummary.expensesPaise)}</strong></div>
        <div><span>{t('days')}</span><strong>{monthSummary.days}</strong></div>
      </div>

      <Section title={t('cashbook_openings')}>
        <Card className="list-card">
          {recent.map((day) => (
            <button key={day.date} type="button" className="row" onClick={() => setDate(day.date)}>
              <span className="row-main">
                <span className="row-title">{formatDate(day.date + 'T12:00:00', lang)}</span>
                <span className="row-sub">
                  {t('cashbook_opening')} {fmt(day.openingCashPaise)} · {t('cashbook_received')} {fmt(day.collectionsPaise)}
                </span>
              </span>
              <span className="row-end">
                <strong>{fmt(day.expectedClosingPaise)}</strong>
                {typeof day.differencePaise === 'number' ? (
                  <Pill tone={day.differencePaise === 0 ? 'ok' : 'danger'}>
                    {day.differencePaise === 0 ? t('cashbook_diff') : `${day.differencePaise > 0 ? '+' : '−'}${fmt(Math.abs(day.differencePaise))}`}
                  </Pill>
                ) : <small>{t('none')}</small>}
              </span>
            </button>
          ))}
        </Card>
      </Section>

      {discrepancies.length > 0 ? (
        <Section title={t('cashbook_diff_alert')}>
          <Card className="list-card">
            {discrepancies.slice(0, 6).map((day) => (
              <div key={day.date} className="row">
                <span className="row-main">
                  <span className="row-title">{formatDate(day.date + 'T12:00:00', lang)}</span>
                  <span className="row-sub">{t('cashbook_closing')} {fmt(day.expectedClosingPaise)}</span>
                </span>
                <span className="row-end"><strong className="amount-due">{fmt(Math.abs(day.differencePaise ?? 0))}</strong></span>
              </div>
            ))}
          </Card>
        </Section>
      ) : null}
      <Money paise={closing} className="sr-only" />
    </div>
  );
}
