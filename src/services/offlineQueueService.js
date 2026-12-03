// Offline Action Queue backed by IndexedDB (with in-memory fallback for non-browser tests)

const DB_NAME = 'healthexpress_offline_queue';
const DB_VERSION = 1;
const STORE_NAME = 'queued_actions';

const memoryStore = new Map();

function hasIndexedDb() {
  return typeof indexedDB !== 'undefined';
}

function openQueueDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function isLikelyNetworkError(error) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const msg = String(error?.message || error || '').toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('timeout')
  );
}

export async function listQueuedActions() {
  if (!hasIndexedDb()) {
    return Array.from(memoryStore.values()).sort((a, b) => a.clientEventTime.localeCompare(b.clientEventTime));
  }
  const db = await openQueueDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => {
      const rows = Array.isArray(req.result) ? req.result : [];
      rows.sort((a, b) => String(a.clientEventTime).localeCompare(String(b.clientEventTime)));
      resolve(rows);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueOfflineAction({ type, payload }) {
  const item = {
    id:
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `offline_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    type,
    payload,
    status: 'PENDING',
    conflictReason: null,
    clientEventTime: new Date().toISOString()
  };

  if (!hasIndexedDb()) {
    memoryStore.set(item.id, item);
    return item;
  }

  const db = await openQueueDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(item);
    tx.oncomplete = () => resolve(item);
    tx.onerror = () => reject(tx.error);
  });
}

export async function removeQueuedAction(id) {
  if (!hasIndexedDb()) {
    memoryStore.delete(id);
    return;
  }
  const db = await openQueueDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function markQueuedActionConflict(id, reason) {
  if (!hasIndexedDb()) {
    const existing = memoryStore.get(id);
    if (existing) {
      memoryStore.set(id, { ...existing, status: 'CONFLICT', conflictReason: reason });
    }
    return;
  }
  const db = await openQueueDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const existing = getReq.result;
      if (existing) {
        store.put({ ...existing, status: 'CONFLICT', conflictReason: reason });
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Replays pending actions in chronological order.
 * - Successful items are removed from the queue.
 * - Network errors pause replay so order is preserved.
 * - Server validation/transition errors are marked CONFLICT for user review (never silently dropped).
 */
export async function replayOfflineQueue(executor) {
  const items = await listQueuedActions();
  const pending = items.filter((item) => item.status === 'PENDING');
  let syncedCount = 0;
  let conflictCount = 0;

  for (const item of pending) {
    try {
      await executor(item);
      await removeQueuedAction(item.id);
      syncedCount += 1;
    } catch (err) {
      if (isLikelyNetworkError(err)) {
        break;
      }
      await markQueuedActionConflict(item.id, err?.message || 'Server rejected outdated action.');
      conflictCount += 1;
    }
  }

  return { syncedCount, conflictCount, remaining: await listQueuedActions() };
}

export async function clearMemoryQueueForTests() {
  memoryStore.clear();
}
