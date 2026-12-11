import { useApp } from '../../state/AppContext';
import { go } from '../../state/router';
import { Button, Card, Pill } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { APP_NAME } from '../../config';

export function GuideSettings() {
  const { t } = useApp();

  return (
    <div className="screen settings-screen">
      <SubHeader title={t('settings_guide')} />

      <Card className="padded guide-hero">
        <div className="guide-hero-icon"><Icon name="book" size={32} /></div>
        <h2>{t('settings_guide')}</h2>
        <p className="body-text">{t('onboard_intro')}</p>
        <div className="action-row">
          <Button variant="secondary" icon="plus" onClick={() => go('/entry/credit')}>{t('entry_new_credit')}</Button>
          <Button variant="ghost" icon="users" onClick={() => go('/customers')}>{t('customers_title')}</Button>
        </div>
      </Card>

      <div className="guide-steps">
        <Step number="1" title={t('onboard_step1_title')} body={t('onboard_step1_body')} icon="plus" />
        <Step number="2" title={t('onboard_step2_title')} body={t('onboard_step2_body')} icon="home" />
        <Step number="3" title={t('onboard_step3_title')} body={t('onboard_step3_body')} icon="share" />
      </div>

      <Card className="padded">
        <div className="section-head compact"><h2>{t('guide_collection_title')}</h2></div>
        <p className="body-text guide-body">{t('guide_collection_body')}</p>
        <p className="tiny muted">{t('guide_collection_note')}</p>
      </Card>

      <Card className="padded">
        <div className="section-head compact"><h2>{t('entry_voice')}</h2></div>
        <p className="body-text">{t('voice_hint')}</p>
        <div className="voice-guide">
          <code>{t('voice_examples')}</code>
        </div>
        <Button variant="secondary" icon="mic" onClick={() => go('/entry/voice')}>{t('entry_voice')}</Button>
      </Card>

      <Card className="padded">
        <div className="section-head compact"><h2>{t('reminders_title')}</h2></div>
        <p className="body-text">{t('reminders_list_hint')}</p>
        <div className="action-row">
          <Button variant="secondary" icon="bell" onClick={() => go('/reminders')}>{t('reminders_title')}</Button>
          <Button variant="ghost" icon="settings" onClick={() => go('/settings')}>{t('settings')}</Button>
        </div>
      </Card>

      <Card className="padded">
        <div className="section-head compact"><h2>{t('settings_about')}</h2></div>
        <p className="body-text">{t('settings_about_body').replace(/\{app\}/g, APP_NAME)}</p>
        <p className="body-text">{t('privacy_disclaimer')}</p>
        <div className="guide-links">
          <button type="button" className="text-link" onClick={() => go('/privacy')}>{t('privacy_title')}</button>
          <button type="button" className="text-link" onClick={() => go('/settings/privacy')}>{t('privacy_notice')}</button>
          <button type="button" className="text-link" onClick={() => go('/settings/backup')}>{t('backup_title')}</button>
        </div>
        <Pill tone="ok" icon="check">{t('privacy_local')}</Pill>
      </Card>
    </div>
  );
}

function Step({ number, title, body, icon }: { number: string; title: string; body: string; icon: Parameters<typeof Icon>[0]['name'] }) {
  return (
    <div className="guide-step">
      <div className="guide-step-num">{number}</div>
      <div className="guide-step-icon"><Icon name={icon} size={20} /></div>
      <div>
        <h3>{title}</h3>
        <p>{body}</p>
      </div>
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

