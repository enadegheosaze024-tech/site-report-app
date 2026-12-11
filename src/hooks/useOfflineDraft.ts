// -------------------------------------------------------------------
// Imports
// -------------------------------------------------------------------
// useState / useCallback manage React state and memoized callbacks.
// openDB / IDBPDatabase come from the 'idb' library for IndexedDB access.
import { useState, useCallback } from 'react';
import { openDB, type IDBPDatabase } from 'idb';

// -------------------------------------------------------------------
// Types
// -------------------------------------------------------------------
// Draft<T> is the shape of a record stored in IndexedDB:
//   local_id       : client-generated UUID identifying the draft
//   data           : the draft payload (any shape T)
//   updated_at     : ISO timestamp of last modification
interface Draft<T> {
  local_id: string;
  data: T;
  updated_at: string;
}

// -------------------------------------------------------------------
// Hook
// -------------------------------------------------------------------
// useOfflineDraft<T> provides IndexedDB CRUD (save / get / remove) for
// offline draft persistence, scoped by database name and store name.
// Each call opens the database (creating the object store on first use)
// and performs the operation, with loading state toggled around writes.
// Returns { save, get, remove, loading }.
export function useOfflineDraft<T>(dbName: string, storeName: string) {
  const [loading, setLoading] = useState(false);

  // -------------------------------------------------------------------
  // Data Loading / API Calls (IndexedDB)
  // -------------------------------------------------------------------
  // getDb opens (or creates) the IndexedDB database and object store,
  // keyed by local_id. Memoized via useCallback so it is stable.
  const getDb = useCallback((): Promise<IDBPDatabase> => {
    return openDB(dbName, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName, { keyPath: 'local_id' });
        }
      },
    });
  }, [dbName, storeName]);

  // -------------------------------------------------------------------
  // Event Handlers
  // -------------------------------------------------------------------
  // save writes a draft record to IndexedDB, toggling loading around it.
  const save = useCallback(
    async (localId: string, data: T): Promise<void> => {
      setLoading(true);
      try {
        const db = await getDb();
        await db.put(storeName, { local_id: localId, data, updated_at: new Date().toISOString() });
      } finally {
        setLoading(false);
      }
    },
    [getDb],
  );

  // get reads a single draft record by local_id from IndexedDB.
  const get = useCallback(
    async (localId: string): Promise<Draft<T> | null> => {
      const db = await getDb();
      return db.get(storeName, localId);
    },
    [getDb],
  );

  // remove deletes a draft record by local_id from IndexedDB.
  const remove = useCallback(
    async (localId: string): Promise<void> => {
      setLoading(true);
      try {
        const db = await getDb();
        await db.delete(storeName, localId);
      } finally {
        setLoading(false);
      }
    },
    [getDb],
  );

  return { save, get, remove, loading };
}

export default { useOfflineDraft };
