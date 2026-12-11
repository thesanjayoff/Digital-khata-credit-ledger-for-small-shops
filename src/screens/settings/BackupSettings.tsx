import { useRef, useState } from 'react';
import { useApp } from '../../state/AppContext';
import { go } from '../../state/router';
import { Button, Card, Field, Input, Pill, Switch } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { downloadJson, todayStamp } from '../../lib/download';
import { formatDateTime } from '../../lib/dates';
import type { BackupEnvelope } from '../../lib/crypto';

export function BackupSettings() {
  const { state, t, store, setSettings, lang } = useApp();
  const [passphrase, setPassphrase] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [restorePass, setRestorePass] = useState('');
  const [pending, setPending] = useState<BackupEnvelope | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const create = async () => {
    if (passphrase.length < 8) {
      setError(t('backup_passphrase_hint'));
      return;
    }
    if (passphrase !== confirm) {
      setError(t('backup_mismatch'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const envelope = await store.createBackup(passphrase);
      downloadJson(envelope, `kanakku-backup-${todayStamp()}.json`);
      store.toast(t('backup_done'));
      setPassphrase('');
      setConfirm('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const pickFile = async (file: File) => {
    setError('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupEnvelope;
      if (!parsed || typeof parsed !== 'object' || !('payload' in parsed)) throw new Error('invalid');
      setPending(parsed);
    } catch {
      setError(t('import_invalid'));
    }
  };

  return (
    <div className="screen settings-screen">
      <SubHeader title={t('backup_title')} />

      <Card className="padded backup-hero">
        <div className="backup-icon"><Icon name="shield" size={32} /></div>
        <div>
          <h2>{t('backup_export')}</h2>
          <p>{t('backup_switch_phone_hint')}</p>
        </div>
      </Card>

      <Card className="padded">
        <div className="form-stack">
          <Field label={t('backup_passphrase')} htmlFor="backup-pass" hint={t('backup_passphrase_hint')} error={error}>
            <Input id="backup-pass" type="password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} autoComplete="new-password" />
          </Field>
          <Field label={t('backup_confirm_pass')} htmlFor="backup-confirm">
            <Input id="backup-confirm" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
          </Field>
          <Button icon="download" loading={busy} onClick={() => void create()}>{t('backup_export')}</Button>
          <p className="tiny muted">{t('backup_wrong_pass')}</p>
        </div>
      </Card>

      <Card className="padded">
        <div className="section-head compact">
          <h2>{t('backup_import')}</h2>
          {pending ? <Pill tone="info" icon="check">{t('backup_import')}</Pill> : null}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void pickFile(file);
            e.target.value = '';
          }}
        />
        <Button variant="secondary" icon="upload" onClick={() => fileRef.current?.click()}>{t('import_select_file')}</Button>
        {pending ? (
          <div className="form-stack" style={{ marginTop: 14 }}>
            <Field label={t('backup_passphrase')} htmlFor="restore-pass">
              <Input id="restore-pass" type="password" value={restorePass} onChange={(e) => setRestorePass(e.target.value)} />
            </Field>
            <Button
              variant="primary"
              icon="upload"
              onClick={async () => {
                setBusy(true);
                try {
                  await store.restoreBackup(pending, restorePass);
                  store.toast(t('backup_restore_ok'));
                  setPending(null);
                  setRestorePass('');
                  go('/');
                } catch {
                  setError(t('backup_wrong_pass'));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {t('backup_import')}
            </Button>
            <p className="tiny muted">{t('backup_restore_warning')}</p>
          </div>
        ) : null}
      </Card>

      <Card className="padded">
        <div className="setting-line"><span>{t('backup_last')}</span><strong>{state.settings.lastBackupAt ? formatDateTime(state.settings.lastBackupAt, lang) : t('backup_never')}</strong></div>
        <Switch
          checked={state.settings.backupReminder}
          onChange={(checked) => void setSettings({ backupReminder: checked })}
          label={t('backup_remind')}
          hint={t('backup_auto')}
        />
        <div className="form-stack" style={{ marginTop: 12 }}>
          <Button variant="secondary" icon="backup" onClick={() => go('/settings/data')}>{t('backup_local_snapshots')}</Button>
        </div>
      </Card>

      <Card className="padded warn-card">
        <div className="alert-head"><Icon name="alert" size={17} /> {t('backup_wipe')}</div>
        <p className="tiny muted">{t('backup_wipe_hint')}</p>
        <Button variant="danger" icon="trash" onClick={() => go('/settings/data')}>{t('backup_wipe')}</Button>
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
