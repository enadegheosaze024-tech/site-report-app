// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// openDB / IDBPDatabase come from the 'idb' library, a lightweight
// promise-based wrapper around IndexedDB.
import { openDB, type IDBPDatabase } from 'idb';

// -------------------------------------------------------------------
// Types
// -------------------------------------------------------------------
// SyncStatus is the sync state of a draft record:
//   'synced'    : pushed to Supabase successfully
//   'pending'   : waiting to be pushed (offline or reconnecting)
//   'conflict'  : local and remote versions diverged
export type SyncStatus = 'synced' | 'pending' | 'conflict';

// -------------------------------------------------------------------
// Draft Record Shape
// -------------------------------------------------------------------
// DraftRecord<T> is the shape of every record stored in IndexedDB:
//   local_id        : client-generated UUID
//   sync_status     : current sync state
//   last_synced_at  : ISO timestamp of last successful sync (null if never)
//   data            : the draft payload
//   updated_at      : ISO timestamp of last modification
export interface DraftRecord<T> {
  local_id: string;
  // user_id scopes each record to its owning Supabase user for
  // cross-user isolation in the shared IndexedDB origin. Optional because
  // offline drafts written before sign-in may not yet have a user_id.
  user_id?: string | null;
  sync_status: SyncStatus;
  last_synced_at: string | null;
  data: T;
  updated_at: string;
}

// -------------------------------------------------------------------
// IndexedDB Schema
// -------------------------------------------------------------------
// DB_VERSION drives schema migrations. Bump when adding/renaming object stores
// so returning users' existing databases get upgraded via the `upgrade` hook.
export const DB_VERSION = 2;

// Object stores created on first use / migration. Each OfflineStore instance
// registers itself here so the shared upgrade hook creates every store exactly
// once, even when stores are instantiated in different modules.
const storesToCreate: Array<{ name: string; keyPath: string }> = [];

function ensureStores(db: IDBPDatabase) {
  for (const { name, keyPath } of storesToCreate) {
    if (!db.objectStoreNames.contains(name)) {
      db.createObjectStore(name, { keyPath });
    }
  }
}

// -------------------------------------------------------------------
// OfflineStore Class
// -------------------------------------------------------------------
// OfflineStore is a small IndexedDB CRUD wrapper, scoped by database name
// and object-store name. It lazily opens the database once (dbPromise)
// and reuses the connection for all operations.
// Methods: get / getAll / put / delete / clear.
class OfflineStore {
  private dbPromise: Promise<IDBPDatabase> | null = null;
  private readonly dbName: string;
  private readonly storeName: string;

  constructor(dbName: string, storeName: string, keyPath = 'local_id') {
    this.dbName = dbName;
    this.storeName = storeName;
    storesToCreate.push({ name: storeName, keyPath });
  }

  // -------------------------------------------------------------------
  // Data Loading / API Calls (IndexedDB)
  // -------------------------------------------------------------------
  // getDb opens (and caches) the IndexedDB database. On version change the
  // upgrade hook runs ensureStores to add any missing object stores.
  private async getDb(): Promise<IDBPDatabase> {
    if (!this.dbPromise) {
      const dbName = this.dbName;
      this.dbPromise = openDB(dbName, DB_VERSION, {
        upgrade(db) {
          ensureStores(db);
        },
      });
    }
    return this.dbPromise;
  }

  // get reads a single draft record by local_id.
  async get<T>(localId: string): Promise<DraftRecord<T> | null> {
    const db = await this.getDb();
    return db.get(this.storeName, localId);
  }

  // getAll reads every draft record in the store.
  async getAll<T>(): Promise<DraftRecord<T>[]> {
    const db = await this.getDb();
    return db.getAll(this.storeName);
  }

  // put writes a draft record to the store.
  async put<T>(record: DraftRecord<T>): Promise<void> {
    const db = await this.getDb();
    await db.put(this.storeName, record);
  }

  // delete removes a draft record by local_id.
  async delete(localId: string): Promise<void> {
    const db = await this.getDb();
    await db.delete(this.storeName, localId);
  }

  // clear removes every draft record from the store.
  async clear(): Promise<void> {
    const db = await this.getDb();
    await db.clear(this.storeName);
  }
}

// -------------------------------------------------------------------
// Store Instances (exported)
// -------------------------------------------------------------------
// reportDraftStore holds in-progress daily report drafts.
// ledgerDraftStore holds in-progress private ledger entry drafts.
// reportSnapshotStore holds previously synced report snapshots for
// offline read fallback on /report/list.
// Kept in separate stores so daily-report and ledger data stay isolated.
export const reportDraftStore = new OfflineStore('site-report', 'report-drafts');
export const ledgerDraftStore = new OfflineStore('site-report', 'ledger-drafts');
export const reportSnapshotStore = new OfflineStore('site-report', 'report-snapshots');
