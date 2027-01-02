import assert from 'node:assert/strict';
import JSZip from '../../vendor/jszip.min.js';
import { createReader } from '../../src/reader/engine.js';
import { restorePreferences } from '../../src/settings/preferences.js';
import { exportBackup, readBackup, mergeBackup, prepareRestore } from '../../src/storage/backup.js';
import { catalogue } from '../../src/library/catalogue.js';

const sample = catalogue[0];
const store = {
  books: [
    { id: 'local', hash: 'same' },
    { ...sample, favorite: true },
  ],
  annotations: [],
  vocabulary: [],
  sessions: [],
  prefs: {},
};
const backup = {
  books: [
    { id: 'backup', hash: 'same', title: 'Local copy', author: 'Author', added: 1 },
    { id: 'new', title: 'New import', author: 'Author', added: 2 },
    { ...sample, favorite: false, opened: 123, progress: 42 },
  ],
  annotations: [{ id: 'note', bookId: 'backup', cfi: 'position', text: 'quote' }],
  vocabulary: [{ id: 'word', word: 'book', definition: 'a volume' }],
  sessions: [{ id: 'session', bookId: 'backup', seconds: 15, day: '2026-12-31' }],
  prefs: {
    font: 'Arial',
    target: 'hi',
    spread: 'auto',
    align: 'justify',
    theme: 'custom',
    customBg: '#123456',
    customFg: '#eeeeee',
    flow: 'scrolled-doc',
    size: 999,
    line: 1.8,
  },
  downloads: new Set([sample.id]),
};
const bytes = new Uint8Array([10, 15, 42]);
await assert.rejects(exportBackup(backup, new JSZip(), async () => null), /missing/);
await assert.rejects(exportBackup(backup, new JSZip(), async () => ({ byteLength: 350 * 1024 * 1024 })), /restore limit/);
const blob = await exportBackup(backup, new JSZip(), async () => bytes);
const archive = await JSZip.loadAsync(await blob.arrayBuffer());
const data = await readBackup(archive);
assert.equal(data.version, 1);
assert.equal(data.downloads, undefined);
assert.equal(archive.file('books/' + sample.id + '.epub'), null);
const writes = [];
const write = async (key, buffer) => writes.push([key, new Uint8Array(buffer)]);
await mergeBackup(store, data, archive, write);
await mergeBackup(store, data, archive, write);
assert.deepEqual(writes, [['new', bytes]]);
assert.equal(store.books.length, 3);
assert.equal(store.books[1].favorite, true);
assert.equal(store.books[1].progress, 42);
assert.deepEqual(
  store.annotations.map(a => a.bookId),
  ['local']
);
assert.deepEqual(
  store.sessions.map(s => s.bookId),
  ['local']
);
assert.deepEqual(store.vocabulary, backup.vocabulary);
for (const key of ['font', 'target', 'spread', 'align', 'theme', 'customBg', 'customFg', 'flow', 'line']) {
  assert.equal(store.prefs[key], backup.prefs[key]);
}
assert.equal(store.prefs.size, 32);
restorePreferences(store.prefs, { font: 'evil', customBg: 'url(x)', size: NaN });
assert.equal(store.prefs.font, 'Arial');
assert.equal(store.prefs.customBg, '#123456');
assert.equal(store.prefs.size, 32);
// The Settings review must count only new records. A failed commit must leave
// catalogue state, local preferences and all book associations untouched.
const target = {
  books: [{ id: 'existing', hash: 'same', title: 'Renamed' }, { ...sample }],
  annotations: [], sessions: [], vocabulary: [], prefs: { font: 'Georgia' }, epoch: 'original',
};
const old = structuredClone(target);
const readerPreferences = target.prefs;
const linked = { ...data, vocabulary: [
  ...data.vocabulary, { id: 'w', word: 'test', definition: 'check', bookId: 'backup', book: 'Local copy' },
] };
const failed = prepareRestore(target, linked, archive, async (checks, changes) => {
  assert.deepEqual(checks, [['shelf:epoch', 'original']]);
  assert.deepEqual(changes.map(([key]) => key), ['new', 'meta', 'shelf:epoch']);
  assert.deepEqual(new Uint8Array(changes[0][1]), bytes);
  assert.equal(changes[1][1].epoch, changes[2][1]);
  assert.equal(changes[1][1].prefs.font, 'Arial');
  throw Error('storage full');
});
assert.deepEqual(failed.summary, { imports: 1, duplicates: 1, annotations: 1, words: 2, sessions: 1 });
assert.deepEqual(target, old);
await assert.rejects(failed.restore(), /storage full/);
assert.deepEqual(target, old);
await assert.rejects(failed.restore(true, AbortSignal.abort()), { name: 'AbortError' });
assert.deepEqual(target, old);
for (const id of ['backup', 'new']) {
  assert.throws(() => prepareRestore({ ...target, omitted: [id] }, linked, archive), /private books/);
}
assert.throws(() => prepareRestore({ ...target, omitted: ['hidden'] }, {
  ...linked, vocabulary: [{ ...linked.vocabulary[1], bookId: 'hidden' }],
}, archive), /private books/);
assert.throws(() => prepareRestore(target, {
  ...linked, books: [{ id: 'existing', hash: 'different' }],
}, archive), /different book/);
const approved = prepareRestore(target, linked, archive, async () => {});
await approved.restore(false);
assert.equal(target.prefs.font, 'Georgia');
assert.equal(target.prefs, readerPreferences);
assert.equal(target.books[1].progress, 42);
assert.equal(target.annotations[0].bookId, 'existing');
assert.equal(target.sessions[0].bookId, 'existing');
assert.equal(target.vocabulary[1].bookId, 'existing');
assert.equal(target.vocabulary[1].book, 'Renamed');
assert.deepEqual(prepareRestore(target, linked, archive).summary, {
  imports: 0, duplicates: 2, annotations: 0, words: 0, sessions: 0,
});
await assert.rejects(approved.restore(), /library changed/);
console.log('PASS backup preview, atomic write failure, cancellation, private conflicts and remapped words');

