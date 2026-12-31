// These are classic UMD distributions. Load in order, sharing a pending request
// across simultaneous imports, downloads and reader opens.
const pending = new Map();
function load(name, path) {
  if (globalThis[name]) return Promise.resolve(globalThis[name]);
  if (pending.has(name)) return pending.get(name);
  const job = new Promise((resolve, reject) => {
    const tag = document.createElement('script');
    tag.src = path;
    tag.onload = () => globalThis[name] ? resolve(globalThis[name]) : tag.onerror();
    tag.onerror = () => reject(Error('Could not load ' + name + '. Reconnect and try again.'));
    document.head.append(tag);
  }).finally(() => pending.delete(name));
  pending.set(name, job);
  return job;
}

export const loadZip = () => load('JSZip', 'vendor/jszip.min.js');

export async function loadReader() {
  if (globalThis.ePub) return globalThis.ePub;
  await loadZip();
  return load('ePub', 'vendor/epub.min.js');
}
