import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSyncExternalStore } from 'react';
import { store, type StoreView, type CustomerInput } from './store';
import { makeT, type Lang, type TFunction } from '../i18n';
import type { AppState, Settings, Customer } from '../lib/types';
import { formatINR } from '../lib/money';

export interface UndoItem {
  entryId: string;
  label: string;
}

interface AppContextValue {
  view: StoreView;
  state: AppState;
  store: typeof store;
  lang: Lang;
  t: TFunction;
  setLang: (lang: Lang) => void;
  setSettings: (patch: Partial<Settings>) => Promise<void>;
  masked: boolean;
  fmt: (paise: number) => string;
  go: (path: string) => void;
  undo: UndoItem | null;
  pushUndo: (item: UndoItem) => void;
  dismissUndo: () => void;
  performUndo: () => Promise<void>;
  canManage: boolean;
  canAddEntries: boolean;
  currentCustomer: (id: string | undefined) => Customer | undefined;
  addCustomer: (input: CustomerInput) => Promise<Customer>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const view = useSyncExternalStore(store.subscribe, store.getView, store.getView);
  const [undo, setUndo] = useState<UndoItem | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    void store.init();
    const online = () => store.setOnline(true);
    const offline = () => store.setOnline(false);
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    return () => {
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
    };
  }, []);

  const lang = view.state.settings.language;
  const t = useMemo(() => makeT(lang), [lang]);

  useEffect(() => {
    document.documentElement.lang = lang === 'ta' ? 'ta' : 'en';
    document.title = view.state.settings.shopName || t('brand');
  }, [lang, t, view.state.settings.shopName]);

  useEffect(() => {
    if (!view.state.settings.quietStart) return;
    document.documentElement.dataset.dark = 'false';
  }, [view.state.settings.quietStart]);

  const setLang = useCallback(
    (next: Lang) => {
      if (view.state.settings.userRole === 'accountant') {
        store.toast(t('settings_readonly'), 'warn');
        return;
      }
      void store.updateSettings({ language: next });
    },
    [store, t, view.state.settings.userRole]
  );

  const setSettings = useCallback((patch: Partial<Settings>) => store.updateSettings(patch), []);

  const masked = view.state.settings.hideBalances;
  const fmt = useCallback(
    (paise: number) => (masked ? '₹ ••••' : formatINR(paise)),
    [masked]
  );

  const go = useCallback((path: string) => {
    const normalized = path.startsWith('/') ? path : `/${path}`;
    window.location.hash = normalized;
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const pushUndo = useCallback((item: UndoItem) => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndo(item);
    undoTimer.current = setTimeout(() => setUndo(null), 12000);
  }, []);

  const dismissUndo = useCallback(() => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndo(null);
  }, []);

  const performUndo = useCallback(async () => {
    if (!undo) return;
    try {
      await store.reverseEntry(undo.entryId, 'Quick undo');
      store.toast(t('entry_undo_done'), 'ok');
    } catch (error) {
      store.toast((error as Error).message, 'error');
    } finally {
      dismissUndo();
    }
  }, [dismissUndo, t, undo]);

  const currentCustomer = useCallback(
    (id: string | undefined) => view.state.customers.find((c) => c.id === id),
    [view.state.customers]
  );

  const value: AppContextValue = {
    view,
    state: view.state,
    store,
    lang,
    t,
    setLang,
    setSettings,
    masked,
    fmt,
    go,
    undo,
    pushUndo,
    dismissUndo,
    performUndo,
    canManage: view.state.settings.userRole === 'owner',
    canAddEntries: view.state.settings.userRole !== 'accountant',
    currentCustomer,
    addCustomer: (input) => store.addCustomer(input)
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

export function useCopy(): (text: string, message?: string) => Promise<void> {
  const { store, t } = useApp();
  return async (text, message) => {
    try {
      await navigator.clipboard.writeText(text);
      store.toast(message ?? t('copied'));
    } catch {
      store.toast(t('error'), 'error');
    }
  };
}
