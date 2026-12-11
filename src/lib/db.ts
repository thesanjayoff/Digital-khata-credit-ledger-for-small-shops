import { decryptJson, encryptJson, type CipherEnvelope, type WrappedKey } from './crypto';

export const STORES = [
  'keys',
  'kv',
  'customers',
  'events',
  'promises',
  'reminderRules',
  'reminderLogs',
  'statements',
  'responses',
  'conflicts',
  'cashBook',
  'invoices',
  'snapshots'
] as const;

export type StoreName = (typeof STORES)[number];

export interface KeyRecord {
  v: 1;
  raw?: string;
  wrapped?: WrappedKey;
}

export interface EncryptedRecord {
  id: string;
  updatedAt?: string;
  env: CipherEnvelope;
}

interface RawRecord {
  key: string;
  value: unknown;
}

const DB_NAME = 'kanakku-ledger';
const DB_VERSION = 1;

export class LocalDB {
  private database: IDBDatabase | null = null;
  private memory = new Map<string, Map<string, unknown>>();
  usingMemory = false;

  async open(): Promise<void> {
    if (this.database || this.usingMemory) return;
    try {
      if (!('indexedDB' in globalThis)) throw new Error('no indexeddb');
      this.database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          for (const name of STORES) {
            if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error('indexeddb_open_failed'));
        request.onblocked = () => reject(new Error('indexeddb_blocked'));
      });
      this.database.onversionchange = () => {
        this.database?.close();
        this.database = null;
      };
    } catch {
      this.usingMemory = true;
      for (const name of STORES) this.memory.set(name, new Map());
    }
  }

  private mem(store: StoreName): Map<string, unknown> {
    let m = this.memory.get(store);
    if (!m) {
      m = new Map();
      this.memory.set(store, m);
    }
    return m;
  }

  async get<T>(store: StoreName, key: string): Promise<T | undefined> {
    await this.open();
    if (this.usingMemory) return this.mem(store).get(key) as T | undefined;
    return new Promise<T | undefined>((resolve, reject) => {
      const tx = this.database!.transaction(store, 'readonly');
      const req = tx.objectStore(store).get(key);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(req.error);
    });
  }

  async put(store: StoreName, key: string, value: unknown): Promise<void> {
    await this.open();
    if (this.usingMemory) {
      this.mem(store).set(key, value);
      return;
    }
    return new Promise<void>((resolve, reject) => {
      const tx = this.database!.transaction(store, 'readwrite');
      tx.objectStore(store).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? new Error('idb_abort'));
    });
  }

  async putMany(store: StoreName, records: RawRecord[]): Promise<void> {
    if (!records.length) return;
    await this.open();
    if (this.usingMemory) {
      for (const r of records) this.mem(store).set(r.key, r.value);
      return;
    }
    return new Promise<void>((resolve, reject) => {
      const tx = this.database!.transaction(store, 'readwrite');
      const objectStore = tx.objectStore(store);
      for (const r of records) objectStore.put(r.value, r.key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? new Error('idb_abort'));
    });
  }

  async getAll<T>(store: StoreName): Promise<{ key: string; value: T }[]> {
    await this.open();
    if (this.usingMemory) {
      return Array.from(this.mem(store).entries()).map(([key, value]) => ({ key, value: value as T }));
    }
    return new Promise<{ key: string; value: T }[]>((resolve, reject) => {
      const tx = this.database!.transaction(store, 'readonly');
      const objectStore = tx.objectStore(store);
      const keysReq = objectStore.getAllKeys();
      const valuesReq = objectStore.getAll();
      tx.oncomplete = () => {
        const keys = keysReq.result as IDBValidKey[];
        const values = valuesReq.result as T[];
        resolve(keys.map((k, i) => ({ key: String(k), value: values[i] })));
      };
      tx.onerror = () => reject(tx.error);
    });
  }

  async delete(store: StoreName, key: string): Promise<void> {
    await this.open();
    if (this.usingMemory) {
      this.mem(store).delete(key);
      return;
    }
    return new Promise<void>((resolve, reject) => {
      const tx = this.database!.transaction(store, 'readwrite');
      tx.objectStore(store).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async clear(store: StoreName): Promise<void> {
    await this.open();
    if (this.usingMemory) {
      this.mem(store).clear();
      return;
    }
    return new Promise<void>((resolve, reject) => {
      const tx = this.database!.transaction(store, 'readwrite');
      tx.objectStore(store).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async wipe(): Promise<void> {
    for (const store of STORES) await this.clear(store);
    if (!this.usingMemory && this.database) {
      this.database.close();
      this.database = null;
      await new Promise<void>((resolve) => {
        const req = indexedDB.deleteDatabase(DB_NAME);
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
        req.onblocked = () => resolve();
      });
    }
  }
}

export async function putEncrypted<T>(db: LocalDB, store: StoreName, key: string, value: T, masterKey: CryptoKey): Promise<void> {
  const env = await encryptJson(masterKey, value);
  const record: EncryptedRecord = { id: key, env };
  if (value && typeof value === 'object' && 'updatedAt' in (value as Record<string, unknown>)) {
    record.updatedAt = String((value as Record<string, unknown>).updatedAt);
  }
  await db.put(store, key, record);
}

export async function putManyEncrypted<T extends object>(
  db: LocalDB,
  store: StoreName,
  values: T[],
  masterKey: CryptoKey,
  keyOf: (value: T) => string = (value) => String((value as { id?: string }).id ?? '')
): Promise<void> {
  const records: RawRecord[] = [];
  for (const value of values) {
    const env = await encryptJson(masterKey, value);
    const record: EncryptedRecord = { id: keyOf(value), env };
    if ('updatedAt' in value) record.updatedAt = String((value as { updatedAt?: string }).updatedAt);
    records.push({ key: record.id, value: record });
  }
  await db.putMany(store, records);
}

export async function getAllEncrypted<T>(db: LocalDB, store: StoreName, masterKey: CryptoKey): Promise<T[]> {
  const raw = await db.getAll<EncryptedRecord | T>(store);
  const out: T[] = [];
  for (const record of raw) {
    const value = record.value as EncryptedRecord;
    if (!value || typeof value !== 'object' || !('env' in value)) continue;
    try {
      out.push(await decryptJson<T>(masterKey, value.env));
    } catch {
      /* Skip a damaged record rather than blocking the ledger. */
    }
  }
  return out;
}
