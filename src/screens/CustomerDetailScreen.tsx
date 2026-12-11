import { useMemo, useState } from 'react';
import { useApp } from '../state/AppContext';
import { go, back } from '../state/router';
import { Avatar, Button, Card, EmptyState, Field, IconButton, Input, Money, Pill, Section, Sheet, Tabs, Textarea } from '../components/ui';
import { Icon } from '../components/Icon';
import { ActivityRow } from '../components/Rows';
import { CustomerForm } from '../components/CustomerForm';
import { customerInsight } from '../lib/reporting';
import { agingFor, isFinancialEvent } from '../lib/ledger';
import { displayName, otherName, phoneDigits, sortByRecent } from '../lib/display';
import { formatDate, formatDateTime, todayISODate } from '../lib/dates';
import { parseRupeesToPaise, formatINR } from '../lib/money';
import type { AppEvent, StoredFinancialEvent } from '../lib/types';

type TimelineFilter = 'all' | 'entries' | 'reminders';

export function CustomerDetailScreen({ id }: { id: string }) {
  const { state, t, lang, fmt, store, canAddEntries, canManage } = useApp();
  const customer = state.customers.find((c) => c.id === id);
  const [editOpen, setEditOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selected, setSelected] = useState<AppEvent | null>(null);
  const [reverseOpen, setReverseOpen] = useState(false);
  const [reverseReason, setReverseReason] = useState('');
  const [promiseOpen, setPromiseOpen] = useState(false);
  const [promiseDate, setPromiseDate] = useState(todayISODate());
  const [promiseAmount, setPromiseAmount] = useState('');
  const [promiseNote, setPromiseNote] = useState('');
  const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>('all');
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const balance = store.balanceOf(id);
  const insight = useMemo(() => customerInsight(state, id), [state, id]);
  const aging = useMemo(() => agingFor(state.events, id), [state.events, id]);
  const promises = useMemo(
    () => state.promises.filter((p) => p.counterpartyId === id).sort((a, b) => b.date.localeCompare(a.date)),
    [state.promises, id]
  );
  const timeline = useMemo(() => {
    const all = state.events.filter((e) => e.counterpartyId === id).sort(sortByRecent);
    if (timelineFilter === 'entries') return all.filter(isFinancialEvent);
    if (timelineFilter === 'reminders') return all.filter((e) => !isFinancialEvent(e));
    return all;
  }, [state.events, id, timelineFilter]);

  if (!customer) {
    return (
      <div className="screen">
        <EmptyState icon="alert" title={t('customers_no_results')} action={<Button onClick={() => go('/customers')}>{t('back')}</Button>} />
      </div>
    );
  }

  const supplier = customer.side === 'supplier';
  const status = balance > 0 ? (supplier ? t('supplier_payable') : t('owed')) : balance < 0 ? t('advance') : t('settled');
  const limit = customer.creditLimitPaise;
  const over = limit ? balance > limit : false;
  const near = limit && !over ? balance >= limit * 0.9 : false;
  const phone = phoneDigits(customer.phone);
  const selectedFinancial = selected && isFinancialEvent(selected) ? (selected as StoredFinancialEvent) : null;
  const isReversed = selectedFinancial
    ? state.events.some((e) => isFinancialEvent(e) && e.kind === 'reversal' && e.reverses === selectedFinancial.id)
    : false;

  const savePromise = async () => {
    const amount = promiseAmount.trim() ? parseRupeesToPaise(promiseAmount) : null;
    await store.addPromise({
      counterpartyId: id,
      date: promiseDate,
      amountPaise: amount ?? undefined,
      note: promiseNote.trim() || undefined
    });
    store.toast(t('saved'));
    setPromiseOpen(false);
    setPromiseAmount('');
    setPromiseNote('');
  };

  return (
    <div className="screen detail-screen">
      <header className="detail-head">
        <IconButton label={t('back')} icon="chevronLeft" onClick={() => back('/customers')} />
        <div className="detail-head-actions">
          {phone ? (
            <a className="icon-btn icon-btn-soft icon-btn-md" href={`tel:${phone}`} aria-label={t('phone')}>
              <Icon name="phone" size={20} />
            </a>
          ) : null}
          <IconButton label={t('more')} icon="more" onClick={() => setMenuOpen(true)} />
          <IconButton label={t('edit')} icon="edit" onClick={() => setEditOpen(true)} />
        </div>
      </header>

      <section className="profile-block">
        <div className="profile-main">
          <Avatar name={displayName(customer, lang)} size={64} />
          <div>
            <h1>{displayName(customer, lang)}</h1>
            {otherName(customer, lang) && otherName(customer, lang) !== displayName(customer, lang) ? (
              <p className="profile-alt">{otherName(customer, lang)}</p>
            ) : null}
            <div className="profile-tags">
              <Pill tone={supplier ? 'info' : 'neutral'}>{supplier ? t('supplier') : t('customer')}</Pill>
              {customer.group ? <span className="tag">{customer.group}</span> : null}
              {customer.area ? <span className="tag">{customer.area}</span> : null}
              {customer.optedOut ? <Pill tone="warn" icon="bell">{t('reminders_optout')}</Pill> : null}
              {customer.archivedAt ? <Pill tone="neutral">{t('customers_archived')}</Pill> : null}
            </div>
          </div>
        </div>
        <div className="detail-balance">
          <span>{supplier ? t('supplier_payable') : t('home_balance_owed')}</span>
          <strong className={balance > 0 ? (supplier ? 'amount-payable' : 'amount-due') : balance < 0 ? 'amount-advance' : 'amount-settled'}>
            {fmt(Math.abs(balance))}
          </strong>
          <small>{status}</small>
          {limit ? (
            <div className={`limit-bar ${over ? 'limit-over' : near ? 'limit-near' : ''}`}>
              <span style={{ width: `${Math.min(100, Math.max(3, (Math.max(0, balance) / limit) * 100))}%` }} />
              <small>{t('customers_credit_limit')}: {fmt(limit)}</small>
            </div>
          ) : null}
        </div>
      </section>

      <div className="detail-actions">
        {canAddEntries ? (
          <>
            <Button icon="arrowUp" onClick={() => go(`/entry/credit?customer=${id}`)}>
              {supplier ? t('supplier_new_bill') : t('home_quick_credit')}
            </Button>
            <Button variant="secondary" icon="arrowDown" onClick={() => go(`/entry/payment?customer=${id}`)}>
              {supplier ? t('supplier_payment') : t('home_quick_payment')}
            </Button>
          </>
        ) : null}
        <Button variant="ghost" icon="receipt" onClick={() => go(`/statement/${id}`)}>{t('customers_statement')}</Button>
        {!supplier ? (
          <Button variant="ghost" icon="qr" onClick={() => go(`/pay/${id}`)}>{t('upi_qr')}</Button>
        ) : null}
      </div>

      {phone || !supplier ? (
        <div className="contact-actions">
          {phone ? (
            <>
              <a className="contact-btn" href={`tel:${phone}`}><Icon name="phone" size={18} /> {t('reminders_call')}</a>
              <a
                className="contact-btn contact-wa"
                href={`https://wa.me/91${phone.slice(-10)}`}
                target="_blank"
                rel="noreferrer"
              >
                <Icon name="whatsapp" size={18} /> {t('reminders_whatsapp')}
              </a>
            </>
          ) : null}
          {!supplier ? (
            <button type="button" className="contact-btn" onClick={() => go(`/reminders?customer=${id}`)}>
              <Icon name="bell" size={18} /> {t('customers_reminder')}
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="insight-grid">
        <div className="insight">
          <span>{t('customers_avg_days')}</span>
          <strong>{insight.avgDays !== null ? Math.round(insight.avgDays) : '—'}</strong>
          <small>{t('customers_avg_days_hint')}</small>
        </div>
        <div className="insight">
          <span>{t('reports_gross_credit')}</span>
          <strong>{fmt(insight.creditPaise)}</strong>
        </div>
        <div className="insight">
          <span>{t('reports_collected')}</span>
          <strong>{fmt(insight.paymentPaise)}</strong>
        </div>
        <div className="insight">
          <span>{t('total_entries')}</span>
          <strong>{insight.entries}</strong>
        </div>
      </div>

      {balance > 0 ? (
        <Card className="aging-card padded">
          <div className="section-head compact">
            <h2>{t('home_aging')}</h2>
          </div>
          <div className="aging-chips">
            <span><em>{t('reports_0_30')}</em>{fmt(aging.current)}</span>
            <span><em>{t('reports_31_60')}</em>{fmt(aging.days31to60)}</span>
            <span><em>{t('reports_61_90')}</em>{fmt(aging.days61to90)}</span>
            <span className={aging.over90 > 0 ? 'danger' : ''}><em>{t('reports_90_plus')}</em>{fmt(aging.over90)}</span>
          </div>
        </Card>
      ) : null}

      {promises.length > 0 ? (
        <Section title={t('reminders_promise')}>
          <Card className="list-card">
            {promises.slice(0, 5).map((promise) => (
              <div key={promise.id} className="row promise-row">
                <span className="reminder-badge"><Icon name="calendar" size={18} /></span>
                <span className="row-main">
                  <span className="row-title">{formatDate(promise.date + 'T12:00:00', lang)}</span>
                  <span className="row-sub">{promise.note || t('promise')}</span>
                </span>
                <span className="row-end">
                  <strong>{promise.amountPaise ? fmt(promise.amountPaise) : '—'}</strong>
                  <small>{promise.status === 'open' ? t('active') : t(promise.status === 'kept' ? 'done' : 'inactive')}</small>
                  {promise.status === 'open' ? (
                    <span className="promise-actions">
                      <button type="button" className="mini-btn" onClick={() => void store.setPromiseStatus(promise.id, 'kept')}>{t('yes')}</button>
                      <button type="button" className="mini-btn mini-danger" onClick={() => void store.setPromiseStatus(promise.id, 'broken')}>{t('no')}</button>
                    </span>
                  ) : null}
                </span>
              </div>
            ))}
          </Card>
        </Section>
      ) : null}

      {customer.notes ? (
        <Card className="padded note-card">
          <div className="alert-head"><Icon name="lock" size={16} /> {t('customers_notes')}</div>
          <p className="body-text">{customer.notes}</p>
        </Card>
      ) : null}

      <Section
        title={t('customers_timeline')}
        action={
          <button type="button" className="text-link" onClick={() => setPromiseOpen(true)}>
            <Icon name="calendar" size={16} /> {t('customers_add_promise')}
          </button>
        }
      >
        <Tabs
          tabs={[
            { value: 'all', label: t('all') },
            { value: 'entries', label: t('customers_activity') },
            { value: 'reminders', label: t('reminders_title') }
          ]}
          value={timelineFilter}
          onChange={setTimelineFilter}
        />
        <Card className="list-card">
          {timeline.length === 0 ? (
            <div className="padded-inline">
              <EmptyState icon="book" title={t('home_no_activity')} />
            </div>
          ) : (
            timeline.slice(0, 60).map((event) => (
              <ActivityRow key={event.id} event={event} customer={customer} showDate onSelect={setSelected} />
            ))
          )}
        </Card>
      </Section>

      <CustomerForm open={editOpen} onClose={() => setEditOpen(false)} customer={customer} side={customer.side} />

      <Sheet open={Boolean(selected)} onClose={() => setSelected(null)} title={t('details')} size="sm">
        {selected ? (
          <div className="detail-sheet">
            <div className="entry-amount-display">
              {isFinancialEvent(selected) ? (
                <>
                  <strong className={selected.direction === 'increase' ? 'amount-due' : 'amount-advance'}>
                    {selected.direction === 'increase' ? '+' : '−'}{fmt(selected.amountPaise)}
                  </strong>
                  <span>{t(selected.kind)}</span>
                </>
              ) : (
                <strong>{t('timeline_note')}</strong>
              )}
            </div>
            <dl className="kv-list">
              <div><dt>{t('date')}</dt><dd>{formatDateTime(selected.occurredAt, lang)}</dd></div>
              {isFinancialEvent(selected) ? (
                <>
                  <div><dt>{t('type')}</dt><dd>{t(selected.kind)}</dd></div>
                  <div><dt>{t('note')}</dt><dd>{selected.note || '—'}</dd></div>
                  {selected.paymentMode ? <div><dt>{t('entry_payment_mode')}</dt><dd>{t(selected.paymentMode)}</dd></div> : null}
                  {selected.dueDate ? <div><dt>{t('entry_due_date')}</dt><dd>{formatDate(selected.dueDate + 'T12:00:00', lang)}</dd></div> : null}
                  {selected.backdated ? <div><dt>{t('entry_backdated')}</dt><dd>{t('entry_backdated_hint')}</dd></div> : null}
                  <div><dt>{t('from')}</dt><dd>{formatDateTime(selected.recordedAt, lang)}</dd></div>
                </>
              ) : null}
              <div><dt>ID</dt><dd className="mono tiny">{selected.id}</dd></div>
            </dl>
            {selectedFinancial && !isReversed && selectedFinancial.kind !== 'reversal' && canAddEntries ? (
              <Button variant="danger" icon="undo" full onClick={() => { setReverseOpen(true); setReverseReason(''); }}>
                {t('reversal')}
              </Button>
            ) : isReversed ? (
              <Pill tone="warn" icon="undo">{t('timeline_reversal')}</Pill>
            ) : null}
          </div>
        ) : null}
      </Sheet>

      <Sheet
        open={reverseOpen}
        onClose={() => setReverseOpen(false)}
        title={t('entry_reversed')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setReverseOpen(false)}>{t('cancel')}</Button>
            <Button
              variant="danger"
              disabled={!reverseReason.trim()}
              onClick={async () => {
                if (!selectedFinancial) return;
                try {
                  await store.reverseEntry(selectedFinancial.id, reverseReason.trim());
                  store.toast(t('undo') + ' · ' + t('saved'));
                  setReverseOpen(false);
                  setSelected(null);
                } catch (error) {
                  store.toast((error as Error).message, 'error');
                }
              }}
            >
              {t('confirm')}
            </Button>
          </>
        }
      >
        <p className="body-text">{t('entry_undo_done')}</p>
        <Field label={t('reason')} htmlFor="reverse-reason">
          <Textarea id="reverse-reason" value={reverseReason} onChange={(e) => setReverseReason(e.target.value)} rows={2} placeholder={t('entry_reason_hint')} />
        </Field>
      </Sheet>

      <Sheet
        open={promiseOpen}
        onClose={() => setPromiseOpen(false)}
        title={t('customers_add_promise')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPromiseOpen(false)}>{t('cancel')}</Button>
            <Button icon="check" onClick={() => void savePromise()}>{t('save')}</Button>
          </>
        }
      >
        <div className="form-stack">
          <Field label={t('date')} htmlFor="promise-date">
            <Input id="promise-date" type="date" value={promiseDate} min={todayISODate()} onChange={(e) => setPromiseDate(e.target.value)} />
          </Field>
          <Field label={t('reminders_amount')} htmlFor="promise-amount" optional>
            <Input id="promise-amount" inputMode="decimal" value={promiseAmount} onChange={(e) => setPromiseAmount(e.target.value)} placeholder="1000" />
          </Field>
          <Field label={t('note')} htmlFor="promise-note" optional>
            <Input id="promise-note" value={promiseNote} onChange={(e) => setPromiseNote(e.target.value)} />
          </Field>
        </div>
      </Sheet>

      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title={t('actions')} size="sm">
        <div className="menu-list">
          <button type="button" className="menu-item" onClick={() => { setMenuOpen(false); go(`/statement/${id}`); }}>
            <Icon name="receipt" size={20} /><span>{t('customers_statement')}</span>
          </button>
          {canManage ? (
            <>
              <button type="button" className="menu-item" onClick={() => { setMenuOpen(false); setArchiveOpen(true); }}>
                <Icon name="archive" size={20} /><span>{customer.archivedAt ? t('customers_unarchive') : t('customers_archive')}</span>
              </button>
              <button type="button" className="menu-item menu-danger" onClick={() => { setMenuOpen(false); setDeleteOpen(true); }}>
                <Icon name="trash" size={20} /><span>{t('customers_delete_data')}<small>{t('customers_delete_data_hint')}</small></span>
              </button>
            </>
          ) : null}
        </div>
      </Sheet>

      <Sheet
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        title={customer.archivedAt ? t('customers_unarchive') : t('customers_archive')}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setArchiveOpen(false)}>{t('cancel')}</Button>
            <Button
              onClick={async () => {
                await store.setArchived(id, !customer.archivedAt);
                setArchiveOpen(false);
                store.toast(t('saved'));
              }}
            >
              {t('confirm')}
            </Button>
          </>
        }
      >
        <p className="body-text">{t('customers_archive')}</p>
      </Sheet>

      <Sheet
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={t('customers_delete_data')}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>{t('cancel')}</Button>
            <Button
              variant="danger"
              onClick={async () => {
                await store.deleteCustomerPersonalData(id);
                setDeleteOpen(false);
                store.toast(t('customers_deleted_data'));
              }}
            >
              {t('delete')}
            </Button>
          </>
        }
      >
        <p className="body-text">{t('customers_delete_data_hint')}</p>
      </Sheet>

      <p className="tiny muted detail-id">{t('customers_by_you')} · {formatDate(customer.createdAt, lang)}</p>
      <p className="tiny muted detail-id mono">{customer.id}</p>
      <Money paise={insight.balancePaise} className="sr-only" />
      <span className="sr-only">{formatINR(balance)}</span>
    </div>
  );
}
