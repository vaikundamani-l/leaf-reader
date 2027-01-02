import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, existsSync } from 'node:fs';
import site from '../../scripts/site.cjs';

const source = readFileSync(new URL('../../sw.js', import.meta.url), 'utf8');
const events = {};
const cache = new Map();
const scope = 'https://example.test/leaf-reader/';
const self = {
  registration: { scope },
  location: { origin: 'https://example.test' },
  addEventListener: (name, fn) => (events[name] = fn),
  skipWaiting() {},
};
const removed = [];
const previous = ['leaf-v20', 'leaf-v21', 'leaf-shell-0123456789abcdef'];
let current;
self.clients = { claim() {} };
const caches = {
  keys: async () => [...previous, 'other-app', current],
  delete: async key => removed.push(key),
  open: async key => {
    current = key;
    return {
      addAll: async requests => {
        for (const { url } of requests) {
          assert.ok(url.startsWith(scope));
          const path = url.slice(scope.length) || 'index.html';
          assert.ok(existsSync(new URL('../../' + path, import.meta.url)), 'Missing asset ' + path);
          cache.set(url, path);
        }
      },
      match: async request => cache.get(request.url),
    };
  },
};
vm.runInNewContext(source, { self, caches, URL, Request });
let install;
events.install({ waitUntil: job => (install = job) });
await install;
let activation;
events.activate({ waitUntil: job => (activation = job) });
await activation;
assert.deepEqual(removed, previous);
assert.match(current, /^leaf-shell-[a-f0-9]{16}$/);
const runtime = [...site.siteFiles()].filter(
  path => !path.startsWith('library/') && !['.nojekyll', 'sw.js'].includes(path)
);
assert.deepEqual(
  [...cache.values()].filter(path => path.endsWith('.epub')),
  ['library/personal-development-economics/room.epub']
);
for (const path of runtime) {
  let response;
  events.fetch({ request: { url: scope + path, method: 'GET' }, respondWith: job => (response = job) });
  assert.equal(await response, path, 'Should serve offline from a subdirectory');
}
for (const url of ['https://example.test/other/page.html', scope + 'library/other.epub']) {
  events.fetch({
    request: { url, method: 'GET' },
    respondWith: () => assert.fail('Should bypass cache for ' + url),
  });
}
for (const options of [{cache: 'no-store'}, {headers: {Range: 'bytes=0-10'}}]) {
  events.fetch({
    request: new Request(scope + 'index.html', options),
    respondWith: () => assert.fail('Do not intercept no-store or range requests'),
  });
}
console.log('PASS service worker install, offline shell and EPUB cache boundaries');

async function testNetworkFallback() {
  const events = {},
    cache = new Map([['app', 'old']]);
  let online = true, policy = 'public';
  const sw = {
    self: {
      location: { origin: 'https://example.com' },
      addEventListener: (name, fn) => (events[name] = fn),
      clients: { claim() {} },
      skipWaiting() {},
    },
    caches: {
      open: async () => ({
        match: async request => cache.get(request.url),
        put: async (request, response) => cache.set(request.url, response.value),
      }),
    },
    fetch: async () => {
      if (!online) throw Error('offline');
      return {
        ok: true,
        value: 'new',
        headers: new Headers({'Cache-Control': policy}),
        clone() {
          return this;
        },
      };
    },
    URL,
  };
  vm.createContext(sw);
  vm.runInContext(source, sw);
  async function request() {
    let result;
    events.fetch({
      request: { url: 'https://example.com/app', method: 'GET' },
      respondWith(value) {
        result = value;
      },
    });
    return result;
  }
  cache.set('https://example.com/app', 'old');
  policy = 'private, No-Store';
  assert.equal((await request()).value, 'new');
  assert.equal(cache.get('https://example.com/app'), 'old');
  policy = 'public';
  assert.equal((await request()).value, 'new');
  online = false;
  assert.equal(await request(), 'new');
  // A quota failure during cache.put must not prevent a successful online book request.
  online = true;
  sw.caches.open = async () => ({
    match: async request => cache.get(request.url),
    put: async () => {
      throw Error('QuotaExceededError');
    },
  });
  assert.equal((await request()).value, 'new');
  // Cache Storage may be disabled by browser privacy settings or fail to open.
  sw.caches.open = async () => {
    throw Error('Cache Storage unavailable');
  };
  assert.equal((await request()).value, 'new', 'Network responses should work without Cache Storage');
  online = false;
  await assert.rejects(request(), /offline/, 'Offline requests without Cache Storage must reject');
  // Service workers must not intercept non-GET or cross-origin requests.
  let intercepted = false;
  events.fetch({
    request: { url: 'https://example.com/app', method: 'POST' },
    respondWith() {
      intercepted = true;
    },
  });
  assert.equal(intercepted, false, 'POST requests must not be intercepted');
  events.fetch({
    request: { url: 'https://other.example.com/app', method: 'GET' },
    respondWith() {
      intercepted = true;
    },
  });
  assert.equal(intercepted, false, 'Cross-origin requests must not be intercepted');
  console.log(
    'PASS online cache refresh, offline fallback, cache quota, unavailable storage and request-scope isolation'
  );
}

await testNetworkFallback();
