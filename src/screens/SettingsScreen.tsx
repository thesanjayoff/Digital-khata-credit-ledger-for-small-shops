import { useState } from 'react';
import { useApp } from '../state/AppContext';
import { go } from '../state/router';
import { APP_CONFIG, APP_NAME } from '../config';
import { Button, Card, Field, Input, Pill, Segmented, Select, Sheet, Switch, Textarea } from '../components/ui';
import { Icon, type IconName } from '../components/Icon';
import { displayName } from '../lib/display';
import { isValidUpiId } from '../lib/upi';

type Section = 'home' | 'shop' | 'security' | 'voice' | 'about' | 'data' | 'backup' | 'sync' | 'import' | 'privacy' | 'guide' | 'invoices' | 'reminders';

const LINKS: { section: Section; labelKey: 'settings_shop' | 'settings_security' | 'settings_reminders' | 'settings_voice' | 'settings_data' | 'backup_title' | 'sync_title' | 'settings_invoice' | 'settings_privacy' | 'settings_guide' | 'settings_about' | 'import_title'; icon: IconName; tone?: string }[] = [
  { section: 'shop', labelKey: 'settings_shop', icon: 'book', tone: 'green' },
  { section: 'security', labelKey: 'settings_security', icon: 'lock', tone: 'blue' },
  { section: 'reminders', labelKey: 'settings_reminders', icon: 'bell', tone: 'amber' },
  { section: 'voice', labelKey: 'settings_voice', icon: 'mic', tone: 'teal' },
  { section: 'data', labelKey: 'settings_data', icon: 'backup', tone: 'blue' },
  { section: 'backup', labelKey: 'backup_title', icon: 'shield', tone: 'green' },
  { section: 'sync', labelKey: 'sync_title', icon: 'cloud', tone: 'teal' },
  { section: 'invoices', labelKey: 'settings_invoice', icon: 'receipt', tone: 'amber' },
  { section: 'import', labelKey: 'import_title', icon: 'upload', tone: 'blue' },
  { section: 'privacy', labelKey: 'settings_privacy', icon: 'shield', tone: 'green' },
  { section: 'guide', labelKey: 'settings_guide', icon: 'info', tone: 'amber' },
  { section: 'about', labelKey: 'settings_about', icon: 'info', tone: 'neutral' }
];

export function SettingsScreen({ section = 'home' }: { section?: string }) {
  const sectionKey = (section as Section) ?? 'home';
  if (sectionKey === 'data') return <DataSettings />;
  if (sectionKey === 'backup') return <BackupSettings />;
  if (sectionKey === 'sync') return <SyncSettings />;
  if (sectionKey === 'import') return <ImportSettings />;
  if (sectionKey === 'privacy') return <PrivacySettings />;
  if (sectionKey === 'guide') return <GuideSettings />;
  if (sectionKey === 'invoices') return <InvoiceSettings />;
  if (sectionKey === 'shop') return <ShopSettings />;
  if (sectionKey === 'security') return <SecuritySettings />;
  if (sectionKey === 'voice') return <VoiceSettings />;
  if (sectionKey === 'about') return <AboutSettings />;
  if (sectionKey === 'reminders') return <ReminderSettingsLink />;
  return <SettingsHome />;
}

