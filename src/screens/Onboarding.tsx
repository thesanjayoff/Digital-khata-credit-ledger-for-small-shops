import { useState } from 'react';
import { useApp } from '../state/AppContext';
import { go } from '../state/router';
import { Button, Card, Field, Input, Pill } from '../components/ui';
import { Icon } from '../components/Icon';
import { APP_NAME } from '../config';
import { isValidUpiId } from '../lib/upi';

export function Onboarding() {
  const { state, t, setSettings, setLang, lang } = useApp();
  const [step, setStep] = useState(0);
  const [shopName, setShopName] = useState(state.settings.shopName);
  const [ownerName, setOwnerName] = useState(state.settings.ownerName);
  const [phone, setPhone] = useState(state.settings.phone);
  const [upiId, setUpiId] = useState(state.settings.upiId);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const finish = async (skip = false) => {
    if (!skip) {
      if (!shopName.trim() || !ownerName.trim()) {
        setError(t('required'));
        return;
      }
      if (upiId.trim() && !isValidUpiId(upiId)) {
        setError(t('upi_invalid_id'));
        return;
      }
    }
    setSaving(true);
    try {
      await setSettings({
        onboardingDone: true,
        shopName: skip ? state.settings.shopName : shopName.trim(),
        shopNameTa: skip ? state.settings.shopNameTa : shopName.trim(),
        ownerName: skip ? state.settings.ownerName : ownerName.trim(),
        phone: skip ? state.settings.phone : phone.trim(),
        upiId: skip ? state.settings.upiId : upiId.trim(),
        upiName: skip ? state.settings.upiName : (shopName.trim() || state.settings.upiName)
      });
      go('/');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="onboarding">
      <div className="onboarding-top">
        <span className="brand-mark large">க</span>
        <button type="button" className="text-link" onClick={() => void finish(true)}>{t('onboard_skip')}</button>
      </div>

      {step === 0 ? (
        <div className="onboarding-step">
          <div className="onboarding-hero">
            <span className="onboarding-badge"><Icon name="book" size={34} /></span>
            <h1>{t('onboard_welcome').replace(/\{app\}/g, APP_NAME)}</h1>
            <p>{t('onboard_intro')}</p>
          </div>

          <Card className="padded">
            <h2>{t('onboard_language_q')}</h2>
            <div className="language-cards">
              <button type="button" className={`language-card ${lang === 'ta' ? 'language-card-active' : ''}`} onClick={() => setLang('ta')}>
                <strong>தமிழ்</strong>
                <span>Tamil</span>
                {lang === 'ta' ? <Icon name="check" size={18} /> : null}
              </button>
              <button type="button" className={`language-card ${lang === 'en' ? 'language-card-active' : ''}`} onClick={() => setLang('en')}>
                <strong>English</strong>
                <span>English</span>
                {lang === 'en' ? <Icon name="check" size={18} /> : null}
              </button>
            </div>
          </Card>

          <Card className="padded onboarding-demo">
            <Pill tone="demo" icon="sparkle">{t('home_demo')}</Pill>
            <p>{t('onboard_demo')}</p>
          </Card>

          <Button size="lg" full onClick={() => setStep(1)}>{t('next')}</Button>
          <p className="tiny muted centered">{t('privacy_local')}</p>
        </div>
      ) : (
        <div className="onboarding-step">
          <button type="button" className="icon-btn icon-btn-ghost icon-btn-md" onClick={() => setStep(0)} aria-label={t('back')}>
            <Icon name="chevronLeft" size={24} />
          </button>
          <div className="onboarding-hero compact">
            <h1>{t('onboard_shop_q')}</h1>
            <p>{t('onboard_intro')}</p>
          </div>

          <Card className="padded">
            <div className="form-stack">
              <Field label={t('onboard_shop_name')} htmlFor="onboard-shop">
                <Input id="onboard-shop" value={shopName} onChange={(e) => setShopName(e.target.value)} autoFocus />
              </Field>
              <Field label={t('onboard_owner_name')} htmlFor="onboard-owner">
                <Input id="onboard-owner" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} />
              </Field>
              <Field label={t('onboard_phone')} htmlFor="onboard-phone" optional>
                <Input id="onboard-phone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </Field>
              <Field label={t('onboard_upi')} htmlFor="onboard-upi" hint={t('onboard_upi_hint')} optional error={error}>
                <Input id="onboard-upi" value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="shop@okhdfcbank" />
              </Field>
            </div>
          </Card>

          <div className="inline-alert inline-alert-warn"><Icon name="alert" size={17} /> {t('onboard_terms')}</div>

          <Button size="lg" full icon="check" loading={saving} onClick={() => void finish()}>{t('onboard_start')}</Button>
        </div>
      )}
    </main>
  );
}
