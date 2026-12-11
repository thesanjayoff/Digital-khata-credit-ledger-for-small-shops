import { useMemo, useRef, useState } from 'react';
import { useApp } from '../state/AppContext';
import { back, go, useRoute } from '../state/router';
import { Avatar, Button, Field, Input, Sheet, SearchField } from '../components/ui';
import { Icon } from '../components/Icon';
import { CustomerForm } from '../components/CustomerForm';
import { displayName, sortByRecent } from '../lib/display';
import { isFinancialEvent } from '../lib/ledger';
import { parseRupeesToPaise } from '../lib/money';
import { formatDate, todayISODate } from '../lib/dates';
import type { Customer, FinancialKind, PaymentMode, StoredFinancialEvent } from '../lib/types';

const KIND_COPY: Record<string, { title: 'entry_new_credit' | 'entry_new_payment' | 'entry_new_discount'; color: string; icon: 'arrowUp' | 'arrowDown' | 'sparkle' }> = {
  credit: { title: 'entry_new_credit', color: 'credit', icon: 'arrowUp' },
  payment: { title: 'entry_new_payment', color: 'payment', icon: 'arrowDown' },
  discount: { title: 'entry_new_discount', color: 'discount', icon: 'sparkle' },
  writeoff: { title: 'entry_new_discount', color: 'discount', icon: 'sparkle' }
};

const QUICK_AMOUNTS = [50, 100, 200, 500, 1000, 2000];
const MODES: PaymentMode[] = ['cash', 'upi', 'card', 'bank', 'cheque'];

