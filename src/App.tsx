import { useEffect } from 'react';
import { AppProvider, useApp } from './state/AppContext';
import { useRoute } from './state/router';
import { APP_NAME } from './config';
import { Layout } from './components/Layout';
import { Button } from './components/ui';
import { HomeScreen } from './screens/HomeScreen';
import { CustomersScreen } from './screens/CustomersScreen';
import { CustomerDetailScreen } from './screens/CustomerDetailScreen';
import { EntryScreen } from './screens/EntryScreen';
import { VoiceScreen } from './screens/VoiceScreen';
import { RemindersScreen } from './screens/RemindersScreen';
import { ReportsScreen } from './screens/ReportsScreen';
import { CashBookScreen } from './screens/CashBookScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { StatementScreen } from './screens/StatementScreen';
import { PayScreen } from './screens/PayScreen';
import { PrivacySettings } from './screens/settings/PrivacySettings';
import { GuideSettings } from './screens/settings/GuideSettings';
import { LockScreen } from './screens/LockScreen';
import { Onboarding } from './screens/Onboarding';

function Root() {
  const { view, state, t, store } = useApp();
  const route = useRoute();
  const appLock = state.settings.appLockEnabled;

  useEffect(() => {
    if (!appLock || view.locked) return;
    const reset = () => store.scheduleAutoLock(() => store.lock());
    reset();
    const handler = () => reset();
    window.addEventListener('pointerdown', handler, { passive: true });
    window.addEventListener('keydown', handler);
    window.addEventListener('visibilitychange', handler);
    return () => {
      window.removeEventListener('pointerdown', handler);
      window.removeEventListener('keydown', handler);
      window.removeEventListener('visibilitychange', handler);
    };
  }, [appLock, view.locked, store]);

  if (view.initializing) {
    return (
      <main className="splash">
        <span className="brand-mark large">க</span>
        <h1>{APP_NAME}</h1>
        <span className="spinner" />
        <p>{t('loading')}</p>
      </main>
    );
  }

  if (view.locked) return <LockScreen />;
  if (!state.settings.onboardingDone) return <Onboarding />;

  const [first, second] = route.parts;
  let screen;

  if (!first) screen = <HomeScreen />;
  else if (first === 'customers') screen = second ? <CustomerDetailScreen id={second} /> : <CustomersScreen />;
  else if (first === 'suppliers') screen = second ? <CustomerDetailScreen id={second} /> : <CustomersScreen side="supplier" />;
  else if (first === 'entry') screen = second === 'voice' ? <VoiceScreen /> : <EntryScreen kind={second} />;
  else if (first === 'reminders') screen = <RemindersScreen />;
  else if (first === 'reports') screen = <ReportsScreen />;
  else if (first === 'cashbook') screen = <CashBookScreen />;
  else if (first === 'settings') screen = <SettingsScreen section={second} />;
  else if (first === 'statement' && second) screen = <StatementScreen id={second} />;
  else if (first === 'pay' && second) screen = <PayScreen id={second} />;
  else if (first === 'privacy') screen = <PrivacySettings />;
  else if (first === 'guide') screen = <GuideSettings />;
  else if (first === 'invoice') screen = <SettingsScreen section="invoices" />;
  else {
    screen = (
      <div className="screen">
        <div className="empty-state">
          <span className="empty-icon">404</span>
          <h3>{t('customers_no_results')}</h3>
          <div className="empty-action"><Button onClick={() => { window.location.hash = '/'; }}>{t('nav_home')}</Button></div>
        </div>
      </div>
    );
  }

  return <Layout>{screen}</Layout>;
}

export default function App() {
  return (
    <AppProvider>
      <Root />
    </AppProvider>
  );
}

