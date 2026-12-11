/**
 * Single source of truth for the app's identity.
 * Rename the app here: every screen, manifest label and message uses this.
 */
export const APP_NAME = 'Kanakku';

export const APP_CONFIG = {
  appName: APP_NAME,
  version: '1.0.0',
  defaultLanguage: 'en' as 'en' | 'ta',
  currency: 'INR',
  timeZone: 'Asia/Kolkata',
  /** Quick-entry undo window in milliseconds. */
  undoWindowMs: 8000,
  /** Auto-lock after this much inactivity when a PIN is set. */
  autoLockMs: 2 * 60 * 1000,
  /** Default statement link lifetime. */
  statementTtlDays: 30,
  /** Reminder safety defaults. */
  quietStart: '21:00',
  quietEnd: '09:00',
  reminderCapDays: 3,
  reminderMaxPerWeek: 2,
  maxRemoteAmountPaise: 10_000_000_00
};
