import { useState } from 'react';
import { useApp } from '../state/AppContext';
import { Button, Input } from '../components/ui';
import { Icon } from '../components/Icon';
import { APP_NAME } from '../config';

export function LockScreen() {
  const { state, t, store, lang } = useApp();
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  const unlock = async () => {
    if (!pin) return;
    setBusy(true);
    setError(false);
    try {
      const ok = await store.unlock(pin);
      if (!ok) {
        setError(true);
        setPin('');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="lock-screen" lang={lang}>
      <div className="lock-card">
        <span className="brand-mark lock-mark">க</span>
        <h1>{state.settings.shopName || APP_NAME}</h1>
        <p>{t('lock_title')}</p>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void unlock();
          }}
        >
          <Input
            className="pin-input"
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            autoFocus
            maxLength={8}
            value={pin}
            onChange={(e) => { setPin(e.target.value.replace(/\D/g, '')); setError(false); }}
            placeholder={t('lock_enter_pin')}
            aria-label={t('lock_enter_pin')}
          />
          {error ? <p className="pin-error">{t('lock_wrong')}</p> : null}
          <Button type="submit" size="lg" full icon="unlock" loading={busy} disabled={!pin}>{t('lock_unlock')}</Button>
        </form>

        <div className="lock-hint">
          <Icon name="lock" size={16} />
          <span>{t('lock_forgot')}</span>
        </div>
      </div>
    </main>
  );
}
