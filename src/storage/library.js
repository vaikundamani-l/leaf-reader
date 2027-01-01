import { catalogue } from '../library/catalogue.js';
import { defaultPreferences } from '../settings/preferences.js';
import { commit, downloadedIds, get } from './database.js';

// Keep the v1 metadata shape stable. Downloaded files have separate keys.
export function metadata({ books, annotations, vocabulary, sessions, prefs }) {
  return { books, annotations, vocabulary, sessions, prefs };
}

export function reconcileCatalogue(books, entries, isRemoved) {
  let catalogueUpdated = false;
  const byId = new Map(books.map(b => [b.id, b]));
  for (const d of entries) {
    const existing = byId.get(d.id);
    if (existing) {
      if (existing.path !== d.path || existing.category !== d.category) {
        existing.path = d.path;
        existing.category = d.category;
        catalogueUpdated = true;
      }
    } else if (!isRemoved(d.id)) {
      books.push({ ...d });
      catalogueUpdated = true;
    }
  }
  return catalogueUpdated;
}

export async function loadLibrary() {
  const [data, omitted, local] = await Promise.all([
    get('meta'), get('shelf:omitted'), downloadedIds().catch(() => new Set()),
  ]);
  const store = {
    books: data?.books ?? [],
    annotations: data?.annotations ?? [],
    vocabulary: data?.vocabulary ?? [],
    sessions: data?.sessions ?? [],
    prefs: { ...defaultPreferences, ...data?.prefs },
    downloads: local,
    epoch: data?.epoch,
    omitted: omitted || [],
    save: () => commit([['shelf:epoch', store.epoch]], [
      ['meta', { ...metadata(store), epoch: store.epoch }],
    ]),
  };
  const changed = reconcileCatalogue(
    store.books,
    catalogue,
    id => store.omitted.includes(id) || data && localStorage.getItem('removed_' + id)
  );
  if (!data && matchMedia('(prefers-color-scheme: dark)').matches) store.prefs.theme = 'dark';
  if (!data || changed) await store.save();
  return store;
}