function SettingsHome() {
  const { state, t, lang, setLang, store, canManage } = useApp();
  const demo = state.customers.some((c) => c.id.startsWith('demo-'));
  const roleLabel = state.settings.userRole === 'owner' ? t('sync_role_owner') : state.settings.userRole === 'staff' ? t('sync_role_staff') : t('sync_role_accountant');
  const lastBackup = state.settings.lastBackupAt;

  return (
    <div className="screen settings-screen">
      <header className="screen-head">
        <div>
          <h1>{t('settings_title')}</h1>
          <p className="subtitle">{state.settings.shopName}</p>
        </div>
        <Pill tone={state.settings.userRole === 'owner' ? 'ok' : 'warn'} icon="user">{roleLabel}</Pill>
      </header>

      <Card className="shop-card">
        <div className="shop-avatar">{APP_NAME.slice(0, 1)}</div>
        <div className="shop-card-main">
          <strong>{state.settings.shopName}</strong>
          <span>{state.settings.shopNameTa}</span>
          <small>{state.settings.ownerName} · {state.settings.phone || t('phone')}</small>
        </div>
        <Button variant="secondary" size="sm" onClick={() => go('/settings/shop')} disabled={!canManage}>{t('edit')}</Button>
      </Card>

      <Card className="padded settings-language">
        <span>{t('language')}</span>
        <Segmented
          options={[{ value: 'ta', label: t('tamil') }, { value: 'en', label: t('english') }]}
          value={lang}
          onChange={(value) => setLang(value)}
        />
      </Card>

      <div className="settings-links">
        {LINKS.map((link) => (
          <button key={link.section} type="button" className="settings-link" onClick={() => go(link.section === 'backup' ? '/settings/backup' : `/settings/${link.section}`)}>
            <span className={`settings-icon settings-icon-${link.tone}`}><Icon name={link.icon} size={20} /></span>
            <span className="settings-link-main">
              <strong>{t(link.labelKey)}</strong>
              <small>
                {link.section === 'data' ? (demo ? t('home_demo') : t('backup_auto')) :
                  link.section === 'backup' ? (lastBackup ? t('backup_last', { date: new Date(lastBackup).toLocaleDateString() }) : t('backup_never')) :
                  link.section === 'sync' ? (state.settings.syncUrl ? t('sync_status_ok') : t('sync_status_offline')) :
                  link.section === 'security' ? (state.settings.appLockEnabled ? t('lock_auto') : t('lock_no_pin')) :
                  link.section === 'reminders' ? (state.settings.globalRemindersEnabled ? t('active') : t('reminders_auto_off')) :
                  ''}
              </small>
            </span>
            <Icon name="chevronRight" size={18} />
          </button>
        ))}
      </div>

      <Card className="padded privacy-strip" onClick={() => go('/privacy')} as="div">
        <Icon name="shield" size={22} />
        <div>
          <strong>{t('privacy_summary')}</strong>
          <small>{t('usp_no_ads')}</small>
        </div>
        <Icon name="chevronRight" size={18} />
      </Card>

      <p className="tiny muted centered">{APP_NAME} {APP_CONFIG.version} · {t('settings_not_tax')}</p>
      <button type="button" className="tiny muted centered text-link" onClick={() => void store.saveSnapshot(true)}>{t('backup_snapshot_now')}</button>
    </div>
  );
}

