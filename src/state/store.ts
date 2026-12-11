import { APP_CONFIG } from '../config';
import { defaultSettings, emptyState } from '../lib/defaults';
import { LocalDB, getAllEncrypted, putEncrypted, putManyEncrypted } from '../lib/db';
import {
  buildEvent,
  buildReversal,
  computeBalance,
  findPossibleDuplicates,
  isFinancialEvent,
  lastReversibleEntry,
  type EventDraft
} from '../lib/ledger';
import { createMasterKeyRaw, importMasterKey, unwrapMasterKey, wrapMasterKey, encryptBackup, decryptBackup, type BackupEnvelope } from '../lib/crypto';
import { randomId } from '../lib/ids';
import { generateDemo } from '../lib/demo';
import { matchCustomer, normalizePhone, sanitizeText, similarity } from '../lib/text';
import type { KeyRecord } from '../lib/db';
import type {
  AppEvent,
  AppState,
  CashBookDay,
  ConflictRecord,
  Customer,
  GstInvoice,
  MetaKind,
  PromiseRecord,
  ReminderLog,
  ReminderRule,
  Settings,
  SnapshotMeta,
  StatementResponse,
  StatementShare,
  StoredEventMeta,
  StoredFinancialEvent
} from '../lib/types';

export interface Toast {
  id: string;
  message: string;
  tone: 'ok' | 'warn' | 'error';
}

export interface StoreView {
  state: AppState;
  locked: boolean;
  initializing: boolean;
  online: boolean;
  toasts: Toast[];
}

export interface CustomerInput {
  side?: Customer['side'];
  nameEn: string;
  nameTa: string;
  phone?: string;
  area?: string;
  group?: string;
  creditLimitPaise?: number;
  notes?: string;
  preferredLang?: 'ta' | 'en';
  optedOut?: boolean;
  status?: Customer['status'];
}

const LANG_KEY = 'kanakku.lang';

function cachedLanguage(): 'en' | 'ta' {
  try {
    const value = localStorage.getItem(LANG_KEY);
    if (value === 'ta' || value === 'en') return value;
  } catch {
    /* ignore */
  }
  return APP_CONFIG.defaultLanguage;
}

function sortEvents(events: AppEvent[]): AppEvent[] {
  return [...events].sort((a, b) => (a.occurredAt === b.occurredAt ? (a.id < b.id ? -1 : 1) : a.occurredAt < b.occurredAt ? -1 : 1));
}

interface SnapshotRecord {
  id: string;
  at: string;
  size: number;
  state: Omit<AppState, 'snapshots' | 'loaded'>;
}

export class AppStore {
  private db = new LocalDB();
  private masterKey: CryptoKey | null = null;
  private rawKey: string | null = null;
  private keyRecord: KeyRecord | null = null;
  private initPromise: Promise<void> | null = null;
  private writeCount = 0;
  private lockTimer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<() => void>();
  view: StoreView = {
    state: emptyState(defaultSettings({ language: cachedLanguage() })),
    locked: false,
    initializing: true,
    online: typeof navigator === 'undefined' ? true : navigator.onLine,
    toasts: []
  };

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getView = (): StoreView => this.view;

  private notify(): void {
    for (const listener of this.listeners) listener();
  }

  private setView(patch: Partial<StoreView>): void {
    this.view = { ...this.view, ...patch };
    this.notify();
  }

  toast(message: string, tone: Toast['tone'] = 'ok'): void {
    const id = randomId('toast');
    const toasts = [...this.view.toasts, { id, message, tone }];
    this.setView({ toasts });
    setTimeout(() => {
      this.setView({ toasts: this.view.toasts.filter((t) => t.id !== id) });
    }, tone === 'error' ? 6000 : 3500);
  }

  private commitState(patch: Partial<AppState>): void {
    this.setView({ state: { ...this.view.state, ...patch } });
    this.writeCount++;
    if (this.writeCount > 0 && this.writeCount % 60 === 0) {
      void this.saveSnapshot(true);
    }
  }

  setOnline(online: boolean): void {
    this.setView({ online });
  }

  async init(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = this.doInit();
    return this.initPromise;
  }

  private async doInit(): Promise<void> {
    try {
      await this.db.open();
      this.keyRecord = (await this.db.get<KeyRecord>('keys', 'master')) ?? null;
      if (!this.keyRecord) {
        const raw = await createMasterKeyRaw();
        this.keyRecord = { v: 1, raw };
        await this.db.put('keys', 'master', this.keyRecord);
      }
      if (this.keyRecord.wrapped) {
        this.setView({
          locked: true,
          initializing: false,
          state: emptyState(defaultSettings({ language: cachedLanguage(), appLockEnabled: true }))
        });
        return;
      }
      if (!this.keyRecord.raw) throw new Error('missing_key');
      this.rawKey = this.keyRecord.raw;
      this.masterKey = await importMasterKey(this.rawKey);
      await this.loadAll();
    } catch (error) {
      this.setView({
        initializing: false,
        state: { ...this.view.state, loaded: true },
        toasts: [
          ...this.view.toasts,
          { id: randomId('toast'), message: (error as Error).message || 'Could not open the ledger', tone: 'error' }
        ]
      });
    }
  }

