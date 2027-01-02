let connection;

function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      return reject(new Error('IndexedDB is not available in this environment.'));
    }
    const request = indexedDB.open('leaf-reader', 1);
    let blocked = false;
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('data')) {
        db.createObjectStore('data');
      }
    };
    request.onsuccess = () => {
      // A blocked open can still succeed long after its caller has given up.
      if (blocked) request.result.close();
      else resolve(request.result);
    };
    request.onerror = () => reject(request.error || new Error('Failed to open database.'));
    request.onblocked = () => {
      blocked = true;
      reject(new Error('Database open blocked by another tab.'));
    };
  });
}

function database() {
  if (connection) return connection;
  // Do not replay a failed write. Allow the next operation to open a fresh
  // connection after storage eviction or another tab's version change.
  const reset = () => {
    if (connection === opening) connection = undefined;
  };
  const opening = openDB().then(db => {
    db.onclose = reset;
    db.onversionchange = () => {
      db.close();
      reset();
    };
    return db;
  }, error => {
    reset();
    throw error;
  });
  connection = opening;
  return opening;
}

export async function get(key) {
  const d = await database();
  return new Promise((resolve, reject) => {
    try {
      const tx = d.transaction('data', 'readonly');
      const req = tx.objectStore('data').get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
    } catch (e) {
      reject(e);
    }
  });
}

export async function put(key, value) {
  const d = await database();
  return new Promise((resolve, reject) => {
    try {
      const tx = d.transaction('data', 'readwrite');
      tx.objectStore('data').put(value, key);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
    } catch (e) {
      reject(e);
    }
  });
}

export async function remove(key) {
  const d = await database();
  return new Promise((resolve, reject) => {
    try {
      const tx = d.transaction('data', 'readwrite');
      tx.objectStore('data').delete(key);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
    } catch (e) {
      reject(e);
    }
  });
}

// Estimates cover the entire origin, including caches, not just imported books.
export async function storageSummary(storage) {
  try {
    const estimate = await storage?.estimate?.();
    if (
      !estimate ||
      !Number.isFinite(estimate.usage) ||
      !Number.isFinite(estimate.quota) ||
      estimate.usage < 0 ||
      estimate.quota <= 0
    )
      return null;
    return {
      usage: estimate.usage,
      quota: estimate.quota,
      available: Math.max(0, estimate.quota - estimate.usage),
    };
  } catch {
    return null;
  }
}

// Only read keys at startup. Downloaded books can be many MB each.
export async function downloadedIds() {
  const d = await database();
  return new Promise((resolve, reject) => {
    const req = d
      .transaction('data')
      .objectStore('data')
      .getAllKeys(IDBKeyRange.bound('offline:', 'offline:\uffff'));
    req.onsuccess = () => resolve(new Set(req.result.map(key => key.slice('offline:'.length))));
    req.onerror = () => reject(req.error);
  });
}

// All checks and writes share one transaction. A tab with an old shelf
// cannot write a moved book back into the ordinary metadata on pagehide.
export async function commit(checks, writes, deletes = []) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('data', 'readwrite');
    const data = tx.objectStore('data');
    let error, remaining = checks.length;
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(error || tx.error || Error('Storage transaction aborted.'));
    function apply() {
      try {
        for (const [key, value] of writes) data.put(value, key);
        for (const key of deletes) data.delete(key);
      } catch (e) {
        error = e;
        tx.abort();
      }
    }
    if (!remaining) apply();
    for (const [key, expected] of checks) {
      const request = data.get(key);
      request.onsuccess = () => {
        if (error) return;
        if (request.result !== expected) {
          error = Error('Library changed in another tab. Reload before continuing.');
          tx.abort();
        } else if (!--remaining) apply();
      };
    }
  });
}
