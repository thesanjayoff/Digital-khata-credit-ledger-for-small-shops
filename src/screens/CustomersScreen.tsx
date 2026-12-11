import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../state/AppContext';
import { useRoute, go, replace } from '../state/router';
import { Button, SearchField, Card, Tabs, Select, EmptyState, Sheet, IconButton } from '../components/ui';
import { Icon } from '../components/Icon';
import { CustomerRow } from '../components/Rows';
import { CustomerForm } from '../components/CustomerForm';
import type { Customer } from '../lib/types';
import { lastActivityAt } from '../lib/ledger';
import { displayName } from '../lib/display';

type Filter = 'all' | 'dues' | 'advance' | 'settled' | 'optedout' | 'archived';
type Sort = 'balance' | 'name' | 'recent';

export function CustomersScreen({ side = 'customer' }: { side?: Customer['side'] }) {
  const { state, t, store, lang, canAddEntries, fmt } = useApp();
  const route = useRoute();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('balance');
  const [group, setGroup] = useState('all');
  const [formOpen, setFormOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (route.query.get('new') === '1') {
      setFormOpen(true);
      replace(route.path);
    }
  }, [route.path, route.query]);

  const groups = useMemo(
    () => [...new Set(state.customers.filter((c) => c.side === side).map((c) => c.group).filter(Boolean))],
    [state.customers, side]
  );

  const rows = useMemo(() => {
    const base = side === 'supplier'
      ? state.customers.filter((c) => c.side === 'supplier')
      : store.searchCustomers('', 'customer');
    let list = query.trim()
      ? side === 'supplier'
        ? base.filter((c) => `${c.nameEn} ${c.nameTa} ${c.phone ?? ''} ${c.area ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()))
        : store.searchCustomers(query, 'customer')
      : base;
    if (filter === 'archived') list = state.customers.filter((c) => c.side === side && c.archivedAt);
    else list = list.filter((c) => !c.archivedAt);
    if (group !== 'all') list = list.filter((c) => c.group === group);
    const withBalance = list.map((customer) => ({ customer, balance: store.balanceOf(customer.id) }));
    const filtered = withBalance.filter(({ customer, balance }) => {
      if (filter === 'dues') return balance > 0;
      if (filter === 'advance') return balance < 0;
      if (filter === 'settled') return balance === 0;
      if (filter === 'optedout') return customer.optedOut;
      return true;
    });
    filtered.sort((a, b) => {
      if (sort === 'name') return displayName(a.customer, lang).localeCompare(displayName(b.customer, lang));
      if (sort === 'recent') {
        const la = lastActivityAt(state.events, a.customer.id) ?? '';
        const lb = lastActivityAt(state.events, b.customer.id) ?? '';
        return lb.localeCompare(la);
      }
      return b.balance - a.balance;
    });
    return filtered;
  }, [state.customers, state.events, side, query, filter, group, sort, lang, store]);

  const activeCustomers = state.customers.filter((c) => c.side === side && !c.archivedAt);
  const duesCount = activeCustomers.filter((c) => store.balanceOf(c.id) > 0).length;
  const totalDues = activeCustomers.reduce((sum, c) => sum + Math.max(0, store.balanceOf(c.id)), 0);

  const tabs: { value: Filter; label: string }[] = [
    { value: 'all', label: t('all') },
    { value: 'dues', label: t('owed') },
    { value: 'advance', label: t('advance') },
    { value: 'settled', label: t('settled') },
    { value: 'optedout', label: t('reminders_optout') },
    { value: 'archived', label: t('customers_archived') }
  ];

  return (
    <div className="screen">
      <header className="screen-head">
        <div>
          <h1>{side === 'supplier' ? t('suppliers') : t('customers_title')}</h1>
          <p className="subtitle">
            {side === 'supplier'
              ? t('reports_supplier_payable')
              : `${t('customers_count', { count: activeCustomers.length })} · ${t('total_dues')} ${fmt(totalDues)}`}
          </p>
        </div>
        <div className="head-actions">
          <IconButton label={t('customers_import_csv')} icon="upload" onClick={() => go('/settings/import')} />
          <IconButton label={t('more')} icon="more" onClick={() => setMenuOpen(true)} />
          <Button icon="userPlus" onClick={() => setFormOpen(true)} disabled={!canAddEntries}>
            {side === 'supplier' ? t('supplier_add') : t('customers_add')}
          </Button>
        </div>
      </header>

      <div className="toolbar">
        <SearchField value={query} onChange={setQuery} placeholder={t('customers_search_ph')} />
        <div className="toolbar-right">
          {groups.length > 0 ? (
            <Select value={group} onChange={(e) => setGroup(e.target.value)} aria-label={t('customers_group')}>
              <option value="all">{t('groups')}: {t('all')}</option>
              {groups.map((g) => <option key={g} value={g}>{g}</option>)}
            </Select>
          ) : null}
          <Select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label={t('sort_balance')}>
            <option value="balance">{t('sort_balance')}</option>
            <option value="name">{t('sort_name')}</option>
            <option value="recent">{t('sort_recent')}</option>
          </Select>
        </div>
      </div>

      <Tabs tabs={tabs} value={filter} onChange={setFilter} />

      {filter === 'dues' && duesCount === 0 ? (
        <EmptyState icon="check" title={t('reports_no_dues')} body={t('customers_no_results')} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon="users"
          title={t('customers_no_results')}
          body={t('entry_no_customers')}
          action={canAddEntries ? <Button icon="userPlus" onClick={() => setFormOpen(true)}>{t('customers_add')}</Button> : undefined}
        />
      ) : (
        <Card className="list-card">
          {rows.map(({ customer }) => <CustomerRow key={customer.id} customer={customer} />)}
        </Card>
      )}

      <p className="tiny muted end-note">{rows.length} {t('customers_title').toLowerCase()}</p>

      <CustomerForm open={formOpen} onClose={() => setFormOpen(false)} side={side} />

      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title={t('more')} size="sm">
        <div className="menu-list">
          <button type="button" className="menu-item" onClick={() => { setMenuOpen(false); go('/settings/import'); }}>
            <Icon name="upload" size={20} />
            <span>{t('customers_import_csv')}<small>{t('customers_import_hint')}</small></span>
          </button>
          <button type="button" className="menu-item" onClick={() => { setMenuOpen(false); go('/reports'); }}>
            <Icon name="download" size={20} />
            <span>{t('reports_export_csv')}<small>{t('customers_export')}</small></span>
          </button>
          <button type="button" className="menu-item" onClick={() => { setMenuOpen(false); go('/settings/data'); }}>
            <Icon name="backup" size={20} />
            <span>{t('backup_title')}<small>{t('backup_auto')}</small></span>
          </button>
        </div>
      </Sheet>
    </div>
  );
}
