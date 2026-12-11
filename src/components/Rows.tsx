import type { AppEvent, Customer } from '../lib/types';
import { isFinancialEvent } from '../lib/ledger';
import { useApp } from '../state/AppContext';
import { displayName, eventTitle, relativeTime } from '../lib/display';
import { go } from '../state/router';
import { Avatar, Pill } from './ui';
import { Icon, type IconName } from './Icon';
import { formatTime } from '../lib/dates';

const KIND_ICON: Record<string, IconName> = {
  credit: 'arrowUp',
  opening: 'book',
  payment: 'arrowDown',
  discount: 'sparkle',
  writeoff: 'trash',
  reversal: 'undo',
  reminder: 'bell',
  confirmation: 'check',
  dispute: 'alert',
  dispute_resolved: 'check',
  promise: 'calendar',
  promise_kept: 'check',
  promise_broken: 'alert',
  optout: 'bell',
  optin: 'bell',
  note: 'edit',
  statement_shared: 'share'
};

export function CustomerRow({ customer }: { customer: Customer }) {
  const { lang, t, fmt, store } = useApp();
  const balance = store.balanceOf(customer.id);
  const limit = customer.creditLimitPaise;
  const status = balance > 0 ? (customer.side === 'supplier' ? 'payable' : 'owed') : balance < 0 ? 'advance' : 'settled';
  return (
    <button type="button" className="row customer-row" onClick={() => go(`/${customer.side === 'supplier' ? 'suppliers' : 'customers'}/${customer.id}`)}>
      <Avatar name={displayName(customer, lang)} />
      <span className="row-main">
        <span className="row-title">
          {displayName(customer, lang)}
          {customer.optedOut ? <Icon name="bell" size={14} className="muted-icon" aria-label={t('reminders_optout')} /> : null}
        </span>
        <span className="row-sub">
          {[customer.area, customer.phone].filter(Boolean).join(' · ') || t('customer')}
        </span>
        <span className="row-tags">
          {customer.group ? <span className="tag">{customer.group}</span> : null}
          {customer.status === 'inactive' ? <span className="tag tag-muted">{t('inactive')}</span> : null}
          {limit && balance > limit ? <Pill tone="danger">{t('customers_limit_over')}</Pill> : null}
          {limit && balance >= limit * 0.9 && balance <= limit ? <Pill tone="warn">{t('customers_limit_near')}</Pill> : null}
          {customer.side === 'supplier' ? <Pill tone="info">{t('supplier')}</Pill> : null}
        </span>
      </span>
      <span className={`row-end ${status === 'owed' ? 'amount-due' : status === 'payable' ? 'amount-payable' : status === 'advance' ? 'amount-advance' : 'amount-settled'}`}>
        <strong>{status === 'settled' ? t('settled') : fmt(Math.abs(balance))}</strong>
        <small>{status === 'owed' ? t('owed') : status === 'payable' ? t('supplier_payable') : status === 'advance' ? t('advance') : ''}</small>
      </span>
    </button>
  );
}

export function ActivityRow({ event, customer, showDate, onSelect }: { event: AppEvent; customer?: Customer; showDate?: boolean; onSelect?: (event: AppEvent) => void }) {
  const { lang, t, fmt } = useApp();
  const financial = isFinancialEvent(event);
  const effect = financial ? (event.direction === 'increase' ? event.amountPaise : -event.amountPaise) : 0;
  const supplier = customer?.side === 'supplier';
  const amountClass = !financial
    ? 'amount-settled'
    : supplier
      ? effect > 0
        ? 'amount-due'
        : 'amount-advance'
      : effect > 0
        ? 'amount-due'
        : 'amount-advance';
  const title = eventTitle(event, t);
  const note = financial ? event.note || event.reason : '';
  return (
    <button
      type="button"
      className="row activity-row"
      onClick={() => onSelect ? onSelect(event) : customer ? go(`/${supplier ? 'suppliers' : 'customers'}/${customer.id}`) : undefined}
    >
      <span className={`activity-icon activity-${financial ? event.kind : 'meta'}`}>
        <Icon name={KIND_ICON[event.kind] ?? 'list'} size={18} />
      </span>
      <span className="row-main">
        <span className="row-title">{title}{financial && (event as { backdated?: boolean }).backdated ? <span className="tag tag-warn">{t('entry_backdated')}</span> : null}</span>
        <span className="row-sub">
          {customer ? displayName(customer, lang) : '—'}
          {note ? ` · ${note}` : ''}
        </span>
      </span>
      <span className="row-end">
        {financial ? <strong className={amountClass}>{effect > 0 ? '+' : '−'}{fmt(Math.abs(effect))}</strong> : <span className="muted small">{title}</span>}
        <small>{showDate ? `${formatTime(event.occurredAt, lang)}` : relativeTime(event.occurredAt, t)}</small>
      </span>
    </button>
  );
}
