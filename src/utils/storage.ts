class TweenIDB {
  private db: IDBDatabase | null = null;
  private openPromise: Promise<IDBDatabase> | null = null;

  private open(): Promise<IDBDatabase> {
    if (this.openPromise) return this.openPromise;
    this.openPromise = new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('tween-studio', 1);
      r.onupgradeneeded = () => {
        if (!r.result.objectStoreNames.contains('p')) {
          r.result.createObjectStore('p');
        }
      };
      r.onsuccess = () => {
        const db = r.result;
        db.onclose = () => {
          if (this.db === db) this.db = null;
        };
        db.onversionchange = () => {
          try {
            db.close();
          } catch {
            // ignore
          }
          if (this.db === db) this.db = null;
        };
        db.onabort = () => {
          if (this.db === db) this.db = null;
        };
        this.db = db;
        this.openPromise = null;
        res(db);
      };
      r.onerror = () => {
        this.openPromise = null;
        rej(r.error);
      };
      r.onblocked = () => {
        this.openPromise = null;
      };
    });
    return this.openPromise;
  }

  private async getDB(): Promise<IDBDatabase> {
    if (this.db) return this.db;
    return this.open();
  }

  private runTx<T>(
    db: IDBDatabase,
    mode: IDBTransactionMode,
    fn: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    return new Promise((res, rej) => {
      const t = db.transaction('p', mode);
      const rq = fn(t.objectStore('p'));
      t.oncomplete = () => res(rq.result);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error('IndexedDB transaction aborted'));
    });
  }

  private async tx<T>(
    mode: IDBTransactionMode,
    fn: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    const db = await this.getDB();
    try {
      return await this.runTx(db, mode, fn);
    } catch {
      // Mobile browsers often close idle IDBDatabase connections while backgrounded;
      // clear the stale handle and retry once on a fresh connection.
      try {
        db.close();
      } catch {
        // ignore
      }
      if (this.db === db) this.db = null;
      const freshDb = await this.open();
      return this.runTx(freshDb, mode, fn);
    }
  }

  async getK<T = unknown>(k: string): Promise<T | null> {
    try {
      const res = await this.tx('readonly', (s) => s.get(k));
      return (res as T) ?? null;
    } catch {
      return null;
    }
  }

  async putK(k: string, v: unknown): Promise<boolean> {
    try {
      await this.tx('readwrite', (s) => s.put(v, k));
      return true;
    } catch {
      return false;
    }
  }

  async delK(k: string): Promise<boolean> {
    try {
      await this.tx('readwrite', (s) => s.delete(k));
      return true;
    } catch {
      return false;
    }
  }

  async list<T = unknown>(pre: string): Promise<T[]> {
    try {
      const res = await this.tx('readonly', (s) =>
        s.getAll(IDBKeyRange.bound(pre, pre + '\uffff')),
      );
      return (res as T[]) || [];
    } catch {
      return [];
    }
  }
}

export const IDB = new TweenIDB();