  private async loadAll(): Promise<void> {
    if (!this.masterKey) throw new Error('locked');
    const settingsRecord = await this.db.get<{ env: unknown }>('kv', 'settings');
    let settings: Settings | undefined;
    if (settingsRecord) {
      const { decryptJson } = await import('../lib/crypto');
      settings = await decryptJson<Settings>(this.masterKey, settingsRecord.env as never);
    }
    const [customers, events, promises, reminderRules, reminderLogs, statements, responses, conflicts, cashBook, invoices] =
      await Promise.all([
        getAllEncrypted<Customer>(this.db, 'customers', this.masterKey),
        getAllEncrypted<AppEvent>(this.db, 'events', this.masterKey),
        getAllEncrypted<PromiseRecord>(this.db, 'promises', this.masterKey),
        getAllEncrypted<ReminderRule>(this.db, 'reminderRules', this.masterKey),
        getAllEncrypted<ReminderLog>(this.db, 'reminderLogs', this.masterKey),
        getAllEncrypted<StatementShare>(this.db, 'statements', this.masterKey),
        getAllEncrypted<StatementResponse>(this.db, 'responses', this.masterKey),
        getAllEncrypted<ConflictRecord>(this.db, 'conflicts', this.masterKey),
        getAllEncrypted<CashBookDay>(this.db, 'cashBook', this.masterKey),
        getAllEncrypted<GstInvoice>(this.db, 'invoices', this.masterKey)
      ]);

    const isFresh = !settings;
    if (!settings) {
      settings = defaultSettings({
        language: cachedLanguage(),
        shopName: 'Sri Lakshmi Stores',
        shopNameTa: 'ஸ்ரீ லக்ஷ்மி ஸ்டோர்ஸ்',
        ownerName: 'Kumar',
        phone: '+919876543210',
        address: '12, Market Road, Coimbatore',
        upiId: 'srilakshmistores@okaxis',
        upiName: 'Sri Lakshmi Stores',
        hasSeededDemo: false
      });
    }
    if (isFresh || (!settings.hasSeededDemo && customers.length === 0 && events.length === 0)) {
      const demo = generateDemo(Date.now(), settings.shopName || 'Sri Lakshmi Stores');
      await putManyEncrypted(this.db, 'customers', demo.customers, this.masterKey);
      await putManyEncrypted(this.db, 'events', demo.events, this.masterKey);
      await putManyEncrypted(this.db, 'promises', demo.promises, this.masterKey);
      await putManyEncrypted(this.db, 'reminderRules', demo.reminderRules, this.masterKey);
      await putManyEncrypted(this.db, 'reminderLogs', demo.reminderLogs, this.masterKey);
      await putManyEncrypted(this.db, 'statements', demo.statements, this.masterKey);
      await putManyEncrypted(this.db, 'responses', demo.responses, this.masterKey);
      await putManyEncrypted(this.db, 'cashBook', demo.cashBook, this.masterKey, (d) => d.date);
      await putManyEncrypted(this.db, 'invoices', demo.invoices, this.masterKey);
      customers.push(...demo.customers);
      events.push(...demo.events);
      promises.push(...demo.promises);
      reminderRules.push(...demo.reminderRules);
      reminderLogs.push(...demo.reminderLogs);
      statements.push(...demo.statements);
      responses.push(...demo.responses);
      cashBook.push(...demo.cashBook);
      invoices.push(...demo.invoices);
      settings.hasSeededDemo = true;
      await putEncrypted(this.db, 'kv', 'settings', settings, this.masterKey);
    }
    try {
      localStorage.setItem(LANG_KEY, settings.language);
    } catch {
      /* ignore */
    }

    const snapshots = await this.loadSnapshots();
    const state: AppState = {
      settings,
      customers: customers.sort((a, b) => a.nameEn.localeCompare(b.nameEn)),
      events: sortEvents(events),
      promises,
      reminderRules,
      reminderLogs,
      statements,
      responses,
      conflicts,
      cashBook,
      invoices,
      snapshots,
      loaded: true,
      demo: customers.some((c) => c.id.startsWith('demo-'))
    };
    this.setView({ state, locked: false, initializing: false });
    await this.maybeAutoSnapshot();
  }

  private async loadSnapshots(): Promise<SnapshotMeta[]> {
    if (!this.masterKey) return [];
    const records = await getAllEncrypted<SnapshotRecord>(this.db, 'snapshots', this.masterKey);
    return records
      .map((r) => ({ id: r.id, at: r.at, size: r.size }))
      .sort((a, b) => (a.at < b.at ? 1 : -1));
  }

  private async maybeAutoSnapshot(): Promise<void> {
    const latest = this.view.state.snapshots[0];
    if (latest && Date.now() - Date.parse(latest.at) < 24 * 60 * 60 * 1000) return;
    await this.saveSnapshot(true);
  }

  async unlock(pin: string): Promise<boolean> {
    try {
      const record = this.keyRecord ?? (await this.db.get<KeyRecord>('keys', 'master'));
      if (!record?.wrapped) return false;
      const raw = await unwrapMasterKey(record.wrapped, pin);
      this.rawKey = raw;
      this.masterKey = await importMasterKey(raw);
      await this.loadAll();
      return true;
    } catch {
      return false;
    }
  }

  lock(): void {
    if (!this.view.state.settings.appLockEnabled) return;
    this.rawKey = null;
    this.masterKey = null;
    this.clearLockTimer();
    this.setView({
      locked: true,
      state: emptyState(
        defaultSettings({
          language: this.view.state.settings.language,
          appLockEnabled: true,
          hasSeededDemo: true
        })
      )
    });
  }