function ShopSettings() {
  const { state, t, setSettings, store, canManage } = useApp();
  const [form, setForm] = useState({
    shopName: state.settings.shopName,
    shopNameTa: state.settings.shopNameTa,
    ownerName: state.settings.ownerName,
    phone: state.settings.phone,
    address: state.settings.address,
    upiId: state.settings.upiId,
    upiName: state.settings.upiName
  });
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!form.shopName.trim() && !form.shopNameTa.trim()) {
      store.toast(t('required'), 'warn');
      return;
    }
    if (form.upiId.trim() && !isValidUpiId(form.upiId)) {
      store.toast(t('upi_invalid_id'), 'error');
      return;
    }
    setSaving(true);
    try {
      await setSettings({
        shopName: form.shopName.trim() || form.shopNameTa.trim(),
        shopNameTa: form.shopNameTa.trim() || form.shopName.trim(),
        ownerName: form.ownerName.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        upiId: form.upiId.trim(),
        upiName: form.upiName.trim()
      });
      store.toast(t('saved'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="screen settings-screen">
      <SubHeader title={t('settings_shop')} />
      <Card className="padded">
        <div className="form-stack">
          <Field label={t('settings_shop_name')} htmlFor="shop-name">
            <Input id="shop-name" value={form.shopName} onChange={(e) => setForm({ ...form, shopName: e.target.value })} disabled={!canManage} />
          </Field>
          <Field label={t('customers_name_ta')} htmlFor="shop-name-ta">
            <Input id="shop-name-ta" value={form.shopNameTa} onChange={(e) => setForm({ ...form, shopNameTa: e.target.value })} lang="ta" disabled={!canManage} />
          </Field>
          <Field label={t('settings_owner')} htmlFor="shop-owner">
            <Input id="shop-owner" value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} disabled={!canManage} />
          </Field>
          <Field label={t('settings_phone')} htmlFor="shop-phone">
            <Input id="shop-phone" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} disabled={!canManage} />
          </Field>
          <Field label={t('settings_address')} htmlFor="shop-address" optional>
            <Textarea id="shop-address" rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} disabled={!canManage} />
          </Field>
          <Field label={t('upi_own_id')} htmlFor="shop-upi" hint={t('upi_id_hint')}>
            <Input id="shop-upi" value={form.upiId} onChange={(e) => setForm({ ...form, upiId: e.target.value })} placeholder="shop@okhdfcbank" disabled={!canManage} />
          </Field>
          <Field label={t('upi_name')} htmlFor="shop-upi-name" optional>
            <Input id="shop-upi-name" value={form.upiName} onChange={(e) => setForm({ ...form, upiName: e.target.value })} disabled={!canManage} />
          </Field>
          <Button icon="check" loading={saving} onClick={() => void save()} disabled={!canManage}>{t('save')}</Button>
          <p className="tiny muted">{t('upi_never_pin')}</p>
        </div>
      </Card>
      <div className="settings-extra">
        <button type="button" className="settings-link" onClick={() => go('/settings/security')}>
          <span className="settings-icon settings-icon-blue"><Icon name="lock" size={20} /></span>
          <span className="settings-link-main"><strong>{t('settings_security')}</strong><small>{t('lock_hide')} · {t('sync_roles')}</small></span>
          <Icon name="chevronRight" size={18} />
        </button>
      </div>
    </div>
  );
}

