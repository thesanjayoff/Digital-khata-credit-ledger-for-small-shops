import { useState } from 'react';
import { useApp } from '../../state/AppContext';
import { go } from '../../state/router';
import { Button, Card, Field, Input, Pill } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { displayName } from '../../lib/display';
import { formatDateTime } from '../../lib/dates';
import { randomId } from '../../lib/ids';

export function SyncSettings() {
  const { state, t, store, setSettings, canManage, lang } = useApp();
  const [url, setUrl] = useState(state.settings.syncUrl);
  const [shopId, setShopId] = useState(state.settings.syncShopId);
  const [token, setToken] = useState(state.settings.syncAuthToken);
  const [statementUrl, setStatementUrl] = useState(state.settings.statementPublicUrl ?? '');
  const [status, setStatus] = useState<'idle' | 'testing' | 'ok' | 'error'>('idle');
  const [testing, setTesting] = useState(false);
  const conflicts = state.conflicts.filter((c) => !c.resolvedAt);

  const test = async () => {
    setTesting(true);
    setStatus('testing');
    try {
      const base = url.replace(/\/+$/, '');
      const response = await fetch(`${base}/health`, { headers: token ? { Authorization: `Bearer ${token}` } : undefined });
      setStatus(response.ok ? 'ok' : 'error');
    } catch {
      setStatus('error');
    } finally {
      setTesting(false);
    }
  };

  const save = async () => {
    await setSettings({
      syncUrl: url.trim().replace(/\/+$/, ''),
      syncShopId: shopId.trim(),
      syncAuthToken: token.trim(),
      statementPublicUrl: statementUrl.trim() || undefined
    });
    store.toast(t('saved'));
  };

  return (
    <div className="screen settings-screen">
      <SubHeader title={t('sync_title')} />

      <Card className="padded">
        <div className="section-head compact">
          <h2>{t('sync_server')}</h2>
          <Pill tone={status === 'ok' ? 'ok' : status === 'error' ? 'danger' : 'neutral'} icon={status === 'ok' ? 'wifi' : status === 'error' ? 'wifiOff' : 'cloud'}>
            {status === 'ok' ? t('sync_status_ok') : status === 'error' ? t('sync_status_error') : state.settings.lastSyncAt ? t('sync_last', { date: formatDateTime(state.settings.lastSyncAt, lang) }) : t('sync_never')}
          </Pill>
        </div>
        <div className="form-stack">
          <Field label={t('sync_server')} htmlFor="sync-url" hint={t('sync_no_server')}>
            <Input id="sync-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://khata.example.com" disabled={!canManage} />
          </Field>
          <div className="two-col">
            <Field label={t('sync_shop_id')} htmlFor="sync-shop">
              <Input id="sync-shop" value={shopId} onChange={(e) => setShopId(e.target.value)} placeholder="shop-123" disabled={!canManage} />
            </Field>
            <Field label={t('sync_token')} htmlFor="sync-token">
              <Input id="sync-token" type="password" value={token} onChange={(e) => setToken(e.target.value)} disabled={!canManage} />
            </Field>
          </div>
          <Field label={t('sync_statement_server')} htmlFor="statement-url" optional>
            <Input id="statement-url" value={statementUrl} onChange={(e) => setStatementUrl(e.target.value)} placeholder="https://khata.example.com" disabled={!canManage} />
          </Field>
          <div className="action-row">
            <Button icon="check" onClick={() => void save()} disabled={!canManage}>{t('save')}</Button>
            <Button variant="secondary" icon="wifi" loading={testing} onClick={() => void test()} disabled={!url}>{t('sync_connect')}</Button>
            <Button variant="ghost" icon="cloud" disabled title={t('sync_no_server')}>{t('sync_now')}</Button>
          </div>
          <p className="tiny muted">{t('sync_multi')}</p>
          <p className="tiny muted">{t('sync_e2e')}</p>
        </div>
      </Card>

      <Card className="padded">
        <div className="section-head compact">
          <h2>{t('sync_conflicts')}</h2>
          <Pill tone={conflicts.length ? 'warn' : 'ok'}>{conflicts.length}</Pill>
        </div>
        {conflicts.length === 0 ? (
          <p className="tiny muted">{t('sync_conflict_hint')}</p>
        ) : (
          conflicts.map((conflict) => (
            <div key={conflict.id} className="conflict-row">
              <p>{t('conflict_body')} · {displayName(conflict.local, lang)}</p>
              <div className="two-col">
                <Button variant="secondary" size="sm" onClick={() => void store.resolveConflict(conflict.id, 'local')}>{t('sync_keep_local')}</Button>
                <Button variant="secondary" size="sm" onClick={() => void store.resolveConflict(conflict.id, 'remote')}>{t('sync_keep_remote')}</Button>
              </div>
            </div>
          ))
        )}
      </Card>

      <Card className="padded">
        <div className="section-head compact"><h2>{t('sync_roles')}</h2></div>
        <div className="role-row"><Pill tone="info">{t('sync_role_owner')}</Pill><span className="tiny muted">{t('sync_role_hint')}</span></div>
        <div className="role-row"><Pill tone="warn">{t('sync_role_staff')}</Pill><span className="tiny muted">{t('settings_staff_locked')}</span></div>
        <div className="role-row"><Pill tone="neutral">{t('sync_role_accountant')}</Pill><span className="tiny muted">{t('settings_readonly')}</span></div>
        <p className="tiny muted">{t('sync_roles_note')}</p>
      </Card>

      <Card className="padded">
        <div className="section-head compact"><h2>{t('sync_api')}</h2></div>
        <p className="tiny muted">{t('sync_api_hint')}</p>
        <Field label="POS API key" htmlFor="pos-key">
          <Input id="pos-key" readOnly value={state.settings.posApiKey ?? ''} placeholder="—" />
        </Field>
        <div className="action-row">
          <Button
            variant="secondary"
            icon="sparkle"
            onClick={async () => {
              const key = `pos_${randomId('k').replace(/[^a-zA-Z0-9]/g, '')}`;
              await setSettings({ posApiKey: key });
              store.toast(t('saved'));
            }}
            disabled={!canManage}
          >
            {t('add')}
          </Button>
          {state.settings.posApiKey ? (
            <Button variant="ghost" icon="copy" onClick={async () => { await navigator.clipboard.writeText(state.settings.posApiKey ?? ''); store.toast(t('copied')); }}>{t('copy')}</Button>
          ) : null}
        </div>
        <p className="tiny muted">{t('sync_webhook')} · {t('copy')}</p>
      </Card>

      <div className="form-stack">
        <Button variant="secondary" icon="book" onClick={() => go('/settings/guide')}>{t('sync_no_server')}</Button>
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
