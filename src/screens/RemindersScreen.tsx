import { useMemo, useState } from 'react';
import { useApp } from '../state/AppContext';
import { go, useRoute } from '../state/router';
import { Avatar, Button, Card, EmptyState, Field, Input, Pill, Section, Segmented, Select, Sheet, Switch, Textarea } from '../components/ui';
import { Icon } from '../components/Icon';
import {
  buildReminderMessage,
  canMessageNow,
  containsUnsafeLanguage,
  DEFAULT_TEMPLATES,
  reminderCandidates,
  smsLink,
  telLink,
  whatsappLink,
  type ReminderCandidate
} from '../lib/reminders';
import { buildUpiUri, isValidUpiId } from '../lib/upi';
import { displayName, relativeTime } from '../lib/display';
import { formatDate } from '../lib/dates';
import type { MessageTone, ReminderRule } from '../lib/types';
import { randomId } from '../lib/ids';

const TONES: MessageTone[] = ['friendly', 'neutral', 'firm'];

export function RemindersScreen() {
  const { state, t, lang, fmt, store } = useApp();
  const route = useRoute();
  const focusId = route.query.get('customer');
  const [tone, setTone] = useState<MessageTone>('friendly');
  const [selected, setSelected] = useState<ReminderCandidate | null>(null);
  const [msgLang, setMsgLang] = useState<'ta' | 'en'>(lang);
  const [ruleOpen, setRuleOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showBlocked, setShowBlocked] = useState(false);
  const [logOpen, setLogOpen] = useState(false);

  const now = canMessageNow(state.settings);
  const candidates = useMemo(() => reminderCandidates(state), [state]);
  const focused = focusId ? candidates.filter((c) => c.customer.id === focusId) : [];
  const eligible = candidates.filter((c) => c.eligible);
  const blocked = candidates.filter((c) => !c.eligible && c.balancePaise > 0);
  const shown = focusId ? focused : showBlocked ? blocked : eligible;

  const messageFor = (candidate: ReminderCandidate) => {
    let upiUri: string | undefined;
    if (isValidUpiId(state.settings.upiId) && candidate.balancePaise > 0) {
      try {
        upiUri = buildUpiUri({
          pa: state.settings.upiId.trim(),
          pn: state.settings.upiName || state.settings.shopName,
          amPaise: candidate.balancePaise,
          tn: `Khata ${displayName(candidate.customer, 'en')}`
        });
      } catch {
        upiUri = undefined;
      }
    }
    return buildReminderMessage({
      customer: candidate.customer,
      balancePaise: candidate.balancePaise,
      settings: state.settings,
      tone,
      language: msgLang,
      upiUri
    });
  };

  const openReminder = (candidate: ReminderCandidate) => {
    setMsgLang(candidate.customer.preferredLang || lang);
    setSelected(candidate);
  };

  const logSend = async (candidate: ReminderCandidate, channel: 'whatsapp' | 'sms' | 'call') => {
    await store.recordReminder({
      counterpartyId: candidate.customer.id,
      channel,
      templateId: `template_${tone}`,
      tone,
      language: msgLang
    });
    store.toast(t('reminders_sent'));
  };

  const sendWhatsapp = (candidate: ReminderCandidate) => {
    const message = messageFor(candidate);
    window.open(whatsappLink(candidate.customer.phone, message), '_blank', 'noopener');
    void logSend(candidate, 'whatsapp');
    setSelected(null);
  };

  return (
    <div className="screen reminders-screen">
      <header className="screen-head">
        <div>
          <h1>{t('reminders_title')}</h1>
          <p className="subtitle">{t('reminders_list_hint')}</p>
        </div>
        <Button icon="plus" onClick={() => setRuleOpen(true)}>{t('reminders_add_rule')}</Button>
      </header>

      {!now.ok ? (
        <div className={`inline-alert ${now.reason === 'global_off' ? 'inline-alert-warn' : 'inline-alert-info'}`}>
          <Icon name={now.reason === 'quiet' ? 'clock' : now.reason === 'festival' ? 'calendar' : 'bell'} size={18} />
          <span>
            <strong>{now.reason === 'quiet' ? t('reminders_quiet_now') : now.reason === 'festival' ? `${t('reminders_festivals')}: ${now.festival}` : t('reminders_auto_off')}</strong>
            <small>{now.reason === 'quiet' ? `${state.settings.quietStart}–${state.settings.quietEnd}` : t('reminders_auto_warning')}</small>
          </span>
          <button type="button" className="text-link" onClick={() => setSettingsOpen(true)}>{t('settings')}</button>
        </div>
      ) : null}

      <div className="reminder-toolbar">
        <Segmented
          options={[
            { value: 'ready', label: `${t('reminders_today')} (${eligible.length})` },
            { value: 'blocked', label: `${t('reminders_optout')} (${blocked.length})` }
          ]}
          value={showBlocked ? 'blocked' : 'ready'}
          onChange={(value) => { setShowBlocked(value === 'blocked'); }}
        />
        <button type="button" className="text-link" onClick={() => setLogOpen(true)}>
          <Icon name="list" size={16} /> {t('reminders_log')}
        </button>
      </div>

      {focusId ? (
        <div className="focus-banner">
          <span>{t('reminders_select_customer')}: {displayName(state.customers.find((c) => c.id === focusId), lang)}</span>
          <button type="button" className="text-link" onClick={() => go('/reminders')}>{t('clear')}</button>
        </div>
      ) : null}

      {shown.length === 0 ? (
        <EmptyState
          icon={showBlocked ? 'bell' : 'check'}
          title={showBlocked ? t('reminders_optout') : t('reminders_empty')}
          body={showBlocked ? t('reminders_optout') : t('home_no_reminders')}
        />
      ) : (
        <Card className="list-card reminder-list">
          {shown.map((candidate) => (
            <div key={candidate.customer.id} className="reminder-item">
              <button type="button" className="reminder-main" onClick={() => openReminder(candidate)}>
                <Avatar name={displayName(candidate.customer, lang)} />
                <span className="row-main">
                  <span className="row-title">{displayName(candidate.customer, lang)}</span>
                  <span className="row-sub">
                    {candidate.balancePaise > 0 ? `${t('reminders_due')} · ${candidate.oldestDueDays} ${t('days')}` : t('settled')}
                  </span>
                  {candidate.blockedReason ? (
                    <span className="row-tags">
                      <Pill tone={candidate.blockedReason === 'promise' ? 'info' : 'warn'}>
                        {candidate.blockedReason === 'optout' ? t('reminders_optout') : candidate.blockedReason === 'promise' ? t('reminders_promise_pause') : candidate.blockedReason === 'recent' ? t('reminders_recently') : t('reminders_auto_off')}
                      </Pill>
                    </span>
                  ) : null}
                </span>
                <span className="row-end">
                  <strong className={candidate.balancePaise > 0 ? 'amount-due' : 'amount-advance'}>{fmt(Math.abs(candidate.balancePaise))}</strong>
                  {candidate.promise ? <small>{t('promise')}: {formatDate(candidate.promise.date + 'T12:00:00', lang)}</small> : null}
                </span>
              </button>
              <div className="reminder-actions">
                <button type="button" className="reminder-action wa" onClick={() => { setSelected(candidate); setMsgLang(candidate.customer.preferredLang || lang); }} disabled={candidate.customer.optedOut}>
                  <Icon name="whatsapp" size={18} /> {t('reminders_whatsapp')}
                </button>
                <a className={candidate.customer.optedOut ? 'reminder-action disabled' : 'reminder-action'} href={candidate.customer.optedOut ? undefined : smsLink(candidate.customer.phone, messageFor(candidate))} onClick={(event) => { if (candidate.customer.optedOut) { event.preventDefault(); return; } void logSend(candidate, 'sms'); }}>
                  <Icon name="message" size={18} /> {t('reminders_sms')}
                </a>
                <a className="reminder-action" href={telLink(candidate.customer.phone)} onClick={() => void logSend(candidate, 'call')}>
                  <Icon name="phone" size={18} /> {t('reminders_call')}
                </a>
              </div>
            </div>
          ))}
        </Card>
      )}

      <div className="reminder-grid">
        <Section title={t('reminders_rules')} action={<button type="button" className="text-link" onClick={() => setRuleOpen(true)}>{t('add')}</button>}>
          <Card className="list-card">
            {state.reminderRules.length === 0 ? (
              <p className="padded tiny muted">{t('reminders_rule_all')}</p>
            ) : (
              state.reminderRules.map((rule) => (
                <div key={rule.id} className="rule-row">
                  <span className="rule-icon"><Icon name={rule.festivals ? 'calendar' : 'bell'} size={18} /></span>
                  <span className="row-main">
                    <span className="row-title">{rule.scope === 'all' ? t('reminders_rule_all') : rule.scope === 'group' ? rule.target : displayName(state.customers.find((c) => c.id === rule.target), lang)}</span>
                    <span className="row-sub">
                      {rule.overdueDays ? `${rule.overdueDays} ${t('days')}` : t('all')}
                      {rule.dayOfMonth ? ` · ${t('reminders_rule_day')} ${rule.dayOfMonth}` : ''}
                      {rule.festivals ? ` · ${t('reminders_festivals')}` : ''}
                    </span>
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={rule.enabled}
                    className={`switch small ${rule.enabled ? 'switch-on' : ''}`}
                    onClick={() => void store.saveRule({ ...rule, enabled: !rule.enabled })}
                  ><span /></button>
                  <button type="button" className="icon-btn icon-btn-ghost icon-btn-sm" aria-label={t('delete')} onClick={() => void store.deleteRule(rule.id)}>
                    <Icon name="trash" size={17} />
                  </button>
                </div>
              ))
            )}
          </Card>
        </Section>

        <Section title={t('reminders_templates')} action={<button type="button" className="text-link" onClick={() => setTemplateOpen(true)}>{t('edit')}</button>}>
          <Card className="padded template-preview-card">
            <div className="section-head compact">
              <Segmented
                options={TONES.map((item) => ({ value: item, label: t(`reminders_tone_${item}` as 'reminders_tone_friendly') }))}
                value={tone}
                onChange={setTone}
              />
              <Pill tone="info">{msgLang === 'ta' ? t('tamil') : t('english')}</Pill>
            </div>
            <p className="template-preview">
              {eligible[0]
                ? messageFor(eligible[0])
                : buildReminderMessage({
                    customer: {
                      id: 'preview',
                      side: 'customer',
                      nameEn: 'Lakshmi',
                      nameTa: 'லக்ஷ்மி',
                      group: 'regular',
                      preferredLang: msgLang,
                      optedOut: false,
                      status: 'active',
                      createdAt: new Date().toISOString(),
                      updatedAt: new Date().toISOString(),
                      rev: 1,
                      updatedBy: 'preview',
                      parentRev: 0
                    },
                    balancePaise: 50000,
                    settings: state.settings,
                    tone,
                    language: msgLang
                  })}
            </p>
            <p className="tiny muted">{t('reminders_tone_hint')}</p>
          </Card>
        </Section>
      </div>

      <Section title={t('reminders_settings')} action={<button type="button" className="text-link" onClick={() => setSettingsOpen(true)}>{t('edit')}</button>}>
        <Card className="padded reminder-settings-card">
          <div className="setting-line"><span>{t('reminders_global')}</span><strong>{state.settings.globalRemindersEnabled ? t('yes') : t('no')}</strong></div>
          <div className="setting-line"><span>{t('reminders_quiet')}</span><strong>{state.settings.quietStart} – {state.settings.quietEnd}</strong></div>
          <div className="setting-line"><span>{t('reminders_cap')}</span><strong>{state.settings.reminderCapDays} {t('days')} · {state.settings.reminderMaxPerWeek}{t('per_week')}</strong></div>
          <div className="setting-line"><span>{t('reminders_festivals')}</span><strong>{state.settings.festivals.length}</strong></div>
        </Card>
      </Section>

      <Sheet
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? displayName(selected.customer, lang) : t('reminders_title')}
        footer={
          selected ? (
            <>
              <Button variant="secondary" onClick={() => { navigator.clipboard.writeText(messageFor(selected)); store.toast(t('copied')); }}>
                <Icon name="copy" size={18} /> {t('copy')}
              </Button>
              <Button variant="whatsapp" icon="whatsapp" onClick={() => sendWhatsapp(selected)} disabled={selected.customer.optedOut}>
                {t('reminders_whatsapp')}
              </Button>
            </>
          ) : undefined
        }
      >
        {selected ? (
          <div className="reminder-sheet">
            <div className="reminder-summary">
              <Avatar name={displayName(selected.customer, lang)} size={48} />
              <div>
                <strong>{displayName(selected.customer, lang)}</strong>
                <span>{selected.customer.phone || t('phone')}</span>
              </div>
              <span className="reminder-summary-amount">{fmt(selected.balancePaise)}</span>
            </div>
            <div className="two-col">
              <Field label={t('reminders_tone')} htmlFor="msg-tone">
                <Select id="msg-tone" value={tone} onChange={(e) => setTone(e.target.value as MessageTone)}>
                  {TONES.map((item) => <option key={item} value={item}>{t(`reminders_tone_${item}` as 'reminders_tone_friendly')}</option>)}
                </Select>
              </Field>
              <Field label={t('language')} htmlFor="msg-lang">
                <Select id="msg-lang" value={msgLang} onChange={(e) => setMsgLang(e.target.value as 'ta' | 'en')}>
                  <option value="ta">{t('tamil')}</option>
                  <option value="en">{t('english')}</option>
                </Select>
              </Field>
            </div>
            <div className="message-box">{messageFor(selected)}</div>
            <div className="reminder-sheet-actions">
              <a className="btn btn-secondary" href={smsLink(selected.customer.phone, messageFor(selected))} onClick={() => { void logSend(selected, 'sms'); setSelected(null); }}>
                <Icon name="message" size={18} /> {t('reminders_sms')}
              </a>
              <a className="btn btn-ghost" href={telLink(selected.customer.phone)} onClick={() => { void logSend(selected, 'call'); setSelected(null); }}>
                <Icon name="phone" size={18} /> {t('reminders_call')}
              </a>
            </div>
            {selected.customer.optedOut ? <Pill tone="warn">{t('reminders_optout')}</Pill> : null}
            <p className="tiny muted">{t('reminders_send_whatsapp_hint')}</p>
          </div>
        ) : null}
      </Sheet>

      <RuleSheet open={ruleOpen} onClose={() => setRuleOpen(false)} />

      <TemplateSheet open={templateOpen} onClose={() => setTemplateOpen(false)} initialTone={tone} />

      <SettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} />

      <Sheet open={logOpen} onClose={() => setLogOpen(false)} title={t('reminders_log')} size="sm">
        <p className="tiny muted">{t('reminders_log_hint')}</p>
        {state.reminderLogs.length === 0 ? (
          <p className="padded tiny muted">{t('no_data')}</p>
        ) : (
          [...state.reminderLogs]
            .sort((a, b) => b.at.localeCompare(a.at))
            .slice(0, 30)
            .map((log) => {
              const customer = state.customers.find((c) => c.id === log.counterpartyId);
              return (
                <div key={log.id} className="log-row">
                  <span>{displayName(customer, lang)}</span>
                  <span>{log.channel} · {log.tone}</span>
                  <small>{relativeTime(log.at, t)}</small>
                </div>
              );
            })
        )}
      </Sheet>
    </div>
  );
}

function RuleSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, t, store } = useApp();
  const [scope, setScope] = useState<ReminderRule['scope']>('all');
  const [target, setTarget] = useState('');
  const [overdueDays, setOverdueDays] = useState('15');
  const [dayOfMonth, setDayOfMonth] = useState('');
  const [festivals, setFestivals] = useState(true);
  const groups = [...new Set(state.customers.map((c) => c.group).filter(Boolean))];

  const save = async () => {
    const rule: ReminderRule = {
      id: randomId('rule_'),
      scope,
      target: scope === 'all' ? undefined : target,
      overdueDays: Number(overdueDays) || undefined,
      dayOfMonth: Number(dayOfMonth) || undefined,
      festivals,
      enabled: true
    };
    if (scope !== 'all' && !target) {
      store.toast(t('required'), 'warn');
      return;
    }
    await store.saveRule(rule);
    store.toast(t('saved'));
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('reminders_add_rule')}
      footer={<><Button variant="secondary" onClick={onClose}>{t('cancel')}</Button><Button icon="check" onClick={() => void save()}>{t('save')}</Button></>}
    >
      <div className="form-stack">
        <Field label={t('type')} htmlFor="rule-scope">
          <Select id="rule-scope" value={scope} onChange={(e) => { setScope(e.target.value as ReminderRule['scope']); setTarget(''); }}>
            <option value="all">{t('reminders_rule_all')}</option>
            <option value="group">{t('reminders_rule_group')}</option>
            <option value="customer">{t('reminders_rule_customer')}</option>
          </Select>
        </Field>
        {scope === 'group' ? (
          <Field label={t('customers_group')} htmlFor="rule-group">
            <Select id="rule-group" value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">{t('reminders_select_group')}</option>
              {groups.map((group) => <option key={group} value={group}>{group}</option>)}
            </Select>
          </Field>
        ) : null}
        {scope === 'customer' ? (
          <Field label={t('customer')} htmlFor="rule-customer">
            <Select id="rule-customer" value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">{t('reminders_select_customer')}</option>
              {state.customers.filter((c) => c.side === 'customer' && !c.archivedAt).map((c) => <option key={c.id} value={c.id}>{c.nameEn}</option>)}
            </Select>
          </Field>
        ) : null}
        <div className="two-col">
          <Field label={t('reminders_rule_overdue')} htmlFor="rule-days">
            <Input id="rule-days" inputMode="numeric" value={overdueDays} onChange={(e) => setOverdueDays(e.target.value)} />
          </Field>
          <Field label={t('reminders_rule_day')} htmlFor="rule-dom" optional>
            <Input id="rule-dom" inputMode="numeric" value={dayOfMonth} onChange={(e) => setDayOfMonth(e.target.value)} placeholder="1–31" />
          </Field>
        </div>
        <Switch checked={festivals} onChange={setFestivals} label={t('reminders_rule_festival')} hint={t('reminders_festival_hint')} />
        <p className="tiny muted">{t('reminders_day_hint')}</p>
      </div>
    </Sheet>
  );
}