function SecuritySettings() {
  const { state, t, store, setSettings, canManage } = useApp();
  const [pinOpen, setPinOpen] = useState(false);
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [pinError, setPinError] = useState('');
  const [roleOpen, setRoleOpen] = useState(false);
  const [role, setRole] = useState(state.settings.userRole);

  const savePin = async () => {
    if (!/^\d{4,6}$/.test(pin)) {
      setPinError(t('lock_pin_hint'));
      return;
    }
    if (pin !== confirm) {
      setPinError(t('lock_pin_mismatch'));
      return;
    }
    await store.setPin(pin);
    await setSettings({ appLockEnabled: true });
    store.toast(t('toast_pin_set'));
    setPinOpen(false);
    setPin('');
    setConfirm('');
    setPinError('');
  };

  return (
    <div className="screen settings-screen">
      <SubHeader title={t('settings_security')} />
      <Card className="padded">
        <div className="form-stack">
          <Switch
            checked={state.settings.hideBalances}
            onChange={(checked) => void setSettings({ hideBalances: checked })}
            label={t('lock_hide')}
            hint={t('lock_hide_hint')}
          />
          <Switch
            checked={state.settings.appLockEnabled}
            onChange={(checked) => void setSettings({ appLockEnabled: checked })}
            label={t('lock_auto')}
            hint={t('lock_pin_hint')}
          />
          <div className="action-row">
            <Button icon="pin" variant="secondary" onClick={() => setPinOpen(true)} disabled={!canManage}>
              {state.settings.pinHash ? t('lock_change_pin') : t('lock_set_pin')}
            </Button>
            {state.settings.pinHash ? (
              <Button
                icon="unlock"
                variant="danger"
                onClick={async () => {
                  await store.removePin();
                  await setSettings({ appLockEnabled: false });
                  store.toast(t('saved'));
                }}
                disabled={!canManage}
              >
                {t('remove')}
              </Button>
            ) : null}
            {state.settings.pinHash ? (
              <Button icon="lock" variant="ghost" onClick={() => store.lock()}>{t('lock_now')}</Button>
            ) : null}
          </div>
          {!state.settings.pinHash ? (
            <div className="inline-alert inline-alert-info"><Icon name="shield" size={17} /> {t('lock_no_pin')}</div>
          ) : null}
        </div>
      </Card>

      <SectionCard title={t('sync_roles')} hint={t('sync_role_hint')}>
        <div className="role-row">
          <Pill tone="info">
            {state.settings.userRole === 'owner' ? t('sync_role_owner') : state.settings.userRole === 'staff' ? t('sync_role_staff') : t('sync_role_accountant')}
          </Pill>
          <Button variant="secondary" size="sm" onClick={() => setRoleOpen(true)} disabled={state.settings.userRole !== 'owner'}>{t('edit')}</Button>
        </div>
        <div className="setting-line"><span>{t('settings_device_name')}</span><strong>{state.settings.deviceName}</strong></div>
        <div className="setting-line"><span>Device ID</span><strong className="mono tiny">{state.settings.deviceId.slice(0, 12)}…</strong></div>
        <p className="tiny muted">{t('sync_roles_note')}</p>
      </SectionCard>

      <Sheet
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        title={state.settings.pinHash ? t('lock_change_pin') : t('lock_set_pin')}
        footer={<><Button variant="secondary" onClick={() => setPinOpen(false)}>{t('cancel')}</Button><Button icon="check" onClick={() => void savePin()}>{t('save')}</Button></>}
      >
        <div className="form-stack">
          <Field label={t('lock_enter_pin')} htmlFor="pin-new" hint={t('lock_pin_hint')} error={pinError}>
            <Input id="pin-new" type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
          </Field>
          <Field label={t('lock_confirm_pin')} htmlFor="pin-confirm">
            <Input id="pin-confirm" type="password" inputMode="numeric" maxLength={6} value={confirm} onChange={(e) => setConfirm(e.target.value.replace(/\D/g, ''))} />
          </Field>
          <p className="tiny muted">{t('lock_forgot')}</p>
        </div>
      </Sheet>

      <Sheet
        open={roleOpen}
        onClose={() => setRoleOpen(false)}
        title={t('sync_roles')}
        footer={<><Button variant="secondary" onClick={() => setRoleOpen(false)}>{t('cancel')}</Button><Button icon="check" onClick={async () => { await setSettings({ userRole: role }); setRoleOpen(false); store.toast(t('saved')); }}>{t('save')}</Button></>}
      >
        <div className="form-stack">
          <Field label={t('settings_role')} htmlFor="role-select">
            <Select id="role-select" value={role} onChange={(e) => setRole(e.target.value as typeof role)}>
              <option value="owner">{t('sync_role_owner')}</option>
              <option value="staff">{t('sync_role_staff')}</option>
              <option value="accountant">{t('sync_role_accountant')}</option>
            </Select>
          </Field>
          <p className="tiny muted">{t('sync_role_hint')}</p>
          <p className="tiny muted">{t('sync_roles_note')}</p>
        </div>
      </Sheet>
    </div>
  );
}

function VoiceSettings() {
  const { state, t, setSettings, store } = useApp();
  const [provider, setProvider] = useState(state.settings.voiceProvider);
  const [endpoint, setEndpoint] = useState(state.settings.voiceProviderEndpoint ?? '');

  return (
    <div className="screen settings-screen">
      <SubHeader title={t('settings_voice')} />
      <Card className="padded">
        <div className="form-stack">
          <Field label={t('voice_provider')} htmlFor="voice-provider" hint={t('voice_provider_note')}>
            <Select id="voice-provider" value={provider} onChange={(e) => setProvider(e.target.value as typeof provider)}>
              <option value="device">{t('voice_provider_device')}</option>
              <option value="bhashini">{t('voice_provider_bhashini')}</option>
              <option value="sarvam">{t('voice_provider_sarvam')}</option>
            </Select>
          </Field>
          {provider !== 'device' ? (
            <Field label="Endpoint" htmlFor="voice-endpoint" hint={t('voice_provider_note')}>
              <Input id="voice-endpoint" value={endpoint} onChange={(e) => setEndpoint(e.target.value)} placeholder="https://…" />
            </Field>
          ) : null}
          <div className="inline-alert inline-alert-info"><Icon name="info" size={17} /> {t('voice_provider_note')}</div>
          <Button icon="check" onClick={async () => { await setSettings({ voiceProvider: provider, voiceProviderEndpoint: endpoint.trim() || undefined }); store.toast(t('saved')); }}>{t('save')}</Button>
        </div>
      </Card>
    </div>
  );
}

