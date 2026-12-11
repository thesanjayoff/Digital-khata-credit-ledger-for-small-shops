import { useEffect, useMemo, useState } from 'react';
import type { Customer } from '../lib/types';
import { useApp } from '../state/AppContext';
import { Button, Field, Input, Select, Sheet, Textarea, Switch, Pill } from './ui';
import { Icon } from './Icon';
import { parseRupeesToPaise, paiseToInput } from '../lib/money';
import { displayName } from '../lib/display';
import { go } from '../state/router';

interface FormState {
  nameEn: string;
  nameTa: string;
  phone: string;
  area: string;
  group: string;
  creditLimit: string;
  notes: string;
  preferredLang: 'ta' | 'en';
  optedOut: boolean;
  status: 'active' | 'inactive';
}

function fromCustomer(customer: Customer | undefined, defaultLang: 'ta' | 'en'): FormState {
  return {
    nameEn: customer?.nameEn ?? '',
    nameTa: customer?.nameTa ?? '',
    phone: customer?.phone ?? '',
    area: customer?.area ?? '',
    group: customer?.group ?? 'regular',
    creditLimit: customer?.creditLimitPaise ? paiseToInput(customer.creditLimitPaise) : '',
    notes: customer?.notes ?? '',
    preferredLang: customer?.preferredLang ?? defaultLang,
    optedOut: customer?.optedOut ?? false,
    status: customer?.status ?? 'active'
  };
}

