'use client';

export type OfflineMutationType =
  | 'CREATE_SALE'
  | 'CREATE_RESERVA'
  | 'RECORD_AVARIA'
  | 'SUBMIT_BLIND_COUNT';

export interface OfflineMutationRecord {
  id: string;
  type: OfflineMutationType;
  summary: string;
  payload: Record<string, unknown>;
  criadoEm: string;
  tentativas: number;
  ultimoErro?: string | null;
}

const DB_NAME = 'techstore_mz_offline_db';
const DB_VERSION = 1;

const STORE_PRODUCTS = 'catalog_products';
const STORE_CATEGORIES = 'catalog_categories';
const STORE_QUEUE = 'sync_queue';

const LS_FALLBACK_PRODUCTS = 'techstore_offline_products';
const LS_FALLBACK_CATEGORIES = 'techstore_offline_categories';
const LS_FALLBACK_QUEUE = 'techstore_offline_sync_queue';

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_PRODUCTS)) {
          db.createObjectStore(STORE_PRODUCTS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_CATEGORIES)) {
          db.createObjectStore(STORE_CATEGORIES, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_QUEUE)) {
          db.createObjectStore(STORE_QUEUE, { keyPath: 'id' });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveOfflineProducts<T extends { id: number }>(products: T[]): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LS_FALLBACK_PRODUCTS, JSON.stringify(products));
  } catch {
    // ignore quota error
  }

  const db = await openOfflineDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_PRODUCTS, 'readwrite');
      const store = tx.objectStore(STORE_PRODUCTS);
      store.clear();
      for (const p of products) {
        store.put(p);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getOfflineProducts<T = any>(): Promise<T[]> {
  if (typeof window === 'undefined') return [];
  const db = await openOfflineDb();
  if (db) {
    const items = await new Promise<T[]>((resolve) => {
      try {
        const tx = db.transaction(STORE_PRODUCTS, 'readonly');
        const store = tx.objectStore(STORE_PRODUCTS);
        const req = store.getAll();
        req.onsuccess = () => resolve((req.result as T[]) ?? []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
    if (items.length > 0) return items;
  }

  try {
    const raw = localStorage.getItem(LS_FALLBACK_PRODUCTS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as T[];
    }
  } catch {
    // ignore
  }
  return [];
}

export async function saveOfflineCategories<T extends { id: number }>(categories: T[]): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LS_FALLBACK_CATEGORIES, JSON.stringify(categories));
  } catch {
    // ignore
  }

  const db = await openOfflineDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_CATEGORIES, 'readwrite');
      const store = tx.objectStore(STORE_CATEGORIES);
      store.clear();
      for (const c of categories) {
        store.put(c);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getOfflineCategories<T = any>(): Promise<T[]> {
  if (typeof window === 'undefined') return [];
  const db = await openOfflineDb();
  if (db) {
    const items = await new Promise<T[]>((resolve) => {
      try {
        const tx = db.transaction(STORE_CATEGORIES, 'readonly');
        const store = tx.objectStore(STORE_CATEGORIES);
        const req = store.getAll();
        req.onsuccess = () => resolve((req.result as T[]) ?? []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
    if (items.length > 0) return items;
  }

  try {
    const raw = localStorage.getItem(LS_FALLBACK_CATEGORIES);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as T[];
    }
  } catch {
    // ignore
  }
  return [];
}

export async function decrementOfflineProductStock(
  items: Array<{ produtoId: number; quantidade: number }>
): Promise<void> {
  const current = await getOfflineProducts<any>();
  if (current.length === 0) return;

  const map = new Map<number, number>();
  for (const it of items) {
    map.set(it.produtoId, (map.get(it.produtoId) ?? 0) + it.quantidade);
  }

  const updated = current.map((p) => {
    const dec = map.get(Number(p.id));
    if (!dec) return p;
    return {
      ...p,
      stockActual: Math.max(0, Number(p.stockActual || 0) - dec),
    };
  });

  await saveOfflineProducts(updated);
}

export async function getOfflineQueue(): Promise<OfflineMutationRecord[]> {
  if (typeof window === 'undefined') return [];
  const db = await openOfflineDb();
  if (db) {
    const items = await new Promise<OfflineMutationRecord[]>((resolve) => {
      try {
        const tx = db.transaction(STORE_QUEUE, 'readonly');
        const store = tx.objectStore(STORE_QUEUE);
        const req = store.getAll();
        req.onsuccess = () => resolve((req.result as OfflineMutationRecord[]) ?? []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
    if (items.length > 0) {
      return items.sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));
    }
  }

  try {
    const raw = localStorage.getItem(LS_FALLBACK_QUEUE);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return (parsed as OfflineMutationRecord[]).sort((a, b) =>
          a.criadoEm.localeCompare(b.criadoEm)
        );
      }
    }
  } catch {
    // ignore
  }

  return [];
}

async function persistQueueArray(queue: OfflineMutationRecord[]): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LS_FALLBACK_QUEUE, JSON.stringify(queue));
  } catch {
    // ignore
  }

  const db = await openOfflineDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_QUEUE, 'readwrite');
      const store = tx.objectStore(STORE_QUEUE);
      store.clear();
      for (const item of queue) {
        store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function enqueueOfflineMutation(
  type: OfflineMutationType,
  payload: Record<string, unknown>,
  summary: string
): Promise<OfflineMutationRecord> {
  const id = `MUT-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const record: OfflineMutationRecord = {
    id,
    type,
    summary,
    payload: { ...payload, clientMutationId: id },
    criadoEm: new Date().toISOString(),
    tentativas: 0,
    ultimoErro: null,
  };

  const current = await getOfflineQueue();
  current.push(record);
  await persistQueueArray(current);
  return record;
}

export async function removeOfflineMutation(id: string): Promise<void> {
  const current = await getOfflineQueue();
  const filtered = current.filter((item) => item.id !== id);
  await persistQueueArray(filtered);
}

let isSyncingNow = false;

export async function syncOfflineQueue(): Promise<{
  syncedCount: number;
  failedCount: number;
  remaining: number;
}> {
  if (typeof window === 'undefined' || !navigator.onLine) {
    const q = await getOfflineQueue();
    return { syncedCount: 0, failedCount: 0, remaining: q.length };
  }

  if (isSyncingNow) {
    const q = await getOfflineQueue();
    return { syncedCount: 0, failedCount: 0, remaining: q.length };
  }

  isSyncingNow = true;
  let syncedCount = 0;
  let failedCount = 0;

  try {
    const queue = await getOfflineQueue();
    if (queue.length === 0) {
      isSyncingNow = false;
      return { syncedCount: 0, failedCount: 0, remaining: 0 };
    }

    const remainingQueue: OfflineMutationRecord[] = [];

    for (const item of queue) {
      let endpoint = '/api/vendas';
      if (item.type === 'CREATE_SALE') endpoint = '/api/vendas';
      else if (item.type === 'CREATE_RESERVA') endpoint = '/api/comandas';
      else if (item.type === 'RECORD_AVARIA') endpoint = '/api/operacoes/quebra';
      else if (item.type === 'SUBMIT_BLIND_COUNT') endpoint = '/api/operacoes/contagem-cega';

      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item.payload),
        });

        if (res.ok) {
          syncedCount++;
        } else {
          const errData = await res.json().catch(() => ({}));
          const errMsg = errData.error || `HTTP ${res.status}`;
          // Se for erro 400/409 de negócio irreparável após 5 tentativas, descarta ou mantém marcado
          failedCount++;
          remainingQueue.push({
            ...item,
            tentativas: item.tentativas + 1,
            ultimoErro: errMsg,
          });
        }
      } catch (netErr) {
        failedCount++;
        remainingQueue.push({
          ...item,
          tentativas: item.tentativas + 1,
          ultimoErro: netErr instanceof Error ? netErr.message : 'Sem ligação ao servidor',
        });
      }
    }

    await persistQueueArray(remainingQueue);
    isSyncingNow = false;
    return {
      syncedCount,
      failedCount,
      remaining: remainingQueue.length,
    };
  } catch {
    isSyncingNow = false;
    const q = await getOfflineQueue();
    return { syncedCount, failedCount, remaining: q.length };
  }
}
