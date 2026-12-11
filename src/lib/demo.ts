import type {
  AppEvent,
  CashBookDay,
  Customer,
  GstInvoice,
  PromiseRecord,
  ReminderLog,
  ReminderRule,
  StatementResponse,
  StatementShare,
  StoredEventMeta,
  StoredFinancialEvent
} from './types';
import { mulberry32, stableUuid } from './ids';

const FIRST = [
  ['Ravi', 'ரவி'], ['Murugan', 'முருகன்'], ['Lakshmi', 'லக்ஷ்மி'], ['Karthik', 'கார்த்திக்'],
  ['Meena', 'மீனா'], ['Suresh', 'சுரேஷ்'], ['Anitha', 'அனிதா'], ['Vignesh', 'விக்னேஷ்'],
  ['Priya', 'பிரியா'], ['Saravanan', 'சரவணன்'], ['Kavitha', 'கவிதா'], ['Arun', 'அருண்'],
  ['Deepa', 'தீபா'], ['Mani', 'மணி'], ['Selvi', 'செல்வி'], ['Rajesh', 'ராஜேஷ்'],
  ['Devi', 'தேவி'], ['Bala', 'பாலா'], ['Sangeetha', 'சங்கீதா'], ['Ganesh', 'கணேஷ்'],
  ['Nithya', 'நித்யா'], ['Prakash', 'பிரகாஷ்'], ['Uma', 'உமா'], ['Senthil', 'செந்தில்'],
  ['Revathi', 'ரேவதி'], ['Aravind', 'அரவிந்த்'], ['Janaki', 'ஜானகி'], ['Muthu', 'முத்து'],
  ['Vasanthi', 'வசந்தி'], ['Sathish', 'சதீஷ்'], ['Rohini', 'ரோகிணி'], ['Prabhu', 'பிரபு'],
  ['Indira', 'இந்திரா'], ['Kandasamy', 'கந்தசாமி'], ['Vasuki', 'வசுகி'], ['Dinesh', 'தினேஷ்'],
  ['Kamala', 'கமலா'], ['Ashok', 'அசோக்'], ['Gomathi', 'கோமதி'], ['Sekar', 'சேகர்']
];

const LAST = [
  ['Kumar', 'குமார்'], ['Krishnan', 'கிருஷ்ணன்'], ['Raman', 'ராமன்'], ['Subramani', 'சுப்பிரமணி'],
  ['Raj', 'ராஜ்'], ['Prasad', 'பிரசாத்'], ['Nadar', 'நாடார்'], ['Iyer', 'ஐயர்'],
  ['Pillai', 'பிள்ளை'], ['Chettiar', 'செட்டியார்'], ['Naidu', 'நாயுடு'], ['Menon', 'மேனன்'],
  ['Rao', 'ராவ்'], ['Sharma', 'சர்மா'], ['Patel', 'படேல்'], ['Kannan', 'கண்ணன்'],
  ['Sundaram', 'சுந்தரம்'], ['Natarajan', 'நடராஜன்'], ['Selvam', 'செல்வம்'], ['Kumari', 'குமாரி']
];

const AREAS = [
  'Gandhi Street', 'Market Road', 'Temple Street', 'Kamarajar Nagar', 'New Colony',
  'Bazaar Lane', 'School Street', 'Mariamman Kovil Street', 'Bus Stand Road', 'Anna Nagar'
];

const ITEMS = [
  'Rice 5 kg', 'Sugar 2 kg', 'Oil 1 litre', 'Milk packet', 'Monthly provisions',
  'Snacks', 'Soap and shampoo', 'Dal 1 kg', 'Tea powder', 'Wheat flour',
  'Biscuits', 'Cleaning items', 'Eggs', 'Vegetables', 'Cement bag'
];

const GROUPS = ['regular', 'wholesale', 'neighbour'];
const MODES = ['cash', 'upi', 'card', 'bank', 'cheque'] as const;

const DAY = 86_400_000;

export interface DemoData {
  customers: Customer[];
  events: AppEvent[];
  promises: PromiseRecord[];
  reminderRules: ReminderRule[];
  reminderLogs: ReminderLog[];
  statements: StatementShare[];
  responses: StatementResponse[];
  cashBook: CashBookDay[];
  invoices: GstInvoice[];
}

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