  scheduleAutoLock(onLock: () => void): void {
    this.clearLockTimer();
    if (!this.view.state.settings.appLockEnabled || this.view.locked) return;
    this.lockTimer = setTimeout(onLock, APP_CONFIG.autoLockMs);
  }

  private clearLockTimer(): void {
    if (this.lockTimer) {
      clearTimeout(this.lockTimer);
      this.lockTimer = null;
    }
  }

  async setPin(pin: string): Promise<void> {
    if (!/^\d{4,8}$/.test(pin)) throw new Error('pin_invalid');
    if (!this.rawKey) throw new Error('locked');
    const wrapped = await wrapMasterKey(this.rawKey, pin);
    this.keyRecord = { v: 1, wrapped };
    await this.db.put('keys', 'master', this.keyRecord);
    await this.updateSettings({ appLockEnabled: true });
    this.toast('PIN set', 'ok');
  }

  async removePin(): Promise<void> {
    if (!this.rawKey) throw new Error('locked');
    this.keyRecord = { v: 1, raw: this.rawKey };
    await this.db.put('keys', 'master', this.keyRecord);
    await this.updateSettings({ appLockEnabled: false });
  }

  private canManage(): boolean {
    return this.view.state.settings.userRole === 'owner';
  }

  private canAddEntries(): boolean {
    return this.view.state.settings.userRole !== 'accountant';
  }

  private assertManager(): void {
    if (!this.canManage()) throw new Error('role_read_only');
  }

  async updateSettings(patch: Partial<Settings>): Promise<void> {
    if (!this.masterKey) throw new Error('locked');
    if (
      'userRole' in patch &&
      patch.userRole !== this.view.state.settings.userRole &&
      this.view.state.settings.userRole !== 'owner'
    ) {
      throw new Error('role_read_only');
    }
    const settings = { ...this.view.state.settings, ...patch };
    await putEncrypted(this.db, 'kv', 'settings', settings, this.masterKey);
    try {
      localStorage.setItem(LANG_KEY, settings.language);
    } catch {
      /* ignore */
    }
    this.commitState({ settings });
  }

  findDuplicates(input: { nameEn?: string; nameTa?: string; phone?: string; side?: Customer['side'] }): Customer[] {
    const side = input.side ?? 'customer';
    return this.view.state.customers.filter((c) => {
      if (c.archivedAt || c.side !== side) return false;
      if (input.phone && c.phone && normalizePhone(input.phone) === normalizePhone(c.phone)) return true;
      const names = [input.nameEn ?? '', input.nameTa ?? ''].filter((n) => n.trim().length > 1);
      return names.some((n) => Math.max(similarity(n, c.nameEn), similarity(n, c.nameTa)) > 0.84);
    });
  }

  async addCustomer(input: CustomerInput): Promise<Customer> {
    if (!this.canAddEntries()) throw new Error('role_read_only');
    if (!this.masterKey) throw new Error('locked');
    const now = new Date().toISOString();
    const nameEn = sanitizeText(input.nameEn || input.nameTa, 120);
    const nameTa = sanitizeText(input.nameTa || input.nameEn, 120);
    if (!nameEn && !nameTa) throw new Error('name_required');
    const customer: Customer = {
      id: randomId('cust_'),
      side: input.side ?? 'customer',
      nameEn: nameEn || nameTa,
      nameTa: nameTa || nameEn,
      phone: input.phone ? normalizePhone(input.phone) : undefined,
      area: input.area ? sanitizeText(input.area, 200) : undefined,
      group: sanitizeText(input.group || 'regular', 40) || 'regular',
      creditLimitPaise: input.creditLimitPaise && input.creditLimitPaise > 0 ? Math.trunc(input.creditLimitPaise) : undefined,
      notes: input.notes ? sanitizeText(input.notes, 2000) : undefined,
      preferredLang: input.preferredLang ?? (this.view.state.settings.language === 'ta' ? 'ta' : 'en'),
      optedOut: Boolean(input.optedOut),
      status: input.status ?? 'active',
      createdAt: now,
      updatedAt: now,
      rev: 1,
      updatedBy: this.view.state.settings.deviceId,
      parentRev: 0
    };
    await putEncrypted(this.db, 'customers', customer.id, customer, this.masterKey);
    this.commitState({ customers: [...this.view.state.customers, customer] });
    return customer;
  }

  async updateCustomer(id: string, patch: Partial<CustomerInput>): Promise<Customer> {
    this.assertManager();
    if (!this.masterKey) throw new Error('locked');
    const existing = this.view.state.customers.find((c) => c.id === id);
    if (!existing) throw new Error('customer_missing');
    const updated: Customer = {
      ...existing,
      nameEn: patch.nameEn !== undefined ? sanitizeText(patch.nameEn || patch.nameTa || existing.nameEn, 120) : existing.nameEn,
      nameTa: patch.nameTa !== undefined ? sanitizeText(patch.nameTa || patch.nameEn || existing.nameTa, 120) : existing.nameTa,
      phone: patch.phone !== undefined ? (patch.phone ? normalizePhone(patch.phone) : undefined) : existing.phone,
      area: patch.area !== undefined ? (patch.area ? sanitizeText(patch.area, 200) : undefined) : existing.area,
      group: patch.group !== undefined ? sanitizeText(patch.group, 40) || 'regular' : existing.group,
      creditLimitPaise:
        patch.creditLimitPaise !== undefined
          ? patch.creditLimitPaise && patch.creditLimitPaise > 0
            ? Math.trunc(patch.creditLimitPaise)
            : undefined
          : existing.creditLimitPaise,
      notes: patch.notes !== undefined ? (patch.notes ? sanitizeText(patch.notes, 2000) : undefined) : existing.notes,
      preferredLang: patch.preferredLang ?? existing.preferredLang,
      optedOut: patch.optedOut ?? existing.optedOut,
      status: patch.status ?? existing.status,
      updatedAt: new Date().toISOString(),
      updatedBy: this.view.state.settings.deviceId,
      rev: existing.rev + 1,
      parentRev: existing.rev
    };
    await putEncrypted(this.db, 'customers', updated.id, updated, this.masterKey);
    this.commitState({
      customers: this.view.state.customers.map((c) => (c.id === id ? updated : c))
    });
    return updated;
  }

