// Retain at most one recently read archive. A record replacement, source
// change, tab backgrounding or failed open invalidates this transient copy.
export function createReopenCache(memory = globalThis.navigator?.deviceMemory) {
  const limit = (memory >= 8 ? 32 : memory >= 4 ? 12 : 4) * 1024 * 1024;
  let last;

  function clear() {
    last = undefined;
  }

  function remember(record, bytes, local) {
    clear();
    if (bytes?.byteLength && bytes.byteLength <= limit) {
      last = { record, bytes, local, path: record.path };
    }
  }

  function take(record, local) {
    const cached = last;
    clear();
    if (cached?.record === record && cached.local === local && cached.path === record.path) {
      return cached.bytes;
    }
  }
  return { clear, remember, take };
}