function pick<T>(rand: () => number, arr: readonly T[]): T {
  return arr[Math.floor(rand() * arr.length)];
}

export function generateDemo(nowMs = Date.now(), _shopName = 'Sri Lakshmi Stores'): DemoData {
  const rand = mulberry32(20260401);
  const now = new Date(nowMs);
  now.setHours(12, 0, 0, 0);
  const today = now.getTime();
  const deviceId = 'demo-device';
  const customers: Customer[] = [];
  const events: AppEvent[] = [];
  const promises: PromiseRecord[] = [];
  const reminderLogs: ReminderLog[] = [];
  const responses: StatementResponse[] = [];
  const statements: StatementShare[] = [];
  const cashBook: CashBookDay[] = [];
  const invoices: GstInvoice[] = [];
  let eventIndex = 0;

  const nextEventId = () => `demo-evt-${stableUuid('demo-event', eventIndex++)}`;

  for (let i = 0; i < 80; i++) {
    const f = FIRST[i % FIRST.length];
    const l = LAST[Math.floor(i / FIRST.length) % LAST.length];
    const id = `demo-cust-${stableUuid('demo-customer', i)}`;
    const created = today - (380 + Math.floor(rand() * 300)) * DAY;
    const group = i % 11 === 0 ? 'wholesale' : i % 5 === 0 ? 'neighbour' : pick(rand, GROUPS);
    const hasPhone = i % 5 !== 3;
    const phone = hasPhone ? `+91${[9, 8, 7, 6][i % 4]}${String(10000000 + Math.floor(rand() * 89999999)).slice(0, 8)}` : undefined;
    const optedOut = i === 12 || i === 41 || i === 67;
    const status: Customer['status'] = i % 23 === 0 ? 'inactive' : 'active';
    const archived = i === 74 || i === 75 ? iso(today - 90 * DAY) : undefined;
    customers.push({
      id,
      side: 'customer',
      nameEn: `${f[0]} ${l[0]}`,
      nameTa: `${f[1]} ${l[1]}`,
      phone,
      area: pick(rand, AREAS),
      group,
      creditLimitPaise: i % 7 === 0 ? (i % 14 === 0 ? 500000 : 200000) : undefined,
      notes: i % 13 === 0 ? 'Prefers to settle on the 1st of the month.' : i % 17 === 0 ? 'Call after 7 pm.' : undefined,
      preferredLang: i % 3 === 0 ? 'en' : 'ta',
      optedOut,
      status,
      archivedAt: archived,
      createdAt: iso(created),
      updatedAt: iso(created),
      rev: 1,
      updatedBy: deviceId,
      parentRev: 0
    });

    const opening = i < 26;
    let time = created + 10 * DAY;
    if (opening) {
      const amount = (300 + Math.floor(rand() * 1700)) * 100;
      events.push({
        id: nextEventId(),
        kind: 'opening',
        counterpartyId: id,
        amountPaise: amount,
        direction: 'increase',
        occurredAt: iso(time),
        recordedAt: iso(time),
        deviceId,
        userName: 'Shopkeeper',
        note: 'Opening balance carried forward'
      });
    }

    const txCount = 4 + Math.floor(rand() * 13);
    const endSoon = i >= 55 && i < 63;
    for (let t = 0; t < txCount; t++) {
      time += Math.floor((7 + rand() * 34) * DAY * 0.6);
      if (time > today - 2 * DAY) break;
      const isCredit = t === 0 || rand() < (endSoon ? 0.42 : 0.64);
      if (isCredit) {
        let amount = (60 + Math.floor(rand() * 2300)) * 100;
        if (i % 11 === 0) amount = (500 + Math.floor(rand() * 4500)) * 100;
        const occurred = time + Math.floor(rand() * 8) * 3600_000;
        events.push({
          id: nextEventId(),
          kind: 'credit',
          counterpartyId: id,
          amountPaise: amount,
          direction: 'increase',
          occurredAt: iso(occurred),
          recordedAt: iso(occurred + (t % 9 === 0 ? 2 * DAY : 0)),
          deviceId,
          userName: 'Shopkeeper',
          note: pick(rand, ITEMS),
          dueDate: t % 8 === 0 ? iso(occurred + 30 * DAY) : undefined,
          tags: i % 9 === 0 ? ['monthly'] : undefined,
          backdated: t % 9 === 0 || undefined
        });
      } else {
        const amount = (50 + Math.floor(rand() * 1600)) * 100;
        const occurred = time + Math.floor(rand() * 8) * 3600_000;
        events.push({
          id: nextEventId(),
          kind: 'payment',
          counterpartyId: id,
          amountPaise: amount,
          direction: 'decrease',
          occurredAt: iso(occurred),
          recordedAt: iso(occurred),
          deviceId,
          userName: 'Shopkeeper',
          paymentMode: pick(rand, MODES),
          note: rand() < 0.15 ? 'Part payment' : undefined
        });
      }
    }

    if (i < 55 && i % 4 === 0) {
      const creditAt = today - (45 + Math.floor(rand() * 180)) * DAY;
      events.push({
        id: nextEventId(),
        kind: 'credit',
        counterpartyId: id,
        amountPaise: (200 + Math.floor(rand() * 2100)) * 100,
        direction: 'increase',
        occurredAt: iso(creditAt),
        recordedAt: iso(creditAt),
        deviceId,
        userName: 'Shopkeeper',
        note: 'Old balance — please check',
        dueDate: iso(creditAt + 20 * DAY)
      });
    }
  }

  // Two corrections with reasons, both keep the audit trail.
  const creditEvents = events.filter((e): e is StoredFinancialEvent => e.kind === 'credit');
  for (const idx of [3, 27]) {
    const target = creditEvents[idx];
    const at = Math.min(today - 30 * DAY, Date.parse(target.occurredAt) + 3 * DAY);
    events.push({
      id: nextEventId(),
      kind: 'reversal',
      counterpartyId: target.counterpartyId,
      amountPaise: target.amountPaise,
      direction: 'decrease',
      reverses: target.id,
      reason: idx === 3 ? 'Amount entered twice by mistake' : 'Customer returned the goods',
      occurredAt: iso(at),
      recordedAt: iso(at),
      deviceId,
      userName: 'Shopkeeper',
      note: 'Correction applied through a reversal'
    });
  }

  // A deliberate duplicate pair for the duplicate finding tool.
  const dupCustomer = customers[8];
  const dupTime = today - 4 * DAY;
  for (let d = 0; d < 2; d++) {
    events.push({
      id: nextEventId(),
      kind: 'credit',
      counterpartyId: dupCustomer.id,
      amountPaise: 48000,
      direction: 'increase',
      occurredAt: iso(dupTime + d * 4 * 60_000),
      recordedAt: iso(dupTime + d * 4 * 60_000),
      deviceId,
      userName: 'Shopkeeper',
      note: 'Rice bag'
    });
  }

  const meta = (kind: StoredEventMeta['kind'], customerId: string, at: number, payload?: Record<string, unknown>): StoredEventMeta => ({
    id: nextEventId(),
    kind,
    counterpartyId: customerId,
    occurredAt: iso(at),
    recordedAt: iso(at),
    deviceId,
    userName: 'Shopkeeper',
    payload
  });

  const disputeCustomers = [1, 19, 34, 52];
  disputeCustomers.forEach((ci, n) => {
    const c = customers[ci];
    const at = today - (3 + n * 6) * DAY;
    events.push(
      meta('dispute', c.id, at, {
        message: n === 0 ? 'I paid ₹500 on the 12th, it is not shown.' : n === 1 ? 'The rice amount looks higher than my bill.' : 'Please check the payment mode.'
      })
    );
    responses.push({
      id: `demo-resp-${n}`,
      token: `demo-statement-${n}`,
      counterpartyId: c.id,
      kind: 'dispute',
      message: n === 0 ? 'I paid ₹500 on the 12th, it is not shown.' : 'Something looks wrong with the last entry.',
      at: iso(at),
      deviceId: 'customer-phone'
    });
    statements.push({
      id: `demo-share-${n}`,
      token: `demo-statement-${n}`,
      counterpartyId: c.id,
      createdAt: iso(at - 7 * DAY),
      expiresAt: iso(today + 23 * DAY)
    });
  });

  [0, 17, 45].forEach((ci, n) => {
    const c = customers[ci];
    const at = today - (5 + n * 9) * DAY;
    responses.push({
      id: `demo-confirm-${n}`,
      token: `demo-statement-${n}`,
      counterpartyId: c.id,
      kind: 'confirmation',
      at: iso(at),
      deviceId: 'customer-phone'
    });
    events.push(meta('confirmation', c.id, at, { statementId: `demo-statement-${n}` }));
  });

  const promiseCustomers = [2, 7, 23, 38, 49, 60];
  promiseCustomers.forEach((ci, n) => {
    const c = customers[ci];
    const created = today - (8 + n * 3) * DAY;
    const due = today + (n - 2) * 7 * DAY;
    promises.push({
      id: `demo-promise-${n}`,
      counterpartyId: c.id,
      date: iso(due).slice(0, 10),
      amountPaise: (300 + n * 150) * 100,
      note: n === 0 ? 'After salary' : undefined,
      createdAt: iso(created),
      status: n === 2 ? 'broken' : 'open'
    });
    events.push(meta('promise', c.id, created, { date: iso(due).slice(0, 10), amountPaise: (300 + n * 150) * 100 }));
    if (n === 2) events.push(meta('promise_broken', c.id, today - DAY, { date: iso(due).slice(0, 10) }));
  });

  [4, 10, 15, 21, 29, 33, 44, 51, 58, 62, 70, 78].forEach((ci, n) => {
    const c = customers[ci];
    const at = today - (1 + n) * DAY;
    reminderLogs.push({
      id: `demo-log-${n}`,
      counterpartyId: c.id,
      channel: n % 3 === 0 ? 'sms' : 'whatsapp',
      templateId: 'friendly',
      tone: 'friendly',
      language: c.preferredLang,
      at: iso(at)
    });
    events.push(meta('reminder', c.id, at, { channel: n % 3 === 0 ? 'sms' : 'whatsapp', tone: 'friendly' }));
  });

  events.push(meta('optout', customers[12].id, today - 20 * DAY, { reason: 'Asked not to receive messages' }));

  for (let d = 7; d >= 1; d--) {
    const day = new Date(today - d * DAY);
    const date = day.toISOString().slice(0, 10);
    const opening = (1500 + Math.floor(rand() * 2500)) * 100;
    const sales = (1800 + Math.floor(rand() * 6000)) * 100;
    const expenses = (200 + Math.floor(rand() * 1500)) * 100;
    cashBook.push({
      date,
      openingCashPaise: opening,
      salesPaise: sales,
      expensesPaise: expenses,
      closingCashPaise: opening + sales - expenses,
      countedCashPaise: d === 3 ? opening + sales - expenses - 5000 : opening + sales - expenses,
      updatedAt: iso(today - d * DAY + 20 * 3600_000),
      deviceId
    });
  }

  invoices.push({
    id: 'demo-invoice-1',
    number: 'INV-2026-001',
    customerId: customers[0].id,
    date: iso(today - 12 * DAY).slice(0, 10),
    lines: [
      { description: 'Rice 10 kg', quantity: 1, ratePaise: 55000, gstRate: 5 },
      { description: 'Cooking oil 1 L', quantity: 2, ratePaise: 18000, gstRate: 5 }
    ],
    createdAt: iso(today - 12 * DAY)
  });

  return {
    customers,
    events: events.sort((a, b) => (a.occurredAt < b.occurredAt ? -1 : 1)),
    promises,
    reminderRules: [
      {
        id: 'demo-rule-overdue',
        scope: 'all',
        overdueDays: 30,
        minBalancePaise: 50000,
        festivals: true,
        enabled: true
      },
      {
        id: 'demo-rule-monthly',
        scope: 'group',
        target: 'wholesale',
        dayOfMonth: 1,
        festivals: false,
        enabled: true
      }
    ],
    reminderLogs,
    statements,
    responses,
    cashBook,
    invoices
  };
}