archive.remove('books/new.epub');
await assert.rejects(readBackup(archive), /missing a book/);
console.log('PASS ZIP round trip, duplicate imports, preference validation and missing files');

// Exercise the real lifecycle while controlling the two asynchronous boundaries.
const nodes = new Map();
let focusTarget;
const noop = () => {};
globalThis.document = {
  documentElement: {},
  body: { style: {} },
  querySelector(key) {
    if (!nodes.has(key)) nodes.set(key, { replaceChildren: noop, focus: () => { focusTarget = key; } });
    return nodes.get(key);
  },
};
globalThis.window = {};
const session = {};
const reader = createReader({
  session,
  store: { downloads: new Set(), reopen: { take: noop } },
  render: noop,
  clock: { pauseReading: noop },
  speech: { stopTTS: noop },
  tools: { setTimer: noop, expandTools: noop },
});
let release;
let epubCalls = 0;
globalThis.fetch = () =>
  new Promise(resolve => {
    release = resolve;
  });
globalThis.ePub = () => {
  epubCalls++;
};
const response = { arrayBuffer: async () => new ArrayBuffer(1) };
const opening = reader.openBook(sample);
reader.closeReader();
assert.equal(focusTarget, '#main [role="main"]', 'A canceled open should restore shelf focus');
release(response);
await opening;
assert.equal(epubCalls, 0);
assert.equal(session.current, null);

let ready;
let destroyed = 0;
globalThis.fetch = async () => response;
globalThis.ePub = () => ({
  ready: new Promise(resolve => {
    ready = resolve;
  }),
  destroy() {
    destroyed++;
  },
});
const waiting = reader.openBook(sample);
await new Promise(resolve => setImmediate(resolve));
reader.closeReader();
ready();
await waiting;
assert.equal(destroyed, 1);
assert.equal(session.book, null);
assert.equal(session.current, null);
console.log('PASS close during download and EPUB initialization disposes each book once');
