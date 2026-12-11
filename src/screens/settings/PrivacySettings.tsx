import { useApp } from '../../state/AppContext';
import { go } from '../../state/router';
import { Button, Card, Pill, Switch } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { APP_NAME } from '../../config';

export function PrivacySettings() {
  const { state, t, store, setSettings, lang } = useApp();
  const copy = async (value: string) => {
    await navigator.clipboard.writeText(value);
    store.toast(t('copied'));
  };
  const notice = t('privacy_notice_body').replace(/\{shop\}/g, state.settings.shopName || APP_NAME);
  const consent = t('privacy_consent_msg')
    .replace(/\{name\}/g, lang === 'ta' ? 'நண்பரே' : 'friend')
    .replace(/\{shop\}/g, state.settings.shopName || APP_NAME);

  return (
    <div className="screen settings-screen">
      <SubHeader title={t('privacy_title')} />

      <Card className="padded privacy-card">
        <div className="privacy-badge"><Icon name="shield" size={28} /></div>
        <h2>{t('privacy_title')}</h2>
        <p className="body-text">{t('privacy_summary')}</p>
        <div className="privacy-points">
          <Point icon="lock" text={t('privacy_local')} />
          <Point icon="ban" text={t('privacy_no_cross')} />
          <Point icon="users" text={t('privacy_fiduciary').replace(/\{app\}/g, APP_NAME)} />
          <Point icon="check" text={t('privacy_minimum')} />
        </div>
      </Card>

      <Card className="padded">
        <div className="section-head compact"><h2>{t('privacy_notice')}</h2></div>
        <p className="body-text">{notice}</p>
        <Button variant="secondary" icon="copy" onClick={() => void copy(notice)}>{t('share')}</Button>
      </Card>

      <Card className="padded">
        <div className="section-head compact"><h2>{t('privacy_customer_copy')}</h2></div>
        <p className="body-text">{consent}</p>
        <p className="tiny muted">{t('privacy_consent_msg_hint')}</p>
        <Button variant="secondary" icon="copy" onClick={() => void copy(consent)}>{t('privacy_customer_copy')}</Button>
      </Card>

      <Card className="padded">
        <div className="section-head compact"><h2>{t('privacy_export_delete')}</h2></div>
        <p className="body-text">{t('privacy_customer_request')}</p>
        <Button variant="secondary" icon="users" onClick={() => go('/customers')}>{t('customers_title')}</Button>
      </Card>

      <Card className="padded">
        <div className="section-head compact"><h2>{t('settings_security')}</h2></div>
        <Point icon="lock" text={t('privacy_security')} />
        <Point icon="eyeOff" text={t('privacy_abuse')} />
        <Point icon="mic" text={t('privacy_permissions')} />
        <Point icon="info" text={t('privacy_data_stored')} />
      </Card>

      <Card className="padded">
        <Switch
          checked={state.settings.analyticsOptIn}
          onChange={(checked) => void setSettings({ analyticsOptIn: checked })}
          label={t('privacy_analytics')}
          hint={t('privacy_analytics_off')}
          disabled
        />
        <p className="tiny muted">{t('privacy_analytics_list')}</p>
      </Card>

      <Card className="padded">
        <Point icon="book" text={t('privacy_dpdp')} />
        <Point icon="alert" text={t('privacy_not_proof')} />
        <Point icon="info" text={t('privacy_disclaimer')} />
        <p className="tiny muted">{t('privacy_tamil_note')}</p>
        <Pill tone="neutral" icon="check">{APP_NAME}</Pill>
      </Card>

      <Button variant="danger" icon="trash" onClick={() => go('/settings/data')}>{t('privacy_wipe')}</Button>
    </div>
  );
}

function Point({ icon, text }: { icon: Parameters<typeof Icon>[0]['name']; text: string }) {
  return (
    <div className="privacy-point">
      <span className="privacy-point-icon"><Icon name={icon} size={17} /></span>
      <p>{text}</p>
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
