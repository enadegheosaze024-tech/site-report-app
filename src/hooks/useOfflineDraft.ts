import { useState, useCallback } from 'react';
import { openDB, type IDBPDatabase } from 'idb';

interface Draft<T> {
  local_id: string;
  data: T;
  updated_at: string;
}

export function useOfflineDraft<T>(dbName: string, storeName: string) {
  const [loading, setLoading] = useState(false);

  const getDb = useCallback((): Promise<IDBPDatabase> => {
    return openDB(dbName, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName, { keyPath: 'local_id' });
        }
      },
    });
  }, [dbName, storeName]);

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

  const get = useCallback(
    async (localId: string): Promise<Draft<T> | null> => {
      const db = await getDb();
      return db.get(storeName, localId);
    },
    [getDb],
  );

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
