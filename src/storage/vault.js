import { commit, get } from './database.js';
import { metadata } from './library.js';
import { bookBytes } from './books.js';
import { uid } from '../shared/id.js';

const encoder = new TextEncoder();
const random = size => crypto.getRandomValues(new Uint8Array(size));
const indexKey = 'private:index';
const revisionKey = 'private:revision';
const lists = ['books', 'annotations', 'sessions', 'vocabulary'];

async function derive(password, salt) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt },
    material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
  );
}

function params(id, iv) {
  return { name: 'AES-GCM', iv, additionalData: encoder.encode('leaf-private-v1/' + id) };
}
async function seal(key, id, bytes) {
  const iv = random(12);
  return { iv, bytes: await crypto.subtle.encrypt(params(id, iv), key, bytes) };
}
function open(key, id, record) {
  if (!record) throw Error('Missing private data.');
  return crypto.subtle.decrypt(params(id, record.iv), key, record.bytes);
}

export const hasVault = async () => Boolean(await get(indexKey));

export function partition(source, book) {
  const moved = {}, kept = {};
  for (const name of lists) {
    moved[name] = [];
    kept[name] = [];
    for (const item of source[name]) {
      const belongs = name === 'books' ? item.id === book.id :
        name === 'vocabulary' && !item.bookId ? item.book === book.title : item.bookId === book.id;
      (belongs ? moved : kept)[name].push(item);
    }
  }
  return { moved, kept };
}

export async function unlock(password, creating) {
  if (!globalThis.crypto?.subtle) throw Error('Private Library needs HTTPS and Web Crypto.');
  const record = await get(indexKey);
  if (creating === Boolean(record)) throw Error('Library changed. Reopen Private Library.');
  if (creating && password.trim().length < 10) throw Error('Use at least 10 characters.');
  const salt = record?.salt || random(16);
  const key = await derive(password, salt);
  let revision = record?.revision;
  let data = { books: [], annotations: [], sessions: [], vocabulary: [] };
  if (record) {
    try {
      data = JSON.parse(new TextDecoder().decode(await open(key, indexKey, record)));
    } catch {
      throw Error('Incorrect password or damaged private data.');
    }
  }

  // The key is non-exportable and lives only in this unlocked session.
  // Keep large archives separate from frequently updated reading positions.
  async function persist(json, checks = [], writes = [], deletes = []) {
    const next = uid();
    const index = await seal(key, indexKey, encoder.encode(json));
    await commit([[revisionKey, revision], ...checks], [
      [indexKey, { ...index, salt, revision: next }], [revisionKey, next], ...writes,
    ], deletes);
    revision = next;
  }
  let pending = Promise.resolve();
  function save() {
    const snapshot = JSON.stringify(data);
    pending = pending.catch(() => {}).then(() => persist(snapshot));
    return pending;
  }
  const read = async book => open(key, book.slot, await get(book.slot));

  async function transfer(store, book, intoPrivate) {
    await pending;
    const from = intoPrivate ? store : data;
    const to = intoPrivate ? data : store;
    if (!from.books.includes(book) || to.books.some(b => b.id === book.id || (b.hash && b.hash === book.hash)))
      throw Error('This book is missing or already exists on the other shelf.');
    const slot = intoPrivate ? 'private:book:' + uid() : book.slot;
    const publicKey = book.demo ? 'offline:' + book.id : book.id;
    const bytes = intoPrivate ? await bookBytes(book, store.downloads) : await read(book);
    if (!bytes?.byteLength) throw Error('Book unavailable. Reconnect and try again.');
    const payload = intoPrivate ? await seal(key, slot, bytes) : bytes;
    const { moved, kept } = partition(from, book);
    const entry = { ...book };
    if (intoPrivate) entry.slot = slot;
    else delete entry.slot;
    moved.books = [entry];
    const combined = Object.fromEntries(lists.map(name => [name, [...moved[name], ...to[name]]]));
    const visible = intoPrivate ? kept : combined;
    const hidden = intoPrivate ? combined : kept;
    const omitted = store.omitted.filter(id => id !== book.id);
    if (intoPrivate) omitted.push(book.id);
    const epoch = uid();
    await persist(JSON.stringify(hidden), [['shelf:epoch', store.epoch]], [
      ['meta', { ...metadata(store), ...visible, epoch }], ['shelf:omitted', omitted],
      ['shelf:epoch', epoch], [intoPrivate ? slot : publicKey, payload],
    ], [intoPrivate ? publicKey : slot]);
    Object.assign(store, visible, { omitted, epoch });
    Object.assign(data, hidden);
    store.reopen.clear();
    if (book.demo) {
      if (intoPrivate) store.downloads.delete(book.id);
      else store.downloads.add(book.id);
    }
  }
  return { data, save, read, transfer };
}