export function CustomerForm({
  open,
  onClose,
  customer,
  side = 'customer',
  onSaved
}: {
  open: boolean;
  onClose: () => void;
  customer?: Customer;
  side?: Customer['side'];
  onSaved?: (customer: Customer) => void;
}) {
  const { state, t, store, lang, canAddEntries } = useApp();
  const [form, setForm] = useState<FormState>(() => fromCustomer(customer, state.settings.language));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setForm(fromCustomer(customer, lang));
      setError('');
    }
  }, [open, customer, lang]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((prev) => ({ ...prev, [key]: value }));

  const duplicates = useMemo(() => {
    if (customer || (!form.nameEn.trim() && !form.nameTa.trim() && !form.phone.trim())) return [];
    return store.findDuplicates({
      nameEn: form.nameEn.trim(),
      nameTa: form.nameTa.trim(),
      phone: form.phone.trim(),
      side
    });
  }, [customer, form.nameEn, form.nameTa, form.phone, side, store, state.customers]);

  const submit = async () => {
    if (!canAddEntries) {
      store.toast(t('settings_readonly'), 'warn');
      return;
    }
    if (!form.nameEn.trim() && !form.nameTa.trim()) {
      setError(t('required'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      const limit = form.creditLimit.trim() ? parseRupeesToPaise(form.creditLimit) : null;
      if (form.creditLimit.trim() && (limit === null || limit < 0)) {
        setError(t('entry_amount_invalid'));
        setSaving(false);
        return;
      }
      const input = {
        side,
        nameEn: form.nameEn.trim() || form.nameTa.trim(),
        nameTa: form.nameTa.trim() || form.nameEn.trim(),
        phone: form.phone.trim() || undefined,
        area: form.area.trim() || undefined,
        group: form.group.trim() || 'regular',
        creditLimitPaise: limit && limit > 0 ? limit : undefined,
        notes: form.notes.trim() || undefined,
        preferredLang: form.preferredLang,
        optedOut: form.optedOut,
        status: form.status
      };
      const saved = customer ? await store.updateCustomer(customer.id, input) : await store.addCustomer(input);
      store.toast(t('saved'));
      onSaved?.(saved);
      onClose();
      if (!customer) go(`/${side === 'supplier' ? 'suppliers' : 'customers'}/${saved.id}`);
    } catch (err) {
      const message = (err as Error).message;
      setError(message === 'role_read_only' ? t('settings_readonly') : t('error'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={customer ? t('customers_edit') : side === 'supplier' ? t('supplier_add') : t('customers_add')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t('cancel')}</Button>
          <Button onClick={() => void submit()} loading={saving} icon="check">{t('save')}</Button>
        </>
      }
    >
      <div className="form-stack">
        <div className="two-col">
          <Field label={t('customers_name_en')} htmlFor="cf-name-en">
            <Input
              id="cf-name-en"
              value={form.nameEn}
              onChange={(e) => set('nameEn', e.target.value)}
              placeholder="Lakshmi"
              autoFocus={!customer}
            />
          </Field>
          <Field label={t('customers_name_ta')} htmlFor="cf-name-ta" hint={t('customers_name_ta_hint')}>
            <Input id="cf-name-ta" value={form.nameTa} onChange={(e) => set('nameTa', e.target.value)} placeholder="லக்ஷ்மி" lang="ta" />
          </Field>
        </div>
        {duplicates.length > 0 ? (
          <div className="inline-alert inline-alert-warn">
            <div className="alert-head"><Icon name="alert" size={17} /> {t('customers_duplicates')}</div>
            <p>{t('customers_duplicate_hint')}</p>
            {duplicates.map((dupe) => (
              <div key={dupe.id} className="dupe-row">
                <span>{displayName(dupe, lang)} · {dupe.phone || dupe.area || '—'}</span>
                <button type="button" className="text-link" onClick={() => { onClose(); go(`/customers/${dupe.id}`); }}>
                  {t('customers_duplicate_merge')}
                </button>
              </div>
            ))}
          </div>
        ) : null}
        <div className="two-col">
          <Field label={t('customers_phone')} htmlFor="cf-phone">
            <Input id="cf-phone" inputMode="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="98765 43210" />
          </Field>
          <Field label={t('customers_area')} htmlFor="cf-area">
            <Input id="cf-area" value={form.area} onChange={(e) => set('area', e.target.value)} placeholder="Gandhi Street" />
          </Field>
        </div>
        <div className="two-col">
          <Field label={t('customers_group')} htmlFor="cf-group">
            <Input id="cf-group" value={form.group} onChange={(e) => set('group', e.target.value)} list="group-options" placeholder={t('customers_group_regular')} />
            <datalist id="group-options">
              {[...new Set(state.customers.map((c) => c.group).filter(Boolean))].map((group) => <option key={group} value={group} />)}
            </datalist>
          </Field>
          <Field label={t('customers_credit_limit')} htmlFor="cf-limit" hint={t('customers_credit_limit_hint')}>
            <Input id="cf-limit" inputMode="decimal" value={form.creditLimit} onChange={(e) => set('creditLimit', e.target.value)} placeholder="5000" />
          </Field>
        </div>
        <Field label={t('customers_preferred_lang')} htmlFor="cf-lang">
          <Select id="cf-lang" value={form.preferredLang} onChange={(e) => set('preferredLang', e.target.value as 'ta' | 'en')}>
            <option value="ta">{t('tamil')}</option>
            <option value="en">{t('english')}</option>
          </Select>
        </Field>
        <Field label={t('customers_notes')} htmlFor="cf-notes" hint={t('customers_notes_hint')}>
          <Textarea id="cf-notes" value={form.notes} onChange={(e) => set('notes', e.target.value)} rows={2} />
        </Field>
        <Switch checked={form.optedOut} onChange={(checked) => set('optedOut', checked)} label={t('customers_optout')} hint={t('customers_optout_hint')} />
        {customer ? (
          <Field label={t('status')} htmlFor="cf-status">
            <Select id="cf-status" value={form.status} onChange={(e) => set('status', e.target.value as 'active' | 'inactive')}>
              <option value="active">{t('active')}</option>
              <option value="inactive">{t('inactive')}</option>
            </Select>
          </Field>
        ) : null}
        {error ? <Pill tone="danger" icon="alert">{error}</Pill> : null}
        <p className="tiny muted">{t('customers_private')}: {t('customers_notes_hint')}</p>
      </div>
    </Sheet>
  );
}
