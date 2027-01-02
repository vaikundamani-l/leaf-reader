// Public HTTPS pages only. Never forward session cookies or credentials.
export function publicUrl(value, base) {
  if (typeof value !== 'string' || !value.trim() || value.length > 2048) return null;
  try {
    const u = new URL(value, base);
    if (u.protocol === 'http:' && !u.port) u.protocol = 'https:';
    if (u.protocol !== 'https:' || u.username || u.password || u.port ||
        !/^[a-z\d.-]+\.[a-z]{2,}$/i.test(u.hostname) ||
        /\.(local|localhost|internal|lan|home|test|invalid|onion)$/i.test(u.hostname)) return null;
    u.hash = '';
    return u.href;
  } catch { return null; }
}

async function download(url, limit, headers = {}) {
  const response = await fetch(url, {
    headers, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
    redirect: 'error', signal: AbortSignal.timeout(15000),
  });
  if (!response.ok || !response.body || Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel();
    throw Error(response.ok && response.body ? 'This page is too large to import.' :
      'The website did not return a readable page.');
  }
  const reader = response.body.getReader();
  const parts = [];
  let total = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      throw Error('This page is too large to import.');
    }
    parts.push(value);
  }
  return new Blob(parts, { type: response.headers.get('content-type') || '' });
}

async function load({ url, relay, image }) {
  if (publicUrl(url) !== url) throw Error('Use a public website address.');
  if (image) {
    const file = await download(url, 1500000);
    const type = file.type.split(';')[0];
    if (!/^image\/(jpeg|png|webp|gif)$/.test(type)) return null;
    return { type, bytes: await file.arrayBuffer() };
  }
  if (relay) {
    const response = await download('https://r.jina.ai/' + url, 4000000, {
      Accept: 'application/json', 'X-Respond-With': 'html', 'X-Engine': 'direct',
    });
    const { data } = JSON.parse(await response.text());
    if (data?.httpStatus >= 400 || typeof data?.html !== 'string')
      throw Error('No public article was found.');
    return data.html;
  }
  const file = await download(url, 3000000);
  if (!/^(text\/html|application\/xhtml\+xml)/i.test(file.type)) throw Error('Choose an HTML article.');
  return file.text();
}

// Isolate networking in a disposable worker. The reader document keeps its
// restrictive connect-src policy and never runs code from the imported page.
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = async ({ data }) => {
    try { self.postMessage({ result: await load(data) }); }
    catch (error) { self.postMessage({ error: error.message }); }
  };
}

export function requestPage(options, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const worker = new Worker(new URL(import.meta.url), { type: 'module' });
    function finish(error, result) {
      signal.removeEventListener('abort', abort);
      worker.terminate();
      if (error) reject(error);
      else resolve(result);
    }
    const abort = () => finish(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
    worker.onerror = () => finish(Error('Website import is unavailable in this browser.'));
    worker.onmessage = ({ data }) => finish(data.error && Error(data.error), data.result);
    worker.postMessage(options);
  });
}
