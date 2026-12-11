import { useMemo } from 'react';
import { useApp } from '../state/AppContext';
import { go } from '../state/router';
import { Button, Card, Pill, Section, Bars, EmptyState, IconButton } from '../components/ui';
import { Icon } from '../components/Icon';
import { ActivityRow, CustomerRow } from '../components/Rows';
import { agingReport, expectedCollections, healthOverdueShare, outstandingSummary } from '../lib/reporting';
import { reminderCandidates } from '../lib/reminders';
import { isFinancialEvent } from '../lib/ledger';
import { todayISODate } from '../lib/dates';
import { displayName, sortByRecent } from '../lib/display';

export function HomeScreen() {
  const { state, t, fmt, lang, store, setSettings, canAddEntries, view } = useApp();
  const summary = useMemo(() => outstandingSummary(state), [state]);
  const aging = useMemo(() => agingReport(state), [state]);
  const health = useMemo(() => healthOverdueShare(state), [state]);
  const expected = useMemo(() => expectedCollections(state), [state]);
  const candidates = useMemo(() => reminderCandidates(state).filter((c) => c.eligible), [state]);
  const promisesToday = useMemo(
    () => state.promises.filter((p) => p.status === 'open' && p.date === todayISODate()),
    [state.promises]
  );
  const recent = useMemo(
    () => [...state.events].sort(sortByRecent).slice(0, 6),
    [state.events]
  );
  const customerById = useMemo(() => new Map(state.customers.map((c) => [c.id, c])), [state.customers]);

  const today = todayISODate();
  let creditToday = 0;
  let receivedToday = 0;
  for (const event of state.events) {
    if (!isFinancialEvent(event) || event.occurredAt.slice(0, 10) !== today) continue;
    if (event.kind === 'credit') creditToday += event.amountPaise;
    if (event.kind === 'payment') receivedToday += event.amountPaise;
  }

  const demo = state.customers.some((c) => c.id.startsWith('demo-'));
  const lastBackup = state.settings.lastBackupAt;
  const backupDue = state.settings.backupReminder && (!lastBackup || Date.now() - Date.parse(lastBackup) > 7 * 86_400_000);

  return (
    <div className="screen home-screen">
      <div className="home-heading">
        <div>
          <p className="eyebrow">{t('home_greeting')}, {state.settings.ownerName || state.settings.shopName}</p>
          <h1>{t('home_to_receive')}</h1>
        </div>
        <div className="heading-actions">
          <IconButton label={t('home_quick_voice')} icon="mic" variant="soft" onClick={() => go('/entry/voice')} />
          <IconButton label={t('search')} icon="search" variant="soft" onClick={() => go('/customers')} />
        </div>
      </div>

      <section className="hero-balance">
        <div className="hero-main">
          <span className="hero-label">{t('total_outstanding')}</span>
          <strong className="hero-amount">{fmt(summary.duesPaise)}</strong>
          <span className="hero-sub">
            {t('home_overdue_count', { count: summary.customersWithDues })} · {t('home_to_pay')}: {fmt(summary.supplierPayablePaise)}
          </span>
        </div>
        <div className="hero-side">
          <div className="hero-chip">
            <span>{t('credit_today')}</span>
            <strong>{fmt(creditToday)}</strong>
          </div>
          <div className="hero-chip">
            <span>{t('received_today')}</span>
            <strong>{fmt(receivedToday)}</strong>
          </div>
        </div>
        <div className="hero-actions">
          <Button variant="primary" icon="arrowUp" onClick={() => go('/entry/credit')} disabled={!canAddEntries}>
            {t('home_quick_credit')}
          </Button>
          <Button variant="secondary" icon="arrowDown" onClick={() => go('/entry/payment')} disabled={!canAddEntries}>
            {t('home_quick_payment')}
          </Button>
        </div>
      </section>

      {demo ? (
        <button type="button" className="demo-banner" onClick={() => go('/settings/data')}>
          <Icon name="sparkle" size={20} />
          <span>
            <strong>{t('home_demo')}</strong>
            <small>{t('onboard_demo')}</small>
          </span>
          <Icon name="chevronRight" size={18} />
        </button>
      ) : null}

      {backupDue ? (
        <button type="button" className="notice-banner" onClick={() => go('/settings/backup')}>
          <Icon name="backup" size={20} />
          <span>
            <strong>{t('backup_remind')}</strong>
            <small>{lastBackup ? t('backup_last', { date: new Date(lastBackup).toLocaleDateString() }) : t('backup_never')}</small>
          </span>
          <Icon name="chevronRight" size={18} />
        </button>
      ) : null}

      <div className="stat-grid">
        <button type="button" className="stat-card" onClick={() => go('/customers')}>
          <span className="stat-icon stat-green"><Icon name="users" size={20} /></span>
          <span className="stat-value">{summary.customersWithDues}</span>
          <span className="stat-label">{t('home_overdue_count', { count: summary.customersWithDues })}</span>
        </button>
        <button type="button" className="stat-card" onClick={() => go('/reports')}>
          <span className="stat-icon stat-amber"><Icon name="trend" size={20} /></span>
          <span className="stat-value">{fmt(expected.totalPaise)}</span>
          <span className="stat-label">{t('reports_expected')}</span>
        </button>
        <button type="button" className="stat-card" onClick={() => go('/suppliers')}>
          <span className="stat-icon stat-blue"><Icon name="truck" size={20} /></span>
          <span className="stat-value">{fmt(summary.supplierPayablePaise)}</span>
          <span className="stat-label">{t('home_to_pay')}</span>
        </button>
        <button type="button" className="stat-card" onClick={() => go('/reports')}>
          <span className="stat-icon stat-red"><Icon name="alert" size={20} /></span>
          <span className="stat-value">{health.pct}%</span>
          <span className="stat-label">{t('reports_overdue_60')}</span>
        </button>
      </div>

      <div className="home-grid">
        <Section
          title={t('home_today_reminders')}
          action={
            <button type="button" className="text-link" onClick={() => go('/reminders')}>
              {t('home_view_all')} <Icon name="chevronRight" size={15} />
            </button>
          }
          className="home-reminders"
        >
          <Card className="list-card">
            {candidates.length === 0 && promisesToday.length === 0 ? (
              <div className="padded-inline">
                <EmptyState icon="bell" title={t('home_no_reminders')} body={t('reminders_list_hint')} />
              </div>
            ) : (
              <>
                {promisesToday.map((promise) => {
                  const customer = customerById.get(promise.counterpartyId);
                  return (
                    <button
                      key={promise.id}
                      type="button"
                      className="row reminder-row"
                      onClick={() => go(`/customers/${promise.counterpartyId}`)}
                    >
                      <span className="reminder-badge"><Icon name="calendar" size={18} /></span>
                      <span className="row-main">
                        <span className="row-title">{displayName(customer, lang)}</span>
                        <span className="row-sub">{t('reminders_promise')} · {promise.note || t('promise')}</span>
                      </span>
                      <span className="row-end">
                        <strong>{promise.amountPaise ? fmt(promise.amountPaise) : '—'}</strong>
                        <small>{t('today')}</small>
                      </span>
                    </button>
                  );
                })}
                {candidates.slice(0, 4).map((candidate) => (
                  <button
                    key={candidate.customer.id}
                    type="button"
                    className="row reminder-row"
                    onClick={() => go('/reminders')}
                  >
                    <span className="reminder-badge"><Icon name="bell" size={18} /></span>
                    <span className="row-main">
                      <span className="row-title">{displayName(candidate.customer, lang)}</span>
                      <span className="row-sub">
                        {t('reminders_due')} · {candidate.oldestDueDays} {t('days')}
                        {candidate.promiseBroken ? ` · ${t('reminders_promise_broken')}` : ''}
                      </span>
                    </span>
                    <span className="row-end">
                      <strong className="amount-due">{fmt(candidate.balancePaise)}</strong>
                      <small>{t('home_reminder_count', { count: candidates.length })}</small>
                    </span>
                  </button>
                ))}
              </>
            )}
          </Card>
        </Section>

        <Section title={t('home_aging')} action={<button type="button" className="text-link" onClick={() => go('/reports')}>{t('home_view_all')} <Icon name="chevronRight" size={15} /></button>}>
          <Card className="padded">
            <Bars
              items={[
                { label: t('reports_0_30'), value: aging.current },
                { label: t('reports_31_60'), value: aging.days31to60, tone: 'amber' },
                { label: t('reports_61_90'), value: aging.days61to90, tone: 'amber' },
                { label: t('reports_90_plus'), value: aging.over90, tone: 'red' }
              ]}
            />
            <div className="aging-foot">
              <span>{t('home_health')}: {health.pct}%</span>
              <button type="button" className="text-link" onClick={() => go('/reports')}>{t('details')}</button>
            </div>
          </Card>
        </Section>
      </div>

      <Section
        title={t('home_recent')}
        action={
          <button type="button" className="text-link" onClick={() => go('/customers')}>
            {t('home_view_all')} <Icon name="chevronRight" size={15} />
          </button>
        }
      >
        <Card className="list-card">
          {recent.length === 0 ? (
            <div className="padded-inline">
              <EmptyState
                icon="book"
                title={t('home_no_activity')}
                action={
                  canAddEntries ? (
                    <Button icon="plus" onClick={() => go('/entry/credit')}>
                      {t('home_quick_credit')}
                    </Button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            recent.map((event) => (
              <ActivityRow key={event.id} event={event} customer={customerById.get(event.counterpartyId)} showDate />
            ))
          )}
        </Card>
      </Section>

      {state.customers.filter((c) => c.side === 'customer' && !c.archivedAt).length > 0 ? (
        <Section title={t('reports_top_debtors')} action={<button type="button" className="text-link" onClick={() => go('/reports')}>{t('home_view_all')} <Icon name="chevronRight" size={15} /></button>}>
          <Card className="list-card">
            {[...state.customers]
              .filter((c) => c.side === 'customer' && !c.archivedAt)
              .map((customer) => ({ customer, balance: store.balanceOf(customer.id) }))
              .filter((row) => row.balance > 0)
              .sort((a, b) => b.balance - a.balance)
              .slice(0, 4)
              .map((row) => <CustomerRow key={row.customer.id} customer={row.customer} />)}
          </Card>
        </Section>
      ) : null}

      {state.settings.onboardingDone ? null : (
        <button type="button" className="notice-banner" onClick={() => void setSettings({ onboardingDone: true })}>
          <Icon name="info" size={20} />
          <span>{t('onboard_terms')}</span>
        </button>
      )}
      {view.online ? null : <Pill tone="warn" icon="wifiOff">{t('toast_offline')}</Pill>}
    </div>
  );
}
