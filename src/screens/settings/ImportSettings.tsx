import { useRef, useState } from 'react';
import { useApp } from '../../state/AppContext';
import { go } from '../../state/router';
import { Button, Card, Field, Pill, Segmented, Textarea } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { mapCustomerRows, parseCsv, toCsv, type ImportResult } from '../../lib/csv';
import { downloadText } from '../../lib/download';
import { displayName } from '../../lib/display';

type Mode = 'csv' | 'excel' | 'contacts';

export function ImportSettings() {
  const { t, store, lang } = useApp();
  const [mode, setMode] = useState<Mode>('csv');
  const [text, setText] = useState('');
  const [result, setResult] = useState<ImportResult | null>(null);
  const [fileName, setFileName] = useState('');
  const [imported, setImported] = useState<{ added: number; skipped: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [contactRows, setContactRows] = useState<ImportResult['inputs']>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const parseText = (value: string) => {
    setText(value);
    setImported(null);
    try {
      const rows = parseCsv(value);
      setResult(mapCustomerRows(rows));
    } catch {
      setResult(null);
    }
  };

  const onFile = async (file: File) => {
    setFileName(file.name);
    setImported(null);
    if (mode === 'excel' || /\.xlsx?$/i.test(file.name)) {
      setBusy(true);
      try {
        const XLSX = await import('xlsx');
        const buffer = await file.arrayBuffer();
        const workbook = XLSX.read(buffer, { type: 'array' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: '' });
        setResult(mapCustomerRows(rows.map((row) => row.map((cell) => String(cell ?? '')))));
      } catch {
        store.toast(t('import_invalid'), 'error');
      } finally {
        setBusy(false);
      }
    } else {
      parseText(await file.text());
    }
  };

  const importContacts = async () => {
    const contacts = (navigator as unknown as {
      contacts?: { select: (props: string[], opts?: { multiple?: boolean }) => Promise<{ name?: string[]; tel?: string[] }[]> };
    }).contacts;
    if (!contacts?.select) {
      store.toast(t('customers_contacts_unsupported'), 'warn');
      return;
    }
    try {
      const selected = await contacts.select(['name', 'tel'], { multiple: true });
      const inputs = selected
        .map((contact) => ({
          nameEn: contact.name?.[0] ?? '',
          nameTa: contact.name?.[0] ?? '',
          phone: contact.tel?.[0]?.replace(/\D/g, '').slice(-10) || undefined
        }))
        .filter((row) => row.nameEn.trim());
      setContactRows(inputs);
      setImported(null);
    } catch {
      store.toast(t('toast_no_permission'), 'warn');
    }
  };

  const doImport = async () => {
    const inputs = mode === 'contacts' ? contactRows : result?.inputs ?? [];
    if (!inputs.length) return;
    setBusy(true);
    try {
      const outcome = await store.importCustomers(inputs);
      setImported(outcome);
      store.toast(t('import_done', { count: outcome.added }));
    } finally {
      setBusy(false);
    }
  };

  const preview = mode === 'contacts' ? contactRows : result?.inputs ?? [];

  return (
    <div className="screen settings-screen">
      <SubHeader title={t('import_title')} />

      <Card className="padded">
        <Segmented
          options={[
            { value: 'csv', label: t('customers_import_csv') },
            { value: 'excel', label: t('customers_import_excel') },
            { value: 'contacts', label: t('customers_import_contacts') }
          ]}
          value={mode}
          onChange={(value) => { setMode(value); setResult(null); setImported(null); setContactRows([]); }}
        />
        <p className="tiny muted">{t('customers_import_hint')}</p>

        {mode === 'contacts' ? (
          <div className="form-stack">
            <div className="inline-alert inline-alert-info"><Icon name="lock" size={17} /> {t('import_contacts_explain')}</div>
            <Button icon="users" onClick={() => void importContacts()}>{t('customers_import_contacts')}</Button>
          </div>
        ) : (
          <div className="form-stack">
            <input
              ref={fileRef}
              type="file"
              accept={mode === 'excel' ? '.xlsx,.xls' : '.csv,text/csv'}
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void onFile(file);
                e.target.value = '';
              }}
            />
            <div className="action-row">
              <Button variant="secondary" icon="upload" loading={busy} onClick={() => fileRef.current?.click()}>{t('import_select_file')}</Button>
              <Button variant="ghost" icon="download" onClick={() => downloadText(toCsv([['name_en', 'name_ta', 'phone', 'area', 'group', 'credit_limit'], ['Lakshmi', 'லக்ஷ்மி', '9876543210', 'Gandhi Street', 'regular', '5000']]), 'kanakku-import-template.csv')}>
                {t('export')}
              </Button>
            </div>
            {fileName ? <p className="tiny muted">{fileName}</p> : null}
            {mode === 'csv' ? (
              <Field label={t('customers_import_csv')} htmlFor="csv-text" hint={t('import_csv_hint')}>
                <Textarea id="csv-text" rows={5} value={text} onChange={(e) => parseText(e.target.value)} placeholder={'name_en,name_ta,phone,area,group,credit_limit\nLakshmi,லக்ஷ்மி,9876543210,Gandhi Street,regular,5000'} />
              </Field>
            ) : (
              <p className="tiny muted">{t('import_excel_hint')}</p>
            )}
          </div>
        )}

        {result ? (
          <div className="import-summary">
            <Pill tone="info">{t('import_preview')}: {result.inputs.length}</Pill>
            {result.invalid ? <Pill tone="danger">{t('import_invalid')}: {result.invalid}</Pill> : null}
          </div>
        ) : null}
      </Card>

      {preview.length > 0 ? (
        <Card className="list-card import-preview">
          {preview.slice(0, 8).map((row, index) => (
            <div key={`${row.nameEn}-${index}`} className="import-row">
              <span className="row-main">
                <span className="row-title">{lang === 'ta' ? row.nameTa || row.nameEn : row.nameEn || row.nameTa}</span>
                <span className="row-sub">{[row.phone, row.area, row.group, row.creditLimitPaise ? `₹${row.creditLimitPaise / 100}` : ''].filter(Boolean).join(' · ')}</span>
              </span>
            </div>
          ))}
          {preview.length > 8 ? <p className="padded tiny muted">+{preview.length - 8}</p> : null}
          <div className="import-footer">
            <Button icon="upload" loading={busy} onClick={() => void doImport()}>{t('import')} {preview.length}</Button>
          </div>
        </Card>
      ) : null}

      {imported ? (
        <Card className="padded">
          <div className="alert-head"><Icon name="check" size={17} /> {t('import_done', { count: imported.added })}</div>
          <p className="tiny muted">{t('import_duplicates')}: {imported.skipped}</p>
          <Button variant="secondary" onClick={() => go('/customers')}>{t('customers_title')}</Button>
        </Card>
      ) : null}

      <Card className="padded">
        <div className="alert-head"><Icon name="shield" size={17} /> {t('privacy_local')}</div>
        <p className="tiny muted">{t('import_contacts_explain')}</p>
      </Card>

      <DuplicateSamples result={result} />
    </div>
  );
}

function DuplicateSamples({ result }: { result: ImportResult | null }) {
  const { store, t } = useApp();
  if (!result || result.inputs.length === 0) return null;
  const duplicates = result.inputs
    .map((input) => ({ input, matches: store.findDuplicates({ nameEn: input.nameEn, nameTa: input.nameTa, phone: input.phone }) }))
    .filter((row) => row.matches.length > 0);
  if (!duplicates.length) return null;
  return (
    <Card className="padded">
      <div className="alert-head"><Icon name="alert" size={17} /> {t('customers_duplicates')}</div>
      {duplicates.slice(0, 5).map((row) => (
        <p key={row.input.nameEn} className="tiny muted">
          {row.input.nameEn} → {displayName(row.matches[0], 'en')}
        </p>
      ))}
      <p className="tiny muted">{t('customers_duplicate_hint')}</p>
    </Card>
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
