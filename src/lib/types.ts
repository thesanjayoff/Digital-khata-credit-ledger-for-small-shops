export interface LedgerEvent {
  kind: 'credit' | 'payment' | 'discount' | 'writeoff' | 'opening' | 'reversal';
  counterpartyId: string;
  amountPaise: number;
  direction: 'increase' | 'decrease';
  occurredAt: string;
  recordedAt: string;
  deviceId: string;
  userName: string;
  note?: string;
  reason?: string;
  dueDate?: string;
  tags?: string[];
  paymentMode?: PaymentMode;
  billPhoto?: string;
  reverses?: string;
  backdated?: boolean;
}

export type PaymentMode = 'cash' | 'upi' | 'card' | 'bank' | 'cheque';

export type FinancialKind = LedgerEvent['kind'];

export type MetaKind =
  | 'reminder'
  | 'confirmation'
  | 'dispute'
  | 'dispute_resolved'
  | 'promise'
  | 'promise_kept'
  | 'promise_broken'
  | 'optout'
  | 'optin'
  | 'note'
  | 'statement_shared';

export interface StoredEventMeta {
  id: string;
  kind: MetaKind;
  counterpartyId: string;
  occurredAt: string;
  recordedAt: string;
  deviceId: string;
  userName: string;
  payload?: Record<string, unknown>;
}

export interface StoredFinancialEvent extends LedgerEvent {
  id: string;
}

export type AppEvent = StoredFinancialEvent | StoredEventMeta;

export interface Customer {
  id: string;
  side: 'customer' | 'supplier';
  nameEn: string;
  nameTa: string;
  phone?: string;
  area?: string;
  group: string;
  creditLimitPaise?: number;
  notes?: string;
  preferredLang: 'ta' | 'en';
  optedOut: boolean;
  status: 'active' | 'inactive';
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
  rev: number;
  updatedBy: string;
  parentRev: number;
  deletedAt?: string;
}

export interface PromiseRecord {
  id: string;
  counterpartyId: string;
  date: string;
  amountPaise?: number;
  note?: string;
  createdAt: string;
  status: 'open' | 'kept' | 'broken' | 'cancelled';
}

export interface ReminderRule {
  id: string;
  scope: 'customer' | 'group' | 'all';
  target?: string;
  overdueDays?: number;
  minBalancePaise?: number;
  dayOfMonth?: number;
  festivals: boolean;
  enabled: boolean;
}

export interface ReminderLog {
  id: string;
  counterpartyId: string;
  channel: 'whatsapp' | 'sms' | 'call' | 'automated';
  templateId: string;
  tone: string;
  language: 'ta' | 'en';
  at: string;
}

export interface StatementShare {
  id: string;
  token: string;
  counterpartyId: string;
  createdAt: string;
  expiresAt: string;
  revokedAt?: string;
  url?: string;
}

export interface StatementResponse {
  id: string;
  token: string;
  counterpartyId: string;
  kind: 'confirmation' | 'dispute';
  message?: string;
  entryId?: string;
  amountPaise?: number;
  at: string;
  deviceId: string;
  resolvedAt?: string;
  resolution?: string;
}

export interface ConflictRecord {
  id: string;
  entity: 'customer';
  entityId: string;
  localRev: number;
  remoteRev: number;
  local: Customer;
  remote: Customer;
  at: string;
  resolvedAt?: string;
}

export interface CashBookDay {
  date: string;
  openingCashPaise: number;
  salesPaise: number;
  expensesPaise: number;
  closingCashPaise: number;
  countedCashPaise?: number;
  note?: string;
  updatedAt: string;
  deviceId: string;
}

export interface GstInvoiceLine {
  description: string;
  quantity: number;
  ratePaise: number;
  gstRate: number;
}

export interface GstInvoice {
  id: string;
  number: string;
  customerId?: string;
  date: string;
  lines: GstInvoiceLine[];
  createdAt: string;
}

export type MessageTone = 'friendly' | 'neutral' | 'firm';

export interface Settings {
  language: 'ta' | 'en';
  shopName: string;
  shopNameTa: string;
  ownerName: string;
  phone: string;
  address: string;
  upiId: string;
  upiName: string;
  hideBalances: boolean;
  appLockEnabled: boolean;
  pinHash?: string;
  pinSalt?: string;
  quietStart: string;
  quietEnd: string;
  festivals: { date: string; label: string }[];
  globalRemindersEnabled: boolean;
  reminderCapDays: number;
  reminderMaxPerWeek: number;
  messageTemplates: Record<MessageTone, { en: string; ta: string }>;
  reminderDelivery: 'manual' | 'whatsapp_business' | 'sms_gateway';
  reminderProviderKey?: string;
  voiceProvider: 'device' | 'bhashini' | 'sarvam';
  voiceProviderEndpoint?: string;
  confirmOtpEnabled: boolean;
  confirmOtpThresholdPaise: number;
  syncUrl: string;
  syncShopId: string;
  syncAuthToken: string;
  syncPassphraseWrapped?: string;
  lastSyncAt?: string;
  lastBackupAt?: string;
  onboardingDone: boolean;
  analyticsOptIn: boolean;
  deviceId: string;
  deviceName: string;
  userRole: 'owner' | 'staff' | 'accountant';
  userName: string;
  posApiKey?: string;
  statementPublicUrl?: string;
  minuteOfDayReminder?: number;
  hasSeededDemo: boolean;
  backupReminder: boolean;
  backupReminderAt?: string;
}

export interface SnapshotMeta {
  id: string;
  at: string;
  size: number;
}

export interface AppState {
  settings: Settings;
  customers: Customer[];
  events: AppEvent[];
  promises: PromiseRecord[];
  reminderRules: ReminderRule[];
  reminderLogs: ReminderLog[];
  statements: StatementShare[];
  responses: StatementResponse[];
  conflicts: ConflictRecord[];
  cashBook: CashBookDay[];
  invoices: GstInvoice[];
  snapshots: SnapshotMeta[];
  loaded: boolean;
  demo: boolean;
}
