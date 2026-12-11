import { useState } from 'react';
import { useApp } from '../../state/AppContext';
import { go } from '../../state/router';
import { Button, Card, Pill, Sheet, Switch } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { downloadJson, todayStamp } from '../../lib/download';
import { formatDateTime } from '../../lib/dates';

export function DataSettings() {
  const { state, t, store, setSettings, lang } = useApp();
  const [snapshotsOpen, setSnapshotsOpen] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const [wipeOpen, setWipeOpen] = useState(false);
  const [restoreId, setRestoreId] = useState<string | null>(null);

  const demo = state.customers.some((c) => c.id.startsWith('demo-'));
  const size = new Blob([store.exportStateJson()]).size;

  return (
    <div className="screen settings-screen">
      <SubHeader title={t('settings_data')} />

      <div className="data-stats">
        <div><span>{t('customers_title')}</span><strong>{state.customers.filter((c) => !c.archivedAt).length}</strong></div>
        <div><span>{t('total_entries')}</span><strong>{state.events.length}</strong></div>
        <div><span>{t('settings_data')}</span><strong>{(size / 1024).toFixed(0)} KB</strong></div>
      </div>

      {demo ? (
        <Card className="demo-data-card">
          <div>
            <Pill tone="demo" icon="sparkle">{t('home_demo')}</Pill>
            <strong>{t('settings_demo')}</strong>
            <p>{t('settings_clear_demo_hint')}</p>
          </div>
          <Button variant="secondary" icon="trash" onClick={() => setDemoOpen(true)}>{t('settings_clear_demo')}</Button>
        </Card>
      ) : null}

      <Card className="padded">
        <div className="form-stack">
          <button type="button" className="settings-link flat" onClick={() => setSnapshotsOpen(true)}>
            <span className="settings-icon settings-icon-blue"><Icon name="backup" size={20} /></span>
            <span className="settings-link-main"><strong>{t('backup_local_snapshots')}</strong><small>{state.snapshots.length} · {t('backup_snapshot_now')}</small></span>
            <Icon name="chevronRight" size={18} />
          </button>
          <button type="button" className="settings-link flat" onClick={() => go('/settings/backup')}>
            <span className="settings-icon settings-icon-green"><Icon name="shield" size={20} /></span>
            <span className="settings-link-main"><strong>{t('backup_title')}</strong><small>{t('backup_export')} · {t('backup_import')}</small></span>
            <Icon name="chevronRight" size={18} />
          </button>
          <button type="button" className="settings-link flat" onClick={() => go('/settings/import')}>
            <span className="settings-icon settings-icon-amber"><Icon name="upload" size={20} /></span>
            <span className="settings-link-main"><strong>{t('import_title')}</strong><small>{t('import_csv_hint')}</small></span>
            <Icon name="chevronRight" size={18} />
          </button>
          <Switch
            checked={state.settings.backupReminder}
            onChange={(checked) => void setSettings({ backupReminder: checked })}
            label={t('backup_remind')}
            hint={t('backup_auto')}
          />
          <Button variant="secondary" icon="download" onClick={() => { downloadJson(JSON.parse(store.exportStateJson()), `kanakku-json-${todayStamp()}.json`); store.toast(t('saved')); }}>
            {t('backup_export_data')}
          </Button>
          <Button variant="danger" icon="trash" onClick={() => setWipeOpen(true)}>{t('backup_wipe')}</Button>
          <p className="tiny muted">{t('backup_wipe_hint')}</p>
        </div>
      </Card>

      <Card className="padded">
        <div className="alert-head"><Icon name="info" size={17} /> {t('privacy_local')}</div>
        <p className="body-text">{t('privacy_data_stored')}</p>
        <p className="tiny muted">{t('settings_not_tax')}</p>
      </Card>

      <Sheet
        open={snapshotsOpen}
        onClose={() => setSnapshotsOpen(false)}
        title={t('backup_local_snapshots')}
        footer={<Button icon="backup" full onClick={async () => { await store.saveSnapshot(); store.toast(t('saved')); }}>{t('backup_snapshot_now')}</Button>}
      >
        {state.snapshots.length === 0 ? (
          <p className="padded tiny muted">{t('backup_never')}</p>
        ) : (
          [...state.snapshots]
            .sort((a, b) => b.at.localeCompare(a.at))
            .map((snapshot) => (
              <div key={snapshot.id} className="log-row">
                <span>{formatDateTime(snapshot.at, lang)}</span>
                <span>{(snapshot.size / 1024).toFixed(0)} KB</span>
                <button type="button" className="text-link" onClick={() => setRestoreId(snapshot.id)}>{t('restore')}</button>
              </div>
            ))
        )}
        <p className="tiny muted">{t('backup_switch_phone_hint')}</p>
      </Sheet>

      <Sheet
        open={Boolean(restoreId)}
        onClose={() => setRestoreId(null)}
        title={t('backup_restore_snapshot')}
        size="sm"
        footer={<><Button variant="secondary" onClick={() => setRestoreId(null)}>{t('cancel')}</Button><Button icon="check" onClick={async () => { if (restoreId) await store.restoreSnapshot(restoreId); setRestoreId(null); store.toast(t('backup_restore_ok')); }}>{t('restore')}</Button></>}
      >
        <p className="body-text">{t('backup_restore_warning')}</p>
      </Sheet>

      <Sheet
        open={demoOpen}
        onClose={() => setDemoOpen(false)}
        title={t('settings_clear_demo')}
        size="sm"
        footer={<><Button variant="secondary" onClick={() => setDemoOpen(false)}>{t('cancel')}</Button><Button variant="danger" onClick={async () => { await store.clearDemoData(); setDemoOpen(false); store.toast(t('settings_demo_removed')); }}>{t('delete')}</Button></>}
      >
        <p className="body-text">{t('settings_clear_demo_hint')}</p>
      </Sheet>

      <Sheet
        open={wipeOpen}
        onClose={() => setWipeOpen(false)}
        title={t('backup_wipe')}
        size="sm"
        footer={<><Button variant="secondary" onClick={() => setWipeOpen(false)}>{t('cancel')}</Button><Button variant="danger" onClick={async () => { await store.wipeAll(); setWipeOpen(false); go('/'); }}>{t('backup_wipe_confirm')}</Button></>}
      >
        <p className="body-text">{t('backup_wipe_hint')}</p>
        <Pill tone="danger" icon="alert">{t('confirm_delete')}</Pill>
      </Sheet>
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