  async setArchived(id: string, archived: boolean): Promise<void> {
    this.assertManager();
    if (!this.masterKey) throw new Error('locked');
    const existing = this.view.state.customers.find((c) => c.id === id);
    if (!existing) return;
    const updated: Customer = {
      ...existing,
      archivedAt: archived ? new Date().toISOString() : undefined,
      updatedAt: new Date().toISOString(),
      updatedBy: this.view.state.settings.deviceId,
      rev: existing.rev + 1,
      parentRev: existing.rev
    };
    await putEncrypted(this.db, 'customers', updated.id, updated, this.masterKey);
    this.commitState({ customers: this.view.state.customers.map((c) => (c.id === id ? updated : c)) });
  }

  async deleteCustomerPersonalData(id: string): Promise<void> {
    this.assertManager();
    if (!this.masterKey) throw new Error('locked');
    const existing = this.view.state.customers.find((c) => c.id === id);
    if (!existing) return;
    const now = new Date().toISOString();
    const updated: Customer = {
      ...existing,
      nameEn: `Deleted customer ${existing.id.slice(-4)}`,
      nameTa: `நீக்கப்பட்ட வாடிக்கையாளர் ${existing.id.slice(-4)}`,
      phone: undefined,
      area: undefined,
      notes: undefined,
      creditLimitPaise: undefined,
      deletedAt: now,
      updatedAt: now,
      updatedBy: this.view.state.settings.deviceId,
      rev: existing.rev + 1,
      parentRev: existing.rev
    };
    await putEncrypted(this.db, 'customers', updated.id, updated, this.masterKey);

    const changedEvents: AppEvent[] = [];
    for (const event of this.view.state.events) {
      if (event.counterpartyId !== id) continue;
      if (isFinancialEvent(event)) continue;
      if (!event.payload) continue;
      const stripped: StoredEventMeta = { ...event, payload: undefined };
      await putEncrypted(this.db, 'events', event.id, stripped, this.masterKey);
      changedEvents.push(stripped);
    }
    const eventMap = new Map(changedEvents.map((e) => [e.id, e]));

    const changedResponses: StatementResponse[] = [];
    for (const response of this.view.state.responses.filter((r) => r.counterpartyId === id && r.message)) {
      const clean = { ...response, message: undefined };
      await putEncrypted(this.db, 'responses', response.id, clean, this.masterKey);
      changedResponses.push(clean);
    }
    const responseMap = new Map(changedResponses.map((r) => [r.id, r]));

    const revoked = this.view.state.statements
      .filter((s) => s.counterpartyId === id && !s.revokedAt)
      .map((s) => ({ ...s, revokedAt: now }));
    for (const s of revoked) await putEncrypted(this.db, 'statements', s.id, s, this.masterKey);
    const statementMap = new Map(revoked.map((s) => [s.id, s]));

    this.commitState({
      customers: this.view.state.customers.map((c) => (c.id === id ? updated : c)),
      events: this.view.state.events.map((e) => eventMap.get(e.id) ?? e),
      responses: this.view.state.responses.map((r) => responseMap.get(r.id) ?? r),
      statements: this.view.state.statements.map((s) => statementMap.get(s.id) ?? s)
    });
  }

  async addEntry(draft: EventDraft): Promise<StoredFinancialEvent> {
    if (!this.canAddEntries()) throw new Error('role_read_only');
    if (!this.masterKey) throw new Error('locked');
    const settings = this.view.state.settings;
    if (settings.userRole === 'staff' && !['credit', 'payment', 'opening'].includes(draft.kind)) {
      throw new Error('role_restricted');
    }
    const event = buildEvent(
      {
        ...draft,
        deviceId: settings.deviceId,
        userName: settings.userName || settings.ownerName || 'Shopkeeper'
      },
      {
        events: this.view.state.events,
        counterparties: this.view.state.customers,
        maxAmountPaise: APP_CONFIG.maxRemoteAmountPaise
      },
      { idFactory: () => randomId('evt_') }
    );
    await putEncrypted(this.db, 'events', event.id, event, this.masterKey);
    this.commitState({ events: sortEvents([...this.view.state.events, event]) });
    return event;
  }

  async reverseEntry(id: string, reason: string): Promise<StoredFinancialEvent> {
    this.assertManager();
    if (!this.masterKey) throw new Error('locked');
    const settings = this.view.state.settings;
    const reversal = buildReversal(id, reason, {
      events: this.view.state.events,
      counterparties: this.view.state.customers
    }, {
      idFactory: () => randomId('evt_'),
      deviceId: settings.deviceId,
      userName: settings.userName
    });
    await putEncrypted(this.db, 'events', reversal.id, reversal, this.masterKey);
    this.commitState({ events: sortEvents([...this.view.state.events, reversal]) });
    return reversal;
  }

