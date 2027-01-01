import { fileType } from '../shared/media.js';
import { catalogue } from '../library/catalogue.js';
import { restorePreferences } from '../settings/preferences.js';
import { archiveBytes, archiveEntries, checkArchive } from './archive.js';
import { get, put } from './database.js';
import { metadata } from './library.js';

export function isValidBookId(id) {
  return typeof id === 'string' && id !== 'meta' && /^[a-zA-Z0-9_-]+$/.test(id);
}
export function isSafeCoverUrl(cover) {
  return typeof cover === 'string' && /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(cover);
}

export async function exportBackup(store, zip, read = get) {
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
  const data = JSON.parse(await entry.async('string'));
  if (
    data?.version !== 1 ||
    !Array.isArray(data.books) ||
    !Array.isArray(data.annotations) ||
    !Array.isArray(data.vocabulary) ||
    !Array.isArray(data.sessions)
  ) {
    throw Error('Invalid backup structure.');
  }

  for (const entry of data.vocabulary) {
    if (
      typeof entry?.id !== 'string' ||
      typeof entry.word !== 'string' ||
      typeof entry.definition !== 'string' ||
      (entry.book != null && typeof entry.book !== 'string')
    )
      throw Error('Invalid vocabulary record.');
  }
  for (const session of data.sessions) {
    if (
      typeof session?.id !== 'string' ||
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
    if (typeof a?.id !== 'string' || typeof a.cfi !== 'string' || typeof a.text !== 'string')
      throw Error('Invalid annotation.');
  }
  return data;
}

export async function mergeBackup({ books, annotations, vocabulary, sessions, prefs }, data, z, write = put) {
  const idMap = new Map();
  for (const b of data.books) {
    const existing = books.find(x => x.id === b.id || (b.hash && x.hash === b.hash));
    if (existing) {
      // A fresh device already has catalogue entries. Only fill missing state.
      if (existing.demo && b.demo) {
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
    if (!b.demo) await write(b.id, await z.file('books/' + b.id + '.' + fileType(b)).async('arraybuffer'));
    books.push(b);
    idMap.set(b.id, b.id);
  }
  for (const a of data.annotations) {
    const bookId = idMap.get(a.bookId) || a.bookId;
    if (books.some(b => b.id === bookId) && !annotations.some(x => x.id === a.id))
      annotations.push({ ...a, bookId });
  }
  for (const v of data.vocabulary) if (!vocabulary.some(x => x.id === v.id)) vocabulary.push(v);
  for (const session of data.sessions) {
    const bookId = idMap.get(session.bookId) || session.bookId;
    if (books.some(b => b.id === bookId) && !sessions.some(x => x.id === session.id))
      sessions.push({ ...session, bookId });
  }
  restorePreferences(prefs, data.prefs);
}
