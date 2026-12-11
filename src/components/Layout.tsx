import { useState, type ReactNode } from 'react';
import { useApp } from '../state/AppContext';
import { useRoute } from '../state/router';
import { APP_NAME } from '../config';
import { Icon, type IconName } from './Icon';
import { Button, IconButton, Sheet, ToastHost, UndoBar, OfflineBanner } from './ui';
import { go } from '../state/router';

const NAV: { path: string; labelKey: 'nav_home' | 'nav_customers' | 'nav_reminders' | 'nav_reports' | 'nav_settings'; icon: IconName }[] = [
  { path: '/', labelKey: 'nav_home', icon: 'home' },
  { path: '/customers', labelKey: 'nav_customers', icon: 'users' },
  { path: '/reminders', labelKey: 'nav_reminders', icon: 'bell' },
  { path: '/reports', labelKey: 'nav_reports', icon: 'chart' },
  { path: '/settings', labelKey: 'nav_settings', icon: 'settings' }
];

export function Layout({ children }: { children: ReactNode }) {
  const { t, state, setLang, lang, setSettings, store, canAddEntries, view } = useApp();
  const route = useRoute();
  const [quickOpen, setQuickOpen] = useState(false);
  const active = `/${route.parts[0] ?? ''}`;
  const hide = state.settings.hideBalances;
  const demo = state.customers.some((c) => c.id.startsWith('demo-'));

  const navigate = (path: string) => {
    setQuickOpen(false);
    go(path);
  };

  return (
    <div className="app-shell">
      <OfflineBanner />
      <aside className="sidebar">
        <div className="brand-block">
          <span className="brand-mark">க</span>
          <div>
            <strong>{APP_NAME}</strong>
            <span>{state.settings.shopName || t('brand')}</span>
          </div>
        </div>
        <nav className="side-nav" aria-label={t('nav_home')}>
          {NAV.map((item) => (
            <button
              key={item.path}
              type="button"
              className={`side-link ${active === item.path ? 'side-link-active' : ''}`}
              onClick={() => navigate(item.path)}
            >
              <Icon name={item.icon} size={21} />
              <span>{t(item.labelKey)}</span>
            </button>
          ))}
          <button type="button" className="side-link" onClick={() => navigate('/suppliers')}>
            <Icon name="truck" size={21} />
            <span>{t('suppliers')}</span>
          </button>
          <button type="button" className="side-link" onClick={() => navigate('/cashbook')}>
            <Icon name="wallet" size={21} />
            <span>{t('cashbook_title')}</span>
          </button>
        </nav>
        <div className="side-foot">
          <Button icon="plus" full onClick={() => setQuickOpen(true)} disabled={!canAddEntries}>
            {t('add')}
          </Button>
          {demo ? (
            <button type="button" className="demo-chip" onClick={() => navigate('/settings/data')}>
              <Icon name="sparkle" size={15} /> {t('home_demo')}
            </button>
          ) : null}
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <div className="topbar-title">
            <button type="button" className="mobile-brand" onClick={() => navigate('/')}>
              <span className="brand-mark small">க</span>
              <span>{state.settings.shopName || APP_NAME}</span>
            </button>
            <div className="topbar-meta">
              {demo ? <span className="pill pill-demo">{t('home_demo')}</span> : null}
              {state.settings.userRole !== 'owner' ? (
                <span className={`pill ${state.settings.userRole === 'accountant' ? 'pill-warn' : 'pill-info'}`}>
                  {state.settings.userRole === 'accountant' ? t('settings_readonly') : t('settings_staff_locked')}
                </span>
              ) : null}
            </div>
          </div>
          <div className="topbar-actions">
            {!view.online ? <span className="icon-btn icon-btn-sm" title={t('no_network')}><Icon name="wifiOff" size={18} /></span> : null}
            <button
              type="button"
              className={`lang-toggle ${lang === 'ta' ? 'lang-ta' : ''}`}
              onClick={() => setLang(lang === 'ta' ? 'en' : 'ta')}
              aria-label={t('language')}
            >
              {lang === 'ta' ? 'த' : 'EN'}
            </button>
            <IconButton
              label={hide ? t('home_show') : t('home_hide')}
              icon={hide ? 'eyeOff' : 'eye'}
              onClick={() => void setSettings({ hideBalances: !hide })}
            />
            <IconButton label={t('search')} icon="search" onClick={() => navigate('/customers')} />
            <IconButton label={t('settings')} icon="more" onClick={() => navigate('/settings')} className="desktop-hide" />
          </div>
        </header>

        <main className="content" id="main">
          {children}
        </main>

        <nav className="bottom-nav" aria-label={t('nav_home')}>
          {NAV.map((item) => (
            <button
              key={item.path}
              type="button"
              className={`bottom-link ${active === item.path ? 'bottom-link-active' : ''}`}
              onClick={() => navigate(item.path)}
            >
              <Icon name={item.icon} size={22} />
              <span>{t(item.labelKey)}</span>
            </button>
          ))}
        </nav>
        <button
          type="button"
          className="fab"
          aria-label={t('add')}
          onClick={() => setQuickOpen(true)}
          disabled={!canAddEntries}
        >
          <Icon name="plus" size={28} />
        </button>
      </div>

      <Sheet open={quickOpen} onClose={() => setQuickOpen(false)} title={t('add')} size="sm">
        <div className="quick-grid">
          <button type="button" className="quick-action quick-credit" onClick={() => navigate('/entry/credit')}>
            <Icon name="arrowUp" size={24} />
            <strong>{t('home_quick_credit')}</strong>
            <span>{t('credit')}</span>
          </button>
          <button type="button" className="quick-action quick-payment" onClick={() => navigate('/entry/payment')}>
            <Icon name="arrowDown" size={24} />
            <strong>{t('home_quick_payment')}</strong>
            <span>{t('payment')}</span>
          </button>
          <button type="button" className="quick-action" onClick={() => navigate('/entry/voice')}>
            <Icon name="mic" size={24} />
            <strong>{t('home_quick_voice')}</strong>
            <span>{t('voice_hint')}</span>
          </button>
          <button type="button" className="quick-action" onClick={() => navigate('/customers?new=1')}>
            <Icon name="userPlus" size={24} />
            <strong>{t('home_add_customer')}</strong>
            <span>{t('customer')}</span>
          </button>
          <button type="button" className="quick-action" onClick={() => navigate('/cashbook')}>
            <Icon name="wallet" size={24} />
            <strong>{t('cashbook_title')}</strong>
            <span>{t('cashbook_hint')}</span>
          </button>
          <button type="button" className="quick-action" onClick={() => navigate('/suppliers?new=1')}>
            <Icon name="truck" size={24} />
            <strong>{t('supplier_add')}</strong>
            <span>{t('supplier_payable')}</span>
          </button>
        </div>
        <button type="button" className="link-row" onClick={() => { store.toast(t('no_internet_note'), 'ok'); setQuickOpen(false); }}>
          <Icon name="wifiOff" size={17} /> {t('no_internet_note')}
        </button>
      </Sheet>

      <ToastHost />
      <UndoBar />
    </div>
  );
}