  async undoLast(reason: string): Promise<StoredFinancialEvent | undefined> {
    if (!this.canAddEntries()) return undefined;
    const settings = this.view.state.settings;
    const windowStart = Date.now() - APP_CONFIG.undoWindowMs;
    const reversed = new Set(
      this.view.state.events
        .filter((e) => isFinancialEvent(e) && e.kind === 'reversal')
        .map((e) => (e as StoredFinancialEvent).reverses)
    );
    const candidates = this.view.state.events
      .filter(isFinancialEvent)
      .filter(
        (e) =>
          e.kind !== 'reversal' &&
          !reversed.has(e.id) &&
          e.deviceId === settings.deviceId &&
          Date.parse(e.recordedAt) >= windowStart
      )
      .sort((a, b) => (a.recordedAt < b.recordedAt ? -1 : 1));
    const target = candidates[candidates.length - 1] ?? lastReversibleEntry(this.view.state.events);
    if (!target || Date.parse(target.recordedAt) < windowStart) return undefined;
    if (!this.masterKey) return undefined;
    const reversal = buildReversal(target.id, reason, {
      events: this.view.state.events,
      counterparties: this.view.state.customers
    }, {
      idFactory: () => randomId('evt_'),
      deviceId: settings.deviceId,
      userName: settings.userName
    });
    await putEncrypted(this.db, 'events', reversal.id, reversal, this.masterKey);
    this.commitState({ events: sortEvents([...this.view.state.events, reversal]) });
    return reversal;
  }

  async addMeta(kind: MetaKind, counterpartyId: string, payload?: Record<string, unknown>): Promise<StoredEventMeta> {
    if (!this.masterKey) throw new Error('locked');
    const now = new Date().toISOString();
    const event: StoredEventMeta = {
      id: randomId('meta_'),
      kind,
      counterpartyId,
      occurredAt: now,
      recordedAt: now,
      deviceId: this.view.state.settings.deviceId,
      userName: this.view.state.settings.userName,
      payload
    };
    await putEncrypted(this.db, 'events', event.id, event, this.masterKey);
    this.commitState({ events: sortEvents([...this.view.state.events, event]) });
    return event;
  }

  async addPromise(input: { counterpartyId: string; date: string; amountPaise?: number; note?: string }): Promise<PromiseRecord> {
    if (!this.masterKey) throw new Error('locked');
    const promise: PromiseRecord = {
      id: randomId('prom_'),
      counterpartyId: input.counterpartyId,
      date: input.date,
      amountPaise: input.amountPaise,
      note: input.note ? sanitizeText(input.note, 300) : undefined,
      createdAt: new Date().toISOString(),
      status: 'open'
    };
    await putEncrypted(this.db, 'promises', promise.id, promise, this.masterKey);
    await this.addMeta('promise', input.counterpartyId, { date: promise.date, amountPaise: promise.amountPaise });
    this.commitState({ promises: [...this.view.state.promises, promise] });
    return promise;
  }

  async setPromiseStatus(id: string, status: PromiseRecord['status']): Promise<void> {
    if (!this.masterKey) throw new Error('locked');
    const promise = this.view.state.promises.find((p) => p.id === id);
    if (!promise) return;
    const updated = { ...promise, status };
    await putEncrypted(this.db, 'promises', updated.id, updated, this.masterKey);
    if (status === 'kept' || status === 'broken') {
      await this.addMeta(status === 'kept' ? 'promise_kept' : 'promise_broken', promise.counterpartyId, {
        date: promise.date
      });
    }
    this.commitState({ promises: this.view.state.promises.map((p) => (p.id === id ? updated : p)) });
  }

  async recordReminder(input: {
    counterpartyId: string;
    channel: ReminderLog['channel'];
    templateId: string;
    tone: string;
    language: 'ta' | 'en';
  }): Promise<void> {
    if (!this.masterKey) throw new Error('locked');
    const log: ReminderLog = {
      id: randomId('remlog_'),
      counterpartyId: input.counterpartyId,
      channel: input.channel,
      templateId: input.templateId,
      tone: input.tone,
      language: input.language,
      at: new Date().toISOString()
    };
    await putEncrypted(this.db, 'reminderLogs', log.id, log, this.masterKey);
    await this.addMeta('reminder', input.counterpartyId, {
      channel: input.channel,
      templateId: input.templateId,
      tone: input.tone
    });
    this.commitState({ reminderLogs: [...this.view.state.reminderLogs, log] });
  }

  async saveRule(rule: ReminderRule): Promise<void> {
    this.assertManager();
    if (!this.masterKey) throw new Error('locked');
    await putEncrypted(this.db, 'reminderRules', rule.id, rule, this.masterKey);
    const exists = this.view.state.reminderRules.some((r) => r.id === rule.id);
    this.commitState({
      reminderRules: exists
        ? this.view.state.reminderRules.map((r) => (r.id === rule.id ? rule : r))
        : [...this.view.state.reminderRules, rule]
    });
  }

  async deleteRule(id: string): Promise<void> {
    this.assertManager();
    await this.db.delete('reminderRules', id);
    this.commitState({ reminderRules: this.view.state.reminderRules.filter((r) => r.id !== id) });
  }