function AboutSettings() {
  const { state, t, store, setSettings, setLang, lang } = useApp();
  return (
    <div className="screen settings-screen">
      <SubHeader title={t('settings_about')} />
      <Card className="padded about-card">
        <div className="about-logo">{APP_NAME.slice(0, 1)}</div>
        <h2>{APP_NAME}</h2>
        <p>{t('settings_about_body')}</p>
        <div className="setting-line"><span>{t('app_version')}</span><strong>{APP_CONFIG.version}</strong></div>
        <div className="setting-line"><span>{t('language')}</span><strong>{lang === 'ta' ? t('tamil') : t('english')}</strong></div>
        <div className="setting-line"><span>{t('settings_device')}</span><strong>{state.settings.deviceName}</strong></div>
      </Card>
      <Card className="padded">
        <div className="form-stack">
          <button type="button" className="settings-link flat" onClick={() => go('/privacy')}>
            <span className="settings-icon settings-icon-green"><Icon name="shield" size={20} /></span>
            <span className="settings-link-main"><strong>{t('settings_privacy')}</strong><small>{t('privacy_summary')}</small></span>
            <Icon name="chevronRight" size={18} />
          </button>
          <button type="button" className="settings-link flat" onClick={() => go('/guide')}>
            <span className="settings-icon settings-icon-amber"><Icon name="book" size={20} /></span>
            <span className="settings-link-main"><strong>{t('settings_guide')}</strong><small>{t('tagline')}</small></span>
            <Icon name="chevronRight" size={18} />
          </button>
          <Button variant="secondary" icon="settings" onClick={async () => {
            await setSettings({ onboardingDone: false });
            setLang(lang);
            store.toast(t('saved'));
            go('/');
          }}>{t('settings_reset_onboarding')}</Button>
          <p className="tiny muted">{t('settings_not_tax')}</p>
          <p className="tiny muted">{t('settings_sources')}</p>
        </div>
      </Card>
    </div>
  );
}

function ReminderSettingsLink() {
  const { t } = useApp();
  return (
    <div className="screen settings-screen">
      <SubHeader title={t('settings_reminders')} />
      <Card className="padded">
        <p className="body-text">{t('reminders_auto_warning')}</p>
        <div className="form-stack">
          <Button icon="bell" onClick={() => go('/reminders')}>{t('reminders_title')}</Button>
          <Button variant="secondary" icon="book" onClick={() => go('/settings/guide')}>{t('reminders_guide')}</Button>
        </div>
      </Card>
    </div>
  );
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

function SectionCard({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <Card className="padded">
      <div className="section-head compact">
        <h2>{title}</h2>
      </div>
      {hint ? <p className="tiny muted">{hint}</p> : null}
      <div className="form-stack">{children}</div>
    </Card>
  );
}

/* The panels below are implemented in their own files and re-exported here
   so the settings router stays in one place. */
import { DataSettings } from './settings/DataSettings';
import { BackupSettings } from './settings/BackupSettings';
import { SyncSettings } from './settings/SyncSettings';
import { ImportSettings } from './settings/ImportSettings';
import { PrivacySettings } from './settings/PrivacySettings';
import { GuideSettings } from './settings/GuideSettings';
import { InvoiceSettings } from './settings/InvoiceSettings';

/* keep the imported displayName used for future role hints */
void displayName;
