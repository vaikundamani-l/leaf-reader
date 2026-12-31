export function languageOf(book) {
  const code = String(book.language || '')
    .toLowerCase()
    .split(/[-_]/)[0];
  if (['ta', 'tam', 'tamil'].includes(code)) return 'ta';
  if (['en', 'eng', 'english'].includes(code)) return 'en';
  if (!code && book.demo) return /[\u0b80-\u0bff]/.test(book.title) ? 'ta' : 'en';
  return code || 'unknown';
}

const terms = query => query.normalize().toLowerCase().trim().split(/\s+/).filter(Boolean);
export function searchFor(query) {
  const words = terms(query);
  return fields => {
    if (!words.length) return true;
    const text = fields.join(' ').normalize().toLowerCase();
    return words.every(word => text.includes(word));
  };
}

// Book objects are edited in place. Reuse normalized text until a searchable field changes.
const index = new WeakMap();
function searchText(book) {
  const { title, author, category, collection } = book;
  const cached = index.get(book);
  if (
    cached &&
    cached.title === title &&
    cached.author === author &&
    cached.category === category &&
    cached.collection === collection
  )
    return cached.text;
  const text = [title, author, category, collection].join(' ').normalize().toLowerCase();
  index.set(book, { title, author, category, collection, text });
  return text;
}

export function shelfBooks(books, state, downloads) {
  const { category, collection, view, filter, language, status, query, sort } = state;
  const words = terms(query);
  const matches = b => {
    if (!words.length) return true;
    const text = searchText(b);
    return words.every(word => text.includes(word));
  };
  return books
    .filter(
      b =>
        (!category || b.category === category) &&
        (!collection || b.collection === collection) &&
        (!language || languageOf(b) === language) &&
        (view !== 'favorites' || b.favorite) &&
        (view !== 'completed' || b.completed) &&
        (view !== 'reading' || (b.opened && !b.completed)) &&
        (filter !== 'later' || b.later) &&
        (filter !== 'offline' || !b.demo || downloads.has(b.id)) &&
        (filter !== 'own' || !b.demo) &&
        (filter !== 'demo' || b.demo) &&
        (status !== 'unread' || (!b.opened && !b.completed)) &&
        (status !== 'started' || (b.opened && !b.completed)) &&
        (status !== 'finished' || b.completed) &&
        matches(b)
    )
    .sort((a, b) => {
      if (sort === 'title' || sort === 'author') return (a[sort] || '').localeCompare(b[sort] || '');
      const field = sort === 'recent' ? 'added' : sort;
      return (b[field] || 0) - (a[field] || 0);
    });
}