  async addStatementShare(input: Omit<StatementShare, 'id' | 'createdAt'>): Promise<StatementShare> {
    if (!this.masterKey) throw new Error('locked');
    const share: StatementShare = { ...input, id: randomId('stmt_'), createdAt: new Date().toISOString() };
    await putEncrypted(this.db, 'statements', share.id, share, this.masterKey);
    this.commitState({ statements: [...this.view.state.statements, share] });
    return share;
  }

  async revokeStatement(id: string): Promise<void> {
    if (!this.masterKey) throw new Error('locked');
    const share = this.view.state.statements.find((s) => s.id === id);
    if (!share) return;
    const updated = { ...share, revokedAt: new Date().toISOString() };
    await putEncrypted(this.db, 'statements', updated.id, updated, this.masterKey);
    this.commitState({ statements: this.view.state.statements.map((s) => (s.id === id ? updated : s)) });
  }

  async addResponse(response: Omit<StatementResponse, 'id'>): Promise<void> {
    if (!this.masterKey) throw new Error('locked');
    const full: StatementResponse = { ...response, id: randomId('resp_') };
    await putEncrypted(this.db, 'responses', full.id, full, this.masterKey);
    if (full.kind === 'confirmation' || full.kind === 'dispute') {
      await this.addMeta(full.kind, full.counterpartyId, { responseId: full.id, entryId: full.entryId });
    }
    this.commitState({ responses: [...this.view.state.responses, full] });
  }

  async resolveResponse(id: string, resolution: string): Promise<void> {
    this.assertManager();
    if (!this.masterKey) throw new Error('locked');
    const response = this.view.state.responses.find((r) => r.id === id);
    if (!response) return;
    const updated: StatementResponse = {
      ...response,
      resolvedAt: new Date().toISOString(),
      resolution: sanitizeText(resolution, 500)
    };
    await putEncrypted(this.db, 'responses', updated.id, updated, this.masterKey);
    await this.addMeta('dispute_resolved', response.counterpartyId, { responseId: id });
    this.commitState({ responses: this.view.state.responses.map((r) => (r.id === id ? updated : r)) });
  }

  async saveCashBook(day: CashBookDay): Promise<void> {
    this.assertManager();
    if (!this.masterKey) throw new Error('locked');
    await putEncrypted(this.db, 'cashBook', day.date, day, this.masterKey);
    const exists = this.view.state.cashBook.some((d) => d.date === day.date);
    this.commitState({
      cashBook: exists
        ? this.view.state.cashBook.map((d) => (d.date === day.date ? day : d))
        : [...this.view.state.cashBook, day]
    });
  }

  async saveInvoice(invoice: GstInvoice): Promise<void> {
    if (!this.canAddEntries()) throw new Error('role_read_only');
    if (!this.masterKey) throw new Error('locked');
    await putEncrypted(this.db, 'invoices', invoice.id, invoice, this.masterKey);
    const exists = this.view.state.invoices.some((i) => i.id === invoice.id);
    this.commitState({
      invoices: exists
        ? this.view.state.invoices.map((i) => (i.id === invoice.id ? invoice : i))
        : [...this.view.state.invoices, invoice]
    });
  }

  async addConflict(conflict: ConflictRecord): Promise<void> {
    if (!this.masterKey) throw new Error('locked');
    await putEncrypted(this.db, 'conflicts', conflict.id, conflict, this.masterKey);
    this.commitState({ conflicts: [...this.view.state.conflicts, conflict] });
  }

  async resolveConflict(id: string, keep: 'local' | 'remote'): Promise<void> {
    this.assertManager();
    if (!this.masterKey) throw new Error('locked');
    const conflict = this.view.state.conflicts.find((c) => c.id === id);
    if (!conflict) return;
    const chosen = keep === 'local' ? conflict.local : conflict.remote;
    const merged: Customer = {
      ...chosen,
      updatedAt: new Date().toISOString(),
      updatedBy: this.view.state.settings.deviceId,
      rev: Math.max(conflict.localRev, conflict.remoteRev) + 1,
      parentRev: Math.max(conflict.localRev, conflict.remoteRev)
    };
    await putEncrypted(this.db, 'customers', merged.id, merged, this.masterKey);
    const updated = { ...conflict, resolvedAt: new Date().toISOString() };
    await putEncrypted(this.db, 'conflicts', id, updated, this.masterKey);
    this.commitState({
      customers: this.view.state.customers.map((c) => (c.id === merged.id ? merged : c)),
      conflicts: this.view.state.conflicts.map((c) => (c.id === id ? updated : c))
    });
  }

