class TweenIDB {
  private db: IDBDatabase | null = null;

  private open(): Promise<IDBDatabase> {
    return new Promise((res, rej) => {
      const r = indexedDB.open('tween-studio', 1);
      r.onupgradeneeded = () => {
        if (!r.result.objectStoreNames.contains('p')) {
          r.result.createObjectStore('p');
        }
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }

  private async tx<T>(
    mode: IDBTransactionMode,
    fn: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    const db = this.db || (this.db = await this.open());
    return new Promise((res, rej) => {
      const t = db.transaction('p', mode);
      const rq = fn(t.objectStore('p'));
      t.oncomplete = () => res(rq.result);
      t.onerror = () => rej(t.error);
    });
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

  async delK(k: string): Promise<void> {
    try {
      await this.tx('readwrite', (s) => s.delete(k));
    } catch {
      // ignore storage errors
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
