import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../state/AppContext';
import { back, go } from '../state/router';
import { Avatar, Button, Card, Field, Input, Pill, Select, Textarea } from '../components/ui';
import { Icon } from '../components/Icon';
import { displayName } from '../lib/display';
import { parseVoiceEntry, recognitionAvailable, speakFeedback, startVoiceCapture, type VoiceCapture, type VoiceKind } from '../lib/voice';
import type { Customer } from '../lib/types';

const EXAMPLES_EN = ['Lakshmi 500 credit', 'Received 1000 cash from Ramesh', 'Give 250 rupees credit to Murugan', 'Discount 100 for Selvi'];
const EXAMPLES_TA = ['லக்ஷ்மி 500 கடன்', 'ரமேஷ் 1000 பணம் வந்தது', 'முருகன் 250 ரூபாய் கடன்', 'செல்வி 100 தள்ளுபடி'];

export function VoiceScreen() {
  const { state, t, lang, store, fmt, pushUndo } = useApp();
  const [transcript, setTranscript] = useState('');
  const [interim, setInterim] = useState('');
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');
  const [parsed, setParsed] = useState(false);
  const [kind, setKind] = useState<VoiceKind>('credit');
  const [customerId, setCustomerId] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [ambiguous, setAmbiguous] = useState<Customer[]>([]);
  const [saving, setSaving] = useState(false);
  const capture = useRef<VoiceCapture | null>(null);
  const supported = useMemo(() => recognitionAvailable(), []);
  const examples = lang === 'ta' ? EXAMPLES_TA : EXAMPLES_EN;
  const customer = state.customers.find((c) => c.id === customerId);

  useEffect(() => {
    return () => {
      capture.current?.abort();
    };
  }, []);

  const start = () => {
    setError('');
    setParsed(false);
    capture.current?.abort();
    const session = startVoiceCapture(lang, {
      onInterim: (text) => setInterim(text),
      onFinal: (text) => {
        setTranscript(text);
        setInterim('');
        setListening(false);
        applyParse(text);
      },
      onError: (message) => {
        setError(message);
        setListening(false);
      },
      onEnd: () => setListening(false)
    });
    if (!session) {
      setError('mic_unsupported');
      return;
    }
    capture.current = session;
    setListening(true);
  };

  const stop = () => {
    capture.current?.stop();
    setListening(false);
  };

  const applyParse = (text: string) => {
    const result = parseVoiceEntry(text, state.customers.filter((c) => c.side === 'customer' && !c.archivedAt));
    setParsed(true);
    setKind(result.kind ?? 'credit');
    setAmount(result.amountPaise ? String(result.amountPaise / 100) : '');
    setNote(result.note);
    setCustomerId(result.customer?.id ?? '');
    setAmbiguous(result.ambiguousCustomers);
    if (result.customer && result.missing.length === 0) {
      const sentence = `${displayName(result.customer, lang)}, ${result.kind === 'payment' ? t('payment') : t('credit')} ${fmt(result.amountPaise ?? 0)}`;
      speakFeedback(sentence, lang);
    }
  };

  const parse = () => {
    if (!transcript.trim()) return;
    applyParse(transcript);
  };

  const save = async () => {
    const paise = Math.round(Number(amount) * 100);
    if (!customer || !Number.isFinite(paise) || paise <= 0) {
      store.toast(t('voice_confirm'), 'warn');
      return;
    }
    setSaving(true);
    try {
      const event = await store.addEntry({
        kind,
        counterpartyId: customer.id,
        amountPaise: paise,
        note: note.trim() || undefined,
        occurredAt: new Date().toISOString(),
        paymentMode: kind === 'payment' ? 'cash' : undefined
      });
      pushUndo({ entryId: event.id, label: `${t('entry_saved')} · ${fmt(paise)}` });
      store.toast(t('entry_saved'));
      go(`/customers/${customer.id}`);
    } catch (err) {
      store.toast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="screen voice-screen">
      <header className="entry-head">
        <button type="button" className="icon-btn icon-btn-ghost icon-btn-md" onClick={() => back('/')} aria-label={t('back')}>
          <Icon name="chevronLeft" size={24} />
        </button>
        <h1 className="inline-title">{t('voice_title')}</h1>
        <span />
      </header>

      <p className="subtitle centered">{t('voice_hint')}</p>

      {!supported ? (
        <div className="inline-alert inline-alert-warn">
          <Icon name="info" size={18} /> {t('voice_unsupported')}
        </div>
      ) : null}

      <div className="mic-stage">
        <button
          type="button"
          className={`mic-button ${listening ? 'mic-live' : ''}`}
          onClick={listening ? stop : start}
          disabled={!supported}
          aria-label={listening ? t('voice_listening') : t('voice_title')}
        >
          <span className="mic-ring" />
          <Icon name="mic" size={44} />
        </button>
        <p className={`mic-status ${listening ? 'mic-status-live' : ''}`}>
          {listening ? t('voice_listening') : supported ? t('entry_voice') : t('voice_unsupported')}
        </p>
        {interim ? <p className="interim-text">“{interim}”</p> : null}
        {error ? <p className="field-msg error">{error === 'mic_denied' ? t('voice_permission') : error}</p> : null}
      </div>

      <div className="examples-grid">
        {examples.map((example) => (
          <button key={example} type="button" className="example-chip" onClick={() => { setTranscript(example); applyParse(example); }}>
            <Icon name="volume" size={15} /> {example}
          </button>
        ))}
      </div>

      <Card className="padded">
        <Field label={t('voice_heard')} htmlFor="voice-text">
          <Textarea
            id="voice-text"
            rows={2}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder={examples[0]}
            lang={lang}
          />
        </Field>
        <Button variant="secondary" icon="sparkle" onClick={parse} disabled={!transcript.trim()}>
          {t('voice_confirm')}
        </Button>
      </Card>

      {parsed ? (
        <Card className="padded voice-result">
          <div className="section-head compact">
            <h2>{t('voice_confirm')}</h2>
            <Pill tone={customer && amount ? 'ok' : 'warn'} icon={customer && amount ? 'check' : 'alert'}>
              {customer && amount ? t('voice_parsed_hint') : t('voice_try_again')}
            </Pill>
          </div>
          <div className="segmented voice-kinds">
            {(['credit', 'payment', 'discount', 'writeoff'] as VoiceKind[]).map((item) => (
              <button key={item} type="button" className={`segment ${kind === item ? 'segment-active' : ''}`} onClick={() => setKind(item)}>
                {t(item)}
              </button>
            ))}
          </div>
          <Field label={t('voice_customer')} htmlFor="voice-customer">
            <Select id="voice-customer" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="">{t('entry_select_customer')}</option>
              {state.customers.filter((c) => c.side === 'customer' && !c.archivedAt).map((c) => (
                <option key={c.id} value={c.id}>{displayName(c, lang)}</option>
              ))}
            </Select>
          </Field>
          {ambiguous.length > 1 ? (
            <div className="ambiguous-row">
              {ambiguous.map((c) => (
                <button key={c.id} type="button" className="chip" onClick={() => setCustomerId(c.id)}>
                  <Avatar name={displayName(c, lang)} size={22} /> {displayName(c, lang)}
                </button>
              ))}
            </div>
          ) : null}
          <Field label={t('amount')} htmlFor="voice-amount">
            <Input id="voice-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="500" />
          </Field>
          <Field label={t('note')} htmlFor="voice-note" optional>
            <Input id="voice-note" value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <Button full icon="check" loading={saving} onClick={() => void save()} disabled={!customer || !amount}>
            {t('voice_confirm')}{amount ? ` · ₹${amount}` : ''}
          </Button>
        </Card>
      ) : null}

      <p className="tiny muted centered">{t('voice_provider_note')}</p>
    </div>
  );
}