  async clearDemoData(): Promise<void> {
    this.assertManager();
    if (!this.masterKey) throw new Error('locked');
    const demo = this.view.state;
    for (const c of demo.customers.filter((c) => c.id.startsWith('demo-'))) {
      await this.db.delete('customers', c.id);
    }
    for (const e of demo.events.filter((e) => e.id.startsWith('demo-'))) {
      await this.db.delete('events', e.id);
    }
    for (const p of demo.promises.filter((p) => p.id.startsWith('demo-'))) await this.db.delete('promises', p.id);
    for (const r of demo.reminderRules.filter((r) => r.id.startsWith('demo-'))) await this.db.delete('reminderRules', r.id);
    for (const r of demo.reminderLogs.filter((r) => r.id.startsWith('demo-'))) await this.db.delete('reminderLogs', r.id);
    for (const s of demo.statements.filter((s) => s.id.startsWith('demo-'))) await this.db.delete('statements', s.id);
    for (const r of demo.responses.filter((r) => r.id.startsWith('demo-'))) await this.db.delete('responses', r.id);
    for (const i of demo.invoices.filter((i) => i.id.startsWith('demo-'))) await this.db.delete('invoices', i.id);
    for (const d of demo.cashBook.filter((d) => d.deviceId === 'demo-device')) await this.db.delete('cashBook', d.date);
    const settings = { ...demo.settings, hasSeededDemo: true };
    await putEncrypted(this.db, 'kv', 'settings', settings, this.masterKey);
    this.commitState({
      settings,
      customers: demo.customers.filter((c) => !c.id.startsWith('demo-')),
      events: demo.events.filter((e) => !e.id.startsWith('demo-')),
      promises: demo.promises.filter((p) => !p.id.startsWith('demo-')),
      reminderRules: demo.reminderRules.filter((r) => !r.id.startsWith('demo-')),
      reminderLogs: demo.reminderLogs.filter((r) => !r.id.startsWith('demo-')),
      statements: demo.statements.filter((s) => !s.id.startsWith('demo-')),
      responses: demo.responses.filter((r) => !r.id.startsWith('demo-')),
      invoices: demo.invoices.filter((i) => !i.id.startsWith('demo-')),
      cashBook: demo.cashBook.filter((d) => d.deviceId !== 'demo-device'),
      demo: false
    });
  }

  async wipeAll(): Promise<void> {
    await this.db.wipe();
    const raw = await createMasterKeyRaw();
    this.rawKey = raw;
    this.masterKey = await importMasterKey(raw);
    this.keyRecord = { v: 1, raw };
    await this.db.put('keys', 'master', this.keyRecord);
    const settings = defaultSettings({
      language: this.view.state.settings.language,
      onboardingDone: false,
      hasSeededDemo: true
    });
    await putEncrypted(this.db, 'kv', 'settings', settings, this.masterKey);
    this.setView({ state: { ...emptyState(settings), loaded: true }, locked: false });
  }

  async saveSnapshot(silent = false): Promise<void> {
    if (!this.masterKey) return;
    const state = this.view.state;
    const payload = {
      settings: state.settings,
      customers: state.customers,
      events: state.events,
      promises: state.promises,
      reminderRules: state.reminderRules,
      reminderLogs: state.reminderLogs,
      statements: state.statements,
      responses: state.responses,
      conflicts: state.conflicts,
      cashBook: state.cashBook,
      invoices: state.invoices,
      demo: state.demo
    };
    const json = JSON.stringify(payload);
    const record: SnapshotRecord = {
      id: `snap_${Date.now()}_${randomId().slice(0, 6)}`,
      at: new Date().toISOString(),
      size: json.length,
      state: JSON.parse(json)
    };
    await putEncrypted(this.db, 'snapshots', record.id, record, this.masterKey);
    const metas = [{ id: record.id, at: record.at, size: record.size }, ...state.snapshots]
      .sort((a, b) => (a.at < b.at ? 1 : -1))
      .slice(0, 5);
    for (const old of state.snapshots.filter((s) => !metas.some((m) => m.id === s.id))) {
      await this.db.delete('snapshots', old.id);
    }
    this.commitState({ snapshots: metas });
    if (!silent) this.toast('Snapshot saved');
  }

  async restoreSnapshot(id: string): Promise<void> {
    if (!this.masterKey) throw new Error('locked');
    const record = await this.db.get<{ env: unknown }>('snapshots', id);
    if (!record) throw new Error('snapshot_missing');
    const { decryptJson } = await import('../lib/crypto');
    const snapshot = await decryptJson<SnapshotRecord>(this.masterKey, record.env as never);
    await this.replaceStateWith(snapshot.state, false);
    this.toast('Snapshot restored');
  }

  exportStateJson(): string {
    const s = this.view.state;
    return JSON.stringify(
      {
        format: 'kanakku-state',
        version: 1,
        exportedAt: new Date().toISOString(),
        state: {
          settings: s.settings,
          customers: s.customers,
          events: s.events,
          promises: s.promises,
          reminderRules: s.reminderRules,
          reminderLogs: s.reminderLogs,
          statements: s.statements,
          responses: s.responses,
          conflicts: s.conflicts,
          cashBook: s.cashBook,
          invoices: s.invoices,
          demo: s.demo
        }
      },
      null,
      2
    );
  }

  async createBackup(passphrase: string): Promise<BackupEnvelope> {
    const payload = JSON.parse(this.exportStateJson()) as Record<string, unknown>;
    return encryptBackup(payload, passphrase, APP_CONFIG.appName);
  }

  async restoreBackup(envelope: BackupEnvelope, passphrase: string): Promise<void> {
    const payload = await decryptBackup<{ format: string; version: number; state: Partial<AppState> }>(envelope, passphrase);
    if (payload?.format !== 'kanakku-state' || !payload.state) throw new Error('backup_invalid');
    await this.saveSnapshot(true);
    await this.replaceStateWith(payload.state, true);
    this.toast('Backup restored');
  }