export function EntryScreen({ kind: kindProp }: { kind?: string }) {
  const route = useRoute();
  const kind = (kindProp ?? route.parts[1] ?? 'credit') as FinancialKind;
  const copy = KIND_COPY[kind] ?? KIND_COPY.credit;
  const { state, t, lang, fmt, store, canAddEntries, pushUndo } = useApp();
  const presetCustomer = route.query.get('customer') ?? '';
  const [customerId, setCustomerId] = useState<string | undefined>(state.customers.find((c) => c.id === presetCustomer)?.id);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(todayISODate());
  const [mode, setMode] = useState<PaymentMode>('cash');
  const [dueDate, setDueDate] = useState('');
  const [photo, setPhoto] = useState<string | undefined>();
  const [advanced, setAdvanced] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(!customerId);
  const [search, setSearch] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dupeOpen, setDupeOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const customer = state.customers.find((c) => c.id === customerId);
  const balance = customer ? store.balanceOf(customer.id) : 0;
  const amountPaise = parseRupeesToPaise(amount);
  const supplier = customer?.side === 'supplier';
  const isPayment = kind === 'payment';
  const isDiscount = kind === 'discount' || kind === 'writeoff';
  const restricted = isDiscount && state.settings.userRole === 'staff';

  const pickerRows = useMemo(() => {
    const base = store.searchCustomers(search);
    return base.slice(0, 30);
  }, [search, store, state.customers]);

  const recentCustomers = useMemo(() => {
    const ids = [...state.events]
      .sort(sortByRecent)
      .filter(isFinancialEvent)
      .map((e) => e.counterpartyId);
    const seen = new Set<string>();
    const out: Customer[] = [];
    for (const id of ids) {
      if (seen.has(id)) continue;
      seen.add(id);
      const found = state.customers.find((c) => c.id === id && !c.archivedAt && c.side === 'customer');
      if (found) out.push(found);
      if (out.length >= 8) break;
    }
    return out;
  }, [state.events, state.customers]);

  const lastEntry = useMemo(() => {
    if (!customer) return undefined;
    return [...state.events]
      .filter((e): e is StoredFinancialEvent => isFinancialEvent(e) && e.counterpartyId === customer.id && e.kind === kind)
      .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))[0];
  }, [state.events, customer, kind]);

  const duplicates = useMemo(() => {
    if (!customer || !amountPaise) return [];
    return state.events.filter(
      (e): e is StoredFinancialEvent =>
        isFinancialEvent(e) &&
        e.counterpartyId === customer.id &&
        e.kind === kind &&
        e.amountPaise === amountPaise &&
        Math.abs(Date.parse(e.occurredAt) - Date.now()) < 15 * 60 * 1000
    );
  }, [state.events, customer, amountPaise, kind]);

  const limitWarning = customer && !supplier && kind === 'credit' && customer.creditLimitPaise
    ? balance + (amountPaise ?? 0) > customer.creditLimitPaise
    : false;

  const append = (value: string) => {
    setAmount((prev) => {
      if (value === '.' && prev.includes('.')) return prev;
      const next = `${prev}${value}`.replace(/^0+(?=\d)/, '');
      const [whole, dec] = next.split('.');
      if (whole && whole.length > 9) return prev;
      if (dec && dec.length > 2) return prev;
      return next;
    });
  };

  const backspace = () => setAmount((prev) => prev.slice(0, -1));

  const occurredAt = (): string => {
    const today = todayISODate();
    if (date === today) return new Date().toISOString();
    const parsed = new Date(`${date}T12:00:00`);
    return parsed.toISOString();
  };

  const onPhoto = async (file: File) => {
    if (file.size > 8 * 1024 * 1024) {
      store.toast(t('error'), 'error');
      return;
    }
    const dataUrl = await compressImage(file);
    setPhoto(dataUrl);
  };

  const save = async () => {
    if (!customer) {
      store.toast(t('entry_customer_required'), 'warn');
      setPickerOpen(true);
      return;
    }
    if (amountPaise === null || amountPaise <= 0) {
      store.toast(t('entry_amount_invalid'), 'warn');
      return;
    }
    if (date > todayISODate()) {
      store.toast(t('entry_future'), 'warn');
      return;
    }
    if (restricted) {
      store.toast(t('settings_staff_locked'), 'warn');
      return;
    }
    setSaving(true);
    try {
      const event = await store.addEntry({
        kind,
        counterpartyId: customer.id,
        amountPaise,
        occurredAt: occurredAt(),
        note: note.trim() || undefined,
        paymentMode: isPayment ? mode : undefined,
        dueDate: kind === 'credit' && dueDate ? dueDate : undefined,
        billPhoto: photo
      });
      pushUndo({ entryId: event.id, label: `${t('entry_saved')} · ${fmt(amountPaise)}` });
      store.toast(t('entry_saved'));
      go(`/${supplier ? 'suppliers' : 'customers'}/${customer.id}`);
    } catch (error) {
      const message = (error as Error).message;
      store.toast(message === 'role_read_only' ? t('settings_readonly') : message === 'role_restricted' ? t('settings_staff_locked') : t('error'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`screen entry-screen entry-${copy.color}`}>
      <header className="entry-head">
        <button type="button" className="icon-btn icon-btn-ghost icon-btn-md" onClick={() => back('/')} aria-label={t('back')}>
          <Icon name="chevronLeft" size={24} />
        </button>
        <div className={`entry-kind-badge entry-kind-${copy.color}`}>
          <Icon name={copy.icon} size={18} />
          {t(copy.title)}
        </div>
        <div className="entry-head-right">
          <button type="button" className="icon-btn icon-btn-ghost icon-btn-md" onClick={() => go('/entry/voice')} aria-label={t('entry_voice')}>
            <Icon name="mic" size={21} />
          </button>
        </div>
      </header>

      <button type="button" className="customer-pick" onClick={() => setPickerOpen(true)}>
        {customer ? (
          <>
            <Avatar name={displayName(customer, lang)} size={44} />
            <span className="pick-main">
              <strong>{displayName(customer, lang)}</strong>
              <small>
                {customer.phone || customer.area || t('customer')} · {balance === 0 ? t('settled') : `${t(supplier ? 'supplier_payable' : 'owed')} ${fmt(Math.abs(balance))}`}
              </small>
            </span>
            <span className="text-link">{t('edit')}</span>
          </>
        ) : (
          <>
            <span className="pick-empty-icon"><Icon name="userPlus" size={22} /></span>
            <span className="pick-main">
              <strong>{t('entry_select_customer')}</strong>
              <small>{t('entry_search_customer')}</small>
            </span>
            <Icon name="chevronDown" size={20} />
          </>
        )}
      </button>

      <div className="amount-display">
        <span className="amount-currency">₹</span>
        <span className={`amount-value ${amount ? '' : 'amount-placeholder'}`}>{amount || '0'}</span>
        <span className="amount-caret" aria-hidden="true" />
      </div>
      <p className="amount-hint">{isPayment ? t('payment') : isDiscount ? t('discount') : t('credit')}</p>

      {limitWarning ? (
        <div className="inline-alert inline-alert-warn">
          <Icon name="alert" size={17} /> {t('entry_limit_warning')}
        </div>
      ) : null}
      {duplicates.length > 0 ? (
        <button type="button" className="inline-alert inline-alert-warn" onClick={() => setDupeOpen(true)}>
          <Icon name="copy" size={17} /> {t('entry_duplicate', { count: duplicates.length })} <strong>{t('entry_duplicate_view')}</strong>
        </button>
      ) : null}

      {amount === '' ? (
        <div className="quick-amounts">
          {QUICK_AMOUNTS.map((value) => (
            <button key={value} type="button" onClick={() => setAmount(String(value))}>₹{value}</button>
          ))}
        </div>
      ) : null}

      <div className="keypad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0'].map((key) => (
          <button key={key} type="button" className="key" onClick={() => append(key)}>{key}</button>
        ))}
        <button type="button" className="key key-back" onClick={backspace} aria-label={t('delete')}>
          <Icon name="chevronLeft" size={24} />
        </button>
      </div>

      {lastEntry && !note ? (
        <button
          type="button"
          className="same-last"
          onClick={() => {
            setAmount(String(lastEntry.amountPaise / 100));
            if (lastEntry.note) setNote(lastEntry.note);
          }}
        >
          <Icon name="clock" size={16} />
          {t('entry_same_last')}: ₹{lastEntry.amountPaise / 100}{lastEntry.note ? ` · ${lastEntry.note}` : ''}
        </button>
      ) : null}

      <div className="entry-fields">
        <Field label={t('note')} htmlFor="entry-note" optional>
          <Input
            id="entry-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={isPayment ? t('note') : t('entry_note_hint')}
            maxLength={120}
          />
        </Field>

        {isPayment ? (
          <Field label={t('entry_payment_mode')} htmlFor="entry-mode">
            <div className="mode-grid">
              {MODES.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`mode-chip ${mode === item ? 'mode-active' : ''}`}
                  onClick={() => setMode(item)}
                >
                  <Icon name={item === 'cash' ? 'cash' : item === 'upi' ? 'upi' : item === 'cheque' ? 'receipt' : 'wallet'} size={18} />
                  {t(item)}
                </button>
              ))}
            </div>
          </Field>
        ) : null}

        <button type="button" className="advanced-toggle" onClick={() => setAdvanced(!advanced)}>
          <Icon name="settings" size={16} />
          {t('entry_advanced')}
          <Icon name={advanced ? 'chevronDown' : 'chevronRight'} size={16} />
        </button>

        {advanced ? (
          <div className="advanced-box">
            <Field label={t('date')} htmlFor="entry-date">
              <Input id="entry-date" type="date" value={date} max={todayISODate()} onChange={(e) => setDate(e.target.value)} />
            </Field>
            {kind === 'credit' ? (
              <Field label={t('entry_due_date')} htmlFor="entry-due" optional>
                <Input id="entry-due" type="date" value={dueDate} min={date} onChange={(e) => setDueDate(e.target.value)} />
              </Field>
            ) : null}
            <div className="photo-row">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void onPhoto(file);
                }}
              />
              <Button variant="ghost" icon={photo ? 'check' : 'receipt'} size="sm" onClick={() => fileRef.current?.click()}>
                {photo ? t('saved') : t('entry_add_photo')}
              </Button>
              {photo ? (
                <button type="button" className="photo-thumb" onClick={() => setPhoto(undefined)}>
                  <img src={photo} alt="" />
                  <span><Icon name="close" size={14} /></span>
                </button>
              ) : null}
            </div>
            <p className="tiny muted">{t('entry_photo_hint')}</p>
            {date !== todayISODate() ? <p className="tiny muted">{t('entry_backdated_hint')}</p> : null}
          </div>
        ) : null}
      </div>

      <div className="entry-save-bar">
        <Button
          full
          size="lg"
          variant={isPayment ? 'primary' : 'primary'}
          icon="check"
          loading={saving}
          disabled={!customer || !amountPaise || restricted || !canAddEntries}
          onClick={() => void save()}
        >
          {isPayment ? t('entry_save_payment') : isDiscount ? t('save') : t('entry_save_credit')}
          {amountPaise ? ` · ₹${amount}` : ''}
        </Button>
      </div>

      <Sheet open={pickerOpen} onClose={() => setPickerOpen(false)} title={t('entry_select_customer')}>
        <SearchField value={search} onChange={setSearch} placeholder={t('entry_search_customer')} autoFocus />
        <button type="button" className="add-customer-row" onClick={() => setAddOpen(true)}>
          <span className="add-icon"><Icon name="userPlus" size={18} /></span>
          {t('customers_add')}
        </button>
        {!search ? (
          <>
            <p className="group-label">{t('entry_recent')}</p>
            {recentCustomers.map((c) => (
              <button
                key={c.id}
                type="button"
                className="picker-row"
                onClick={() => {
                  setCustomerId(c.id);
                  setPickerOpen(false);
                  setSearch('');
                }}
              >
                <Avatar name={displayName(c, lang)} size={38} />
                <span className="row-main">
                  <span className="row-title">{displayName(c, lang)}</span>
                  <span className="row-sub">{c.phone || c.area || t('customer')}</span>
                </span>
                <span className="row-end">
                  <strong className={store.balanceOf(c.id) > 0 ? 'amount-due' : 'amount-advance'}>
                    {fmt(Math.abs(store.balanceOf(c.id)))}
                  </strong>
                </span>
              </button>
            ))}
          </>
        ) : null}
        {search ? (
          pickerRows.length ? (
            pickerRows.map((c) => (
              <button
                key={c.id}
                type="button"
                className="picker-row"
                onClick={() => {
                  setCustomerId(c.id);
                  setPickerOpen(false);
                  setSearch('');
                }}
              >
                <Avatar name={displayName(c, lang)} size={38} />
                <span className="row-main">
                  <span className="row-title">{displayName(c, lang)}</span>
                  <span className="row-sub">{[c.phone, c.area].filter(Boolean).join(' · ') || t('customer')}</span>
                </span>
                <span className="row-end"><strong>{fmt(Math.abs(store.balanceOf(c.id)))}</strong></span>
              </button>
            ))
          ) : (
            <p className="tiny muted centered">{t('customers_no_results')}</p>
          )
        ) : null}
      </Sheet>

      <Sheet open={dupeOpen} onClose={() => setDupeOpen(false)} title={t('entry_duplicate_view')} size="sm">
        <p className="body-text">{t('entry_duplicate', { count: duplicates.length })}</p>
        {duplicates.map((event) => (
          <div key={event.id} className="dupe-row">
            <span>{formatDate(event.occurredAt, lang)} · {event.note || t(event.kind)}</span>
            <strong>{fmt(event.amountPaise)}</strong>
          </div>
        ))}
        <Button variant="secondary" full onClick={() => setDupeOpen(false)}>{t('close')}</Button>
      </Sheet>

      <CustomerForm
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSaved={(created) => {
          setCustomerId(created.id);
          setPickerOpen(false);
        }}
      />

      {restricted ? <p className="tiny muted centered">{t('settings_staff_locked')}</p> : null}
    </div>
  );
}

async function compressImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const max = 900;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.72);
}
