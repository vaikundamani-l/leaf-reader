import { fileType } from '../shared/media.js';
import { catalogue } from '../library/catalogue.js';
import { restorePreferences } from '../settings/preferences.js';
import { archiveBytes, archiveEntries, checkArchive } from './archive.js';
import { uid } from '../shared/id.js';
import { commit, get } from './database.js';
import { metadata } from './library.js';

export function isValidBookId(id) {
  return typeof id === 'string' && id !== 'meta' && /^[a-zA-Z0-9_-]+$/.test(id);
}
export function isSafeCoverUrl(cover) {
  return typeof cover === 'string' && /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(cover);
}

function checkPrivate(store, data) {
  if (!store.omitted?.length) return;
  const hidden = new Set(store.omitted);
  if (data.books.some(book => hidden.has(book.id)) ||
      [data.annotations, data.vocabulary, data.sessions].some(rows => rows.some(row => hidden.has(row.bookId)))) {
    throw Error('This backup includes private books. Move them back before restoring it.');
  }
}

export async function exportBackup(store, zip, read = get) {
  checkPrivate(store, store);
  const manifest = JSON.stringify({ version: 1, ...metadata(store) });
  const imports = store.books.filter(b => !b.demo);
  let size = new TextEncoder().encode(manifest).byteLength;
  // Account for leaf.json and the books/ directory. Do not offer an unrestorable ZIP.
  if (imports.length + 2 > archiveEntries || size > archiveBytes)
    throw Error('This library exceeds the backup archive limits.');
  zip.file('leaf.json', manifest);
  for (const b of imports) {
    const data = await read(b.id);
    if (!data) throw Error('Backup stopped. A book is missing from browser storage.');
    size += data.byteLength ?? data.size;
    if (size > archiveBytes) throw Error('Backup exceeds the 350 MB restore limit. Keep your original files.');
    zip.file('books/' + b.id + '.' + fileType(b), data);
  }
  return zip.generateAsync({ type: 'blob' });
}

export async function readBackup(z) {
  checkArchive(z, 'backup');
  const entry = z.file('leaf.json');
  if (!entry) throw Error('This is not a Leaf backup.');
  let data;
  try {
    data = JSON.parse(await entry.async('string'));
  } catch {
    throw Error('Could not read the backup manifest.');
  }
  if (
    data?.version !== 1 ||
    !Array.isArray(data.books) ||
    !Array.isArray(data.annotations) ||
    !Array.isArray(data.vocabulary) ||
    !Array.isArray(data.sessions) ||
    (data.prefs != null && (typeof data.prefs !== 'object' || Array.isArray(data.prefs)))
  ) {
    throw Error('Invalid backup structure.');
  }

  for (const entry of data.vocabulary) {
    if (
      typeof entry?.id !== 'string' ||
      typeof entry.word !== 'string' ||
      typeof entry.definition !== 'string' ||
      (entry.book != null && typeof entry.book !== 'string') ||
      (entry.bookId != null && !isValidBookId(entry.bookId)) ||
      (entry.note != null && typeof entry.note !== 'string')
    )
      throw Error('Invalid vocabulary record.');
  }
  for (const session of data.sessions) {
    if (
      typeof session?.id !== 'string' ||
      !isValidBookId(session.bookId) ||
      typeof session.day !== 'string' ||
      !Number.isFinite(session.seconds) ||
      session.seconds < 0
    ) {
      throw Error('Invalid reading session.');
    }
  }
  const backupIds = new Set();
  for (const b of data.books) {
    if (
      !isValidBookId(b?.id) ||
      backupIds.has(b.id) ||
      b.slot != null ||
      (b.demo != null && typeof b.demo !== 'boolean') ||
      (b.hash != null && typeof b.hash !== 'string') ||
      typeof b.title !== 'string' ||
      typeof b.author !== 'string' ||
      !Number.isFinite(b.added)
    ) {
      throw Error('Invalid book data.');
    }
    if (b.format != null && !['epub','md','html','txt','pdf','cbz','mp3','m4b'].includes(b.format))
      throw Error('Unknown book format.');
    if (b.demo && fileType(b) !== 'epub') throw Error('Invalid catalogue format.');
    if (b.pageMarks != null && (!Array.isArray(b.pageMarks) || !b.pageMarks.every(Number.isSafeInteger)))
      throw Error('Invalid page bookmarks.');
    backupIds.add(b.id);
    if (
      ['collection', 'category', 'language', 'cfi', 'chapter', 'sourceUrl'].some(
        key => b[key] != null && typeof b[key] !== 'string'
      )
    ) {
      throw Error('Invalid book metadata.');
    }
    if (b.cover && !isSafeCoverUrl(b.cover)) {
      b.cover = null;
    }
    if (b.demo && !catalogue.some(x => x.id === b.id && x.path === b.path)) throw Error('Unknown sample book.');
    if (!b.demo && !z.file('books/' + b.id + '.' + fileType(b))) throw Error('Backup is missing a book.');
  }
  for (const a of data.annotations) {
    if (typeof a?.id !== 'string' || !isValidBookId(a.bookId) || typeof a.cfi !== 'string' ||
        typeof a.text !== 'string' || ['note', 'type', 'color'].some(key => a[key] != null && typeof a[key] !== 'string'))
      throw Error('Invalid annotation.');
  }
  return data;
}