function TemplateSheet({ open, onClose, initialTone }: { open: boolean; onClose: () => void; initialTone: MessageTone }) {
  const { state, t, lang, setSettings, store } = useApp();
  const [tone, setTone] = useState<MessageTone>(initialTone);
  const [text, setText] = useState(state.settings.messageTemplates[initialTone][lang]);

  const selectTone = (next: MessageTone) => {
    setTone(next);
    setText(state.settings.messageTemplates[next][lang] ?? DEFAULT_TEMPLATES[next][lang]);
  };

  const save = async () => {
    if (containsUnsafeLanguage(text)) {
      store.toast(t('reminders_template_blocked'), 'error');
      return;
    }
    await setSettings({
      messageTemplates: {
        ...state.settings.messageTemplates,
        [tone]: { ...state.settings.messageTemplates[tone], [lang]: text }
      }
    });
    store.toast(t('reminders_template_saved'));
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('reminders_template_edit')}
      footer={<><Button variant="secondary" onClick={onClose}>{t('cancel')}</Button><Button icon="check" onClick={() => void save()}>{t('save')}</Button></>}
    >
      <div className="form-stack">
        <Segmented
          options={TONES.map((item) => ({ value: item, label: t(`reminders_tone_${item}` as 'reminders_tone_friendly') }))}
          value={tone}
          onChange={selectTone}
        />
        <Field label={t('reminders_tone')} htmlFor="template-text" hint={t('reminders_template_vars')}>
          <Textarea id="template-text" rows={7} value={text} onChange={(e) => setText(e.target.value)} lang={lang} />
        </Field>
        {containsUnsafeLanguage(text) ? <Pill tone="danger" icon="alert">{t('reminders_template_blocked')}</Pill> : null}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setText(DEFAULT_TEMPLATES[tone][lang])}
        >
          {t('reset')}
        </Button>
      </div>
    </Sheet>
  );
}

function SettingsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, t, setSettings, store } = useApp();
  const [global, setGlobal] = useState(state.settings.globalRemindersEnabled);
  const [quietStart, setQuietStart] = useState(state.settings.quietStart);
  const [quietEnd, setQuietEnd] = useState(state.settings.quietEnd);
  const [capDays, setCapDays] = useState(String(state.settings.reminderCapDays));
  const [maxWeek, setMaxWeek] = useState(String(state.settings.reminderMaxPerWeek));
  const [festivalDate, setFestivalDate] = useState('');
  const [festivalLabel, setFestivalLabel] = useState('');

  const addFestival = async () => {
    if (!festivalDate || !festivalLabel.trim()) return;
    await setSettings({ festivals: [...state.settings.festivals, { date: festivalDate, label: festivalLabel.trim() }] });
    setFestivalDate('');
    setFestivalLabel('');
  };

  const removeFestival = async (date: string) => {
    await setSettings({ festivals: state.settings.festivals.filter((f) => f.date !== date) });
  };

  const save = async () => {
    await setSettings({
      globalRemindersEnabled: global,
      quietStart,
      quietEnd,
      reminderCapDays: Number(capDays) || 7,
      reminderMaxPerWeek: Number(maxWeek) || 1
    });
    store.toast(t('saved'));
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('reminders_settings')}
      footer={<><Button variant="secondary" onClick={onClose}>{t('cancel')}</Button><Button icon="check" onClick={() => void save()}>{t('save')}</Button></>}
    >
      <div className="form-stack">
        <Switch checked={global} onChange={setGlobal} label={t('reminders_global')} hint={t('reminders_auto_warning')} />
        <div className="two-col">
          <Field label={t('reminders_quiet')} htmlFor="quiet-start">
            <Input id="quiet-start" type="time" value={quietStart} onChange={(e) => setQuietStart(e.target.value)} />
          </Field>
          <Field label={t('to')} htmlFor="quiet-end">
            <Input id="quiet-end" type="time" value={quietEnd} onChange={(e) => setQuietEnd(e.target.value)} />
          </Field>
        </div>
        <div className="two-col">
          <Field label={t('reminders_cap_days')} htmlFor="cap-days">
            <Input id="cap-days" inputMode="numeric" value={capDays} onChange={(e) => setCapDays(e.target.value)} />
          </Field>
          <Field label={t('reminders_max_week')} htmlFor="max-week">
            <Input id="max-week" inputMode="numeric" value={maxWeek} onChange={(e) => setMaxWeek(e.target.value)} />
          </Field>
        </div>
        <Field label={t('reminders_festivals')} htmlFor="festival-date">
          <div className="inline-add">
            <Input id="festival-date" type="date" value={festivalDate} onChange={(e) => setFestivalDate(e.target.value)} />
            <Input value={festivalLabel} onChange={(e) => setFestivalLabel(e.target.value)} placeholder="Pongal / Deepavali" />
            <Button variant="secondary" icon="plus" onClick={() => void addFestival()}>{t('add')}</Button>
          </div>
        </Field>
        <div className="chip-wrap">
          {state.settings.festivals.map((festival) => (
            <button key={festival.date} type="button" className="chip" onClick={() => void removeFestival(festival.date)}>
              {festival.label} · {formatDate(festival.date + 'T12:00:00', state.settings.language)}
              <Icon name="close" size={13} />
            </button>
          ))}
          {state.settings.festivals.length === 0 ? <span className="tiny muted">{t('no_data')}</span> : null}
        </div>
      </div>
    </Sheet>
  );
}
