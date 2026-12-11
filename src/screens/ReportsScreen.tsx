import { useMemo, useState } from 'react';
import { useApp } from '../state/AppContext';
import { go } from '../state/router';
import { Button, Card, EmptyState, Money, Pill, Section, Sheet, Bars } from '../components/ui';
import { Icon } from '../components/Icon';
import {
  agingReport,
  creditLimitRows,
  expectedCollections,
  inactiveCustomers,
  monthlyFlow,
  outstandingSummary,
  topDebtors
} from '../lib/reporting';
import { displayName } from '../lib/display';
import { customersCsv, entriesCsv, monthlyTotalsCsv, agingCsv } from '../lib/csv';
import { cashBookCsv } from '../lib/cashbook';
import { buildIcal } from '../lib/ical';
import { downloadBlob, downloadText, printHtml, todayStamp } from '../lib/download';
import { escapeHtml } from '../lib/text';
import { formatDate } from '../lib/dates';

export function ReportsScreen() {
  const { state, t, lang, fmt, store } = useApp();
  const [exportOpen, setExportOpen] = useState(false);
  const summary = useMemo(() => outstandingSummary(state), [state]);
  const aging = useMemo(() => agingReport(state), [state]);
  const flow = useMemo(() => monthlyFlow(state, 6), [state]);
  const debtors = useMemo(() => topDebtors(state, 8), [state]);
  const inactive = useMemo(() => inactiveCustomers(state, 60), [state]);
  const limits = useMemo(() => creditLimitRows(state), [state]);
  const expected = useMemo(() => expectedCollections(state), [state]);
  const supplierTotal = summary.supplierPayablePaise;
  const latest = flow[flow.length - 1];
  const maxFlow = Math.max(1, ...flow.flatMap((p) => [p.creditPaise, p.paymentPaise]));

  const exportExcel = async () => {
    try {
      const XLSX = await import('xlsx');
      const wb = XLSX.utils.book_new();
      const summarySheet = XLSX.utils.aoa_to_sheet([
        [t('reports_summary')],
        [t('total_outstanding'), summary.duesPaise / 100],
        [t('reports_supplier_payable'), supplierTotal / 100],
        [t('customers_title'), summary.activeCustomers],
        [t('reports_expected'), expected.totalPaise / 100],
        [t('reports_overdue_60'), aging.over90 / 100],
        [],
        [t('reports_aging')],
        [t('reports_0_30'), aging.current / 100],
        [t('reports_31_60'), aging.days31to60 / 100],
        [t('reports_61_90'), aging.days61to90 / 100],
        [t('reports_90_plus'), aging.over90 / 100]
      ]);
      XLSX.utils.book_append_sheet(wb, summarySheet, 'Summary');
      const debtorSheet = XLSX.utils.aoa_to_sheet([
        [t('customer'), t('phone'), t('balance'), t('days')],
        ...debtors.map((row) => [displayName(row.customer, 'en'), row.customer.phone ?? '', row.balancePaise / 100, row.oldestDays])
      ]);
      XLSX.utils.book_append_sheet(wb, debtorSheet, 'Debtors');
      const monthSheet = XLSX.utils.aoa_to_sheet([
        [t('reports_month'), t('reports_gross_credit'), t('reports_collected')],
        ...flow.map((point) => [point.label, point.creditPaise / 100, point.paymentPaise / 100])
      ]);
      XLSX.utils.book_append_sheet(wb, monthSheet, 'Monthly');
      const data = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      downloadBlob(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `kanakku-report-${todayStamp()}.xlsx`);
      store.toast(t('saved'));
      setExportOpen(false);
    } catch {
      store.toast(t('error'), 'error');
    }
  };

  const exportPdf = () => {
    const shop = escapeHtml(lang === 'ta' ? state.settings.shopNameTa || state.settings.shopName : state.settings.shopName);
    const rows = debtors
      .map((row) => `<tr><td>${escapeHtml(displayName(row.customer, lang))}</td><td>${escapeHtml(row.customer.phone ?? '')}</td><td class="n">${escapeHtml(fmt(row.balancePaise))}</td><td class="n">${row.oldestDays}</td></tr>`)
      .join('');
    const monthly = flow
      .map((point) => `<tr><td>${escapeHtml(point.label)}</td><td class="n">${escapeHtml(fmt(point.creditPaise))}</td><td class="n">${escapeHtml(fmt(point.paymentPaise))}</td></tr>`)
      .join('');
    const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${t('reports_title')}</title>
<style>body{font-family:-apple-system,"Segoe UI","Noto Sans Tamil",sans-serif;margin:32px;color:#1c1917}h1{font-size:22px;margin-bottom:2px}.muted{color:#57534e;font-size:12px}h2{font-size:15px;margin-top:28px;border-bottom:1px solid #d6d3d1;padding-bottom:4px}table{width:100%;border-collapse:collapse;font-size:13px;margin-top:8px}th,td{text-align:left;padding:6px;border-bottom:1px solid #eee}th{font-size:11px;text-transform:uppercase;color:#57534e}.n{text-align:right;font-variant-numeric:tabular-nums}.grid{display:flex;gap:24px;flex-wrap:wrap}.stat{border:1px solid #e7e5e4;border-radius:8px;padding:10px 14px;min-width:150px}.stat strong{display:block;font-size:18px}</style></head>
<body><h1>${shop}</h1><p class="muted">${t('reports_title')} · ${escapeHtml(formatDate(new Date().toISOString(), lang))}</p>
<div class="grid"><div class="stat"><span class="muted">${t('total_outstanding')}</span><strong>${escapeHtml(fmt(summary.duesPaise))}</strong></div>
<div class="stat"><span class="muted">${t('reports_supplier_payable')}</span><strong>${escapeHtml(fmt(supplierTotal))}</strong></div>
<div class="stat"><span class="muted">${t('reports_expected')}</span><strong>${escapeHtml(fmt(expected.totalPaise))}</strong></div></div>
<h2>${t('reports_top_debtors')}</h2><table><thead><tr><th>${t('customer')}</th><th>${t('phone')}</th><th class="n">${t('balance')}</th><th class="n">${t('days')}</th></tr></thead><tbody>${rows || `<tr><td colspan="4">${t('reports_no_dues')}</td></tr>`}</tbody></table>
<h2>${t('reports_credit_vs_payment')}</h2><table><thead><tr><th>${t('reports_month')}</th><th class="n">${t('reports_gross_credit')}</th><th class="n">${t('reports_collected')}</th></tr></thead><tbody>${monthly}</tbody></table>
<p class="muted">${t('reports_private_hint')} · ${t('settings_not_tax')}</p></body></html>`;
    printHtml(html, t('reports_title'));
    setExportOpen(false);
  };

  const noDues = debtors.length === 0;

  return (
    <div className="screen reports-screen">
      <header className="screen-head">
        <div>
          <h1>{t('reports_title')}</h1>
          <p className="subtitle">{t('reports_private_hint')}</p>
        </div>
        <Button icon="download" variant="secondary" onClick={() => setExportOpen(true)}>{t('export')}</Button>
      </header>

      <div className="summary-strip">
        <div className="summary-cell">
          <span>{t('total_outstanding')}</span>
          <strong>{fmt(summary.duesPaise)}</strong>
          <small>{t('customers_count', { count: summary.customersWithDues })}</small>
        </div>
        <div className="summary-cell">
          <span>{t('reports_collected')} · {latest?.label}</span>
          <strong>{fmt(latest?.paymentPaise ?? 0)}</strong>
          <small>{latest?.collectionRate !== null && latest?.collectionRate !== undefined ? `${Math.round(latest.collectionRate * 100)}% ${t('reports_collection_rate')}` : '—'}</small>
        </div>
        <div className="summary-cell">
          <span>{t('reports_expected')}</span>
          <strong>{fmt(expected.totalPaise)}</strong>
          <small>{t('reports_estimate_note')}</small>
        </div>
        <div className="summary-cell">
          <span>{t('reports_supplier_payable')}</span>
          <strong>{fmt(supplierTotal)}</strong>
          <small>{t('reports_supplier_hint')}</small>
        </div>
      </div>

      <div className="report-grid">
        <Section title={t('reports_aging')}>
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
              <span>{t('reports_overdue_60')}: <strong>{fmt(aging.days61to90 + aging.over90)}</strong></span>
              {aging.advance > 0 ? <span>{t('advance')}: {fmt(aging.advance)}</span> : null}
            </div>
            <p className="tiny muted">{t('reports_aging_note')}</p>
          </Card>
        </Section>

        <Section title={t('reports_credit_vs_payment')}>
          <Card className="padded flow-card">
            <div className="flow-legend">
              <span><i className="dot dot-green" /> {t('reports_gross_credit')}</span>
              <span><i className="dot dot-blue" /> {t('reports_collected')}</span>
            </div>
            <div className="flow-chart">
              {flow.map((point) => (
                <div key={point.key} className="flow-col">
                  <div className="flow-bars">
                    <span className="flow-bar flow-credit" style={{ height: `${Math.max(2, (point.creditPaise / maxFlow) * 100)}%` }} title={fmt(point.creditPaise)} />
                    <span className="flow-bar flow-payment" style={{ height: `${Math.max(2, (point.paymentPaise / maxFlow) * 100)}%` }} title={fmt(point.paymentPaise)} />
                  </div>
                  <span className="flow-label">{point.label.slice(0, 3)}</span>
                </div>
              ))}
            </div>
            <div className="flow-foot">
              <span>{t('reports_collection_rate')}</span>
              <strong>{latest?.collectionRate !== null && latest?.collectionRate !== undefined ? `${Math.round(latest.collectionRate * 100)}%` : '—'}</strong>
            </div>
          </Card>
        </Section>

        <Section title={t('reports_top_debtors')} action={<button type="button" className="text-link" onClick={() => go('/customers')}>{t('home_view_all')}</button>}>
          <Card className="list-card">
            {noDues ? (
              <div className="padded-inline"><EmptyState icon="check" title={t('reports_no_dues')} /></div>
            ) : (
              debtors.map((row) => (
                <button key={row.customer.id} type="button" className="row debtor-row" onClick={() => go(`/customers/${row.customer.id}`)}>
                  <span className="debtor-rank">{debtors.indexOf(row) + 1}</span>
                  <span className="row-main">
                    <span className="row-title">{displayName(row.customer, lang)}</span>
                    <span className="row-sub">{row.oldestDays} {t('days')} · {row.customer.area || row.customer.phone || t('customer')}</span>
                  </span>
                  <span className="row-end"><strong className="amount-due">{fmt(row.balancePaise)}</strong></span>
                </button>
              ))
            )}
          </Card>
        </Section>

        <Section title={t('reports_limits')}>
          <Card className="list-card">
            {limits.length === 0 ? (
              <p className="padded tiny muted">{t('no_data')}</p>
            ) : (
              limits.map((row) => (
                <button key={row.customer.id} type="button" className="row" onClick={() => go(`/customers/${row.customer.id}`)}>
                  <span className="row-main">
                    <span className="row-title">{displayName(row.customer, lang)}</span>
                    <span className="limit-bar small">
                      <span style={{ width: `${Math.min(100, (row.balancePaise / (row.customer.creditLimitPaise || 1)) * 100)}%` }} />
                    </span>
                  </span>
                  <span className="row-end">
                    <Pill tone={row.status === 'over' ? 'danger' : 'warn'}>{row.status === 'over' ? t('customers_limit_over') : t('customers_limit_near')}</Pill>
                    <small>{fmt(row.balancePaise)} / {fmt(row.customer.creditLimitPaise ?? 0)}</small>
                  </span>
                </button>
              ))
            )}
          </Card>
        </Section>
      </div>

      <Section title={t('reports_inactive')}>
        <Card className="list-card">
          {inactive.length === 0 ? (
            <p className="padded tiny muted">{t('no_data')}</p>
          ) : (
            inactive.slice(0, 10).map((row) => (
              <button key={row.customer.id} type="button" className="row" onClick={() => go(`/customers/${row.customer.id}`)}>
                <span className="row-main">
                  <span className="row-title">{displayName(row.customer, lang)}</span>
                  <span className="row-sub">{row.lastActivity ? formatDate(row.lastActivity, lang) : t('customers_no_activity')}</span>
                </span>
                <span className="row-end">
                  <strong className={row.balancePaise > 0 ? 'amount-due' : 'amount-advance'}>{fmt(Math.abs(row.balancePaise))}</strong>
                  <small>{row.oldestDays} {t('days')}</small>
                </span>
              </button>
            ))
          )}
        </Card>
      </Section>

      <Card className="padded expected-card">
        <div className="section-head compact">
          <h2>{t('reports_expected')}</h2>
          <Pill tone="info" icon="sparkle">{t('reports_estimate_note')}</Pill>
        </div>
        <div className="expected-grid">
          <div><span>{t('promise')}</span><strong>{fmt(expected.promisePaise)}</strong></div>
          <div><span>{t('reports_collected')} · 90 {t('days')}</span><strong>{fmt(expected.historyPaise)}</strong></div>
          <div className="expected-total"><span>{t('total')}</span><strong>{fmt(expected.totalPaise)}</strong></div>
        </div>
        <p className="tiny muted">{t('reports_estimate_note')}</p>
      </Card>

      <div className="report-actions">
        <Button variant="secondary" icon="calendar" onClick={() => downloadText(buildIcal(state), 'kanakku.ics', 'text/calendar;charset=utf-8')}>{t('calendar_export')}</Button>
        <Button variant="secondary" icon="backup" onClick={() => go('/settings/backup')}>{t('backup_title')}</Button>
      </div>

      <Sheet open={exportOpen} onClose={() => setExportOpen(false)} title={t('export')} size="sm">
        <div className="menu-list">
          <button type="button" className="menu-item" onClick={() => { downloadText(entriesCsv(state), `kanakku-entries-${todayStamp()}.csv`); setExportOpen(false); }}>
            <Icon name="list" size={20} /><span>{t('reports_export_csv')}<small>{t('total_entries')}</small></span>
          </button>
          <button type="button" className="menu-item" onClick={() => { downloadText(customersCsv(state), `kanakku-customers-${todayStamp()}.csv`); setExportOpen(false); }}>
            <Icon name="users" size={20} /><span>{t('customers_export')}<small>{t('customers_title')}</small></span>
          </button>
          <button type="button" className="menu-item" onClick={() => { downloadText(monthlyTotalsCsv(state), `kanakku-monthly-${todayStamp()}.csv`); setExportOpen(false); }}>
            <Icon name="chart" size={20} /><span>{t('reports_month')}<small>{t('reports_credit_vs_payment')}</small></span>
          </button>
          <button type="button" className="menu-item" onClick={() => { downloadText(agingCsv(state), `kanakku-aging-${todayStamp()}.csv`); setExportOpen(false); }}>
            <Icon name="clock" size={20} /><span>{t('reports_aging')}</span>
          </button>
          <button type="button" className="menu-item" onClick={() => { downloadText(cashBookCsv(state), `kanakku-cashbook-${todayStamp()}.csv`); setExportOpen(false); }}>
            <Icon name="wallet" size={20} /><span>{t('cashbook_title')}</span>
          </button>
          <button type="button" className="menu-item" onClick={() => void exportExcel()}>
            <Icon name="download" size={20} /><span>{t('reports_export_excel')}<small>XLSX</small></span>
          </button>
          <button type="button" className="menu-item" onClick={exportPdf}>
            <Icon name="print" size={20} /><span>{t('reports_export_pdf')}<small>{t('print')}</small></span>
          </button>
          <button type="button" className="menu-item" onClick={() => { setExportOpen(false); go('/settings/backup'); }}>
            <Icon name="shield" size={20} /><span>{t('reports_full_backup')}<small>{t('backup_export')}</small></span>
          </button>
        </div>
        <p className="tiny muted">{t('reports_private_hint')}</p>
        <Money paise={0} className="sr-only" />
      </Sheet>
    </div>
  );
}