// Plan the merge on detached lists. No file or live record changes during preview.
function planMerge(store, data) {
  checkPrivate(store, data);
  const books = store.books.map(book => book.demo ? { ...book } : book);
  const byId = new Map(books.map(book => [book.id, book]));
  const byHash = new Map(books.filter(book => book.hash).map(book => [book.hash, book]));
  const idMap = new Map();
  const files = [];
  let duplicates = 0;
  for (const b of data.books) {
    const existing = byId.get(b.id) || (b.hash && byHash.get(b.hash));
    if (existing) {
      if (Boolean(existing.demo) !== Boolean(b.demo) || (existing.hash && b.hash && existing.hash !== b.hash))
        throw Error('A book ID belongs to a different book. The backup cannot be merged.');
      if (!b.demo) duplicates++;
      // A fresh device already has catalogue entries. Only fill missing state.
      if (existing.demo) {
        if (!existing.opened && existing.completed === undefined) {
          for (const key of ['opened', 'cfi', 'chapter', 'progress', 'completed']) {
            if (b[key] !== undefined) existing[key] = b[key];
          }
        }
        for (const key of ['favorite', 'later', 'collection', 'realBook', 'pageMotion', 'binding', 'lamp']) {
          if (existing[key] === undefined && b[key] !== undefined) existing[key] = b[key];
        }
      }
      idMap.set(b.id, existing.id);
      continue;
    }
    if (!b.demo) files.push(b);
    books.push(b);
    byId.set(b.id, b);
    if (b.hash) byHash.set(b.hash, b);
  }
  function combine(name) {
    const rows = [...store[name]];
    const ids = new Set(rows.map(item => item.id));
    for (const item of data[name]) {
      if (ids.has(item.id)) continue;
      const bookId = idMap.get(item.bookId) || item.bookId;
      if (name !== 'vocabulary' && !byId.has(bookId)) continue;
      ids.add(item.id);
      if (bookId === item.bookId) rows.push(item);
      else if (name === 'vocabulary') rows.push({ ...item, bookId, book: byId.get(bookId).title });
      else rows.push({ ...item, bookId });
    }
    return rows;
  }
  const annotations = combine('annotations');
  const vocabulary = combine('vocabulary');
  const sessions = combine('sessions');
  const summary = {
    imports: files.length, duplicates,
    annotations: annotations.length - store.annotations.length,
    words: vocabulary.length - store.vocabulary.length,
    sessions: sessions.length - store.sessions.length,
  };
  return { records: { books, annotations, vocabulary, sessions }, files, summary };
}

async function readFiles(files, z, write) {
  for (const book of files) {
    const entry = z.file('books/' + book.id + '.' + fileType(book));
    const bytes = await entry.async('arraybuffer');
    if (!bytes.byteLength) throw Error('Backup contains an empty book.');
    await write(book.id, bytes);
  }
}

export async function mergeBackup(store, data, z, write) {
  if (!write) return prepareRestore(store, data, z).restore();
  const { records, files } = planMerge(store, data);
  await readFiles(files, z, write);
  Object.assign(store, records);
  restorePreferences(store.prefs, data.prefs);
}

// Unpack before opening the IndexedDB transaction. Commit the book bytes,
// metadata and new shelf revision together, then update the visible shelf.
export function prepareRestore(store, data, z, save = commit) {
  const { records, files, summary } = planMerge(store, data);
  const epoch = store.epoch;
  const snapshot = JSON.stringify(metadata(store));
  async function restore(includePreferences = true, signal) {
    const writes = [];
    await readFiles(files, z, (key, value) => {
      signal?.throwIfAborted();
      writes.push([key, value]);
    });
    signal?.throwIfAborted();
    if (store.epoch !== epoch || snapshot !== JSON.stringify(metadata(store)))
      throw Error('Your library changed. Select the backup again.');
    const prefs = { ...store.prefs };
    if (includePreferences) restorePreferences(prefs, data.prefs);
    const next = { ...records, prefs, epoch: uid() };
    await save([['shelf:epoch', epoch]], [...writes, ['meta', next], ['shelf:epoch', next.epoch]]);
    // Page-turn controls retain the original preferences object.
    Object.assign(store.prefs, prefs);
    Object.assign(store, records, { epoch: next.epoch });
    store.reopen?.clear();
  }
  return { summary, restore };
}
