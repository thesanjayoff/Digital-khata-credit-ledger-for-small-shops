import { APP_CONFIG } from '../config';
import type { AppState, Settings } from './types';
import { newDeviceId } from './ids';

export function defaultSettings(overrides: Partial<Settings> = {}): Settings {
  return {
    language: APP_CONFIG.defaultLanguage,
    shopName: '',
    shopNameTa: '',
    ownerName: '',
    phone: '',
    address: '',
    upiId: '',
    upiName: '',
    hideBalances: false,
    appLockEnabled: false,
    quietStart: APP_CONFIG.quietStart,
    quietEnd: APP_CONFIG.quietEnd,
    festivals: [
      { date: `${new Date().getFullYear()}-01-14`, label: 'Pongal' },
      { date: `${new Date().getFullYear()}-01-15`, label: 'Pongal' },
      { date: `${new Date().getFullYear()}-11-08`, label: 'Deepavali' }
    ],
    globalRemindersEnabled: true,
    reminderCapDays: APP_CONFIG.reminderCapDays,
    reminderMaxPerWeek: APP_CONFIG.reminderMaxPerWeek,
    messageTemplates: {
      friendly: {
        en: 'Namaskaram {name}, a small reminder from {shop}. Your balance is {amount}. Whenever it is convenient, please pay. If you have already paid, kindly ignore this message. Thank you.',
        ta: 'வணக்கம் {name}, {shop}-இலிருந்து ஒரு சிறு நினைவூட்டல். உங்கள் இருப்பு {amount}. வசதியானபோது தயவுசெய்து செலுத்துங்கள். ஏற்கனவே செலுத்தியிருந்தால் இதைப் புறக்கணியுங்கள். நன்றி.'
      },
      neutral: {
        en: 'Hello {name}, this is {shop}. Your outstanding balance is {amount}. Please let us know when you plan to pay. Thank you.',
        ta: 'வணக்கம் {name}, இது {shop}. உங்கள் நிலுவை {amount}. எப்போது செலுத்துவீர்கள் என்று தெரிவிக்கவும். நன்றி.'
      },
      firm: {
        en: 'Hello {name}, this is a polite follow-up from {shop}. Your balance of {amount} is still pending. Please pay at your earliest convenience, or tell us a date so we can note it. Thank you.',
        ta: 'வணக்கம் {name}, {shop}-இலிருந்து மரியாதையான நினைவூட்டல். உங்கள் {amount} இருப்பு இன்னும் நிலுவையில் உள்ளது. விரைவில் செலுத்துங்கள் அல்லது ஒரு தேதி சொல்லுங்கள், குறித்துக்கொள்கிறோம். நன்றி.'
      }
    },
    reminderDelivery: 'manual',
    voiceProvider: 'device',
    confirmOtpEnabled: false,
    confirmOtpThresholdPaise: 500000,
    syncUrl: '',
    syncShopId: '',
    syncAuthToken: '',
    onboardingDone: false,
    analyticsOptIn: false,
    deviceId: newDeviceId(),
    deviceName: 'This phone',
    userRole: 'owner',
    userName: 'Shopkeeper',
    hasSeededDemo: false,
    backupReminder: true,
    ...overrides
  };
}

export function emptyState(settings: Settings): AppState {
  return {
    settings,
    customers: [],
    events: [],
    promises: [],
    reminderRules: [],
    reminderLogs: [],
    statements: [],
    responses: [],
    conflicts: [],
    cashBook: [],
    invoices: [],
    snapshots: [],
    loaded: false,
    demo: false
  };
}