  private async replaceStateWith(incoming: Partial<AppState>, restoringBackup: boolean): Promise<void> {
    if (!this.masterKey) throw new Error('locked');
    const current = this.view.state;
    const settings: Settings = {
      ...defaultSettings(),
      ...(incoming.settings ?? current.settings),
      deviceId: current.settings.deviceId,
      deviceName: current.settings.deviceName,
      userRole: current.settings.userRole,
      appLockEnabled: current.settings.appLockEnabled,
      hasSeededDemo: true
    };
    const cleanedCustomers = (incoming.customers ?? []).filter(
      (c): c is Customer => Boolean(c && typeof c.id === 'string' && typeof c.nameEn === 'string')
    );
    const cleanedEvents = (incoming.events ?? []).filter(
      (e): e is AppEvent => Boolean(e && typeof e.id === 'string' && typeof e.counterpartyId === 'string')
    );
    const promises = (incoming.promises ?? []).filter((p) => p && typeof p.id === 'string');
    const reminderRules = (incoming.reminderRules ?? []).filter((r) => r && typeof r.id === 'string');
    const reminderLogs = (incoming.reminderLogs ?? []).filter((r) => r && typeof r.id === 'string');
    const statements = (incoming.statements ?? []).filter((s) => s && typeof s.id === 'string');
    const responses = (incoming.responses ?? []).filter((r) => r && typeof r.id === 'string');
    const conflicts = (incoming.conflicts ?? []).filter((c) => c && typeof c.id === 'string');
    const cashBook = (incoming.cashBook ?? []).filter((d) => d && typeof d.date === 'string');
    const invoices = (incoming.invoices ?? []).filter((i) => i && typeof i.id === 'string');

    await Promise.all([
      putEncrypted(this.db, 'kv', 'settings', settings, this.masterKey),
      putManyEncrypted(this.db, 'customers', cleanedCustomers, this.masterKey),
      putManyEncrypted(this.db, 'events', cleanedEvents, this.masterKey),
      putManyEncrypted(this.db, 'promises', promises, this.masterKey),
      putManyEncrypted(this.db, 'reminderRules', reminderRules, this.masterKey),
      putManyEncrypted(this.db, 'reminderLogs', reminderLogs, this.masterKey),
      putManyEncrypted(this.db, 'statements', statements, this.masterKey),
      putManyEncrypted(this.db, 'responses', responses, this.masterKey),
      putManyEncrypted(this.db, 'conflicts', conflicts, this.masterKey),
      putManyEncrypted(this.db, 'cashBook', cashBook, this.masterKey, (d) => d.date),
      putManyEncrypted(this.db, 'invoices', invoices, this.masterKey)
    ]);
    this.commitState({
      settings,
      customers: cleanedCustomers,
      events: sortEvents(cleanedEvents),
      promises,
      reminderRules,
      reminderLogs,
      statements,
      responses,
      conflicts,
      cashBook,
      invoices,
      demo: cleanedCustomers.some((c) => c.id.startsWith('demo-')),
      snapshots: restoringBackup ? current.snapshots : this.view.state.snapshots
    });
  }

  async importCustomers(inputs: CustomerInput[]): Promise<{ added: number; skipped: number }> {
    if (!this.canAddEntries()) throw new Error('role_read_only');
    if (!this.masterKey) throw new Error('locked');
    let added = 0;
    let skipped = 0;
    const created: Customer[] = [];
    const now = new Date().toISOString();
    for (const input of inputs) {
      const nameEn = sanitizeText(input.nameEn || input.nameTa || '', 120);
      const nameTa = sanitizeText(input.nameTa || input.nameEn || '', 120);
      if (!nameEn && !nameTa) {
        skipped++;
        continue;
      }
      const duplicate = this.findDuplicates({ nameEn, nameTa, phone: input.phone, side: input.side });
      if (duplicate.length) {
        skipped++;
        continue;
      }
      const customer: Customer = {
        id: randomId('cust_'),
        side: input.side ?? 'customer',
        nameEn,
        nameTa,
        phone: input.phone ? normalizePhone(input.phone) : undefined,
        area: input.area ? sanitizeText(input.area, 200) : undefined,
        group: input.group ? sanitizeText(input.group, 40) : 'regular',
        creditLimitPaise: input.creditLimitPaise && input.creditLimitPaise > 0 ? Math.trunc(input.creditLimitPaise) : undefined,
        notes: input.notes ? sanitizeText(input.notes, 2000) : undefined,
        preferredLang: input.preferredLang ?? 'ta',
        optedOut: false,
        status: 'active',
        createdAt: now,
        updatedAt: now,
        rev: 1,
        updatedBy: this.view.state.settings.deviceId,
        parentRev: 0
      };
      created.push(customer);
      added++;
    }
    if (created.length) {
      await putManyEncrypted(this.db, 'customers', created, this.masterKey);
      this.commitState({ customers: [...this.view.state.customers, ...created] });
    }
    return { added, skipped };
  }

  async saveImportedState(state: Partial<AppState>): Promise<void> {
    await this.replaceStateWith(state, true);
  }

  searchCustomers(query: string, side: Customer['side'] = 'customer'): Customer[] {
    const list = this.view.state.customers.filter((c) => c.side === side && !c.archivedAt);
    if (!query.trim()) return list;
    return matchCustomer(query, list);
  }

  balanceOf(counterpartyId: string): number {
    return computeBalance(this.view.state.events, counterpartyId);
  }

  possibleDuplicates(): StoredFinancialEvent[][] {
    return findPossibleDuplicates(this.view.state.events).slice(0, 20);
  }
}

export const store = new AppStore();
