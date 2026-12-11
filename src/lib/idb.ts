import { openDB, type IDBPDatabase } from 'idb';

export type SyncStatus = 'synced' | 'pending' | 'conflict';

interface DraftRecord<T> {
  local_id: string;
  sync_status: SyncStatus;
  last_synced_at: string | null;
  data: T;
  updated_at: string;
}

class OfflineStore {
  private dbPromise: Promise<IDBPDatabase> | null = null;
  private readonly dbName: string;
  private readonly storeName: string;

  constructor(dbName: string, storeName: string) {
    this.dbName = dbName;
    this.storeName = storeName;
  }

  private async getDb(): Promise<IDBPDatabase> {
    if (!this.dbPromise) {
      const storeName = this.storeName;
      this.dbPromise = openDB(this.dbName, 1, {
        upgrade(db) {
          if (!db.objectStoreNames.contains(storeName)) {
            db.createObjectStore(storeName, { keyPath: 'local_id' });
          }
        },
      });
    }
    return this.dbPromise;
  }

  async get<T>(localId: string): Promise<DraftRecord<T> | null> {
    const db = await this.getDb();
    return db.get(this.storeName, localId);
  }

  async getAll<T>(): Promise<DraftRecord<T>[]> {
    const db = await this.getDb();
    return db.getAll(this.storeName);
  }

  async put<T>(record: DraftRecord<T>): Promise<void> {
    const db = await this.getDb();
    await db.put(this.storeName, record);
  }

  async delete(localId: string): Promise<void> {
    const db = await this.getDb();
    await db.delete(this.storeName, localId);
  }

  async clear(): Promise<void> {
    const db = await this.getDb();
    await db.clear(this.storeName);
  }
}

export const reportDraftStore = new OfflineStore('site-report', 'report-drafts');
export const ledgerDraftStore = new OfflineStore('site-report', 'ledger-drafts');
